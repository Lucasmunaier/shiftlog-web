import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Check,
  Plus,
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
import { downloadShiftsIcs } from '../lib/calendarExport';

interface CalendarViewProps {
  year: number;
  monthIndex: number;
  shifts: Shift[];
  currency: CurrencyCode;
  lang?: LanguageCode;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectYearMonth?: (year: number, monthIndex: number) => void;
  onAddShiftForDate: (isoDate: string) => void;
  onEditShift: (shift: Shift) => void;
  onOpenOcr: () => void;
}

export type CalendarDisplayMode = 'grid' | 'list' | 'table';
export type TablePeriodFilter = 'all' | 'pay_period' | 'week' | 'month' | 'year';

export function CalendarView({
  year,
  monthIndex,
  shifts,
  currency,
  lang = 'pt',
  onPrevMonth,
  onNextMonth,
  onSelectYearMonth,
  onAddShiftForDate,
  onEditShift,
  onOpenOcr,
}: CalendarViewProps) {
  const t = getTranslations(lang);
  const todayIso = getTodayIso();
  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

  // Monthly grid is the calm default view; secondary choice persists
  const [mode, setMode] = useState<CalendarDisplayMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('shiftlog_calendar_view_v2') as CalendarDisplayMode;
      if (saved === 'grid' || saved === 'list' || saved === 'table') {
        return saved;
      }
    }
    return 'grid';
  });

  const handleSetMode = (nextMode: CalendarDisplayMode) => {
    setMode(nextMode);
    try {
      localStorage.setItem('shiftlog_calendar_view_v2', nextMode);
    } catch {
      // ignore storage errors
    }
  };

  const [exportOpen, setExportOpen] = useState(false);
  const [exportScope, setExportScope] = useState<'future' | 'all'>('future');
  const [exportDoneCount, setExportDoneCount] = useState<number | null>(null);
  const futureShifts = useMemo(
    () => shifts.filter((sh) => sh.date >= todayIso),
    [shifts, todayIso]
  );
  const exportSelection = exportScope === 'future' ? futureShifts : shifts;
  const handleExportIcs = () => {
    if (exportSelection.length === 0) return;
    downloadShiftsIcs(exportSelection, currency, lang);
    setExportDoneCount(exportSelection.length);
  };

  // Compute latest registered records across all shifts in current filter
  const latestRegistered = useMemo(() => {
    if (shifts.length === 0) return null;
    const sorted = [...shifts].sort((a, b) => {
      const dCmp = b.date.localeCompare(a.date);
      if (dCmp !== 0) return dCmp;
      return b.startMillis - a.startMillis;
    });

    const latestShift = sorted[0];
    const latestDate = latestShift.date;
    const latestDateShifts = sorted.filter((s) => s.date === latestDate);
    const latestDateMin = latestDateShifts.reduce((acc, s) => acc + s.paidMinutes, 0);
    const latestDatePay = latestDateShifts.reduce((acc, s) => acc + s.totalPay, 0);

    const [ly, lm, ld] = latestDate.split('-').map(Number);
    const dt = new Date(ly, (lm || 1) - 1, ld || 1);
    const dayOfWeek = dt.getDay(); // 0 Sun .. 6 Sat
    const diffToMonday = (dayOfWeek + 6) % 7;
    const monday = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - diffToMonday);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    const monIso = toIsoDate(monday);
    const sunIso = toIsoDate(sunday);

    const latestWeekShifts = sorted.filter((s) => s.date >= monIso && s.date <= sunIso);
    const latestWeekMin = latestWeekShifts.reduce((acc, s) => acc + s.paidMinutes, 0);
    const latestWeekPay = latestWeekShifts.reduce((acc, s) => acc + s.totalPay, 0);
    const latestWeekPeriodStr = `${String(monday.getDate()).padStart(2, '0')}/${String(
      monday.getMonth() + 1
    ).padStart(2, '0')} – ${String(sunday.getDate()).padStart(2, '0')}/${String(
      sunday.getMonth() + 1
    ).padStart(2, '0')}`;

    const latestMonthKey = `${ly}-${String(lm).padStart(2, '0')}`;
    const latestMonthShifts = sorted.filter((s) => s.date.startsWith(latestMonthKey));
    const latestMonthMin = latestMonthShifts.reduce((acc, s) => acc + s.paidMinutes, 0);
    const latestMonthPay = latestMonthShifts.reduce((acc, s) => acc + s.totalPay, 0);
    const monthNames =
      lang === 'en'
        ? MONTH_NAMES_LOWER_EN
        : lang === 'es'
        ? MONTH_NAMES_LOWER_ES
        : MONTH_NAMES_LOWER_PT;
    const mName = monthNames[(lm || 1) - 1] || '';
    const latestMonthNameStr =
      lang === 'en'
        ? `${mName.charAt(0).toUpperCase() + mName.slice(1)} ${ly}`
        : `${mName.charAt(0).toUpperCase() + mName.slice(1)} de ${ly}`;

    return {
      latestShift,
      latestDate,
      latestDateMin,
      latestDatePay,
      latestDateCount: latestDateShifts.length,
      latestWeekPeriodStr,
      latestWeekMin,
      latestWeekPay,
      latestWeekCount: latestWeekShifts.length,
      latestWeekMonday: monday,
      latestMonthKey,
      latestMonthYear: ly,
      latestMonthIndex: (lm || 1) - 1,
      latestMonthNameStr,
      latestMonthMin,
      latestMonthPay,
      latestMonthCount: latestMonthShifts.length,
    };
  }, [shifts, lang]);

  const monthShifts = useMemo(
    () => shifts.filter((s) => s.date.startsWith(monthKey)),
    [shifts, monthKey]
  );

  const monthLatestShiftDate = useMemo(() => {
    return monthShifts.length > 0 ? monthShifts[0].date : null;
  }, [monthShifts]);

  const [selectedGridDate, setSelectedGridDate] = useState<string>(() => {
    if (monthShifts.length > 0) return monthShifts[0].date;
    const todayPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    return todayIso.startsWith(todayPrefix) ? todayIso : `${todayPrefix}-01`;
  });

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

  const [tableAnchorDate, setTableAnchorDate] = useState<Date>(() => {
    if (shifts.length > 0) {
      const sorted = [...shifts].sort((a, b) => b.date.localeCompare(a.date));
      const [ly, lm, ld] = sorted[0].date.split('-').map(Number);
      return new Date(ly, (lm || 1) - 1, ld || 1);
    }
    return new Date(year, monthIndex, 1);
  });

  const [sortAscending, setSortAscending] = useState<boolean>(true);

  const handleSetTablePeriod = (p: TablePeriodFilter) => {
    setTablePeriod(p);
    try {
      localStorage.setItem('shiftlog_table_period_filter', p);
    } catch {
      // ignore storage errors
    }
    if (p === 'week' && latestRegistered) {
      setTableAnchorDate(latestRegistered.latestWeekMonday);
    } else if (p === 'month' && latestRegistered) {
      setTableAnchorDate(
        new Date(latestRegistered.latestMonthYear, latestRegistered.latestMonthIndex, 1)
      );
    }
  };

  useEffect(() => {
    setTableAnchorDate(new Date(year, monthIndex, 1));
    if (!selectedGridDate.startsWith(monthKey)) {
      if (monthLatestShiftDate) {
        setSelectedGridDate(monthLatestShiftDate);
      } else {
        setSelectedGridDate(todayIso.startsWith(monthKey) ? todayIso : `${monthKey}-01`);
      }
    }
  }, [year, monthIndex, monthKey, todayIso, selectedGridDate, monthLatestShiftDate]);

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

  const weekdaysMonFirst =
    lang === 'en'
      ? WEEKDAY_MON_FIRST_EN
      : lang === 'es'
      ? WEEKDAY_MON_FIRST_ES
      : WEEKDAY_MON_FIRST_PT;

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
    return { pay, paidMin, count: monthShifts.length };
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
    () =>
      shifts
        .filter((s) => s.date === selectedGridDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [shifts, selectedGridDate]
  );

  // --- Table View Period Calculations ---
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
      return {
        tableFilteredShifts: sorted,
        periodNavigationLabel: String(curY),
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
      const lbl =
        lang === 'en'
          ? `${monthNames[curM].charAt(0).toUpperCase() + monthNames[curM].slice(1)} ${curY}`
          : `${monthNames[curM].charAt(0).toUpperCase() + monthNames[curM].slice(1)} de ${curY}`;
      return {
        tableFilteredShifts: sorted,
        periodNavigationLabel: lbl,
      };
    }

    if (tablePeriod === 'week') {
      const dt = new Date(tableAnchorDate);
      const dayOfWeek = dt.getDay();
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

      return {
        tableFilteredShifts: sorted,
        periodNavigationLabel: `${mStartStr} – ${mEndStr}`,
      };
    }

    // pay_period (1-15 or 16-end of month)
    const curY = tableAnchorDate.getFullYear();
    const curM = tableAnchorDate.getMonth();
    const day = tableAnchorDate.getDate();
    const isFirstHalf = day <= 15;
    const startDay = isFirstHalf ? 1 : 16;
    const endDay = isFirstHalf ? 15 : new Date(curY, curM + 1, 0).getDate();

    const startIso = `${curY}-${String(curM + 1).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`;
    const endIso = `${curY}-${String(curM + 1).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;

    const filtered = shifts.filter((s) => s.date >= startIso && s.date <= endIso);
    const sorted = filtered.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);
      return sortAscending ? cmp : -cmp;
    });

    const label = `${String(startDay).padStart(2, '0')}/${String(curM + 1).padStart(2, '0')} – ${String(endDay).padStart(2, '0')}/${String(curM + 1).padStart(2, '0')}`;
    return {
      tableFilteredShifts: sorted,
      periodNavigationLabel: label,
    };
  }, [tablePeriod, shifts, tableAnchorDate, sortAscending, lang, t]);

  const tableTotals = useMemo(() => {
    const totalMinutes = tableFilteredShifts.reduce((acc, s) => acc + s.paidMinutes, 0);
    const totalPay = tableFilteredShifts.reduce((acc, s) => acc + s.totalPay, 0);
    return {
      totalMinutes,
      totalHoursDecimal: formatDecimalHours(totalMinutes),
      totalPay,
      count: tableFilteredShifts.length,
    };
  }, [tableFilteredShifts]);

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
          if (curDay <= 15) next.setDate(16);
          else {
            next.setMonth(next.getMonth() + 1);
            next.setDate(1);
          }
        } else {
          if (curDay > 15) next.setDate(1);
          else {
            next.setMonth(next.getMonth() - 1);
            next.setDate(16);
          }
        }
      }
      return next;
    });
  };

  const handleGoToLatestDate = () => {
    if (!latestRegistered) return;
    if (
      onSelectYearMonth &&
      (year !== latestRegistered.latestMonthYear ||
        monthIndex !== latestRegistered.latestMonthIndex)
    ) {
      onSelectYearMonth(latestRegistered.latestMonthYear, latestRegistered.latestMonthIndex);
    }
    setSelectedGridDate(latestRegistered.latestDate);
    handleSetMode('grid');
  };

  const handleGoToLatestWeek = () => {
    if (!latestRegistered) return;
    handleSetMode('table');
    handleSetTablePeriod('week');
    setTableAnchorDate(latestRegistered.latestWeekMonday);
  };

  const handleGoToLatestMonth = () => {
    if (!latestRegistered) return;
    if (
      onSelectYearMonth &&
      (year !== latestRegistered.latestMonthYear ||
        monthIndex !== latestRegistered.latestMonthIndex)
    ) {
      onSelectYearMonth(latestRegistered.latestMonthYear, latestRegistered.latestMonthIndex);
    }
    handleSetMode('grid');
  };

  const formatShiftCount = (count: number) =>
    count === 1
      ? t.common.shiftsSingular
      : t.common.shiftsPlural.replace('{count}', String(count));

  const renderShiftRow = (s: Shift) => {
    const overnight = s.endTime < s.startTime ? ` ${t.common.overnightShort}` : '';
    return (
      <button
        key={s.id}
        type="button"
        onClick={() => onEditShift(s)}
        className="w-full text-left p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 hover:border-sky-600/50 dark:hover:border-sky-400/50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
      >
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {s.jobName}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {s.startTime}–{s.endTime}
            {overnight} · {formatDurationHM(s.paidMinutes)}
            {s.breakMinutes > 0 ? ` · ${s.breakMinutes}m` : ''}
          </p>
        </div>

        <div className="text-right shrink-0 space-y-0.5">
          <p className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatMoney(s.totalPay, currency)}
          </p>
          {s.tips > 0 && (
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              +{formatMoney(s.tips, currency)} {t.calendar.tips.toLowerCase()}
            </p>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header: Title + Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.calendar.title}
          </h1>
          {/* Single calm monthly summary */}
          {mode !== 'table' && (
            <p className="text-sm text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {formatDurationHM(monthTotals.paidMin)} ·{' '}
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                {formatMoney(monthTotals.pay, currency)}
              </span>{' '}
              · <span className="font-sans">{formatShiftCount(monthTotals.count)}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenOcr}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-4 h-4 text-sky-700 dark:text-sky-400" />
            <span>{t.calendar.importRoster}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setExportOpen((v) => !v);
              setExportDoneCount(null);
            }}
            aria-expanded={exportOpen}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4 text-sky-700 dark:text-sky-400" />
            <span>{t.calendar.exportCalendar}</span>
          </button>

          <button
            type="button"
            onClick={() => onAddShiftForDate(selectedGridDate || todayIso)}
            className="min-h-[44px] px-4 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.calendar.addShift}</span>
          </button>
        </div>
      </div>

      {exportOpen && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.calendar.exportTitle}
          </h2>
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={t.calendar.exportTitle}>
            {(
              [
                { key: 'future', label: t.calendar.exportFuture, count: futureShifts.length },
                { key: 'all', label: t.calendar.exportAll, count: shifts.length },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="radio"
                aria-checked={exportScope === opt.key}
                onClick={() => {
                  setExportScope(opt.key);
                  setExportDoneCount(null);
                }}
                className={`min-h-[44px] px-4 rounded-xl border text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  exportScope === opt.key
                    ? 'border-sky-700 bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>{opt.label}</span>
                <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                  {t.calendar.exportCount.replace('{count}', String(opt.count))}
                </span>
              </button>
            ))}
          </div>
          {exportSelection.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.calendar.exportEmpty}</p>
          ) : (
            <button
              type="button"
              onClick={handleExportIcs}
              className="min-h-[44px] px-5 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{t.calendar.exportDownload}</span>
            </button>
          )}
          {exportDoneCount !== null && (
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="w-4 h-4" />
              {t.calendar.exportDone.replace('{count}', String(exportDoneCount))}
            </p>
          )}
        </section>
      )}

      {/* 3 Summary Cards: Última data, Última semana, Último mês */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Card 1: Última data */}
        <button
          type="button"
          onClick={handleGoToLatestDate}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-left hover:border-sky-600/50 dark:hover:border-sky-400/50 transition-colors cursor-pointer group shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.calendar.lastRegisteredDate}
            </span>
            <span className="w-2 h-2 rounded-full bg-sky-600 dark:bg-sky-400 shrink-0" />
          </div>
          <p className="mt-1.5 text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors truncate">
            {latestRegistered
              ? formatShiftDateWorkLog(latestRegistered.latestDate, lang)
              : t.calendar.noShiftsRecorded}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {latestRegistered ? (
              <>
                {formatDurationHM(latestRegistered.latestDateMin)} ·{' '}
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  {formatMoney(latestRegistered.latestDatePay, currency)}
                </span>
              </>
            ) : (
              '–'
            )}
          </p>
        </button>

        {/* Card 2: Última semana */}
        <button
          type="button"
          onClick={handleGoToLatestWeek}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-left hover:border-sky-600/50 dark:hover:border-sky-400/50 transition-colors cursor-pointer group shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.calendar.lastRegisteredWeek}
            </span>
            <span className="w-2 h-2 rounded-full bg-sky-600/60 dark:bg-sky-400/60 shrink-0" />
          </div>
          <p className="mt-1.5 text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors truncate">
            {latestRegistered ? latestRegistered.latestWeekPeriodStr : '–'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {latestRegistered ? (
              <>
                {formatDurationHM(latestRegistered.latestWeekMin)} ·{' '}
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  {formatMoney(latestRegistered.latestWeekPay, currency)}
                </span>
              </>
            ) : (
              '–'
            )}
          </p>
        </button>

        {/* Card 3: Último mês */}
        <button
          type="button"
          onClick={handleGoToLatestMonth}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-left hover:border-sky-600/50 dark:hover:border-sky-400/50 transition-colors cursor-pointer group shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.calendar.lastRegisteredMonth}
            </span>
            <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
          </div>
          <p className="mt-1.5 text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors truncate">
            {latestRegistered ? latestRegistered.latestMonthNameStr : '–'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {latestRegistered ? (
              <>
                {formatDurationHM(latestRegistered.latestMonthMin)} ·{' '}
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  {formatMoney(latestRegistered.latestMonthPay, currency)}
                </span>
              </>
            ) : (
              '–'
            )}
          </p>
        </button>
      </section>

      {/* Controls Bar: Period Nav + Discreet "Ver como" Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        {mode !== 'table' ? (
          <div className="inline-flex items-center gap-1 self-start">
            <button
              type="button"
              onClick={onPrevMonth}
              aria-label={t.calendar.prevMonthAria}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="min-w-[148px] text-center text-sm font-semibold text-slate-900 dark:text-slate-100">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={onNextMonth}
              aria-label={t.calendar.nextMonthAria}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1 self-start">
            {tablePeriod !== 'all' && (
              <button
                type="button"
                onClick={() => handleNavigateTablePeriod('prev')}
                aria-label={t.calendar.prevPeriodAria}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <span className="min-w-[148px] text-center text-sm font-semibold text-slate-900 dark:text-slate-100">
              {periodNavigationLabel}
            </span>
            {tablePeriod !== 'all' && (
              <button
                type="button"
                onClick={() => handleNavigateTablePeriod('next')}
                aria-label={t.calendar.nextPeriodAria}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        )}

        {/* Discreet secondary "Ver como" switcher */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {t.calendar.viewAsLabel}:
          </span>
          <div
            role="tablist"
            aria-label={t.calendar.viewAsLabel}
            className="inline-flex items-center rounded-lg bg-slate-200/70 dark:bg-slate-800/80 p-0.5"
          >
            {(
              [
                { key: 'grid', label: t.calendar.viewGrid },
                { key: 'list', label: t.calendar.viewList },
                { key: 'table', label: t.calendar.viewTable },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={mode === opt.key}
                onClick={() => handleSetMode(opt.key)}
                className={`min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === opt.key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* MODE 1: MONTHLY GRID (Default) */}
      {mode === 'grid' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Calendar Grid Card */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
            <div className="grid grid-cols-7 gap-1 mb-2">
              {weekdaysMonFirst.map((wd) => (
                <div
                  key={wd}
                  className="text-center text-xs font-medium text-slate-500 dark:text-slate-400 py-1.5"
                >
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {gridCells.map((cell) => {
                const dayList = shiftsByDate.get(cell.isoDate) ?? [];
                const hasShifts = dayList.length > 0;
                const isSelected = selectedGridDate === cell.isoDate;

                return (
                  <button
                    key={cell.isoDate}
                    type="button"
                    onClick={() => setSelectedGridDate(cell.isoDate)}
                    className={`relative min-h-[48px] sm:min-h-[56px] rounded-xl flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50 dark:bg-sky-950/60 ring-2 ring-sky-700 dark:ring-sky-400 text-sky-900 dark:text-sky-100'
                        : cell.isCurrentMonth
                        ? 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
                        : 'text-slate-300 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <span
                      className={`text-sm font-mono tabular-nums ${
                        cell.isToday
                          ? 'font-bold text-sky-700 dark:text-sky-400'
                          : hasShifts
                          ? 'font-semibold'
                          : 'font-normal'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    <span className="h-1.5 flex items-center justify-center gap-0.5">
                      {hasShifts && (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-700 dark:bg-sky-400" />
                          {dayList.length > 1 && (
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-700/60 dark:bg-sky-400/60" />
                          )}
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Panel */}
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {formatShiftDateWorkLog(selectedGridDate, lang)}
                  {selectedGridDate === todayIso ? ` · ${t.calendar.today}` : ''}
                </h2>
                {selectedDayShifts.length > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                    {formatDurationHM(
                      selectedDayShifts.reduce((a, s) => a + s.paidMinutes, 0)
                    )}{' '}
                    ·{' '}
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      {formatMoney(
                        selectedDayShifts.reduce((a, s) => a + s.totalPay, 0),
                        currency
                      )}
                    </span>
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onAddShiftForDate(selectedGridDate)}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t.calendar.addShift}</span>
              </button>
            </div>

            {selectedDayShifts.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {t.calendar.noShiftsDay}
                </p>
                <button
                  type="button"
                  onClick={() => onAddShiftForDate(selectedGridDate)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.calendar.addAnotherShift}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedDayShifts.map(renderShiftRow)}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 2: LIST */}
      {mode === 'list' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {listRows.map((row) => {
            const dayShifts = shiftsByDate.get(row.isoDate) ?? [];
            const dayTotal = dayShifts.reduce((a, s) => a + s.totalPay, 0);
            const dayMin = dayShifts.reduce((a, s) => a + s.paidMinutes, 0);

            return (
              <div key={row.isoDate} className="p-4 sm:px-5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <span
                      className={`text-sm font-mono font-bold tabular-nums ${
                        row.isToday
                          ? 'text-sky-700 dark:text-sky-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {row.dayNumberStr}
                    </span>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {row.weekdayAbbr}
                      {row.isToday ? ` · ${t.calendar.today}` : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {dayShifts.length > 0 && (
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatDurationHM(dayMin)} ·{' '}
                        <strong className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          {formatMoney(dayTotal, currency)}
                        </strong>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onAddShiftForDate(row.isoDate)}
                      aria-label={t.calendar.addAnotherShift}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-sky-700 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {dayShifts.length > 0 && (
                  <div className="space-y-2">
                    {dayShifts.map(renderShiftRow)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODE 3: TABLE (Work Log) */}
      {mode === 'table' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: t.calendar.tableTabs.all },
                { key: 'pay_period', label: t.calendar.tableTabs.payPeriod },
                { key: 'week', label: t.calendar.tableTabs.week },
                { key: 'month', label: t.calendar.tableTabs.month },
                { key: 'year', label: t.calendar.tableTabs.year },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSetTablePeriod(tab.key)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tablePeriod === tab.key
                    ? 'bg-sky-700 text-white dark:bg-sky-600'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[320px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                  <th className="py-3 px-4 text-left font-medium text-slate-500 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => setSortAscending((s) => !s)}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      title={t.calendar.sortByDate}
                    >
                      <span>{t.calendar.tableCols.date}</span>
                      <ArrowDownUp className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right font-medium text-slate-500 dark:text-slate-400">
                    {t.calendar.tableCols.hours}
                  </th>
                  <th className="py-3 px-4 text-right font-medium text-slate-500 dark:text-slate-400">
                    {t.calendar.tableCols.wages}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tableFilteredShifts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      {t.calendar.noShiftsPeriod}
                    </td>
                  </tr>
                ) : (
                  tableFilteredShifts.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => onEditShift(s)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {formatShiftDateWorkLog(s.date, lang)}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {s.startTime}–{s.endTime} · <span className="font-sans">{s.jobName}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {formatDecimalHours(s.paidMinutes)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatMoney(s.totalPay, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {tableFilteredShifts.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 font-semibold">
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-200">
                      {t.calendar.tableTotalLabel} · {formatShiftCount(tableTotals.count)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {tableTotals.totalHoursDecimal}h
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatMoney(tableTotals.totalPay, currency)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
