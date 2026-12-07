import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

export const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

export interface OcrRequestPayload {
  fileData?: unknown;
  mimeType?: unknown;
  referenceMonth?: unknown;
  filterName?: unknown;
  defaultLocation?: unknown;
  hourlyRate?: unknown;
  default12hRate?: unknown;
  default24hRate?: unknown;
}

export class OcrValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new OcrValidationError('GEMINI_API_KEY não configurada no ambiente do servidor.', 500);
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeTime(raw: unknown, fallback: string): string {
  const str = String(raw ?? '').trim();
  if (str === '24:00' || str === '24') return '00:00';
  const hhmm = str.match(/^(\d{1,2}):(\d{2})$/);
  if (hhmm) {
    const h = Number(hhmm[1]);
    const m = Number(hhmm[2]);
    if (h === 24 && m === 0) return '00:00';
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  const hourOnly = str.match(/^(\d{1,2})$/);
  if (hourOnly) {
    const h = Number(hourOnly[1]);
    if (h === 24) return '00:00';
    if (h >= 0 && h <= 23) return `${String(h).padStart(2, '0')}:00`;
  }
  return fallback;
}

export async function processScheduleOcr(body: OcrRequestPayload) {
  const {
    fileData,
    mimeType,
    referenceMonth,
    filterName,
    defaultLocation,
    hourlyRate,
    default12hRate,
    default24hRate,
  } = body ?? {};

  if (typeof fileData !== 'string' || !fileData.trim()) {
    throw new OcrValidationError('Arquivo não enviado para leitura OCR.', 400);
  }

  if (typeof mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new OcrValidationError(
      'Formato não suportado. Envie uma imagem (PNG, JPG, WEBP) ou PDF.',
      400
    );
  }

  const base64Clean = fileData.includes(',') ? fileData.split(',')[1] : fileData;
  const ai = getGeminiClient();

  const currentYearMonth =
    typeof referenceMonth === 'string' && /^\d{4}-\d{2}$/.test(referenceMonth)
      ? referenceMonth
      : new Date().toISOString().slice(0, 7);

  const filterInstruction =
    typeof filterName === 'string' && filterName.trim()
      ? `FOCO NO PROFISSIONAL: A escala contém vários nomes/linhas. Extraia EXCLUSIVAMENTE os turnos atribuídos a "${filterName.trim()}" (correspondência aproximada, ignorando maiúsculas/minúsculas). IGNORE todos os outros colaboradores e IGNORE dias marcados como "OFF" ou "0" horas. Se não encontrar esse nome, retorne lista vazia e explique em warnings.`
      : `Se houver múltiplos profissionais na escala, extraia todos os turnos ativos (ignorando células "OFF", folga ou "0" horas), preenchendo o campo professionalName quando visível.`;

  const locationHint =
    typeof defaultLocation === 'string' && defaultLocation.trim()
      ? `Se o nome da empresa/hospital/estabelecimento não estiver explícito no documento, utilize "${defaultLocation.trim()}".`
      : `Identifique o nome do estabelecimento, restaurante, empresa ou hospital no canto superior ou cabeçalho (ex: "COQBULL"); se ausente, use "Escala Importada".`;

  const rateHour = Number(hourlyRate) > 0 ? Number(hourlyRate) : 0;
  const rate12h = Number(default12hRate) > 0 ? Number(default12hRate) : 0;
  const rate24h = Number(default24hRate) > 0 ? Number(default24hRate) : 0;

  const promptText = `Você é um especialista em OCR e leitura estruturada de planilhas e escalas de trabalho/plantão (médicas, operacionais, restaurantes, eventos).

Analise cuidadosamente a imagem/PDF anexada e extraia TODOS os turnos/plantões ativos encontrados.

Regras rigorosas de leitura:
1. **Planilhas semanais/mensais em grade**:
   - Observe o cabeçalho das colunas (ex.: "Monday 7-Nov-26", "Tuesday 8-Nov-26", etc.). Converta datas como "7-Nov-26" para "2026-11-07" (formato YYYY-MM-DD). Se só houver o dia (ex: 05, 12) sem mês/ano, use "${currentYearMonth}".
   - Se houver linhas de seção (ex: "Prep chef", "KP'S SECTION", "UTI Adulto"), use o nome da seção correspondente como \`title\` (ou "Turno - [Seção]").
   - IGNORE completamente células marcadas como "OFF", "FOLGA", "-", vazio ou com "0" horas.
2. **Horários e Duração**:
   - Converta formatos abreviados como "17-23" → startTime: "17:00", endTime: "23:00".
   - IMPORTANTE: Se o término for "24" ou "24:00" (ex: "17-24", "12-24"), converta endTime para "00:00" e calcule corretamente durationHours (17-24 = 7 horas, 12-24 = 12 horas).
   - Padrões hospitalares: SD/Dia ("07:00"–"19:00", diurno), SN/Noite ("19:00"–"07:00", noturno), 24h ("07:00"–"07:00", 24h), Sobreaviso (sobreaviso).
   - Se a planilha mostrar uma coluna com a quantidade de horas ao lado do horário (ex: "17-23 | 6", "12-24 | 12", "11-18 | 7"), use esse número exato em \`durationHours\`.
3. **Classificação (\`shiftType\`)**:
   - Deve ser um de: "diurno", "noturno", "24h", "sobreaviso", "extra".
   - Se durationHours >= 20, use "24h". Se iniciar às 18:00 ou depois, use "noturno". Caso contrário use "diurno".
4. **Local (\`locationName\`)**: ${locationHint}
5. **Filtro**: ${filterInstruction}
6. **Valor (\`value\`)**:
   - Se houver valor explícito na planilha, use-o.
   - Senão, se ${rateHour} > 0, calcule: Math.round(durationHours * ${rateHour} * 100) / 100.
   - Senão, se durationHours >= 20 e ${rate24h} > 0, use ${rate24h}.
   - Senão, se ${rate12h} > 0, calcule proporcionalmente: Math.round((durationHours / 12) * ${rate12h} * 100) / 100.
   - Senão use 0.
7. **Confiança (\`confidence\`)**: "alta", "media" ou "baixa".`;

  let response;
  const modelsToTry = ['gemini-4-hydrogen', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  for (let i = 0; i < modelsToTry.length; i++) {
    const modelName = modelsToTry[i];
    try {
      const config: Record<string, unknown> = {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedLocation: {
              type: Type.STRING,
              description: 'Nome da empresa, hospital ou unidade detectado no cabeçalho.',
            },
            detectedMonth: {
              type: Type.STRING,
              description: 'Mês/ano detectado na escala no formato YYYY-MM.',
            },
            warnings: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Avisos sobre trechos ilegíveis, ambiguidades ou observações.',
            },
            shifts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING, description: 'Data no formato YYYY-MM-DD' },
                  startTime: { type: Type.STRING, description: 'Hora início HH:MM (00:00 a 23:59)' },
                  endTime: { type: Type.STRING, description: 'Hora fim HH:MM (use 00:00 para meia-noite)' },
                  durationHours: { type: Type.NUMBER, description: 'Duração em horas (1 a 48)' },
                  title: { type: Type.STRING, description: 'Setor, função ou título do turno/plantão' },
                  locationName: { type: Type.STRING, description: 'Estabelecimento, hospital ou local' },
                  shiftType: {
                    type: Type.STRING,
                    description: 'Um de: diurno, noturno, 24h, sobreaviso, extra',
                  },
                  value: { type: Type.NUMBER, description: 'Valor em reais (BRL)' },
                  professionalName: { type: Type.STRING, description: 'Nome do profissional se listado' },
                  notes: { type: Type.STRING, description: 'Observações extras' },
                  confidence: { type: Type.STRING, description: 'alta, media ou baixa' },
                },
                required: [
                  'date',
                  'startTime',
                  'endTime',
                  'durationHours',
                  'title',
                  'locationName',
                  'shiftType',
                  'value',
                  'confidence',
                ],
              },
            },
          },
          required: ['shifts', 'warnings'],
        },
      };

      if (modelName === 'gemini-4-hydrogen') {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.MEDIUM };
      }

      response = await ai.models.generateContent({
        model: modelName,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
                data: base64Clean,
              },
            },
            {
              text: promptText,
            },
          ],
        },
        config,
      });
      break;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429');
      if (isTransient && i < modelsToTry.length - 1) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
        throw new OcrValidationError(
          'O serviço de OCR está com alta demanda no momento. Tente novamente em alguns segundos.',
          503
        );
      }
      throw err;
    }
  }

  if (!response) {
    throw new OcrValidationError('Não foi possível obter resposta do serviço de OCR.', 503);
  }

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new OcrValidationError('O serviço de OCR retornou uma resposta vazia.', 502);
  }

  const parsed = JSON.parse(rawText);
  const validTypes = new Set(['diurno', 'noturno', '24h', 'sobreaviso', 'extra']);

  const normalizedShifts = Array.isArray(parsed.shifts)
    ? parsed.shifts.map((item: Record<string, unknown>) => {
        const rawDate = String(item.date ?? '').trim();
        const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
          ? rawDate
          : `${currentYearMonth}-01`;
        const safeStart = normalizeTime(item.startTime, '07:00');
        const safeEnd = normalizeTime(item.endTime, '19:00');
        const rawDur = Number(item.durationHours);
        const safeDur = Number.isFinite(rawDur) && rawDur > 0 && rawDur <= 48 ? rawDur : 12;
        const rawType = String(item.shiftType ?? 'diurno').toLowerCase();
        const safeType = validTypes.has(rawType) ? rawType : 'diurno';
        const rawVal = Number(item.value);
        const safeVal = Number.isFinite(rawVal) && rawVal >= 0 ? rawVal : 0;

        return {
          date: safeDate,
          startTime: safeStart,
          endTime: safeEnd,
          durationHours: safeDur,
          title: String(item.title ?? 'Plantão').slice(0, 120) || 'Plantão',
          locationName:
            String(
              item.locationName ?? parsed.detectedLocation ?? defaultLocation ?? 'Escala Importada'
            ).slice(0, 120) || 'Escala Importada',
          shiftType: safeType,
          value: safeVal,
          professionalName: String(item.professionalName ?? '').slice(0, 100),
          notes: String(item.notes ?? '').slice(0, 500),
          confidence: ['alta', 'media', 'baixa'].includes(String(item.confidence))
            ? String(item.confidence)
            : 'media',
        };
      })
    : [];

  return {
    detectedLocation: String(parsed.detectedLocation ?? ''),
    detectedMonth: String(parsed.detectedMonth ?? currentYearMonth),
    warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String) : [],
    shifts: normalizedShifts,
  };
}
