import { Controller, Injectable, Module } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import {
  AnalyticsOverviewDto,
  AnalyticsQueryDto,
  CATEGORY_LABELS,
  CategorySpendItemDto,
  ItemCategory,
  WeeklyTrendItemDto,
  apiContract,
} from '@sefaz/contracts';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(userId: string, query: AnalyticsQueryDto): Promise<AnalyticsOverviewDto> {
    const now = new Date();
    const targetMonth =
      query.month ??
      `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

    const [yearStr, monthStr] = targetMonth.split('-');
    const year = Number(yearStr);
    const monthIdx = Number(monthStr) - 1;
    const startOfMonth = new Date(Date.UTC(year, monthIdx, 1));
    const endOfMonth = new Date(Date.UTC(year, monthIdx + 1, 0, 23, 59, 59, 999));

    const [user, completedReceipts, queueCounts] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { monthlyBudgetCents: true },
      }),
      this.prisma.receipt.findMany({
        where: {
          userId,
          status: 'COMPLETED',
          OR: [
            { issuedAt: { gte: startOfMonth, lte: endOfMonth } },
            { issuedAt: null, createdAt: { gte: startOfMonth, lte: endOfMonth } },
          ],
        },
        include: {
          items: true,
          feedback: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.receipt.groupBy({
        by: ['status'],
        where: {
          userId,
          status: { in: ['QUEUED', 'PROCESSING', 'COOLDOWN_RETRY', 'FAILED'] },
        },
        _count: { _all: true },
      }),
    ]);

    let totalSpentCents = 0;
    let totalDiscountsCents = 0;
    let finScoreSum = 0;
    let finScoreCount = 0;
    let nutScoreSum = 0;
    let nutScoreCount = 0;

    let totalItemsValueCents = 0;
    let foodItemsValueCents = 0;
    const novaBuckets: Record<string, number> = {
      IN_NATURA: 0,
      MINIMAMENTE_PROCESSADO: 0,
      INGREDIENTE_CULINARIO: 0,
      PROCESSADO: 0,
      ULTRAPROCESSADO: 0,
      NAO_ALIMENTAR: 0,
    };

    const categoryMap = new Map<ItemCategory, { totalCents: number; itemCount: number }>();

    const weekMap = new Map<
      number,
      { spentCents: number; nutScores: number[]; finScores: number[] }
    >([
      [1, { spentCents: 0, nutScores: [], finScores: [] }],
      [2, { spentCents: 0, nutScores: [], finScores: [] }],
      [3, { spentCents: 0, nutScores: [], finScores: [] }],
      [4, { spentCents: 0, nutScores: [], finScores: [] }],
    ]);

    for (const receipt of completedReceipts) {
      const amount = receipt.totalAmountCents ?? 0;
      totalSpentCents += amount;
      totalDiscountsCents += receipt.discountAmountCents ?? 0;

      const refDate = receipt.issuedAt ?? receipt.createdAt;
      const weekNum = Math.min(4, Math.max(1, Math.ceil(refDate.getUTCDate() / 7)));
      const weekBucket = weekMap.get(weekNum)!;
      weekBucket.spentCents += amount;

      if (receipt.feedback) {
        finScoreSum += receipt.feedback.financialScore;
        finScoreCount += 1;
        nutScoreSum += receipt.feedback.nutritionalScore;
        nutScoreCount += 1;
        weekBucket.nutScores.push(receipt.feedback.nutritionalScore);
        weekBucket.finScores.push(receipt.feedback.financialScore);
      }

      for (const item of receipt.items) {
        totalItemsValueCents += item.totalPriceCents;
        novaBuckets[item.novaGroup] = (novaBuckets[item.novaGroup] ?? 0) + item.totalPriceCents;
        if (item.novaGroup !== 'NAO_ALIMENTAR') {
          foodItemsValueCents += item.totalPriceCents;
        }

        const catEntry = categoryMap.get(item.category) ?? { totalCents: 0, itemCount: 0 };
        catEntry.totalCents += item.totalPriceCents;
        catEntry.itemCount += 1;
        categoryMap.set(item.category, catEntry);
      }
    }

    const receiptCount = completedReceipts.length;
    const averageTicketCents = receiptCount > 0 ? Math.round(totalSpentCents / receiptCount) : 0;
    const budgetUsagePercent =
      user.monthlyBudgetCents > 0
        ? Math.round((totalSpentCents / user.monthlyBudgetCents) * 1000) / 10
        : 0;

    const ultraprocessedSpendCents = novaBuckets.ULTRAPROCESSADO ?? 0;
    const ultraprocessedSpendPercent =
      totalItemsValueCents > 0
        ? Math.round((ultraprocessedSpendCents / totalItemsValueCents) * 1000) / 10
        : 0;

    const pct = (value: number, base: number) =>
      base > 0 ? Math.round((value / base) * 1000) / 10 : 0;

    const healthyFoodSharePercent = pct(
      novaBuckets.IN_NATURA + novaBuckets.MINIMAMENTE_PROCESSADO,
      foodItemsValueCents,
    );

    const ultraprocessedFoodPercent = pct(novaBuckets.ULTRAPROCESSADO, foodItemsValueCents);

    let mainAlert = 'Escaneie sua primeira NFC-e para receber diagnosticos personalizados de saude e gastos.';
    if (receiptCount > 0) {
      if (ultraprocessedFoodPercent > 30) {
        mainAlert = `Atencao: ${ultraprocessedFoodPercent}% do seu gasto com alimentos foi em ultraprocessados. Reduzir para menos de 15% melhora sua saude e economiza no mercado.`;
      } else if (budgetUsagePercent > 90) {
        mainAlert = `Voce ja utilizou ${budgetUsagePercent}% do orcamento mensal planejado. Priorize itens essenciais in natura nas proximas compras.`;
      } else {
        mainAlert = `Otimo equilibrio! ${healthyFoodSharePercent}% dos seus alimentos sao in natura ou minimamente processados.`;
      }
    }

    const byCategory: CategorySpendItemDto[] = Array.from(categoryMap.entries())
      .map(([category, stats]) => ({
        category,
        label: CATEGORY_LABELS[category] ?? category,
        totalCents: stats.totalCents,
        percentage: pct(stats.totalCents, totalItemsValueCents),
        itemCount: stats.itemCount,
      }))
      .sort((a, b) => b.totalCents - a.totalCents);

    const weeklyTrend: WeeklyTrendItemDto[] = Array.from(weekMap.entries()).map(
      ([week, bucket]) => ({
        weekLabel: `Sem ${week}`,
        spentCents: bucket.spentCents,
        nutritionalScore:
          bucket.nutScores.length > 0
            ? Math.round(bucket.nutScores.reduce((a, b) => a + b, 0) / bucket.nutScores.length)
            : null,
        financialScore:
          bucket.finScores.length > 0
            ? Math.round(bucket.finScores.reduce((a, b) => a + b, 0) / bucket.finScores.length)
            : null,
      }),
    );

    const statusCount = (status: string) =>
      queueCounts.find((q) => q.status === status)?._count._all ?? 0;

    const recentFeedbackTip = completedReceipts[0]?.feedback?.summary ?? null;

    return {
      month: targetMonth,
      financial: {
        totalSpentCents,
        monthlyBudgetCents: user.monthlyBudgetCents,
        budgetUsagePercent,
        receiptCount,
        averageTicketCents,
        ultraprocessedSpendCents,
        ultraprocessedSpendPercent,
        totalDiscountsCents,
        averageFinancialScore:
          finScoreCount > 0 ? Math.round(finScoreSum / finScoreCount) : null,
      },
      nutritional: {
        averageNutritionalScore:
          nutScoreCount > 0 ? Math.round(nutScoreSum / nutScoreCount) : null,
        inNaturaPercent: pct(novaBuckets.IN_NATURA, totalItemsValueCents),
        minimallyProcessedPercent: pct(novaBuckets.MINIMAMENTE_PROCESSADO, totalItemsValueCents),
        culinaryIngredientsPercent: pct(novaBuckets.INGREDIENTE_CULINARIO, totalItemsValueCents),
        processedPercent: pct(novaBuckets.PROCESSADO, totalItemsValueCents),
        ultraprocessedPercent: pct(novaBuckets.ULTRAPROCESSADO, totalItemsValueCents),
        nonFoodPercent: pct(novaBuckets.NAO_ALIMENTAR, totalItemsValueCents),
        healthyFoodSharePercent,
        mainAlert,
      },
      byCategory,
      weeklyTrend,
      queueSummary: {
        queuedCount: statusCount('QUEUED'),
        processingCount: statusCount('PROCESSING'),
        cooldownRetryCount: statusCount('COOLDOWN_RETRY'),
        failedCount: statusCount('FAILED'),
      },
      recentFeedbackTip,
    };
  }
}

@Controller()
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @TsRestHandler(apiContract.analytics.overview)
  async overview(@CurrentUser() user: AuthenticatedUser) {
    return tsRestHandler(apiContract.analytics.overview, async ({ query }) => {
      const data = await this.analyticsService.getOverview(user.id, query);
      return { status: 200, body: data };
    });
  }
}

@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}
