import { CalendarDays, Coins, FileSpreadsheet, ScanText } from 'lucide-react';

interface AuthScreenProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  authError: string | null;
}

export function AuthScreen({ onSignIn, isSigningIn, authError }: AuthScreenProps) {
  const pillars = [
    {
      icon: ScanText,
      title: 'OCR de Escala com IA',
      desc: 'Envie a foto da escala do restaurante e extraia automaticamente apenas os seus turnos.',
      tint: 'text-[#60A5FA] bg-[#132D5E]',
    },
    {
      icon: Coins,
      title: 'Valor/hora + Tips + Pausas',
      desc: 'Cálculo exato com desconto de pausa de lanche, turnos da madrugada e gorjetas.',
      tint: 'text-[#34D399] bg-[#0F3529]',
    },
    {
      icon: CalendarDays,
      title: 'Calendário Estilo HoursLog',
      desc: 'Lista diária decrescente, grade mensal Seg–Dom e relógio de ponto em tempo real.',
      tint: 'text-[#F472B6] bg-[#3B182C]',
    },
    {
      icon: FileSpreadsheet,
      title: 'Exportação PDF e CSV',
      desc: 'Relatórios prontos com base, tips, horas pagas e médias semanais e por local.',
      tint: 'text-[#FBBF24] bg-[#3B2A0C]',
    },
  ];

  return (
    <div className="min-h-screen bg-[#0B0E13] text-[#F3F4F6] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-[#141922] border border-[#1F2733] rounded-[24px] p-6 sm:p-8 shadow-2xl space-y-6">
        {/* Brand Header */}
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#132D5E] border border-[#2979FF]/40 flex items-center justify-center shrink-0">
            <img src="/icon.svg" alt="ShiftLog" className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#F3F4F6]">ShiftLog</h1>
            <p className="text-xs text-[#9CA3AF]">
              Controle de horas trabalhadas, gorjetas e escalas
            </p>
          </div>
        </div>

        {/* 4 Pillars */}
        <div className="space-y-3">
          {pillars.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-[#1C222D] border border-[#1F2733]"
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.tint}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-[#F3F4F6]">{item.title}</h2>
                  <p className="text-xs text-[#9CA3AF] leading-relaxed mt-0.5">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {authError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-[#3B181C] border border-[#F87171]/40 text-xs text-[#F87171]"
          >
            {authError}
          </div>
        )}

        <div className="space-y-3 pt-1">
          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="w-full min-h-[48px] flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-[#2979FF] hover:bg-[#1E66E5] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            {isSigningIn ? 'Conectando...' : 'Entrar com Google'}
          </button>
          <p className="text-[11px] text-center text-[#9CA3AF]">
            Seus turnos e ganhos sincronizados com segurança no Firebase
          </p>
        </div>
      </div>
    </div>
  );
}
