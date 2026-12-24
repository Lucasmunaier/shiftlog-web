import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Check,
  FileSpreadsheet,
  FileText,
  Lock,
  Upload,
} from 'lucide-react';
import { CurrencyCode, LanguageCode, PayslipCheckDetail, Shift } from '../types/shiftlog';
import {
  MONTH_NAMES_LOWER_EN,
  MONTH_NAMES_LOWER_ES,
  MONTH_NAMES_LOWER_PT,
  formatDurationHM,
  formatMoney,
  formatShiftDateWorkLog,
  formatDateBR,
  addDaysIso,
  getIsoWeekNumber,
  getMonSunWeekRange,
  getQuickDateRange,
  getTodayIso,
} from '../lib/dateUtils';
import {
  extractPayslipPdf,
  resolvePayslipWeekMonday,
  ParsedPayslip,
} from '../lib/payslipImport';
import { exportShiftsToCSV, exportShiftsToPDF } from '../lib/exportReports';
import { getTranslations } from '../lib/i18n';
import {
  DEFAULT_DEDUCTION_SETTINGS,
  estimateIrishDeductions,
  IrishDeductionSettings,
} from '../lib/irishDeductions';

interface ReportViewProps {
  year: number;
  monthIndex: number;
  shifts: Shift[];
  workerName: string;
  currency: CurrencyCode;
  lang?: LanguageCode;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  payslipChecks?: Record<string, number | PayslipCheckDetail>;
  deductionSettings?: IrishDeductionSettings;
  onSavePayslipCheck?: (
    periodKey: string,
    detail: PayslipCheckDetail | null
  ) => Promise<void>;
}

type PeriodMode = 'month' | 'custom';
type GroupMode = 'week' | 'job' | 'day';

