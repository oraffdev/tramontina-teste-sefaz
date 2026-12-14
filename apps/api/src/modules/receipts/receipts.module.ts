import { Module } from '@nestjs/common';
import { SefazQueueModule } from '../sefaz-queue/sefaz-queue.module';
import { ReceiptsCoreModule } from './receipt-completion.service';
import { ReceiptsController } from './receipts.controller';
import { ReceiptsService } from './receipts.service';

@Module({
  imports: [ReceiptsCoreModule, SefazQueueModule],
  controllers: [ReceiptsController],
  providers: [ReceiptsService],
  exports: [ReceiptsService],
})
export class ReceiptsModule {}
