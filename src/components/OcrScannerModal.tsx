import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Loader2,
  Square,
  Upload,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  JOB_COLORS,
  Job,
  LanguageCode,
  OcrScannedShift,
  ScanRosterResponse,
  Shift,
  ShiftInput,
} from '../types/shiftlog';
import {
  computeShiftMetrics,
  formatDurationHM,
  formatMoney,
  getJobInitials,
  getJobRateForDate,
  isSunday,
} from '../lib/dateUtils';
import { getTranslations } from '../lib/i18n';

interface OcrScannerModalProps {
  isOpen: boolean;
  workerName: string;
  jobs: Job[];
  existingShifts?: Shift[];
  defaultJobId?: string;
  referenceMonth: string;
  currency: CurrencyCode;
  lang?: LanguageCode;
  onClose: () => void;
  onImportShifts: (inputs: ShiftInput[]) => Promise<number>;
}

async function compressImageIfNeeded(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  if (file.type === 'application/pdf') {
    if (file.size > 3.5 * 1024 * 1024) {
      throw new Error(
        'O arquivo PDF excede o limite de 3.5MB. Envie uma foto da escala ou um PDF menor.'
      );
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Falha ao ler arquivo PDF.'));
      reader.readAsDataURL(file);
    });
    return { dataUrl, mimeType: 'application/pdf' };
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1200;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Falha ao processar imagem no navegador.'));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      let quality = 0.74;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length > 750 * 1024) {
        quality = 0.60;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      if (dataUrl.length > 750 * 1024) {
        quality = 0.48;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      resolve({ dataUrl, mimeType: 'image/jpeg' });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível carregar a imagem selecionada.'));
    };
    img.src = objectUrl;
  });
}