export function ReportView({
  year,
  monthIndex,
  shifts,
  workerName,
  currency,
  lang = 'pt',
  onPrevMonth,
  onNextMonth,
  payslipChecks,
  deductionSettings = DEFAULT_DEDUCTION_SETTINGS,
  onSavePayslipCheck,
}: ReportViewProps) {
  const t = getTranslations(lang);
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');
  const [groupBy, setGroupBy] = useState<GroupMode>('week');

  const defaultCustom = useMemo(() => getQuickDateRange('14d'), []);
  const [customStart, setCustomStart] = useState<string>(defaultCustom.startDate);
  const [customEnd, setCustomEnd] = useState<string>(defaultCustom.endDate);
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);

  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const monthName =
    lang === 'en'
      ? MONTH_NAMES_LOWER_EN[monthIndex]
      : lang === 'es'
      ? MONTH_NAMES_LOWER_ES[monthIndex]
      : MONTH_NAMES_LOWER_PT[monthIndex];
  const monthLabel =
    lang === 'en'
      ? `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${year}`
      : `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} de ${year}`;

  const isInvalidRange = periodMode === 'custom' && customStart > customEnd;

  const periodLabel = useMemo(() => {
    if (periodMode === 'month') return monthLabel;
    return `${formatDateBR(customStart)} – ${formatDateBR(customEnd)}`;
  }, [periodMode, monthLabel, customStart, customEnd]);

  const activeShifts = useMemo(() => {
    if (isInvalidRange) return [];
    if (periodMode === 'month') {
      return shifts
        .filter((s) => s.date.startsWith(monthKey))
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
    }
    return shifts
      .filter((s) => s.date >= customStart && s.date <= customEnd)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  }, [shifts, periodMode, monthKey, customStart, customEnd, isInvalidRange]);

  const kpis = useMemo(() => {
    const totalPay = activeShifts.reduce((a, s) => a + s.totalPay, 0);
    const tips = activeShifts.reduce((a, s) => a + s.tips, 0);
    const paidMinutes = activeShifts.reduce((a, s) => a + s.paidMinutes, 0);
    const realHourlyAvg = paidMinutes > 0 ? totalPay / (paidMinutes / 60) : 0;
    return { totalPay, tips, paidMinutes, realHourlyAvg, count: activeShifts.length };
  }, [activeShifts]);

  const byDay = useMemo(() => {
    const map = new Map<
      string,
      { date: string; dayNum: string; count: number; total: number; tips: number; paidMin: number }
    >();
    for (const s of activeShifts) {
      const cur = map.get(s.date) ?? {
        date: s.date,
        dayNum: s.date.split('-')[2] || '',
        count: 0,
        total: 0,
        tips: 0,
        paidMin: 0,
      };
      cur.count += 1;
      cur.total += s.totalPay;
      cur.tips += s.tips;
      cur.paidMin += s.paidMinutes;
      map.set(s.date, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [activeShifts]);

  const maxDayTotal = useMemo(() => Math.max(1, ...byDay.map((d) => d.total)), [byDay]);

  const byWeek = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        week: number;
        periodStr: string;
        count: number;
        paidMin: number;
        tips: number;
        total: number;
        sortOrder: string;
      }
    >();
    for (const sh of activeShifts) {
      const { startIso, endIso } = getMonSunWeekRange(sh.date);
      const periodStr = `${formatDateBR(startIso).slice(0, 5)} – ${formatDateBR(endIso).slice(0, 5)}`;
      const cur = map.get(startIso) ?? {
        key: startIso,
        week: getIsoWeekNumber(sh.date),
        periodStr,
        count: 0,
        paidMin: 0,
        tips: 0,
        total: 0,
        sortOrder: startIso,
      };
      cur.count += 1;
      cur.paidMin += sh.paidMinutes;
      cur.tips += sh.tips;
      cur.total += sh.totalPay;
      map.set(startIso, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.sortOrder.localeCompare(b.sortOrder));
  }, [activeShifts]);

  const byJob = useMemo(() => {
    const map = new Map<
      string,
      { name: string; count: number; paidMin: number; tips: number; total: number }
    >();
    for (const s of activeShifts) {
      const cur = map.get(s.jobName) ?? {
        name: s.jobName,
        count: 0,
        paidMin: 0,
        tips: 0,
        total: 0,
      };
      cur.count += 1;
      cur.paidMin += s.paidMinutes;
      cur.tips += s.tips;
      cur.total += s.totalPay;
      map.set(s.jobName, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [activeShifts]);

  const activeDayDetail = useMemo(
    () => byDay.find((d) => d.date === selectedDayIso) ?? byDay[byDay.length - 1] ?? null,
    [byDay, selectedDayIso]
  );

  const applyQuickRange = (range: '14d' | '30d' | '7d' | 'this_month' | 'last_month') => {
    const res = getQuickDateRange(range);
    setCustomStart(res.startDate);
    setCustomEnd(res.endDate);
  };

  // ---- Conferência de payslip por semana (seg–dom) ----
  // Independente do mês/período do relatório: a comparação usa os
  // turnos da semana escolhida e salva com a chave da segunda-feira.
  const weekOptions = useMemo(() => {
    const mondays = new Set<string>();
    for (const sh of shifts) mondays.add(getMonSunWeekRange(sh.date).startIso);
    return Array.from(mondays).sort().reverse().slice(0, 12);
  }, [shifts]);

  const [payslipWeekMonday, setPayslipWeekMonday] = useState<string>(() => {
    const today = getTodayIso();
    const past = shifts
      .filter((sh) => sh.date <= today)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    return past
      ? getMonSunWeekRange(past.date).startIso
      : getMonSunWeekRange(today).startIso;
  });
  const payslipWeekSunday = addDaysIso(payslipWeekMonday, 6);
  const payslipWeekLabel = `${formatDateBR(payslipWeekMonday).slice(0, 5)} – ${formatDateBR(payslipWeekSunday).slice(0, 5)} · ${t.report.weekLabel.replace('{num}', String(getIsoWeekNumber(payslipWeekMonday)))}`;

  const weekShifts = useMemo(
    () =>
      shifts.filter(
        (sh) => sh.date >= payslipWeekMonday && sh.date <= payslipWeekSunday
      ),
    [shifts, payslipWeekMonday, payslipWeekSunday]
  );
  const weekGross = useMemo(
    () => weekShifts.reduce((a, sh) => a + sh.totalPay, 0),
    [weekShifts]
  );
  const weekPaidMinutes = useMemo(
    () => weekShifts.reduce((a, sh) => a + sh.paidMinutes, 0),
    [weekShifts]
  );
  const deductionEstimate = useMemo(
    () =>
      estimateIrishDeductions(weekGross, 'weekly', deductionSettings, {
        periodEndIso: payslipWeekSunday,
        periodDays: 7,
      }),
    [weekGross, deductionSettings, payslipWeekSunday]
  );

  const savedPayslip = payslipChecks?.[payslipWeekMonday];
  const savedDetail: PayslipCheckDetail =
    typeof savedPayslip === 'number' ? { net: savedPayslip } : savedPayslip ?? {};
  type PayslipField = 'gross' | 'paye' | 'usc' | 'prsi' | 'net';
  const [payslipInputs, setPayslipInputs] = useState<Record<PayslipField, string>>({
    gross: '',
    paye: '',
    usc: '',
    prsi: '',
    net: '',
  });
  const [payslipExtra, setPayslipExtra] = useState<
    Pick<PayslipCheckDetail, 'basicHours' | 'sundayHours' | 'periodWeek' | 'payDate'>
  >({});
  const [payslipSaving, setPayslipSaving] = useState(false);
  const [payslipSavedNotice, setPayslipSavedNotice] = useState(false);
  const [importState, setImportState] = useState<
    'idle' | 'reading' | 'need-password' | 'review' | 'failed'
  >('idle');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [pendingPdf, setPendingPdf] = useState<File | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [passwordError, setPasswordError] = useState(false);

  useEffect(() => {
    const fmt = (v?: number) => (v !== undefined ? String(v).replace('.', ',') : '');
    setPayslipInputs({
      gross: fmt(savedDetail.gross),
      paye: fmt(savedDetail.paye),
      usc: fmt(savedDetail.usc),
      prsi: fmt(savedDetail.prsi),
      net: fmt(savedDetail.net),
    });
    setPayslipExtra({
      basicHours: savedDetail.basicHours,
      sundayHours: savedDetail.sundayHours,
      periodWeek: savedDetail.periodWeek,
      payDate: savedDetail.payDate,
    });
    setPayslipSavedNotice(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payslipWeekMonday, JSON.stringify(savedDetail)]);

  const parseAmount = (raw: string): number | null => {
    const cleaned = raw.replace(/\s/g, '').replace(',', '.');
    const num = Number(cleaned);
    // PAYE pode ser negativo (reembolso); os demais campos também
    // aceitam sinal para não travar a conferência.
    return cleaned !== '' && cleaned !== '-' && Number.isFinite(num) ? num : null;
  };
  const payslipActual: PayslipCheckDetail = {};
  (Object.keys(payslipInputs) as PayslipField[]).forEach((field) => {
    const value = parseAmount(payslipInputs[field]);
    if (value !== null) payslipActual[field] = value;
  });
  const hasPayslipInput = Object.keys(payslipActual).length > 0;

  const actualTotalDeductions =
    payslipActual.paye !== undefined &&
    payslipActual.usc !== undefined &&
    payslipActual.prsi !== undefined
      ? Math.round((payslipActual.paye + payslipActual.usc + payslipActual.prsi) * 100) / 100
      : undefined;

  const applyParsedPayslip = (parsed: ParsedPayslip) => {
    const found =
      parsed.gross !== undefined ||
      parsed.net !== undefined ||
      parsed.paye !== undefined;
    if (!found) {
      setImportState('failed');
      setImportNotice(t.report.payslipImportFailed);
      return;
    }
    const fmt = (v?: number) => (v !== undefined ? String(v).replace('.', ',') : '');
    const detectedMonday = resolvePayslipWeekMonday(parsed, getTodayIso());
    if (detectedMonday) setPayslipWeekMonday(detectedMonday);
    // Aplica depois da troca de semana para o efeito do salvo não apagar.
    window.setTimeout(() => {
      setPayslipInputs({
        gross: fmt(parsed.gross),
        paye: fmt(parsed.paye),
        usc: fmt(parsed.usc),
        prsi: fmt(parsed.prsi),
        net: fmt(parsed.net),
      });
      setPayslipExtra({
        basicHours: parsed.basicHours,
        sundayHours: parsed.sundayHours,
        periodWeek: parsed.periodWeek,
        payDate: parsed.payDateIso,
      });
    }, 0);
    setImportState('review');
    setImportNotice(
      detectedMonday
        ? `${t.report.payslipImportReview} ${t.report.payslipImportedWeek.replace(
            '{week}',
            `${formatDateBR(detectedMonday).slice(0, 5)} – ${formatDateBR(addDaysIso(detectedMonday, 6)).slice(0, 5)}`
          )}`
        : t.report.payslipImportReview
    );
  };

  const handlePayslipPdf = async (file: File, password?: string) => {
    setImportState('reading');
    setImportNotice(null);
    setPasswordError(false);
    const result = await extractPayslipPdf(file, password);
    if (result.status === 'need-password') {
      setPendingPdf(file);
      setPdfPassword('');
      setImportState('need-password');
      return;
    }
    if (result.status === 'wrong-password') {
      setPendingPdf(file);
      setPasswordError(true);
      setImportState('need-password');
      return;
    }
    setPendingPdf(null);
    setPdfPassword('');
    if (result.status === 'error') {
      setImportState('failed');
      setImportNotice(t.report.payslipImportFailed);
      return;
    }
    applyParsedPayslip(result.parsed);
  };

  const handlePayslipPhoto = async (file: File) => {
    setImportState('reading');
    setImportNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('read'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/scan-payslip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileData: dataUrl, mimeType: file.type || 'image/jpeg' }),
      });
      if (!res.ok) throw new Error('ocr');
      const parsed = (await res.json()) as ParsedPayslip;
      applyParsedPayslip(parsed);
    } catch {
      setImportState('failed');
      setImportNotice(t.report.payslipImportFailed);
    }
  };

  const handleSavePayslip = async () => {
    if (!onSavePayslipCheck || !hasPayslipInput) return;
    setPayslipSaving(true);
    try {
      const detail: PayslipCheckDetail = { ...payslipExtra };
      (Object.entries(payslipActual) as Array<[PayslipField, number]>).forEach(
        ([field, value]) => {
          detail[field] = Math.round(value * 100) / 100;
        }
      );
      await onSavePayslipCheck(payslipWeekMonday, detail);
      setImportState('idle');
      setImportNotice(null);
      setPayslipSavedNotice(true);
      window.setTimeout(() => setPayslipSavedNotice(false), 2400);
    } finally {
      setPayslipSaving(false);
    }
  };

  const handleExportPDF = () => {
    const filename =
      periodMode === 'month'
        ? `shiftlog-${monthKey}.pdf`
        : `shiftlog-${customStart}_to_${customEnd}.pdf`;
    exportShiftsToPDF(activeShifts, {
      workerName,
      periodLabel,
      currency,
      filename,
      lang,
    });
  };

  const handleExportCSV = () => {
    const filename =
      periodMode === 'month'
        ? `shiftlog-${monthKey}.csv`
        : `shiftlog-${customStart}_to_${customEnd}.csv`;
    exportShiftsToCSV(activeShifts, {
      workerName,
      periodLabel,
      currency,
      filename,
      lang,
    });
  };

  const formatShiftCount = (count: number) =>
    count === 1
      ? t.common.shiftsSingular
      : t.common.shiftsPlural.replace('{count}', String(count));

  return (
    <div className="space-y-6 min-w-0 overflow-x-clip">
      {/* Header + Export buttons (ONLY here in the app) */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.report.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{periodLabel}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            disabled={activeShifts.length === 0}
            onClick={handleExportCSV}
            className="min-h-[44px] flex-1 sm:flex-none justify-center px-3 sm:px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center gap-2 disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-sky-700 dark:text-sky-400" />
            <span>{t.report.exportCsv}</span>
          </button>

          <button
            type="button"
            disabled={activeShifts.length === 0}
            onClick={handleExportPDF}
            className="min-h-[44px] flex-1 sm:flex-none justify-center px-3 sm:px-4 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>{t.report.exportPdf}</span>
          </button>
        </div>
      </div>

      {/* Period Selector */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-800/80 p-0.5 self-start">
            <button
              type="button"
              onClick={() => setPeriodMode('month')}
              className={`min-h-[44px] px-4 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                periodMode === 'month'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {t.report.byMonth}
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('custom')}
              className={`min-h-[44px] px-4 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                periodMode === 'custom'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {t.report.customPeriod}
            </button>
          </div>

          {periodMode === 'month' && (
            <div className="inline-flex items-center gap-1 self-start sm:self-auto">
              <button
                type="button"
                onClick={onPrevMonth}
                aria-label={t.calendar.prevMonthAria}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="min-w-[144px] text-center text-sm font-semibold text-slate-900 dark:text-slate-100">
                {monthLabel}
              </span>
              <button
                type="button"
                onClick={onNextMonth}
                aria-label={t.calendar.nextMonthAria}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {periodMode === 'custom' && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="report-start"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  {t.report.startDate}
                </label>
                <input
                  id="report-start"
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-full min-h-[44px] px-3 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
              </div>
              <div>
                <label
                  htmlFor="report-end"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  {t.report.endDate}
                </label>
                <input
                  id="report-end"
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-full min-h-[44px] px-3 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: '7d', label: t.report.shortcuts.days7 },
                  { id: '14d', label: t.report.shortcuts.days14 },
                  { id: '30d', label: t.report.shortcuts.days30 },
                  { id: 'this_month', label: t.report.shortcuts.thisMonth },
                  { id: 'last_month', label: t.report.shortcuts.lastMonth },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyQuickRange(preset.id)}
                  className="min-h-[44px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {isInvalidRange && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                {t.report.invalidRange}
              </p>
            )}
          </div>
        )}
      </section>

      {/* 3 Primary KPI Numbers */}
      <section className="grid grid-cols-3 gap-2 sm:gap-4 min-w-0">
        <div className="min-w-0 overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium leading-tight text-slate-500 dark:text-slate-400">
            {t.report.kpiTotalPay}
          </p>
          <p className="mt-1.5 sm:mt-2 text-base sm:text-3xl font-bold font-mono tabular-nums truncate text-emerald-700 dark:text-emerald-400">
            {formatMoney(kpis.totalPay, currency)}
          </p>
          {kpis.paidMinutes > 0 && (
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              {t.report.avgRateInline.replace('{rate}', formatMoney(kpis.realHourlyAvg, currency))}
            </p>
          )}
        </div>

        <div className="min-w-0 overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium leading-tight text-slate-500 dark:text-slate-400">
            {t.report.kpiHours}
          </p>
          <p className="mt-1.5 sm:mt-2 text-base sm:text-3xl font-bold font-mono tabular-nums truncate text-slate-900 dark:text-slate-100">
            {formatDurationHM(kpis.paidMinutes)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {formatShiftCount(kpis.count)}
          </p>
        </div>

        <div className="min-w-0 overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium leading-tight text-slate-500 dark:text-slate-400">
            {t.report.kpiTips}
          </p>
          <p className="mt-1.5 sm:mt-2 text-base sm:text-3xl font-bold font-mono tabular-nums truncate text-slate-900 dark:text-slate-100">
            {formatMoney(kpis.tips, currency)}
          </p>
        </div>
      </section>

      {activeShifts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-1.5">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.report.noShifts}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.report.noShiftsDesc}
          </p>
        </div>
      ) : (
        <>
          {/* Clean Daily Earnings Chart */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.report.chartTitle}
              </h2>
              {activeDayDetail && (
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate min-w-0">
                  <span className="font-sans">
                    {formatShiftDateWorkLog(activeDayDetail.date, lang)}
                  </span>{' '}
                  · {formatDurationHM(activeDayDetail.paidMin)} ·{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    {formatMoney(activeDayDetail.total, currency)}
                  </strong>
                </p>
              )}
            </div>

            <div className="overflow-x-auto pb-1">
              <div className="flex items-end gap-2 min-w-fit h-40 pt-2">
                {byDay.map((d) => {
                  const pct = Math.max(8, Math.round((d.total / maxDayTotal) * 100));
                  const isActiveDay = activeDayDetail?.date === d.date;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => setSelectedDayIso(d.date)}
                      className="flex flex-col items-center gap-1.5 w-8 sm:w-9 h-full justify-end group cursor-pointer"
                    >
                      <div className="w-full flex-1 flex items-end">
                        <div
                          className={`w-full rounded-t-md transition-colors ${
                            isActiveDay
                              ? 'bg-sky-700 dark:bg-sky-400'
                              : 'bg-sky-700/25 dark:bg-sky-400/25 group-hover:bg-sky-700/50 dark:group-hover:bg-sky-400/50'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          isActiveDay
                            ? 'font-bold text-slate-900 dark:text-slate-100'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {d.dayNum}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Payslip check by week (Mon–Sun) */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 min-w-0 overflow-hidden">
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.report.payslipTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.report.payslipWeekHint}
              </p>
            </div>

            {/* Week selector */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                aria-label={t.report.payslipPrevWeek}
                onClick={() => setPayslipWeekMonday(addDaysIso(payslipWeekMonday, -7))}
                className="min-h-[44px] min-w-[44px] shrink-0 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <label className="sr-only" htmlFor="payslip-week-select">
                {t.report.payslipWeekLabel}
              </label>
              <select
                id="payslip-week-select"
                value={payslipWeekMonday}
                onChange={(e) => setPayslipWeekMonday(e.target.value)}
                className="flex-1 min-w-0 min-h-[44px] px-3 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              >
                {Array.from(new Set([payslipWeekMonday, ...weekOptions]))
                  .sort()
                  .reverse()
                  .map((monday) => (
                    <option key={monday} value={monday}>
                      {formatDateBR(monday).slice(0, 5)} –{' '}
                      {formatDateBR(addDaysIso(monday, 6)).slice(0, 5)} ·{' '}
                      {t.report.weekLabel.replace(
                        '{num}',
                        String(getIsoWeekNumber(monday))
                      )}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                aria-label={t.report.payslipNextWeek}
                onClick={() => setPayslipWeekMonday(addDaysIso(payslipWeekMonday, 7))}
                className="min-h-[44px] min-w-[44px] shrink-0 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              <span className="font-sans font-medium text-slate-700 dark:text-slate-200">
                {payslipWeekLabel}
              </span>{' '}
              ·{' '}
              {weekShifts.length > 0
                ? t.report.payslipWeekShifts
                    .replace('{count}', String(weekShifts.length))
                    .replace('{hours}', formatDurationHM(weekPaidMinutes))
                : t.report.payslipWeekNoShifts}
            </p>

            {/* Import: PDF (with password) or photo (OCR) */}
            <div className="flex flex-wrap gap-2 min-w-0">
              <label className="min-h-[44px] flex-1 sm:flex-none justify-center px-4 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer">
                <Upload className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {importState === 'reading'
                    ? t.report.payslipImporting
                    : t.report.payslipImportPdf}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  disabled={importState === 'reading'}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void handlePayslipPdf(file);
                  }}
                />
              </label>
              <label className="min-h-[44px] flex-1 sm:flex-none justify-center px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer">
                <Camera className="w-4 h-4 shrink-0 text-sky-700 dark:text-sky-400" />
                <span className="truncate">{t.report.payslipImportPhoto}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={importState === 'reading'}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void handlePayslipPhoto(file);
                  }}
                />
              </label>
            </div>

            {importState === 'need-password' && pendingPdf && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3 min-w-0">
                <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5 text-sky-700 dark:text-sky-400" />
                  <span>{t.report.payslipPasswordHint}</span>
                </p>
                <div className="flex gap-2 min-w-0">
                  <label className="sr-only" htmlFor="payslip-pdf-password">
                    {t.report.payslipPasswordLabel}
                  </label>
                  <input
                    id="payslip-pdf-password"
                    type="password"
                    autoComplete="off"
                    placeholder={t.report.payslipPasswordLabel}
                    value={pdfPassword}
                    onChange={(e) => setPdfPassword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && pdfPassword) {
                        void handlePayslipPdf(pendingPdf, pdfPassword);
                      }
                    }}
                    className="flex-1 min-w-0 min-h-[44px] px-3.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                  />
                  <button
                    type="button"
                    disabled={!pdfPassword}
                    onClick={() => void handlePayslipPdf(pendingPdf, pdfPassword)}
                    className="min-h-[44px] shrink-0 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    {t.report.payslipPasswordOpen}
                  </button>
                </div>
                {passwordError && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    {t.report.payslipWrongPassword}
                  </p>
                )}
              </div>
            )}

            {importNotice && (
              <p
                className={`text-xs font-medium ${
                  importState === 'failed'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {importNotice}
              </p>
            )}

            {(payslipExtra.basicHours !== undefined ||
              payslipExtra.sundayHours !== undefined) && (
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                {t.report.payslipHoursFromPayslip
                  .replace('{basic}', String(payslipExtra.basicHours ?? 0).replace('.', ','))
                  .replace('{sunday}', String(payslipExtra.sundayHours ?? 0).replace('.', ','))}
              </p>
            )}

            {/* Editable values (manual or imported) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 min-w-0">
              {(
                [
                  { field: 'gross', label: t.report.payslipGrossLabel },
                  { field: 'paye', label: t.report.payslipPayeLabel },
                  { field: 'usc', label: t.report.payslipUscLabel },
                  { field: 'prsi', label: t.report.payslipPrsiLabel },
                  { field: 'net', label: t.report.payslipNetLabel },
                ] as const
              ).map(({ field, label }) => (
                <div key={field} className="min-w-0">
                  <label
                    htmlFor={`report-payslip-${field}`}
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 truncate"
                  >
                    {label}
                  </label>
                  <input
                    id={`report-payslip-${field}`}
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={payslipInputs[field]}
                    onChange={(e) =>
                      setPayslipInputs((prev) => ({ ...prev, [field]: e.target.value }))
                    }
                    className="w-full min-w-0 min-h-[44px] px-3 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                  />
                </div>
              ))}
              <div className="flex items-end min-w-0">
                <button
                  type="button"
                  disabled={!hasPayslipInput || payslipSaving || !onSavePayslipCheck}
                  onClick={handleSavePayslip}
                  className="w-full min-w-0 min-h-[44px] px-3 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold disabled:opacity-40 truncate cursor-pointer"
                >
                  {payslipSaving ? t.common.saving : t.report.payslipSave}
                </button>
              </div>
            </div>

            {/* Comparison: stacked rows, readable at 360px */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 min-w-0">
              {(
                [
                  {
                    label: t.report.payslipRowGross,
                    estimated: deductionEstimate.gross,
                    actual: payslipActual.gross,
                    higherIsWorse: false,
                    bold: false,
                  },
                  {
                    label: 'PAYE',
                    estimated: deductionEstimate.paye,
                    actual: payslipActual.paye,
                    higherIsWorse: true,
                    bold: false,
                  },
                  {
                    label: 'USC',
                    estimated: deductionEstimate.usc,
                    actual: payslipActual.usc,
                    higherIsWorse: true,
                    bold: false,
                  },
                  {
                    label: 'PRSI',
                    estimated: deductionEstimate.prsi,
                    actual: payslipActual.prsi,
                    higherIsWorse: true,
                    bold: false,
                  },
                  ...(deductionEstimate.other > 0
                    ? [
                        {
                          label: t.home.deductionsEstimate,
                          estimated: deductionEstimate.other,
                          actual: undefined,
                          higherIsWorse: true,
                          bold: false,
                        },
                      ]
                    : []),
                  {
                    label: t.report.payslipRowTotalDeductions,
                    estimated: deductionEstimate.totalDeductions,
                    actual: actualTotalDeductions,
                    higherIsWorse: true,
                    bold: false,
                  },
                  {
                    label: t.report.payslipRowNet,
                    estimated: deductionEstimate.net,
                    actual: payslipActual.net,
                    higherIsWorse: false,
                    bold: true,
                  },
                ] as Array<{
                  label: string;
                  estimated: number;
                  actual?: number;
                  higherIsWorse: boolean;
                  bold: boolean;
                }>
              ).map((row) => {
                const diff =
                  row.actual !== undefined ? row.actual - row.estimated : null;
                const diffPct =
                  diff !== null && row.estimated > 0
                    ? (diff / row.estimated) * 100
                    : null;
                const isBad =
                  diff !== null &&
                  Math.abs(diff) >= 0.005 &&
                  (row.higherIsWorse ? diff > 0 : diff < 0);
                const isGood = diff !== null && Math.abs(diff) >= 0.005 && !isBad;
                const diffText =
                  diff === null
                    ? '—'
                    : Math.abs(diff) < 0.005
                      ? formatMoney(0, currency)
                      : `${diff > 0 ? '+' : '−'}${formatMoney(Math.abs(diff), currency)}${
                          row.bold && diffPct !== null
                            ? ` (${diffPct > 0 ? '+' : ''}${diffPct.toFixed(1).replace('.', ',')}%)`
                            : ''
                        }`;
                const diffClass = isBad
                  ? 'text-red-600 dark:text-red-400'
                  : isGood
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400';
                return (
                  <div key={row.label} className="py-2.5 min-w-0">
                    <div className="flex items-baseline justify-between gap-3 min-w-0">
                      <p
                        className={`text-sm truncate ${
                          row.bold
                            ? 'font-semibold text-slate-900 dark:text-slate-100'
                            : 'font-medium text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {row.label}
                      </p>
                      <p
                        className={`text-sm font-mono tabular-nums font-semibold shrink-0 ${diffClass}`}
                      >
                        {diffText}
                      </p>
                    </div>
                    <div className="mt-1 grid grid-cols-3 gap-2 min-w-0 text-[13px] sm:text-sm">
                      <div className="min-w-0">
                        <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400 truncate">
                          {t.report.payslipEstimated}
                        </p>
                        <p className="font-mono tabular-nums truncate text-slate-900 dark:text-slate-100">
                          {formatMoney(row.estimated, currency)}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400 truncate">
                          {t.report.payslipActual}
                        </p>
                        <p className="font-mono tabular-nums truncate text-slate-900 dark:text-slate-100">
                          {row.actual !== undefined
                            ? formatMoney(row.actual, currency)
                            : '—'}
                        </p>
                      </div>
                      <div className="min-w-0 text-right">
                        <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400 truncate">
                          {t.report.payslipDifference}
                        </p>
                        <p className={`font-mono tabular-nums truncate font-medium ${diffClass}`}>
                          {diffText}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.report.payslipDisclaimer}
              </p>
              {payslipSavedNotice && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <Check className="w-4 h-4" />
                  {t.report.payslipSaved}
                </span>
              )}
            </div>
          </section>

          {/* Single Grouping Selector + Table */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.report.groupByLabel}
              </span>
              <div
                role="tablist"
                aria-label={t.report.groupByLabel}
                className="inline-flex items-center rounded-lg bg-slate-200/70 dark:bg-slate-800/80 p-0.5"
              >
                {(
                  [
                    { key: 'week', label: t.report.groupWeek },
                    { key: 'job', label: t.report.groupJob },
                    { key: 'day', label: t.report.groupDay },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    role="tab"
                    aria-selected={groupBy === opt.key}
                    onClick={() => setGroupBy(opt.key)}
                    className={`min-h-[44px] px-3.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      groupBy === opt.key
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {groupBy === 'week' &&
                byWeek.map((w) => (
                  <div
                    key={w.key}
                    className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 min-w-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {t.report.weekLabel.replace('{num}', String(w.week))}{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          ({w.periodStr})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span className="font-sans">{formatShiftCount(w.count)}</span> ·{' '}
                        {formatDurationHM(w.paidMin)}
                      </p>
                    </div>
                    <p className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0 text-right">
                      {formatMoney(w.total, currency)}
                    </p>
                  </div>
                ))}

              {groupBy === 'job' &&
                byJob.map((j) => (
                  <div
                    key={j.name}
                    className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 min-w-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {j.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span className="font-sans">{formatShiftCount(j.count)}</span> ·{' '}
                        {formatDurationHM(j.paidMin)}
                      </p>
                    </div>
                    <p className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                      {formatMoney(j.total, currency)}
                    </p>
                  </div>
                ))}

              {groupBy === 'day' &&
                byDay.map((d) => (
                  <div
                    key={d.date}
                    className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 min-w-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {formatShiftDateWorkLog(d.date, lang)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span className="font-sans">{formatShiftCount(d.count)}</span> ·{' '}
                        {formatDurationHM(d.paidMin)}
                      </p>
                    </div>
                    <p className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0 text-right">
                      {formatMoney(d.total, currency)}
                    </p>
                  </div>
                ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
