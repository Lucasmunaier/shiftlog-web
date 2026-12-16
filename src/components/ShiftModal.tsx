import React, { useEffect, useMemo, useState } from 'react';
import { Coffee, Trash2, X, Star } from 'lucide-react';
import {
  CurrencyCode,
  JOB_COLORS,
  Job,
  LanguageCode,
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
import { getTranslations } from '../lib/i18n';

interface ShiftModalProps {
  isOpen: boolean;
  initialDate?: string;
  defaultJobId?: string;
  editingShift?: Shift | null;
  jobs: Job[];
  currency: CurrencyCode;
  lang?: LanguageCode;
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
  lang = 'pt',
  onClose,
  onSave,
  onDelete,
}: ShiftModalProps) {
  const t = getTranslations(lang);

  const [jobId, setJobId] = useState('');
  const [jobName, setJobName] = useState('');
  const [jobInitials, setJobInitials] = useState('JB');
  const [jobColor, setJobColor] = useState(JOB_COLORS[0]);
  const [date, setDate] = useState(getTodayIso());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:30');
  const [breakMinutes, setBreakMinutes] = useState<string>('30');
  const [unpaidBreak, setUnpaidBreak] = useState(true);
  const [baseHourlyRate, setBaseHourlyRate] = useState<string>('14.15');
  const [sundayHourlyRate, setSundayHourlyRate] = useState<string>('0');
  const [customRateOverride, setCustomRateOverride] = useState<string>('');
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
      const matchedJob = jobs.find((j) => j.id === editingShift.jobId);
      const jBase = matchedJob?.hourlyRate ?? editingShift.hourlyRate;
      const jSun = matchedJob?.sundayRate ?? 0;
      setBaseHourlyRate(String(jBase));
      setSundayHourlyRate(String(jSun));
      setCustomRateOverride(String(editingShift.hourlyRate));
      setTips(String(editingShift.tips));
      setNotes(editingShift.notes);
    } else {
      const preferredJob =
        jobs.find((j) => j.id === defaultJobId) ?? jobs[0] ?? null;
      const targetDate = initialDate || getTodayIso();
      const jobBase = preferredJob ? preferredJob.hourlyRate : 14.15;
      const jobSun = preferredJob?.sundayRate ?? 0;

      setJobId(preferredJob?.id ?? '');
      setJobName(preferredJob?.name ?? '');
      setJobInitials(preferredJob?.initials ?? 'JB');
      setJobColor(preferredJob?.color ?? JOB_COLORS[0]);
      setDate(targetDate);
      setStartTime('09:00');
      setEndTime('17:30');
      setBreakMinutes(String(preferredJob?.defaultBreakMinutes ?? 30));
      setUnpaidBreak(preferredJob?.unpaidBreak ?? true);
      setBaseHourlyRate(String(jobBase));
      setSundayHourlyRate(String(jobSun));
      setCustomRateOverride('');
      setTips('0');
      setNotes('');
    }
  }, [isOpen, editingShift, initialDate, defaultJobId, jobs]);

  const dateIsSunday = isSunday(date);

  // Effective hourly rate
  const effectiveRate = useMemo(() => {
    if (customRateOverride.trim()) {
      return Math.max(0, Number(customRateOverride.replace(',', '.')) || 0);
    }
    const base = Math.max(0, Number(baseHourlyRate.replace(',', '.')) || 0);
    const sun = Math.max(0, Number(sundayHourlyRate.replace(',', '.')) || 0);
    if (dateIsSunday && sun > 0) {
      return sun;
    }
    return base;
  }, [customRateOverride, baseHourlyRate, sundayHourlyRate, dateIsSunday]);

  const preview = useMemo(() => {
    return computeShiftMetrics({
      date,
      startTime,
      endTime,
      breakMinutes: Number(breakMinutes) || 0,
      unpaidBreak,
      hourlyRate: effectiveRate,
      tips: Number(tips.replace(',', '.')) || 0,
    });
  }, [date, startTime, endTime, breakMinutes, unpaidBreak, effectiveRate, tips]);

  const selectedJobObj = useMemo(() => {
    return jobs.find((j) => j.id === jobId) ?? null;
  }, [jobs, jobId]);

  if (!isOpen) return null;

  const isOvernight = endTime < startTime;

  const handleSelectJob = (nextId: string) => {
    setJobId(nextId);
    setCustomRateOverride('');
    const found = jobs.find((j) => j.id === nextId);
    if (found) {
      setJobName(found.name);
      setJobInitials(found.initials);
      setJobColor(found.color);
      setBaseHourlyRate(String(found.hourlyRate));
      setSundayHourlyRate(String(found.sundayRate ?? 0));
      setBreakMinutes(String(found.defaultBreakMinutes));
      setUnpaidBreak(found.unpaidBreak);
    }
  };

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
  };

  const handleAddTipChip = (amount: number) => {
    const cur = Number(tips.replace(',', '.')) || 0;
    setTips(String(Math.round((cur + amount) * 100) / 100));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!jobName.trim()) {
      setErrorMsg(t.jobs.nameLabel);
      return;
    }
    if (!SCHEMA_LIMITS.DATE_PATTERN.test(date)) {
      setErrorMsg('Data inválida.');
      return;
    }
    if (!SCHEMA_LIMITS.TIME_PATTERN.test(startTime) || !SCHEMA_LIMITS.TIME_PATTERN.test(endTime)) {
      setErrorMsg('Horários inválidos.');
      return;
    }

    const breakMin = Math.max(0, Math.min(SCHEMA_LIMITS.MAX_BREAK_MINUTES, Number(breakMinutes) || 0));
    const tipsNum = Math.max(0, Math.min(SCHEMA_LIMITS.MAX_TIPS, Number(tips.replace(',', '.')) || 0));

    const finalRate = effectiveRate;
    if (finalRate <= 0) {
      setErrorMsg('O valor por hora deve ser maior que zero.');
      return;
    }

    const metrics = computeShiftMetrics({
      date,
      startTime,
      endTime,
      breakMinutes: breakMin,
      unpaidBreak,
      hourlyRate: finalRate,
      tips: tipsNum,
    });

    const shiftInput: ShiftInput = {
      jobId: jobId || '',
      jobName: jobName.trim(),
      jobInitials: jobInitials || getJobInitials(jobName),
      jobColor: jobColor || JOB_COLORS[0],
      date,
      startTime,
      endTime,
      startMillis: metrics.startMillis,
      endMillis: metrics.endMillis,
      breakMinutes: breakMin,
      unpaidBreak,
      hourlyRate: finalRate,
      tips: tipsNum,
      rawMinutes: metrics.rawMinutes,
      paidMinutes: metrics.paidMinutes,
      basePay: metrics.basePay,
      totalPay: metrics.totalPay,
      notes: notes.trim().slice(0, SCHEMA_LIMITS.NOTES_MAX),
      source: editingShift?.source ?? 'manual',
    };

    setIsSaving(true);
    try {
      await onSave(shiftInput, editingShift?.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao salvar turno.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shift-modal-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-t-[24px] sm:rounded-[20px] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1F2733] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-full text-xs font-bold text-white flex items-center justify-center shadow-xs"
              style={{ backgroundColor: jobColor }}
            >
              {jobInitials}
            </span>
            <h2
              id="shift-modal-title"
              className="text-base font-bold text-slate-900 dark:text-[#F3F4F6]"
            >
              {editingShift ? t.shiftModal.editTitle : t.shiftModal.newTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 dark:text-[#9CA3AF] hover:bg-slate-100 dark:hover:bg-[#1C222D] cursor-pointer"
            aria-label={t.shiftModal.cancel}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#3B181C] border border-[#F87171]/40 text-xs text-[#F87171]"
            >
              {errorMsg}
            </div>
          )}

          {/* Job Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                {t.shiftModal.jobLabel}
              </label>
              <select
                value={jobId}
                onChange={(e) => handleSelectJob(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
              >
                <option value="">{t.shiftModal.manualJobOption}</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name} ({formatMoney(j.hourlyRate, currency)}/h{j.sundayRate ? ` · Dom ${formatMoney(j.sundayRate, currency)}` : ''})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                {t.shiftModal.jobNameLabel}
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
                placeholder={t.shiftModal.jobNamePlaceholder}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
              />
            </div>
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                {t.shiftModal.dateLabel}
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
                {t.shiftModal.startLabel}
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
                {t.shiftModal.endLabel} {isOvernight && <span className="text-[#60A5FA]">{t.shiftModal.overnightBadge}</span>}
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

          {/* Sunday Irish Rule Indicator */}
          {dateIsSunday && (
            <div className="p-3 rounded-xl bg-[#132D5E]/60 border border-[#2979FF]/50 text-xs text-[#60A5FA] flex items-center gap-2">
              <Star className="w-4 h-4 fill-current shrink-0" />
              <span>
                {t.shiftModal.sundayRuleNotice}
              </span>
            </div>
          )}

          {/* Break Chips + Manual + Unpaid Switch */}
          <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-[#F3F4F6]">
                <Coffee className="w-3.5 h-3.5 text-[#FBBF24]" />
                {t.shiftModal.breakLabel}
              </span>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-[#9CA3AF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={unpaidBreak}
                  onChange={(e) => setUnpaidBreak(e.target.checked)}
                  className="accent-[#2979FF] w-4 h-4 rounded"
                />
                <span>{t.shiftModal.unpaidBreakLabel}</span>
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

          {/* Rates: Standard Rate & Sunday Premium Rate */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                {t.shiftModal.hourlyRateLabel}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={baseHourlyRate}
                onChange={(e) => {
                  setBaseHourlyRate(e.target.value);
                  setCustomRateOverride('');
                }}
                className={`w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF] ${
                  !dateIsSunday ? 'border-[#2979FF]' : 'border-slate-200 dark:border-[#1F2733]'
                }`}
              />
            </div>

            <div>
              <label className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                <span className="flex items-center gap-1 text-[#60A5FA]">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {t.shiftModal.sundayRateLabel}
                </span>
                {dateIsSunday && (
                  <span className="text-[10px] uppercase font-bold text-[#34D399]">
                    Ativa hoje
                  </span>
                )}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={sundayHourlyRate}
                placeholder="Ex: 16.50"
                onChange={(e) => {
                  setSundayHourlyRate(e.target.value);
                  setCustomRateOverride('');
                }}
                className={`w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF] ${
                  dateIsSunday ? 'border-[#2979FF] ring-1 ring-[#2979FF]/50' : 'border-slate-200 dark:border-[#1F2733]'
                }`}
              />
            </div>
          </div>

          {/* Applied Rate info badge */}
          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#0B0E13] border border-slate-200 dark:border-[#1F2733] flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-[#9CA3AF]">
              Taxa aplicada a este turno:
            </span>
            <span className="font-mono font-bold text-[#60A5FA]">
              {formatMoney(effectiveRate, currency)}/h
              {dateIsSunday && Number(sundayHourlyRate) > 0 && ' (Taxa de Domingo)'}
            </span>
          </div>

          {/* Tips */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
              {t.shiftModal.tipsLabel}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.01"
                min="0"
                value={tips}
                onChange={(e) => setTips(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-[#34D399] focus:outline-none focus:ring-2 focus:ring-[#34D399]"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                {TIP_CHIPS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleAddTipChip(val)}
                    className="min-h-[38px] px-2.5 py-1 text-xs font-mono font-semibold rounded-lg bg-[#0F3529] text-[#34D399] hover:opacity-90 cursor-pointer"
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
              {t.shiftModal.notesLabel}
            </label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.shiftModal.notesPlaceholder}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
            />
          </div>

          {/* Live Calculation Preview */}
          <div className="p-4 rounded-2xl bg-[#132D5E]/40 border border-[#2979FF]/30 flex items-center justify-between gap-4">
            <div>
              <p className="text-[11px] text-[#9CA3AF]">{t.shiftModal.summaryPaidHours}</p>
              <p className="font-mono text-base font-bold tabular-nums text-[#F3F4F6]">
                {formatDurationHM(preview.paidMinutes)}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-[#9CA3AF]">
                Base {formatMoney(preview.basePay, currency)} + Tips {formatMoney(Number(tips.replace(',', '.')) || 0, currency)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#9CA3AF]">{t.shiftModal.summaryTotalPay}</p>
              <p className="font-mono text-xl font-bold tabular-nums text-[#34D399]">
                {formatMoney(preview.totalPay, currency)}
              </p>
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#1F2733] flex items-center justify-between gap-3 shrink-0 bg-slate-50 dark:bg-[#0B0E13]">
          <div>
            {editingShift && onDelete && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Excluir este turno?')) {
                    void onDelete(editingShift.id);
                    onClose();
                  }
                }}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#F87171] hover:bg-[#3B181C] flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.shiftModal.delete}</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-600 dark:text-[#9CA3AF] hover:bg-slate-200 dark:hover:bg-[#1C222D] rounded-xl cursor-pointer"
            >
              {t.shiftModal.cancel}
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSubmit}
              className="min-h-[42px] px-5 py-2 text-xs font-bold rounded-xl bg-[#2979FF] hover:bg-[#1E66E5] text-white disabled:opacity-50 cursor-pointer shadow-md"
            >
              {isSaving ? 'Salvando...' : t.shiftModal.save}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
