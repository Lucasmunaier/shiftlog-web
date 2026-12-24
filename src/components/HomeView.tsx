import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Camera,
  Clock,
  Play,
} from 'lucide-react';
import {
  CurrencyCode,
  Job,
  LanguageCode,
  Shift,
  UserProfile,
} from '../types/shiftlog';
import {
  formatDurationHM,
  formatMoney,
  formatShiftDateWorkLog,
  formatDateBR,
  formatTimerHMS,
  getCurrentPayPeriod,
  getFirstName,
  getMonSunWeekRange,
  getTodayIso,
  MONTH_NAMES_LOWER_EN,
  MONTH_NAMES_LOWER_ES,
  MONTH_NAMES_LOWER_PT,
} from '../lib/dateUtils';
import { getTranslations } from '../lib/i18n';
import { estimateIrishDeductions, settingsFromProfile } from '../lib/irishDeductions';

interface HomeViewProps {
  profile: UserProfile;
  jobs: Job[];
  shifts: Shift[];
  currency: CurrencyCode;
  lang: LanguageCode;
  onGoToClock: () => void;
  onGoToCalendar: () => void;
  onGoToReport: () => void;
  onGoToJobs: () => void;
  onAddShift: (isoDate: string) => void;
  onOpenOcr: () => void;
}

