import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Coffee,
  List,
  Plus,
  TableProperties,
} from 'lucide-react';
import { CurrencyCode, LanguageCode, Shift } from '../types/shiftlog';
import {
  MONTH_NAMES_LOWER_EN,
  MONTH_NAMES_LOWER_ES,
  MONTH_NAMES_LOWER_PT,
  WEEKDAY_MON_FIRST_EN,
  WEEKDAY_MON_FIRST_ES,
  WEEKDAY_MON_FIRST_PT,
  formatDecimalHours,
  formatDurationHM,
  formatMoney,
  formatShiftDateWorkLog,
  getDescendingMonthDays,
  getMonSunGridDays,
  getTodayIso,
  toIsoDate,
} from '../lib/dateUtils';
import { getTranslations } from '../lib/i18n';

interface CalendarViewProps {
  year: number;
  monthIndex: number;
  shifts: Shift[];
  currency: CurrencyCode;
  lang?: LanguageCode;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onAddShiftForDate: (isoDate: string) => void;
  onEditShift: (shift: Shift) => void;
}

export type CalendarDisplayMode = 'list' | 'grid' | 'table';
export type TablePeriodFilter = 'all' | 'pay_period' | 'week' | 'month' | 'year';

export function CalendarView({
  year,
  monthIndex,
  shifts,
  currency,
  lang = 'pt',
  onPrevMonth,
  onNextMonth,
  onAddShiftForDate,
  onEditShift,
}: CalendarViewProps) {
  const t = getTranslations(lang);

  // 1. Persisted display mode: 'list' | 'grid' | 'table'
  const [mode, setMode] = useState<CalendarDisplayMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('shiftlog_calendar_view_mode') as CalendarDisplayMode;
      if (saved === 'list' || saved === 'grid' || saved === 'table') {
        return saved;
      }
    }
    return 'list';
  });

  const handleSetMode = (nextMode: CalendarDisplayMode) => {
    setMode(nextMode);
    try {
      localStorage.setItem('shiftlog_calendar_view_mode', nextMode);
    } catch {}
  };

  const [selectedGridDate, setSelectedGridDate] = useState<string>(getTodayIso());

  // 2. Table Mode period filter: 'all' | 'pay_period' | 'week' | 'month' | 'year'
  const [tablePeriod, setTablePeriod] = useState<TablePeriodFilter>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('shiftlog_table_period_filter') as TablePeriodFilter;
      if (
        saved === 'all' ||
        saved === 'pay_period' ||
        saved === 'week' ||
        saved === 'month' ||
        saved === 'year'
      ) {
        return saved;
      }
    }
    return 'month';
  });

  const handleSetTablePeriod = (p: TablePeriodFilter) => {
    setTablePeriod(p);
    try {
      localStorage.setItem('shiftlog_table_period_filter', p);
    } catch {}
  };

  // 3. Anchor date for Week / Pay Period / Year navigation in Table view
  const [tableAnchorDate, setTableAnchorDate] = useState<Date>(() => new Date(year, monthIndex, 1));
  const [sortAscending, setSortAscending] = useState<boolean>(true);

  // Sync anchor date when month/year changes from outside
  useEffect(() => {
    setTableAnchorDate(new Date(year, monthIndex, 1));
  }, [year, monthIndex]);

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

  const monthShifts = useMemo(
    () => shifts.filter((s) => s.date.startsWith(monthKey)),
    [shifts, monthKey]
  );

  const shiftsByDate = useMemo(() => {
    const map = new Map<string, Shift[]>();
    for (const s of monthShifts) {
      const list = map.get(s.date) ?? [];
      list.push(s);
      map.set(s.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [monthShifts]);

  const monthTotals = useMemo(() => {
    const pay = monthShifts.reduce((acc, s) => acc + s.totalPay, 0);
    const paidMin = monthShifts.reduce((acc, s) => acc + s.paidMinutes, 0);
    return { pay, paidMin };
  }, [monthShifts]);

  const maxShiftDay = useMemo(() => {
    let maxD = 0;
    for (const s of monthShifts) {
      const d = Number(s.date.split('-')[2] || '0');
      if (d > maxD) maxD = d;
    }
    return maxD;
  }, [monthShifts]);

  const listRows = useMemo(
    () => getDescendingMonthDays(year, monthIndex, maxShiftDay, lang),
    [year, monthIndex, maxShiftDay, lang]
  );

  const gridCells = useMemo(
    () => getMonSunGridDays(year, monthIndex),
    [year, monthIndex]
  );

  const selectedDayShifts = useMemo(
    () => shifts.filter((s) => s.date === selectedGridDate),
    [shifts, selectedGridDate]
  );

  // --- Table View Period Calculations (ALL, PAY PERIOD, WEEK, MONTH, YEAR) ---
  const { tableFilteredShifts, periodNavigationLabel } = useMemo(() => {
    if (tablePeriod === 'all') {
      const sorted = [...shifts].sort((a, b) => {
        const cmp = a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);
        return sortAscending ? cmp : -cmp;
      });
      return {
        tableFilteredShifts: sorted,
        periodNavigationLabel: `${t.calendar.allShifts} (${shifts.length})`,
      };
    }

    if (tablePeriod === 'year') {
      const curY = tableAnchorDate.getFullYear();
      const yStr = String(curY);
      const filtered = shifts.filter((s) => s.date.startsWith(yStr));
      const sorted = filtered.sort((a, b) => {
        const cmp = a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);
        return sortAscending ? cmp : -cmp;
      });
      const yearPrefix = lang === 'en' ? 'YEAR' : lang === 'es' ? 'AÑO' : 'ANO DE';
      return {
        tableFilteredShifts: sorted,
        periodNavigationLabel: `${yearPrefix} ${curY}`,
      };
    }

    if (tablePeriod === 'month') {
      const curY = tableAnchorDate.getFullYear();
      const curM = tableAnchorDate.getMonth();
      const mPrefix = `${curY}-${String(curM + 1).padStart(2, '0')}`;
      const filtered = shifts.filter((s) => s.date.startsWith(mPrefix));
      const sorted = filtered.sort((a, b) => {
        const cmp = a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);
        return sortAscending ? cmp : -cmp;
      });
      const monthNames =
        lang === 'en'
          ? MONTH_NAMES_LOWER_EN
          : lang === 'es'
          ? MONTH_NAMES_LOWER_ES
          : MONTH_NAMES_LOWER_PT;
      const lbl = lang === 'en' ? `${monthNames[curM].toUpperCase()} ${curY}` : `${monthNames[curM].toUpperCase()} DE ${curY}`;
      return {
        tableFilteredShifts: sorted,
        periodNavigationLabel: lbl,
      };
    }

    if (tablePeriod === 'week') {
      // Find Monday of the current anchor week
      const dt = new Date(tableAnchorDate);
      const dayOfWeek = dt.getDay(); // 0 Sun .. 6 Sat
      const diffToMonday = (dayOfWeek + 6) % 7;
      const monday = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - diffToMonday);
      const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);

      const monIso = toIsoDate(monday);
      const sunIso = toIsoDate(sunday);

      const filtered = shifts.filter((s) => s.date >= monIso && s.date <= sunIso);
      const sorted = filtered.sort((a, b) => {
        const cmp = a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);
        return sortAscending ? cmp : -cmp;
      });

      const mStartStr = `${String(monday.getDate()).padStart(2, '0')}/${String(
        monday.getMonth() + 1
      ).padStart(2, '0')}`;
      const mEndStr = `${String(sunday.getDate()).padStart(2, '0')}/${String(
        sunday.getMonth() + 1
      ).padStart(2, '0')}`;

      const weekPrefix = lang === 'en' ? 'WEEK' : 'SEMANA';
      return {
        tableFilteredShifts: sorted,
        periodNavigationLabel: `${weekPrefix}: ${mStartStr} ${lang === 'en' ? '-' : 'A'} ${mEndStr}`,
      };
    }

    // tablePeriod === 'pay_period' (1-15 or 16-end of month)
    const curY = tableAnchorDate.getFullYear();
    const curM = tableAnchorDate.getMonth();
    const day = tableAnchorDate.getDate();
    const isFirstHalf = day <= 15;

    const startDay = isFirstHalf ? 1 : 16;
    const endDay = isFirstHalf ? 15 : new Date(curY, curM + 1, 0).getDate();

    const startIso = `${curY}-${String(curM + 1).padStart(2, '0')}-${String(startDay).padStart(
      2,
      '0'
    )}`;
    const endIso = `${curY}-${String(curM + 1).padStart(2, '0')}-${String(endDay).padStart(
      2,
      '0'
    )}`;

    const filtered = shifts.filter((s) => s.date >= startIso && s.date <= endIso);
    const sorted = filtered.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);
      return sortAscending ? cmp : -cmp;
    });

    const label = `${String(startDay).padStart(2, '0')}/${String(curM + 1).padStart(
      2,
      '0'
    )} - ${String(endDay).padStart(2, '0')}/${String(curM + 1).padStart(2, '0')}`;

    const payPeriodPrefix = lang === 'en' ? 'PAY PERIOD' : 'QUINZENA';
    return {
      tableFilteredShifts: sorted,
      periodNavigationLabel: `${payPeriodPrefix}: ${label}`,
    };
  }, [tablePeriod, shifts, tableAnchorDate, sortAscending, lang, t]);

  // Totals for the current Table view
  const tableTotals = useMemo(() => {
    const totalMinutes = tableFilteredShifts.reduce((acc, s) => acc + s.paidMinutes, 0);
    const totalPay = tableFilteredShifts.reduce((acc, s) => acc + s.totalPay, 0);
    const totalBase = tableFilteredShifts.reduce((acc, s) => acc + s.basePay, 0);
    const totalTips = tableFilteredShifts.reduce((acc, s) => acc + s.tips, 0);
    const totalBreak = tableFilteredShifts.reduce((acc, s) => acc + s.breakMinutes, 0);
    const avgHourly = totalMinutes > 0 ? totalPay / (totalMinutes / 60) : 0;
    return {
      totalMinutes,
      totalHoursDecimal: (totalMinutes / 60).toFixed(2),
      totalPay,
      totalBase,
      totalTips,
      totalBreak,
      avgHourly,
      count: tableFilteredShifts.length,
    };
  }, [tableFilteredShifts]);

  // Navigate back/forward in Table View
  const handleNavigateTablePeriod = (direction: 'prev' | 'next') => {
    if (tablePeriod === 'all') return;

    const delta = direction === 'next' ? 1 : -1;
    setTableAnchorDate((prev) => {
      const next = new Date(prev);
      if (tablePeriod === 'year') {
        next.setFullYear(next.getFullYear() + delta);
      } else if (tablePeriod === 'month') {
        next.setMonth(next.getMonth() + delta);
        if (delta === 1) onNextMonth();
        else onPrevMonth();
      } else if (tablePeriod === 'week') {
        next.setDate(next.getDate() + delta * 7);
      } else if (tablePeriod === 'pay_period') {
        const curDay = next.getDate();
        if (delta === 1) {
          if (curDay <= 15) {
            next.setDate(16);
          } else {
            next.setMonth(next.getMonth() + 1);
            next.setDate(1);
          }
        } else {
          if (curDay > 15) {
            next.setDate(1);
          } else {
            next.setMonth(next.getMonth() - 1);
            next.setDate(16);
          }
        }
      }
      return next;
    });
  };

  const renderShiftCard = (s: Shift) => (
    <button
      key={s.id}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onEditShift(s);
      }}
      className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] hover:border-[#2979FF]/60 transition-colors flex items-center justify-between gap-3 cursor-pointer"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
          style={{ backgroundColor: s.jobColor || '#2979FF' }}
        >
          {s.jobInitials}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-[#F3F4F6]">
              {s.startTime} – {s.endTime}
            </span>
            {s.source === 'ocr' && (
              <span className="px-1.5 py-0.5 rounded bg-[#132D5E] text-[#60A5FA] text-[10px] font-bold uppercase tracking-wide">
                OCR
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5 mt-0.5 text-[11px] text-slate-500 dark:text-[#9CA3AF] flex-wrap">
            <span className="truncate max-w-[120px]">{s.jobName}</span>
            {s.breakMinutes > 0 && (
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#FBBF24]">
                <Coffee className="w-3 h-3" />
                {s.breakMinutes}m
              </span>
            )}
            {s.tips > 0 && (
              <span className="font-mono tabular-nums text-[#34D399] font-medium">
                +{formatMoney(s.tips, currency)} tips
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="text-right shrink-0">
        <p className="font-mono text-xs font-bold tabular-nums text-[#34D399]">
          {formatMoney(s.totalPay, currency)}
        </p>
        <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-[#9CA3AF]">
          {formatDurationHM(s.paidMinutes)}
        </p>
      </div>
    </button>
  );

  return (
    <div className="relative pb-24 sm:pb-16 space-y-4">
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] overflow-hidden shadow-sm">
        {/* Top Header with 3 Display Mode Buttons */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#1F2733] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-[#F3F4F6] tracking-tight truncate">
              {mode === 'table' ? (lang === 'en' ? 'Shifts & Hours' : lang === 'es' ? 'Turnos y Horas' : 'Turnos e Horas') : monthLabel}
            </h2>
            <p className="font-mono text-xs sm:text-sm tabular-nums text-slate-500 dark:text-[#9CA3AF] mt-0.5">
              <span className="text-[#34D399] font-semibold">
                {formatMoney(mode === 'table' ? tableTotals.totalPay : monthTotals.pay, currency)}
              </span>{' '}
              ·{' '}
              <span className="text-[#60A5FA] font-medium">
                {formatDurationHM(mode === 'table' ? tableTotals.totalMinutes : monthTotals.paidMin)}
              </span>{' '}
              <span className="text-slate-400 dark:text-[#9CA3AF]">
                ({mode === 'table' ? tableTotals.totalHoursDecimal : (monthTotals.paidMin / 60).toFixed(2)}h)
              </span>
            </p>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
            {/* 3-Way Segmented Control: Lista, Grade, Tabela */}
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0B0E13] border border-slate-200 dark:border-[#1F2733]">
              <button
                type="button"
                onClick={() => handleSetMode('list')}
                title={t.calendar.viewList}
                className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'list'
                    ? 'bg-[#132D5E] text-[#60A5FA] border border-[#2979FF]/40 shadow-xs'
                    : 'text-slate-600 dark:text-[#9CA3AF] hover:text-slate-900 dark:hover:text-[#F3F4F6]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>{t.calendar.viewList}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSetMode('grid')}
                title={t.calendar.viewGrid}
                className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'grid'
                    ? 'bg-[#132D5E] text-[#60A5FA] border border-[#2979FF]/40 shadow-xs'
                    : 'text-slate-600 dark:text-[#9CA3AF] hover:text-slate-900 dark:hover:text-[#F3F4F6]'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>{t.calendar.viewGrid}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSetMode('table')}
                title={t.calendar.viewTable}
                className={`min-h-[36px] px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'table'
                    ? 'bg-[#132D5E] text-[#60A5FA] border border-[#2979FF]/40 shadow-xs'
                    : 'text-slate-600 dark:text-[#9CA3AF] hover:text-slate-900 dark:hover:text-[#F3F4F6]'
                }`}
              >
                <TableProperties className="w-3.5 h-3.5" />
                <span>{t.calendar.viewTable}</span>
              </button>
            </div>

            {/* Month Prev/Next arrows in list/grid mode */}
            {mode !== 'table' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onPrevMonth}
                  aria-label={lang === 'en' ? 'Previous' : 'Anterior'}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] text-slate-700 dark:text-[#F3F4F6] hover:border-[#2979FF] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onNextMonth}
                  aria-label={lang === 'en' ? 'Next' : lang === 'es' ? 'Siguiente' : 'Próximo'}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] text-slate-700 dark:text-[#F3F4F6] hover:border-[#2979FF] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* =========================================================================
            MODE 3: TABELA / WORK LOG STYLE (REQUESTED IN USER PRINT)
           ========================================================================= */}
        {mode === 'table' && (
          <div className="flex flex-col">
            {/* Top Period Tabs (ALL, PAY PERIOD, WEEK, MONTH, YEAR) */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#1F2733] bg-[#0284C7]/90 dark:bg-[#132D5E]/60 text-white overflow-x-auto">
              {[
                { id: 'all', label: t.calendar.tableTabs.all },
                { id: 'pay_period', label: t.calendar.tableTabs.payPeriod },
                { id: 'week', label: t.calendar.tableTabs.week },
                { id: 'month', label: t.calendar.tableTabs.month },
                { id: 'year', label: t.calendar.tableTabs.year },
              ].map((tab) => {
                const active = tablePeriod === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSetTablePeriod(tab.id as TablePeriodFilter)}
                    className={`flex-1 min-w-[85px] py-3 text-xs font-bold tracking-wider text-center transition-colors cursor-pointer relative whitespace-nowrap ${
                      active
                        ? 'text-white'
                        : 'text-white/70 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-white" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Table Container */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1F2733] bg-slate-100/70 dark:bg-[#0B0E13] text-xs font-semibold text-slate-600 dark:text-[#9CA3AF]">
                    <th className="py-3 px-4 border-r border-slate-200 dark:border-[#1F2733]">
                      <button
                        type="button"
                        onClick={() => setSortAscending((a) => !a)}
                        className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-[#F3F4F6] cursor-pointer"
                        title={t.calendar.sortByDate}
                      >
                        <span>{t.calendar.tableCols.date}</span>
                        <ArrowDownUp className="w-3.5 h-3.5 text-[#2979FF]" />
                      </button>
                    </th>
                    <th className="py-3 px-4 text-center border-r border-slate-200 dark:border-[#1F2733]">
                      {t.calendar.tableCols.hours}
                    </th>
                    <th className="py-3 px-4 text-right">{t.calendar.tableCols.wages}</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 dark:divide-[#1F2733]">
                  {tableFilteredShifts.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-xs text-slate-500 dark:text-[#9CA3AF]">
                        {t.calendar.noShiftsPeriod}
                      </td>
                    </tr>
                  ) : (
                    tableFilteredShifts.map((shift, idx) => {
                      const decimalHours = formatDecimalHours(shift.paidMinutes);
                      const isEven = idx % 2 === 0;

                      return (
                        <tr
                          key={shift.id}
                          onClick={() => onEditShift(shift)}
                          className={`transition-colors cursor-pointer hover:bg-[#2979FF]/10 ${
                            isEven
                              ? 'bg-transparent'
                              : 'bg-slate-50/50 dark:bg-[#1C222D]/30'
                          }`}
                        >
                          {/* Column 1: Date & Time */}
                          <td className="py-3 px-4 border-r border-slate-200 dark:border-[#1F2733] align-middle">
                            <div className="min-w-0">
                              <p className="font-semibold text-xs text-slate-900 dark:text-[#F3F4F6]">
                                {formatShiftDateWorkLog(shift.date, lang)}
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-[#9CA3AF]">
                                  {shift.startTime} - {shift.endTime}
                                </span>
                                {shift.source === 'ocr' && (
                                  <span className="px-1 py-0.2 rounded bg-[#132D5E] text-[#60A5FA] text-[9px] font-bold">
                                    OCR
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Column 2: Hours */}
                          <td className="py-3 px-4 border-r border-slate-200 dark:border-[#1F2733] text-center align-middle">
                            <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-[#F3F4F6]">
                              {decimalHours}
                            </p>
                            <p className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-[#9CA3AF] mt-0.5">
                              {formatDurationHM(shift.paidMinutes)}
                              {shift.breakMinutes > 0 ? ` (${shift.breakMinutes}m p)` : ''}
                            </p>
                          </td>

                          {/* Column 3: Wages */}
                          <td className="py-3 px-4 text-right align-middle">
                            <p className="font-mono text-sm font-bold tabular-nums text-[#34D399]">
                              {formatMoney(shift.totalPay, currency)}
                            </p>
                            {shift.tips > 0 && (
                              <p className="font-mono text-[10px] tabular-nums text-[#34D399]/80 mt-0.5">
                                +{formatMoney(shift.tips, currency)} tips
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>

                {/* Table Footer Total Row (Matching Work Log Print) */}
                {tableFilteredShifts.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 dark:border-[#1F2733] bg-slate-100/90 dark:bg-[#0B0E13] font-bold text-xs">
                      <td className="py-3.5 px-4 text-right border-r border-slate-200 dark:border-[#1F2733] uppercase tracking-wider text-slate-600 dark:text-[#9CA3AF]">
                        {t.calendar.tableCols.total}
                      </td>
                      <td className="py-3.5 px-4 text-center border-r border-slate-200 dark:border-[#1F2733] font-mono tabular-nums text-[#60A5FA]">
                        <div>{tableTotals.totalHoursDecimal}</div>
                        <div className="text-[10px] font-normal text-slate-500 dark:text-[#9CA3AF]">
                          {formatDurationHM(tableTotals.totalMinutes)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-sm text-[#34D399]">
                        {formatMoney(tableTotals.totalPay, currency)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Bottom Paycheck / Summary Card with Prominent Total Hours */}
            <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-[#1F2733] bg-white dark:bg-[#141922] space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#9CA3AF]">
                    {t.calendar.paycheck}
                  </p>
                  <p className="font-mono text-3xl sm:text-4xl font-extrabold tabular-nums text-[#34D399] tracking-tight mt-0.5">
                    {formatMoney(tableTotals.totalPay, currency)}
                  </p>

                  {/* Prominent Total Hours requested by user */}
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap font-mono text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#132D5E] text-[#60A5FA] font-bold">
                      {t.calendar.hours}: {formatDurationHM(tableTotals.totalMinutes)} ({tableTotals.totalHoursDecimal}h)
                    </span>
                    <span className="text-slate-500 dark:text-[#9CA3AF]">
                      · {t.calendar.avgLabel} {formatMoney(tableTotals.avgHourly, currency)}/h ({tableTotals.count} {lang === 'en' ? 'shifts' : 'turnos'})
                    </span>
                  </div>
                </div>

                <div className="text-right p-3 rounded-xl bg-slate-50 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] text-xs font-mono tabular-nums">
                  <p className="text-slate-500 dark:text-[#9CA3AF] text-[10px] uppercase tracking-wider mb-1">
                    {t.calendar.breakdown}
                  </p>
                  <p className="text-[#60A5FA]">
                    Base: {formatMoney(tableTotals.totalBase, currency)}
                  </p>
                  <p className="text-[#34D399]">
                    Tips: {formatMoney(tableTotals.totalTips, currency)}
                  </p>
                </div>
              </div>

              {/* Bottom Period Navigation Bar with < [ PERIOD ] > (Matching Work Log Print) */}
              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={tablePeriod === 'all'}
                  onClick={() => handleNavigateTablePeriod('prev')}
                  className="w-12 h-12 rounded-full bg-[#0284C7] dark:bg-[#1E66E5] text-white flex items-center justify-center hover:opacity-90 disabled:opacity-30 transition-all cursor-pointer shadow-md shrink-0"
                  aria-label="Período anterior"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>

                <div className="flex-1 min-h-[46px] px-4 rounded-full bg-[#0284C7] dark:bg-[#1E66E5] text-white flex items-center justify-center text-xs font-bold uppercase tracking-wider text-center truncate shadow-md">
                  {periodNavigationLabel}
                </div>

                <button
                  type="button"
                  disabled={tablePeriod === 'all'}
                  onClick={() => handleNavigateTablePeriod('next')}
                  className="w-12 h-12 rounded-full bg-[#0284C7] dark:bg-[#1E66E5] text-white flex items-center justify-center hover:opacity-90 disabled:opacity-30 transition-all cursor-pointer shadow-md shrink-0"
                  aria-label="Próximo período"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODE 1: DAILY DESCENDING LIST (HoursLog Style)
           ========================================================================= */}
        {mode === 'list' && (
          <div className="divide-y divide-slate-100 dark:divide-[#1F2733]">
            {listRows.map((row) => {
              const dayShifts = shiftsByDate.get(row.isoDate) ?? [];
              const hasShifts = dayShifts.length > 0;
              const dayPaidMin = dayShifts.reduce((a, b) => a + b.paidMinutes, 0);
              const dayPay = dayShifts.reduce((a, b) => a + b.totalPay, 0);

              const dayColorClass =
                row.dayOfWeek === 0
                  ? 'text-[#F472B6]'
                  : row.dayOfWeek === 6
                  ? 'text-[#60A5FA]'
                  : 'text-slate-700 dark:text-[#F3F4F6]';

              return (
                <div
                  key={row.isoDate}
                  onClick={() => {
                    if (!hasShifts) {
                      onAddShiftForDate(row.isoDate);
                    }
                  }}
                  className={`flex items-stretch gap-3 px-4 py-3 transition-colors ${
                    !hasShifts
                      ? 'hover:bg-slate-50 dark:hover:bg-[#1C222D]/60 cursor-pointer'
                      : 'bg-transparent'
                  }`}
                >
                  {/* 3px vertical status bar */}
                  <div
                    className={`w-[3px] rounded-full shrink-0 ${
                      hasShifts
                        ? 'bg-[#2979FF]'
                        : 'bg-slate-200 dark:bg-[#1F2733]'
                    }`}
                  />

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`font-mono text-xs font-bold tabular-nums ${dayColorClass}`}>
                          {row.weekdayAbbr} {row.dayNumberStr}
                        </span>
                        {row.isToday && (
                          <span className="px-1.5 py-0.5 rounded bg-[#132D5E] text-[#60A5FA] text-[10px] font-semibold">
                            {t.calendar.today}
                          </span>
                        )}
                      </div>

                      {hasShifts ? (
                        <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                          <span className="text-slate-500 dark:text-[#9CA3AF]">
                            {formatDurationHM(dayPaidMin)}
                          </span>
                          <span className="text-slate-300 dark:text-[#1F2733]">|</span>
                          <span className="font-bold text-[#34D399]">
                            {formatMoney(dayPay, currency)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddShiftForDate(row.isoDate);
                            }}
                            title={t.calendar.addAnotherShift}
                            className="ml-1 w-6 h-6 rounded-lg bg-slate-100 dark:bg-[#1C222D] text-[#60A5FA] hover:bg-[#132D5E] flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 dark:text-[#9CA3AF]/50">
                          {t.calendar.addShiftPrompt}
                        </span>
                      )}
                    </div>

                    {hasShifts && (
                      <div className="space-y-2">
                        {dayShifts.map(renderShiftCard)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* =========================================================================
            MODE 2: MONTHLY MON-SUN GRID
           ========================================================================= */}
        {mode === 'grid' && (
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-7 gap-1 text-center">
              {(lang === 'en'
                ? WEEKDAY_MON_FIRST_EN
                : lang === 'es'
                ? WEEKDAY_MON_FIRST_ES
                : WEEKDAY_MON_FIRST_PT
              ).map((label, idx) => (
                <div
                  key={label}
                  className={`text-[11px] font-bold py-1 ${
                    idx === 5
                      ? 'text-[#60A5FA]'
                      : idx === 6
                      ? 'text-[#F472B6]'
                      : 'text-slate-500 dark:text-[#9CA3AF]'
                  }`}
                >
                  {label}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {gridCells.map((cell) => {
                const dayShifts = shifts.filter((s) => s.date === cell.isoDate);
                const worked = dayShifts.length > 0;
                const isSelected = cell.isoDate === selectedGridDate;

                const numColor = !cell.isCurrentMonth
                  ? 'text-slate-300 dark:text-[#9CA3AF]/30'
                  : cell.dayOfWeek === 0
                  ? 'text-[#F472B6]'
                  : cell.dayOfWeek === 6
                  ? 'text-[#60A5FA]'
                  : 'text-slate-900 dark:text-[#F3F4F6]';

                return (
                  <button
                    key={cell.isoDate}
                    type="button"
                    onClick={() => setSelectedGridDate(cell.isoDate)}
                    className={`min-h-[52px] rounded-xl p-1.5 flex flex-col items-center justify-between border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#132D5E]/50 border-[#2979FF]'
                        : cell.isToday
                        ? 'bg-slate-50 dark:bg-[#1C222D] border-[#2979FF]/70'
                        : 'bg-slate-50/60 dark:bg-[#0B0E13]/60 border-slate-200/70 dark:border-[#1F2733] hover:border-slate-300 dark:hover:border-[#2979FF]/40'
                    }`}
                  >
                    <span className={`font-mono text-xs font-semibold tabular-nums ${numColor}`}>
                      {cell.dayNumber}
                    </span>
                    {worked ? (
                      <span className="w-2 h-2 rounded-full bg-[#34D399]" />
                    ) : (
                      <span className="w-2 h-2" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected Day Details */}
            <div className="pt-3 border-t border-slate-200 dark:border-[#1F2733] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-[#F3F4F6]">
                  {t.calendar.shiftsOnDate.replace('{date}', selectedGridDate.split('-').reverse().join('/'))}
                </span>
                <button
                  type="button"
                  onClick={() => onAddShiftForDate(selectedGridDate)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#132D5E] text-[#60A5FA] text-xs font-semibold hover:bg-[#2979FF] hover:text-white transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.calendar.newShiftBtn}
                </button>
              </div>
              {selectedDayShifts.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#9CA3AF] py-3 text-center bg-slate-50 dark:bg-[#0B0E13] rounded-xl border border-slate-200 dark:border-[#1F2733]">
                  {t.calendar.noShiftsDate}
                </p>
              ) : (
                <div className="space-y-2">{selectedDayShifts.map(renderShiftCard)}</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Floating Action Button */}
      <button
        type="button"
        onClick={() => onAddShiftForDate(getTodayIso())}
        aria-label={t.calendar.addShift}
        className="fixed bottom-24 sm:bottom-7 right-5 sm:right-8 z-30 w-14 h-14 rounded-2xl bg-[#2979FF] hover:bg-[#1E66E5] text-white shadow-xl shadow-[#2979FF]/30 flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
      >
        <Plus className="w-6 h-6" />
      </button>
    </div>
  );
}
