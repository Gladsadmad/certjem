import { useState, useEffect } from 'react';
import { Plus, Trash2, RefreshCw, Server, Copy, Check, X, AlertCircle, Terminal } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import api from '../api/client';
import { MachineStatusBadge } from '../components/StatusBadge';
import type { Machine } from '../types';

function AddMachineModal({ onClose, onCreated }: { onClose: () => void; onCreated: (m: Machine) => void }) {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/machines', { name });
      onCreated(data);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-md p-6 animate-slide-up shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-white">Register Machine</h2>
          <button onClick={onClose}><X size={18} className="text-slate-400" /></button>
        </div>
        {error && (
          <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-3 py-2 text-sm mb-4">
            <AlertCircle size={14} />{error}
          </div>
        )}
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">Machine Name</label>
            <input className="input" placeholder="web-server-01" value={name} onChange={e => setName(e.target.value)} required autoFocus />
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
            <button type="submit" className="btn-primary flex-1" disabled={loading}>
              {loading ? <RefreshCw size={14} className="animate-spin mx-auto" /> : 'Register'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ApiKeyModal({ machine, onClose }: { machine: Machine; onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(machine.api_key);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const installCmd = `curl -fsSL https://YOUR_CERTJEM_HOST/agent/install.sh | bash -s -- --key ${machine.api_key}`;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-lg p-6 animate-slide-up shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-white">Machine Registered: {machine.name}</h2>
          <button onClick={onClose}><X size={18} className="text-slate-400" /></button>
        </div>

        <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2 text-sm text-amber-400 mb-4">
          Save this API key — it won't be shown again.
        </div>

        <div className="mb-4">
          <label className="label">API Key</label>
          <div className="flex gap-2">
            <code className="input font-mono text-sm flex-1 bg-slate-950">{machine.api_key}</code>
            <button onClick={copy} className="btn-secondary px-3">
              {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            </button>
          </div>
        </div>

        <div>
          <label className="label flex items-center gap-2"><Terminal size={12} />Install Agent</label>
          <div className="bg-slate-950 rounded-lg p-3 font-mono text-xs text-slate-300 overflow-x-auto border border-slate-800">
            {installCmd}
          </div>
        </div>

        <button onClick={onClose} className="btn-primary w-full mt-5">Done</button>
      </div>
    </div>
  );
}

export default function Machines() {
  const [machines, setMachines] = useState<Machine[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newMachine, setNewMachine] = useState<Machine | null>(null);

  async function load() {
    setLoading(true);
    try {
      const { data } = await api.get('/machines');
      setMachines(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function deleteMachine(id: number, name: string) {
    if (!confirm(`Remove machine "${name}"?`)) return;
    await api.delete(`/machines/${id}`);
    await load();
  }

  function handleCreated(m: Machine) {
    setNewMachine(m);
    load();
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Machines</h1>
          <p className="text-slate-400 text-sm mt-1">{machines.length} machine{machines.length !== 1 ? 's' : ''} registered</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary flex items-center gap-2">
          <Plus size={16} />Register Machine
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <RefreshCw size={20} className="animate-spin text-slate-500" />
        </div>
      ) : machines.length === 0 ? (
        <div className="card p-12 text-center">
          <Server size={40} className="text-slate-700 mx-auto mb-3" />
          <p className="text-slate-400">No machines registered</p>
          <p className="text-slate-600 text-sm mt-1">Register a machine to start deploying certificates</p>
          <button onClick={() => setShowAdd(true)} className="btn-primary mt-4 inline-flex items-center gap-2">
            <Plus size={14} />Register your first machine
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {machines.map(m => (
            <div key={m.id} className="card p-5 hover:border-slate-700 transition-colors">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center">
                    <Server size={14} className="text-slate-400" />
                  </div>
                  <div>
                    <p className="font-semibold text-white text-sm">{m.name}</p>
                    <p className="text-xs text-slate-500">{m.hostname || 'hostname unknown'}</p>
                  </div>
                </div>
                <button onClick={() => deleteMachine(m.id, m.name)} className="text-slate-600 hover:text-red-400 transition-colors p-1">
                  <Trash2 size={13} />
                </button>
              </div>

              <MachineStatusBadge status={m.status} lastSeen={m.last_seen_at} />

              <div className="mt-3 pt-3 border-t border-slate-800 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-slate-600">OS</p>
                  <p className="text-slate-300 truncate">{m.os || 'Unknown'}</p>
                </div>
                <div>
                  <p className="text-slate-600">Agent</p>
                  <p className="text-slate-300">{m.agent_version || '—'}</p>
                </div>
                <div>
                  <p className="text-slate-600">IP Address</p>
                  <p className="text-slate-300 font-mono">{m.ip_address || '—'}</p>
                </div>
                <div>
                  <p className="text-slate-600">Certs</p>
                  <p className="text-slate-300">{m.installed_count}/{m.cert_count} installed</p>
                </div>
              </div>

              {m.last_seen_at && (
                <p className="text-xs text-slate-600 mt-2">
                  Last seen {formatDistanceToNow(new Date(m.last_seen_at), { addSuffix: true })}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {showAdd && <AddMachineModal onClose={() => setShowAdd(false)} onCreated={handleCreated} />}
      {newMachine && <ApiKeyModal machine={newMachine} onClose={() => setNewMachine(null)} />}
    </div>
  );
}
