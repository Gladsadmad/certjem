import * as acme from 'acme-client';
import fs from 'fs';
import path from 'path';
import { db, getSetting, addLog } from '../database';
import type { Certificate } from '../types';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const ACCOUNT_KEY_PATH = path.join(DATA_DIR, 'acme-account.key');
const CHALLENGES_DIR = path.join(DATA_DIR, 'challenges');

async function getAcmeClient(): Promise<acme.Client> {
  let accountKey: Buffer;
  if (fs.existsSync(ACCOUNT_KEY_PATH)) {
    accountKey = fs.readFileSync(ACCOUNT_KEY_PATH);
  } else {
    accountKey = await acme.crypto.createPrivateKey();
    fs.writeFileSync(ACCOUNT_KEY_PATH, accountKey, { mode: 0o600 });
  }

  const directoryUrl = getSetting('acme_directory') ||
    acme.directory.letsencrypt.production;

  return new acme.Client({ directoryUrl, accountKey });
}

export async function provisionCertificate(certId: number): Promise<void> {
  const cert = db.prepare('SELECT * FROM certificates WHERE id = ?').get(certId) as Certificate;
  if (!cert) throw new Error(`Certificate ${certId} not found`);

  const domains: string[] = JSON.parse(cert.domains);
  const email = getSetting('acme_email');
  if (!email) throw new Error('ACME email not configured in settings');

  addLog(certId, 'provisioning_started', `Starting certificate provisioning for ${domains.join(', ')}`);
  db.prepare("UPDATE certificates SET status = 'provisioning', error_message = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(certId);

  try {
    const client = await getAcmeClient();

    // Create CSR
    const [key, csr] = await acme.crypto.createCsr({
      altNames: domains,
    });

    // Order certificate
    const certificate = await client.auto({
      csr,
      email,
      termsOfServiceAgreed: true,
      challengeCreateFn: async (authz, challenge, keyAuthorization) => {
        const token = (challenge as { token: string }).token;
        const filePath = path.join(CHALLENGES_DIR, token);
        fs.writeFileSync(filePath, keyAuthorization);
        addLog(certId, 'challenge_created', `HTTP challenge created for ${authz.identifier.value}`, { token });
      },
      challengeRemoveFn: async (_authz, challenge, _keyAuthorization) => {
        const token = (challenge as { token: string }).token;
        const filePath = path.join(CHALLENGES_DIR, token);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      },
    });

    // Parse certificate info
    const parsed = await acme.crypto.readCertificateInfo(certificate);
    const expiresAt = parsed.notAfter.toISOString();
    const issuedAt = parsed.notBefore.toISOString();

    // Split chain from leaf cert
    const certPems = certificate.trim().split(/(?<=-----END CERTIFICATE-----)/);
    const leafCert = certPems[0].trim();
    const chainCerts = certPems.slice(1).join('\n').trim();

    db.prepare(`
      UPDATE certificates SET
        cert_pem = ?, key_pem = ?, chain_pem = ?,
        status = 'valid', expires_at = ?, issued_at = ?,
        last_renewed_at = CURRENT_TIMESTAMP,
        error_message = NULL, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(leafCert, key.toString(), chainCerts, expiresAt, issuedAt, certId);

    // Mark all machine certs as pending (need re-deploy)
    db.prepare("UPDATE machine_certificates SET status = 'pending' WHERE certificate_id = ?").run(certId);

    addLog(certId, 'provisioning_success', `Certificate issued, expires ${expiresAt}`);
    console.log(`[ACME] Certificate ${certId} provisioned, expires ${expiresAt}`);
  } catch (err: any) {
    const message = err?.message ?? String(err);
    db.prepare(`
      UPDATE certificates SET status = 'error', error_message = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(message, certId);
    addLog(certId, 'provisioning_failed', `Provisioning failed: ${message}`);
    throw err;
  }
}
