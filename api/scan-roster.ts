import type { IncomingMessage, ServerResponse } from 'http';
import { OcrRequestPayload, OcrValidationError, processScheduleOcr } from './_ocrSchedule';

export const config = {
  maxDuration: 60,
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

async function readJsonBody(req: VercelRequest): Promise<OcrRequestPayload> {
  if (req.body && typeof req.body === 'object') {
    return req.body as OcrRequestPayload;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body) as OcrRequestPayload;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as OcrRequestPayload) : {};
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

export default async function handler(req: VercelRequest, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  try {
    const body = await readJsonBody(req);
    const result = await processScheduleOcr(body);
    return sendJson(res, 200, result);
  } catch (error) {
    if (error instanceof OcrValidationError) {
      console.warn(`Scan roster handled (${error.statusCode}): ${error.message}`);
      return sendJson(res, error.statusCode, { error: error.message });
    }
    console.error('Vercel scan-roster error:', error);
    const message =
      error instanceof Error ? error.message : 'Erro inesperado ao processar OCR da escala.';
    return sendJson(res, 500, { error: message });
  }
}
