import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI, Type } from '@google/genai';
import {
  ItemCategory,
  ItemCategorySchema,
  NovaGroup,
  NovaGroupSchema,
  NutritionalGoal,
  ParsedSefazItemDto,
  ParsedSefazReceiptDto,
  SmartSwapDto,
} from '@sefaz/contracts';

export interface AnalyzedItemClassification {
  category: ItemCategory;
  novaGroup: NovaGroup;
}

export interface ReceiptAiAnalysisResult {
  modelUsed: string;
  items: AnalyzedItemClassification[];
  nutritionalScore: number;
  financialScore: number;
  summary: string;
  nutritionalHighlights: string[];
  financialHighlights: string[];
  smartSwaps: SmartSwapDto[];
}

export interface UserAnalysisContext {
  monthlyBudgetCents: number;
  currentMonthSpentBeforeCents: number;
  nutritionalGoal: NutritionalGoal;
}

@Injectable()
export class AiFeedbackService {
  private readonly logger = new Logger(AiFeedbackService.name);
  private readonly geminiClient: GoogleGenAI | null;
  private readonly modelId: string;

  constructor(configService: ConfigService) {
    const apiKey = configService.get<string>('GEMINI_API_KEY')?.trim();
    this.modelId =
      configService.get<string>('GEMINI_MODEL')?.trim() || 'gemini-3.1-flash-lite-preview';

    this.geminiClient = apiKey ? new GoogleGenAI({ apiKey }) : null;
  }

