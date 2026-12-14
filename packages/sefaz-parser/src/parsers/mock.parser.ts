import type { ParsedSefazReceiptDto } from '@sefaz/contracts';
import { SefazTimeoutError } from '../errors';

export async function handleMockSefazUrl(
  mockUrl: string,
  accessKey: string | null,
  timeoutMs: number,
): Promise<ParsedSefazReceiptDto> {
  const parsed = new URL(mockUrl);
  const scenario = parsed.hostname.toLowerCase();

  const delayByScenario: Record<string, number> = {
    'fast': 120,
    'fast-healthy': 120,
    'fast-mixed': 180,
    'slow-6s': 5500,
    'timeout-15s': 15000,
  };

  const delayMs = delayByScenario[scenario] ?? 150;

  await abortableDelay(delayMs, timeoutMs);

  const nowIso = new Date().toISOString();

  if (scenario === 'fast-healthy' || scenario === 'fast') {
    return {
      accessKey,
      uf: 'RJ',
      storeName: 'HORTIFRUTI NATURAL DA TERRA - BOTAFOGO RJ',
      storeCnpj: '12.345.678/0001-90',
      storeAddress: 'Rua Voluntarios da Patria, 190 - Botafogo, Rio de Janeiro - RJ',
      issuedAt: nowIso,
      totalAmountCents: 9840,
      discountAmountCents: 450,
      paymentMethod: 'PIX',
      items: [
        {
          name: 'BANANA PRATA ORGANICA KG',
          code: '7891001',
          quantity: 1.45,
          unit: 'KG',
          unitPriceCents: 890,
          totalPriceCents: 1291,
        },
        {
          name: 'PEITO DE FRANGO RESFRIADO SADIA KG',
          code: '7891002',
          quantity: 1.2,
          unit: 'KG',
          unitPriceCents: 2290,
          totalPriceCents: 2748,
        },
        {
          name: 'OVOS CAIPIRAS GRANDES C/ 20 UN',
          code: '7891003',
          quantity: 1,
          unit: 'CX',
          unitPriceCents: 1990,
          totalPriceCents: 1990,
        },
        {
          name: 'BROCOLIS NINJA UNID',
          code: '7891004',
          quantity: 2,
          unit: 'UN',
          unitPriceCents: 750,
          totalPriceCents: 1500,
        },
        {
          name: 'AVEIA EM FLOCOS INTEGRAL 500G',
          code: '7891005',
          quantity: 1,
          unit: 'UN',
          unitPriceCents: 980,
          totalPriceCents: 980,
        },
        {
          name: 'ARROZ INTEGRAL CAMIL 1KG',
          code: '7891006',
          quantity: 1,
          unit: 'UN',
          unitPriceCents: 881,
          totalPriceCents: 881,
        },
        {
          name: 'FEIJAO PRETO COMBRASIL 1KG',
          code: '7891007',
          quantity: 1,
          unit: 'UN',
          unitPriceCents: 900,
          totalPriceCents: 900,
        },
      ],
    };
  }

  return {
    accessKey,
    uf: 'RJ',
    storeName: 'SUPERMERCADO ZONA SUL S/A - COPACABANA',
    storeCnpj: '33.000.118/0012-45',
    storeAddress: 'Av. Nossa Senhora de Copacabana, 936 - Rio de Janeiro - RJ',
    issuedAt: nowIso,
    totalAmountCents: 14670,
    discountAmountCents: 320,
    paymentMethod: 'Cartão de Crédito',
    items: [
      {
        name: 'REFRIGERANTE COCA COLA 2L',
        code: '7894900011517',
        quantity: 2,
        unit: 'UN',
        unitPriceCents: 1099,
        totalPriceCents: 2198,
      },
      {
        name: 'BISCOITO RECHEADO OREO 144G',
        code: '7622210811349',
        quantity: 3,
        unit: 'UN',
        unitPriceCents: 599,
        totalPriceCents: 1797,
      },
      {
        name: 'SALGADINHO DORITOS QUEIJO NACHO 140G',
        code: '7892840254442',
        quantity: 2,
        unit: 'UN',
        unitPriceCents: 1399,
        totalPriceCents: 2798,
      },
      {
        name: 'LASANHA CONGELADA BOLONHESA 600G',
        code: '7891515432109',
        quantity: 1,
        unit: 'UN',
        unitPriceCents: 1899,
        totalPriceCents: 1899,
      },
      {
        name: 'TOMATE ITALIANO KG',
        code: '100231',
        quantity: 1.15,
        unit: 'KG',
        unitPriceCents: 990,
        totalPriceCents: 1139,
      },
      {
        name: 'PATINHO BOVINO MOIDO KG',
        code: '200452',
        quantity: 0.85,
        unit: 'KG',
        unitPriceCents: 4190,
        totalPriceCents: 3562,
      },
      {
        name: 'DETERGENTE YPE NEUTRO 500ML',
        code: '7896098900208',
        quantity: 4,
        unit: 'UN',
        unitPriceCents: 399,
        totalPriceCents: 1597,
      },
    ],
  };
}

function abortableDelay(delayMs: number, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (delayMs > timeoutMs) {
      const timer = setTimeout(() => {
        reject(new SefazTimeoutError(timeoutMs));
      }, timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
      return;
    }

    const timer = setTimeout(() => {
      resolve();
    }, delayMs);
    if (typeof timer.unref === 'function') timer.unref();
  });
}
