import { useState, useEffect } from 'react';
import { Plus, Trash2, RefreshCw, Package, X, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import api from '../api/client';
import type { CaBundle } from '../types';

function AddBundleModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [bundlePem, setBundlePem] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!bundlePem.includes('-----BEGIN CERTIFICATE-----')) {
      setError('Bundle must contain PEM-encoded certificates');
      return;
    }
    setLoading(true);
    try {
      await api.post('/bundles', { name, description, bundle_pem: bundlePem });
      onCreated();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-lg p-6 animate-slide-up shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-white">Add CA Bundle</h2>
          <button onClick={onClose}><X size={18} className="text-slate-400" /></button>
        </div>
        {error && (
          <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-3 py-2 text-sm mb-4">
            <AlertCircle size={14} />{error}
          </div>
        )}
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">Bundle Name</label>
            <input className="input" placeholder="Internal CA" value={name} onChange={e => setName(e.target.value)} required />
          </div>
          <div>
            <label className="label">Description (optional)</label>
            <input className="input" placeholder="Company internal root CA" value={description} onChange={e => setDescription(e.target.value)} />
          </div>
          <div>
            <label className="label">CA Bundle PEM</label>
            <textarea
              className="input resize-none font-mono text-xs"
              rows={8}
              placeholder="-----BEGIN CERTIFICATE-----&#10;...&#10;-----END CERTIFICATE-----"
              value={bundlePem}
              onChange={e => setBundlePem(e.target.value)}
              required
            />
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
            <button type="submit" className="btn-primary flex-1" disabled={loading}>
              {loading ? <RefreshCw size={14} className="animate-spin mx-auto" /> : 'Add Bundle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function CaBundles() {
  const [bundles, setBundles] = useState<CaBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    const { data } = await api.get('/bundles');
    setBundles(data);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function toggle(bundle: CaBundle) {
    await api.patch(`/bundles/${bundle.id}`, { is_active: bundle.is_active ? 0 : 1 });
    await load();
  }

  async function del(id: number, name: string) {
    if (!confirm(`Delete CA bundle "${name}"?`)) return;
    await api.delete(`/bundles/${id}`);
    await load();
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">CA Bundles</h1>
          <p className="text-slate-400 text-sm mt-1">Custom CA certificates distributed to your fleet</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary flex items-center gap-2">
          <Plus size={16} />Add CA Bundle
        </button>
      </div>

      <div className="card p-4 bg-blue-500/5 border-blue-500/20 text-sm text-blue-300">
        CA bundles are distributed to registered machines and installed into the system trust store.
        Agents will run <code className="font-mono text-xs bg-blue-500/10 px-1 rounded">update-ca-certificates</code> or
        {' '}<code className="font-mono text-xs bg-blue-500/10 px-1 rounded">update-ca-trust</code> after installation.
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <RefreshCw size={20} className="animate-spin text-slate-500" />
        </div>
      ) : bundles.length === 0 ? (
        <div className="card p-12 text-center">
          <Package size={40} className="text-slate-700 mx-auto mb-3" />
          <p className="text-slate-400">No CA bundles yet</p>
          <p className="text-slate-600 text-sm mt-1">Add your internal CA certificates to distribute to machines</p>
        </div>
      ) : (
        <div className="space-y-3">
          {bundles.map(b => (
            <div key={b.id} className="card p-5">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="font-semibold text-white">{b.name}</h3>
                    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${
                      b.is_active
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20'
                        : 'bg-slate-500/15 text-slate-500 border-slate-600/20'
                    }`}>
                      {b.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  {b.description && <p className="text-sm text-slate-400 mb-1">{b.description}</p>}
                  <p className="text-xs text-slate-600">
                    Added {formatDistanceToNow(new Date(b.created_at), { addSuffix: true })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setExpanded(expanded === b.id ? null : b.id)}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 transition-colors"
                    title="View PEM"
                  >
                    {expanded === b.id ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                  <button
                    onClick={() => toggle(b)}
                    className={`p-2 rounded-lg transition-colors text-xs font-medium px-3 py-1.5 border ${
                      b.is_active
                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-400 border-slate-700'
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/20'
                    }`}
                  >
                    {b.is_active ? 'Disable' : 'Enable'}
                  </button>
                  <button onClick={() => del(b.id, b.name)} className="p-2 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              {expanded === b.id && (
                <div className="mt-4 pt-4 border-t border-slate-800">
                  <pre className="text-xs font-mono text-slate-400 bg-slate-950 rounded-lg p-3 overflow-x-auto max-h-48 overflow-y-auto border border-slate-800">
                    {b.bundle_pem}
                  </pre>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showAdd && <AddBundleModal onClose={() => setShowAdd(false)} onCreated={load} />}
    </div>
  );
}
