import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import {
  Location,
  PAYMENT_STATUS_LABELS,
  PaymentStatus,
  SHIFT_TYPE_LABELS,
  Shift,
  UserProfile,
} from '../types/shiftlog';
import { formatBRL, formatDateBR, toIsoDate } from '../lib/dateUtils';
import { exportShiftsToCSV, exportShiftsToPDF } from '../lib/exportReports';

interface ReportsViewProps {
  shifts: Shift[];
  locations: Location[];
  userProfile: UserProfile | null;
}

type PeriodPreset = 'current_month' | 'prev_month' | 'last_90' | 'current_year' | 'custom';

function getPresetRange(preset: PeriodPreset): { start: string; end: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  if (preset === 'current_month') {
    return {
      start: toIsoDate(new Date(y, m, 1)),
      end: toIsoDate(new Date(y, m + 1, 0)),
    };
  }
  if (preset === 'prev_month') {
    return {
      start: toIsoDate(new Date(y, m - 1, 1)),
      end: toIsoDate(new Date(y, m, 0)),
    };
  }
  if (preset === 'last_90') {
    const start = new Date(now);
    start.setDate(start.getDate() - 90);
    return {
      start: toIsoDate(start),
      end: toIsoDate(now),
    };
  }
  // current_year
  return {
    start: `${y}-01-01`,
    end: `${y}-12-31`,
  };
}

