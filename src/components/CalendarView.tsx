import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Coffee,
  List,
  Plus,
} from 'lucide-react';
import { CurrencyCode, Shift } from '../types/shiftlog';
import {
  MONTH_NAMES_LOWER_PT,
  WEEKDAY_MON_FIRST_PT,
  formatDurationHM,
  formatMoney,
  getDescendingMonthDays,
  getMonSunGridDays,
  getTodayIso,
} from '../lib/dateUtils';

interface CalendarViewProps {
  year: number;
  monthIndex: number;
  shifts: Shift[];
  currency: CurrencyCode;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onAddShiftForDate: (isoDate: string) => void;
  onEditShift: (shift: Shift) => void;
}

type CalendarDisplayMode = 'list' | 'grid';

export function CalendarView({
  year,
  monthIndex,
  shifts,
  currency,
  onPrevMonth,
  onNextMonth,
  onAddShiftForDate,
  onEditShift,
}: CalendarViewProps) {
  const [mode, setMode] = useState<CalendarDisplayMode>('list');
  const [selectedGridDate, setSelectedGridDate] = useState<string>(getTodayIso());

  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const monthLabel = `${MONTH_NAMES_LOWER_PT[monthIndex]} de ${year}`;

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
    () => getDescendingMonthDays(year, monthIndex, maxShiftDay),
    [year, monthIndex, maxShiftDay]
  );

  const gridCells = useMemo(
    () => getMonSunGridDays(year, monthIndex),
    [year, monthIndex]
  );

  const selectedDayShifts = useMemo(
    () => shifts.filter((s) => s.date === selectedGridDate),
    [shifts, selectedGridDate]
  );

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
    <div className="relative pb-24 sm:pb-16">
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] overflow-hidden shadow-sm">
        {/* Month Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#1F2733] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-[#F3F4F6] tracking-tight truncate">
              {monthLabel}
            </h2>
            <p className="font-mono text-xs sm:text-sm tabular-nums text-slate-500 dark:text-[#9CA3AF] mt-0.5">
              <span className="text-[#34D399] font-semibold">
                {formatMoney(monthTotals.pay, currency)}
              </span>{' '}
              · {formatDurationHM(monthTotals.paidMin)}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMode((m) => (m === 'list' ? 'grid' : 'list'))}
              title={mode === 'list' ? 'Alternar para Grade Mensal' : 'Alternar para Lista Diária'}
              className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] text-slate-700 dark:text-[#F3F4F6] hover:border-[#2979FF] inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              {mode === 'list' ? (
                <>
                  <CalendarDays className="w-4 h-4 text-[#60A5FA]" />
                  <span className="hidden xs:inline">Grade</span>
                </>
              ) : (
                <>
                  <List className="w-4 h-4 text-[#60A5FA]" />
                  <span className="hidden xs:inline">Lista</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onPrevMonth}
              aria-label="Mês anterior"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] text-slate-700 dark:text-[#F3F4F6] hover:border-[#2979FF] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onNextMonth}
              aria-label="Próximo mês"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] text-slate-700 dark:text-[#F3F4F6] hover:border-[#2979FF] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode 1: Daily Descending List (Default HoursLog) */}
        {mode === 'list' ? (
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
                            Hoje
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
                            title="Adicionar outro turno neste dia"
                            className="ml-1 w-6 h-6 rounded-lg bg-slate-100 dark:bg-[#1C222D] text-[#60A5FA] hover:bg-[#132D5E] flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 dark:text-[#9CA3AF]/50">
                          Toque para registrar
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
        ) : (
          /* Mode 2: Mon-Sun Monthly Grid */
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_MON_FIRST_PT.map((label, idx) => (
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
                  Turnos em {selectedGridDate.split('-').reverse().join('/')}
                </span>
                <button
                  type="button"
                  onClick={() => onAddShiftForDate(selectedGridDate)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#132D5E] text-[#60A5FA] text-xs font-semibold hover:bg-[#2979FF] hover:text-white transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Novo turno
                </button>
              </div>
              {selectedDayShifts.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#9CA3AF] py-3 text-center bg-slate-50 dark:bg-[#0B0E13] rounded-xl border border-slate-200 dark:border-[#1F2733]">
                  Nenhum turno registrado nesta data.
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
        aria-label="Adicionar turno manualmente"
        className="fixed bottom-24 sm:bottom-7 right-5 sm:right-8 z-30 w-14 h-14 rounded-2xl bg-[#2979FF] hover:bg-[#1E66E5] text-white shadow-xl shadow-[#2979FF]/30 flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
      >
        <Plus className="w-6 h-6" />
      </button>
    </div>
  );
}
