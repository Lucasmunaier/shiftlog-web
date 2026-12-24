import type { IncomingMessage, ServerResponse } from 'http';
import { OcrRequestPayload, OcrValidationError } from './_ocrSchedule';
import { processPayslipOcr } from './_ocrPayslip';

export const config = {
  maxDuration: 60,
};

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status?: (statusCode: number) => VercelResponse;
  json?: (data: unknown) => void;
}

async function readJsonBody(req: VercelRequest): Promise<OcrRequestPayload> {
  if (req.body && typeof req.body === 'object') {
    return req.body as OcrRequestPayload;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as OcrRequestPayload;
    } catch {
      return {};
    }
  }
  if (Buffer.isBuffer(req.body)) {
    try {
      return JSON.parse(req.body.toString('utf8')) as OcrRequestPayload;
    } catch {
      return {};
    }
  }

  // If stream is already finished or not readable, avoid hanging
  if (req.readableEnded || (req as unknown as { complete?: boolean }).complete || !req.readable) {
    return {};
  }

  return new Promise<OcrRequestPayload>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const timeout = setTimeout(() => {
      resolve({});
    }, 2000);

    req.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });

    req.on('end', () => {
      clearTimeout(timeout);
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? (JSON.parse(raw) as OcrRequestPayload) : {});
      } catch (err) {
        reject(new OcrValidationError('Corpo da requisição JSON inválido.', 400));
      }
    });

    req.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

function sendJson(res: VercelResponse, statusCode: number, data: unknown): void {
  if (typeof res.status === 'function') {
    const chain = res.status(statusCode);
    if (chain && typeof chain.json === 'function') {
      chain.json(data);
      return;
    }
  }
  if (!res.headersSent) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
  }
  res.end(JSON.stringify(data));
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }

  try {
    const body = await readJsonBody(req);
    const result = await processPayslipOcr(body);
    return sendJson(res, 200, result);
  } catch (error) {
    if (error instanceof OcrValidationError) {
      console.warn(`Payslip OCR handled (${error.statusCode}): ${error.message}`);
      return sendJson(res, error.statusCode, { error: error.message });
    }
    console.error('Vercel scan-payslip error:', error);
    const message =
      error instanceof Error ? error.message : 'Erro inesperado ao processar OCR do payslip.';
    return sendJson(res, 500, { error: message });
  }
}