export function ReportsView({ shifts, locations, userProfile }: ReportsViewProps) {
  const initialRange = useMemo(() => getPresetRange('current_month'), []);
  const [preset, setPreset] = useState<PeriodPreset>('current_month');
  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);
  const [locationFilter, setLocationFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');

  const handlePresetChange = (nextPreset: PeriodPreset) => {
    setPreset(nextPreset);
    if (nextPreset !== 'custom') {
      const range = getPresetRange(nextPreset);
      setStartDate(range.start);
      setEndDate(range.end);
    }
  };

  const uniqueLocations = useMemo(() => {
    const set = new Set<string>();
    for (const loc of locations) set.add(loc.name);
    for (const s of shifts) set.add(s.locationName);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [locations, shifts]);

  const filteredShifts = useMemo(() => {
    return shifts.filter((s) => {
      if (startDate && s.date < startDate) return false;
      if (endDate && s.date > endDate) return false;
      if (locationFilter !== 'all' && s.locationName !== locationFilter) return false;
      if (statusFilter !== 'all' && s.paymentStatus !== statusFilter) return false;
      return true;
    });
  }, [shifts, startDate, endDate, locationFilter, statusFilter]);

  const summary = useMemo(() => {
    const active = filteredShifts.filter((s) => s.paymentStatus !== 'cancelado');
    const totalCount = active.length;
    const totalHours = active.reduce((acc, s) => acc + s.durationHours, 0);
    const totalGross = active.reduce((acc, s) => acc + s.value, 0);
    const totalPaid = active
      .filter((s) => s.paymentStatus === 'pago')
      .reduce((acc, s) => acc + s.value, 0);
    const totalPending = active
      .filter((s) => s.paymentStatus === 'pendente')
      .reduce((acc, s) => acc + s.value, 0);
    const avgHourly = totalHours > 0 ? totalGross / totalHours : 0;

    return { totalCount, totalHours, totalGross, totalPaid, totalPending, avgHourly };
  }, [filteredShifts]);

  const breakdownByLocation = useMemo(() => {
    const map = new Map<
      string,
      { name: string; count: number; hours: number; gross: number; paid: number; pending: number }
    >();
    for (const s of filteredShifts) {
      if (s.paymentStatus === 'cancelado') continue;
      const cur = map.get(s.locationName) ?? {
        name: s.locationName,
        count: 0,
        hours: 0,
        gross: 0,
        paid: 0,
        pending: 0,
      };
      cur.count += 1;
      cur.hours += s.durationHours;
      cur.gross += s.value;
      if (s.paymentStatus === 'pago') cur.paid += s.value;
      if (s.paymentStatus === 'pendente') cur.pending += s.value;
      map.set(s.locationName, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.gross - a.gross);
  }, [filteredShifts]);

  const periodLabel = `${formatDateBR(startDate)} a ${formatDateBR(endDate)}`;

  const handleExportCsv = () => {
    exportShiftsToCSV(filteredShifts, `shiftlog-relatorio-${startDate}_${endDate}`);
  };

  const handleExportPdf = () => {
    exportShiftsToPDF(filteredShifts, {
      periodLabel,
      userProfile,
      locationFilterLabel: locationFilter === 'all' ? 'Todos os Locais' : locationFilter,
      filename: `shiftlog-relatorio-${startDate}_${endDate}`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Filter & Export Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Relatórios Financeiros e de Carga Horária
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Filtre por período, local e status para gerar demonstrativos prontos em PDF ou planilha CSV.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={filteredShifts.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Exportar CSV
            </button>
            <button
              type="button"
              disabled={filteredShifts.length === 0}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Exportar PDF
            </button>
          </div>
        </div>

        {/* Presets & Date Range */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Período Rápido
            </label>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
              {(
                [
                  { key: 'current_month', label: 'Mês Atual' },
                  { key: 'prev_month', label: 'Mês Anterior' },
                  { key: 'last_90', label: '90 Dias' },
                  { key: 'current_year', label: 'Ano' },
                  { key: 'custom', label: 'Personalizado' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handlePresetChange(item.key)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    preset === item.key
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Data Início
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset('custom');
                setStartDate(e.target.value);
              }}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Data Fim
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset('custom');
                setEndDate(e.target.value);
              }}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="lg:col-span-3 flex gap-2">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Local
              </label>
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">Todos</option>
                {uniqueLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | PaymentStatus)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">Todos</option>
                <option value="pendente">Pendente</option>
                <option value="pago">Pago</option>
                <option value="cancelado">Cancelado</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Summary KPI Grid */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Plantões Ativos</p>
          <p className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.totalCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Carga Horária</p>
          <p className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.totalHours.toFixed(1)}h
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Bruto</p>
          <p className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatBRL(summary.totalGross)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Recebido</p>
          <p className="mt-1 font-display text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatBRL(summary.totalPaid)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">A Receber</p>
          <p className="mt-1 font-display text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {formatBRL(summary.totalPending)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Média / Hora</p>
          <p className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatBRL(summary.avgHourly)}
          </p>
        </div>
      </section>

      {/* Breakdown by Location */}
      {breakdownByLocation.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Consolidado por Hospital / Local
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Local / Hospital</th>
                  <th className="py-3 px-4 text-right">Qtd.</th>
                  <th className="py-3 px-4 text-right">Horas</th>
                  <th className="py-3 px-4 text-right">Total Bruto</th>
                  <th className="py-3 px-4 text-right">Recebido</th>
                  <th className="py-3 px-4 text-right">Pendente</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {breakdownByLocation.map((row) => (
                  <tr key={row.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                      {row.name}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {row.count}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {row.hours.toFixed(1)}h
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatBRL(row.gross)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatBRL(row.paid)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-amber-600 dark:text-amber-400">
                      {formatBRL(row.pending)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Detailed Ledger Preview */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Pré-visualização do Relatório ({filteredShifts.length} registros)
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {periodLabel}
          </span>
        </div>

        {filteredShifts.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Download className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Nenhum plantão encontrado para este filtro.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ajuste o intervalo de datas ou os filtros acima para gerar o relatório.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Horário</th>
                  <th className="py-3 px-4">Dur.</th>
                  <th className="py-3 px-4">Local / Hospital</th>
                  <th className="py-3 px-4">Setor · Tipo</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {filteredShifts.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatDateBR(s.date)}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {s.startTime}–{s.endTime}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {s.durationHours}h
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                      {s.locationName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                      {s.title} · {SHIFT_TYPE_LABELS[s.shiftType]}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-semibold">
                      <span
                        className={
                          s.paymentStatus === 'pago'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : s.paymentStatus === 'pendente'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-400'
                        }
                      >
                        {PAYMENT_STATUS_LABELS[s.paymentStatus]}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                      {formatBRL(s.value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
