import { CURRENCY_MAP, CurrencyCode, Job, LanguageCode } from '../types/shiftlog';

export const MONTH_NAMES_LOWER_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

export const MONTH_NAMES_LOWER_EN = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

export const MONTH_NAMES_LOWER_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export const WEEKDAY_ABBR_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAY_ABBR_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAY_ABBR_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export const WEEKDAY_MON_FIRST_PT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const WEEKDAY_MON_FIRST_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAY_MON_FIRST_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIso(): string {
  return toIsoDate(new Date());
}

export function formatDateBR(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function isSunday(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.getDay() === 0;
}

export function getJobRateForDate(job: Job | null | undefined, isoDate: string): number {
  if (!job) return 14.15;
  if (isSunday(isoDate) && typeof job.sundayRate === 'number' && job.sundayRate > 0) {
    return job.sundayRate;
  }
  return typeof job.hourlyRate === 'number' && job.hourlyRate >= 0 ? job.hourlyRate : 14.15;
}

export function formatDateWithWeekday(isoDate: string, lang: LanguageCode = 'pt'): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const dayIndex = dt.getDay();
  const abbrList = lang === 'en' ? WEEKDAY_ABBR_EN : lang === 'es' ? WEEKDAY_ABBR_ES : WEEKDAY_ABBR_PT;
  const abbr = abbrList[dayIndex] || '';
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y} (${abbr})`;
}

export function getJobInitials(name: string): string {
  const clean = name.trim().replace(/[^a-zA-Z0-9À-ÿ\s]/g, '');
  if (!clean) return 'JB';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function getFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/).filter(Boolean)[0] ?? '';
  return first;
}

export function formatMoney(amount: number, currencyCode: CurrencyCode = 'EUR'): string {
  const cfg = CURRENCY_MAP[currencyCode] ?? CURRENCY_MAP.EUR;
  const safe = Number.isFinite(amount) ? amount : 0;
  const formattedNumber = new Intl.NumberFormat('pt-PT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return `${cfg.symbol}${formattedNumber}`;
}

export function formatDurationHM(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatDecimalHours(totalMinutes: number): string {
  const safe = Math.max(0, totalMinutes);
  return (safe / 60).toFixed(2);
}

export function formatShiftDateWorkLog(isoDate: string, lang: LanguageCode = 'pt'): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const weekdays = lang === 'en' ? WEEKDAY_ABBR_EN : lang === 'es' ? WEEKDAY_ABBR_ES : WEEKDAY_ABBR_PT;
  const weekday = weekdays[dt.getDay()];
  const monthsPt = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthsEs = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const monthAbbrList = lang === 'en' ? monthsEn : lang === 'es' ? monthsEs : monthsPt;
  const monthAbbr = monthAbbrList[(m || 1) - 1];

  if (lang === 'en') {
    return `${weekday}, ${monthAbbr} ${d}`;
  }
  return `${weekday}, ${d} ${monthAbbr}`;
}

export function formatTimerHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getQuickDateRange(type: '14d' | '30d' | '7d' | 'this_month' | 'last_month'): {
  startDate: string;
  endDate: string;
} {
  const now = new Date();
  const endDate = toIsoDate(now);

  if (type === '14d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 13);
    return { startDate: toIsoDate(start), endDate };
  }

  if (type === '30d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 29);
    return { startDate: toIsoDate(start), endDate };
  }

  if (type === '7d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    return { startDate: toIsoDate(start), endDate };
  }

  if (type === 'this_month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
  }

  if (type === 'last_month') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
  }

  return { startDate: endDate, endDate };
}

export interface ShiftMetricsInput {
  date: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  unpaidBreak: boolean;
  hourlyRate: number;
  tips: number;
}

export interface ShiftMetricsResult {
  startMillis: number;
  endMillis: number;
  rawMinutes: number;
  paidMinutes: number;
  basePay: number;
  totalPay: number;
}

export function computeShiftMetrics(input: ShiftMetricsInput): ShiftMetricsResult {
  const [y, m, d] = (input.date || getTodayIso()).split('-').map(Number);
  const [sh, sm] = (input.startTime || '09:00').split(':').map(Number);
  const [eh, em] = (input.endTime || '17:30').split(':').map(Number);

  const startDate = new Date(y, (m || 1) - 1, d || 1, sh || 0, sm || 0, 0, 0);
  const endDate = new Date(y, (m || 1) - 1, d || 1, eh || 0, em || 0, 0, 0);

  if (endDate.getTime() < startDate.getTime()) {
    endDate.setDate(endDate.getDate() + 1);
  }

  const startMillis = startDate.getTime();
  const endMillis = endDate.getTime();
  const rawMinutes = Math.max(0, Math.min(2880, Math.round((endMillis - startMillis) / 60000)));
  const safeBreak = Math.max(0, Math.min(480, Math.round(Number(input.breakMinutes) || 0)));
  const paidMinutes = input.unpaidBreak ? Math.max(0, rawMinutes - safeBreak) : rawMinutes;
  const safeRate = Math.max(0, Number(input.hourlyRate) || 0);
  const safeTips = Math.max(0, Number(input.tips) || 0);
  const basePay = Math.round((paidMinutes / 60) * safeRate * 100) / 100;
  const totalPay = Math.round((basePay + safeTips) * 100) / 100;

  return {
    startMillis,
    endMillis,
    rawMinutes,
    paidMinutes,
    basePay,
    totalPay,
  };
}

export interface DayListRow {
  isoDate: string;
  dayNumberStr: string;
  weekdayAbbr: string;
  dayOfWeek: number; // 0 Sun .. 6 Sat
  isToday: boolean;
}

export function getDescendingMonthDays(
  year: number,
  monthIndex: number,
  maxShiftDayInMonth?: number,
  lang: LanguageCode = 'pt'
): DayListRow[] {
  const now = new Date();
  const todayIso = getTodayIso();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const abbrList = lang === 'en' ? WEEKDAY_ABBR_EN : lang === 'es' ? WEEKDAY_ABBR_ES : WEEKDAY_ABBR_PT;

  let topDay = daysInMonth;
  if (year === now.getFullYear() && monthIndex === now.getMonth()) {
    topDay = Math.max(now.getDate(), maxShiftDayInMonth ?? 0);
    topDay = Math.min(daysInMonth, topDay);
  } else if (year > now.getFullYear() || (year === now.getFullYear() && monthIndex > now.getMonth())) {
    topDay = daysInMonth;
  }

  const rows: DayListRow[] = [];
  for (let day = topDay; day >= 1; day--) {
    const dt = new Date(year, monthIndex, day);
    const iso = toIsoDate(dt);
    const dow = dt.getDay();
    rows.push({
      isoDate: iso,
      dayNumberStr: String(day).padStart(2, '0'),
      weekdayAbbr: abbrList[dow] ?? '',
      dayOfWeek: dow,
      isToday: iso === todayIso,
    });
  }
  return rows;
}

export interface MonthGridCell {
  isoDate: string;
  dayNumber: number;
  dayOfWeek: number;
  isCurrentMonth: boolean;
  isToday: boolean;
}

export function getMonSunGridDays(year: number, monthIndex: number): MonthGridCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  // Convert JS getDay (0=Sun..6=Sat) to Mon-first index (0=Mon..6=Sun)
  const monFirstOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = monFirstOffset + daysInMonth > 35 ? 42 : 35;
  const startGrid = new Date(year, monthIndex, 1 - monFirstOffset);
  const todayIso = getTodayIso();

  const cells: MonthGridCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(startGrid.getFullYear(), startGrid.getMonth(), startGrid.getDate() + i);
    const iso = toIsoDate(dt);
    cells.push({
      isoDate: iso,
      dayNumber: dt.getDate(),
      dayOfWeek: dt.getDay(),
      isCurrentMonth: dt.getFullYear() === year && dt.getMonth() === monthIndex,
      isToday: iso === todayIso,
    });
  }
  return cells;
}

export function getWeekOfMonthIndex(isoDate: string): number {
  const day = Number(isoDate.split('-')[2] || '1');
  return Math.min(5, Math.ceil(day / 7));
}
