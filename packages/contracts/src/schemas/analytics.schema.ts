import { z } from 'zod';
import { ItemCategorySchema } from './receipt.schema';

export const CategorySpendItemSchema = z.object({
  category: ItemCategorySchema,
  label: z.string(),
  totalCents: z.number().int().nonnegative(),
  percentage: z.number().min(0).max(100),
  itemCount: z.number().int().nonnegative(),
});

export type CategorySpendItemDto = z.infer<typeof CategorySpendItemSchema>;

export const WeeklyTrendItemSchema = z.object({
  weekLabel: z.string(),
  spentCents: z.number().int().nonnegative(),
  nutritionalScore: z.number().int().min(0).max(100).nullable(),
  financialScore: z.number().int().min(0).max(100).nullable(),
});

export type WeeklyTrendItemDto = z.infer<typeof WeeklyTrendItemSchema>;

export const AnalyticsOverviewSchema = z.object({
  month: z.string(),
  financial: z.object({
    totalSpentCents: z.number().int().nonnegative(),
    monthlyBudgetCents: z.number().int().nonnegative(),
    budgetUsagePercent: z.number().min(0),
    receiptCount: z.number().int().nonnegative(),
    averageTicketCents: z.number().int().nonnegative(),
    ultraprocessedSpendCents: z.number().int().nonnegative(),
    ultraprocessedSpendPercent: z.number().min(0).max(100),
    totalDiscountsCents: z.number().int().nonnegative(),
    averageFinancialScore: z.number().int().min(0).max(100).nullable(),
  }),
  nutritional: z.object({
    averageNutritionalScore: z.number().int().min(0).max(100).nullable(),
    inNaturaPercent: z.number().min(0).max(100),
    minimallyProcessedPercent: z.number().min(0).max(100),
    culinaryIngredientsPercent: z.number().min(0).max(100),
    processedPercent: z.number().min(0).max(100),
    ultraprocessedPercent: z.number().min(0).max(100),
    nonFoodPercent: z.number().min(0).max(100),
    healthyFoodSharePercent: z.number().min(0).max(100),
    mainAlert: z.string(),
  }),
  byCategory: z.array(CategorySpendItemSchema),
  weeklyTrend: z.array(WeeklyTrendItemSchema),
  queueSummary: z.object({
    queuedCount: z.number().int().nonnegative(),
    processingCount: z.number().int().nonnegative(),
    cooldownRetryCount: z.number().int().nonnegative(),
    failedCount: z.number().int().nonnegative(),
  }),
  recentFeedbackTip: z.string().nullable(),
});

export type AnalyticsOverviewDto = z.infer<typeof AnalyticsOverviewSchema>;

export const AnalyticsQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
});

export type AnalyticsQueryDto = z.infer<typeof AnalyticsQuerySchema>;
