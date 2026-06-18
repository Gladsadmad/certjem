import { Router } from 'express';
import { db } from '../database';
import { requireAuth } from '../middleware/auth';
import type { CaBundle } from '../types';

const router = Router();

router.get('/', requireAuth, (_req, res) => {
  res.json(db.prepare('SELECT * FROM ca_bundles ORDER BY created_at DESC').all());
});

router.post('/', requireAuth, (req, res) => {
  const { name, description, bundle_pem } = req.body;
  if (!name || !bundle_pem) {
    res.status(400).json({ error: 'name and bundle_pem required' });
    return;
  }
  const result = db.prepare(
    'INSERT INTO ca_bundles (name, description, bundle_pem) VALUES (?, ?, ?)'
  ).run(name, description ?? null, bundle_pem);
  res.status(201).json(db.prepare('SELECT * FROM ca_bundles WHERE id = ?').get(result.lastInsertRowid));
});

router.patch('/:id', requireAuth, (req, res) => {
  const bundle = db.prepare('SELECT * FROM ca_bundles WHERE id = ?').get(req.params.id) as CaBundle | undefined;
  if (!bundle) { res.status(404).json({ error: 'Not found' }); return; }
  const { name, description, bundle_pem, is_active } = req.body;
  db.prepare(`
    UPDATE ca_bundles SET
      name = COALESCE(?, name),
      description = COALESCE(?, description),
      bundle_pem = COALESCE(?, bundle_pem),
      is_active = COALESCE(?, is_active),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(name ?? null, description ?? null, bundle_pem ?? null, is_active !== undefined ? (is_active ? 1 : 0) : null, bundle.id);
  res.json(db.prepare('SELECT * FROM ca_bundles WHERE id = ?').get(bundle.id));
});

router.delete('/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM ca_bundles WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Assign bundle to machine(s)
router.post('/:id/assign', requireAuth, (req, res) => {
  const { machine_ids }: { machine_ids: number[] } = req.body;
  const insert = db.prepare(
    'INSERT OR IGNORE INTO machine_ca_bundles (machine_id, ca_bundle_id) VALUES (?, ?)'
  );
  for (const mid of machine_ids) insert.run(mid, req.params.id);
  res.json({ ok: true });
});

export default router;
