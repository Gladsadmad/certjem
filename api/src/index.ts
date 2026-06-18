import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import path from 'path';
import { initDatabase } from './database';
import authRoutes from './routes/auth';
import certRoutes from './routes/certificates';
import machineRoutes from './routes/machines';
import bundleRoutes from './routes/bundles';
import logRoutes from './routes/logs';
import settingsRoutes from './routes/settings';
import aiRoutes from './routes/ai';
import scannerRoutes from './routes/scanner';
import { startRenewalService } from './services/renewal';
import { registerWsClients } from './broadcast';

const app = express();
const httpServer = createServer(app);

const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
registerWsClients(wss.clients as any);

wss.on('connection', (ws) => {
  ws.on('error', console.error);
});

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '10mb' }));

// ACME HTTP-01 challenge endpoint — must be publicly reachable on port 80
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
app.use('/.well-known/acme-challenge', express.static(path.join(DATA_DIR, 'challenges')));

app.use('/api/auth', authRoutes);
app.use('/api/certificates', certRoutes);
app.use('/api/machines', machineRoutes);
app.use('/api/bundles', bundleRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/scanner', scannerRoutes);

app.get('/api/health', (_req, res) => res.json({ ok: true, version: '1.0.0' }));

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3001;

async function start() {
  await initDatabase();
  startRenewalService();
  httpServer.listen(PORT, () => {
    console.log(`
  ╔═══════════════════════════════════╗
  ║       CertJem API v1.0.0          ║
  ║  Running on http://localhost:${PORT}  ║
  ╚═══════════════════════════════════╝
    `);
  });
}

start().catch(err => {
  console.error('Failed to start:', err);
  process.exit(1);
});