  async analyzeReceipt(
    receipt: ParsedSefazReceiptDto,
    context: UserAnalysisContext,
  ): Promise<ReceiptAiAnalysisResult> {
    const heuristic = this.computeHeuristicAnalysis(receipt, context);

    if (!this.geminiClient) {
      return heuristic;
    }

    try {
      const itemsPromptList = receipt.items.map((item, index) => ({
        index,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        unitPriceReais: (item.unitPriceCents / 100).toFixed(2),
        totalPriceReais: (item.totalPriceCents / 100).toFixed(2),
      }));

      const prompt = [
        'Voce e um consultor especialista em nutricao (baseado no Guia Alimentar para a Populacao Brasileira / classificacao NOVA) e financas domesticas no Brasil.',
        `Analise este cupom fiscal NFC-e do estabelecimento "${receipt.storeName}" no valor total de R$ ${(receipt.totalAmountCents / 100).toFixed(2)} (descontos: R$ ${(receipt.discountAmountCents / 100).toFixed(2)}).`,
        `Contexto do usuario: Orcamento mensal = R$ ${(context.monthlyBudgetCents / 100).toFixed(2)}, Ja gasto no mes antes desta nota = R$ ${(context.currentMonthSpentBeforeCents / 100).toFixed(2)}, Objetivo = ${context.nutritionalGoal}.`,
        'Classifique cada item pelo seu indice exato em category e novaGroup, calcule nutritionalScore (0-100) e financialScore (0-100), escreva um resumo direto em portugues do Brasil, 2 a 4 destaques nutricionais, 2 a 4 destaques financeiros e ate 3 sugestoes praticas de substituicao (smartSwaps) com economia estimada em centavos.',
        `Itens da nota: ${JSON.stringify(itemsPromptList)}`,
      ].join('\n');

      const response = await this.geminiClient.models.generateContent({
        model: this.modelId,
        contents: prompt,
        config: {
          temperature: 0.25,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            required: [
              'items',
              'nutritionalScore',
              'financialScore',
              'summary',
              'nutritionalHighlights',
              'financialHighlights',
              'smartSwaps',
            ],
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ['index', 'category', 'novaGroup'],
                  properties: {
                    index: { type: Type.INTEGER },
                    category: {
                      type: Type.STRING,
                      enum: ItemCategorySchema.options,
                    },
                    novaGroup: {
                      type: Type.STRING,
                      enum: NovaGroupSchema.options,
                    },
                  },
                },
              },
              nutritionalScore: { type: Type.INTEGER },
              financialScore: { type: Type.INTEGER },
              summary: { type: Type.STRING },
              nutritionalHighlights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              financialHighlights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              smartSwaps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: [
                    'originalItem',
                    'suggestedAlternative',
                    'estimatedSavingsCents',
                    'healthBenefit',
                  ],
                  properties: {
                    originalItem: { type: Type.STRING },
                    suggestedAlternative: { type: Type.STRING },
                    estimatedSavingsCents: { type: Type.INTEGER },
                    healthBenefit: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        return heuristic;
      }

      const parsedJson = JSON.parse(rawText);
      const byIndex = new Map<number, AnalyzedItemClassification>();
      if (Array.isArray(parsedJson.items)) {
        for (const entry of parsedJson.items) {
          const catParsed = ItemCategorySchema.safeParse(entry?.category);
          const novaParsed = NovaGroupSchema.safeParse(entry?.novaGroup);
          if (typeof entry?.index === 'number' && catParsed.success && novaParsed.success) {
            byIndex.set(entry.index, {
              category: catParsed.data,
              novaGroup: novaParsed.data,
            });
          }
        }
      }

      const mergedItems = receipt.items.map(
        (_, idx) => byIndex.get(idx) ?? heuristic.items[idx],
      );

      return {
        modelUsed: this.modelId,
        items: mergedItems,
        nutritionalScore: clampScore(parsedJson.nutritionalScore, heuristic.nutritionalScore),
        financialScore: clampScore(parsedJson.financialScore, heuristic.financialScore),
        summary:
          typeof parsedJson.summary === 'string' && parsedJson.summary.trim()
            ? parsedJson.summary.trim()
            : heuristic.summary,
        nutritionalHighlights:
          Array.isArray(parsedJson.nutritionalHighlights) &&
          parsedJson.nutritionalHighlights.length > 0
            ? parsedJson.nutritionalHighlights.slice(0, 5).map(String)
            : heuristic.nutritionalHighlights,
        financialHighlights:
          Array.isArray(parsedJson.financialHighlights) && parsedJson.financialHighlights.length > 0
            ? parsedJson.financialHighlights.slice(0, 5).map(String)
            : heuristic.financialHighlights,
        smartSwaps:
          Array.isArray(parsedJson.smartSwaps) && parsedJson.smartSwaps.length > 0
            ? parsedJson.smartSwaps.slice(0, 4).map((s: Record<string, unknown>) => ({
                originalItem: String(s.originalItem ?? ''),
                suggestedAlternative: String(s.suggestedAlternative ?? ''),
                estimatedSavingsCents: Math.max(0, Math.round(Number(s.estimatedSavingsCents) || 0)),
                healthBenefit: String(s.healthBenefit ?? ''),
              }))
            : heuristic.smartSwaps,
      };
    } catch (err) {
      this.logger.warn(
        `Falha ao consultar Gemini (${this.modelId}); aplicando motor heuristico local: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return heuristic;
    }
  }

  computeHeuristicAnalysis(
    receipt: ParsedSefazReceiptDto,
    context: UserAnalysisContext,
  ): ReceiptAiAnalysisResult {
    const classified = receipt.items.map((item) => classifyBrazilianItem(item));

    let foodSpendCents = 0;
    let healthySpendCents = 0;
    let ultraSpendCents = 0;
    const ultraItems: Array<{ item: ParsedSefazItemDto }> = [];

    receipt.items.forEach((item, idx) => {
      const c = classified[idx];
      if (c.novaGroup !== 'NAO_ALIMENTAR') {
        foodSpendCents += item.totalPriceCents;
        if (c.novaGroup === 'IN_NATURA' || c.novaGroup === 'MINIMAMENTE_PROCESSADO') {
          healthySpendCents += item.totalPriceCents;
        } else if (c.novaGroup === 'ULTRAPROCESSADO') {
          ultraSpendCents += item.totalPriceCents;
          ultraItems.push({ item });
        }
      }
    });

    const healthyRatio = foodSpendCents > 0 ? healthySpendCents / foodSpendCents : 0.7;
    const ultraRatio = foodSpendCents > 0 ? ultraSpendCents / foodSpendCents : 0;

    const nutritionalScore = clampScore(
      Math.round(55 + healthyRatio * 45 - ultraRatio * 50),
      70,
    );

    const projectedMonthSpend = context.currentMonthSpentBeforeCents + receipt.totalAmountCents;
    const budgetRatio =
      context.monthlyBudgetCents > 0 ? projectedMonthSpend / context.monthlyBudgetCents : 0.5;
    const ultraTotalShare =
      receipt.totalAmountCents > 0 ? ultraSpendCents / receipt.totalAmountCents : 0;
    const discountBonus = receipt.discountAmountCents > 0 ? 5 : 0;

    let rawFinancial = 85 - Math.round(ultraTotalShare * 35) + discountBonus;
    if (budgetRatio > 1) {
      rawFinancial -= Math.min(30, Math.round((budgetRatio - 1) * 60));
    } else if (budgetRatio > 0.85) {
      rawFinancial -= 8;
    }
    const financialScore = clampScore(rawFinancial, 75);

    const healthyPct = Math.round(healthyRatio * 100);
    const ultraPct = Math.round(ultraRatio * 100);

    const summary =
      nutritionalScore >= 75
        ? `Excelente cesta! ${healthyPct}% dos alimentos comprados sao in natura ou minimamente processados, alinhados a boa saude e bom custo-beneficio por nutriente.`
        : nutritionalScore >= 50
          ? `Compra equilibrada com pontos de atencao: ${healthyPct}% em alimentos naturais, mas ${ultraPct}% do gasto alimentar foi destinado a ultraprocessados.`
          : `Alerta nutricional e financeiro: ${ultraPct}% do valor alimentar desta nota concentrou-se em ultraprocessados, elevando o custo da compra e reduzindo a densidade nutricional.`;

    const nutritionalHighlights: string[] = [
      `${healthyPct}% do investimento alimentar em itens in natura ou minimamente processados.`,
    ];
    if (ultraPct > 0) {
      nutritionalHighlights.push(
        `Ultraprocessados representaram ${ultraPct}% dos alimentos (R$ ${(ultraSpendCents / 100).toFixed(2)}).`,
      );
    } else {
      nutritionalHighlights.push('Nenhum alimento ultraprocessado identificado nesta compra!');
    }

    const financialHighlights: string[] = [];
    if (context.monthlyBudgetCents > 0) {
      financialHighlights.push(
        `Esta compra representa ${Math.round((receipt.totalAmountCents / context.monthlyBudgetCents) * 100)}% do seu orcamento mensal (acumulado no mes: ${Math.round(budgetRatio * 100)}%).`,
      );
    }
    if (receipt.discountAmountCents > 0) {
      financialHighlights.push(
        `Voce economizou R$ ${(receipt.discountAmountCents / 100).toFixed(2)} em descontos diretos na nota.`,
      );
    }
    if (ultraSpendCents > 0) {
      financialHighlights.push(
        `Reduzir metade dos itens ultraprocessados liberaria R$ ${(ultraSpendCents / 200).toFixed(2)} nesta mesma ida ao mercado.`,
      );
    }

    const smartSwaps: SmartSwapDto[] = ultraItems.slice(0, 3).map(({ item }) => ({
      originalItem: item.name,
      suggestedAlternative: suggestHealthySwap(item.name),
      estimatedSavingsCents: Math.round(item.totalPriceCents * 0.35),
      healthBenefit:
        'Reduz acucares adicionados, sodio e aditivos quimicos, aumentando saciedade real.',
    }));

    return {
      modelUsed: `${this.modelId} (heuristica-local)`,
      items: classified,
      nutritionalScore,
      financialScore,
      summary,
      nutritionalHighlights,
      financialHighlights,
      smartSwaps,
    };
  }
}

function classifyBrazilianItem(item: ParsedSefazItemDto): AnalyzedItemClassification {
  const n = item.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  if (
    /DETERGENTE|SABAO|AMACIANTE|DESINFETANTE|AGUA SANITARIA|ESPONJA|PAPEL TOALHA|SACO LIXO|LIMPADOR/.test(
      n,
    )
  ) {
    return { category: 'LIMPEZA_CASA', novaGroup: 'NAO_ALIMENTAR' };
  }
  if (/SHAMPOO|CONDICIONADOR|SABONETE|CREME DENTAL|DESODORANTE|PAPEL HIGIENICO|FRALDA/.test(n)) {
    return { category: 'HIGIENE_PESSOAL', novaGroup: 'NAO_ALIMENTAR' };
  }
  if (
    /REFRIGERANTE|COCA COLA|GUARANA|FANTA|PEPSI|BISCOITO RECHEADO|OREO|SALGADINHO|DORITOS|RUFFLES|LASANHA CONGELADA|NUGGETS|SALSICHA|MIOJO|MACARRAO INSTANTANEO|CHOCOLATE|SORVETE|BOMBOM|ACHOCOLATADO/.test(
      n,
    )
  ) {
    const isDrink = /REFRIGERANTE|COCA COLA|GUARANA|FANTA|PEPSI|NECTAR/.test(n);
    return {
      category: isDrink ? 'BEBIDAS' : 'ULTRAPROCESSADOS_DOCES',
      novaGroup: 'ULTRAPROCESSADO',
    };
  }
  if (
    /BANANA|MAMAO|MACA|LARANJA|TOMATE|ALFACE|BROCOLIS|CENOURA|BATATA|CEBOLA|ALHO|ABACATE|LIMAO|MORANGO|UVA|MANGA|COUVE|ABOBRINHA|HORTIFRUTI|VERDURA|FRUTA/.test(
      n,
    )
  ) {
    return { category: 'HORTIFRUTI', novaGroup: 'IN_NATURA' };
  }
  if (
    /FRANGO|PEITO|PATINHO|CARNE|ACEM|ALCATRA|PEIXE|TILAPIA|SALMAO|OVO|OVOS|LOMBO|FILE/.test(n)
  ) {
    return { category: 'PROTEINAS', novaGroup: 'IN_NATURA' };
  }
  if (/ARROZ|FEIJAO|AVEIA|LENTILHA|GRAO DE BICO|QUINOA|FARINHA DE MANDIOCA|TAPIOCA|MILHO/.test(n)) {
    return { category: 'GRAOS_CEREAIS', novaGroup: 'MINIMAMENTE_PROCESSADO' };
  }
  if (/LEITE|IOGURTE NATURAL|QUEIJO|RICOTA|MANTEIGA|REQUEIJAO/.test(n)) {
    const isUltra = /REQUEIJAO|BEBIDA LACTEA/.test(n);
    return {
      category: 'LATICINIOS',
      novaGroup: isUltra ? 'ULTRAPROCESSADO' : 'PROCESSADO',
    };
  }
  if (/PAO|MACARRAO|MASSA|TORRADA|BOLO/.test(n)) {
    const isMinimal = /MACARRAO|MASSA/.test(n);
    return {
      category: 'PADARIA_MASSAS',
      novaGroup: isMinimal ? 'MINIMAMENTE_PROCESSADO' : 'PROCESSADO',
    };
  }
  if (/AZEITE|OLEO|SAL|ACUCAR|VINAGRE|TEMPERO|CAFE/.test(n)) {
    const isMinimal = /CAFE/.test(n);
    return {
      category: 'MERCEARIA_TEMPEROS',
      novaGroup: isMinimal ? 'MINIMAMENTE_PROCESSADO' : 'INGREDIENTE_CULINARIO',
    };
  }
  if (/AGUA MINERAL|SUCO INTEGRAL|CHA/.test(n)) {
    return { category: 'BEBIDAS', novaGroup: 'MINIMAMENTE_PROCESSADO' };
  }

  return { category: 'OUTROS', novaGroup: 'MINIMAMENTE_PROCESSADO' };
}

function suggestHealthySwap(itemName: string): string {
  const upper = itemName.toUpperCase();
  if (/REFRIGERANTE|COCA|GUARANA|PEPSI|FANTA/.test(upper)) {
    return 'Água com gás + limão espremido ou suco de uva integral 100%';
  }
  if (/BISCOITO|OREO|BOLACHA|CHOCOLATE/.test(upper)) {
    return 'Frutas da estação com aveia em flocos ou mix de castanhas naturais';
  }
  if (/SALGADINHO|DORITOS|RUFFLES/.test(upper)) {
    return 'Milho de pipoca estourado na panela ou grão-de-bico assado crocante';
  }
  if (/LASANHA|CONGELAD|NUGGETS|SALSICHA/.test(upper)) {
    return 'Filé de frango ou carne moída fresca preparada com molho de tomate caseiro';
  }
  return 'Versão in natura ou minimamente processada equivalente';
}

function clampScore(value: unknown, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}
