import React, { useEffect, useMemo, useState } from 'react';
import { Briefcase, Coffee, Edit3, Plus, Trash2, X } from 'lucide-react';
import {
  CurrencyCode,
  JOB_COLORS,
  Job,
  JobInput,
  LanguageCode,
  SCHEMA_LIMITS,
  Shift,
} from '../types/shiftlog';
import { formatDurationHM, formatMoney, getJobInitials } from '../lib/dateUtils';
import { getTranslations } from '../lib/i18n';

interface JobsViewProps {
  jobs: Job[];
  shifts: Shift[];
  currency: CurrencyCode;
  lang?: LanguageCode;
  openCreateSignal?: number;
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
  const [name, setName] = useState('');
  const [initials, setInitials] = useState('');
  const [initialsEdited, setInitialsEdited] = useState(false);
  const [hourlyRate, setHourlyRate] = useState('14.15');
  const [sundayRate, setSundayRate] = useState('0');
  const [defaultBreakMinutes, setDefaultBreakMinutes] = useState('30');
  const [unpaidBreak, setUnpaidBreak] = useState(true);
  const [color, setColor] = useState(JOB_COLORS[0]);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const statsByJob = useMemo(() => {
    const map = new Map<string, { count: number; paidMinutes: number; totalPay: number }>();
    for (const s of shifts) {
      const key = s.jobId || s.jobName;
      const cur = map.get(key) ?? { count: 0, paidMinutes: 0, totalPay: 0 };
      cur.count += 1;
      cur.paidMinutes += s.paidMinutes;
      cur.totalPay += s.totalPay;
      map.set(key, cur);
    }
    return map;
  }, [shifts]);

  const openCreate = () => {
    setEditingJob(null);
    setName('');
    setInitials('');
    setInitialsEdited(false);
    setHourlyRate('14.15');
    setSundayRate('0');
    setDefaultBreakMinutes('30');
    setUnpaidBreak(true);
    setColor(JOB_COLORS[jobs.length % JOB_COLORS.length]);
    setErrorMsg(null);
    setModalOpen(true);
  };

