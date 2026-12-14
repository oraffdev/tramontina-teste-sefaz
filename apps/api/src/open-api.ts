import { generateOpenApi } from '@ts-rest/open-api';
import { apiContract } from '@sefaz/contracts';
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from './modules/auth/auth.constants';

export function buildOpenApiDocument() {
  return generateOpenApi(
    apiContract,
    {
      info: {
        title: 'SEFAZ NutriFin API',
        version: '1.0.0',
        description:
          'API modular NestJS com contratos ts-rest, autenticacao Passport JWT via Cookies HttpOnly, fila BullMQ para consulta de NFC-e SEFAZ (SVRS) e feedback nutricional/financeiro com Google Gemini 3.1 Flash-Lite.',
      },
      components: {
        securitySchemes: {
          cookieAccessJwt: {
            type: 'apiKey',
            in: 'cookie',
            name: ACCESS_TOKEN_COOKIE,
            description: 'Token JWT de acesso enviado automaticamente pelo navegador no header Cookie',
          },
          cookieRefreshJwt: {
            type: 'apiKey',
            in: 'cookie',
            name: REFRESH_TOKEN_COOKIE,
            description: 'Refresh token rotativo HttpOnly para renovacao automatica da sessao',
          },
        },
      },
      security: [{ cookieAccessJwt: [] }],
    },
    {
      setOperationId: true,
    },
  );
}
