import { useState, useEffect } from 'react';
import {
  Plus, RefreshCw, Play, Trash2, Download, ChevronDown,
  Shield, AlertCircle, Copy, Check, X
} from 'lucide-react';
import { formatDistanceToNow, differenceInDays } from 'date-fns';
import api from '../api/client';
import { CertStatusBadge } from '../components/StatusBadge';
import type { Certificate } from '../types';

function ExpiryBar({ expiresAt }: { expiresAt: string | null }) {
  if (!expiresAt) return null;
  const days = differenceInDays(new Date(expiresAt), new Date());
  const pct = Math.max(0, Math.min(100, (days / 90) * 100));
  const color = days > 30 ? 'bg-emerald-500' : days > 7 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div className="w-full bg-slate-800 rounded-full h-1 mt-1">
      <div className={`${color} h-1 rounded-full transition-all`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function AddCertModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('');
  const [domains, setDomains] = useState('');
  const [challengeType, setChallengeType] = useState<'http' | 'dns'>('http');
  const [autoRenew, setAutoRenew] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const domainList = domains.split(/[\s,]+/).map(d => d.trim()).filter(Boolean);
    if (!domainList.length) { setError('At least one domain required'); return; }
    setLoading(true);
    try {
      await api.post('/certificates', { name, domains: domainList, challenge_type: challengeType, auto_renew: autoRenew });
      onCreated();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create certificate');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-md p-6 animate-slide-up shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-white">New Certificate</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200"><X size={18} /></button>
        </div>
        {error && (
          <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-3 py-2 text-sm mb-4">
            <AlertCircle size={14} />{error}
          </div>
        )}
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">Name</label>
            <input className="input" placeholder="My Website" value={name} onChange={e => setName(e.target.value)} required />
          </div>
          <div>
            <label className="label">Domains (comma or newline separated)</label>
            <textarea
              className="input resize-none"
              rows={3}
              placeholder="example.com&#10;www.example.com"
              value={domains}
              onChange={e => setDomains(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label">Challenge Type</label>
            <select className="input" value={challengeType} onChange={e => setChallengeType(e.target.value as 'http' | 'dns')}>
              <option value="http">HTTP-01 (recommended)</option>
              <option value="dns">DNS-01</option>
            </select>
          </div>
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={autoRenew} onChange={e => setAutoRenew(e.target.checked)}
              className="w-4 h-4 rounded accent-gem-600" />
            <span className="text-sm text-slate-300">Auto-renew 30 days before expiry</span>
          </label>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
            <button type="submit" className="btn-primary flex-1" disabled={loading}>
              {loading ? <RefreshCw size={14} className="animate-spin mx-auto" /> : 'Create Certificate'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Certificates() {
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [provisioning, setProvisioning] = useState<Set<number>>(new Set());
  const [copied, setCopied] = useState<number | null>(null);
  const [filter, setFilter] = useState<string>('all');

  async function load() {
    setLoading(true);
    try {
      const { data } = await api.get('/certificates');
      setCerts(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener('certjem:refresh', handler);
    return () => window.removeEventListener('certjem:refresh', handler);
  }, []);

  async function provision(id: number) {
    setProvisioning(p => new Set(p).add(id));
    try {
      await api.post(`/certificates/${id}/provision`);
      await new Promise(r => setTimeout(r, 1500));
      await load();
    } finally {
      setProvisioning(p => { const s = new Set(p); s.delete(id); return s; });
    }
  }

  async function deleteCert(id: number, name: string) {
    if (!confirm(`Delete certificate "${name}"?`)) return;
    await api.delete(`/certificates/${id}`);
    await load();
  }

  async function copyApiKey(cert: Certificate) {
    const domains: string[] = JSON.parse(cert.domains);
    await navigator.clipboard.writeText(domains.join(', '));
    setCopied(cert.id);
    setTimeout(() => setCopied(null), 2000);
  }

  const filtered = certs.filter(c => filter === 'all' || c.status === filter);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Certificates</h1>
          <p className="text-slate-400 text-sm mt-1">{certs.length} certificate{certs.length !== 1 ? 's' : ''} managed</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary flex items-center gap-2">
          <Plus size={16} />New Certificate
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        {['all', 'valid', 'expiring', 'expired', 'pending', 'error'].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filter === f ? 'bg-gem-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <RefreshCw size={20} className="animate-spin text-slate-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-12 text-center">
          <Shield size={40} className="text-slate-700 mx-auto mb-3" />
          <p className="text-slate-400">No certificates yet</p>
          <button onClick={() => setShowAdd(true)} className="btn-primary mt-4 inline-flex items-center gap-2">
            <Plus size={14} />Add your first certificate
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(cert => {
            const domains: string[] = JSON.parse(cert.domains);
            const daysLeft = cert.expires_at ? differenceInDays(new Date(cert.expires_at), new Date()) : null;
            return (
              <div key={cert.id} className="card p-5 hover:border-slate-700 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="font-semibold text-white">{cert.name}</h3>
                      <CertStatusBadge status={cert.status} />
                      {cert.auto_renew === 1 && (
                        <span className="text-xs text-gem-400 border border-gem-600/30 bg-gem-600/10 px-1.5 py-0.5 rounded">Auto-renew</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {domains.map(d => (
                        <span key={d} className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">{d}</span>
                      ))}
                    </div>
                    {cert.expires_at && (
                      <div className="text-xs text-slate-500">
                        {daysLeft !== null && daysLeft >= 0
                          ? `Expires in ${daysLeft} day${daysLeft !== 1 ? 's' : ''}`
                          : `Expired ${formatDistanceToNow(new Date(cert.expires_at), { addSuffix: true })}`}
                        {cert.issued_at && ` · Issued ${formatDistanceToNow(new Date(cert.issued_at), { addSuffix: true })}`}
                        {cert.machine_count ? ` · ${cert.machine_count} machine${cert.machine_count !== 1 ? 's' : ''}` : ''}
                      </div>
                    )}
                    {cert.expires_at && <ExpiryBar expiresAt={cert.expires_at} />}
                    {cert.error_message && (
                      <p className="text-xs text-red-400 mt-2 bg-red-500/5 border border-red-500/15 rounded px-2 py-1">
                        {cert.error_message}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => provision(cert.id)}
                      disabled={provisioning.has(cert.id)}
                      title="Provision / Renew"
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-green-400 transition-colors disabled:opacity-50"
                    >
                      {provisioning.has(cert.id)
                        ? <RefreshCw size={14} className="animate-spin" />
                        : <Play size={14} />}
                    </button>
                    {cert.cert_pem && (
                      <a
                        href={`/api/certificates/${cert.id}/download`}
                        title="Download PEM bundle"
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-blue-400 transition-colors"
                      >
                        <Download size={14} />
                      </a>
                    )}
                    <button
                      onClick={() => deleteCert(cert.id, cert.name)}
                      title="Delete"
                      className="p-2 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAdd && <AddCertModal onClose={() => setShowAdd(false)} onCreated={load} />}
    </div>
  );
}
