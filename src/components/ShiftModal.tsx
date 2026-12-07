import React, { useEffect, useState } from 'react';
import { X, Trash2, CheckCircle2 } from 'lucide-react';
import {
  Location,
  PAYMENT_STATUS_LABELS,
  PaymentStatus,
  SCHEMA_LIMITS,
  SHIFT_TYPE_LABELS,
  Shift,
  ShiftInput,
  ShiftType,
} from '../types/shiftlog';
import { calculateDurationHours, getTodayIso } from '../lib/dateUtils';

interface ShiftModalProps {
  isOpen: boolean;
  initialDate?: string;
  editingShift?: Shift | null;
  locations: Location[];
  onClose: () => void;
  onSave: (input: ShiftInput, existingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function ShiftModal({
  isOpen,
  initialDate,
  editingShift,
  locations,
  onClose,
  onSave,
  onDelete,
}: ShiftModalProps) {
  const [title, setTitle] = useState('');
  const [locationId, setLocationId] = useState('');
  const [locationName, setLocationName] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('19:00');
  const [durationHours, setDurationHours] = useState(12);
  const [shiftType, setShiftType] = useState<ShiftType>('diurno');
  const [value, setValue] = useState<string>('0');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('pendente');
  const [paidAt, setPaidAt] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setConfirmDelete(false);

    if (editingShift) {
      setTitle(editingShift.title);
      setLocationId(editingShift.locationId);
      setLocationName(editingShift.locationName);
      setDate(editingShift.date);
      setStartTime(editingShift.startTime);
      setEndTime(editingShift.endTime);
      setDurationHours(editingShift.durationHours);
      setShiftType(editingShift.shiftType);
      setValue(String(editingShift.value));
      setPaymentStatus(editingShift.paymentStatus);
      setPaidAt(editingShift.paidAt);
      setNotes(editingShift.notes);
    } else {
      const firstLoc = locations[0];
      setTitle('Plantão');
      setLocationId(firstLoc?.id ?? '');
      setLocationName(firstLoc?.name ?? '');
      setDate(initialDate || getTodayIso());
      setStartTime('07:00');
      setEndTime('19:00');
      setDurationHours(12);
      setShiftType('diurno');
      setValue(firstLoc ? String(firstLoc.default12hRate) : '0');
      setPaymentStatus('pendente');
      setPaidAt('');
      setNotes('');
    }
  }, [isOpen, editingShift, initialDate, locations]);

  if (!isOpen) return null;

  const isLockedCancelled = editingShift?.paymentStatus === 'cancelado';

  const handleTimeOrTypeChange = (
    nextStart: string,
    nextEnd: string,
    nextType: ShiftType
  ) => {
    setStartTime(nextStart);
    setEndTime(nextEnd);
    setShiftType(nextType);
    const calc = calculateDurationHours(nextStart, nextEnd, nextType);
    setDurationHours(calc);

    if (locationId && !editingShift) {
      const loc = locations.find((l) => l.id === locationId);
      if (loc) {
        if (nextType === '24h' || calc >= 20) {
          setValue(String(loc.default24hRate || loc.default12hRate * 2));
        } else {
          setValue(String(Math.round((calc / 12) * loc.default12hRate * 100) / 100));
        }
      }
    }
  };

