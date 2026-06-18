import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, addLog } from '../database';
import { requireAuth, requireMachine } from '../middleware/auth';
import type { Machine } from '../types';

const router = Router();

// List all machines (admin)
router.get('/', requireAuth, (_req, res) => {
  const machines = db.prepare(`
    SELECT m.*,
      (SELECT COUNT(*) FROM machine_certificates mc WHERE mc.machine_id = m.id) as cert_count,
      (SELECT COUNT(*) FROM machine_certificates mc WHERE mc.machine_id = m.id AND mc.status = 'installed') as installed_count
    FROM machines m ORDER BY m.created_at DESC
  `).all();
  res.json(machines);
});

// Get single machine (admin)
router.get('/:id', requireAuth, (req, res) => {
  const machine = db.prepare('SELECT * FROM machines WHERE id = ?').get(req.params.id);
  if (!machine) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(machine);
});

// Create machine (admin generates API key)
router.post('/', requireAuth, (req, res) => {
  const { name } = req.body;
  if (!name) { res.status(400).json({ error: 'name required' }); return; }
  const apiKey = `cjm_${uuidv4().replace(/-/g, '')}`;
  const result = db.prepare('INSERT INTO machines (name, api_key) VALUES (?, ?)').run(name, apiKey);
  const machine = db.prepare('SELECT * FROM machines WHERE id = ?').get(result.lastInsertRowid) as Machine;
  addLog(null, 'machine_created', `Machine "${name}" registered`);
  res.status(201).json(machine);
});

// Delete machine (admin)
router.delete('/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM machines WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Machine self-registration / heartbeat
router.post('/register', requireMachine, (req, res) => {
  const { hostname, os, agent_version } = req.body;
  db.prepare(`
    UPDATE machines SET
      hostname = COALESCE(?, hostname),
      os = COALESCE(?, os),
      agent_version = COALESCE(?, agent_version),
      status = 'active',
      last_seen_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(hostname ?? null, os ?? null, agent_version ?? null, req.machine!.id);
  res.json({ ok: true, machine_id: req.machine!.id });
});

// Machine: get CA bundles assigned to it
router.get('/machine/bundles', requireMachine, (req, res) => {
  const bundles = db.prepare(`
    SELECT cb.id, cb.name, cb.bundle_pem, mcb.status, mcb.installed_at
    FROM ca_bundles cb
    JOIN machine_ca_bundles mcb ON mcb.ca_bundle_id = cb.id
    WHERE mcb.machine_id = ? AND cb.is_active = 1
  `).all(req.machine!.id);
  res.json(bundles);
});

// Machine: report CA bundle installation
router.post('/machine/bundle-status', requireMachine, (req, res) => {
  const { ca_bundle_id, status } = req.body;
  db.prepare(`
    UPDATE machine_ca_bundles SET status = ?, installed_at = CASE WHEN ? = 'installed' THEN CURRENT_TIMESTAMP ELSE installed_at END
    WHERE machine_id = ? AND ca_bundle_id = ?
  `).run(status, status, req.machine!.id, ca_bundle_id);
  res.json({ ok: true });
});

export default router;
