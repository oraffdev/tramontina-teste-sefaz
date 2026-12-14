import { z } from 'zod';

export const ApiErrorSchema = z.object({
  statusCode: z.number(),
  error: z.string(),
  message: z.string(),
});

export type ApiErrorDto = z.infer<typeof ApiErrorSchema>;

export const NutritionalGoalSchema = z.enum([
  'BALANCED',
  'WEIGHT_LOSS',
  'MUSCLE_GAIN',
  'LOW_ULTRAPROCESSED',
  'FAMILY_ECONOMY',
]);

export type NutritionalGoal = z.infer<typeof NutritionalGoalSchema>;

export const UserDtoSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string(),
  monthlyBudgetCents: z.number().int().nonnegative(),
  nutritionalGoal: NutritionalGoalSchema,
  createdAt: z.string(),
});

export type UserDto = z.infer<typeof UserDtoSchema>;

export const RegisterBodySchema = z.object({
  name: z.string().min(2, 'Informe seu nome com ao menos 2 caracteres').max(80),
  email: z.string().email('Informe um e-mail valido'),
  password: z.string().min(6, 'A senha deve ter ao menos 6 caracteres').max(72),
  monthlyBudgetCents: z.number().int().min(0).default(150000),
  nutritionalGoal: NutritionalGoalSchema.default('BALANCED'),
});

export type RegisterBodyDto = z.infer<typeof RegisterBodySchema>;

export const LoginBodySchema = z.object({
  email: z.string().email('Informe um e-mail valido'),
  password: z.string().min(1, 'Informe sua senha'),
});

export type LoginBodyDto = z.infer<typeof LoginBodySchema>;

export const UpdateProfileBodySchema = z.object({
  name: z.string().min(2).max(80).optional(),
  monthlyBudgetCents: z.number().int().min(0).optional(),
  nutritionalGoal: NutritionalGoalSchema.optional(),
});

export type UpdateProfileBodyDto = z.infer<typeof UpdateProfileBodySchema>;

export const AuthSessionResponseSchema = z.object({
  user: UserDtoSchema,
  accessExpiresAt: z.string(),
});

export type AuthSessionResponseDto = z.infer<typeof AuthSessionResponseSchema>;
