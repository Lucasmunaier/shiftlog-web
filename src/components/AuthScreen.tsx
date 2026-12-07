import { CalendarDays, FileSpreadsheet, ScanText, ShieldCheck, ArrowRight } from 'lucide-react';

interface AuthScreenProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  authError: string | null;
}

export function AuthScreen({ onSignIn, isSigningIn, authError }: AuthScreenProps) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            ShiftLog Web
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#calendario" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Calendário
            </a>
            <a href="#ocr" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              OCR de Escala
            </a>
            <a href="#relatorios" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Relatórios
            </a>
            <a href="#seguranca" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Sincronização
            </a>
          </nav>
          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSigningIn ? 'Conectando...' : 'Entrar com Google'}
          </button>
        </div>
      </header>

      {/* Main Hero */}
      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16 w-full grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400 tracking-wide mb-3">
              Gestão de Plantões · Escalas · Faturamento
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance] mb-5">
              Controle completo da sua escala e honorários em um único painel.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mb-8">
              Organize seus plantões no calendário mensal, importe escalas inteiras a partir de fotos ou PDFs com leitura OCR inteligente e gere relatórios em PDF e CSV prontos para conferência.
            </p>

            {authError && (
              <div
                role="alert"
                className="mb-6 p-3.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-sm text-rose-700 dark:text-rose-300"
              >
                {authError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                {isSigningIn ? 'Autenticando...' : 'Acessar com Conta Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Sincronizado em tempo real com Firebase Firestore
              </span>
            </div>
          </div>

          {/* Right Structural Preview Card */}
          <div className="lg:col-span-6 flex items-stretch">
            <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Escala Mensal · Exemplo de Fluxo
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Calendário interativo, OCR e controle de recebimentos
                  </p>
                </div>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  12h / 24h
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-6">
                <div id="calendario" className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                  <CalendarDays className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-2.5" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                    Calendário de Plantões
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Visualize sua grade mensal por hospital, tipo de turno e status de pagamento em segundos.
                  </p>
                </div>

                <div id="ocr" className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                  <ScanText className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-2.5" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                    OCR Inteligente de Escala
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Envie foto ou PDF da tabela do hospital, filtre pelo seu nome e importe tudo para o calendário.
                  </p>
                </div>

                <div id="relatorios" className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                  <FileSpreadsheet className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-2.5" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                    Relatórios PDF e CSV
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Exporte demonstrativos detalhados por período, unidade hospitalar e valores recebidos.
                  </p>
                </div>

                <div id="seguranca" className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                  <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-2.5" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                    Dados Privados na Nuvem
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Armazenamento isolado por usuário autenticado no Firebase com regras de segurança validadas.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>ShiftLog Web</span>
                <span>Acesso exclusivo para sua conta</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
