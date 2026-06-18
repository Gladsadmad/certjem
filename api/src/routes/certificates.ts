import { Router } from 'express';
import { db, addLog } from '../database';
import { requireAuth, requireMachine } from '../middleware/auth';
import { provisionCertificate } from '../services/acme';
import { broadcast } from '../broadcast';
import type { Certificate } from '../types';

const router = Router();

// List all certs (admin)
router.get('/', requireAuth, (_req, res) => {
  const certs = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM machine_certificates mc WHERE mc.certificate_id = c.id) as machine_count
    FROM certificates c ORDER BY c.created_at DESC
  `).all();
  res.json(certs);
});

// Get single cert (admin)
router.get('/:id', requireAuth, (req, res) => {
  const cert = db.prepare('SELECT * FROM certificates WHERE id = ?').get(req.params.id) as Certificate | undefined;
  if (!cert) { res.status(404).json({ error: 'Not found' }); return; }
  // Redact private key from response unless explicitly requested
  const { key_pem: _k, ...safe } = cert;
  res.json({ ...safe, has_key: !!_k });
});

// Download full bundle (admin)
router.get('/:id/download', requireAuth, (req, res) => {
  const cert = db.prepare('SELECT * FROM certificates WHERE id = ?').get(req.params.id) as Certificate | undefined;
  if (!cert || !cert.cert_pem) { res.status(404).json({ error: 'Certificate not yet issued' }); return; }
  const bundle = [cert.cert_pem, cert.chain_pem, cert.key_pem].filter(Boolean).join('\n');
  res.setHeader('Content-Type', 'application/x-pem-file');
  res.setHeader('Content-Disposition', `attachment; filename="${cert.name}.pem"`);
  res.send(bundle);
});

// Create cert
router.post('/', requireAuth, (req, res) => {
  const { name, domains, challenge_type = 'http', auto_renew = true } = req.body;
  if (!name || !domains || !Array.isArray(domains) || domains.length === 0) {
    res.status(400).json({ error: 'name and domains[] required' });
    return;
  }
  const result = db.prepare(`
    INSERT INTO certificates (name, domains, challenge_type, auto_renew)
    VALUES (?, ?, ?, ?)
  `).run(name, JSON.stringify(domains), challenge_type, auto_renew ? 1 : 0);
  const cert = db.prepare('SELECT * FROM certificates WHERE id = ?').get(result.lastInsertRowid) as Certificate;
  addLog(cert.id, 'created', `Certificate "${name}" created for domains: ${domains.join(', ')}`);
  res.status(201).json(cert);
});

// Update cert metadata
router.patch('/:id', requireAuth, (req, res) => {
  const cert = db.prepare('SELECT * FROM certificates WHERE id = ?').get(req.params.id) as Certificate | undefined;
  if (!cert) { res.status(404).json({ error: 'Not found' }); return; }
  const { name, auto_renew, challenge_type } = req.body;
  db.prepare(`
    UPDATE certificates SET
      name = COALESCE(?, name),
      auto_renew = COALESCE(?, auto_renew),
      challenge_type = COALESCE(?, challenge_type),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(name ?? null, auto_renew !== undefined ? (auto_renew ? 1 : 0) : null, challenge_type ?? null, cert.id);
  res.json(db.prepare('SELECT * FROM certificates WHERE id = ?').get(cert.id));
});

// Delete cert
router.delete('/:id', requireAuth, (req, res) => {
  const cert = db.prepare('SELECT * FROM certificates WHERE id = ?').get(req.params.id) as Certificate | undefined;
  if (!cert) { res.status(404).json({ error: 'Not found' }); return; }
  db.prepare('DELETE FROM certificates WHERE id = ?').run(cert.id);
  res.json({ ok: true });
});

// Trigger provisioning / renewal
router.post('/:id/provision', requireAuth, async (req, res) => {
  const cert = db.prepare('SELECT * FROM certificates WHERE id = ?').get(req.params.id) as Certificate | undefined;
  if (!cert) { res.status(404).json({ error: 'Not found' }); return; }
  res.json({ ok: true, message: 'Provisioning started' });
  // Run async and broadcast progress via WebSocket
  provisionCertificate(cert.id)
    .then(() => broadcast('cert_updated', { id: cert.id, status: 'valid' }))
    .catch(err => broadcast('cert_updated', { id: cert.id, status: 'error', error: err.message }));
});

// Machine endpoint: get certs assigned to this machine
router.get('/machine/assigned', requireMachine, (req, res) => {
  const certs = db.prepare(`
    SELECT c.id, c.name, c.domains, c.cert_pem, c.chain_pem, c.expires_at,
           mc.install_path, mc.status as deploy_status, mc.installed_at
    FROM certificates c
    JOIN machine_certificates mc ON mc.certificate_id = c.id
    WHERE mc.machine_id = ? AND c.status IN ('valid', 'expiring')
  `).all(req.machine!.id);
  res.json(certs);
});

// Machine endpoint: report installation status
router.post('/machine/status', requireMachine, (req, res) => {
  const { certificate_id, status, install_path } = req.body;
  db.prepare(`
    INSERT INTO machine_certificates (machine_id, certificate_id, status, install_path, installed_at)
    VALUES (?, ?, ?, ?, CASE WHEN ? = 'installed' THEN CURRENT_TIMESTAMP ELSE NULL END)
    ON CONFLICT(machine_id, certificate_id) DO UPDATE SET
      status = excluded.status,
      install_path = excluded.install_path,
      installed_at = CASE WHEN excluded.status = 'installed' THEN CURRENT_TIMESTAMP ELSE installed_at END
  `).run(req.machine!.id, certificate_id, status, install_path, status);
  addLog(certificate_id, `deploy_${status}`, `Machine "${req.machine!.name}" reported ${status} for cert ${certificate_id}`);
  res.json({ ok: true });
});

// Assign cert to machine (admin)
router.post('/:id/assign', requireAuth, (req, res) => {
  const { machine_id, install_path } = req.body;
  db.prepare(`
    INSERT INTO machine_certificates (machine_id, certificate_id, install_path)
    VALUES (?, ?, ?)
    ON CONFLICT(machine_id, certificate_id) DO UPDATE SET install_path = excluded.install_path
  `).run(machine_id, req.params.id, install_path ?? null);
  res.json({ ok: true });
});

export default router;
