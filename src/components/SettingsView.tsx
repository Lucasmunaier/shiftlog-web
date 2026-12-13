import React, { useState } from 'react';
import { Check, Globe, LogOut, Moon, Sun, UserCheck } from 'lucide-react';
import {
  CURRENCIES,
  CurrencyCode,
  LanguageCode,
  SCHEMA_LIMITS,
  SUPPORTED_LANGUAGES,
  ThemeMode,
  UserProfile,
} from '../types/shiftlog';
import { PWAInstallButton } from './PWAInstallButton';
import { getTranslations } from '../lib/i18n';

interface SettingsViewProps {
  profile: UserProfile;
  onUpdatePreferences: (updates: {
    workerName?: string;
    currency?: CurrencyCode;
    theme?: ThemeMode;
    language?: LanguageCode;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsView({
  profile,
  onUpdatePreferences,
  onSignOut,
}: SettingsViewProps) {
  const t = getTranslations(profile.language || 'pt');
  const [workerName, setWorkerName] = useState(profile.workerName);
  const [isSavingName, setIsSavingName] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSaveWorkerName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerName.trim()) return;
    setIsSavingName(true);
    try {
      await onUpdatePreferences({ workerName: workerName.trim() });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2200);
    } finally {
      setIsSavingName(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 sm:pb-8 max-w-2xl">
      <h2 className="text-lg font-bold text-slate-900 dark:text-[#F3F4F6]">{t.settings.title}</h2>

      {/* OCR Worker Name */}
      <form
        onSubmit={handleSaveWorkerName}
        className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 space-y-3"
      >
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-[#60A5FA]" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6]">
            {t.settings.workerName}
          </h3>
        </div>
        <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
          {t.settings.workerNameHelp}
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            required
            maxLength={SCHEMA_LIMITS.NAME_MAX}
            value={workerName}
            onChange={(e) => setWorkerName(e.target.value)}
            placeholder="Ex: LUCAS ou Lucas Munaier"
            className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6]"
          />
          <button
            type="submit"
            disabled={isSavingName}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2979FF] hover:bg-[#1E66E5] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {savedNotice ? (
              <>
                <Check className="w-4 h-4" />
                Salvo
              </>
            ) : isSavingName ? (
              'Salvando...'
            ) : (
              'Salvar'
            )}
          </button>
        </div>
      </form>

      {/* Language Selector */}
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#60A5FA]" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6]">
            {t.settings.language}
          </h3>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {SUPPORTED_LANGUAGES.map((l) => {
            const active = (profile.language || 'pt') === l.code;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() => onUpdatePreferences({ language: l.code })}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                  active
                    ? 'bg-[#132D5E] border-[#2979FF] text-[#60A5FA]'
                    : 'bg-slate-50 dark:bg-[#1C222D] border-slate-200 dark:border-[#1F2733] text-slate-600 dark:text-[#9CA3AF]'
                }`}
              >
                <span>{l.flag}</span>
                <span>{l.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Currency */}
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6]">{t.settings.currency}</h3>
        <div className="grid grid-cols-3 gap-2">
          {CURRENCIES.map((c) => {
            const active = profile.currency === c.code;
            return (
              <button
                key={c.code}
                type="button"
                onClick={() => onUpdatePreferences({ currency: c.code })}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#132D5E] border-[#2979FF] text-[#60A5FA]'
                    : 'bg-slate-50 dark:bg-[#1C222D] border-slate-200 dark:border-[#1F2733] text-slate-600 dark:text-[#9CA3AF]'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Theme Toggle */}
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6]">
            {t.settings.theme}
          </h3>
          <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
            {t.settings.darkMode}
          </p>
        </div>

        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0E13] border border-slate-200 dark:border-[#1F2733]">
          <button
            type="button"
            onClick={() => onUpdatePreferences({ theme: 'dark' })}
            className={`min-h-[36px] px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
              profile.theme === 'dark'
                ? 'bg-[#132D5E] text-[#60A5FA]'
                : 'text-slate-500 dark:text-[#9CA3AF]'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Escuro
          </button>
          <button
            type="button"
            onClick={() => onUpdatePreferences({ theme: 'light' })}
            className={`min-h-[36px] px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
              profile.theme === 'light'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 dark:text-[#9CA3AF]'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            Claro
          </button>
        </div>
      </div>

      {/* Google Account & PWA Install */}
      <div className="bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-[20px] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-[#1F2733]"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#132D5E] text-[#60A5FA] font-bold flex items-center justify-center">
                {profile.displayName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-[#F3F4F6] truncate">
                {profile.displayName}
              </p>
              <p className="text-xs text-slate-500 dark:text-[#9CA3AF] truncate">
                {profile.email}
              </p>
            </div>
          </div>

          <PWAInstallButton compact />
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#3B181C] border border-[#F87171]/40 text-[#F87171] hover:bg-[#F87171] hover:text-[#0B0E13] text-xs font-bold transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          {t.settings.logout}
        </button>

        <p className="text-center text-[11px] text-slate-400 dark:text-[#9CA3AF]/60">
          {t.settings.version}
        </p>
      </div>
    </div>
  );
}
