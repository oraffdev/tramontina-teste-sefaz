import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Job } from 'bullmq';
import { buildOpenApiDocument } from '../src/open-api';
import { AiFeedbackService } from '../src/modules/ai-feedback/ai-feedback.service';
import { SefazReceiptProcessor } from '../src/modules/sefaz-queue/sefaz-receipt.processor';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard';
import { extractCookieFromRequest, ACCESS_TOKEN_COOKIE } from '../src/modules/auth/auth.constants';
import * as sefazParser from '@sefaz/sefaz-parser';

describe('SEFAZ NutriFin API Core Tests', () => {
  describe('OpenAPI / Swagger Contract Generation', () => {
    it('gera especificacao OpenAPI completa para todas as rotas do ts-rest com Cookie Auth', () => {
      const doc = buildOpenApiDocument();
      expect(doc.info.title).toBe('SEFAZ NutriFin API');
      expect(doc.paths['/api/v1/auth/login']).toBeDefined();
      expect(doc.paths['/api/v1/auth/refresh']).toBeDefined();
      expect(doc.paths['/api/v1/receipts/ingest-parsed']).toBeDefined();
      expect(doc.paths['/api/v1/receipts/enqueue']).toBeDefined();
      expect(doc.paths['/api/v1/analytics/overview']).toBeDefined();
      expect(doc.components?.securitySchemes?.cookieAccessJwt).toBeDefined();
    });
  });

  describe('Cookie JWT Extractor & Global JwtAuthGuard', () => {
    it('extrai token JWT do header Cookie tanto via cookie-parser quanto header bruto', () => {
      const rawReq = {
        headers: {
          cookie: `other=123; ${ACCESS_TOKEN_COOKIE}=eyJhbGciOiJIUzI1NiJ9.payload.sig; theme=dark`,
        },
      } as any;

      expect(extractCookieFromRequest(rawReq, ACCESS_TOKEN_COOKIE)).toBe(
        'eyJhbGciOiJIUzI1NiJ9.payload.sig',
      );
    });

    it('permite rotas @Public() e rejeita requisicoes sem usuario autenticado', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValueOnce(true),
      } as unknown as Reflector;
      const guard = new JwtAuthGuard(reflector);

      const mockCtx = {
        getHandler: () => ({}),
        getClass: () => ({}),
      } as ExecutionContext;

      expect(guard.canActivate(mockCtx)).toBe(true);
      expect(() => guard.handleRequest(null, null)).toThrow(UnauthorizedException);
      expect(guard.handleRequest(null, { id: 'u1' })).toEqual({ id: 'u1' });
    });
  });

  describe('AiFeedbackService', () => {
    it('classifica itens brasileiros em grupos NOVA e gera scores financeiro e nutricional', async () => {
      const config = new ConfigService({ GEMINI_API_KEY: '', GEMINI_MODEL: 'gemini-3.1-flash-lite-preview' });
      const service = new AiFeedbackService(config);

      const analysis = await service.analyzeReceipt(
        {
          accessKey: '33261233444555000166650010000987651123456789',
          uf: 'RJ',
          storeName: 'SUPERMERCADO ZONA SUL',
          totalAmountCents: 6500,
          discountAmountCents: 200,
          items: [
            {
              name: 'REFRIGERANTE COCA COLA 2L',
              quantity: 2,
              unit: 'UN',
              unitPriceCents: 1100,
              totalPriceCents: 2200,
            },
            {
              name: 'PEITO DE FRANGO KG',
              quantity: 1,
              unit: 'KG',
              unitPriceCents: 2300,
              totalPriceCents: 2300,
            },
            {
              name: 'DETERGENTE YPE 500ML',
              quantity: 2,
              unit: 'UN',
              unitPriceCents: 400,
              totalPriceCents: 800,
            },
          ],
        },
        {
          monthlyBudgetCents: 150000,
          currentMonthSpentBeforeCents: 30000,
          nutritionalGoal: 'LOW_ULTRAPROCESSED',
        },
      );

      expect(analysis.items[0]).toEqual({ category: 'BEBIDAS', novaGroup: 'ULTRAPROCESSADO' });
      expect(analysis.items[1]).toEqual({ category: 'PROTEINAS', novaGroup: 'IN_NATURA' });
      expect(analysis.items[2]).toEqual({ category: 'LIMPEZA_CASA', novaGroup: 'NAO_ALIMENTAR' });
      expect(analysis.nutritionalScore).toBeGreaterThanOrEqual(0);
      expect(analysis.nutritionalScore).toBeLessThanOrEqual(100);
      expect(analysis.financialScore).toBeGreaterThanOrEqual(0);
      expect(analysis.smartSwaps.length).toBeGreaterThan(0);
    });
  });

  describe('SefazReceiptProcessor (10s Timeout & 5-Minute Cooldown Flag + Delayed Queue)', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('marca cooldownFlag=true, status=COOLDOWN_RETRY e agenda job com delay de 5 min ao estourar 10s', async () => {
      const updateMock = jest.fn().mockResolvedValue({});
      const prismaMock = {
        receipt: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'rec-timeout-1',
            userId: 'user-1',
            qrCodeUrl: 'https://www4.fazenda.rj.gov.br/consultaNFCe/QRCode?p=33261233444555000166650010000987651123456789',
            accessKey: '33261233444555000166650010000987651123456789',
            status: 'QUEUED',
            attempts: 1,
          }),
          update: updateMock,
        },
      } as any;

      const completionMock = { persistCompletedReceipt: jest.fn() } as any;
      const producerMock = {
        enqueueDelayedCooldown: jest.fn().mockResolvedValue(undefined),
        enqueueShortRetry: jest.fn().mockResolvedValue(undefined),
      } as any;

      const config = new ConfigService({
        SEFAZ_WORKER_TIMEOUT_MS: '10000',
        SEFAZ_COOLDOWN_MS: '300000',
      });

      jest
        .spyOn(sefazParser, 'fetchAndParseSefazQrCode')
        .mockRejectedValue(new sefazParser.SefazTimeoutError(10000));

      const processor = new SefazReceiptProcessor(
        prismaMock,
        completionMock,
        producerMock,
        config,
      );

      const before = Date.now();
      await processor.process({ data: { receiptId: 'rec-timeout-1' } } as Job<any>);

      expect(producerMock.enqueueDelayedCooldown).toHaveBeenCalledWith('rec-timeout-1', 300000);
      expect(producerMock.enqueueShortRetry).not.toHaveBeenCalled();

      const secondUpdateCall = updateMock.mock.calls[1][0];
      expect(secondUpdateCall.data.status).toBe('COOLDOWN_RETRY');
      expect(secondUpdateCall.data.cooldownFlag).toBe(true);
      expect(secondUpdateCall.data.nextRetryAt.getTime()).toBeGreaterThanOrEqual(before + 299000);
    });

    it('faz 1 retry curto na 1a falha rapida e entra em cooldown de 5 min a partir da 2a falha (ex: chave incorreta)', async () => {
      const updateMock = jest.fn().mockResolvedValue({});
      const prismaMock = {
        receipt: {
          findUnique: jest
            .fn()
            .mockResolvedValueOnce({
              id: 'rec-fast-fail',
              userId: 'user-1',
              qrCodeUrl: 'https://www4.fazenda.rj.gov.br/consultaNFCe/QRCode?p=33261233444555000166650010000987651123456789',
              status: 'QUEUED',
              attempts: 0,
            })
            .mockResolvedValueOnce({
              id: 'rec-fast-fail',
              userId: 'user-1',
              qrCodeUrl: 'https://www4.fazenda.rj.gov.br/consultaNFCe/QRCode?p=33261233444555000166650010000987651123456789',
              status: 'QUEUED',
              attempts: 1,
            }),
          update: updateMock,
        },
      } as any;

      const completionMock = { persistCompletedReceipt: jest.fn() } as any;
      const producerMock = {
        enqueueDelayedCooldown: jest.fn().mockResolvedValue(undefined),
        enqueueShortRetry: jest.fn().mockResolvedValue(undefined),
      } as any;

      jest
        .spyOn(sefazParser, 'fetchAndParseSefazQrCode')
        .mockRejectedValue(new sefazParser.SefazParseError('Chave nao encontrada na SEFAZ', true));

      const processor = new SefazReceiptProcessor(
        prismaMock,
        completionMock,
        producerMock,
        new ConfigService(),
      );

      // 1a tentativa (attempts 0 -> 1): retry curto
      await processor.process({ data: { receiptId: 'rec-fast-fail' } } as Job<any>);
      expect(producerMock.enqueueShortRetry).toHaveBeenCalledTimes(1);
      expect(producerMock.enqueueDelayedCooldown).not.toHaveBeenCalled();
      expect(updateMock.mock.calls[1][0].data.status).toBe('QUEUED');
      expect(updateMock.mock.calls[1][0].data.cooldownFlag).toBe(false);

      // 2a tentativa (attempts 1 -> 2): entra em cooldown de 5 min
      await processor.process({ data: { receiptId: 'rec-fast-fail' } } as Job<any>);
      expect(producerMock.enqueueDelayedCooldown).toHaveBeenCalledWith('rec-fast-fail', 300000);
      expect(updateMock.mock.calls[3][0].data.status).toBe('COOLDOWN_RETRY');
      expect(updateMock.mock.calls[3][0].data.cooldownFlag).toBe(true);
    });
  });
});
