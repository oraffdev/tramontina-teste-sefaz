import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import {
  ApiErrorSchema,
  AuthSessionResponseSchema,
  LoginBodySchema,
  RegisterBodySchema,
  UpdateProfileBodySchema,
  UserDtoSchema,
} from '../schemas/auth.schema';

const c = initContract();

export const authContract = c.router({
  register: {
    method: 'POST',
    path: '/auth/register',
    summary: 'Cria conta de usuario e define cookies JWT HttpOnly (access + refresh)',
    body: RegisterBodySchema,
    responses: {
      201: AuthSessionResponseSchema,
      400: ApiErrorSchema,
      409: ApiErrorSchema,
    },
  },
  login: {
    method: 'POST',
    path: '/auth/login',
    summary: 'Autentica usuario com Passport JWT e define cookies HttpOnly',
    body: LoginBodySchema,
    responses: {
      200: AuthSessionResponseSchema,
      401: ApiErrorSchema,
    },
  },
  refresh: {
    method: 'POST',
    path: '/auth/refresh',
    summary: 'Rotaciona sessao JWT usando o cookie refresh_token automaticamente',
    body: c.noBody(),
    responses: {
      200: AuthSessionResponseSchema,
      401: ApiErrorSchema,
    },
  },
  logout: {
    method: 'POST',
    path: '/auth/logout',
    summary: 'Revoga refresh token no banco e limpa cookies JWT',
    body: c.noBody(),
    responses: {
      200: z.object({ success: z.boolean() }),
      401: ApiErrorSchema,
    },
  },
  me: {
    method: 'GET',
    path: '/auth/me',
    summary: 'Retorna perfil do usuario autenticado via cookie access_token',
    responses: {
      200: UserDtoSchema,
      401: ApiErrorSchema,
    },
  },
  updateProfile: {
    method: 'PATCH',
    path: '/auth/profile',
    summary: 'Atualiza orcamento mensal e meta nutricional do usuario',
    body: UpdateProfileBodySchema,
    responses: {
      200: UserDtoSchema,
      400: ApiErrorSchema,
      401: ApiErrorSchema,
    },
  },
});
