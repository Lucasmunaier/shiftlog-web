import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { SCHEMA_LIMITS, UserProfile } from '../types/shiftlog';

interface ProfileModalProps {
  isOpen: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSave: (updates: Pick<UserProfile, 'displayName' | 'specialty' | 'registryCode' | 'photoURL'>) => Promise<void>;
}

export function ProfileModal({ isOpen, profile, onClose, onSave }: ProfileModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [registryCode, setRegistryCode] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !profile) return;
    setDisplayName(profile.displayName || '');
    setSpecialty(profile.specialty || '');
    setRegistryCode(profile.registryCode || '');
    setErrorMsg(null);
  }, [isOpen, profile]);

  if (!isOpen || !profile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setErrorMsg('O nome completo é obrigatório.');
      return;
    }
    setIsSaving(true);
    setErrorMsg(null);
    try {
      await onSave({
        displayName: displayName.trim(),
        specialty: specialty.trim(),
        registryCode: registryCode.trim(),
        photoURL: profile.photoURL || '',
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar perfil.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 id="profile-modal-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Dados do Profissional
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Essas informações aparecem no cabeçalho dos relatórios em PDF exportados pelo ShiftLog Web.
          </p>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Nome Completo *
            </label>
            <input
              type="text"
              required
              maxLength={SCHEMA_LIMITS.USER_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Especialidade / Área
            </label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.USER_SPECIALTY_MAX}
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="Ex: Clínica Médica, Terapia Intensiva"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Registro Profissional (CRM / COREN / Outro)
            </label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.USER_REGISTRY_MAX}
              value={registryCode}
              onChange={(e) => setRegistryCode(e.target.value)}
              placeholder="Ex: CRM-SP 123456"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isSaving ? 'Salvando...' : 'Salvar Perfil'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
