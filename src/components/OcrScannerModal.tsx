import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckSquare,
  FileImage,
  Loader2,
  ScanText,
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
    if (file.size > 8 * 1024 * 1024) {
      throw new Error('O arquivo PDF excede o limite de 8MB. Envie um arquivo menor ou uma foto.');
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
      const maxDim = 1500;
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

      let quality = 0.78;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      // If base64 payload is still above 1.2MB, step down quality slightly
      if (dataUrl.length > 1.2 * 1024 * 1024) {
        quality = 0.65;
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
  const [customJobName, setCustomJobName] = useState<string>('Coqbull');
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

  const effectiveJobName = activeJob?.name || customJobName.trim() || detectedLocation || 'Trabalho';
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
      if (mimeType !== 'application/pdf') {
        setPreviewUrl(dataUrl);
      } else {
        setPreviewUrl(null);
      }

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
        if (payload?.error) {
          throw new Error(payload.error);
        }
        if (res.status === 413) {
          throw new Error(
            'A foto da escala é muito pesada para o servidor. Tente tirar uma foto mais aproximada da sua seção.'
          );
        }
        if (res.status === 504 || res.status === 408) {
          throw new Error(
            'Tempo limite excedido ao analisar a escala. Tente novamente em alguns instantes.'
          );
        }
        if (res.status === 503) {
          throw new Error(
            'O serviço de IA está com alta demanda momentânea. Tente novamente em instantes.'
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
        if (!activeJob && (!customJobName || customJobName === 'Coqbull')) {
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ocr-modal-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#141922] border border-slate-200 dark:border-[#1F2733] rounded-t-[24px] sm:rounded-[20px] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1F2733] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#132D5E] text-[#60A5FA] flex items-center justify-center shrink-0">
              <ScanText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="ocr-modal-title"
                className="text-base font-bold text-slate-900 dark:text-[#F3F4F6] truncate"
              >
                {t.ocr.modalTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#9CA3AF] truncate">
                {t.ocr.searchingFor}{' '}
                <strong className="text-[#60A5FA]">{workerName || t.ocr.allWorkers}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 dark:text-[#9CA3AF] hover:bg-slate-100 dark:hover:bg-[#1C222D] cursor-pointer"
            aria-label={t.ocr.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Job + Month Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                {t.ocr.workplaceSelect}
              </label>
              <select
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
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
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9CA3AF] mb-1.5">
                {t.ocr.refMonthLabel}
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="month"
                  value={refMonth}
                  onChange={(e) => setRefMonth(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-[#1F2733] bg-slate-50 dark:bg-[#0B0E13] text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#2979FF]"
                />
              </div>
            </div>
          </div>

          {!activeJob && (
            <div className="grid grid-cols-3 gap-2.5 p-3.5 rounded-2xl bg-slate-100 dark:bg-[#1C222D] border border-slate-200 dark:border-[#1F2733]">
              <div className="col-span-3 sm:col-span-1">
                <label className="block text-[11px] text-slate-500 dark:text-[#9CA3AF] mb-1">
                  {t.ocr.customName}
                </label>
                <input
                  type="text"
                  value={customJobName}
                  onChange={(e) => setCustomJobName(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg bg-white dark:bg-[#0B0E13] border border-slate-200 dark:border-[#1F2733]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-[#9CA3AF] mb-1">
                  {t.ocr.customRate}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={customHourlyRate}
                  onChange={(e) => setCustomHourlyRate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono rounded-lg bg-white dark:bg-[#0B0E13] border border-slate-200 dark:border-[#1F2733]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-[#9CA3AF] mb-1">
                  {t.ocr.customBreak}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={customBreakMinutes}
                    onChange={(e) => setCustomBreakMinutes(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono rounded-lg bg-white dark:bg-[#0B0E13] border border-slate-200 dark:border-[#1F2733]"
                  />
                  <input
                    type="checkbox"
                    checked={customUnpaidBreak}
                    onChange={(e) => setCustomUnpaidBreak(e.target.checked)}
                    title={t.ocr.customUnpaid}
                    className="accent-[#2979FF] w-4 h-4 shrink-0"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Upload Zone */}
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
            className="w-full p-5 rounded-2xl border-2 border-dashed border-[#2979FF]/50 bg-[#132D5E]/20 hover:bg-[#132D5E]/35 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer disabled:opacity-60"
          >
            {isScanning ? (
              <>
                <Loader2 className="w-7 h-7 text-[#60A5FA] animate-spin" />
                <span className="text-sm font-semibold text-[#F3F4F6]">
                  {t.ocr.readingAi}
                </span>
                <span className="text-xs text-[#9CA3AF]">
                  {t.ocr.filteringFor.replace(
                    '{name}',
                    workerName ||
                      (lang === 'en'
                        ? 'all workers'
                        : lang === 'es'
                        ? 'todos los trabajadores'
                        : 'todos os colaboradores')
                  )}
                </span>
              </>
            ) : (
              <>
                <div className="w-10 h-10 rounded-xl bg-[#132D5E] text-[#60A5FA] flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <span className="text-sm font-semibold text-slate-900 dark:text-[#F3F4F6]">
                  {scannedShifts.length > 0 ? t.ocr.uploadAgain : t.ocr.uploadIdle}
                </span>
                <span className="text-xs text-slate-500 dark:text-[#9CA3AF]">
                  {t.ocr.uploadHelp}
                </span>
              </>
            )}
          </button>

          {previewUrl && (
            <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1F2733] bg-black/40 max-h-48 flex items-center justify-center">
              <img
                src={previewUrl}
                alt="Prévia da escala enviada"
                className="max-h-48 w-auto object-contain"
              />
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#3B181C] border border-[#F87171]/40 text-xs text-[#F87171] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="p-3.5 rounded-xl bg-[#3B2A0C] border border-[#FBBF24]/40 text-xs text-[#FBBF24] space-y-1">
              {warnings.map((w, idx) => (
                <p key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          {/* Review Scanned Shifts */}
          {scannedShifts.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileImage className="w-4 h-4 text-[#34D399]" />
                  <span className="text-xs font-bold text-slate-900 dark:text-[#F3F4F6]">
                    {t.ocr.shiftsFound.replace('{count}', String(scannedShifts.length))}
                    {detectedLocation ? ` · ${detectedLocation}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-xs font-semibold text-[#60A5FA] hover:underline cursor-pointer"
                >
                  {selectedCount === scannedShifts.length ? t.ocr.deselectAll : t.ocr.selectAll}
                </button>
              </div>

              <div className="space-y-2">
                {scannedShifts.map((row) => {
                  const shiftRate = activeJob ? getJobRateForDate(activeJob, row.date) : effectiveRate;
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
                  return (
                    <div
                      key={row.tempId}
                      className={`p-3 rounded-2xl border transition-colors space-y-2 ${
                        row.selected
                          ? 'bg-slate-50 dark:bg-[#1C222D] border-[#2979FF]/50'
                          : 'bg-slate-100/50 dark:bg-[#0B0E13] border-slate-200 dark:border-[#1F2733] opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => updateRow(row.tempId, { selected: !row.selected })}
                          className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-[#F3F4F6] cursor-pointer"
                        >
                          {row.selected ? (
                            <CheckSquare className="w-4 h-4 text-[#2979FF]" />
                          ) : (
                            <Square className="w-4 h-4 text-[#9CA3AF]" />
                          )}
                          <span>{t.ocr.includeShift}</span>
                          {isSun && typeof activeJob?.sundayRate === 'number' && activeJob.sundayRate > 0 && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#132D5E] text-[#60A5FA] border border-[#2979FF]/40">
                              {t.ocr.sundayRateBadge.replace('{rate}', formatMoney(activeJob.sundayRate, currency))}
                            </span>
                          )}
                        </button>

                        <div className="flex items-center gap-2">
                          {existingKeys.has(`${row.date}|${row.startTime}|${row.endTime}`) && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#132D5E] text-[#60A5FA]">
                              {t.ocr.alreadyExists}
                            </span>
                          )}
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#34D399]">
                            {formatDurationHM(preview.paidMinutes)} · {formatMoney(preview.totalPay, currency)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                              row.confidence === 'alta'
                                ? 'bg-[#0F3529] text-[#34D399]'
                                : row.confidence === 'media'
                                ? 'bg-[#3B2A0C] text-[#FBBF24]'
                                : 'bg-[#3B181C] text-[#F87171]'
                            }`}
                          >
                            {row.confidence}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        <input
                          type="date"
                          value={row.date}
                          onChange={(e) => updateRow(row.tempId, { date: e.target.value })}
                          className="px-2 py-1.5 text-xs font-mono rounded-lg bg-white dark:bg-[#0B0E13] border border-slate-200 dark:border-[#1F2733]"
                        />
                        <input
                          type="time"
                          value={row.startTime}
                          onChange={(e) => updateRow(row.tempId, { startTime: e.target.value })}
                          className="px-2 py-1.5 text-xs font-mono rounded-lg bg-white dark:bg-[#0B0E13] border border-slate-200 dark:border-[#1F2733]"
                        />
                        <input
                          type="time"
                          value={row.endTime}
                          onChange={(e) => updateRow(row.tempId, { endTime: e.target.value })}
                          className="px-2 py-1.5 text-xs font-mono rounded-lg bg-white dark:bg-[#0B0E13] border border-slate-200 dark:border-[#1F2733]"
                        />
                        <input
                          type="text"
                          value={row.notes}
                          placeholder={lang === 'en' ? 'Notes...' : lang === 'es' ? 'Observación...' : 'Observação...'}
                          onChange={(e) => updateRow(row.tempId, { notes: e.target.value })}
                          className="col-span-3 sm:col-span-1 px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-[#0B0E13] border border-slate-200 dark:border-[#1F2733]"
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
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#1F2733] flex items-center justify-between gap-3 shrink-0 bg-slate-50 dark:bg-[#0B0E13]">
          <span className="text-xs text-slate-500 dark:text-[#9CA3AF]">
            {scannedShifts.length > 0
              ? t.ocr.selectedForJob.replace('{count}', String(selectedCount)).replace('{job}', effectiveJobName)
              : (lang === 'en' ? 'Upload a photo to extract' : lang === 'es' ? 'Sube una foto para extraer' : 'Envie uma foto para extrair')}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-600 dark:text-[#9CA3AF] hover:bg-slate-200 dark:hover:bg-[#1C222D] rounded-xl cursor-pointer"
            >
              {t.ocr.close}
            </button>
            {scannedShifts.length > 0 && (
              <button
                type="button"
                disabled={isImporting || selectedCount === 0}
                onClick={handleImport}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#2979FF] hover:bg-[#1E66E5] text-white disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {isImporting ? t.ocr.alreadyImporting : t.ocr.importShiftsBtn.replace('{count}', String(selectedCount))}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