  const handleSelectLocation = (selectedId: string) => {
    setLocationId(selectedId);
    const loc = locations.find((l) => l.id === selectedId);
    if (loc) {
      setLocationName(loc.name);
      if (durationHours >= 20 || shiftType === '24h') {
        setValue(String(loc.default24hRate || loc.default12hRate * 2));
      } else {
        setValue(String(Math.round((durationHours / 12) * loc.default12hRate * 100) / 100));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedCancelled) return;
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg('Informe o setor ou título do plantão.');
      return;
    }
    if (!locationName.trim()) {
      setErrorMsg('Informe o hospital ou local do plantão.');
      return;
    }
    if (!SCHEMA_LIMITS.DATE_PATTERN.test(date)) {
      setErrorMsg('Data inválida.');
      return;
    }
    const parsedVal = Number(value.replace(',', '.'));
    if (!Number.isFinite(parsedVal) || parsedVal < 0 || parsedVal > SCHEMA_LIMITS.MAX_VALUE) {
      setErrorMsg('Informe um valor financeiro válido.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave(
        {
          title: title.trim(),
          locationId,
          locationName: locationName.trim(),
          date,
          startTime,
          endTime,
          durationHours,
          shiftType,
          value: parsedVal,
          paymentStatus,
          paidAt: paymentStatus === 'pago' ? paidAt || getTodayIso() : '',
          notes: notes.trim(),
          source: editingShift?.source ?? 'manual',
        },
        editingShift?.id
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar plantão.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingShift || !onDelete) return;
    setIsSubmitting(true);
    try {
      await onDelete(editingShift.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir plantão.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shift-modal-title"
    >
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 id="shift-modal-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {editingShift ? 'Detalhes do Plantão' : 'Novo Plantão'}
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
          {isLockedCancelled && (
            <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
              Este plantão está marcado como cancelado e não pode mais ser editado (apenas excluído).
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Local / Hospital cadastrado
              </label>
              <select
                value={locationId}
                disabled={isLockedCancelled}
                onChange={(e) => handleSelectLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Outro / Digitar manualmente</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nome do Local / Hospital *
              </label>
              <input
                type="text"
                required
                disabled={isLockedCancelled}
                maxLength={SCHEMA_LIMITS.LOCATION_NAME_MAX}
                value={locationName}
                onChange={(e) => {
                  setLocationName(e.target.value);
                  if (locationId) {
                    const matched = locations.find((l) => l.id === locationId);
                    if (matched && matched.name !== e.target.value) {
                      setLocationId('');
                    }
                  }
                }}
                placeholder="Ex: Hospital Santa Casa"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Setor / Título do Plantão *
              </label>
              <input
                type="text"
                required
                disabled={isLockedCancelled}
                maxLength={SCHEMA_LIMITS.SHIFT_TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Pronto-Socorro, UTI Adulto"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tipo de Turno
              </label>
              <select
                value={shiftType}
                disabled={isLockedCancelled}
                onChange={(e) => {
                  const nextType = e.target.value as ShiftType;
                  if (nextType === 'diurno') {
                    handleTimeOrTypeChange('07:00', '19:00', nextType);
                  } else if (nextType === 'noturno') {
                    handleTimeOrTypeChange('19:00', '07:00', nextType);
                  } else if (nextType === '24h') {
                    handleTimeOrTypeChange('07:00', '07:00', nextType);
                  } else {
                    handleTimeOrTypeChange(startTime, endTime, nextType);
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {(Object.keys(SHIFT_TYPE_LABELS) as ShiftType[]).map((key) => (
                  <option key={key} value={key}>
                    {SHIFT_TYPE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Data *
              </label>
              <input
                type="date"
                required
                disabled={isLockedCancelled}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Início
              </label>
              <input
                type="time"
                required
                disabled={isLockedCancelled}
                value={startTime}
                onChange={(e) => handleTimeOrTypeChange(e.target.value, endTime, shiftType)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Término
              </label>
              <input
                type="time"
                required
                disabled={isLockedCancelled}
                value={endTime}
                onChange={(e) => handleTimeOrTypeChange(startTime, e.target.value, shiftType)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Duração (h)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="48"
                required
                disabled={isLockedCancelled}
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value) || 12)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Valor (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max={SCHEMA_LIMITS.MAX_VALUE}
                required
                disabled={isLockedCancelled}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Status Pagamento
              </label>
              <select
                value={paymentStatus}
                disabled={isLockedCancelled}
                onChange={(e) => {
                  const st = e.target.value as PaymentStatus;
                  setPaymentStatus(st);
                  if (st === 'pago' && !paidAt) {
                    setPaidAt(getTodayIso());
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {(Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {PAYMENT_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Data Recebimento
              </label>
              <input
                type="date"
                disabled={isLockedCancelled || paymentStatus !== 'pago'}
                value={paymentStatus === 'pago' ? paidAt : ''}
                onChange={(e) => setPaidAt(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Observações
            </label>
            <textarea
              rows={2}
              disabled={isLockedCancelled}
              maxLength={SCHEMA_LIMITS.SHIFT_NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anotações sobre repasse, troca de escala ou contato do escalista..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {editingShift && onDelete && (
                <>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleDelete}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 rounded-lg transition-colors cursor-pointer"
                    >
                      Confirmar Exclusão
                    </button>
                  )}
                </>
              )}

              {editingShift && !isLockedCancelled && paymentStatus === 'pendente' && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentStatus('pago');
                    setPaidAt(getTodayIso());
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Marcar como Pago
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              {!isLockedCancelled && (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Salvando...' : editingShift ? 'Salvar Alterações' : 'Adicionar Plantão'}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