export function HomeView({
  profile,
  jobs,
  shifts,
  currency,
  lang,
  onGoToClock,
  onGoToCalendar,
  onGoToReport,
  onGoToJobs,
  onAddShift,
  onOpenOcr,
}: HomeViewProps) {
  const t = getTranslations(lang);
  const todayIso = getTodayIso();
  const nowDate = new Date();
  const currentMonthKey = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
  const monthNames =
    lang === 'en'
      ? MONTH_NAMES_LOWER_EN
      : lang === 'es'
      ? MONTH_NAMES_LOWER_ES
      : MONTH_NAMES_LOWER_PT;
  const currentMonthName = monthNames[nowDate.getMonth()] || '';

  const isActive = profile.activeClockStartMillis > 0;
  const isOnBreak = profile.activeBreakStartMillis > 0;
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isActive) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isActive]);

  const activeJob = useMemo(
    () => jobs.find((j) => j.id === profile.activeClockJobId) ?? null,
    [jobs, profile.activeClockJobId]
  );

  const liveElapsedSeconds = useMemo(() => {
    if (!isActive) return 0;
    const totalMs = Math.max(0, nowMs - profile.activeClockStartMillis);
    const savedBreakMs = profile.activeClockBreakMinutes * 60000;
    const runningBreakMs = isOnBreak ? Math.max(0, nowMs - profile.activeBreakStartMillis) : 0;
    return Math.max(0, Math.floor((totalMs - savedBreakMs - runningBreakMs) / 1000));
  }, [isActive, isOnBreak, nowMs, profile.activeClockStartMillis, profile.activeClockBreakMinutes, profile.activeBreakStartMillis]);

  const monthStats = useMemo(() => {
    const currentMonthShifts = shifts.filter((s) => s.date.startsWith(currentMonthKey));
    const totalMinutes = currentMonthShifts.reduce((acc, s) => acc + s.paidMinutes, 0);
    const totalPay = currentMonthShifts.reduce((acc, s) => acc + s.totalPay, 0);
    return {
      count: currentMonthShifts.length,
      paidMinutes: totalMinutes,
      totalPay,
    };
  }, [shifts, currentMonthKey]);

  const weeklyLimit = profile.weeklyHoursLimit ?? 20;
  const weekRange = useMemo(() => getMonSunWeekRange(todayIso), [todayIso]);
  const weekPaidMinutes = useMemo(
    () =>
      shifts
        .filter((sh) => sh.date >= weekRange.startIso && sh.date <= weekRange.endIso)
        .reduce((acc, sh) => acc + sh.paidMinutes, 0),
    [shifts, weekRange]
  );

  const payPeriod = useMemo(
    () =>
      getCurrentPayPeriod(
        {
          type: profile.payPeriodType ?? 'weekly',
          closeDay: profile.payPeriodCloseDay ?? 7,
          paydayDay: profile.paydayDay ?? 1,
        },
        todayIso
      ),
    [profile.payPeriodType, profile.payPeriodCloseDay, profile.paydayDay, todayIso]
  );
  const payPeriodStats = useMemo(() => {
    const inPeriod = shifts.filter(
      (sh) => sh.date >= payPeriod.startIso && sh.date <= payPeriod.endIso
    );
    return {
      count: inPeriod.length,
      totalPay: inPeriod.reduce((acc, sh) => acc + sh.totalPay, 0),
    };
  }, [shifts, payPeriod]);

  const payPeriodDeductions = useMemo(
    () =>
      estimateIrishDeductions(
        payPeriodStats.totalPay,
        profile.payPeriodType ?? 'weekly',
        settingsFromProfile(profile),
        { periodEndIso: payPeriod.endIso }
      ),
    [payPeriodStats.totalPay, profile, payPeriod.endIso]
  );

  const nextShift = useMemo(() => {
    const upcoming = shifts
      .filter((s) => s.date >= todayIso)
      .sort((a, b) => {
        const dCmp = a.date.localeCompare(b.date);
        if (dCmp !== 0) return dCmp;
        return a.startTime.localeCompare(b.startTime);
      });
    return upcoming[0] ?? null;
  }, [shifts, todayIso]);

  const firstName = getFirstName(profile.displayName || profile.workerName || '');
  const greetingText = firstName
    ? t.home.greeting.replace('{name}', firstName)
    : t.home.greetingFallback;

  const isNextToday = nextShift?.date === todayIso;
  const nextShiftOvernight =
    nextShift && nextShift.endTime < nextShift.startTime ? ` ${t.common.overnightShort}` : '';

  return (
    <div className="space-y-6">
      {/* Calm Greeting */}
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {greetingText}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {t.home.subtitle.replace('{month}', currentMonthName)}
        </p>
      </div>

      {/* Primary Focus Card */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
        {isActive ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                {t.home.activeShiftTitle} · {isOnBreak ? t.home.onBreakStatus : t.home.workingStatus}
              </p>
              <div className="text-4xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
                {formatTimerHMS(liveElapsedSeconds)}
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {activeJob ? activeJob.name : t.clock.selectJob}
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToClock}
              className="min-h-[48px] px-6 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Clock className="w-4 h-4" />
              <span>{t.home.openClockBtn}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {nextShift ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isNextToday ? t.home.todayShiftLabel : t.home.nextShiftLabel}
                  </p>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                    {nextShift.jobName}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                    {isNextToday ? t.common.today : formatShiftDateWorkLog(nextShift.date, lang)} ·{' '}
                    {nextShift.startTime}–{nextShift.endTime}
                    {nextShiftOvernight}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {formatDurationHM(nextShift.paidMinutes)} ·{' '}
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      {formatMoney(nextShift.totalPay, currency)}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onGoToClock}
                  className="min-h-[48px] px-6 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{t.home.startShiftBtn}</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {t.home.noUpcomingTitle}
                  </p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {t.home.noUpcomingDesc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onGoToClock}
                  className="min-h-[48px] px-6 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{t.home.startShiftBtn}</span>
                </button>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onAddShift(todayIso)}
                className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>{t.home.addShiftBtn}</span>
              </button>
              <button
                type="button"
                onClick={onOpenOcr}
                className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>{t.home.importRosterBtn}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Weekly hours meter + pay period */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        {weeklyLimit > 0 && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.home.weeklyLimitTitle}
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                {t.home.weeklyLimitRange
                  .replace('{start}', formatDateBR(weekRange.startIso).slice(0, 5))
                  .replace('{end}', formatDateBR(weekRange.endIso).slice(0, 5))}
              </p>
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatDurationHM(weekPaidMinutes)}
              <span className="ml-2 text-sm font-medium text-slate-500 dark:text-slate-400">
                {t.home.weeklyLimitOf.replace('{limit}', String(weeklyLimit))}
              </span>
            </p>
            <div
              className="relative h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={weeklyLimit}
              aria-valuenow={Math.round((weekPaidMinutes / 60) * 10) / 10}
              aria-label={t.home.weeklyLimitTitle}
            >
              <div
                className={`h-full rounded-full transition-all ${
                  weekPaidMinutes > weeklyLimit * 60
                    ? 'bg-amber-500'
                    : 'bg-sky-700 dark:bg-sky-400'
                }`}
                style={{
                  width: `${Math.min(100, (weekPaidMinutes / (weeklyLimit * 60)) * 100)}%`,
                }}
              />
            </div>
            {weekPaidMinutes > weeklyLimit * 60 && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                {t.home.weeklyLimitOver.replace(
                  '{hours}',
                  formatDurationHM(weekPaidMinutes - weeklyLimit * 60)
                )}
              </p>
            )}
          </div>
        )}

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.home.payPeriodTitle}
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
              {formatDateBR(payPeriod.startIso).slice(0, 5)} –{' '}
              {formatDateBR(payPeriod.endIso).slice(0, 5)}
            </p>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatMoney(payPeriodDeductions.net, currency)}
            <span className="ml-2 text-sm font-medium text-slate-500 dark:text-slate-400 font-sans">
              {t.home.netForecast}
            </span>
          </p>
          <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
            <p className="flex items-baseline justify-between gap-3">
              <span>{t.home.grossForecast}</span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                {formatMoney(payPeriodDeductions.gross, currency)}
              </span>
            </p>
            <p className="flex items-baseline justify-between gap-3">
              <span>{t.home.deductionsEstimate}</span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                −{formatMoney(payPeriodDeductions.totalDeductions, currency)}
              </span>
            </p>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {payPeriod.daysToPayday === 0
              ? t.home.paydayToday.replace('{date}', formatDateBR(payPeriod.paydayIso))
              : t.home.paydayInDays
                  .replace('{days}', String(payPeriod.daysToPayday))
                  .replace('{date}', formatDateBR(payPeriod.paydayIso))}
          </p>
        </div>
      </section>

      {/* Monthly Overview (3 calm stats) */}
      <section className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.home.monthShiftsLabel}
          </p>
          <p className="mt-1.5 sm:mt-2 text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {monthStats.count}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.home.monthHoursLabel}
          </p>
          <p className="mt-1.5 sm:mt-2 text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {formatDurationHM(monthStats.paidMinutes)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.home.monthEarningsLabel}
          </p>
          <p className="mt-1.5 sm:mt-2 text-lg sm:text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            {formatMoney(monthStats.totalPay, currency)}
          </p>
        </div>
      </section>

      {/* Quiet contextual links */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {jobs.length === 0 ? (
          <div className="w-full rounded-2xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t.home.noJobsPrompt}
            </p>
            <button
              type="button"
              onClick={onGoToJobs}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t.home.setupJobBtn}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={onGoToCalendar}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 transition-colors cursor-pointer"
            >
              <span>{t.home.viewCalendar}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onGoToReport}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 transition-colors cursor-pointer"
            >
              <span>{t.home.viewReports}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
