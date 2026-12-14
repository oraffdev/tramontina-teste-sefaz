import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ReceiptsCoreModule } from '../receipts/receipt-completion.service';
import { SEFAZ_QUEUE_NAME } from './sefaz-queue.constants';
import { SefazQueueProducer } from './sefaz-queue.producer';
import { SefazReceiptProcessor } from './sefaz-receipt.processor';
import { SefazQueueReconcilerService } from './sefaz-queue-reconciler.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: SEFAZ_QUEUE_NAME,
    }),
    ReceiptsCoreModule,
  ],
  providers: [SefazQueueProducer, SefazReceiptProcessor, SefazQueueReconcilerService],
  exports: [SefazQueueProducer, BullModule],
})
export class SefazQueueModule {}
