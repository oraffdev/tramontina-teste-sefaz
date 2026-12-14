import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  SEFAZ_QUEUE_NAME,
  SefazReceiptJobPayload,
  SHORT_RETRY_DELAY_MS,
} from './sefaz-queue.constants';

@Injectable()
export class SefazQueueProducer {
  private readonly logger = new Logger(SefazQueueProducer.name);

  constructor(
    @InjectQueue(SEFAZ_QUEUE_NAME)
    private readonly queue: Queue<SefazReceiptJobPayload>,
  ) {}

  async enqueueImmediate(receiptId: string): Promise<void> {
    await this.queue.add(
      'fetch-sefaz',
      { receiptId },
      {
        jobId: `sefaz-${receiptId}-${Date.now()}`,
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    );
    this.logger.log(`Nota ${receiptId} adicionada para processamento imediato na fila`);
  }

  async enqueueDelayedCooldown(receiptId: string, cooldownMs: number): Promise<void> {
    await this.queue.add(
      'fetch-sefaz-cooldown',
      { receiptId },
      {
        jobId: `sefaz-cooldown-${receiptId}-${Date.now()}`,
        delay: cooldownMs,
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    );
    this.logger.warn(
      `Nota ${receiptId} agendada no Delayed ZSET do BullMQ para nova tentativa apos ${Math.round(
        cooldownMs / 1000,
      )}s`,
    );
  }

  async enqueueShortRetry(receiptId: string, delayMs = SHORT_RETRY_DELAY_MS): Promise<void> {
    await this.queue.add(
      'fetch-sefaz-retry',
      { receiptId },
      {
        jobId: `sefaz-retry-${receiptId}-${Date.now()}`,
        delay: delayMs,
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    );
  }
}
