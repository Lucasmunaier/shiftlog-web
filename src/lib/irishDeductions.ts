import { PayPeriodType, TaxStatus } from '../types/shiftlog';

/**
 * Estimativa de descontos na folha irlandesa (PAYE, USC, PRSI Class A).
 *
 * Regras 2026 (Revenue, verificadas em dez/2026):
 * - PAYE: 20% até o standard rate cut-off anual (solteiro €44.000;
 *   casado um rendimento €53.000), 40% acima. Tax credits anuais
 *   (pessoal €2.000 + PAYE €2.000 = €4.000) prorrateados pelo período.
 * - USC: 0,5% até €12.012/ano, 2% até €28.700, 3% até €70.044, 8% acima;
 *   sem USC se a renda anual for ≤ €13.000. Bandas prorrateadas.
 * - PRSI Class A (funcionário): 4,2% até 30/09/2026, 4,35% de
 *   01/10/2026 em diante (pela data final do período). Sem PRSI se o
 *   ganho semanal for ≤ €352; crédito de até €12/semana entre
 *   €352,01 e €424 (reduz 1/6 do excedente sobre €352).
 * - Emergency tax (simplificado): sem tax credits.
 *
 * É uma ESTIMATIVA para conferência de payslip — não é aconselhamento
 * fiscal nem substitui o cálculo oficial da Revenue/empregador.
 */

export interface IrishDeductionSettings {
  taxStatus: TaxStatus;
  annualTaxCredits: number;
  emergencyTax: boolean;
  otherDeductionsPercent: number;
  otherDeductionsFixed: number;
}

export const DEFAULT_DEDUCTION_SETTINGS: IrishDeductionSettings = {
  taxStatus: 'single',
  annualTaxCredits: 4000,
  emergencyTax: false,
  otherDeductionsPercent: 0,
  otherDeductionsFixed: 0,
};

export interface DeductionBreakdown {
  gross: number;
  paye: number;
  usc: number;
  prsi: number;
  other: number;
  totalDeductions: number;
  net: number;
  /** Alíquota PRSI aplicada (0.042 ou 0.0435), para exibição/testes. */
  prsiRate: number;
}

export type DeductionPeriodType = PayPeriodType | 'custom';

const PERIODS_PER_YEAR: Record<PayPeriodType, number> = {
  weekly: 52,
  biweekly: 26,
  monthly: 12,
};

const STANDARD_RATE_CUTOFF: Record<TaxStatus, number> = {
  single: 44000,
  married_one_income: 53000,
};

// Bandas anuais do USC: [limite superior anual, alíquota]
const USC_BANDS: Array<[number, number]> = [
  [12012, 0.005],
  [28700, 0.02],
  [70044, 0.03],
  [Number.POSITIVE_INFINITY, 0.08],
];
const USC_EXEMPT_ANNUAL = 13000;

const PRSI_WEEKLY_THRESHOLD = 352;
const PRSI_CREDIT_MAX_WEEKLY = 12;
const PRSI_CREDIT_UPPER_WEEKLY = 424;
const PRSI_RATE_BEFORE = 0.042;
const PRSI_RATE_FROM = 0.0435;
const PRSI_RATE_CHANGE_ISO = '2026-10-01';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function clampNonNegative(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, value));
}

export function settingsFromProfile(profile: {
  taxStatus?: TaxStatus;
  annualTaxCredits?: number;
  emergencyTax?: boolean;
  otherDeductionsPercent?: number;
  otherDeductionsFixed?: number;
}): IrishDeductionSettings {
  return {
    taxStatus: profile.taxStatus === 'married_one_income' ? 'married_one_income' : 'single',
    annualTaxCredits:
      profile.annualTaxCredits === undefined
        ? DEFAULT_DEDUCTION_SETTINGS.annualTaxCredits
        : clampNonNegative(profile.annualTaxCredits, 100000),
    emergencyTax: Boolean(profile.emergencyTax),
    otherDeductionsPercent: clampNonNegative(profile.otherDeductionsPercent ?? 0, 100),
    otherDeductionsFixed: clampNonNegative(profile.otherDeductionsFixed ?? 0, 100000),
  };
}

