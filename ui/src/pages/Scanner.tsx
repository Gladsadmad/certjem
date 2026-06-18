import { useState } from 'react';
import {
  Search, Shield, CheckCircle2, XCircle, AlertTriangle, RefreshCw,
  Lock, Globe, Server, ChevronDown, ChevronRight, Sparkles, ExternalLink,
} from 'lucide-react';
import api from '../api/client';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SslResult {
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

interface HeadersResult {
  hsts: boolean;
  csp: boolean;
  x_frame_options: boolean;
  x_content_type_options: boolean;
  referrer_policy: boolean;
  permissions_policy: boolean;
  score: number;
  issues: string[];
  good: string[];
  found: Record<string, string>;
}

interface RedirectResult {
  http_to_https: boolean;
  status_code: number | null;
  score: number;
}

interface ScanResult {
  domain: string;
  scanned_at: string;
  ssl: SslResult;
  headers: HeadersResult;
  redirect: RedirectResult;
  overall_score: number;
  grade: string;
  summary: string[];
}

// ─── Grade display ────────────────────────────────────────────────────────────

function gradeColor(grade: string) {
  if (grade === 'A+' || grade === 'A') return 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10';
  if (grade === 'B') return 'text-blue-400 border-blue-500/30 bg-blue-500/10';
  if (grade === 'C') return 'text-amber-400 border-amber-500/30 bg-amber-500/10';
  return 'text-red-400 border-red-500/30 bg-red-500/10';
}

function ScoreBar({ score, color }: { score: number; color: string }) {
  return (
    <div className="w-full bg-slate-800 rounded-full h-1.5">
      <div
        className={`h-1.5 rounded-full transition-all duration-700 ${color}`}
        style={{ width: `${Math.max(2, score)}%` }}
      />
    </div>
  );
}

function StatusIcon({ ok }: { ok: boolean }) {
  return ok
    ? <CheckCircle2 size={14} className="text-emerald-400 flex-shrink-0" />
    : <XCircle size={14} className="text-red-400 flex-shrink-0" />;
}

function Section({
  title, icon: Icon, score, children, defaultOpen = true,
}: {
  title: string;
  icon: any;
  score: number;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const scoreColor = score >= 80 ? 'bg-emerald-500' : score >= 50 ? 'bg-amber-500' : 'bg-red-500';

  return (
    <div className="card">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between p-5 text-left"
      >
        <div className="flex items-center gap-3">
          <Icon size={16} className="text-slate-400" />
          <span className="font-semibold text-white">{title}</span>
          <span className="text-xs text-slate-500">Score: {score}/100</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-20">
            <ScoreBar score={score} color={scoreColor} />
          </div>
          {open ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />}
        </div>
      </button>
      {open && <div className="px-5 pb-5 border-t border-slate-800 pt-4">{children}</div>}
    </div>
  );
}

function IssueList({ issues, good }: { issues: string[]; good: string[] }) {
  return (
    <div className="space-y-1.5">
      {good.map((g, i) => (
        <div key={`g${i}`} className="flex items-start gap-2 text-sm text-emerald-400">
          <CheckCircle2 size={13} className="flex-shrink-0 mt-0.5" />
          <span>{g}</span>
        </div>
      ))}
      {issues.map((issue, i) => (
        <div key={`i${i}`} className="flex items-start gap-2 text-sm text-amber-400">
          <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" />
          <span>{issue}</span>
        </div>
      ))}
      {good.length === 0 && issues.length === 0 && (
        <p className="text-slate-500 text-sm">No data available</p>
      )}
    </div>
  );
}

// ─── AI Explain ───────────────────────────────────────────────────────────────

function AiExplain({ result }: { result: ScanResult }) {
  const [analysis, setAnalysis] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function explain() {
    setLoading(true);
    try {
      const summary = `Domain: ${result.domain}
Grade: ${result.grade} (${result.overall_score}/100)
SSL Score: ${result.ssl.score}/100 — ${result.ssl.issues.join('; ') || 'no issues'}
Headers Score: ${result.headers.score}/100 — ${result.headers.issues.join('; ') || 'no issues'}
HTTP→HTTPS redirect: ${result.redirect.http_to_https ? 'yes' : 'no'}
Top issues: ${result.summary.join(', ') || 'none'}`;

      const { data } = await api.post('/ai/chat', {
        message: `I just scanned my website. Here are the results:\n\n${summary}\n\nPlease explain what these results mean and give me a prioritized action plan to improve my security score. Keep it beginner-friendly.`,
        history: [],
      });
      setAnalysis(data.reply);
      setDone(true);
    } catch (err: any) {
      setAnalysis(err.response?.data?.error || 'Could not get AI analysis. Make sure your Anthropic API key is set in Settings.');
    } finally {
      setLoading(false);
    }
  }

  if (!done && !loading) {
    return (
      <button onClick={explain} className="btn-secondary flex items-center gap-2 text-sm">
        <Sparkles size={14} className="text-gem-400" />
        Explain with AI
      </button>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-slate-400 text-sm">
        <RefreshCw size={14} className="animate-spin" />Analyzing with AI…
      </div>
    );
  }

  return (
    <div className="card p-4 border-gem-600/30 bg-gem-600/5">
      <div className="flex items-center gap-2 mb-3 text-gem-400 text-sm font-medium">
        <Sparkles size={14} />AI Analysis
      </div>
      <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">{analysis}</p>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Scanner() {
  const [domain, setDomain] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function scan(e: React.FormEvent) {
    e.preventDefault();
    if (!domain.trim()) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const { data } = await api.post('/scanner/domain', { domain: domain.trim() });
      setResult(data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Scan failed. Please check the domain and try again.');
    } finally {
      setLoading(false);
    }
  }

  const g = result?.grade ?? '';

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Search size={22} className="text-slate-400" />
          Security Scanner
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          Scan any domain for SSL, security headers, and HTTPS redirect issues
        </p>
      </div>

      {/* Input */}
      <form onSubmit={scan} className="flex gap-3">
        <div className="flex-1 relative">
          <Globe size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            className="input pl-9"
            placeholder="example.com"
            value={domain}
            onChange={e => setDomain(e.target.value)}
            disabled={loading}
          />
        </div>
        <button type="submit" className="btn-primary flex items-center gap-2" disabled={loading || !domain.trim()}>
          {loading ? <RefreshCw size={15} className="animate-spin" /> : <Search size={15} />}
          {loading ? 'Scanning…' : 'Scan'}
        </button>
      </form>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-3 py-2.5 text-sm">
          <XCircle size={14} className="flex-shrink-0" />{error}
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div className="card p-6 text-center">
          <RefreshCw size={24} className="animate-spin text-gem-400 mx-auto mb-3" />
          <p className="text-slate-300 font-medium">Scanning {domain}…</p>
          <p className="text-slate-500 text-sm mt-1">Checking SSL, security headers, and HTTPS redirect</p>
        </div>
      )}

      {/* Results */}
      {result && !loading && (
        <div className="space-y-4">
          {/* Overall grade card */}
          <div className="card p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-slate-400 text-sm mb-1">Overall Security Grade</p>
                <h2 className="text-3xl font-bold text-white">{result.domain}</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Scanned {new Date(result.scanned_at).toLocaleTimeString()}
                </p>
              </div>
              <div className={`text-5xl font-black border-2 rounded-2xl w-20 h-20 flex items-center justify-center ${gradeColor(g)}`}>
                {g}
              </div>
            </div>

            <div className="mt-5">
              <div className="flex justify-between text-sm mb-1">
                <span className="text-slate-400">Overall score</span>
                <span className="text-white font-medium">{result.overall_score}/100</span>
              </div>
              <ScoreBar score={result.overall_score}
                color={result.overall_score >= 80 ? 'bg-emerald-500' : result.overall_score >= 60 ? 'bg-amber-500' : 'bg-red-500'} />
            </div>

            {result.summary.length > 0 && (
              <div className="mt-4 space-y-1.5">
                {result.summary.map((s, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm text-amber-400">
                    <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" />{s}
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5">
              <AiExplain result={result} />
            </div>
          </div>

          {/* Quick header check table */}
          <div className="card p-5">
            <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
              <Shield size={15} className="text-slate-400" />Security Checklist
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                { label: 'HTTPS / SSL Valid', ok: result.ssl.valid },
                { label: 'HTTP→HTTPS Redirect', ok: result.redirect.http_to_https },
                { label: 'HSTS Header', ok: result.headers.hsts },
                { label: 'Content-Security-Policy', ok: result.headers.csp },
                { label: 'X-Frame-Options', ok: result.headers.x_frame_options },
                { label: 'X-Content-Type-Options', ok: result.headers.x_content_type_options },
                { label: 'Referrer-Policy', ok: result.headers.referrer_policy },
                { label: 'Permissions-Policy', ok: result.headers.permissions_policy },
              ].map(({ label, ok }) => (
                <div key={label} className="flex items-center gap-2 text-sm">
                  <StatusIcon ok={ok} />
                  <span className={ok ? 'text-slate-300' : 'text-slate-500'}>{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* SSL Section */}
          <Section title="SSL / TLS Certificate" icon={Lock} score={result.ssl.score}>
            <div className="space-y-4">
              {result.ssl.reachable ? (
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-slate-500 text-xs mb-0.5">Subject / Domain</p>
                    <p className="text-slate-200 font-mono">{result.ssl.subject ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-slate-500 text-xs mb-0.5">Issuer</p>
                    <p className="text-slate-200">{result.ssl.issuer ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-slate-500 text-xs mb-0.5">Expires</p>
                    <p className={`font-medium ${
                      (result.ssl.days_remaining ?? 0) < 30 ? 'text-amber-400' : 'text-slate-200'
                    }`}>
                      {result.ssl.expires_at
                        ? `${new Date(result.ssl.expires_at).toLocaleDateString()} (${result.ssl.days_remaining}d)`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 text-xs mb-0.5">Protocol</p>
                    <p className={`font-mono font-medium ${
                      result.ssl.protocol === 'TLSv1.3' ? 'text-emerald-400'
                        : result.ssl.protocol === 'TLSv1.2' ? 'text-slate-200' : 'text-red-400'
                    }`}>{result.ssl.protocol ?? '—'}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-slate-500 text-xs mb-0.5">Cipher Suite</p>
                    <p className="text-slate-200 font-mono text-xs">{result.ssl.cipher ?? '—'}</p>
                  </div>
                  {result.ssl.san.length > 0 && (
                    <div className="col-span-2">
                      <p className="text-slate-500 text-xs mb-1.5">Subject Alternative Names</p>
                      <div className="flex flex-wrap gap-1">
                        {result.ssl.san.slice(0, 12).map(s => (
                          <span key={s} className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">{s}</span>
                        ))}
                        {result.ssl.san.length > 12 && (
                          <span className="text-xs text-slate-500">+{result.ssl.san.length - 12} more</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-slate-400 text-sm">Could not reach HTTPS server.</p>
              )}
              <IssueList issues={result.ssl.issues} good={result.ssl.good} />
            </div>
          </Section>

          {/* Headers Section */}
          <Section title="Security Headers" icon={Server} score={result.headers.score}>
            <div className="space-y-4">
              <IssueList issues={result.headers.issues} good={result.headers.good} />
              {Object.keys(result.headers.found).length > 0 && (
                <div>
                  <p className="text-slate-500 text-xs mb-2">Headers Found</p>
                  <div className="space-y-1.5">
                    {Object.entries(result.headers.found).map(([k, v]) => (
                      <div key={k} className="text-xs font-mono bg-slate-800 rounded-lg px-3 py-1.5">
                        <span className="text-gem-300">{k}</span>
                        <span className="text-slate-500">: </span>
                        <span className="text-slate-300 break-all">{v.length > 80 ? v.slice(0, 80) + '…' : v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Section>

          {/* Redirect Section */}
          <Section title="HTTPS Redirect" icon={Globe} score={result.redirect.score} defaultOpen={false}>
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <StatusIcon ok={result.redirect.http_to_https} />
                <span className="text-slate-300">
                  {result.redirect.http_to_https
                    ? 'HTTP requests are correctly redirected to HTTPS'
                    : 'HTTP requests are NOT redirected to HTTPS — visitors may be on an insecure connection'}
                </span>
              </div>
              {result.redirect.status_code && (
                <p className="text-xs text-slate-500">HTTP response status: {result.redirect.status_code}</p>
              )}
            </div>
          </Section>

          {/* Learn more */}
          <div className="card p-4 border-slate-700">
            <p className="text-slate-400 text-sm flex items-center gap-2">
              <ExternalLink size={13} />
              Learn more about each finding in the
              <a href="/ai-assistant" className="text-gem-400 hover:underline">AI Assistant</a>
              or refer to the{' '}
              <a href="https://owasp.org/www-project-secure-headers/" target="_blank" rel="noopener noreferrer" className="text-gem-400 hover:underline">
                OWASP Secure Headers Project
              </a>
            </p>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!result && !loading && !error && (
        <div className="card p-10 text-center">
          <Shield size={40} className="text-slate-700 mx-auto mb-3" />
          <p className="text-slate-300 font-medium">Enter a domain to scan</p>
          <p className="text-slate-500 text-sm mt-1">We'll check SSL, security headers, and HTTPS redirect</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {['github.com', 'cloudflare.com', 'google.com'].map(d => (
              <button key={d} onClick={() => setDomain(d)} className="text-xs text-gem-400 hover:text-gem-300 border border-gem-600/20 bg-gem-600/5 px-2.5 py-1 rounded-lg transition-colors">
                Try {d}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
