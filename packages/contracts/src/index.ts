import { initContract } from '@ts-rest/core';
import { authContract } from './contracts/auth.contract';
import { receiptsContract } from './contracts/receipts.contract';
import { analyticsContract, healthContract } from './contracts/analytics.contract';

export * from './schemas/auth.schema';
export * from './schemas/receipt.schema';
export * from './schemas/analytics.schema';
export * from './contracts/auth.contract';
export * from './contracts/receipts.contract';
export * from './contracts/analytics.contract';

const c = initContract();

export const apiContract = c.router(
  {
    health: healthContract,
    auth: authContract,
    receipts: receiptsContract,
    analytics: analyticsContract,
  },
  {
    pathPrefix: '/api/v1',
    strictStatusCodes: true,
  },
);

export const CATEGORY_LABELS: Record<string, string> = {
  HORTIFRUTI: 'Hortifrúti & Naturais',
  PROTEINAS: 'Carnes, Ovos & Proteínas',
  LATICINIOS: 'Laticínios & Queijos',
  GRAOS_CEREAIS: 'Grãos, Arroz, Feijão & Integrais',
  PADARIA_MASSAS: 'Padaria & Massas',
  BEBIDAS: 'Bebidas & Sucos',
  ULTRAPROCESSADOS_DOCES: 'Ultraprocessados, Snacks & Doces',
  MERCEARIA_TEMPEROS: 'Mercearia & Ingredientes',
  LIMPEZA_CASA: 'Limpeza & Casa',
  HIGIENE_PESSOAL: 'Higiene Pessoal',
  OUTROS: 'Outros Itens',
};

export const NOVA_GROUP_LABELS: Record<string, string> = {
  IN_NATURA: 'In Natura',
  MINIMAMENTE_PROCESSADO: 'Minimamente Processado',
  INGREDIENTE_CULINARIO: 'Ingrediente Culinário',
  PROCESSADO: 'Processado',
  ULTRAPROCESSADO: 'Ultraprocessado',
  NAO_ALIMENTAR: 'Não Alimentar',
};
