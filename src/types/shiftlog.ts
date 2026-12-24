export type CurrencyCode = 'EUR' | 'GBP' | 'USD' | 'BRL' | 'AUD' | 'CAD';
export type ThemeMode = 'dark' | 'light';
export type ShiftSource = 'manual' | 'clock' | 'ocr';
export type AppTab = 'home' | 'calendar' | 'clock' | 'report' | 'jobs' | 'settings';
export type PayPeriodType = 'weekly' | 'biweekly' | 'monthly';
export type TaxStatus = 'single' | 'married_one_income';

/** Valores digitados do payslip real para conferência detalhada. */
export interface PayslipCheckDetail {
  gross?: number;
  /** Pode ser negativo (reembolso de tax credits acumulados). */
  paye?: number;
  usc?: number;
  prsi?: number;
  net?: number;
  /** Horas do payslip (Units), quando importadas do PDF/foto. */
  basicHours?: number;
  sundayHours?: number;
  /** Semana do ano (Period) e data de pagamento do payslip importado. */
  periodWeek?: number;
  payDate?: string;
}

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  locale: string;
}

export const CURRENCIES: CurrencyConfig[] = [
  { code: 'EUR', symbol: '€', label: '€ EUR', locale: 'pt-PT' },
  { code: 'GBP', symbol: '£', label: '£ GBP', locale: 'en-GB' },
  { code: 'USD', symbol: '$', label: '$ USD', locale: 'en-US' },
  { code: 'BRL', symbol: 'R$', label: 'R$ BRL', locale: 'pt-BR' },
  { code: 'AUD', symbol: 'A$', label: 'A$ AUD', locale: 'en-AU' },
  { code: 'CAD', symbol: 'C$', label: 'C$ CAD', locale: 'en-CA' },
];

export const CURRENCY_MAP: Record<CurrencyCode, CurrencyConfig> = {
  EUR: CURRENCIES[0],
  GBP: CURRENCIES[1],
  USD: CURRENCIES[2],
  BRL: CURRENCIES[3],
  AUD: CURRENCIES[4],
  CAD: CURRENCIES[5],
};

export const JOB_COLORS = [
  '#2979FF',
  '#34D399',
  '#F472B6',
  '#FBBF24',
  '#60A5FA',
  '#A78BFA',
  '#F87171',
  '#2DD4BF',
];

export const SCHEMA_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  TIME_PATTERN: /^\d{2}:\d{2}$/,
  HEX_COLOR_PATTERN: /^#[0-9a-fA-F]{6}$/,
  NAME_MAX: 120,
  NOTES_MAX: 1000,
  MAX_HOURLY_RATE: 100000,
  MAX_TIPS: 100000,
  MAX_BREAK_MINUTES: 480,
  MAX_RAW_MINUTES: 2880,
} as const;

export type LanguageCode = 'pt' | 'en' | 'es';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  flag: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'pt', label: 'Português', flag: '🇧🇷' },
  { code: 'en', label: 'English', flag: '🇮🇪' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
];

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  workerName: string;
  currency: CurrencyCode;
  language: LanguageCode;
  onboardingCompleted: boolean;
  theme: ThemeMode;
  activeClockJobId: string;
  activeClockStartMillis: number;
  activeClockBreakMinutes: number;
  activeBreakStartMillis: number;
  /** Optional Phase 1 preferences; absent on older profiles (defaults apply). */
  weeklyHoursLimit?: number; // hours/week; 0 disables the meter; default 20
  payPeriodType?: PayPeriodType; // default 'weekly' (Mon-Sun, paid Monday)
  payPeriodCloseDay?: number; // monthly: 1-31 or 0 = last day; weekly/biweekly: weekday 1=Mon..7=Sun
  paydayDay?: number; // monthly: 1-31; weekly/biweekly: weekday 1=Mon..7=Sun
  // period key -> amount received (legacy) or detailed payslip values
  payslipChecks?: Record<string, number | PayslipCheckDetail>;
  /** Optional Irish deduction estimate preferences; defaults apply when absent. */
  taxStatus?: TaxStatus; // default 'single'
  annualTaxCredits?: number; // default 4000 (personal + PAYE credits)
  emergencyTax?: boolean; // default false; estimate without tax credits
  otherDeductionsPercent?: number; // % of gross per period; default 0
  otherDeductionsFixed?: number; // fixed amount per period; default 0
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Job {
  id: string;
  ownerId: string;
  name: string;
  initials: string;
  hourlyRate: number;
  sundayRate?: number;
  defaultBreakMinutes: number;
  unpaidBreak: boolean;
  color: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JobInput {
  name: string;
  initials: string;
  hourlyRate: number;
  sundayRate?: number;
  defaultBreakMinutes: number;
  unpaidBreak: boolean;
  color: string;
}

export interface Shift {
  id: string;
  ownerId: string;
  jobId: string;
  jobName: string;
  jobInitials: string;
  jobColor: string;
  date: string;
  startTime: string;
  endTime: string;
  startMillis: number;
  endMillis: number;
  breakMinutes: number;
  unpaidBreak: boolean;
  hourlyRate: number;
  tips: number;
  rawMinutes: number;
  paidMinutes: number;
  basePay: number;
  totalPay: number;
  notes: string;
  source: ShiftSource;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShiftInput {
  jobId: string;
  jobName: string;
  jobInitials: string;
  jobColor: string;
  date: string;
  startTime: string;
  endTime: string;
  startMillis: number;
  endMillis: number;
  breakMinutes: number;
  unpaidBreak: boolean;
  hourlyRate: number;
  tips: number;
  rawMinutes: number;
  paidMinutes: number;
  basePay: number;
  totalPay: number;
  notes: string;
  source: ShiftSource;
}

export interface OcrScannedShift {
  tempId: string;
  selected: boolean;
  date: string;
  startTime: string;
  endTime: string;
  notes: string;
  confidence: 'alta' | 'media' | 'baixa';
}

export interface ScanRosterResponse {
  detectedLocation: string;
  detectedMonth: string;
  warnings: string[];
  shifts: Array<Omit<OcrScannedShift, 'tempId' | 'selected'>>;
}
