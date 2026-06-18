import cron from 'node-cron';
import { db, getSetting, addLog } from '../database';
import { provisionCertificate } from './acme';
import type { Certificate } from '../types';

export function startRenewalService() {
  // Check every 6 hours
  cron.schedule('0 */6 * * *', checkAndRenew);
  // Update expiry statuses every hour
  cron.schedule('0 * * * *', updateExpiryStatuses);

  updateExpiryStatuses();
  console.log('[Renewal] Service started');
}

export async function checkAndRenew() {
  const daysBeforeStr = getSetting('renewal_days_before') || '30';
  const daysBefore = parseInt(daysBeforeStr, 10);

  const renewalCutoff = new Date();
  renewalCutoff.setDate(renewalCutoff.getDate() + daysBefore);

  const certs = db.prepare(`
    SELECT * FROM certificates
    WHERE auto_renew = 1
      AND status IN ('valid', 'expiring')
      AND expires_at <= ?
  `).all(renewalCutoff.toISOString()) as Certificate[];

  if (certs.length === 0) return;

  addLog(null, 'renewal_check', `Found ${certs.length} certificate(s) due for renewal`);

  for (const cert of certs) {
    try {
      addLog(cert.id, 'renewal_started', `Auto-renewal triggered for "${cert.name}"`);
      await provisionCertificate(cert.id);
    } catch (err: any) {
      console.error(`[Renewal] Failed to renew cert ${cert.id}:`, err.message);
    }
  }
}

function updateExpiryStatuses() {
  const now = new Date();
  const warnDate = new Date();
  warnDate.setDate(warnDate.getDate() + 30);

  // Mark expired
  db.prepare(`
    UPDATE certificates SET status = 'expired', updated_at = CURRENT_TIMESTAMP
    WHERE status IN ('valid', 'expiring') AND expires_at <= ?
  `).run(now.toISOString());

  // Mark expiring soon
  db.prepare(`
    UPDATE certificates SET status = 'expiring', updated_at = CURRENT_TIMESTAMP
    WHERE status = 'valid' AND expires_at <= ? AND expires_at > ?
  `).run(warnDate.toISOString(), now.toISOString());

  // Mark valid if renewed and not near expiry
  db.prepare(`
    UPDATE certificates SET status = 'valid', updated_at = CURRENT_TIMESTAMP
    WHERE status = 'expiring' AND expires_at > ?
  `).run(warnDate.toISOString());
}
