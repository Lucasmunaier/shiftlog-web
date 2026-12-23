import { useEffect, useMemo, useState } from 'react';
import {
  Coffee,
  Play,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  JOB_COLORS,
  Job,
  LanguageCode,
  Shift,
  ShiftInput,
  UserProfile,
} from '../types/shiftlog';
import {
  formatDurationHM,
  formatMoney,
  formatShiftDateWorkLog,
  formatTimerHMS,
  getJobInitials,
  getJobRateForDate,
  isSunday,
  toIsoDate,
} from '../lib/dateUtils';
import { getTranslations } from '../lib/i18n';

interface ClockViewProps {
  profile: UserProfile;
  jobs: Job[];
  shifts: Shift[];
  currency: CurrencyCode;
  lang?: LanguageCode;
  onUpdateClockState: (state: {
    activeClockJobId: string;
    activeClockStartMillis: number;
    activeClockBreakMinutes: number;
    activeBreakStartMillis: number;
  }) => Promise<void>;
  onSaveShift: (input: ShiftInput) => Promise<void>;
  onDeleteShift: (id: string) => Promise<void>;
  onEditShift: (shift: Shift) => void;
}

export function ClockView({
  profile,
  jobs,
  shifts,
  currency,
  lang = 'pt',
  onUpdateClockState,
  onSaveShift,
  onDeleteShift,
  onEditShift,
}: ClockViewProps) {
  const t = getTranslations(lang);
  const [selectedJobId, setSelectedJobId] = useState<string>(
    profile.activeClockJobId || jobs[0]?.id || ''
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isBusy, setIsBusy] = useState(false);

  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [finishTips, setFinishTips] = useState('0');
  const [finishNotes, setFinishNotes] = useState('');
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isActive = profile.activeClockStartMillis > 0;
  const isOnBreak = profile.activeBreakStartMillis > 0;

  useEffect(() => {
    if (isActive && profile.activeClockJobId) {
      setSelectedJobId(profile.activeClockJobId);
    } else if (!selectedJobId && jobs.length > 0) {
      setSelectedJobId(jobs[0].id);
    }
  }, [isActive, profile.activeClockJobId, jobs, selectedJobId]);

  useEffect(() => {
    if (!isActive) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isActive]);

  const activeJob = useMemo(
    () =>
      jobs.find((j) => j.id === (isActive ? profile.activeClockJobId : selectedJobId)) ??
      jobs[0] ??
      null,
    [jobs, isActive, profile.activeClockJobId, selectedJobId]
  );

  const elapsedWorkSeconds = useMemo(() => {
    if (!isActive) return 0;
    const totalMs = Math.max(0, nowMs - profile.activeClockStartMillis);
    const savedBreakMs = profile.activeClockBreakMinutes * 60000;
    const runningBreakMs = isOnBreak ? Math.max(0, nowMs - profile.activeBreakStartMillis) : 0;
    return Math.max(0, Math.floor((totalMs - savedBreakMs - runningBreakMs) / 1000));
  }, [
    isActive,
    isOnBreak,
    nowMs,
    profile.activeClockStartMillis,
    profile.activeClockBreakMinutes,
    profile.activeBreakStartMillis,
  ]);

  const elapsedBreakSeconds = useMemo(() => {
    if (!isActive) return 0;
    const savedSec = profile.activeClockBreakMinutes * 60;
    const runningSec = isOnBreak
      ? Math.max(0, Math.floor((nowMs - profile.activeBreakStartMillis) / 1000))
      : 0;
    return savedSec + runningSec;
  }, [isActive, isOnBreak, nowMs, profile.activeClockBreakMinutes, profile.activeBreakStartMillis]);

  const startTimeLabel = useMemo(() => {
    if (!isActive) return '';
    const d = new Date(profile.activeClockStartMillis);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, [isActive, profile.activeClockStartMillis]);

  const activeRate = useMemo(() => {
    const refIso = isActive
      ? toIsoDate(new Date(profile.activeClockStartMillis))
      : toIsoDate(new Date());
    return activeJob ? getJobRateForDate(activeJob, refIso) : 14.15;
  }, [activeJob, isActive, profile.activeClockStartMillis]);

  const isSundayRateActive = useMemo(() => {
    const refIso = isActive
      ? toIsoDate(new Date(profile.activeClockStartMillis))
      : toIsoDate(new Date());
    return Boolean(
      isSunday(refIso) &&
        activeJob &&
        typeof activeJob.sundayRate === 'number' &&
        activeJob.sundayRate > 0
    );
  }, [activeJob, isActive, profile.activeClockStartMillis]);

  const handleClockIn = async () => {
    setIsBusy(true);
    try {
      const now = Date.now();
      await onUpdateClockState({
        activeClockJobId: activeJob?.id ?? '',
        activeClockStartMillis: now,
        activeClockBreakMinutes: 0,
        activeBreakStartMillis: 0,
      });
      setNowMs(now);
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleBreak = async () => {
    if (!isActive) return;
    setIsBusy(true);
    try {
      const now = Date.now();
      if (!isOnBreak) {
        await onUpdateClockState({
          activeClockJobId: profile.activeClockJobId,
          activeClockStartMillis: profile.activeClockStartMillis,
          activeClockBreakMinutes: profile.activeClockBreakMinutes,
          activeBreakStartMillis: now,
        });
      } else {
        const extraMin = Math.max(0, Math.round((now - profile.activeBreakStartMillis) / 60000));
        await onUpdateClockState({
          activeClockJobId: profile.activeClockJobId,
          activeClockStartMillis: profile.activeClockStartMillis,
          activeClockBreakMinutes: profile.activeClockBreakMinutes + extraMin,
          activeBreakStartMillis: 0,
        });
      }
      setNowMs(now);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDiscardActive = async () => {
    setIsBusy(true);
    try {
      await onUpdateClockState({
        activeClockJobId: '',
        activeClockStartMillis: 0,
        activeClockBreakMinutes: 0,
        activeBreakStartMillis: 0,
      });
      setConfirmCancelOpen(false);
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmFinish = async () => {
    if (!isActive) return;
    setIsBusy(true);
    try {
      const endMs = Date.now();
      const startDateObj = new Date(profile.activeClockStartMillis);
      const endDateObj = new Date(endMs);
      const dateStr = toIsoDate(startDateObj);
      const startTime = `${String(startDateObj.getHours()).padStart(2, '0')}:${String(
        startDateObj.getMinutes()
      ).padStart(2, '0')}`;
      const endTime = `${String(endDateObj.getHours()).padStart(2, '0')}:${String(
        endDateObj.getMinutes()
      ).padStart(2, '0')}`;

      const extraBreakMin = isOnBreak
        ? Math.max(0, Math.round((endMs - profile.activeBreakStartMillis) / 60000))
        : 0;
      const totalBreakMinutes = profile.activeClockBreakMinutes + extraBreakMin;
      const rawMinutes = Math.max(0, Math.round((endMs - profile.activeClockStartMillis) / 60000));
      const unpaidBreak = activeJob ? activeJob.unpaidBreak : true;
      const paidMinutes = unpaidBreak ? Math.max(0, rawMinutes - totalBreakMinutes) : rawMinutes;

      const hourlyRate = activeJob ? getJobRateForDate(activeJob, dateStr) : 14.15;
      const tips = Math.max(0, Number(finishTips.replace(',', '.')) || 0);
      const basePay = Math.round((paidMinutes / 60) * hourlyRate * 100) / 100;
      const totalPay = Math.round((basePay + tips) * 100) / 100;

      const jobName = activeJob?.name || t.tabs.jobs;
      const jobInitials = activeJob?.initials || getJobInitials(jobName);
      const jobColor = activeJob?.color || JOB_COLORS[0];

      await onSaveShift({
        jobId: activeJob?.id || '',
        jobName,
        jobInitials,
        jobColor,
        date: dateStr,
        startTime,
        endTime,
        startMillis: profile.activeClockStartMillis,
        endMillis: endMs,
        breakMinutes: totalBreakMinutes,
        unpaidBreak,
        hourlyRate,
        tips,
        rawMinutes,
        paidMinutes,
        basePay,
        totalPay,
        notes: finishNotes.trim(),
        source: 'clock',
      });

      await onUpdateClockState({
        activeClockJobId: '',
        activeClockStartMillis: 0,
        activeClockBreakMinutes: 0,
        activeBreakStartMillis: 0,
      });

      setFinishModalOpen(false);
      setFinishTips('0');
      setFinishNotes('');
    } finally {
      setIsBusy(false);
    }
  };

  const recentShifts = useMemo(() => shifts.slice(0, 3), [shifts]);

  const finishPreview = useMemo(() => {
    const endMs = nowMs;
    const extraBreak = isOnBreak
      ? Math.max(0, Math.round((endMs - profile.activeBreakStartMillis) / 60000))
      : 0;
    const breakMin = profile.activeClockBreakMinutes + extraBreak;
    const rawMin = isActive
      ? Math.max(0, Math.round((endMs - profile.activeClockStartMillis) / 60000))
      : 0;
    const unpaid = activeJob ? activeJob.unpaidBreak : true;
    const paidMin = unpaid ? Math.max(0, rawMin - breakMin) : rawMin;
    const tips = Math.max(0, Number(finishTips.replace(',', '.')) || 0);
    const base = Math.round((paidMin / 60) * activeRate * 100) / 100;
    return { paidMin, breakMin, total: Math.round((base + tips) * 100) / 100 };
  }, [
    nowMs,
    isActive,
    isOnBreak,
    profile.activeClockStartMillis,
    profile.activeClockBreakMinutes,
    profile.activeBreakStartMillis,
    activeJob,
    activeRate,
    finishTips,
  ]);

  return (
    <div className="space-y-6 max-w-xl mx-auto">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t.clock.title}
        </h1>
      </div>

      {/* Main Stopwatch Card */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center space-y-6 shadow-xs">
        <div className="space-y-2">
          <p
            className={`text-xs font-semibold uppercase tracking-wider ${
              isOnBreak
                ? 'text-slate-600 dark:text-slate-300'
                : isActive
                ? 'text-sky-700 dark:text-sky-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isOnBreak
              ? t.clock.onBreak
              : isActive
              ? t.clock.activeShift
              : t.clock.readyToClockIn}
          </p>

          <div className="text-5xl sm:text-6xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
            {formatTimerHMS(elapsedWorkSeconds)}
          </div>

          {isActive ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {t.clock.startedAt.replace('{time}', startTimeLabel)} · {t.clock.breakLabel}{' '}
              {formatTimerHMS(elapsedBreakSeconds)}
              {activeJob ? ` · ${activeJob.name}` : ''}
            </p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {formatMoney(activeRate, currency)}/h
              {isSundayRateActive ? ` · ${t.clock.sundayLabel}` : ''}
            </p>
          )}
        </div>

        {/* Workplace Selector (only when idle) */}
        {!isActive && (
          <div className="max-w-xs mx-auto text-left">
            <label
              htmlFor="clock-job-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              {t.clock.selectJob}
            </label>
            {jobs.length > 0 ? (
              <select
                id="clock-job-select"
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              >
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name} ({formatMoney(j.hourlyRate, currency)}/h)
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-2">
                {t.clock.noJobWarning}
              </p>
            )}
          </div>
        )}

        {/* Controls: ONE obvious primary action at a time */}
        <div className="space-y-3 max-w-xs mx-auto">
          {!isActive ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleClockIn}
              className="w-full min-h-[52px] rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t.clock.clockInBtn}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleToggleBreak}
                className="w-full min-h-[52px] rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isOnBreak ? (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>{t.clock.resumeBtn}</span>
                  </>
                ) : (
                  <>
                    <Coffee className="w-4 h-4" />
                    <span>{t.clock.pauseBtn}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setFinishTips('0');
                  setFinishNotes('');
                  setFinishModalOpen(true);
                }}
                className="w-full min-h-[46px] rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>{t.clock.endBtn}</span>
              </button>

              {!confirmCancelOpen ? (
                <button
                  type="button"
                  onClick={() => setConfirmCancelOpen(true)}
                  className="min-h-[36px] text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                >
                  {t.clock.cancelWithoutSaving}
                </button>
              ) : (
                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleDiscardActive}
                    className="min-h-[38px] px-3.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    {t.clock.confirmDiscard}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCancelOpen(false)}
                    className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    {t.clock.keepShift}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Recent Shifts */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          {t.clock.recentShiftsTitle}
        </h2>

        {recentShifts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.clock.noRecentShifts}
          </div>
        ) : (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {recentShifts.map((s) => (
              <div
                key={s.id}
                className="p-4 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onEditShift(s)}
                  className="text-left min-w-0 flex-1 space-y-0.5 cursor-pointer"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {s.jobName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span className="font-sans">{formatShiftDateWorkLog(s.date, lang)}</span> ·{' '}
                    {s.startTime}–{s.endTime} · {formatDurationHM(s.paidMinutes)}
                  </p>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatMoney(s.totalPay, currency)}
                  </span>

                  {confirmDeleteId === s.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteShift(s.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t.common.delete}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] px-2 rounded-lg text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(s.id)}
                      aria-label={t.common.delete}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Finish Shift Dialog */}
      {finishModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="finish-shift-title"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h2
                  id="finish-shift-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  {t.clock.finishDialogTitle}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.clock.finishDialogSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFinishModalOpen(false)}
                aria-label={t.common.close}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.shiftModal.summaryPaidHours}
                  </p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatDurationHM(finishPreview.paidMin)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.clock.estimatedLabel}
                  </p>
                  <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatMoney(finishPreview.total, currency)}
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="finish-tips"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {t.clock.finishDialogTips}
                </label>
                <input
                  id="finish-tips"
                  type="number"
                  min="0"
                  step="0.01"
                  value={finishTips}
                  onChange={(e) => setFinishTips(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
              </div>

              <div>
                <label
                  htmlFor="finish-notes"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {t.clock.finishDialogNotes}
                </label>
                <textarea
                  id="finish-notes"
                  rows={2}
                  value={finishNotes}
                  placeholder={t.clock.finishDialogPlaceholder}
                  onChange={(e) => setFinishNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFinishModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {t.clock.finishDialogCancel}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleConfirmFinish}
                className="min-h-[44px] px-5 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {t.clock.finishDialogSave}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
