import React, { useState } from 'react';
import { ArrowRight, Briefcase, Sparkles, UserCheck } from 'lucide-react';
import { CURRENCIES, CurrencyCode, JOB_COLORS, JobInput, SCHEMA_LIMITS } from '../types/shiftlog';
import { getJobInitials } from '../lib/dateUtils';

interface OnboardingScreenProps {
  defaultName: string;
  onComplete: (data: {
    workerName: string;
    currency: CurrencyCode;
    firstJob?: JobInput;
  }) => Promise<void>;
}

export function OnboardingScreen({ defaultName, onComplete }: OnboardingScreenProps) {
  const [workerName, setWorkerName] = useState(defaultName);
  const [currency, setCurrency] = useState<CurrencyCode>('EUR');
  const [jobName, setJobName] = useState('');
  const [hourlyRate, setHourlyRate] = useState('14.15');
  const [defaultBreak, setDefaultBreak] = useState('30');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerName.trim()) {
      setErrorMsg('Informe o seu nome completo exatamente como aparece na escala.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      const trimmedJob = jobName.trim();
      const firstJob: JobInput | undefined = trimmedJob
        ? {
            name: trimmedJob,
            initials: getJobInitials(trimmedJob),
            hourlyRate: Math.max(0, Number(hourlyRate.replace(',', '.')) || 0),
            defaultBreakMinutes: Math.max(0, Math.round(Number(defaultBreak) || 0)),
            unpaidBreak: true,
            color: JOB_COLORS[0],
          }
        : undefined;

      await onComplete({
        workerName: workerName.trim(),
        currency,
        firstJob,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar configuração inicial.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0E13] text-[#F3F4F6] flex items-center justify-center p-4 sm:p-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-[#141922] border border-[#1F2733] rounded-[24px] p-6 sm:p-8 shadow-2xl space-y-6"
      >
        <div>
          <p className="text-xs font-semibold text-[#60A5FA] mb-1">Configuração Inicial</p>
          <h1 className="text-2xl font-bold text-[#F3F4F6]">Bem-vindo ao ShiftLog</h1>
          <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">
            Configure seu nome na escala e moeda padrão antes de começar. Você poderá alterar tudo depois em Settings.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#3B181C] border border-[#F87171]/40 text-xs text-[#F87171]"
          >
            {errorMsg}
          </div>
        )}

        {/* 1. Worker Name */}
        <div className="p-4 rounded-2xl bg-[#1C222D] border border-[#1F2733] space-y-2.5">
          <label
            htmlFor="onboarding-worker-name"
            className="flex items-center gap-2 text-xs font-semibold text-[#F3F4F6]"
          >
            <UserCheck className="w-4 h-4 text-[#60A5FA]" />
            Nome na escala do restaurante *
          </label>
          <input
            id="onboarding-worker-name"
            type="text"
            required
            maxLength={SCHEMA_LIMITS.NAME_MAX}
            value={workerName}
            onChange={(e) => setWorkerName(e.target.value)}
            placeholder="Ex: Lucas Munaier ou LUCAS"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#0B0E13] border border-[#1F2733] text-[#F3F4F6] placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
          />
          <p className="text-[11px] text-[#9CA3AF]">
            Usado pelo leitor OCR para filtrar apenas os seus turnos ao enviar uma foto da escala.
          </p>
        </div>

        {/* 2. Currency Chips */}
        <div className="space-y-2.5">
          <span className="block text-xs font-semibold text-[#F3F4F6]">Moeda padrão</span>
          <div className="grid grid-cols-3 gap-2">
            {CURRENCIES.map((c) => {
              const active = currency === c.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setCurrency(c.code)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-mono font-semibold transition-colors cursor-pointer border ${
                    active
                      ? 'bg-[#132D5E] border-[#2979FF] text-[#60A5FA]'
                      : 'bg-[#1C222D] border-[#1F2733] text-[#9CA3AF] hover:text-[#F3F4F6]'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Optional First Job */}
        <div className="p-4 rounded-2xl bg-[#1C222D] border border-[#1F2733] space-y-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#F3F4F6]">
              <Briefcase className="w-4 h-4 text-[#34D399]" />
              Primeiro local de trabalho (opcional)
            </span>
            <span className="text-[11px] text-[#9CA3AF]">Opcional</span>
          </div>

          <input
            type="text"
            maxLength={SCHEMA_LIMITS.NAME_MAX}
            value={jobName}
            onChange={(e) => setJobName(e.target.value)}
            placeholder="Nome do restaurante (ex: Coqbull)"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#0B0E13] border border-[#1F2733] text-[#F3F4F6] placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">Valor/hora padrão</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-xl bg-[#0B0E13] border border-[#1F2733] text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">Pausa padrão (min)</label>
              <input
                type="number"
                step="5"
                min="0"
                max="480"
                value={defaultBreak}
                onChange={(e) => setDefaultBreak(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-xl bg-[#0B0E13] border border-[#1F2733] text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="w-full min-h-[48px] flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2979FF] hover:bg-[#1E66E5] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          {isSaving ? 'Salvando...' : 'Entrar no ShiftLog'}
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
