import { Router } from 'express';
import https from 'https';
import http from 'http';
import tls from 'tls';
import { requireAuth } from '../middleware/auth';

const router = Router();

// ─── Types ───────────────────────────────────────────────────────────────────

export interface SslResult {
  reachable: boolean;
  valid: boolean;
  expires_at: string | null;
  days_remaining: number | null;
  issued_at: string | null;
  issuer: string | null;
  subject: string | null;
  san: string[];
  protocol: string | null;
  cipher: string | null;
  score: number;
  issues: string[];
  good: string[];
}

export interface HeadersResult {
  hsts: boolean;
  hsts_max_age: number | null;
  hsts_subdomains: boolean;
  csp: boolean;
  x_frame_options: boolean;
  x_content_type_options: boolean;
  x_xss_protection: boolean;
  referrer_policy: boolean;
  permissions_policy: boolean;
  score: number;
  issues: string[];
  good: string[];
  found: Record<string, string>;
}

export interface RedirectResult {
  http_to_https: boolean;
  status_code: number | null;
  score: number;
}

export interface ScanResult {
  domain: string;
  scanned_at: string;
  ssl: SslResult;
  headers: HeadersResult;
  redirect: RedirectResult;
  overall_score: number;
  grade: string;
  summary: string[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function grade(score: number): string {
  if (score >= 95) return 'A+';
  if (score >= 85) return 'A';
  if (score >= 75) return 'B';
  if (score >= 65) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>(resolve => setTimeout(() => resolve(fallback), ms)),
  ]);
}

// ─── SSL Check ───────────────────────────────────────────────────────────────

function checkSsl(domain: string): Promise<SslResult> {
  const fallback: SslResult = {
    reachable: false, valid: false, expires_at: null, days_remaining: null,
    issued_at: null, issuer: null, subject: null, san: [], protocol: null,
    cipher: null, score: 0,
    issues: ['Could not connect to HTTPS (port 443) — host may not support SSL'],
    good: [],
  };

  return withTimeout(
    new Promise<SslResult>((resolve) => {
      try {
        const socket = tls.connect(443, domain, {
          servername: domain,
          rejectUnauthorized: false,
          timeout: 10_000,
        }, () => {
          const cert = socket.getPeerCertificate(true);
          const protocol = socket.getProtocol() ?? null;
          const cipherInfo = socket.getCipher();

          if (!cert || !cert.subject) {
            socket.destroy();
            resolve({ ...fallback, issues: ['Server did not present a certificate'] });
            return;
          }

          const issues: string[] = [];
          const good: string[] = [];

          const expiresAt = new Date(cert.valid_to);
          const issuedAt = new Date(cert.valid_from);
          const daysRemaining = Math.floor((expiresAt.getTime() - Date.now()) / 86_400_000);
          const issuer = String(cert.issuer?.O || cert.issuer?.CN || '') || null;
          const subject = String(cert.subject?.CN || '') || null;
          const san = (cert.subjectaltname ?? '')
            .split(', ')
            .map((s: string) => s.replace(/^DNS:/, ''))
            .filter(Boolean);

          let score = 100;

          // Expiry checks
          if (daysRemaining < 0) {
            issues.push('Certificate is EXPIRED');
            score -= 50;
          } else if (daysRemaining < 7) {
            issues.push(`Certificate expires in ${daysRemaining} day(s) — renew immediately`);
            score -= 30;
          } else if (daysRemaining < 30) {
            issues.push(`Certificate expires in ${daysRemaining} days — renew soon`);
            score -= 10;
          } else {
            good.push(`Certificate valid for ${daysRemaining} more days`);
          }

          // Protocol checks
          if (protocol === 'TLSv1' || protocol === 'TLSv1.1') {
            issues.push(`Outdated TLS version in use: ${protocol} (upgrade to TLS 1.2 or 1.3)`);
            score -= 20;
          } else if (protocol === 'TLSv1.2') {
            good.push('TLS 1.2 supported');
          } else if (protocol === 'TLSv1.3') {
            good.push('TLS 1.3 (latest) in use');
          }

          // Cipher checks
          const weakCiphers = ['RC4', 'DES', '3DES', 'MD5', 'NULL', 'EXPORT'];
          if (cipherInfo && weakCiphers.some(w => cipherInfo.name?.toUpperCase().includes(w))) {
            issues.push(`Weak cipher suite detected: ${cipherInfo.name}`);
            score -= 20;
          } else if (cipherInfo) {
            good.push(`Cipher: ${cipherInfo.name}`);
          }

          // Trusted issuer heuristic
          const trustedIssuers = ["Let's Encrypt", 'DigiCert', 'Comodo', 'Sectigo', 'GlobalSign', 'GeoTrust', 'Thawte', 'Amazon', 'Google'];
          if (issuer && trustedIssuers.some(ti => issuer.includes(ti))) {
            good.push(`Issued by trusted CA: ${issuer}`);
          }

          socket.destroy();
          resolve({
            reachable: true,
            valid: daysRemaining >= 0,
            expires_at: expiresAt.toISOString(),
            days_remaining: daysRemaining,
            issued_at: issuedAt.toISOString(),
            issuer,
            subject,
            san,
            protocol,
            cipher: cipherInfo?.name ?? null,
            score: Math.max(0, score),
            issues,
            good,
          });
        });

        socket.on('error', (err) => {
          socket.destroy();
          resolve({ ...fallback, issues: [`SSL error: ${err.message}`] });
        });

        socket.setTimeout(10_000, () => {
          socket.destroy();
          resolve({ ...fallback, issues: ['SSL connection timed out'] });
        });
      } catch (err: any) {
        resolve({ ...fallback, issues: [err.message] });
      }
    }),
    12_000,
    { ...fallback, issues: ['SSL check timed out'] }
  );
}

