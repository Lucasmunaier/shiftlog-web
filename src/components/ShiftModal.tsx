import React, { useEffect, useMemo, useState } from 'react';
import { Coffee, Trash2, X } from 'lucide-react';
import {
  CurrencyCode,
  JOB_COLORS,
  Job,
  SCHEMA_LIMITS,
  Shift,
  ShiftInput,
} from '../types/shiftlog';
import {
  computeShiftMetrics,
  formatDurationHM,
  formatMoney,
  getJobInitials,
  getJobRateForDate,
  getTodayIso,
  isSunday,
} from '../lib/dateUtils';

interface ShiftModalProps {
  isOpen: boolean;
  initialDate?: string;
  defaultJobId?: string;
  editingShift?: Shift | null;
  jobs: Job[];
  currency: CurrencyCode;
  onClose: () => void;
  onSave: (input: ShiftInput, existingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

const BREAK_CHIPS = [0, 15, 30, 45, 60];
const TIP_CHIPS = [5, 10, 20, 30];

export function ShiftModal({
  isOpen,
  initialDate,
  defaultJobId,
  editingShift,
  jobs,
  currency,
  onClose,
  onSave,
  onDelete,
}: ShiftModalProps) {
  const [jobId, setJobId] = useState('');
  const [jobName, setJobName] = useState('');
  const [jobInitials, setJobInitials] = useState('JB');
  const [jobColor, setJobColor] = useState(JOB_COLORS[0]);
  const [date, setDate] = useState(getTodayIso());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:30');
  const [breakMinutes, setBreakMinutes] = useState<string>('30');
  const [unpaidBreak, setUnpaidBreak] = useState(true);
  const [hourlyRate, setHourlyRate] = useState<string>('14.15');
  const [tips, setTips] = useState<string>('0');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);

    if (editingShift) {
      setJobId(editingShift.jobId);
      setJobName(editingShift.jobName);
      setJobInitials(editingShift.jobInitials);
      setJobColor(editingShift.jobColor);
      setDate(editingShift.date);
      setStartTime(editingShift.startTime);
      setEndTime(editingShift.endTime);
      setBreakMinutes(String(editingShift.breakMinutes));
      setUnpaidBreak(editingShift.unpaidBreak);
      setHourlyRate(String(editingShift.hourlyRate));
      setTips(String(editingShift.tips));
      setNotes(editingShift.notes);
    } else {
      const preferredJob =
        jobs.find((j) => j.id === defaultJobId) ?? jobs[0] ?? null;
      const targetDate = initialDate || getTodayIso();
      const initialRate = getJobRateForDate(preferredJob, targetDate);

      setJobId(preferredJob?.id ?? '');
      setJobName(preferredJob?.name ?? '');
      setJobInitials(preferredJob?.initials ?? 'JB');
      setJobColor(preferredJob?.color ?? JOB_COLORS[0]);
      setDate(targetDate);
      setStartTime('09:00');
      setEndTime('17:30');
      setBreakMinutes(String(preferredJob?.defaultBreakMinutes ?? 30));
      setUnpaidBreak(preferredJob?.unpaidBreak ?? true);
      setHourlyRate(String(initialRate));
      setTips('0');
      setNotes('');
    }
  }, [isOpen, editingShift, initialDate, defaultJobId, jobs]);

  const preview = useMemo(() => {
    return computeShiftMetrics({
      date,
      startTime,
      endTime,
      breakMinutes: Number(breakMinutes) || 0,
      unpaidBreak,
      hourlyRate: Number(hourlyRate.replace(',', '.')) || 0,
      tips: Number(tips.replace(',', '.')) || 0,
    });
  }, [date, startTime, endTime, breakMinutes, unpaidBreak, hourlyRate, tips]);

  const selectedJobObj = useMemo(() => {
    return jobs.find((j) => j.id === jobId) ?? null;
  }, [jobs, jobId]);

  const isSundayRateActive = useMemo(() => {
    return isSunday(date) && typeof selectedJobObj?.sundayRate === 'number' && selectedJobObj.sundayRate > 0;
  }, [date, selectedJobObj]);

  if (!isOpen) return null;

  const isOvernight = endTime < startTime;

  const handleSelectJob = (nextId: string) => {
    setJobId(nextId);
    const found = jobs.find((j) => j.id === nextId);
    if (found) {
      setJobName(found.name);
      setJobInitials(found.initials);
      setJobColor(found.color);
      setHourlyRate(String(getJobRateForDate(found, date)));
      setBreakMinutes(String(found.defaultBreakMinutes));
      setUnpaidBreak(found.unpaidBreak);
    }
  };

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    if (selectedJobObj) {
      setHourlyRate(String(getJobRateForDate(selectedJobObj, nextDate)));
    }
  };

  const handleAddTipChip = (amount: number) => {
    const cur = Number(tips.replace(',', '.')) || 0;
    setTips(String(Math.round((cur + amount) * 100) / 100));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!jobName.trim()) {
      setErrorMsg('Informe o nome do local de trabalho.');
      return;
    }
    if (!SCHEMA_LIMITS.DATE_PATTERN.test(date)) {
      setErrorMsg('Data inválida.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(
        {
          jobId,
          jobName: jobName.trim(),
          jobInitials: jobId ? jobInitials : getJobInitials(jobName),
          jobColor,
          date,
          startTime,
          endTime,
          startMillis: preview.startMillis,
          endMillis: preview.endMillis,
          breakMinutes: Math.max(0, Math.round(Number(breakMinutes) || 0)),
          unpaidBreak,
          hourlyRate: Math.max(0, Number(hourlyRate.replace(',', '.')) || 0),
          tips: Math.max(0, Number(tips.replace(',', '.')) || 0),
          rawMinutes: preview.rawMinutes,
          paidMinutes: preview.paidMinutes,
          basePay: preview.basePay,
          totalPay: preview.totalPay,
          notes: notes.trim(),
          source: editingShift?.source ?? 'manual',
        },
        editingShift?.id
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar turno.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!editingShift || !onDelete) return;
    setIsSaving(true);
    try {
      await onDelete(editingShift.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir turno.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shift-modal-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-t-[24px] sm:rounded-[20px] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1F2733] flex items-center justify-between shrink-0">
          <h2 id="shift-modal-title" className="text-base font-bold text-slate-900 dark:text-[#F3F4F6]">
            {editingShift ? 'Editar Turno' : 'Registrar Turno'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 dark:text-[#9CA3AF] hover:bg-slate-100 dark:hover:bg-[#1C222D] cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-[#3B181C] border border-rose-200 dark:border-[#F87171]/40 text-xs text-rose-700 dark:text-[#F87171]">
              {errorMsg}
            </div>
          )}

          {/* Job Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                Local (Job)
              </label>
              <select
                value={jobId}
                onChange={(e) => handleSelectJob(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
              >
                <option value="">Outro local manual</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name} ({formatMoney(j.hourlyRate, currency)}/h)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                Nome do Local *
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.NAME_MAX}
                value={jobName}
                onChange={(e) => {
                  setJobName(e.target.value);
                  if (jobId) {
                    const matched = jobs.find((j) => j.id === jobId);
                    if (matched && matched.name !== e.target.value) setJobId('');
                  }
                }}
                placeholder="Ex: Coqbull"
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
              />
            </div>
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                Data
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full px-2.5 py-2.5 text-xs font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                Início
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-2.5 py-2.5 text-xs font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                Fim {isOvernight && <span className="text-[#60A5FA]">(+1d)</span>}
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-2.5 py-2.5 text-xs font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
              />
            </div>
          </div>

          {/* Break Chips + Manual + Unpaid Switch */}
          <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-[#F3F4F6]">
                <Coffee className="w-3.5 h-3.5 text-[#FBBF24]" />
                Pausa de Lanche (min)
              </span>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-[#9CA3AF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={unpaidBreak}
                  onChange={(e) => setUnpaidBreak(e.target.checked)}
                  className="accent-[#2979FF] w-4 h-4 rounded"
                />
                <span>Descontar pausa</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {BREAK_CHIPS.map((mins) => {
                const active = Number(breakMinutes) === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setBreakMinutes(String(mins))}
                    className={`min-h-[36px] px-3 py-1 rounded-lg font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#3B2A0C] text-[#FBBF24] border border-[#FBBF24]/50'
                        : 'bg-white dark:bg-[#0B0E13] text-slate-700 dark:text-[#9CA3AF] border border-slate-200 dark:border-[#1F2733]'
                    }`}
                  >
                    {mins}m
                  </button>
                );
              })}
              <input
                type="number"
                min="0"
                max="480"
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(e.target.value)}
                aria-label="Pausa manual em minutos"
                className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-[#1F2733] bg-white dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6]"
              />
            </div>
          </div>

          {/* Hourly Rate + Tips */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                Valor / hora (editável)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
              />
              {isSundayRateActive && (
                <div className="mt-1.5 p-2 rounded-lg bg-[#132D5E] border border-[#2979FF]/40 text-[#60A5FA] text-[11px] font-medium flex items-center gap-1.5">
                  <span>⭐ Taxa de Domingo ativa ({formatMoney(selectedJobObj?.sundayRate ?? 0, currency)}/h)</span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                Tips (Gorjetas)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={tips}
                onChange={(e) => setTips(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-[#34D399] focus:outline-none focus:ring-2 focus:ring-[#34D399]"
              />
              <div className="flex items-center gap-1.5 mt-1.5">
                {TIP_CHIPS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleAddTipChip(val)}
                    className="px-2 py-1 text-[11px] font-mono font-semibold rounded-md bg-[#0F3529] text-[#34D399] hover:opacity-90 cursor-pointer"
                  >
                    +{val}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
              Observações
            </label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Fechamento de cozinha, feriado, evento..."
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
            />
          </div>

          {/* Live Calculation Preview */}
          <div className="p-4 rounded-2xl bg-[#132D5E]/40 border border-[#2979FF]/30 flex items-center justify-between gap-4">
            <div>
              <p className="text-[11px] text-[#9CA3AF]">Horas Pagas (Prévia)</p>
              <p className="font-mono text-base font-bold tabular-nums text-[#F3F4F6]">
                {formatDurationHM(preview.paidMinutes)}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-[#9CA3AF]">
                Base {formatMoney(preview.basePay, currency)} + Tips {formatMoney(Number(tips.replace(',', '.')) || 0, currency)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#9CA3AF]">Ganho Total</p>
              <p className="font-mono text-xl font-bold tabular-nums text-[#34D399]">
                {formatMoney(preview.totalPay, currency)}
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-between gap-3">
            <div>
              {editingShift && onDelete && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleDelete}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#F87171] hover:bg-[#3B181C] rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  {isSaving ? 'Excluindo...' : 'Excluir'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-600 dark:text-[#9CA3AF] hover:bg-slate-100 dark:hover:bg-[#1C222D] rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="min-h-[44px] px-5 py-2 text-xs font-semibold rounded-xl bg-[#2979FF] hover:bg-[#1E66E5] text-white disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isSaving ? 'Salvando...' : editingShift ? 'Salvar' : 'Adicionar Turno'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
