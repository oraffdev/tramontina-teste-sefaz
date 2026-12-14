import { Injectable, Module } from '@nestjs/common';
import type { ProcessedVia } from '@prisma/client';
import type { ParsedSefazReceiptDto, ReceiptDetailDto } from '@sefaz/contracts';
import { PrismaService } from '../prisma/prisma.module';
import { AiFeedbackModule } from '../ai-feedback/ai-feedback.module';
import { AiFeedbackService } from '../ai-feedback/ai-feedback.service';
import { toReceiptDetailDto } from './receipt-mapper';

@Injectable()
export class ReceiptCompletionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiFeedbackService: AiFeedbackService,
  ) {}

  async persistCompletedReceipt(params: {
    userId: string;
    qrCodeUrl: string;
    parsed: ParsedSefazReceiptDto;
    processedVia: ProcessedVia;
    existingReceiptId?: string;
    fallbackAccessKey?: string | null;
  }): Promise<ReceiptDetailDto> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: params.userId },
      select: {
        monthlyBudgetCents: true,
        nutritionalGoal: true,
      },
    });

    const issuedDate = params.parsed.issuedAt ? new Date(params.parsed.issuedAt) : new Date();
    const startOfMonth = new Date(Date.UTC(issuedDate.getUTCFullYear(), issuedDate.getUTCMonth(), 1));
    const endOfMonth = new Date(
      Date.UTC(issuedDate.getUTCFullYear(), issuedDate.getUTCMonth() + 1, 0, 23, 59, 59, 999),
    );

    const monthAgg = await this.prisma.receipt.aggregate({
      where: {
        userId: params.userId,
        status: 'COMPLETED',
        ...(params.existingReceiptId ? { id: { not: params.existingReceiptId } } : {}),
        OR: [
          { issuedAt: { gte: startOfMonth, lte: endOfMonth } },
          { issuedAt: null, createdAt: { gte: startOfMonth, lte: endOfMonth } },
        ],
      },
      _sum: { totalAmountCents: true },
    });

    const aiAnalysis = await this.aiFeedbackService.analyzeReceipt(params.parsed, {
      monthlyBudgetCents: user.monthlyBudgetCents,
      currentMonthSpentBeforeCents: monthAgg._sum.totalAmountCents ?? 0,
      nutritionalGoal: user.nutritionalGoal,
    });

    const effectiveAccessKey = params.parsed.accessKey ?? params.fallbackAccessKey ?? null;

    const saved = await this.prisma.$transaction(async (tx) => {
      let targetReceiptId = params.existingReceiptId;

      if (!targetReceiptId && effectiveAccessKey) {
        const duplicate = await tx.receipt.findUnique({
          where: {
            userId_accessKey: {
              userId: params.userId,
              accessKey: effectiveAccessKey,
            },
          },
          select: { id: true },
        });
        if (duplicate) {
          targetReceiptId = duplicate.id;
        }
      }

      const receiptData = {
        qrCodeUrl: params.qrCodeUrl,
        accessKey: effectiveAccessKey,
        uf: params.parsed.uf || 'RJ',
        status: 'COMPLETED' as const,
        cooldownFlag: false,
        nextRetryAt: null,
        lastError: null,
        storeName: params.parsed.storeName,
        storeCnpj: params.parsed.storeCnpj ?? null,
        storeAddress: params.parsed.storeAddress ?? null,
        issuedAt: issuedDate,
        totalAmountCents: params.parsed.totalAmountCents,
        discountAmountCents: params.parsed.discountAmountCents ?? 0,
        paymentMethod: params.parsed.paymentMethod ?? null,
        processedVia: params.processedVia,
      };

      const receiptRecord = targetReceiptId
        ? await tx.receipt.update({
            where: { id: targetReceiptId },
            data: receiptData,
          })
        : await tx.receipt.create({
            data: {
              userId: params.userId,
              attempts: 1,
              ...receiptData,
            },
          });

      await tx.receiptItem.deleteMany({ where: { receiptId: receiptRecord.id } });

      await tx.receiptItem.createMany({
        data: params.parsed.items.map((item, idx) => ({
          receiptId: receiptRecord.id,
          name: item.name,
          code: item.code ?? null,
          quantity: item.quantity,
          unit: item.unit || 'UN',
          unitPriceCents: item.unitPriceCents,
          totalPriceCents: item.totalPriceCents,
          category: aiAnalysis.items[idx]?.category ?? 'OUTROS',
          novaGroup: aiAnalysis.items[idx]?.novaGroup ?? 'MINIMAMENTE_PROCESSADO',
        })),
      });

      await tx.receiptFeedback.upsert({
        where: { receiptId: receiptRecord.id },
        create: {
          receiptId: receiptRecord.id,
          modelUsed: aiAnalysis.modelUsed,
          nutritionalScore: aiAnalysis.nutritionalScore,
          financialScore: aiAnalysis.financialScore,
          summary: aiAnalysis.summary,
          nutritionalHighlights: aiAnalysis.nutritionalHighlights,
          financialHighlights: aiAnalysis.financialHighlights,
          smartSwaps: aiAnalysis.smartSwaps,
        },
        update: {
          modelUsed: aiAnalysis.modelUsed,
          nutritionalScore: aiAnalysis.nutritionalScore,
          financialScore: aiAnalysis.financialScore,
          summary: aiAnalysis.summary,
          nutritionalHighlights: aiAnalysis.nutritionalHighlights,
          financialHighlights: aiAnalysis.financialHighlights,
          smartSwaps: aiAnalysis.smartSwaps,
        },
      });

      return tx.receipt.findUniqueOrThrow({
        where: { id: receiptRecord.id },
        include: { items: true, feedback: true },
      });
    });

    return toReceiptDetailDto(saved);
  }
}

@Module({
  imports: [AiFeedbackModule],
  providers: [ReceiptCompletionService],
  exports: [ReceiptCompletionService],
})
export class ReceiptsCoreModule {}
