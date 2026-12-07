import { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Plus,
  Search,
  ScanText,
} from 'lucide-react';
import {
  Location,
  PAYMENT_STATUS_LABELS,
  PaymentStatus,
  SHIFT_TYPE_LABELS,
  Shift,
} from '../types/shiftlog';
import {
  formatBRL,
  formatDateBR,
  getMonthGridDays,
  getTodayIso,
  MONTH_NAMES_PT,
  WEEKDAY_SHORT_PT,
} from '../lib/dateUtils';

interface CalendarWorkspaceProps {
  shifts: Shift[];
  locations: Location[];
  isLoading: boolean;
  currentYear: number;
  currentMonth: number; // 0-11
  onChangeMonth: (year: number, month: number) => void;
  onAddShiftForDate: (isoDate: string) => void;
  onEditShift: (shift: Shift) => void;
  onQuickTogglePayment: (shift: Shift) => Promise<void>;
  onNavigateToOcr: () => void;
}

export function CalendarWorkspace({
  shifts,
  locations,
  isLoading,
  currentYear,
  currentMonth,
  onChangeMonth,
  onAddShiftForDate,
  onEditShift,
  onQuickTogglePayment,
  onNavigateToOcr,
}: CalendarWorkspaceProps) {
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [selectedDayIso, setSelectedDayIso] = useState<string>(getTodayIso());
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const locationColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of locations) {
      map.set(loc.id, loc.color);
      map.set(loc.name.toLowerCase(), loc.color);
    }
    return map;
  }, [locations]);

  const getShiftColor = (shift: Shift): string => {
    if (shift.locationId && locationColorMap.has(shift.locationId)) {
      return locationColorMap.get(shift.locationId)!;
    }
    const byName = locationColorMap.get(shift.locationName.toLowerCase());
    return byName ?? '#2563EB';
  };

  const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;

  const filteredMonthShifts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shifts.filter((s) => {
      if (!s.date.startsWith(monthPrefix)) return false;
      if (locationFilter !== 'all' && s.locationName !== locationFilter) return false;
      if (statusFilter !== 'all' && s.paymentStatus !== statusFilter) return false;
      if (q) {
        const hay = `${s.title} ${s.locationName} ${s.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [shifts, monthPrefix, locationFilter, statusFilter, searchQuery]);

  const monthKPIs = useMemo(() => {
    const active = filteredMonthShifts.filter((s) => s.paymentStatus !== 'cancelado');
    const totalCount = active.length;
    const totalHours = active.reduce((acc, s) => acc + s.durationHours, 0);
    const totalGross = active.reduce((acc, s) => acc + s.value, 0);
    const totalPaid = active
      .filter((s) => s.paymentStatus === 'pago')
      .reduce((acc, s) => acc + s.value, 0);
    const totalPending = active
      .filter((s) => s.paymentStatus === 'pendente')
      .reduce((acc, s) => acc + s.value, 0);
    return { totalCount, totalHours, totalGross, totalPaid, totalPending };
  }, [filteredMonthShifts]);

  const shiftsByDay = useMemo(() => {
    const map = new Map<string, Shift[]>();
    for (const s of filteredMonthShifts) {
      const existing = map.get(s.date);
      if (existing) {
        existing.push(s);
      } else {
        map.set(s.date, [s]);
      }
    }
    return map;
  }, [filteredMonthShifts]);

  const gridDays = useMemo(
    () => getMonthGridDays(currentYear, currentMonth),
    [currentYear, currentMonth]
  );

  const uniqueLocationsInShifts = useMemo(() => {
    const set = new Set<string>();
    for (const loc of locations) set.add(loc.name);
    for (const s of shifts) set.add(s.locationName);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [locations, shifts]);

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      onChangeMonth(currentYear - 1, 11);
    } else {
      onChangeMonth(currentYear, currentMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      onChangeMonth(currentYear + 1, 0);
    } else {
      onChangeMonth(currentYear, currentMonth + 1);
    }
  };

  const handleToday = () => {
    const now = new Date();
    onChangeMonth(now.getFullYear(), now.getMonth());
    setSelectedDayIso(getTodayIso());
  };

  const selectedDayShifts = shiftsByDay.get(selectedDayIso) ?? [];

  const handleQuickPay = async (shift: Shift) => {
    if (shift.paymentStatus === 'cancelado') return;
    setTogglingId(shift.id);
    try {
      await onQuickTogglePayment(shift);
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip (Single-elevation flat grid with hairline dividers) */}
      <section
        aria-label="Resumo do mês"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800"
      >
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Plantões no Mês
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {isLoading ? '—' : monthKPIs.totalCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {MONTH_NAMES_PT[currentMonth]} {currentYear}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Carga Horária
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {isLoading ? '—' : `${monthKPIs.totalHours.toFixed(1)}h`}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {monthKPIs.totalCount > 0
              ? `Média ${(monthKPIs.totalHours / monthKPIs.totalCount).toFixed(1)}h por plantão`
              : 'Sem horas registradas'}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Previsto no Mês
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {isLoading ? '—' : formatBRL(monthKPIs.totalGross)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {monthKPIs.totalHours > 0
              ? `${formatBRL(monthKPIs.totalGross / monthKPIs.totalHours)} / hora`
              : 'Bruto estimado'}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Recebido / A Receber
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {isLoading ? '—' : formatBRL(monthKPIs.totalPaid)}
          </p>
          <p className="mt-1 text-xs text-amber-600 dark:text-amber-400 tabular-nums font-medium">
            Pendente: {formatBRL(monthKPIs.totalPending)}
          </p>
        </div>
      </section>

      {/* Toolbar: Month navigation, Filters, View Switcher */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-950">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Mês anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3.5 py-1.5 text-sm font-semibold text-slate-900 dark:text-white min-w-[155px] text-center whitespace-nowrap">
              {MONTH_NAMES_PT[currentMonth]} {currentYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Próximo mês"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleToday}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Hoje
          </button>

          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'calendar'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Calendário
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Lista
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial sm:w-52">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar setor ou local..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            aria-label="Filtrar por local"
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Todos os Locais</option>
            {uniqueLocationsInShifts.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            {(
              [
                { key: 'all', label: 'Todos' },
                { key: 'pendente', label: 'Pendentes' },
                { key: 'pago', label: 'Pagos' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === opt.key
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Calendar or List View */}
      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 space-y-4">
          <div className="h-6 w-48 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
          <div className="grid grid-cols-7 gap-3">
            {Array.from({ length: 14 }).map((_, idx) => (
              <div key={idx} className="h-24 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
            ))}
          </div>
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Calendar Grid */}
          <div className="xl:col-span-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {/* Weekday headers */}
            <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              {WEEKDAY_SHORT_PT.map((day) => (
                <div
                  key={day}
                  className="py-2.5 px-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400"
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Days grid */}
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-200 dark:divide-slate-800">
              {gridDays.map((cell) => {
                const dayShifts = shiftsByDay.get(cell.isoDate) ?? [];
                const isSelected = selectedDayIso === cell.isoDate;

                return (
                  <div
                    key={cell.isoDate}
                    onClick={() => setSelectedDayIso(cell.isoDate)}
                    className={`min-h-[112px] p-1.5 sm:p-2 flex flex-col transition-colors cursor-pointer group ${
                      cell.isCurrentMonth
                        ? 'bg-white dark:bg-slate-900 hover:bg-slate-50/90 dark:hover:bg-slate-800/40'
                        : 'bg-slate-50/70 dark:bg-slate-950/60 text-slate-400 dark:text-slate-600'
                    } ${isSelected ? 'ring-2 ring-inset ring-blue-600 dark:ring-blue-500' : ''}`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 text-xs font-mono tabular-nums rounded-md ${
                          cell.isToday
                            ? 'bg-blue-600 text-white font-bold'
                            : cell.isCurrentMonth
                              ? 'text-slate-700 dark:text-slate-200 font-medium'
                              : 'text-slate-400 dark:text-slate-600'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDayIso(cell.isoDate);
                          onAddShiftForDate(cell.isoDate);
                        }}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-all cursor-pointer"
                        aria-label={`Adicionar plantão em ${formatDateBR(cell.isoDate)}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="space-y-1 flex-1 overflow-hidden">
                      {dayShifts.slice(0, 3).map((shift) => {
                        const color = getShiftColor(shift);
                        const isCancelled = shift.paymentStatus === 'cancelado';
                        return (
                          <button
                            key={shift.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDayIso(cell.isoDate);
                              onEditShift(shift);
                            }}
                            className={`w-full text-left px-1.5 py-1 rounded border text-[11px] leading-tight transition-colors cursor-pointer ${
                              isCancelled
                                ? 'bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400 line-through'
                                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-xs shrink-0"
                                style={{ backgroundColor: color }}
                                aria-hidden="true"
                              />
                              <span className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                                {shift.startTime}
                              </span>
                              <span className="truncate font-medium">{shift.locationName}</span>
                            </div>
                            <div className="hidden sm:flex items-center justify-between gap-1 mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                              <span className="truncate">{shift.title}</span>
                              <span
                                className={`shrink-0 font-medium ${
                                  shift.paymentStatus === 'pago'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : shift.paymentStatus === 'pendente'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-400'
                                }`}
                              >
                                {shift.paymentStatus === 'pago'
                                  ? 'Pago'
                                  : shift.paymentStatus === 'pendente'
                                    ? 'Pend.'
                                    : 'Canc.'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                      {dayShifts.length > 3 && (
                        <p className="text-[10px] font-medium text-blue-600 dark:text-blue-400 px-1">
                          +{dayShifts.length - 3} plantões
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Day Side Panel */}
          <aside className="xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Dia Selecionado
                </p>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatDateBR(selectedDayIso)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onAddShiftForDate(selectedDayIso)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar
              </button>
            </div>

            {selectedDayShifts.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Nenhum plantão neste dia.
                </p>
                <button
                  type="button"
                  onClick={onNavigateToOcr}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <ScanText className="w-3.5 h-3.5" />
                  Ou importar escala via OCR
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {selectedDayShifts.map((shift) => {
                  const color = getShiftColor(shift);
                  return (
                    <div
                      key={shift.id}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {shift.locationName}
                            </p>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                            {shift.title} · {SHIFT_TYPE_LABELS[shift.shiftType]}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                          {formatBRL(shift.value)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          {shift.startTime}–{shift.endTime} ({shift.durationHours}h)
                        </span>
                        <span
                          className={`font-medium ${
                            shift.paymentStatus === 'pago'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : shift.paymentStatus === 'pendente'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-400'
                          }`}
                        >
                          {PAYMENT_STATUS_LABELS[shift.paymentStatus]}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onEditShift(shift)}
                          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Editar detalhes
                        </button>
                        {shift.paymentStatus !== 'cancelado' && (
                          <button
                            type="button"
                            disabled={togglingId === shift.id}
                            onClick={() => handleQuickPay(shift)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {shift.paymentStatus === 'pago' ? 'Marcar Pendente' : 'Marcar Pago'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      ) : (
        /* List / Agenda View */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {filteredMonthShifts.length === 0 ? (
            <div className="p-12 text-center space-y-4">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Nenhum plantão encontrado em {MONTH_NAMES_PT[currentMonth]} {currentYear}.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Adicione um plantão manualmente ou envie uma foto/PDF da sua escala para preenchimento automático via OCR.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onAddShiftForDate(`${monthPrefix}-01`)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar Primeiro Plantão
                </button>
                <button
                  type="button"
                  onClick={onNavigateToOcr}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <ScanText className="w-3.5 h-3.5" />
                  Importar Escala (OCR)
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-4">Horário</th>
                    <th className="py-3 px-4">Local / Hospital</th>
                    <th className="py-3 px-4">Setor · Tipo</th>
                    <th className="py-3 px-4 text-right">Valor</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                  {filteredMonthShifts.map((shift) => {
                    const color = getShiftColor(shift);
                    return (
                      <tr
                        key={shift.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatDateBR(shift.date)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {shift.startTime}–{shift.endTime} · {shift.durationHours}h
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            <span className="font-medium text-slate-900 dark:text-white">
                              {shift.locationName}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {shift.title} · {SHIFT_TYPE_LABELS[shift.shiftType]}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                          {formatBRL(shift.value)}
                        </td>
                        <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              shift.paymentStatus === 'pago'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : shift.paymentStatus === 'pendente'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {PAYMENT_STATUS_LABELS[shift.paymentStatus]}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-3">
                          {shift.paymentStatus !== 'cancelado' && (
                            <button
                              type="button"
                              disabled={togglingId === shift.id}
                              onClick={() => handleQuickPay(shift)}
                              className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                            >
                              {shift.paymentStatus === 'pago' ? 'Reabrir' : 'Pagar'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditShift(shift)}
                            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            Editar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
