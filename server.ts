import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { OcrValidationError, processScheduleOcr } from './api/_ocrSchedule';
import { processPayslipOcr } from './api/_ocrPayslip';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'shiftlog-web' });
  });

  const handleScanRoster = async (req: express.Request, res: express.Response) => {
    try {
      const result = await processScheduleOcr(req.body ?? {});
      return res.json(result);
    } catch (error) {
      if (error instanceof OcrValidationError) {
        console.warn(`OCR roster handled (${error.statusCode}): ${error.message}`);
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error('OCR roster error:', error);
      const message =
        error instanceof Error ? error.message : 'Erro inesperado ao processar OCR da escala.';
      return res.status(500).json({ error: message });
    }
  };

  app.post('/api/scan-roster', handleScanRoster);
  app.post('/api/ocr/schedule', handleScanRoster);

  const handleScanPayslip = async (req: express.Request, res: express.Response) => {
    try {
      const result = await processPayslipOcr(req.body ?? {});
      return res.json(result);
    } catch (error) {
      if (error instanceof OcrValidationError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error('OCR payslip error:', error);
      const message =
        error instanceof Error ? error.message : 'Erro inesperado ao processar OCR do payslip.';
      return res.status(500).json({ error: message });
    }
  };

  app.post('/api/scan-payslip', handleScanPayslip);
  app.post('/api/ocr/payslip', handleScanPayslip);

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== "undefined") {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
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
    console.log(`ShiftLog server running at http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
