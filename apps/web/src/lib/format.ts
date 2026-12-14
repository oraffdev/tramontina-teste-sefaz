import type { NovaGroup, NutritionalGoal, ReceiptStatus } from '@sefaz/contracts';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatCentsToBrl(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return 'R$ --';
  return brlFormatter.format(cents / 100);
}

export function formatDateTimeBr(iso: string | null | undefined): string {
  if (!iso) return 'Aguardando SEFAZ';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Data indisponível';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatTimeOnlyBr(iso: string | null | undefined): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function getScoreTone(score: number | null | undefined): {
  bg: string;
  text: string;
  ring: string;
  label: string;
} {
  if (score === null || score === undefined) {
    return {
      bg: 'bg-slate-100',
      text: 'text-slate-600',
      ring: 'ring-slate-200',
      label: 'Pendente',
    };
  }
  if (score >= 75) {
    return {
      bg: 'bg-emerald-50',
      text: 'text-emerald-700',
      ring: 'ring-emerald-200',
      label: 'Saudável',
    };
  }
  if (score >= 50) {
    return {
      bg: 'bg-amber-50',
      text: 'text-amber-700',
      ring: 'ring-amber-200',
      label: 'Atenção',
    };
  }
  return {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    ring: 'ring-rose-200',
    label: 'Crítico',
  };
}

export function getStatusMeta(status: ReceiptStatus): {
  label: string;
  badgeClass: string;
  isPending: boolean;
} {
  switch (status) {
    case 'COMPLETED':
      return {
        label: 'Concluída',
        badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
        isPending: false,
      };
    case 'QUEUED':
      return {
        label: 'Na fila SEFAZ',
        badgeClass: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
        isPending: true,
      };
    case 'PROCESSING':
      return {
        label: 'Consultando (10s)...',
        badgeClass: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
        isPending: true,
      };
    case 'COOLDOWN_RETRY':
      return {
        label: 'Aguardando 5 min',
        badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
        isPending: true,
      };
    case 'MANUAL_REVIEW':
      return {
        label: 'Requer revisão',
        badgeClass: 'bg-orange-50 text-orange-700 ring-1 ring-orange-200',
        isPending: false,
      };
    case 'FAILED':
    default:
      return {
        label: 'Falha na consulta',
        badgeClass: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
        isPending: false,
      };
  }
}

export function getNovaBadgeMeta(nova: NovaGroup): {
  shortLabel: string;
  className: string;
} {
  switch (nova) {
    case 'IN_NATURA':
      return {
        shortLabel: 'In Natura',
        className: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
      };
    case 'MINIMAMENTE_PROCESSADO':
      return {
        shortLabel: 'Min. Processado',
        className: 'bg-teal-50 text-teal-700 ring-1 ring-teal-200',
      };
    case 'INGREDIENTE_CULINARIO':
      return {
        shortLabel: 'Ingrediente',
        className: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
      };
    case 'PROCESSADO':
      return {
        shortLabel: 'Processado',
        className: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
      };
    case 'ULTRAPROCESSADO':
      return {
        shortLabel: 'Ultraprocessado',
        className: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
      };
    case 'NAO_ALIMENTAR':
    default:
      return {
        shortLabel: 'Casa / Higiene',
        className: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
      };
  }
}

export const NUTRITIONAL_GOAL_LABELS: Record<NutritionalGoal, string> = {
  BALANCED: 'Alimentação Equilibrada (Guia Alimentar)',
  LOW_ULTRAPROCESSED: 'Reduzir Ultraprocessados & Açúcares',
  WEIGHT_LOSS: 'Emagrecimento Saudável & Saciedade',
  MUSCLE_GAIN: 'Foco em Proteínas & Ganho Muscular',
  FAMILY_ECONOMY: 'Máxima Economia Familiar Saudável',
};
