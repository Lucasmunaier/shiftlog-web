import { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Share2,
} from 'lucide-react';
import { CurrencyCode, LanguageCode, Shift } from '../types/shiftlog';
import {
  MONTH_NAMES_LOWER_EN,
  MONTH_NAMES_LOWER_ES,
  MONTH_NAMES_LOWER_PT,
  formatDateBR,
  formatDurationHM,
  formatMoney,
  getQuickDateRange,
  getWeekOfMonthIndex,
  toIsoDate,
} from '../lib/dateUtils';
import {
  exportShiftsToCSV,
  exportShiftsToPDF,
  generateCSVContent,
  generatePDFDocument,
  shareOrDownloadFile,
} from '../lib/exportReports';
import { getTranslations } from '../lib/i18n';

interface ReportViewProps {
  year: number;
  monthIndex: number;
  shifts: Shift[];
  workerName: string;
  currency: CurrencyCode;
  lang?: LanguageCode;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}

type PeriodMode = 'month' | 'custom';

export function ReportView({
  year,
  monthIndex,
  shifts,
  workerName,
  currency,
  lang = 'pt',
  onPrevMonth,
  onNextMonth,
}: ReportViewProps) {
  const t = getTranslations(lang);
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');

  // Custom date range state
  const defaultCustom = useMemo(() => getQuickDateRange('14d'), []);
  const [customStart, setCustomStart] = useState<string>(defaultCustom.startDate);
  const [customEnd, setCustomEnd] = useState<string>(defaultCustom.endDate);
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);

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
      : `${monthName} de ${year}`;

  const periodLabel = useMemo(() => {
    if (periodMode === 'month') {
      return monthLabel;
    }
    return `${formatDateBR(customStart)} - ${formatDateBR(customEnd)}`;
  }, [periodMode, monthLabel, customStart, customEnd]);

  const activeShifts = useMemo(() => {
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
  }, [shifts, periodMode, monthKey, customStart, customEnd]);

  const kpis = useMemo(() => {
    const totalPay = activeShifts.reduce((a, s) => a + s.totalPay, 0);
    const basePay = activeShifts.reduce((a, s) => a + s.basePay, 0);
    const tips = activeShifts.reduce((a, s) => a + s.tips, 0);
    const paidMinutes = activeShifts.reduce((a, s) => a + s.paidMinutes, 0);
    const breakMinutes = activeShifts.reduce((a, s) => a + s.breakMinutes, 0);
    const count = activeShifts.length;
    const realHourlyAvg = paidMinutes > 0 ? totalPay / (paidMinutes / 60) : 0;
    return { totalPay, basePay, tips, paidMinutes, breakMinutes, count, realHourlyAvg };
  }, [activeShifts]);

  const byDay = useMemo(() => {
    const map = new Map<
      string,
      { date: string; dayNum: string; base: number; tips: number; total: number; paidMin: number }
    >();
    for (const s of activeShifts) {
      const cur = map.get(s.date) ?? {
        date: s.date,
        dayNum: s.date.split('-')[2] || '',
        base: 0,
        tips: 0,
        total: 0,
        paidMin: 0,
      };
      cur.base += s.basePay;
      cur.tips += s.tips;
      cur.total += s.totalPay;
      cur.paidMin += s.paidMinutes;
      map.set(s.date, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [activeShifts]);

  const maxDayTotal = useMemo(
    () => Math.max(1, ...byDay.map((d) => d.total)),
    [byDay]
  );

  const byWeek = useMemo(() => {
    const map = new Map<number, { week: number; count: number; paidMin: number; total: number }>();
    for (const s of activeShifts) {
      const w = getWeekOfMonthIndex(s.date);
      const cur = map.get(w) ?? { week: w, count: 0, paidMin: 0, total: 0 };
      cur.count += 1;
      cur.paidMin += s.paidMinutes;
      cur.total += s.totalPay;
      map.set(w, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.week - b.week);
  }, [activeShifts]);

  const byJob = useMemo(() => {
    const map = new Map<
      string,
      { name: string; initials: string; color: string; count: number; paidMin: number; total: number }
    >();
    for (const s of activeShifts) {
      const cur = map.get(s.jobName) ?? {
        name: s.jobName,
        initials: s.jobInitials,
        color: s.jobColor,
        count: 0,
        paidMin: 0,
        total: 0,
      };
      cur.count += 1;
      cur.paidMin += s.paidMinutes;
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

  const handleShare = async () => {
    if (activeShifts.length === 0) return;
    setIsSharing(true);
    try {
      const filename =
        periodMode === 'month'
          ? `shiftlog-${monthKey}.pdf`
          : `shiftlog-${customStart}_to_${customEnd}.pdf`;
      const doc = generatePDFDocument(activeShifts, {
        workerName,
        periodLabel,
        currency,
        filename,
        lang,
      });
      const blob = doc.output('blob');
      await shareOrDownloadFile(blob, filename, `ShiftLog - ${periodLabel}`);
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 sm:pb-8">
      {/* Mode Selector Tabs */}
      <div className="flex items-center gap-2 bg-slate-200/80 dark:bg-[#141922] p-1.5 rounded-2xl border border-slate-200 dark:border-[#1F2733] max-w-sm">
        <button
          type="button"
          onClick={() => setPeriodMode('month')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
            periodMode === 'month'
              ? 'bg-[#2979FF] text-white shadow-md'
              : 'text-slate-600 dark:text-[#9CA3AF] hover:text-slate-900 dark:hover:text-[#F3F4F6]'
          }`}
        >
          {t.report.byMonth}
        </button>
        <button
          type="button"
          onClick={() => setPeriodMode('custom')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
            periodMode === 'custom'
              ? 'bg-[#2979FF] text-white shadow-md'
              : 'text-slate-600 dark:text-[#9CA3AF] hover:text-slate-900 dark:hover:text-[#F3F4F6]'
          }`}
        >
          {t.report.customPeriod}
        </button>
      </div>

      {/* Period Header & Controls */}
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-4 sm:p-5 space-y-3">
        {periodMode === 'month' ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <button
                type="button"
                onClick={onPrevMonth}
                aria-label="Mês anterior"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-[#F3F4F6] px-2">
                {monthLabel}
              </h2>
              <button
                type="button"
                onClick={onNextMonth}
                aria-label="Próximo mês"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={activeShifts.length === 0}
                onClick={handleExportPDF}
                className="flex-1 sm:flex-none min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#132D5E] border border-[#2979FF]/40 text-[#60A5FA] hover:bg-[#2979FF] hover:text-white text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                PDF
              </button>
              <button
                type="button"
                disabled={activeShifts.length === 0}
                onClick={handleExportCSV}
                className="flex-1 sm:flex-none min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F3529] border border-[#34D399]/40 text-[#34D399] hover:bg-[#34D399] hover:text-[#0B0E13] text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                CSV
              </button>
              <button
                type="button"
                disabled={activeShifts.length === 0 || isSharing}
                onClick={handleShare}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] text-slate-700 dark:text-[#F3F4F6] hover:bg-slate-200 dark:hover:bg-[#283242] text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
                title={t.report.share}
              >
                <Share2 className="w-4 h-4" />
                <span className="hidden sm:inline">{t.report.share}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#2979FF]" />
                <h2 className="text-base font-bold text-slate-900 dark:text-[#F3F4F6]">
                  {t.report.customPeriod}: <span className="font-mono text-[#60A5FA]">{periodLabel}</span>
                </h2>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={activeShifts.length === 0}
                  onClick={handleExportPDF}
                  className="flex-1 sm:flex-none min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#132D5E] border border-[#2979FF]/40 text-[#60A5FA] hover:bg-[#2979FF] hover:text-white text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  PDF
                </button>
                <button
                  type="button"
                  disabled={activeShifts.length === 0}
                  onClick={handleExportCSV}
                  className="flex-1 sm:flex-none min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F3529] border border-[#34D399]/40 text-[#34D399] hover:bg-[#34D399] hover:text-[#0B0E13] text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  CSV
                </button>
                <button
                  type="button"
                  disabled={activeShifts.length === 0 || isSharing}
                  onClick={handleShare}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] text-slate-700 dark:text-[#F3F4F6] hover:bg-slate-200 dark:hover:bg-[#283242] text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
                  title={t.report.share}
                >
                  <Share2 className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.report.share}</span>
                </button>
              </div>
            </div>

            {/* Date Pickers */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#9CA3AF] mb-1">
                  {t.report.startDate}
                </label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#9CA3AF] mb-1">
                  {t.report.endDate}
                </label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6]"
                />
              </div>
            </div>

            {/* Quick Shortcuts */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[11px] text-slate-400 dark:text-[#9CA3AF] mr-1">Atalhos:</span>
              <button
                type="button"
                onClick={() => applyQuickRange('14d')}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-slate-100 dark:bg-[#1C222D] hover:bg-[#132D5E] text-slate-700 dark:text-[#F3F4F6] hover:text-[#60A5FA] cursor-pointer"
              >
                {t.report.shortcuts.days14}
              </button>
              <button
                type="button"
                onClick={() => applyQuickRange('30d')}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-slate-100 dark:bg-[#1C222D] hover:bg-[#132D5E] text-slate-700 dark:text-[#F3F4F6] hover:text-[#60A5FA] cursor-pointer"
              >
                {t.report.shortcuts.days30}
              </button>
              <button
                type="button"
                onClick={() => applyQuickRange('7d')}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-slate-100 dark:bg-[#1C222D] hover:bg-[#132D5E] text-slate-700 dark:text-[#F3F4F6] hover:text-[#60A5FA] cursor-pointer"
              >
                {t.report.shortcuts.days7}
              </button>
              <button
                type="button"
                onClick={() => applyQuickRange('this_month')}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-slate-100 dark:bg-[#1C222D] hover:bg-[#132D5E] text-slate-700 dark:text-[#F3F4F6] hover:text-[#60A5FA] cursor-pointer"
              >
                {t.report.shortcuts.thisMonth}
              </button>
              <button
                type="button"
                onClick={() => applyQuickRange('last_month')}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-slate-100 dark:bg-[#1C222D] hover:bg-[#132D5E] text-slate-700 dark:text-[#F3F4F6] hover:text-[#60A5FA] cursor-pointer"
              >
                {t.report.shortcuts.lastMonth}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* KPI Panel */}
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 space-y-4">
        <div className="flex items-baseline justify-between flex-wrap gap-2">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
              {t.report.kpiTotalPay}
            </p>
            <p className="font-mono text-3xl sm:text-4xl font-bold tabular-nums text-[#34D399] mt-0.5">
              {formatMoney(kpis.totalPay, currency)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500 dark:text-[#9CA3AF]">{t.report.kpiAvgRate}</p>
            <p className="font-mono text-base font-bold tabular-nums text-[#60A5FA]">
              {formatMoney(kpis.realHourlyAvg, currency)}/h
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-3 border-t border-slate-100 dark:border-[#1F2733]">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1C222D]">
            <p className="text-[11px] text-slate-500 dark:text-[#9CA3AF]">Salário Base</p>
            <p className="font-mono text-sm font-bold tabular-nums text-[#60A5FA] mt-0.5">
              {formatMoney(kpis.basePay, currency)}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1C222D]">
            <p className="text-[11px] text-slate-500 dark:text-[#9CA3AF]">{t.report.kpiTips}</p>
            <p className="font-mono text-sm font-bold tabular-nums text-[#34D399] mt-0.5">
              {formatMoney(kpis.tips, currency)}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1C222D]">
            <p className="text-[11px] text-slate-500 dark:text-[#9CA3AF]">{t.report.kpiHours}</p>
            <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-[#F3F4F6] mt-0.5">
              {formatDurationHM(kpis.paidMinutes)}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1C222D]">
            <p className="text-[11px] text-slate-500 dark:text-[#9CA3AF]">Pausas</p>
            <p className="font-mono text-sm font-bold tabular-nums text-[#FBBF24] mt-0.5">
              {kpis.breakMinutes}m
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 p-3 rounded-xl bg-slate-50 dark:bg-[#1C222D]">
            <p className="text-[11px] text-slate-500 dark:text-[#9CA3AF]">Turnos</p>
            <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-[#F3F4F6] mt-0.5">
              {kpis.count}
            </p>
          </div>
        </div>
      </div>

      {/* Stacked Bar Chart by Worked Day */}
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6]">
            Ganhos por Dia Trabalhado
          </h3>
          <div className="flex items-center gap-3 text-[11px] font-medium">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-[#9CA3AF]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#2979FF]" />
              Salário Base
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-[#9CA3AF]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#34D399]" />
              Tips
            </span>
          </div>
        </div>

        {byDay.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#9CA3AF] py-8 text-center">
            {t.report.noShifts}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto pb-1">
              <div className="flex items-end gap-2 h-44 min-w-max px-1">
                {byDay.map((d) => {
                  const basePct = (d.base / maxDayTotal) * 100;
                  const tipsPct = (d.tips / maxDayTotal) * 100;
                  const active = activeDayDetail?.date === d.date;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => setSelectedDayIso(d.date)}
                      className={`w-9 flex flex-col items-center gap-1.5 group cursor-pointer ${
                        active ? 'opacity-100' : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div className="w-6 h-34 bg-slate-100 dark:bg-[#0B0E13] rounded-lg overflow-hidden flex flex-col justify-end p-0.5 border border-slate-200/70 dark:border-[#1F2733]">
                        {d.tips > 0 && (
                          <div
                            className="w-full bg-[#34D399] rounded-t-xs transition-all"
                            style={{ height: `${Math.max(4, tipsPct)}%` }}
                          />
                        )}
                        {d.base > 0 && (
                          <div
                            className="w-full bg-[#2979FF] rounded-b-xs transition-all"
                            style={{ height: `${Math.max(4, basePct)}%` }}
                          />
                        )}
                      </div>
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          active
                            ? 'text-[#60A5FA] font-bold'
                            : 'text-slate-500 dark:text-[#9CA3AF]'
                        }`}
                      >
                        {d.dayNum}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeDayDetail && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] flex items-center justify-between flex-wrap gap-2 text-xs font-mono tabular-nums">
                <span className="font-bold text-slate-900 dark:text-[#F3F4F6]">
                  Dia {formatDateBR(activeDayDetail.date)} ({formatDurationHM(activeDayDetail.paidMin)})
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-[#60A5FA]">
                    Base: {formatMoney(activeDayDetail.base, currency)}
                  </span>
                  <span className="text-[#34D399]">
                    Tips: {formatMoney(activeDayDetail.tips, currency)}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-[#F3F4F6]">
                    Total: {formatMoney(activeDayDetail.total, currency)}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Groupings: Weekly & By Job */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6]">
            {t.report.weeklyBreakdown}
          </h3>
          {byWeek.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">{t.report.noShifts}</p>
          ) : (
            <div className="space-y-2">
              {byWeek.map((w) => (
                <div
                  key={w.week}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#1C222D] flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900 dark:text-[#F3F4F6]">
                      Semana {w.week}
                    </span>
                    <span className="text-slate-500 dark:text-[#9CA3AF] ml-2">
                      {w.count} turno(s) · {formatDurationHM(w.paidMin)}
                    </span>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-[#34D399]">
                    {formatMoney(w.total, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6]">
            {t.report.workplaceBreakdown}
          </h3>
          {byJob.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">{t.report.noShifts}</p>
          ) : (
            <div className="space-y-2">
              {byJob.map((j) => (
                <div
                  key={j.name}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#1C222D] flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-7 h-7 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                      style={{ backgroundColor: j.color }}
                    >
                      {j.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-[#F3F4F6] truncate">
                        {j.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                        {j.count} turno(s) · {formatDurationHM(j.paidMin)}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-[#34D399] shrink-0">
                    {formatMoney(j.total, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Worked Days List */}
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6]">
          {t.report.shiftsList} ({activeShifts.length})
        </h3>
        {activeShifts.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">{t.report.noShifts}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#1F2733] max-h-96 overflow-y-auto">
            {activeShifts
              .slice()
              .reverse()
              .map((s) => (
                <div
                  key={s.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-slate-900 dark:text-[#F3F4F6]">
                      {formatDateBR(s.date)} · <span className="text-slate-500 dark:text-[#9CA3AF] font-normal">{s.jobName} ({s.startTime} - {s.endTime})</span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Pausa {s.breakMinutes}m · {formatDurationHM(s.paidMinutes)} pagas
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-bold tabular-nums text-[#34D399]">
                      {formatMoney(s.totalPay, currency)}
                    </p>
                    {s.tips > 0 && (
                      <p className="font-mono text-[10px] text-[#34D399]/80">
                        +{formatMoney(s.tips, currency)} tips
                      </p>
                    )}
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