// ─── Headers Check ───────────────────────────────────────────────────────────

function checkHeaders(domain: string): Promise<HeadersResult> {
  const fallback: HeadersResult = {
    hsts: false, hsts_max_age: null, hsts_subdomains: false, csp: false,
    x_frame_options: false, x_content_type_options: false, x_xss_protection: false,
    referrer_policy: false, permissions_policy: false, score: 0,
    issues: ['Could not reach HTTPS server to check headers'], good: [], found: {},
  };

  return withTimeout(
    new Promise<HeadersResult>((resolve) => {
      const found: Record<string, string> = {};
      const issues: string[] = [];
      const good: string[] = [];

      const req = https.request(
        { hostname: domain, port: 443, path: '/', method: 'HEAD', timeout: 10_000, rejectUnauthorized: false },
        (res) => {
          const h = res.headers;

          const secHeaders = [
            'strict-transport-security', 'content-security-policy', 'x-frame-options',
            'x-content-type-options', 'x-xss-protection', 'referrer-policy',
            'permissions-policy', 'cross-origin-opener-policy', 'cross-origin-embedder-policy',
          ];
          for (const name of secHeaders) {
            if (h[name]) found[name] = String(h[name]);
          }

          // HSTS
          const hstsVal = String(h['strict-transport-security'] ?? '');
          const hsts = !!h['strict-transport-security'];
          let hstsMaxAge: number | null = null;
          let hstsSubdomains = false;
          if (hsts) {
            const m = hstsVal.match(/max-age=(\d+)/);
            if (m) hstsMaxAge = parseInt(m[1]);
            hstsSubdomains = hstsVal.includes('includeSubDomains');

            if (!hstsMaxAge || hstsMaxAge < 31_536_000) {
              issues.push('HSTS max-age should be at least 1 year (31536000 seconds)');
            } else {
              good.push('HSTS enabled with sufficient max-age');
            }
            if (hstsSubdomains) good.push('HSTS covers subdomains');
          } else {
            issues.push('Missing Strict-Transport-Security (HSTS) header — browsers may allow HTTP');
          }

          // CSP
          const csp = !!h['content-security-policy'];
          if (csp) good.push('Content-Security-Policy header present');
          else issues.push('Missing Content-Security-Policy — protects against XSS attacks');

          // X-Frame-Options
          const xfo = !!h['x-frame-options'];
          if (xfo) good.push('X-Frame-Options set (clickjacking protection)');
          else issues.push('Missing X-Frame-Options — site may be vulnerable to clickjacking');

          // X-Content-Type-Options
          const xcto = !!h['x-content-type-options'];
          if (xcto) good.push('X-Content-Type-Options set (MIME sniffing protection)');
          else issues.push('Missing X-Content-Type-Options: nosniff');

          // X-XSS-Protection
          const xxp = !!h['x-xss-protection'];

          // Referrer-Policy
          const rp = !!h['referrer-policy'];
          if (rp) good.push('Referrer-Policy set');
          else issues.push('Missing Referrer-Policy header');

          // Permissions-Policy
          const pp = !!h['permissions-policy'];
          if (pp) good.push('Permissions-Policy set (feature control)');

          // Score: weighted
          let score = 0;
          if (hsts) score += 25;
          if (csp) score += 25;
          if (xfo) score += 15;
          if (xcto) score += 15;
          if (rp) score += 10;
          if (pp) score += 10;

          req.destroy();
          resolve({ hsts, hsts_max_age: hstsMaxAge, hsts_subdomains: hstsSubdomains, csp, x_frame_options: xfo, x_content_type_options: xcto, x_xss_protection: xxp, referrer_policy: rp, permissions_policy: pp, score, issues, good, found });
        }
      );

      req.on('error', () => resolve(fallback));
      req.setTimeout(10_000, () => { req.destroy(); resolve(fallback); });
      req.end();
    }),
    12_000,
    fallback
  );
}

