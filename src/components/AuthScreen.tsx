import { CheckCircle2, Loader2 } from 'lucide-react';
import { LanguageCode } from '../types/shiftlog';
import { getTranslations } from '../lib/i18n';

interface AuthScreenProps {
  onSignIn: () => Promise<void>;
  isSigningIn: boolean;
  authError: string | null;
  lang?: LanguageCode;
}

export function AuthScreen({ onSignIn, isSigningIn, authError, lang }: AuthScreenProps) {
  const effectiveLang: LanguageCode =
    lang ||
    (typeof window !== 'undefined'
      ? ((localStorage.getItem('shiftlog_lang') as LanguageCode) || 'pt')
      : 'pt');
  const t = getTranslations(effectiveLang);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-5">
      <div className="w-full max-w-sm space-y-8">
        {/* Brand + 1 sentence */}
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs mx-auto flex items-center justify-center">
            <img src="/icon.svg" alt="ShiftLog" className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {t.auth.title}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.auth.subtitle}
            </p>
          </div>
        </div>

        {/* Action card */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5">
          <button
            type="button"
            disabled={isSigningIn}
            onClick={onSignIn}
            className="w-full min-h-[48px] px-4 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {isSigningIn ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t.auth.signingIn}</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.28-.96 2.36-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.5 0-.62-.05-1.22-.16-1.88z"
                    opacity="0.95"
                  />
                  <path
                    fill="currentColor"
                    d="M12.17 21.5c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.97-3.46.97-2.66 0-4.91-1.8-5.71-4.21H3.05v2.64c1.68 3.34 5.14 5.63 9.12 5.63z"
                    opacity="0.85"
                  />
                  <path
                    fill="currentColor"
                    d="M6.46 13.23a5.5 5.5 0 0 1 0-3.46V7.13H3.05a9.49 9.49 0 0 0 0 8.74l3.41-2.64z"
                    opacity="0.75"
                  />
                  <path
                    fill="currentColor"
                    d="M12.17 5.56c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.23 2.52 14.92 1.5 12.17 1.5 8.19 1.5 4.73 3.79 3.05 7.13l3.41 2.64c.8-2.41 3.05-4.21 5.71-4.21z"
                    opacity="0.9"
                  />
                </svg>
                <span>{t.auth.signInGoogle}</span>
              </>
            )}
          </button>

          {authError && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              {authError}
            </p>
          )}

          {/* Max 3 brief benefits */}
          <ul className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            {[t.auth.benefit1, t.auth.benefit2, t.auth.benefit3].map((text) => (
              <li
                key={text}
                className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
