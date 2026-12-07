import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  ScanText,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Location,
  OcrExtractedShift,
  OcrScheduleResponse,
  SHIFT_TYPE_LABELS,
  ShiftInput,
  ShiftType,
} from '../types/shiftlog';
import { calculateDurationHours, formatBRL } from '../lib/dateUtils';

interface OcrScannerViewProps {
  locations: Location[];
  defaultMonth: string; // YYYY-MM
  onImportShifts: (inputs: ShiftInput[]) => Promise<number>;
  onNavigateToCalendar: () => void;
}

async function compressImageIfNeeded(
  dataUrl: string,
  mimeType: string
): Promise<{ dataUrl: string; mimeType: string }> {
  if (!mimeType.startsWith('image/')) {
    return { dataUrl, mimeType };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 2000;
      let { width, height } = img;
      if (width <= maxDim && height <= maxDim && dataUrl.length < 2_500_000) {
        resolve({ dataUrl, mimeType });
        return;
      }

      const ratio = Math.min(maxDim / width, maxDim / height, 1);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl, mimeType });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/jpeg', 0.86);
      resolve({ dataUrl: compressed, mimeType: 'image/jpeg' });
    };
    img.onerror = () => resolve({ dataUrl, mimeType });
    img.src = dataUrl;
  });
}

