import { GoogleGenAI, Type } from '@google/genai';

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
  workerName?: unknown;
  referenceMonth?: unknown;
  defaultLocation?: unknown;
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
  const { fileData, mimeType, workerName, referenceMonth, defaultLocation } = body ?? {};

  if (typeof fileData !== 'string' || !fileData.trim()) {
    throw new OcrValidationError('Imagem ou PDF da escala não enviado.', 400);
  }

  if (typeof mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new OcrValidationError(
      'Formato não suportado. Envie uma foto (PNG, JPG, WEBP) ou PDF.',
      400
    );
  }

  const targetWorker = typeof workerName === 'string' ? workerName.trim() : '';
  const currentYearMonth =
    typeof referenceMonth === 'string' && /^\d{4}-\d{2}$/.test(referenceMonth)
      ? referenceMonth
      : new Date().toISOString().slice(0, 7);

  const filterRule = targetWorker
    ? `FILTRO OBRIGATÓRIO DE FUNCIONÁRIO:
Procure EXCLUSIVAMENTE pela linha ou seção correspondente ao trabalhador "${targetWorker}" (tolerando diferenças de maiúsculas/minúsculas, acentos, primeiro nome ou sobrenome abreviado).
- IGNORE completamente todos os outros funcionários da tabela.
- Se "${targetWorker}" não aparecer na escala, retorne shifts: [] e adicione um aviso claro em warnings.`
    : `Extraia todos os turnos ativos identificados na escala, preenchendo o nome do colaborador em notes quando visível.`;

  const locationHint =
    typeof defaultLocation === 'string' && defaultLocation.trim()
      ? `Se o nome do restaurante/empresa não aparecer no cabeçalho da folha, use "${defaultLocation.trim()}".`
      : `Extraia o nome do restaurante/empresa exibido no cabeçalho da folha (ex: "COQBULL"); se não houver, retorne vazio.`;

  const promptText = `Você é um especialista em OCR e leitura estruturada de escalas de trabalho (restaurantes, hospitalidade, bares, varejo e saúde na Irlanda e no mundo).

Analise a imagem/PDF anexada da escala e extraia os turnos em JSON estrito.

${filterRule}

Regras obrigatórias de extração:
1. **Ignorar folgas e ausências**: IGNORE completamente qualquer dia marcado como "OFF", "DAY OFF", "HOL", "HOLS", "SICK", "AL", "-", vazio ou com "0" horas.
2. **Datas (YYYY-MM-DD)**:
   - Leia as datas reais do cabeçalho das colunas (ex: "7-Nov-26" -> "2026-11-07", "Mon 14/12" -> "${currentYearMonth.slice(0, 4)}-12-14").
   - Se a escala mostrar apenas o dia do mês (ex: "05", "12"), use o mês/ano de referência "${currentYearMonth}".
3. **Horários (formato 24h HH:mm)**:
   - Converta formatos abreviados como "17-23" -> startTime: "17:00", endTime: "23:00".
   - Converta "17-24" ou "12-24" ou "24:00" -> endTime: "00:00".
   - Converta formatos 12h (ex: "9am - 5:30pm" -> "09:00" e "17:30", "5pm - close" -> "17:00" e "23:30" com aviso em notes).
4. **Local**: ${locationHint}
5. **Observações (notes)**: Inclua seção/função da escala quando houver (ex: "Prep chef", "KP'S SECTION", "Floor") se relevante.
6. **Confiança (confidence)**: "alta", "media" ou "baixa".`;

  const base64Clean = fileData.includes(',') ? fileData.split(',')[1] : fileData;
  const ai = getGeminiClient();

  let response;
  const modelsToTry = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  let lastError: unknown = null;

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
              description: 'Nome do restaurante ou empresa detectado no cabeçalho.',
            },
            detectedMonth: {
              type: Type.STRING,
              description: 'Mês/ano detectado na folha em YYYY-MM.',
            },
            warnings: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Avisos sobre células borradas, horários estimados ou nome não encontrado.',
            },
            shifts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING, description: 'Data no formato YYYY-MM-DD' },
                  startTime: { type: Type.STRING, description: 'Hora de início 24h HH:mm' },
                  endTime: {
                    type: Type.STRING,
                    description: 'Hora de término 24h HH:mm (use 00:00 para meia-noite)',
                  },
                  notes: { type: Type.STRING, description: 'Seção, função ou observação' },
                  confidence: { type: Type.STRING, description: 'alta, media ou baixa' },
                },
                required: ['date', 'startTime', 'endTime', 'confidence'],
              },
            },
          },
          required: ['shifts', 'warnings'],
        },
      };

      const callPromise = ai.models.generateContent({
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

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('TIMEOUT_ATTEMPT')), 8500)
      );

      response = await Promise.race([callPromise, timeoutPromise]);
      if (response && response.text) {
        break;
      }
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`OCR model attempt with ${modelName} failed (${msg}).`);
      if (i < modelsToTry.length - 1) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
    }
  }

  if (!response || !response.text) {
    const errorMsg = lastError instanceof Error ? lastError.message : String(lastError ?? '');
    if (errorMsg.includes('TIMEOUT_ATTEMPT')) {
      throw new OcrValidationError(
        'A leitura da imagem demorou mais que o esperado. Envie uma foto mais aproximada ou corte a imagem apenas na sua seção.',
        504
      );
    }
    if (errorMsg.includes('503') || errorMsg.includes('UNAVAILABLE')) {
      throw new OcrValidationError(
        'O serviço de IA está com alta demanda momentânea. Tente novamente em alguns segundos.',
        503
      );
    }
    throw new OcrValidationError(
      'Não foi possível extrair os turnos da imagem. Verifique a nitidez da foto ou corte na sua linha.',
      502
    );
  }

  const rawText = (response.text ?? '').trim();
  let cleanJson = rawText;
  if (cleanJson.startsWith('```')) {
    cleanJson = cleanJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(cleanJson);
  } catch {
    const match = cleanJson.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        parsed = JSON.parse(match[0]);
      } catch {
        parsed = { shifts: [], warnings: [] };
      }
    } else {
      parsed = { shifts: [], warnings: [] };
    }
  }

  const normalizedShifts = Array.isArray(parsed.shifts)
    ? parsed.shifts.map((item: Record<string, unknown>) => {
        const rawDate = String(item.date ?? '').trim();
        const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
          ? rawDate
          : `${currentYearMonth}-01`;
        const safeStart = normalizeTime(item.startTime, '09:00');
        const safeEnd = normalizeTime(item.endTime, '17:30');
        return {
          date: safeDate,
          startTime: safeStart,
          endTime: safeEnd,
          notes: String(item.notes ?? '').slice(0, 300),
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
