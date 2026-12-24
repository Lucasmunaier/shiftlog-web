import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Trash2, X } from 'lucide-react';
import {
  CurrencyCode,
  JOB_COLORS,
  Job,
  LanguageCode,
  Shift,
  ShiftInput,
} from '../types/shiftlog';
import {
  computeShiftMetrics,
  formatDurationHM,
  formatMoney,
  getJobInitials,
  isSunday,
} from '../lib/dateUtils';
import { getTranslations } from '../lib/i18n';
import { googleCalendarUrlForShift } from '../lib/calendarExport';

interface ShiftModalProps {
  isOpen: boolean;
  initialDate: string;
  defaultJobId?: string;
  editingShift: Shift | null;
  jobs: Job[];
  currency: CurrencyCode;
  lang?: LanguageCode;
  onClose: () => void;
  onSave: (input: ShiftInput, existingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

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
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [customJobName, setCustomJobName] = useState<string>('');
  const [date, setDate] = useState<string>(initialDate);
  const [startTime, setStartTime] = useState<string>('17:00');
  const [endTime, setEndTime] = useState<string>('23:00');
  const [breakMinutes, setBreakMinutes] = useState<string>('30');
  const [unpaidBreak, setUnpaidBreak] = useState<boolean>(true);
  const [hourlyRate, setHourlyRate] = useState<string>('14.15');
  const [sundayRate, setSundayRate] = useState<string>('');
  const [tips, setTips] = useState<string>('0');
  const [notes, setNotes] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDeleteOpen(false);
    setNameError(null);

    if (editingShift) {
      const matched = jobs.find((j) => j.id === editingShift.jobId);
      setSelectedJobId(editingShift.jobId || '');
      setCustomJobName(editingShift.jobName);
      setDate(editingShift.date);
      setStartTime(editingShift.startTime);
      setEndTime(editingShift.endTime);
      setBreakMinutes(String(editingShift.breakMinutes));
      setUnpaidBreak(editingShift.unpaidBreak);

      const isShiftSun = isSunday(editingShift.date);
      const jobSun = matched?.sundayRate && matched.sundayRate > 0 ? matched.sundayRate : 0;

      if (isShiftSun && jobSun > 0) {
        setHourlyRate(String(matched?.hourlyRate ?? editingShift.hourlyRate));
        setSundayRate(String(editingShift.hourlyRate));
      } else if (isShiftSun && matched && editingShift.hourlyRate !== matched.hourlyRate) {
        setHourlyRate(String(matched.hourlyRate));
        setSundayRate(String(editingShift.hourlyRate));
      } else {
        setHourlyRate(String(editingShift.hourlyRate));
        setSundayRate(jobSun > 0 ? String(jobSun) : '');
      }

      setTips(String(editingShift.tips));
      setNotes(editingShift.notes);
      return;
    }

    const fallbackJob =
      jobs.find((j) => j.id === defaultJobId) ?? (jobs.length > 0 ? jobs[0] : null);
    setSelectedJobId(fallbackJob?.id ?? '');
    setCustomJobName(fallbackJob?.name ?? '');
    setDate(initialDate);
    setStartTime('17:00');
    setEndTime('23:00');
    setBreakMinutes(String(fallbackJob?.defaultBreakMinutes ?? 30));
    setUnpaidBreak(fallbackJob?.unpaidBreak ?? true);
    setHourlyRate(String(fallbackJob?.hourlyRate ?? 14.15));
    setSundayRate(
      fallbackJob?.sundayRate && fallbackJob.sundayRate > 0
        ? String(fallbackJob.sundayRate)
        : ''
    );
    setTips('0');
    setNotes('');
  }, [isOpen, editingShift, initialDate, defaultJobId, jobs]);

  const handleJobSelect = (nextJobId: string) => {
    setSelectedJobId(nextJobId);
    setNameError(null);
    const job = jobs.find((j) => j.id === nextJobId);
    if (job) {
      setCustomJobName(job.name);
      setBreakMinutes(String(job.defaultBreakMinutes));
      setUnpaidBreak(job.unpaidBreak);
      setHourlyRate(String(job.hourlyRate));
      setSundayRate(job.sundayRate && job.sundayRate > 0 ? String(job.sundayRate) : '');
    }
  };

  const isSun = isSunday(date);
  const parsedStdRate = Math.max(0, Number(hourlyRate.replace(',', '.')) || 0);
  const parsedSunRate = Math.max(0, Number(sundayRate.replace(',', '.')) || 0);
  const effectiveHourlyRate = isSun && parsedSunRate > 0 ? parsedSunRate : parsedStdRate;
  const isOvernight = endTime < startTime;

  const preview = useMemo(() => {
    return computeShiftMetrics({
      date,
      startTime,
      endTime,
      breakMinutes: Math.max(0, Math.round(Number(breakMinutes) || 0)),
      unpaidBreak,
      hourlyRate: effectiveHourlyRate,
      tips: Math.max(0, Number(tips.replace(',', '.')) || 0),
    });
  }, [date, startTime, endTime, breakMinutes, unpaidBreak, effectiveHourlyRate, tips]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const matchedJob = jobs.find((j) => j.id === selectedJobId);
    const safeName = (matchedJob?.name || customJobName).trim();

    if (!safeName) {
      setNameError(t.shiftModal.jobNameError);
      return;
    }

    const input: ShiftInput = {
      jobId: matchedJob?.id ?? '',
      jobName: safeName,
      jobInitials: matchedJob?.initials ?? getJobInitials(safeName),
      jobColor: matchedJob?.color ?? JOB_COLORS[0],
      date,
      startTime,
      endTime,
      startMillis: preview.startMillis,
      endMillis: preview.endMillis,
      breakMinutes: Math.max(0, Math.round(Number(breakMinutes) || 0)),
      unpaidBreak,
      hourlyRate: effectiveHourlyRate,
      tips: Math.max(0, Number(tips.replace(',', '.')) || 0),
      rawMinutes: preview.rawMinutes,
      paidMinutes: preview.paidMinutes,
      basePay: preview.basePay,
      totalPay: preview.totalPay,
      notes: notes.trim(),
      source: editingShift?.source ?? 'manual',
    };

    setIsSaving(true);
    try {
      await onSave(input, editingShift?.id);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!editingShift || !onDelete) return;
    setIsDeleting(true);
    try {
      await onDelete(editingShift.id);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shift-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <h2
            id="shift-modal-title"
            className="text-base font-bold text-slate-900 dark:text-slate-100"
          >
            {editingShift ? t.shiftModal.editTitle : t.shiftModal.newTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Fields */}
        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {/* Group 1: Location & Time */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.shiftModal.sectionWhen}
            </p>

            {jobs.length > 0 && (
              <div>
                <label
                  htmlFor="shift-job-select"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t.shiftModal.jobLabel}
                </label>
                <select
                  id="shift-job-select"
                  value={selectedJobId}
                  onChange={(e) => handleJobSelect(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                >
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.name} ({formatMoney(j.hourlyRate, currency)}/h)
                    </option>
                  ))}
                  <option value="">{t.shiftModal.manualJobOption}</option>
                </select>
              </div>
            )}

            {!selectedJobId && (
              <div>
                <label
                  htmlFor="shift-custom-job"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t.shiftModal.jobNameLabel}
                </label>
                <input
                  id="shift-custom-job"
                  type="text"
                  value={customJobName}
                  onChange={(e) => {
                    setCustomJobName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder={t.shiftModal.jobNamePlaceholder}
                  className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
                {nameError && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{nameError}</p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="shift-date"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t.shiftModal.dateLabel}
                </label>
                <input
                  id="shift-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
              </div>
              <div>
                <label
                  htmlFor="shift-start"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t.shiftModal.startLabel}
                </label>
                <input
                  id="shift-start"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full min-h-[44px] px-3 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
              </div>
              <div>
                <label
                  htmlFor="shift-end"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t.shiftModal.endLabel}
                </label>
                <input
                  id="shift-end"
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full min-h-[44px] px-3 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
              </div>
            </div>

            {isOvernight && (
              <p className="text-xs text-sky-700 dark:text-sky-400">
                {t.shiftModal.overnightNotice}
              </p>
            )}
          </div>

          {/* Group 2: Break & Pay Rate */}
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.shiftModal.sectionPay}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="shift-rate"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t.shiftModal.hourlyRateLabel}
                </label>
                <input
                  id="shift-rate"
                  type="number"
                  min="0"
                  step="0.01"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
              </div>
              <div>
                <label
                  htmlFor="shift-sunday-rate"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t.shiftModal.sundayRateLabel}
                </label>
                <input
                  id="shift-sunday-rate"
                  type="number"
                  min="0"
                  step="0.01"
                  value={sundayRate}
                  placeholder="0.00"
                  onChange={(e) => setSundayRate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isSun && parsedSunRate > 0
                ? `${t.shiftModal.activeRateLabel}: ${formatMoney(parsedSunRate, currency)}/h · ${t.shiftModal.activeSundayTag}`
                : t.shiftModal.sundayRateHelp}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <div className="w-32">
                <label
                  htmlFor="shift-break"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t.shiftModal.breakLabel}
                </label>
                <input
                  id="shift-break"
                  type="number"
                  min="0"
                  max="480"
                  value={breakMinutes}
                  onChange={(e) => setBreakMinutes(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
              </div>
              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={unpaidBreak}
                  onChange={(e) => setUnpaidBreak(e.target.checked)}
                  className="w-4 h-4 accent-sky-700 rounded"
                />
                <span>{t.shiftModal.unpaidBreakLabel}</span>
              </label>
            </div>
          </div>

          {/* Group 3: Tips & Notes */}
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.shiftModal.sectionExtra}
            </p>
            <div className="max-w-[200px]">
              <label
                htmlFor="shift-tips"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.shiftModal.tipsLabel}
              </label>
              <input
                id="shift-tips"
                type="number"
                min="0"
                step="0.01"
                value={tips}
                onChange={(e) => setTips(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="shift-notes"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.shiftModal.notesLabel}
              </label>
              <textarea
                id="shift-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.shiftModal.notesPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              />
            </div>
          </div>

          {/* Live Summary Preview */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.shiftModal.summaryPaidHours}
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatDurationHM(preview.paidMinutes)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.shiftModal.summaryTotalPay}
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatMoney(preview.totalPay, currency)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {t.shiftModal.basePlusTips
                  .replace('{base}', formatMoney(preview.basePay, currency))
                  .replace(
                    '{tips}',
                    formatMoney(Math.max(0, Number(tips.replace(',', '.')) || 0), currency)
                  )}
              </p>
            </div>
          </div>

          {editingShift && (
            <a
              href={googleCalendarUrlForShift(editingShift, currency, lang)}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-sky-700 dark:text-sky-400 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>{t.shiftModal.addToGoogleCalendar}</span>
            </a>
          )}

          {/* Inline Delete Confirmation */}
          {editingShift && onDelete && confirmDeleteOpen && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                {t.shiftModal.deleteConfirmText}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="min-h-[44px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  className="min-h-[44px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {t.common.confirmDelete}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3 shrink-0">
          <div>
            {editingShift && onDelete && !confirmDeleteOpen && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.common.delete}</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {t.shiftModal.cancel}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[44px] px-5 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? t.common.saving : t.shiftModal.save}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
