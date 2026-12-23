import { FormEvent, useEffect, useState } from 'react';
import { Check, LogOut, Moon, Sun } from 'lucide-react';
import {
  CURRENCIES,
  CurrencyCode,
  LanguageCode,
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
      Pick<UserProfile, 'workerName' | 'currency' | 'language' | 'theme' | 'displayName'>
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
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const t = getTranslations(language);

  useEffect(() => {
    setWorkerName(profile.workerName);
    setDisplayName(profile.displayName);
    setCurrency(profile.currency);
    setLanguage(profile.language || 'pt');
    setTheme(profile.theme || 'light');
  }, [profile.workerName, profile.displayName, profile.currency, profile.language, profile.theme]);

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
              className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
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
              className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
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
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            className="min-h-[42px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400 self-start sm:self-auto"
          >
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </section>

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
