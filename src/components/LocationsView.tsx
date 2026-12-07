import React, { useState } from 'react';
import { Building2, Edit3, Plus, Trash2, X } from 'lucide-react';
import { Location, LocationInput, SCHEMA_LIMITS } from '../types/shiftlog';
import { formatBRL } from '../lib/dateUtils';

interface LocationsViewProps {
  locations: Location[];
  onCreateLocation: (input: LocationInput) => Promise<void>;
  onUpdateLocation: (id: string, input: LocationInput) => Promise<void>;
  onDeleteLocation: (id: string) => Promise<void>;
}

const PRESET_COLORS = [
  '#2563EB',
  '#059669',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#0891B2',
  '#DB2777',
  '#475569',
];

export function LocationsView({
  locations,
  onCreateLocation,
  onUpdateLocation,
  onDeleteLocation,
}: LocationsViewProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLoc, setEditingLoc] = useState<Location | null>(null);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [rate12h, setRate12h] = useState('1200');
  const [rate24h, setRate24h] = useState('2400');
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const openCreate = () => {
    setEditingLoc(null);
    setName('');
    setCity('');
    setRate12h('1200');
    setRate24h('2400');
    setColor(PRESET_COLORS[0]);
    setNotes('');
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const openEdit = (loc: Location) => {
    setEditingLoc(loc);
    setName(loc.name);
    setCity(loc.city);
    setRate12h(String(loc.default12hRate));
    setRate24h(String(loc.default24hRate));
    setColor(loc.color);
    setNotes(loc.notes);
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Informe o nome do hospital ou unidade.');
      return;
    }
    setIsSaving(true);
    setErrorMsg(null);

    try {
      const payload: LocationInput = {
        name: name.trim(),
        city: city.trim(),
        default12hRate: Number(rate12h) || 0,
        default24hRate: Number(rate24h) || 0,
        color,
        notes: notes.trim(),
      };
      if (editingLoc) {
        await onUpdateLocation(editingLoc.id, payload);
      } else {
        await onCreateLocation(payload);
      }
      setIsModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar local.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Locais e Valores Padrão
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Cadastre hospitais, clínicas e unidades para preencher valores e cores automaticamente nos plantões e OCR.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Novo Local
        </button>
      </section>

      {locations.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
          <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            Nenhum local cadastrado ainda
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Adicione seus hospitais ou clínicas com o valor de repasse de 12h e 24h para agilizar novos lançamentos.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Cadastrar Primeiro Local
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {locations.map((loc) => (
            <article
              key={loc.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-xs shrink-0"
                      style={{ backgroundColor: loc.color }}
                      aria-hidden="true"
                    />
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                      {loc.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(loc)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      aria-label={`Editar ${loc.name}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {confirmDeleteId === loc.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteLocation(loc.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2 py-1 text-[11px] font-semibold bg-rose-600 text-white rounded-md hover:bg-rose-700 cursor-pointer"
                      >
                        Confirmar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(loc.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        aria-label={`Excluir ${loc.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {loc.city && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{loc.city}</p>
                )}

                {loc.notes && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-3 line-clamp-2">
                    {loc.notes}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Valor 12h</p>
                  <p className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatBRL(loc.default12hRate)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Valor 24h</p>
                  <p className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatBRL(loc.default24hRate)}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Location Create/Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingLoc ? 'Editar Local' : 'Novo Local / Hospital'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Nome do Hospital / Clínica *
                </label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.LOCATION_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Hospital Albert Einstein"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Cidade / Unidade
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.LOCATION_CITY_MAX}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ex: São Paulo - Morumbi"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Valor Padrão 12h (R$)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={rate12h}
                    onChange={(e) => setRate12h(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Valor Padrão 24h (R$)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={rate24h}
                    onChange={(e) => setRate24h(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Cor no Calendário
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`w-7 h-7 rounded-lg transition-transform cursor-pointer ${
                        color === c ? 'ring-2 ring-offset-2 ring-blue-600 scale-105' : ''
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Cor ${c}`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Observações
                </label>
                <textarea
                  rows={2}
                  maxLength={SCHEMA_LIMITS.LOCATION_NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Regra de pagamento, dia do repasse, contato..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {isSaving ? 'Salvando...' : 'Salvar Local'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