/**
 * Estima os descontos de um período.
 *
 * @param gross Bruto do período (turnos + gorjetas).
 * @param periodType Tipo do período; 'custom' usa `periodDays`.
 * @param settings Configurações fiscais do usuário.
 * @param options.periodEndIso Data final do período (define a alíquota PRSI).
 * @param options.periodDays Dias do período quando periodType é 'custom'.
 */
export function estimateIrishDeductions(
  gross: number,
  periodType: DeductionPeriodType,
  settings: IrishDeductionSettings,
  options: { periodEndIso?: string; periodDays?: number } = {}
): DeductionBreakdown {
  const safeGross = clampNonNegative(gross, 10000000);
  const periodsPerYear =
    periodType === 'custom'
      ? 365 / Math.max(1, Math.round(options.periodDays ?? 7))
      : PERIODS_PER_YEAR[periodType];
  const weeksInPeriod = 52 / periodsPerYear;

  // PAYE
  const cutoff = STANDARD_RATE_CUTOFF[settings.taxStatus] / periodsPerYear;
  const payeBeforeCredits =
    Math.min(safeGross, cutoff) * 0.2 + Math.max(0, safeGross - cutoff) * 0.4;
  const credits = settings.emergencyTax
    ? 0
    : clampNonNegative(settings.annualTaxCredits, 100000) / periodsPerYear;
  const paye = round2(Math.max(0, payeBeforeCredits - credits));

  // USC (bandas prorrateadas; isenção pela renda anual equivalente)
  let usc = 0;
  if (safeGross * periodsPerYear > USC_EXEMPT_ANNUAL) {
    let remaining = safeGross;
    let previousLimit = 0;
    for (const [annualLimit, rate] of USC_BANDS) {
      if (remaining <= 0) break;
      const bandWidth =
        annualLimit === Number.POSITIVE_INFINITY
          ? remaining
          : (annualLimit - previousLimit) / periodsPerYear;
      const taxable = Math.min(remaining, bandWidth);
      usc += taxable * rate;
      remaining -= taxable;
      previousLimit = annualLimit;
    }
  }
  usc = round2(usc);

  // PRSI Class A (limiar e crédito são semanais)
  const prsiRate =
    options.periodEndIso && options.periodEndIso >= PRSI_RATE_CHANGE_ISO
      ? PRSI_RATE_FROM
      : options.periodEndIso
        ? PRSI_RATE_BEFORE
        : PRSI_RATE_FROM;
  const weeklyGross = safeGross / weeksInPeriod;
  let prsi = 0;
  if (weeklyGross > PRSI_WEEKLY_THRESHOLD) {
    let weeklyCredit = 0;
    if (weeklyGross <= PRSI_CREDIT_UPPER_WEEKLY) {
      weeklyCredit = Math.max(
        0,
        PRSI_CREDIT_MAX_WEEKLY - (weeklyGross - PRSI_WEEKLY_THRESHOLD) / 6
      );
    }
    prsi = Math.max(0, safeGross * prsiRate - weeklyCredit * weeksInPeriod);
  }
  prsi = round2(prsi);

  // Outros descontos configurados (ex.: pensão, sindicato)
  const other = round2(
    safeGross * (clampNonNegative(settings.otherDeductionsPercent, 100) / 100) +
      clampNonNegative(settings.otherDeductionsFixed, 100000)
  );

  const totalDeductions = round2(paye + usc + prsi + other);
  return {
    gross: round2(safeGross),
    paye,
    usc,
    prsi,
    other,
    totalDeductions,
    net: round2(safeGross - totalDeductions),
    prsiRate,
  };
}
