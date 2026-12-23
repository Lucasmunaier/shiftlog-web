import { FormEvent, useState } from 'react';
import {
  CURRENCIES,
  CurrencyCode,
  JOB_COLORS,
  JobInput,
  LanguageCode,
} from '../types/shiftlog';
import { getJobInitials } from '../lib/dateUtils';
import { getTranslations } from '../lib/i18n';

interface OnboardingScreenProps {
  defaultName: string;
  lang?: LanguageCode;
  onComplete: (data: {
    workerName: string;
    currency: CurrencyCode;
    firstJob?: JobInput;
  }) => Promise<void>;
}

export function OnboardingScreen({ defaultName, lang, onComplete }: OnboardingScreenProps) {
  const effectiveLang: LanguageCode =
    lang ||
    (typeof window !== 'undefined'
      ? ((localStorage.getItem('shiftlog_lang') as LanguageCode) || 'pt')
      : 'pt');
  const t = getTranslations(effectiveLang);

  const [workerName, setWorkerName] = useState(defaultName);
  const [currency, setCurrency] = useState<CurrencyCode>('EUR');
  const [jobName, setJobName] = useState('');
  const [hourlyRate, setHourlyRate] = useState('14.15');
  const [breakMinutes, setBreakMinutes] = useState('30');
  const [unpaidBreak, setUnpaidBreak] = useState(true);
  const [rateError, setRateError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const safeJobName = jobName.trim();
    const parsedRate = Number(hourlyRate.replace(',', '.'));

    if (safeJobName && (!Number.isFinite(parsedRate) || parsedRate < 0)) {
      setRateError(t.onboarding.rateError);
      return;
    }

    setRateError(null);
    setIsSaving(true);
    try {
      let firstJob: JobInput | undefined;
      if (safeJobName) {
        firstJob = {
          name: safeJobName,
          initials: getJobInitials(safeJobName),
          hourlyRate: Math.max(0, Number.isFinite(parsedRate) ? parsedRate : 14.15),
          defaultBreakMinutes: Math.max(0, Math.round(Number(breakMinutes) || 0)),
          unpaidBreak,
          color: JOB_COLORS[0],
        };
      }
      await onComplete({
        workerName: workerName.trim(),
        currency,
        firstJob,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-5">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-1.5 text-center">
          <div className="w-11 h-11 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs mx-auto flex items-center justify-center mb-3">
            <img src="/icon.svg" alt="ShiftLog" className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.onboarding.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t.onboarding.subtitle}
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5"
        >
          {/* Basic Profile */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="onboard-worker-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.onboarding.workerNameLabel}
              </label>
              <input
                id="onboard-worker-name"
                type="text"
                value={workerName}
                onChange={(e) => setWorkerName(e.target.value)}
                placeholder={t.onboarding.workerNamePlaceholder}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t.onboarding.workerNameHelp}
              </p>
            </div>

            <div>
              <label
                htmlFor="onboard-currency"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.onboarding.currencyLabel}
              </label>
              <select
                id="onboard-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional First Job */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.onboarding.firstJobSection}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.onboarding.skipHint}
              </p>
            </div>

            <div>
              <label
                htmlFor="onboard-job-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.onboarding.jobNameLabel}
              </label>
              <input
                id="onboard-job-name"
                type="text"
                value={jobName}
                onChange={(e) => setJobName(e.target.value)}
                placeholder={t.onboarding.jobNamePlaceholder}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="onboard-rate"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t.onboarding.hourlyRateLabel}
                </label>
                <input
                  id="onboard-rate"
                  type="number"
                  min="0"
                  step="0.01"
                  value={hourlyRate}
                  onChange={(e) => {
                    setHourlyRate(e.target.value);
                    if (rateError) setRateError(null);
                  }}
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
                {rateError && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{rateError}</p>
                )}
              </div>
              <div>
                <label
                  htmlFor="onboard-break"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t.onboarding.breakLabel}
                </label>
                <input
                  id="onboard-break"
                  type="number"
                  min="0"
                  max="480"
                  value={breakMinutes}
                  onChange={(e) => setBreakMinutes(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={unpaidBreak}
                onChange={(e) => setUnpaidBreak(e.target.checked)}
                className="w-4 h-4 accent-sky-700 rounded"
              />
              <span>{t.onboarding.unpaidBreakLabel}</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full min-h-[48px] rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? t.onboarding.saving : t.onboarding.submit}
          </button>
        </form>
      </div>
    </div>
  );
}
