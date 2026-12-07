import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no ambiente do servidor.');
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

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'shiftlog-web' });
  });

  app.post('/api/ocr/schedule', async (req, res) => {
    try {
      const {
        fileData,
        mimeType,
        referenceMonth,
        filterName,
        defaultLocation,
        default12hRate,
        default24hRate,
      } = req.body ?? {};

      if (typeof fileData !== 'string' || !fileData.trim()) {
        return res.status(400).json({ error: 'Arquivo não enviado para leitura OCR.' });
      }

      if (typeof mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(mimeType)) {
        return res.status(400).json({
          error: 'Formato não suportado. Envie uma imagem (PNG, JPG, WEBP) ou PDF.',
        });
      }

      // Strip data URL prefix if accidentally included
      const base64Clean = fileData.includes(',') ? fileData.split(',')[1] : fileData;

      const ai = getGeminiClient();

      const currentYearMonth =
        typeof referenceMonth === 'string' && /^\d{4}-\d{2}$/.test(referenceMonth)
          ? referenceMonth
          : new Date().toISOString().slice(0, 7);

      const filterInstruction =
        typeof filterName === 'string' && filterName.trim()
          ? `FOCO NO PROFISSIONAL: A escala pode conter vários profissionais. Extraia EXCLUSIVAMENTE os plantões atribuídos a "${filterName.trim()}" (ou variações próximas desse nome/iniciais). Se não encontrar esse nome, retorne lista vazia e explique em warnings.`
          : `Se houver múltiplos profissionais na escala, extraia todos os plantões identificados, preenchendo o campo professionalName quando visível.`;

      const locationHint =
        typeof defaultLocation === 'string' && defaultLocation.trim()
          ? `Se o nome do hospital/local não estiver explícito no documento, utilize "${defaultLocation.trim()}".`
          : `Identifique o nome do hospital, clínica ou instituição no cabeçalho; se ausente, use "Escala Importada".`;

      const rate12h = Number(default12hRate) > 0 ? Number(default12hRate) : 0;
      const rate24h = Number(default24hRate) > 0 ? Number(default24hRate) : 0;

      const promptText = `Você é um especialista em OCR e interpretação de escalas de plantões médicos, enfermagem e equipes operacionais no Brasil.

Analise cuidadosamente o documento/imagem anexado e extraia TODOS os plantões encontrados de forma estruturada.

Regras de extração:
1. Datas: Converta sempre para o formato YYYY-MM-DD. Se o documento mostrar apenas o dia (ex: 05, 12, 18) ou dia/mês sem ano, use o mês/ano de referência "${currentYearMonth}" (ou o mês/ano exibido no cabeçalho do documento, se houver).
2. Horários: Converta para o formato 24h HH:MM (ex: "07:00", "19:00"). Padrões comuns:
   - SD / Manhã / Dia / D: tipicamente "07:00" às "19:00" (12h, tipo "diurno") ou "07:00" às "13:00" (6h) se indicado.
   - SN / Noite / N: tipicamente "19:00" às "07:00" (12h, tipo "noturno").
   - 24h / P24 / D+N: "07:00" às "07:00" (24h, tipo "24h").
   - Sobreaviso / S.A. / SA: tipo "sobreaviso".
3. durationHours: Calcule a duração numérica em horas (ex: 6, 12, 24).
4. title: Setor, ala ou descrição do plantão (ex: "Pronto-Socorro", "UTI Adulto", "Centro Cirúrgico", "Plantão Clínico").
5. locationName: ${locationHint}
6. ${filterInstruction}
7. Valor estimado (value): Se houver valor financeiro explícito na escala para o plantão, use-o. Caso contrário:
   - Se durationHours >= 20 e ${rate24h} > 0, use ${rate24h}.
   - Se ${rate12h} > 0, calcule proporcionalmente: Math.round((durationHours / 12) * ${rate12h}).
   - Caso contrário use 0.
8. confidence: "alta" se data, horário e atribuição estão nítidos; "media" se algum detalhe precisou ser inferido; "baixa" se texto estiver borrado ou ambíguo.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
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
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedLocation: {
                type: Type.STRING,
                description: 'Nome do hospital ou unidade detectado no cabeçalho.',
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
                    startTime: { type: Type.STRING, description: 'Hora início HH:MM' },
                    endTime: { type: Type.STRING, description: 'Hora fim HH:MM' },
                    durationHours: { type: Type.NUMBER, description: 'Duração em horas (1 a 48)' },
                    title: { type: Type.STRING, description: 'Setor ou título do plantão' },
                    locationName: { type: Type.STRING, description: 'Hospital ou local' },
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
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'O serviço de OCR retornou uma resposta vazia.' });
      }

      const parsed = JSON.parse(rawText);
      const validTypes = new Set(['diurno', 'noturno', '24h', 'sobreaviso', 'extra']);

      const normalizedShifts = Array.isArray(parsed.shifts)
        ? parsed.shifts.map((item: Record<string, unknown>) => {
            const rawDate = String(item.date ?? '').trim();
            const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
              ? rawDate
              : `${currentYearMonth}-01`;
            const rawStart = String(item.startTime ?? '07:00').trim();
            const safeStart = /^\d{2}:\d{2}$/.test(rawStart) ? rawStart : '07:00';
            const rawEnd = String(item.endTime ?? '19:00').trim();
            const safeEnd = /^\d{2}:\d{2}$/.test(rawEnd) ? rawEnd : '19:00';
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
                String(item.locationName ?? parsed.detectedLocation ?? defaultLocation ?? 'Escala Importada').slice(
                  0,
                  120
                ) || 'Escala Importada',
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

      return res.json({
        detectedLocation: String(parsed.detectedLocation ?? ''),
        detectedMonth: String(parsed.detectedMonth ?? currentYearMonth),
        warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String) : [],
        shifts: normalizedShifts,
      });
    } catch (error) {
      console.error('OCR schedule error:', error);
      const message =
        error instanceof Error ? error.message : 'Erro inesperado ao processar OCR da escala.';
      return res.status(500).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ShiftLog Web server running at http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