export function OcrScannerView({
  locations,
  defaultMonth,
  onImportShifts,
  onNavigateToCalendar,
}: OcrScannerViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [base64Data, setBase64Data] = useState<string | null>(null);
  const [effectiveMimeType, setEffectiveMimeType] = useState<string>('');

  const [referenceMonth, setReferenceMonth] = useState(defaultMonth);
  const [filterName, setFilterName] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [customLocationName, setCustomLocationName] = useState('');
  const [hourlyRate, setHourlyRate] = useState('0');
  const [default12hRate, setDefault12hRate] = useState('0');
  const [default24hRate, setDefault24hRate] = useState('0');

  const [isScanning, setIsScanning] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [extractedShifts, setExtractedShifts] = useState<OcrExtractedShift[]>([]);
  const [importSuccessCount, setImportSuccessCount] = useState<number | null>(null);

  const handleFileSelected = (file: File | undefined) => {
    if (!file) return;
    setOcrError(null);
    setImportSuccessCount(null);

    const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'];
    if (!validTypes.includes(file.type)) {
      setOcrError('Formato inválido. Envie uma imagem (PNG, JPG, WEBP) ou arquivo PDF.');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setOcrError('Arquivo muito grande. O limite máximo é 15 MB.');
      return;
    }

    setSelectedFile(file);
    setExtractedShifts([]);
    setWarnings([]);

    const reader = new FileReader();
    reader.onload = async () => {
      const rawUrl = String(reader.result ?? '');
      const { dataUrl, mimeType } = await compressImageIfNeeded(rawUrl, file.type);
      setPreviewUrl(file.type.startsWith('image/') ? dataUrl : null);
      setBase64Data(dataUrl);
      setEffectiveMimeType(mimeType);
    };
    reader.readAsDataURL(file);
  };

  const handleLocationSelect = (locId: string) => {
    setSelectedLocationId(locId);
    const loc = locations.find((l) => l.id === locId);
    if (loc) {
      setCustomLocationName(loc.name);
      setDefault12hRate(String(loc.default12hRate));
      setDefault24hRate(String(loc.default24hRate));
    }
  };

  const handleRunOcr = async () => {
    if (!selectedFile || !base64Data) {
      setOcrError('Selecione ou arraste uma imagem ou PDF da escala primeiro.');
      return;
    }

    setIsScanning(true);
    setOcrError(null);
    setImportSuccessCount(null);

    try {
      const response = await fetch('/api/ocr/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileData: base64Data,
          mimeType: effectiveMimeType || selectedFile.type,
          referenceMonth,
          filterName: filterName.trim(),
          defaultLocation: customLocationName.trim(),
          hourlyRate: Number(hourlyRate) || 0,
          default12hRate: Number(default12hRate) || 0,
          default24hRate: Number(default24hRate) || 0,
        }),
      });

      const rawText = await response.text();
      let data: Partial<OcrScheduleResponse> & { error?: string } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error(
            'Endpoint /api/ocr/schedule não encontrado (404). Verifique se o deploy mais recente com a pasta api/ e vercel.json foi publicado.'
          );
        }
        if (response.status === 413) {
          throw new Error(
            'O arquivo enviado excedeu o limite de tamanho do servidor (413). Tente uma imagem mais leve ou recorte a tabela.'
          );
        }
        throw new Error(data.error || `Falha ao processar escala com OCR (HTTP ${response.status}).`);
      }

      setWarnings(data.warnings ?? []);

      const mapped: OcrExtractedShift[] = (data.shifts ?? []).map((s, index) => ({
        ...s,
        tempId: `ocr-${Date.now()}-${index}`,
        selected: true,
      }));
      setExtractedShifts(mapped);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Erro inesperado durante o OCR.');
    } finally {
      setIsScanning(false);
    }
  };

  const updateRow = (tempId: string, patch: Partial<OcrExtractedShift>) => {
    setExtractedShifts((prev) =>
      prev.map((row) => {
        if (row.tempId !== tempId) return row;
        const next = { ...row, ...patch };
        if (patch.startTime !== undefined || patch.endTime !== undefined || patch.shiftType !== undefined) {
          next.durationHours = calculateDurationHours(next.startTime, next.endTime, next.shiftType);
        }
        return next;
      })
    );
  };

  const removeRow = (tempId: string) => {
    setExtractedShifts((prev) => prev.filter((r) => r.tempId !== tempId));
  };

  const addEmptyRow = () => {
    const dur = 12;
    const hRate = Number(hourlyRate) || 0;
    const r12 = Number(default12hRate) || 0;
    const defaultVal = hRate > 0 ? dur * hRate : r12;
    setExtractedShifts((prev) => [
      ...prev,
      {
        tempId: `ocr-manual-${Date.now()}`,
        selected: true,
        date: `${referenceMonth}-01`,
        startTime: '07:00',
        endTime: '19:00',
        durationHours: dur,
        title: 'Turno',
        locationName: customLocationName.trim() || 'Local',
        shiftType: 'diurno',
        value: defaultVal,
        professionalName: filterName.trim(),
        notes: '',
        confidence: 'alta',
      },
    ]);
  };

  const selectedCount = useMemo(
    () => extractedShifts.filter((s) => s.selected).length,
    [extractedShifts]
  );

  const selectedTotalValue = useMemo(
    () =>
      extractedShifts
        .filter((s) => s.selected)
        .reduce((acc, s) => acc + (Number(s.value) || 0), 0),
    [extractedShifts]
  );

  const selectedTotalHours = useMemo(
    () =>
      extractedShifts
        .filter((s) => s.selected)
        .reduce((acc, s) => acc + (Number(s.durationHours) || 0), 0),
    [extractedShifts]
  );

  const handleImportSelected = async () => {
    const chosen = extractedShifts.filter((s) => s.selected);
    if (chosen.length === 0) return;

    setIsImporting(true);
    setOcrError(null);
    try {
      const inputs: ShiftInput[] = chosen.map((row) => {
        const matchedLoc = locations.find(
          (l) => l.name.trim().toLowerCase() === row.locationName.trim().toLowerCase()
        );
        return {
          title: row.title || 'Plantão',
          locationId: matchedLoc?.id ?? '',
          locationName: row.locationName || 'Escala Importada',
          date: row.date,
          startTime: row.startTime,
          endTime: row.endTime,
          durationHours: Number(row.durationHours) || 12,
          shiftType: row.shiftType,
          value: Number(row.value) || 0,
          paymentStatus: 'pendente',
          paidAt: '',
          notes: [row.professionalName ? `Profissional: ${row.professionalName}` : '', row.notes]
            .filter(Boolean)
            .join(' · '),
          source: 'ocr',
        };
      });

      const count = await onImportShifts(inputs);
      setImportSuccessCount(count);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Erro ao importar plantões.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Configuration & Upload Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Leitura Inteligente de Escala (OCR)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Envie foto, print ou PDF da escala (hospitalar, operacional ou semanal) para extrair datas, horários e horas.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunOcr}
            disabled={!selectedFile || isScanning}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isScanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analisando Escala...
              </>
            ) : (
              <>
                <ScanText className="w-4 h-4" />
                Extrair Plantões via OCR
              </>
            )}
          </button>
        </div>

        {/* Parameters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Mês de Referência
            </label>
            <input
              type="month"
              value={referenceMonth}
              onChange={(e) => setReferenceMonth(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Filtrar Profissional (opcional)
            </label>
            <input
              type="text"
              value={filterName}
              onChange={(e) => setFilterName(e.target.value)}
              placeholder="Ex: LUCAS / Dr. João"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Local Cadastrado (opcional)
            </label>
            <select
              value={selectedLocationId}
              onChange={(e) => handleLocationSelect(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">Detectar do documento</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Valor / Hora (R$)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Valor Padrão 12h (R$)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={default12hRate}
              onChange={(e) => setDefault12hRate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
              value={default24hRate}
              onChange={(e) => setDefault24hRate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {/* Upload Dropzone + File Preview */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFileSelected(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 rounded-xl p-6 text-center cursor-pointer transition-colors bg-slate-50/60 dark:bg-slate-950/50"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />
          {!selectedFile ? (
            <div className="flex flex-col items-center gap-2 py-4">
              <Upload className="w-8 h-8 text-blue-600 dark:text-blue-400" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Clique para enviar ou arraste a escala aqui
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Suporta fotos (PNG, JPG, WEBP) e documentos PDF até 15 MB
              </p>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-left">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Pré-visualização da escala"
                  className="w-24 h-24 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="w-16 h-16 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center">
                  <FileText className="w-7 h-7 text-blue-600 dark:text-blue-400" />
                </div>
              )}
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                  {(selectedFile.size / 1024).toFixed(1)} KB · Clique para trocar arquivo
                </p>
              </div>
            </div>
          )}
        </div>

        {ocrError && (
          <div
            role="alert"
            className="p-3.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{ocrError}</span>
          </div>
        )}

        {importSuccessCount !== null && (
          <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-emerald-800 dark:text-emerald-300 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {importSuccessCount} plantões importados com sucesso para o seu calendário!
              </span>
            </div>
            <button
              type="button"
              onClick={onNavigateToCalendar}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors cursor-pointer"
            >
              Ver no Calendário
            </button>
          </div>
        )}
      </section>

      {/* Warnings if any */}
      {warnings.length > 0 && (
        <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-200 space-y-1">
          <p className="font-semibold">Observações da leitura OCR:</p>
          <ul className="list-disc list-inside space-y-0.5">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Extracted Shifts Review Table */}
      {extractedShifts.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Revisão dos Plantões Extraídos ({selectedCount} selecionados)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {selectedTotalHours.toFixed(1)}h selecionadas · Total: {formatBRL(selectedTotalValue)} · Edite qualquer campo antes de importar
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addEmptyRow}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Linha Manual
              </button>
              <button
                type="button"
                disabled={selectedCount === 0 || isImporting}
                onClick={handleImportSelected}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isImporting
                  ? 'Importando...'
                  : `Importar ${selectedCount} Plantões para o Calendário`}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-2.5 px-3 w-10">
                    <input
                      type="checkbox"
                      aria-label="Selecionar todos"
                      checked={selectedCount === extractedShifts.length && extractedShifts.length > 0}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setExtractedShifts((prev) => prev.map((r) => ({ ...r, selected: checked })));
                      }}
                    />
                  </th>
                  <th className="py-2.5 px-3">Data</th>
                  <th className="py-2.5 px-3">Início</th>
                  <th className="py-2.5 px-3">Fim</th>
                  <th className="py-2.5 px-3">Horas</th>
                  <th className="py-2.5 px-3">Local</th>
                  <th className="py-2.5 px-3">Setor / Título</th>
                  <th className="py-2.5 px-3">Profissional</th>
                  <th className="py-2.5 px-3">Tipo</th>
                  <th className="py-2.5 px-3">Valor (R$)</th>
                  <th className="py-2.5 px-3">Confiança</th>
                  <th className="py-2.5 px-3 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {extractedShifts.map((row) => (
                  <tr
                    key={row.tempId}
                    className={
                      row.selected
                        ? 'bg-white dark:bg-slate-900'
                        : 'bg-slate-50/70 dark:bg-slate-950/60 opacity-60'
                    }
                  >
                    <td className="py-2 px-3">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) => updateRow(row.tempId, { selected: e.target.checked })}
                        aria-label={`Selecionar plantão de ${row.date}`}
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="date"
                        value={row.date}
                        onChange={(e) => updateRow(row.tempId, { date: e.target.value })}
                        className="px-2 py-1 font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="time"
                        value={row.startTime}
                        onChange={(e) => updateRow(row.tempId, { startTime: e.target.value })}
                        className="px-2 py-1 font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="time"
                        value={row.endTime}
                        onChange={(e) => updateRow(row.tempId, { endTime: e.target.value })}
                        className="px-2 py-1 font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        max="48"
                        value={row.durationHours}
                        onChange={(e) =>
                          updateRow(row.tempId, { durationHours: Number(e.target.value) || 12 })
                        }
                        className="w-16 px-2 py-1 font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        value={row.locationName}
                        onChange={(e) => updateRow(row.tempId, { locationName: e.target.value })}
                        className="w-32 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        value={row.title}
                        onChange={(e) => updateRow(row.tempId, { title: e.target.value })}
                        className="w-32 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        value={row.professionalName}
                        onChange={(e) => updateRow(row.tempId, { professionalName: e.target.value })}
                        className="w-28 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <select
                        value={row.shiftType}
                        onChange={(e) =>
                          updateRow(row.tempId, { shiftType: e.target.value as ShiftType })
                        }
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      >
                        {(Object.keys(SHIFT_TYPE_LABELS) as ShiftType[]).map((t) => (
                          <option key={t} value={t}>
                            {SHIFT_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={row.value}
                        onChange={(e) =>
                          updateRow(row.tempId, { value: Number(e.target.value) || 0 })
                        }
                        className="w-24 px-2 py-1 font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap font-medium">
                      <span
                        className={
                          row.confidence === 'alta'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : row.confidence === 'media'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {row.confidence === 'alta'
                          ? 'Alta'
                          : row.confidence === 'media'
                            ? 'Média'
                            : 'Baixa'}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeRow(row.tempId)}
                        className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        aria-label="Remover linha"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
