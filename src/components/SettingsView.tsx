import { FormEvent, useEffect, useState } from 'react';
import { Check, LogOut, Moon, Sun } from 'lucide-react';
import {
  CURRENCIES,
  CurrencyCode,
  LanguageCode,
  PayPeriodType,
  TaxStatus,
  SUPPORTED_LANGUAGES,
  ThemeMode,
  UserProfile,
} from '../types/shiftlog';
import { getTranslations } from '../lib/i18n';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  profile: UserProfile;
  onUpdatePreferences: (
    updates: Partial<
      Pick<
      UserProfile,
      | 'workerName'
      | 'currency'
      | 'language'
      | 'theme'
      | 'displayName'
      | 'weeklyHoursLimit'
      | 'payPeriodType'
      | 'payPeriodCloseDay'
      | 'paydayDay'
      | 'taxStatus'
      | 'annualTaxCredits'
      | 'emergencyTax'
      | 'otherDeductionsPercent'
      | 'otherDeductionsFixed'
    >
    >
  ) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsView({
  profile,
  onUpdatePreferences,
  onSignOut,
}: SettingsViewProps) {
  const [workerName, setWorkerName] = useState(profile.workerName);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [currency, setCurrency] = useState<CurrencyCode>(profile.currency);
  const [language, setLanguage] = useState<LanguageCode>(profile.language || 'pt');
  const [theme, setTheme] = useState<ThemeMode>(profile.theme || 'light');
  const [weeklyLimitEnabled, setWeeklyLimitEnabled] = useState((profile.weeklyHoursLimit ?? 20) > 0);
  const [weeklyLimit, setWeeklyLimit] = useState(String(profile.weeklyHoursLimit ?? 20));
  const [payPeriodType, setPayPeriodType] = useState<PayPeriodType>(profile.payPeriodType ?? 'weekly');
  const [payCloseDay, setPayCloseDay] = useState(String(profile.payPeriodCloseDay ?? 7));
  const [paydayDay, setPaydayDay] = useState(String(profile.paydayDay ?? 1));
  const [taxStatus, setTaxStatus] = useState<TaxStatus>(profile.taxStatus ?? 'single');
  const [annualTaxCredits, setAnnualTaxCredits] = useState(
    String(profile.annualTaxCredits ?? 4000)
  );
  const [emergencyTax, setEmergencyTax] = useState(Boolean(profile.emergencyTax));
  const [otherDeductionsPercent, setOtherDeductionsPercent] = useState(
    String(profile.otherDeductionsPercent ?? 0)
  );
  const [otherDeductionsFixed, setOtherDeductionsFixed] = useState(
    String(profile.otherDeductionsFixed ?? 0)
  );
  const [isSavingWork, setIsSavingWork] = useState(false);
  const [savedWorkNotice, setSavedWorkNotice] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const t = getTranslations(language);

  useEffect(() => {
    setWorkerName(profile.workerName);
    setDisplayName(profile.displayName);
    setCurrency(profile.currency);
    setLanguage(profile.language || 'pt');
    setTheme(profile.theme || 'light');
    setWeeklyLimitEnabled((profile.weeklyHoursLimit ?? 20) > 0);
    setWeeklyLimit(String(profile.weeklyHoursLimit ?? 20));
    setPayPeriodType(profile.payPeriodType ?? 'weekly');
    setPayCloseDay(String(profile.payPeriodCloseDay ?? 7));
    setPaydayDay(String(profile.paydayDay ?? 1));
    setTaxStatus(profile.taxStatus ?? 'single');
    setAnnualTaxCredits(String(profile.annualTaxCredits ?? 4000));
    setEmergencyTax(Boolean(profile.emergencyTax));
    setOtherDeductionsPercent(String(profile.otherDeductionsPercent ?? 0));
    setOtherDeductionsFixed(String(profile.otherDeductionsFixed ?? 0));
  }, [
    profile.workerName,
    profile.displayName,
    profile.currency,
    profile.language,
    profile.theme,
    profile.weeklyHoursLimit,
    profile.payPeriodType,
    profile.payPeriodCloseDay,
    profile.paydayDay,
    profile.taxStatus,
    profile.annualTaxCredits,
    profile.emergencyTax,
    profile.otherDeductionsPercent,
    profile.otherDeductionsFixed,
  ]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onUpdatePreferences({
        workerName: workerName.trim(),
        displayName: displayName.trim() || profile.displayName,
        currency,
        language,
        theme,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2400);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveWork = async (e: FormEvent) => {
    e.preventDefault();
    setIsSavingWork(true);
    try {
      const limitNum = Math.min(168, Math.max(0, Number(weeklyLimit) || 0));
      await onUpdatePreferences({
        weeklyHoursLimit: weeklyLimitEnabled ? limitNum : 0,
        payPeriodType,
        payPeriodCloseDay: Math.min(31, Math.max(0, Math.round(Number(payCloseDay) || 0))),
        paydayDay: Math.min(31, Math.max(1, Math.round(Number(paydayDay) || 1))),
        taxStatus,
        annualTaxCredits: Math.min(
          100000,
          Math.max(0, Number(annualTaxCredits.replace(',', '.')) || 0)
        ),
        emergencyTax,
        otherDeductionsPercent: Math.min(
          100,
          Math.max(0, Number(otherDeductionsPercent.replace(',', '.')) || 0)
        ),
        otherDeductionsFixed: Math.min(
          100000,
          Math.max(0, Number(otherDeductionsFixed.replace(',', '.')) || 0)
        ),
      });
      setSavedWorkNotice(true);
      window.setTimeout(() => setSavedWorkNotice(false), 2400);
    } finally {
      setIsSavingWork(false);
    }
  };

  const weekdayOptions = [
    { value: '1', label: t.settings.weekdayMon },
    { value: '2', label: t.settings.weekdayTue },
    { value: '3', label: t.settings.weekdayWed },
    { value: '4', label: t.settings.weekdayThu },
    { value: '5', label: t.settings.weekdayFri },
    { value: '6', label: t.settings.weekdaySat },
    { value: '7', label: t.settings.weekdaySun },
  ];
  const isMonthly = payPeriodType === 'monthly';

  const handleSelectTheme = async (next: ThemeMode) => {
    setTheme(next);
    await onUpdatePreferences({ theme: next });
  };

  const handleSelectLanguage = async (next: LanguageCode) => {
    setLanguage(next);
    await onUpdatePreferences({ language: next });
  };

  const handleSelectCurrency = async (next: CurrencyCode) => {
    setCurrency(next);
    await onUpdatePreferences({ currency: next });
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t.settings.title}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.settings.subtitle}</p>
      </div>

      {/* Section 1: Profile */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
      >
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t.settings.sectionProfile}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="settings-display-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {t.settings.displayName}
            </label>
            <input
              id="settings-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
            />
          </div>

          <div>
            <label
              htmlFor="settings-worker-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {t.settings.workerName}
            </label>
            <input
              id="settings-worker-name"
              type="text"
              value={workerName}
              onChange={(e) => setWorkerName(e.target.value)}
              placeholder="Ex: Lucas"
              className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
            />
          </div>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t.settings.workerNameHelp}
        </p>

        <div className="pt-1 flex items-center gap-3">
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[44px] px-5 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? t.common.saving : t.settings.save}
          </button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="w-4 h-4" />
              {t.settings.savedSuccess}
            </span>
          )}
        </div>
      </form>

      {/* Section 2: Preferences */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t.settings.sectionPreferences}
        </h2>

        {/* Theme */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
            {t.settings.theme}
          </span>
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => handleSelectTheme('light')}
              className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                theme === 'light'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Sun className="w-4 h-4" />
              <span>{t.settings.lightMode}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectTheme('dark')}
              className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                theme === 'dark'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Moon className="w-4 h-4" />
              <span>{t.settings.darkMode}</span>
            </button>
          </div>
        </div>

        {/* Language */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
            {t.settings.language}
          </span>
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 self-start sm:self-auto">
            {SUPPORTED_LANGUAGES.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => handleSelectLanguage(opt.code)}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  language === opt.code
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Currency */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <label
            htmlFor="settings-currency"
            className="text-sm font-medium text-slate-900 dark:text-slate-100"
          >
            {t.settings.currency}
          </label>
          <select
            id="settings-currency"
            value={currency}
            onChange={(e) => handleSelectCurrency(e.target.value as CurrencyCode)}
            className="min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400 self-start sm:self-auto"
          >
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Section: Hours and pay */}
      <form
        onSubmit={handleSaveWork}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
      >
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t.settings.sectionWork}
        </h2>

        <label className="flex items-center justify-between gap-3 min-h-[44px] cursor-pointer">
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
            {t.settings.weeklyLimitEnabled}
          </span>
          <input
            type="checkbox"
            checked={weeklyLimitEnabled}
            onChange={(e) => setWeeklyLimitEnabled(e.target.checked)}
            className="w-5 h-5 accent-sky-700"
          />
        </label>

        {weeklyLimitEnabled && (
          <div>
            <label
              htmlFor="settings-weekly-limit"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {t.settings.weeklyLimitLabel}
            </label>
            <input
              id="settings-weekly-limit"
              type="number"
              min={1}
              max={168}
              step="0.5"
              value={weeklyLimit}
              onChange={(e) => setWeeklyLimit(e.target.value)}
              className="w-full sm:w-40 min-h-[44px] px-3.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
            />
          </div>
        )}
        <p className="text-xs text-slate-500 dark:text-slate-400">{t.settings.weeklyLimitHelp}</p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label
              htmlFor="settings-pay-period"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {t.settings.payPeriodTypeLabel}
            </label>
            <select
              id="settings-pay-period"
              value={payPeriodType}
              onChange={(e) => {
                const next = e.target.value as PayPeriodType;
                setPayPeriodType(next);
                if (next === 'monthly') {
                  setPayCloseDay('0');
                  setPaydayDay('1');
                } else {
                  setPayCloseDay('7');
                  setPaydayDay('1');
                }
              }}
              className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
            >
              <option value="weekly">{t.settings.payPeriodWeekly}</option>
              <option value="biweekly">{t.settings.payPeriodBiweekly}</option>
              <option value="monthly">{t.settings.payPeriodMonthly}</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-pay-close"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {t.settings.payPeriodCloseLabel}
            </label>
            {isMonthly ? (
              <select
                id="settings-pay-close"
                value={payCloseDay}
                onChange={(e) => setPayCloseDay(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              >
                <option value="0">{t.settings.payPeriodCloseLastDay}</option>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={String(d)}>
                    {d}
                  </option>
                ))}
              </select>
            ) : (
              <select
                id="settings-pay-close"
                value={payCloseDay}
                onChange={(e) => setPayCloseDay(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              >
                {weekdayOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label
              htmlFor="settings-payday"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {t.settings.paydayLabel}
            </label>
            {isMonthly ? (
              <select
                id="settings-payday"
                value={paydayDay}
                onChange={(e) => setPaydayDay(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              >
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={String(d)}>
                    {d}
                  </option>
                ))}
              </select>
            ) : (
              <select
                id="settings-payday"
                value={paydayDay}
                onChange={(e) => setPaydayDay(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              >
                {weekdayOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>


        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t.settings.sectionDeductions}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="settings-tax-status"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.settings.taxStatusLabel}
              </label>
              <select
                id="settings-tax-status"
                value={taxStatus}
                onChange={(e) => setTaxStatus(e.target.value as TaxStatus)}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              >
                <option value="single">{t.settings.taxStatusSingle}</option>
                <option value="married_one_income">{t.settings.taxStatusMarried}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="settings-tax-credits"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.settings.taxCreditsLabel}
              </label>
              <input
                id="settings-tax-credits"
                type="text"
                inputMode="decimal"
                value={annualTaxCredits}
                onChange={(e) => setAnnualTaxCredits(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              />
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.settings.taxCreditsHelp}</p>

          <label className="flex items-center justify-between gap-3 min-h-[44px] cursor-pointer">
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {t.settings.emergencyTaxLabel}
            </span>
            <input
              type="checkbox"
              checked={emergencyTax}
              onChange={(e) => setEmergencyTax(e.target.checked)}
              className="w-5 h-5 accent-sky-700"
            />
          </label>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.settings.emergencyTaxHelp}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="settings-other-pct"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.settings.otherDeductionsPercentLabel}
              </label>
              <input
                id="settings-other-pct"
                type="text"
                inputMode="decimal"
                value={otherDeductionsPercent}
                onChange={(e) => setOtherDeductionsPercent(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              />
            </div>
            <div>
              <label
                htmlFor="settings-other-fixed"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.settings.otherDeductionsFixedLabel}
              </label>
              <input
                id="settings-other-fixed"
                type="text"
                inputMode="decimal"
                value={otherDeductionsFixed}
                onChange={(e) => setOtherDeductionsFixed(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              />
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.settings.deductionsDisclaimer}
          </p>
        </div>

        <div className="pt-1 flex items-center gap-3">
          <button
            type="submit"
            disabled={isSavingWork}
            className="min-h-[44px] px-5 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSavingWork ? t.common.saving : t.settings.save}
          </button>
          {savedWorkNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="w-4 h-4" />
              {t.settings.savedSuccess}
            </span>
          )}
        </div>
      </form>

      {/* Section 3: Account */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t.settings.sectionAccount}
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                className="w-10 h-10 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-bold flex items-center justify-center shrink-0">
                {(profile.displayName || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {profile.displayName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {profile.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton lang={language} />
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] px-4 rounded-xl border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.settings.logout}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
