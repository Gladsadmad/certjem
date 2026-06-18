import { Router } from 'express';
import { db } from '../database';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit as string || '100', 10), 500);
  const certId = req.query.cert_id;
  const logs = certId
    ? db.prepare('SELECT * FROM renewal_logs WHERE certificate_id = ? ORDER BY created_at DESC LIMIT ?').all(certId, limit)
    : db.prepare('SELECT * FROM renewal_logs ORDER BY created_at DESC LIMIT ?').all(limit);
  res.json(logs);
});

router.get('/stats', requireAuth, (_req, res) => {
  const total = (db.prepare('SELECT COUNT(*) as n FROM certificates').get() as any).n;
  const valid = (db.prepare("SELECT COUNT(*) as n FROM certificates WHERE status = 'valid'").get() as any).n;
  const expiring = (db.prepare("SELECT COUNT(*) as n FROM certificates WHERE status = 'expiring'").get() as any).n;
  const expired = (db.prepare("SELECT COUNT(*) as n FROM certificates WHERE status = 'expired'").get() as any).n;
  const errors = (db.prepare("SELECT COUNT(*) as n FROM certificates WHERE status = 'error'").get() as any).n;
  const machines = (db.prepare("SELECT COUNT(*) as n FROM machines").get() as any).n;
  const activeMachines = (db.prepare("SELECT COUNT(*) as n FROM machines WHERE last_seen_at >= datetime('now', '-1 hour')").get() as any).n;
  const recentRenewals = (db.prepare("SELECT COUNT(*) as n FROM renewal_logs WHERE event_type = 'provisioning_success' AND created_at >= datetime('now', '-7 days')").get() as any).n;
  res.json({ total, valid, expiring, expired, errors, machines, activeMachines, recentRenewals });
});

export default router;
