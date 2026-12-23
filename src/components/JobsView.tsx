import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  CurrencyCode,
  JOB_COLORS,
  Job,
  JobInput,
  LanguageCode,
  Shift,
} from '../types/shiftlog';
import { formatDurationHM, formatMoney, getJobInitials } from '../lib/dateUtils';
import { getTranslations } from '../lib/i18n';

interface JobsViewProps {
  jobs: Job[];
  shifts: Shift[];
  currency: CurrencyCode;
  lang?: LanguageCode;
  openCreateSignal: number;
  onCreateJob: (input: JobInput) => Promise<string>;
  onUpdateJob: (id: string, input: JobInput) => Promise<void>;
  onDeleteJob: (id: string) => Promise<void>;
}

export function JobsView({
  jobs,
  shifts,
  currency,
  lang = 'pt',
  openCreateSignal,
  onCreateJob,
  onUpdateJob,
  onDeleteJob,
}: JobsViewProps) {
  const t = getTranslations(lang);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [initials, setInitials] = useState('');
  const [hourlyRate, setHourlyRate] = useState('14.15');
  const [sundayRate, setSundayRate] = useState('');
  const [defaultBreakMinutes, setDefaultBreakMinutes] = useState('30');
  const [unpaidBreak, setUnpaidBreak] = useState(true);
  const [color, setColor] = useState(JOB_COLORS[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; rate?: string }>({});

  useEffect(() => {
    if (openCreateSignal > 0) {
      openCreateModal();
    }
  }, [openCreateSignal]);

  const statsByJob = useMemo(() => {
    const map = new Map<string, { count: number; paidMin: number; earned: number }>();
    for (const s of shifts) {
      const key = s.jobId || s.jobName;
      const cur = map.get(key) ?? { count: 0, paidMin: 0, earned: 0 };
      cur.count += 1;
      cur.paidMin += s.paidMinutes;
      cur.earned += s.totalPay;
      map.set(key, cur);
    }
    return map;
  }, [shifts]);

  const openCreateModal = () => {
    setEditingJob(null);
    setName('');
    setInitials('');
    setHourlyRate('14.15');
    setSundayRate('');
    setDefaultBreakMinutes('30');
    setUnpaidBreak(true);
    setColor(JOB_COLORS[jobs.length % JOB_COLORS.length]);
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEditModal = (job: Job) => {
    setEditingJob(job);
    setName(job.name);
    setInitials(job.initials);
    setHourlyRate(String(job.hourlyRate));
    setSundayRate(job.sundayRate && job.sundayRate > 0 ? String(job.sundayRate) : '');
    setDefaultBreakMinutes(String(job.defaultBreakMinutes));
    setUnpaidBreak(job.unpaidBreak);
    setColor(job.color);
    setFieldErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const safeName = name.trim();
    const parsedRate = Number(hourlyRate.replace(',', '.'));
    const nextErrors: { name?: string; rate?: string } = {};

    if (!safeName) nextErrors.name = t.jobs.nameError;
    if (!Number.isFinite(parsedRate) || parsedRate < 0) nextErrors.rate = t.jobs.baseRateError;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    const parsedSunday = Number(sundayRate.replace(',', '.'));
    const input: JobInput = {
      name: safeName,
      initials: initials.trim().toUpperCase().slice(0, 3) || getJobInitials(safeName),
      hourlyRate: Math.max(0, parsedRate),
      sundayRate: Number.isFinite(parsedSunday) && parsedSunday > 0 ? parsedSunday : 0,
      defaultBreakMinutes: Math.max(0, Math.round(Number(defaultBreakMinutes) || 0)),
      unpaidBreak,
      color,
    };

    setIsSubmitting(true);
    try {
      if (editingJob) {
        await onUpdateJob(editingJob.id, input);
      } else {
        await onCreateJob(input);
      }
      setModalOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatShiftCount = (count: number) =>
    count === 1
      ? t.common.shiftsSingular
      : t.common.shiftsPlural.replace('{count}', String(count));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.jobs.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.jobs.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[44px] px-4 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.jobs.addJob}</span>
        </button>
      </div>

      {/* Empty State or Simple List */}
      {jobs.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-4">
          <div className="space-y-1 max-w-md mx-auto">
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.jobs.emptyTitle}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t.jobs.emptyDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[44px] px-5 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.jobs.addJob}</span>
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {jobs.map((job) => {
            const st = statsByJob.get(job.id) ??
              statsByJob.get(job.name) ?? { count: 0, paidMin: 0, earned: 0 };
            const hasSundayRate = typeof job.sundayRate === 'number' && job.sundayRate > 0;

            return (
              <div key={job.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                      style={{ backgroundColor: job.color }}
                    >
                      {job.initials}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                        {job.name}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {formatMoney(job.hourlyRate, currency)}/h
                        {hasSundayRate
                          ? ` · ${t.jobs.sundayBadge} ${formatMoney(job.sundayRate!, currency)}/h`
                          : ''}{' '}
                        ·{' '}
                        <span className="font-sans">
                          {job.defaultBreakMinutes}m (
                          {job.unpaidBreak ? t.common.unpaidBreak : t.common.paidBreak})
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(job)}
                      aria-label={t.common.edit}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteId(confirmDeleteId === job.id ? null : job.id)
                      }
                      aria-label={t.common.delete}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Quiet inline totals */}
                <div className="pl-[54px] flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span className="font-sans">{formatShiftCount(st.count)}</span>
                  <span>
                    {t.jobs.hoursLabel}:{' '}
                    <strong className="text-slate-700 dark:text-slate-200 font-semibold">
                      {formatDurationHM(st.paidMin)}
                    </strong>
                  </span>
                  <span>
                    {t.jobs.totalEarned}:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      {formatMoney(st.earned, currency)}
                    </strong>
                  </span>
                </div>

                {confirmDeleteId === job.id && (
                  <div className="ml-[54px] rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                        {t.jobs.confirmDeleteTitle}
                      </p>
                      <p className="text-xs text-red-600/80 dark:text-red-300/80">
                        {t.jobs.confirmDelete}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        {t.common.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteJob(job.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t.common.confirmDelete}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Grouped Add/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="job-modal-title"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2
                id="job-modal-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                {editingJob ? t.jobs.editJob : t.jobs.newJob}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={t.common.close}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto">
              {/* Group 1: Basic Info */}
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.jobs.sectionBasic}
                </p>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label
                      htmlFor="job-name-input"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {t.jobs.nameLabel}
                    </label>
                    <input
                      id="job-name-input"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                      }}
                      placeholder={t.jobs.namePlaceholder}
                      className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                    />
                    {fieldErrors.name && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="job-initials-input"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {t.jobs.initialsLabel}
                    </label>
                    <input
                      id="job-initials-input"
                      type="text"
                      maxLength={3}
                      value={initials}
                      onChange={(e) => setInitials(e.target.value.toUpperCase())}
                      placeholder={name ? getJobInitials(name) : 'CO'}
                      className="w-full min-h-[44px] px-3 text-sm font-mono uppercase text-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                    {t.jobs.colorLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {JOB_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setColor(hex)}
                        aria-label={hex}
                        className={`w-8 h-8 rounded-full transition-transform cursor-pointer ${
                          color === hex
                            ? 'scale-110 ring-2 ring-offset-2 ring-sky-700 dark:ring-sky-400 ring-offset-white dark:ring-offset-slate-900'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Group 2: Rates */}
              <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.jobs.sectionRates}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="job-rate-input"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {t.jobs.baseRateLabel}
                    </label>
                    <input
                      id="job-rate-input"
                      type="number"
                      min="0"
                      step="0.01"
                      value={hourlyRate}
                      onChange={(e) => {
                        setHourlyRate(e.target.value);
                        if (fieldErrors.rate) setFieldErrors((p) => ({ ...p, rate: undefined }));
                      }}
                      className="w-full min-h-[44px] px-3.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                    />
                    {fieldErrors.rate && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        {fieldErrors.rate}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="job-sunday-rate-input"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {t.jobs.sundayRateLabel}
                    </label>
                    <input
                      id="job-sunday-rate-input"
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
                  {t.jobs.sundayRateHelp}
                </p>
              </div>

              {/* Group 3: Break */}
              <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.jobs.sectionBreak}
                </p>
                <div className="max-w-[180px]">
                  <label
                    htmlFor="job-break-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {t.jobs.breakLabel}
                  </label>
                  <input
                    id="job-break-input"
                    type="number"
                    min="0"
                    max="480"
                    value={defaultBreakMinutes}
                    onChange={(e) => setDefaultBreakMinutes(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                  />
                </div>
                <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={unpaidBreak}
                    onChange={(e) => setUnpaidBreak(e.target.checked)}
                    className="w-4 h-4 accent-sky-700 rounded"
                  />
                  <span>{t.jobs.unpaidBreak}</span>
                </label>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {t.jobs.cancel}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] px-5 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? t.common.saving : t.jobs.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
