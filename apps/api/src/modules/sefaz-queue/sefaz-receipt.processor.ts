import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job } from 'bullmq';
import {
  SefazCaptchaRequiredError,
  SefazInvalidUrlError,
  SefazTimeoutError,
  fetchAndParseSefazQrCode,
} from '@sefaz/sefaz-parser';
import { PrismaService } from '../prisma/prisma.module';
import { ReceiptCompletionService } from '../receipts/receipt-completion.service';
import {
  DEFAULT_COOLDOWN_DELAY_MS,
  DEFAULT_WORKER_TIMEOUT_MS,
  MAX_SEFAZ_ATTEMPTS,
  SEFAZ_QUEUE_NAME,
  SHORT_RETRY_DELAY_MS,
  SefazReceiptJobPayload,
} from './sefaz-queue.constants';
import { SefazQueueProducer } from './sefaz-queue.producer';

@Injectable()
@Processor(SEFAZ_QUEUE_NAME, { concurrency: 3 })
export class SefazReceiptProcessor extends WorkerHost {
  private readonly logger = new Logger(SefazReceiptProcessor.name);
  private readonly workerTimeoutMs: number;
  private readonly cooldownDelayMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly completionService: ReceiptCompletionService,
    private readonly queueProducer: SefazQueueProducer,
    configService: ConfigService,
  ) {
    super();
    this.workerTimeoutMs = Number(
      configService.get<string>('SEFAZ_WORKER_TIMEOUT_MS') ?? DEFAULT_WORKER_TIMEOUT_MS,
    );
    this.cooldownDelayMs = Number(
      configService.get<string>('SEFAZ_COOLDOWN_MS') ?? DEFAULT_COOLDOWN_DELAY_MS,
    );
  }

  async process(job: Job<SefazReceiptJobPayload>): Promise<void> {
    const { receiptId } = job.data;

    const receipt = await this.prisma.receipt.findUnique({
      where: { id: receiptId },
    });

    if (!receipt || receipt.status === 'COMPLETED') {
      return;
    }

    const attemptNumber = receipt.attempts + 1;

    await this.prisma.receipt.update({
      where: { id: receipt.id },
      data: {
        status: 'PROCESSING',
        attempts: attemptNumber,
        nextRetryAt: null,
      },
    });

    try {
      const parsed = await fetchAndParseSefazQrCode(receipt.qrCodeUrl, {
        timeoutMs: this.workerTimeoutMs,
      });

      await this.completionService.persistCompletedReceipt({
        userId: receipt.userId,
        qrCodeUrl: receipt.qrCodeUrl,
        parsed,
        processedVia: 'QUEUE_WORKER_10S',
        existingReceiptId: receipt.id,
        fallbackAccessKey: receipt.accessKey,
      });

      this.logger.log(
        `Nota ${receipt.id} processada com sucesso pela fila na tentativa #${attemptNumber}`,
      );
    } catch (err) {
      await this.handleWorkerFailure(receipt.id, attemptNumber, err);
    }
  }

  private async handleWorkerFailure(
    receiptId: string,
    attemptNumber: number,
    err: unknown,
  ): Promise<void> {
    if (err instanceof SefazCaptchaRequiredError) {
      await this.prisma.receipt.update({
        where: { id: receiptId },
        data: {
          status: 'MANUAL_REVIEW',
          cooldownFlag: false,
          nextRetryAt: null,
          lastError: err.message,
        },
      });
      return;
    }

    if (err instanceof SefazInvalidUrlError) {
      await this.prisma.receipt.update({
        where: { id: receiptId },
        data: {
          status: 'FAILED',
          cooldownFlag: false,
          nextRetryAt: null,
          lastError: err.message,
        },
      });
      return;
    }

    if (attemptNumber >= MAX_SEFAZ_ATTEMPTS) {
      await this.prisma.receipt.update({
        where: { id: receiptId },
        data: {
          status: 'FAILED',
          cooldownFlag: false,
          nextRetryAt: null,
          lastError: `Limite maximo de ${MAX_SEFAZ_ATTEMPTS} tentativas atingido: ${
            err instanceof Error ? err.message : 'Erro desconhecido'
          }`,
        },
      });
      return;
    }

    // Caso 1: Timeout (>10s) OU falha persistente a partir da 2a tentativa -> marca flag + cooldown de 5 min
    if (err instanceof SefazTimeoutError || attemptNumber >= 2) {
      const nextRetryAt = new Date(Date.now() + this.cooldownDelayMs);
      const isTimeout = err instanceof SefazTimeoutError;
      const reasonPrefix = isTimeout
        ? `SEFAZ excedeu timeout de ${Math.round(this.workerTimeoutMs / 1000)}s.`
        : err instanceof Error
          ? err.message
          : 'Falha persistente ao consultar SEFAZ.';

      await this.prisma.receipt.update({
        where: { id: receiptId },
        data: {
          status: 'COOLDOWN_RETRY',
          cooldownFlag: true,
          nextRetryAt,
          lastError: `${reasonPrefix} Reagendada com flag de espera de ${Math.round(
            this.cooldownDelayMs / 60000,
          )} min.`,
        },
      });
      await this.queueProducer.enqueueDelayedCooldown(receiptId, this.cooldownDelayMs);
      return;
    }

    // Caso 2: 1a falha rapida dentro dos 10s -> faz 1 retry curto (5s) antes de entrar em cooldown
    const shortNextRetry = new Date(Date.now() + SHORT_RETRY_DELAY_MS);
    await this.prisma.receipt.update({
      where: { id: receiptId },
      data: {
        status: 'QUEUED',
        cooldownFlag: false,
        nextRetryAt: shortNextRetry,
        lastError: err instanceof Error ? err.message : 'Falha temporaria ao consultar SEFAZ',
      },
    });
    await this.queueProducer.enqueueShortRetry(receiptId, SHORT_RETRY_DELAY_MS);
  }
}