  useEffect(() => {
    if (openCreateSignal && openCreateSignal > 0) {
      openCreate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateSignal]);

  const openEdit = (job: Job) => {
    setEditingJob(job);
    setName(job.name);
    setInitials(job.initials);
    setInitialsEdited(true);
    setHourlyRate(String(job.hourlyRate));
    setSundayRate(String(job.sundayRate ?? '0'));
    setDefaultBreakMinutes(String(job.defaultBreakMinutes));
    setUnpaidBreak(job.unpaidBreak);
    setColor(job.color);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg(t.jobs.nameLabel);
      return;
    }

    const rate = Math.max(0, Number(hourlyRate.replace(',', '.')) || 0);
    const sunRate = Math.max(0, Number(sundayRate.replace(',', '.')) || 0);
    const breakMin = Math.max(0, Math.min(SCHEMA_LIMITS.MAX_BREAK_MINUTES, Number(defaultBreakMinutes) || 0));

    if (rate <= 0) {
      setErrorMsg('Informe um valor de hora válido maior que zero.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      const payload: JobInput = {
        name: name.trim().slice(0, SCHEMA_LIMITS.NAME_MAX),
        initials: (initials.trim() || getJobInitials(name)).slice(0, 3).toUpperCase(),
        hourlyRate: rate,
        sundayRate: sunRate > 0 ? sunRate : undefined,
        defaultBreakMinutes: breakMin,
        unpaidBreak,
        color,
      };

      if (editingJob) {
        await onUpdateJob(editingJob.id, payload);
      } else {
        await onCreateJob(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao salvar local.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 sm:pb-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-[#F3F4F6]">
            {t.jobs.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
            {t.jobs.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#2979FF] hover:bg-[#1E66E5] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-md"
        >
          <Plus className="w-4 h-4" />
          <span>{t.jobs.addJob}</span>
        </button>
      </div>

      {/* Jobs List */}
      {jobs.length === 0 ? (
        <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-[#1C222D] text-slate-400 mx-auto flex items-center justify-center">
            <Briefcase className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6]">
            {t.jobs.emptyTitle}
          </h3>
          <p className="text-xs text-slate-500 dark:text-[#9CA3AF] max-w-sm mx-auto">
            {t.jobs.emptyDesc}
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#2979FF] text-white text-xs font-bold cursor-pointer"
          >
            {t.jobs.newJob}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {jobs.map((job) => {
            const st = statsByJob.get(job.id) ?? { count: 0, paidMinutes: 0, totalPay: 0 };
            return (
              <div
                key={job.id}
                className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 space-y-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-11 h-11 rounded-2xl text-sm font-bold text-white flex items-center justify-center shrink-0 shadow-xs"
                      style={{ backgroundColor: job.color }}
                    >
                      {job.initials}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6] truncate">
                        {job.name}
                      </h3>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span className="font-mono text-xs font-semibold tabular-nums text-[#60A5FA]">
                          {formatMoney(job.hourlyRate, currency)}/h
                        </span>
                        {typeof job.sundayRate === 'number' && job.sundayRate > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#132D5E] text-[#60A5FA] border border-[#2979FF]/40">
                            {t.jobs.sundayBadge}{formatMoney(job.sundayRate, currency)}/h
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(job)}
                      aria-label={`Editar ${job.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-[#60A5FA] hover:bg-slate-100 dark:hover:bg-[#1C222D] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {confirmDeleteId === job.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteJob(job.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#F87171] text-[#0B0E13] text-[11px] font-bold cursor-pointer"
                      >
                        Confirmar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(job.id)}
                        aria-label={`Excluir ${job.name}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-[#F87171] hover:bg-slate-100 dark:hover:bg-[#3B181C] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                  <Coffee className="w-3.5 h-3.5 text-[#FBBF24]" />
                  <span>
                    {t.jobs.breakLabel}: <strong className="font-mono">{job.defaultBreakMinutes}m</strong> (
                    {job.unpaidBreak ? 'descontada' : 'remunerada'})
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-[#1F2733]">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-[#9CA3AF]">
                      Turnos
                    </p>
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-[#F3F4F6]">
                      {st.count}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-[#9CA3AF]">
                      Horas
                    </p>
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-[#F3F4F6]">
                      {formatDurationHM(st.paidMinutes)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-[#9CA3AF]">
                      Total
                    </p>
                    <p className="font-mono text-sm font-bold tabular-nums text-[#34D399]">
                      {formatMoney(st.totalPay, currency)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-t-[24px] sm:rounded-[20px] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-[#F3F4F6]">
                {editingJob ? t.jobs.editJob : t.jobs.newJob}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-[#3B181C] text-xs text-[#F87171]">{errorMsg}</div>
            )}

            <div className="grid grid-cols-4 gap-3">
              <div className="col-span-3">
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                  {t.jobs.nameLabel} *
                </label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.NAME_MAX}
                  value={name}
                  onChange={(e) => {
                    const next = e.target.value;
                    setName(next);
                    if (!initialsEdited) {
                      setInitials(getJobInitials(next));
                    }
                  }}
                  placeholder={t.jobs.namePlaceholder}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                  {t.jobs.initialsLabel}
                </label>
                <input
                  type="text"
                  maxLength={3}
                  value={initials}
                  onChange={(e) => {
                    setInitialsEdited(true);
                    setInitials(e.target.value.toUpperCase());
                  }}
                  placeholder="CO"
                  className="w-full px-2.5 py-2.5 text-sm font-mono font-bold text-center uppercase rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                  {t.jobs.baseRateLabel}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                  {t.jobs.sundayRateLabel}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={sundayRate}
                  onChange={(e) => setSundayRate(e.target.value)}
                  placeholder="0 (mesma taxa)"
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6]"
                />
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[#132D5E]/30 border border-[#2979FF]/30 text-[11px] text-[#60A5FA]">
              {t.jobs.sundayRateHelp}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                {t.jobs.breakLabel}
              </label>
              <input
                type="number"
                step="5"
                min="0"
                max="480"
                value={defaultBreakMinutes}
                onChange={(e) => setDefaultBreakMinutes(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6]"
              />
            </div>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] cursor-pointer">
              <span className="text-xs font-medium text-slate-800 dark:text-[#F3F4F6]">
                {t.jobs.unpaidBreak}
              </span>
              <input
                type="checkbox"
                checked={unpaidBreak}
                onChange={(e) => setUnpaidBreak(e.target.checked)}
                className="accent-[#2979FF] w-4 h-4"
              />
            </label>

            <div>
              <span className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-2">
                {t.jobs.colorLabel}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {JOB_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    className={`w-8 h-8 rounded-full transition-transform cursor-pointer ${
                      color === hex ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Cor ${hex}`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-500 dark:text-[#9CA3AF] cursor-pointer"
              >
                {t.jobs.cancel}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#2979FF] hover:bg-[#1E66E5] text-white text-xs font-bold cursor-pointer disabled:opacity-60 shadow-md"
              >
                {isSaving ? 'Salvando...' : t.jobs.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
