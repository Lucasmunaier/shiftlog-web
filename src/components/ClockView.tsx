import { useEffect, useMemo, useState } from 'react';
import {
  Coffee,
  Play,
  ScanText,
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
  computeShiftMetrics,
  formatDateBR,
  formatDurationHM,
  formatMoney,
  formatTimerHMS,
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
  onOpenOcr: () => void;
  onEditShift: (shift: Shift) => void;
}

const TIP_CHIPS = [5, 10, 20, 30];

export function ClockView({
  profile,
  jobs,
  shifts,
  currency,
  lang = 'pt',
  onUpdateClockState,
  onSaveShift,
  onDeleteShift,
  onOpenOcr,
  onEditShift,
}: ClockViewProps) {
  const t = getTranslations(lang);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedIdleJobId, setSelectedIdleJobId] = useState<string>(jobs[0]?.id ?? '');
  const [isUpdating, setIsUpdating] = useState(false);

  // Finish Shift Dialog state
  const [showFinishDialog, setShowFinishDialog] = useState(false);
  const [finishTips, setFinishTips] = useState('0');
  const [finishNotes, setFinishNotes] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const isActive = profile.activeClockStartMillis > 0;
  const isOnBreak = isActive && profile.activeBreakStartMillis > 0;

  useEffect(() => {
    if (!isActive) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isActive]);

  useEffect(() => {
    if (!selectedIdleJobId && jobs[0]?.id) {
      setSelectedIdleJobId(jobs[0].id);
    }
  }, [jobs, selectedIdleJobId]);

  const activeJob = useMemo(() => {
    const id = isActive ? profile.activeClockJobId : selectedIdleJobId;
    return jobs.find((j) => j.id === id) ?? jobs[0] ?? null;
  }, [isActive, profile.activeClockJobId, selectedIdleJobId, jobs]);

  const liveStats = useMemo(() => {
    if (!isActive) {
      return {
        elapsedSeconds: 0,
        totalBreakMinutes: 0,
        paidMinutes: 0,
        estimatedPay: 0,
      };
    }
    const elapsedMs = Math.max(0, nowMs - profile.activeClockStartMillis);
    const elapsedSeconds = Math.floor(elapsedMs / 1000);
    const currentBreakMs = isOnBreak
      ? Math.max(0, nowMs - profile.activeBreakStartMillis)
      : 0;
    const totalBreakMinutes =
      profile.activeClockBreakMinutes + Math.round(currentBreakMs / 60000);
    const rawMinutes = Math.floor(elapsedMs / 60000);
    const unpaidBreak = activeJob?.unpaidBreak ?? true;
    const paidMinutes = unpaidBreak ? Math.max(0, rawMinutes - totalBreakMinutes) : rawMinutes;
    const shiftDateStr = toIsoDate(new Date(profile.activeClockStartMillis || nowMs));
    const rate = getJobRateForDate(activeJob, shiftDateStr);
    const estimatedPay = Math.round((paidMinutes / 60) * rate * 100) / 100;

    return {
      elapsedSeconds,
      totalBreakMinutes,
      paidMinutes,
      estimatedPay,
    };
  }, [
    isActive,
    isOnBreak,
    nowMs,
    profile.activeClockStartMillis,
    profile.activeClockBreakMinutes,
    profile.activeBreakStartMillis,
    activeJob,
  ]);

  const recentShifts = useMemo(() => shifts.slice(0, 3), [shifts]);

  const handleClockIn = async () => {
    setIsUpdating(true);
    try {
      await onUpdateClockState({
        activeClockJobId: activeJob?.id ?? '',
        activeClockStartMillis: Date.now(),
        activeClockBreakMinutes: 0,
        activeBreakStartMillis: 0,
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleToggleBreak = async () => {
    if (!isActive) return;
    setIsUpdating(true);
    try {
      const now = Date.now();
      if (isOnBreak) {
        const addedMin = Math.max(
          1,
          Math.round((now - profile.activeBreakStartMillis) / 60000)
        );
        await onUpdateClockState({
          activeClockJobId: profile.activeClockJobId,
          activeClockStartMillis: profile.activeClockStartMillis,
          activeClockBreakMinutes: profile.activeClockBreakMinutes + addedMin,
          activeBreakStartMillis: 0,
        });
      } else {
        await onUpdateClockState({
          activeClockJobId: profile.activeClockJobId,
          activeClockStartMillis: profile.activeClockStartMillis,
          activeClockBreakMinutes: profile.activeClockBreakMinutes,
          activeBreakStartMillis: now,
        });
      }
    } finally {
      setIsUpdating(false);
    }
  };

  const handleConfirmFinish = async () => {
    if (!isActive) return;
    setIsUpdating(true);
    try {
      const endMs = Date.now();
      const startDt = new Date(profile.activeClockStartMillis);
      const endDt = new Date(endMs);
      const dateStr = toIsoDate(startDt);
      const startTime = `${String(startDt.getHours()).padStart(2, '0')}:${String(
        startDt.getMinutes()
      ).padStart(2, '0')}`;
      const endTime = `${String(endDt.getHours()).padStart(2, '0')}:${String(
        endDt.getMinutes()
      ).padStart(2, '0')}`;

      const ongoingBreakMin = isOnBreak
        ? Math.max(0, Math.round((endMs - profile.activeBreakStartMillis) / 60000))
        : 0;
      const finalBreakMinutes = profile.activeClockBreakMinutes + ongoingBreakMin;
      const tipsNum = Math.max(0, Number(finishTips.replace(',', '.')) || 0);
      const unpaidBreak = activeJob?.unpaidBreak ?? true;
      const rate = getJobRateForDate(activeJob, dateStr);

      const metrics = computeShiftMetrics({
        date: dateStr,
        startTime,
        endTime,
        breakMinutes: finalBreakMinutes,
        unpaidBreak,
        hourlyRate: rate,
        tips: tipsNum,
      });

      await onSaveShift({
        jobId: activeJob?.id ?? '',
        jobName: activeJob?.name ?? 'Trabalho',
        jobInitials: activeJob?.initials ?? 'JB',
        jobColor: activeJob?.color ?? JOB_COLORS[0],
        date: dateStr,
        startTime,
        endTime,
        startMillis: profile.activeClockStartMillis,
        endMillis: endMs,
        breakMinutes: finalBreakMinutes,
        unpaidBreak,
        hourlyRate: rate,
        tips: tipsNum,
        rawMinutes: Math.max(1, Math.round((endMs - profile.activeClockStartMillis) / 60000)),
        paidMinutes: metrics.paidMinutes,
        basePay: metrics.basePay,
        totalPay: metrics.totalPay,
        notes: finishNotes.trim(),
        source: 'clock',
      });

      await onUpdateClockState({
        activeClockJobId: '',
        activeClockStartMillis: 0,
        activeClockBreakMinutes: 0,
        activeBreakStartMillis: 0,
      });
      setShowFinishDialog(false);
      setFinishTips('0');
      setFinishNotes('');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDiscardActive = async () => {
    setIsUpdating(true);
    try {
      await onUpdateClockState({
        activeClockJobId: '',
        activeClockStartMillis: 0,
        activeClockBreakMinutes: 0,
        activeBreakStartMillis: 0,
      });
      setConfirmDiscard(false);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 sm:pb-8">
      {/* Live Clock Card */}
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            {isActive && (
              <span
                className={`w-2.5 h-2.5 rounded-full animate-pulse ${
                  isOnBreak ? 'bg-[#FBBF24]' : 'bg-[#2979FF]'
                }`}
              />
            )}
            <span
              className={`text-xs font-bold uppercase tracking-wider ${
                isOnBreak
                  ? 'text-[#FBBF24]'
                  : isActive
                  ? 'text-[#60A5FA]'
                  : 'text-slate-500 dark:text-[#9CA3AF]'
              }`}
            >
              {isOnBreak
                ? t.clock.onBreak
                : isActive
                ? t.clock.activeShift
                : t.clock.readyToClockIn}
            </span>
          </div>

          {activeJob && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733]">
              <span
                className="w-5 h-5 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                style={{ backgroundColor: activeJob.color }}
              >
                {activeJob.initials}
              </span>
              <span className="text-xs font-semibold text-slate-800 dark:text-[#F3F4F6]">
                {activeJob.name}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-[#9CA3AF]">
                {formatMoney(activeJob.hourlyRate, currency)}/h
              </span>
              {isSunday(toIsoDate(new Date(profile.activeClockStartMillis || nowMs))) &&
                typeof activeJob.sundayRate === 'number' &&
                activeJob.sundayRate > 0 && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#132D5E] text-[#60A5FA] border border-[#2979FF]/40">
                    {t.clock.sundayBadge}{formatMoney(activeJob.sundayRate, currency)}/h
                  </span>
                )}
            </div>
          )}
        </div>

        {/* Big Monospace Stopwatch */}
        <div className="text-center py-4 space-y-2">
          <p className="font-mono text-5xl sm:text-6xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-[#F3F4F6]">
            {formatTimerHMS(liveStats.elapsedSeconds)}
          </p>

          <div className="flex items-center justify-center gap-4 text-xs font-mono tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-[#FBBF24]">
              <Coffee className="w-3.5 h-3.5" />
              {t.clock.breakLabel}{liveStats.totalBreakMinutes}m
            </span>
            <span className="text-slate-300 dark:text-[#1F2733]">|</span>
            <span className="text-[#34D399] font-semibold">
              {t.clock.estimatedLabel}{formatMoney(liveStats.estimatedPay, currency)}
            </span>
          </div>
        </div>

        {/* Job picker when idle */}
        {!isActive && jobs.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-[#9CA3AF] mb-1.5">
              {t.clock.selectJob}
            </label>
            <select
              value={selectedIdleJobId}
              onChange={(e) => setSelectedIdleJobId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name} ({formatMoney(j.hourlyRate, currency)}/h)
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Controls */}
        {!isActive ? (
          <button
            type="button"
            disabled={isUpdating}
            onClick={handleClockIn}
            className="w-full min-h-[50px] flex items-center justify-center gap-2 rounded-xl bg-[#2979FF] hover:bg-[#1E66E5] text-white text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            {t.clock.clockInBtn}
          </button>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isUpdating}
                onClick={handleToggleBreak}
                className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl text-sm font-bold border transition-colors cursor-pointer ${
                  isOnBreak
                    ? 'bg-[#FBBF24] text-[#0B0E13] border-[#FBBF24]'
                    : 'bg-[#3B2A0C] text-[#FBBF24] border-[#FBBF24]/40 hover:bg-[#FBBF24]/20'
                }`}
              >
                <Coffee className="w-4 h-4" />
                {isOnBreak ? t.clock.resumeBtn : t.clock.pauseBtn}
              </button>

              <button
                type="button"
                disabled={isUpdating}
                onClick={() => {
                  setFinishTips('0');
                  setFinishNotes('');
                  setShowFinishDialog(true);
                }}
                className="min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#3B181C] border border-[#F87171]/40 text-[#F87171] hover:bg-[#F87171] hover:text-[#0B0E13] text-sm font-bold transition-colors cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" />
                {t.clock.endBtn}
              </button>
            </div>

            <div className="flex justify-end">
              {!confirmDiscard ? (
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(true)}
                  className="text-[11px] text-slate-400 dark:text-[#9CA3AF] hover:text-[#F87171] cursor-pointer"
                >
                  {t.clock.cancelWithoutSaving}
                </button>
              ) : (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={handleDiscardActive}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F87171] text-[#0B0E13] font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t.clock.confirmDiscard}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className="px-2 py-1 text-slate-400 cursor-pointer"
                  >
                    {t.clock.keepShift}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* OCR Highlight Card */}
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#132D5E] border border-[#2979FF]/40 text-[#60A5FA] flex items-center justify-center shrink-0">
            <ScanText className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6]">
              {t.clock.ocrCardTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#9CA3AF] mt-0.5">
              {t.clock.ocrCardSubtitle}
              <strong className="text-[#60A5FA]">
                {profile.workerName || t.clock.nameNotConfigured}
              </strong>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenOcr}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2979FF] hover:bg-[#1E66E5] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          {t.clock.ocrUploadBtn}
        </button>
      </div>

      {/* 3 Recent Shifts */}
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#9CA3AF]">
          {t.clock.recentShiftsTitle}
        </h3>
        {recentShifts.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#9CA3AF] py-3">
            {t.clock.noRecentShifts}
          </p>
        ) : (
          <div className="space-y-2">
            {recentShifts.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733] hover:border-[#2979FF]/50 flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => onEditShift(s)}
                  className="flex-1 min-w-0 text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-8 h-8 rounded-full text-[11px] font-bold text-white flex items-center justify-center shrink-0"
                      style={{ backgroundColor: s.jobColor || '#2979FF' }}
                    >
                      {s.jobInitials}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-[#F3F4F6]">
                          {formatDateBR(s.date)} · {s.startTime} – {s.endTime}
                        </p>
                        {s.source === 'ocr' && (
                          <span className="px-1.5 py-0.5 rounded bg-[#132D5E] text-[#60A5FA] text-[9px] font-bold uppercase">
                            OCR
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#9CA3AF] truncate">
                        {s.jobName}
                        {s.tips > 0 ? ` · +${formatMoney(s.tips, currency)} tips` : ''}
                      </p>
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
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void onDeleteShift(s.id);
                  }}
                  title={t.clock.deleteShiftTitle}
                  aria-label={t.clock.deleteShiftTitle}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#F87171] hover:bg-[#3B181C] transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick End Shift Dialog */}
      {showFinishDialog && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-t-[24px] sm:rounded-[20px] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-[#F3F4F6]">
                {t.clock.finishDialogTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowFinishDialog(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#132D5E]/40 border border-[#2979FF]/30 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-[#9CA3AF]">Tempo líquido estimado</p>
                <p className="font-mono text-sm font-bold tabular-nums text-[#F3F4F6]">
                  {formatDurationHM(liveStats.paidMinutes)} (pausa {liveStats.totalBreakMinutes}m)
                </p>
              </div>
              <p className="font-mono text-base font-bold tabular-nums text-[#34D399]">
                {formatMoney(
                  liveStats.estimatedPay + (Number(finishTips.replace(',', '.')) || 0),
                  currency
                )}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                {t.clock.finishDialogTips}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={finishTips}
                onChange={(e) => setFinishTips(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-[#34D399]"
              />
              <div className="flex items-center gap-1.5 mt-2">
                {TIP_CHIPS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      const cur = Number(finishTips.replace(',', '.')) || 0;
                      setFinishTips(String(cur + val));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#0F3529] text-[#34D399] font-mono text-xs font-semibold cursor-pointer"
                  >
                    +{val}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                {t.clock.finishDialogNotes}
              </label>
              <input
                type="text"
                value={finishNotes}
                onChange={(e) => setFinishNotes(e.target.value)}
                placeholder={t.clock.finishDialogPlaceholder}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowFinishDialog(false)}
                className="min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-500 dark:text-[#9CA3AF] cursor-pointer"
              >
                {t.clock.finishDialogCancel}
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={handleConfirmFinish}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#2979FF] hover:bg-[#1E66E5] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isUpdating ? 'Salvando...' : t.clock.finishDialogSave}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
