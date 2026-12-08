import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { OcrValidationError, processScheduleOcr } from './api/_ocrSchedule';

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

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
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