export function OcrScannerModal({
  isOpen,
  workerName,
  jobs,
  existingShifts = [],
  defaultJobId,
  referenceMonth,
  currency,
  lang = 'pt',
  onClose,
  onImportShifts,
}: OcrScannerModalProps) {
  const t = getTranslations(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string>(defaultJobId || jobs[0]?.id || '');
  const [customJobName, setCustomJobName] = useState<string>('');
  const [customHourlyRate, setCustomHourlyRate] = useState<string>('14.15');
  const [customBreakMinutes, setCustomBreakMinutes] = useState<string>('30');
  const [customUnpaidBreak, setCustomUnpaidBreak] = useState<boolean>(true);
  const [refMonth, setRefMonth] = useState<string>(referenceMonth);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [detectedLocation, setDetectedLocation] = useState<string>('');
  const [scannedShifts, setScannedShifts] = useState<OcrScannedShift[]>([]);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSelectedJobId(defaultJobId || jobs[0]?.id || '');
      setRefMonth(referenceMonth);
      setPreviewUrl(null);
      setErrorMsg(null);
      setWarnings([]);
      setDetectedLocation('');
      setScannedShifts([]);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, defaultJobId, jobs, referenceMonth]);

  useEffect(() => {
    if (isOpen && !selectedJobId && (defaultJobId || jobs[0]?.id)) {
      setSelectedJobId(defaultJobId || jobs[0]?.id || '');
    }
  }, [isOpen, selectedJobId, defaultJobId, jobs]);

  const existingKeys = useMemo(() => {
    const set = new Set<string>();
    for (const s of existingShifts) {
      set.add(`${s.date}|${s.startTime}|${s.endTime}`);
    }
    return set;
  }, [existingShifts]);

  const activeJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) ?? null,
    [jobs, selectedJobId]
  );

  const effectiveJobName = activeJob?.name || customJobName.trim() || detectedLocation || t.tabs.jobs;
  const effectiveInitials = activeJob?.initials || getJobInitials(effectiveJobName);
  const effectiveColor = activeJob?.color || JOB_COLORS[0];
  const effectiveRate = activeJob
    ? activeJob.hourlyRate
    : Math.max(0, Number(customHourlyRate.replace(',', '.')) || 0);
  const effectiveBreak = activeJob
    ? activeJob.defaultBreakMinutes
    : Math.max(0, Math.round(Number(customBreakMinutes) || 0));
  const effectiveUnpaid = activeJob ? activeJob.unpaidBreak : customUnpaidBreak;

  const selectedCount = useMemo(
    () => scannedShifts.filter((s) => s.selected).length,
    [scannedShifts]
  );

  if (!isOpen) return null;

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setWarnings([]);
    setScannedShifts([]);
    setDetectedLocation('');
    setIsScanning(true);

    try {
      const { dataUrl, mimeType } = await compressImageIfNeeded(file);
      setPreviewUrl(mimeType !== 'application/pdf' ? dataUrl : null);

      const res = await fetch('/api/scan-roster', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileData: dataUrl,
          mimeType,
          workerName: workerName.trim(),
          referenceMonth: refMonth,
          defaultLocation: activeJob?.name || customJobName.trim() || '',
        }),
      });

      const rawText = await res.text();
      let payload: (ScanRosterResponse & { error?: string }) | null = null;
      try {
        payload = rawText ? (JSON.parse(rawText) as ScanRosterResponse & { error?: string }) : null;
      } catch {
        // Not valid JSON
      }

      if (!res.ok) {
        if (payload?.error) throw new Error(payload.error);
        if (res.status === 413) {
          throw new Error(
            'A foto da escala é muito pesada para o servidor. Tente tirar uma foto mais aproximada da sua seção.'
          );
        }
        if (res.status === 504 || res.status === 408) {
          throw new Error(
            'Tempo limite excedido ao analisar a escala. Tente novamente em alguns instantes com uma foto aproximada.'
          );
        }
        if (res.status === 503) {
          throw new Error(
            'O serviço está com alta demanda momentânea. Tente novamente em instantes.'
          );
        }
        if (res.status === 500 && rawText.includes('FUNCTION_INVOCATION_FAILED')) {
          throw new Error(
            'O servidor demorou para processar a escala. Tente reenviar uma foto mais aproximada.'
          );
        }
        const snippet = rawText ? rawText.slice(0, 150) : '';
        throw new Error(`Erro ${res.status} no servidor: ${snippet || 'Falha ao processar escala.'}`);
      }

      if (!payload) {
        throw new Error('O servidor retornou uma resposta vazia ou inválida. Tente novamente.');
      }

      if (payload.detectedLocation) {
        setDetectedLocation(payload.detectedLocation);
        if (!activeJob && !customJobName) {
          setCustomJobName(payload.detectedLocation);
        }
        const matched = jobs.find(
          (j) =>
            j.name.toLowerCase().includes(payload.detectedLocation.toLowerCase()) ||
            payload.detectedLocation.toLowerCase().includes(j.name.toLowerCase())
        );
        if (matched && !selectedJobId) {
          setSelectedJobId(matched.id);
        }
      }

      setWarnings(Array.isArray(payload.warnings) ? payload.warnings : []);
      const rows: OcrScannedShift[] = (payload.shifts || []).map((s, idx) => {
        const isDuplicate = existingKeys.has(`${s.date}|${s.startTime}|${s.endTime}`);
        return {
          tempId: `${idx}-${s.date}-${s.startTime}`,
          selected: !isDuplicate,
          date: s.date,
          startTime: s.startTime,
          endTime: s.endTime,
          notes: s.notes || '',
          confidence: s.confidence || 'media',
        };
      });
      setScannedShifts(rows);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar imagem da escala.');
    } finally {
      setIsScanning(false);
    }
  };

  const toggleSelectAll = () => {
    const allSelected = scannedShifts.every((s) => s.selected);
    setScannedShifts((prev) => prev.map((s) => ({ ...s, selected: !allSelected })));
  };

  const updateRow = (tempId: string, patch: Partial<OcrScannedShift>) => {
    setScannedShifts((prev) =>
      prev.map((row) => (row.tempId === tempId ? { ...row, ...patch } : row))
    );
  };

  const handleImport = async () => {
    const chosen = scannedShifts.filter((s) => s.selected);
    if (chosen.length === 0) return;

    setIsImporting(true);
    setErrorMsg(null);
    try {
      const inputs: ShiftInput[] = chosen.map((row) => {
        const shiftRate = activeJob ? getJobRateForDate(activeJob, row.date) : effectiveRate;
        const metrics = computeShiftMetrics({
          date: row.date,
          startTime: row.startTime,
          endTime: row.endTime,
          breakMinutes: effectiveBreak,
          unpaidBreak: effectiveUnpaid,
          hourlyRate: shiftRate,
          tips: 0,
        });
        return {
          jobId: activeJob?.id || '',
          jobName: effectiveJobName,
          jobInitials: effectiveInitials,
          jobColor: effectiveColor,
          date: row.date,
          startTime: row.startTime,
          endTime: row.endTime,
          startMillis: metrics.startMillis,
          endMillis: metrics.endMillis,
          breakMinutes: effectiveBreak,
          unpaidBreak: effectiveUnpaid,
          hourlyRate: shiftRate,
          tips: 0,
          rawMinutes: metrics.rawMinutes,
          paidMinutes: metrics.paidMinutes,
          basePay: metrics.basePay,
          totalPay: metrics.totalPay,
          notes: row.notes,
          source: 'ocr',
        };
      });

      await onImportShifts(inputs);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao importar turnos.');
    } finally {
      setIsImporting(false);
    }
  };

  const confidenceLabel = (c: OcrScannedShift['confidence']) =>
    c === 'alta'
      ? t.ocr.confidenceHigh
      : c === 'media'
      ? t.ocr.confidenceMed
      : t.ocr.confidenceLow;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ocr-modal-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="ocr-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100 truncate"
            >
              {t.ocr.modalTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {t.ocr.searchingFor}{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {workerName || t.ocr.allWorkers}
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.ocr.close}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ocr-job-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.ocr.workplaceSelect}
              </label>
              <select
                id="ocr-job-select"
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              >
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name} ({formatMoney(j.hourlyRate, currency)}/h · {j.defaultBreakMinutes}m)
                  </option>
                ))}
                <option value="">{t.ocr.manualOption}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="ocr-month-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {t.ocr.refMonthLabel}
              </label>
              <input
                id="ocr-month-input"
                type="month"
                value={refMonth}
                onChange={(e) => setRefMonth(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 dark:focus:ring-sky-400"
              />
            </div>
          </div>

          {!activeJob && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.ocr.customName}
                </label>
                <input
                  type="text"
                  value={customJobName}
                  onChange={(e) => setCustomJobName(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.ocr.customRate}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={customHourlyRate}
                  onChange={(e) => setCustomHourlyRate(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-sm font-mono rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.ocr.customBreak}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={customBreakMinutes}
                    onChange={(e) => setCustomBreakMinutes(e.target.value)}
                    className="w-full min-h-[40px] px-3 text-sm font-mono rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="checkbox"
                    checked={customUnpaidBreak}
                    onChange={(e) => setCustomUnpaidBreak(e.target.checked)}
                    title={t.ocr.customUnpaid}
                    aria-label={t.ocr.customUnpaid}
                    className="accent-sky-700 w-4 h-4 shrink-0"
                  />
                </div>
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              void handleFileSelected(f);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            disabled={isScanning}
            onClick={() => fileInputRef.current?.click()}
            className="w-full p-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 hover:border-sky-600 dark:hover:border-sky-400 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer disabled:opacity-60"
          >
            {isScanning ? (
              <>
                <Loader2 className="w-6 h-6 text-sky-700 dark:text-sky-400 animate-spin" />
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.ocr.readingAi}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {t.ocr.filteringFor.replace('{name}', workerName || t.ocr.allWorkers)}
                </span>
              </>
            ) : (
              <>
                <Upload className="w-6 h-6 text-sky-700 dark:text-sky-400" />
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {scannedShifts.length > 0 ? t.ocr.uploadAgain : t.ocr.uploadIdle}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {t.ocr.uploadHelp}
                </span>
              </>
            )}
          </button>

          {previewUrl && (
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 max-h-48 flex items-center justify-center">
              <img
                src={previewUrl}
                alt={t.ocr.modalTitle}
                className="max-h-48 w-auto object-contain"
              />
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 space-y-1">
              {warnings.map((w, idx) => (
                <p key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-500" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          {/* Review Scanned Shifts */}
          {scannedShifts.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {t.ocr.shiftsFound.replace('{count}', String(scannedShifts.length))}
                  {detectedLocation ? ` · ${detectedLocation}` : ''}
                </span>
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  {selectedCount === scannedShifts.length ? t.ocr.deselectAll : t.ocr.selectAll}
                </button>
              </div>

              <div className="space-y-2">
                {scannedShifts.map((row) => {
                  const shiftRate = activeJob
                    ? getJobRateForDate(activeJob, row.date)
                    : effectiveRate;
                  const preview = computeShiftMetrics({
                    date: row.date,
                    startTime: row.startTime,
                    endTime: row.endTime,
                    breakMinutes: effectiveBreak,
                    unpaidBreak: effectiveUnpaid,
                    hourlyRate: shiftRate,
                    tips: 0,
                  });
                  const isSun = isSunday(row.date);
                  const isDup = existingKeys.has(`${row.date}|${row.startTime}|${row.endTime}`);

                  return (
                    <div
                      key={row.tempId}
                      className={`p-3.5 rounded-xl border transition-colors space-y-2.5 ${
                        row.selected
                          ? 'bg-white dark:bg-slate-900 border-sky-600/50 dark:border-sky-400/50'
                          : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 opacity-60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => updateRow(row.tempId, { selected: !row.selected })}
                          className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
                        >
                          {row.selected ? (
                            <CheckSquare className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" />
                          )}
                          <span>{t.ocr.includeShift}</span>
                          {isSun &&
                            typeof activeJob?.sundayRate === 'number' &&
                            activeJob.sundayRate > 0 && (
                              <span className="text-[11px] font-mono text-sky-700 dark:text-sky-400">
                                ·{' '}
                                {t.ocr.sundayRateBadge.replace(
                                  '{rate}',
                                  formatMoney(activeJob.sundayRate, currency)
                                )}
                              </span>
                            )}
                          {isDup && (
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              · {t.ocr.alreadyExists}
                            </span>
                          )}
                        </button>

                        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {formatDurationHM(preview.paidMinutes)} ·{' '}
                          <strong className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            {formatMoney(preview.totalPay, currency)}
                          </strong>{' '}
                          · <span className="font-sans">{confidenceLabel(row.confidence)}</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        <input
                          type="date"
                          value={row.date}
                          onChange={(e) => updateRow(row.tempId, { date: e.target.value })}
                          className="min-h-[38px] px-2 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                        />
                        <input
                          type="time"
                          value={row.startTime}
                          onChange={(e) => updateRow(row.tempId, { startTime: e.target.value })}
                          className="min-h-[38px] px-2 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                        />
                        <input
                          type="time"
                          value={row.endTime}
                          onChange={(e) => updateRow(row.tempId, { endTime: e.target.value })}
                          className="min-h-[38px] px-2 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                        />
                        <input
                          type="text"
                          value={row.notes}
                          placeholder={t.ocr.notesPlaceholder}
                          onChange={(e) => updateRow(row.tempId, { notes: e.target.value })}
                          className="col-span-3 sm:col-span-1 min-h-[38px] px-2.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {scannedShifts.length > 0
              ? t.ocr.selectedForJob
                  .replace('{count}', String(selectedCount))
                  .replace('{job}', effectiveJobName)
              : t.ocr.uploadHintFooter}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {t.ocr.close}
            </button>
            {scannedShifts.length > 0 && (
              <button
                type="button"
                disabled={isImporting || selectedCount === 0}
                onClick={handleImport}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {isImporting
                    ? t.ocr.alreadyImporting
                    : t.ocr.importShiftsBtn.replace('{count}', String(selectedCount))}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
