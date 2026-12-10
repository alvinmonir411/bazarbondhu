import type { NextApiRequest, NextApiResponse } from 'next';
import express from 'express';
import { initDatabase } from '../../../server/db';
import { createApiRouter } from '../../../server/routes';

export const config = {
  api: {
    bodyParser: false,
    externalResolver: true,
  },
};

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

let dbReady: Promise<unknown> | null = null;

app.use(async (_req, _res, next) => {
  try {
    if (!dbReady) {
      dbReady = initDatabase().catch((err) => {
        dbReady = null;
        throw err;
      });
    }
    await dbReady;
    next();
  } catch (err) {
    next(err);
  }
});

app.use('/api', createApiRouter());

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Receipt file exceeds maximum allowed size of 5 MB.' });
  }
  if (err instanceof SyntaxError) {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  res.status(500).json({ error: 'Internal server error.' });
});

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  return app(req as unknown as express.Request, res as unknown as express.Response);
}
