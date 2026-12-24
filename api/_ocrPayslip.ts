import { GoogleGenAI, Type } from '@google/genai';
import { ALLOWED_MIME_TYPES, OcrRequestPayload, OcrValidationError } from './_ocrSchedule';

/**
 * OCR de foto/print de payslip irlandês (ex.: Laser/Thesaurus).
 * Reusa o mesmo padrão da rota de escalas (Gemini), com prompt e
 * schema próprios. Retorna apenas os campos do período (Employee TP);
 * o PAYE pode ser negativo (reembolso de tax credits).
 */
export async function processPayslipOcr(body: OcrRequestPayload) {
  const { fileData, mimeType } = body ?? {};

  if (typeof fileData !== 'string' || !fileData.trim()) {
    throw new OcrValidationError('Foto do payslip não enviada.', 400);
  }
  if (typeof mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new OcrValidationError(
      'Formato não suportado. Envie uma foto (PNG, JPG, WEBP).',
      400
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new OcrValidationError('GEMINI_API_KEY não configurada no ambiente do servidor.', 500);
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const promptText = `Você é um especialista em leitura de payslips (contracheques) irlandeses, formato Laser/Thesaurus e similares.

Extraia em JSON estrito SOMENTE os valores do período atual (coluna "Employee TP" / "This Period"), NUNCA os acumulados do ano (TY / Year to Date):
- periodWeek: número da semana do ano no campo "Period" (inteiro 1-53), ou null.
- payDate: data do campo "Date" em YYYY-MM-DD, ou null.
- gross: "Gross Pay" (número), ou null.
- paye: desconto PAYE do período. PODE SER NEGATIVO (reembolso de tax credits) — preserve o sinal. Ou null.
- usc: desconto USC do período, ou null.
- prsi: desconto PRSI do período, ou null.
- net: "NETT PAY" / "Net Pay", ou null.
- basicHours: Units da linha "Basic" em Payments, ou null.
- sundayHours: Units da linha "Sunday" (não "Sunday Premium"), ou null.
Não invente valores: campo ilegível ou ausente = null.`;

  const base64Clean = fileData.includes(',') ? fileData.split(',')[1] : fileData;
  const modelsToTry = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  let response;
  let lastError: unknown = null;

  const numOrNull = { type: Type.NUMBER, nullable: true };
  for (let i = 0; i < modelsToTry.length; i++) {
    try {
      const callPromise = ai.models.generateContent({
        model: modelsToTry[i],
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
                data: base64Clean,
              },
            },
            { text: promptText },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              periodWeek: { type: Type.INTEGER, nullable: true },
              payDate: { type: Type.STRING, nullable: true },
              gross: numOrNull,
              paye: numOrNull,
              usc: numOrNull,
              prsi: numOrNull,
              net: numOrNull,
              basicHours: numOrNull,
              sundayHours: numOrNull,
            },
          },
        },
      });
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('TIMEOUT_ATTEMPT')), 8500)
      );
      response = await Promise.race([callPromise, timeoutPromise]);
      if (response && response.text) break;
    } catch (err) {
      lastError = err;
      if (i < modelsToTry.length - 1) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }

  if (!response || !response.text) {
    const errorMsg = lastError instanceof Error ? lastError.message : String(lastError ?? '');
    if (errorMsg.includes('TIMEOUT_ATTEMPT')) {
      throw new OcrValidationError(
        'A leitura da foto demorou mais que o esperado. Tente uma foto mais aproximada.',
        504
      );
    }
    throw new OcrValidationError(
      'Não foi possível ler o payslip da foto. Verifique a nitidez ou preencha manualmente.',
      502
    );
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(response.text.trim());
  } catch {
    const match = response.text.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        parsed = JSON.parse(match[0]);
      } catch {
        parsed = {};
      }
    }
  }

  const num = (v: unknown): number | undefined =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.round(v * 100) / 100
      : undefined;
  const periodWeek =
    typeof parsed.periodWeek === 'number' &&
    parsed.periodWeek >= 1 &&
    parsed.periodWeek <= 53
      ? Math.round(parsed.periodWeek)
      : undefined;
  const payDate =
    typeof parsed.payDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.payDate)
      ? parsed.payDate
      : undefined;

  return {
    periodWeek,
    payDateIso: payDate,
    gross: num(parsed.gross),
    paye: num(parsed.paye),
    usc: num(parsed.usc),
    prsi: num(parsed.prsi),
    net: num(parsed.net),
    basicHours: num(parsed.basicHours),
    sundayHours: num(parsed.sundayHours),
  };
}
