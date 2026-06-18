import { Router } from 'express';
import { db, getSetting, setSetting } from '../database';
import { requireAuth } from '../middleware/auth';

const router = Router();

const ALLOWED_KEYS = [
  'acme_directory', 'acme_email', 'renewal_days_before',
  'notifications_enabled', 'smtp_host', 'smtp_port',
  'smtp_user', 'smtp_from', 'anthropic_api_key',
];

router.get('/', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const settings: Record<string, string> = {};
  for (const row of rows) {
    // Never expose secrets in GET
    if (row.key === 'smtp_pass' || row.key === 'anthropic_api_key') {
      settings[row.key] = row.value ? '••••••••' : '';
    } else {
      settings[row.key] = row.value;
    }
  }
  res.json(settings);
});

router.patch('/', requireAuth, (req, res) => {
  const updates = req.body as Record<string, string>;
  const secretKeys = ['smtp_pass', 'anthropic_api_key'];
  for (const [key, value] of Object.entries(updates)) {
    if ([...ALLOWED_KEYS, ...secretKeys].includes(key)) {
      // Skip if it's a masked placeholder (user didn't change it)
      if (secretKeys.includes(key) && value === '••••••••') continue;
      setSetting(key, value);
    }
  }
  res.json({ ok: true });
});

export default router;
