import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.module';
import { SEFAZ_QUEUE_NAME, SefazReceiptJobPayload } from './sefaz-queue.constants';
import { SefazQueueProducer } from './sefaz-queue.producer';

@Injectable()
export class SefazQueueReconcilerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SefazQueueReconcilerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly producer: SefazQueueProducer,
    @InjectQueue(SEFAZ_QUEUE_NAME)
    private readonly queue: Queue<SefazReceiptJobPayload>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const pendingReceipts = await this.prisma.receipt.findMany({
        where: {
          status: { in: ['QUEUED', 'PROCESSING', 'COOLDOWN_RETRY'] },
        },
        select: {
          id: true,
          status: true,
          nextRetryAt: true,
        },
      });

      if (pendingReceipts.length === 0) return;

      const activeJobs = await this.queue.getJobs(['waiting', 'active', 'delayed']);
      const trackedReceiptIds = new Set(
        activeJobs.map((j) => j.data?.receiptId).filter(Boolean),
      );

      for (const rec of pendingReceipts) {
        if (trackedReceiptIds.has(rec.id)) continue;

        if (rec.status === 'COOLDOWN_RETRY' && rec.nextRetryAt) {
          const remainingMs = Math.max(1000, rec.nextRetryAt.getTime() - Date.now());
          await this.producer.enqueueDelayedCooldown(rec.id, remainingMs);
        } else {
          await this.producer.enqueueImmediate(rec.id);
        }
      }

      this.logger.log(
        `Reconciliacao de boot concluida (${pendingReceipts.length} notas pendentes verificadas)`,
      );
    } catch (err) {
      this.logger.warn(
        `Nao foi possivel reconciliar fila no boot: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
}