// ─── Redirect Check ──────────────────────────────────────────────────────────

function checkRedirect(domain: string): Promise<RedirectResult> {
  const fallback: RedirectResult = { http_to_https: false, status_code: null, score: 0 };

  return withTimeout(
    new Promise<RedirectResult>((resolve) => {
      const req = http.request(
        { hostname: domain, port: 80, path: '/', method: 'HEAD', timeout: 6_000 },
        (res) => {
          const loc = String(res.headers.location ?? '');
          const redirects = [301, 302, 307, 308].includes(res.statusCode ?? 0);
          const toHttps = redirects && loc.toLowerCase().startsWith('https://');
          req.destroy();
          resolve({ http_to_https: toHttps, status_code: res.statusCode ?? null, score: toHttps ? 100 : 0 });
        }
      );
      req.on('error', () => resolve(fallback));
      req.setTimeout(6_000, () => { req.destroy(); resolve(fallback); });
      req.end();
    }),
    8_000,
    fallback
  );
}

// ─── Route ───────────────────────────────────────────────────────────────────

router.post('/domain', requireAuth, async (req, res) => {
  let { domain } = req.body as { domain?: string };
  if (!domain) { res.status(400).json({ error: 'domain required' }); return; }

  // Normalize: strip protocol, path, port
  domain = domain
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split(':')[0]
    .toLowerCase()
    .trim();

  if (!domain || domain.length < 3 || !domain.includes('.')) {
    res.status(400).json({ error: 'Invalid domain name' });
    return;
  }

  try {
    const [ssl, headers, redirect] = await Promise.all([
      checkSsl(domain),
      checkHeaders(domain),
      checkRedirect(domain),
    ]);

    const overall = Math.round(ssl.score * 0.40 + headers.score * 0.45 + redirect.score * 0.15);

    const summary: string[] = [];
    if (!ssl.reachable) summary.push('HTTPS not reachable');
    else if (!ssl.valid) summary.push('Certificate is invalid or expired');
    if (!redirect.http_to_https) summary.push('No HTTP→HTTPS redirect detected');
    if (!headers.hsts) summary.push('HSTS not set');
    if (!headers.csp) summary.push('No CSP policy');

    const result: ScanResult = {
      domain,
      scanned_at: new Date().toISOString(),
      ssl,
      headers,
      redirect,
      overall_score: overall,
      grade: grade(overall),
      summary,
    };

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Scan failed' });
  }
});

export default router;
