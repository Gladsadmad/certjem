import { useState, useEffect } from 'react';
import { RefreshCw, ScrollText, CheckCircle2, XCircle, Info, Zap } from 'lucide-react';
import { format } from 'date-fns';
import api from '../api/client';
import type { LogEntry } from '../types';

const EVENT_META: Record<string, { icon: React.ReactNode; color: string }> = {
  provisioning_success: { icon: <CheckCircle2 size={13} />, color: 'text-emerald-400' },
  provisioning_failed:  { icon: <XCircle size={13} />,      color: 'text-red-400' },
  provisioning_started: { icon: <Zap size={13} />,          color: 'text-blue-400' },
  renewal_started:      { icon: <Zap size={13} />,          color: 'text-blue-400' },
  renewal_check:        { icon: <Info size={13} />,         color: 'text-slate-400' },
  challenge_created:    { icon: <Info size={13} />,         color: 'text-slate-400' },
  deploy_installed:     { icon: <CheckCircle2 size={13} />, color: 'text-emerald-400' },
  deploy_failed:        { icon: <XCircle size={13} />,      color: 'text-red-400' },
  created:              { icon: <Info size={13} />,         color: 'text-slate-400' },
  machine_created:      { icon: <Info size={13} />,         color: 'text-gem-400' },
};

export default function Logs() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'errors' | 'renewals'>('all');

  async function load() {
    setLoading(true);
    const { data } = await api.get('/logs?limit=200');
    setLogs(data);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const id = setInterval(load, 15_000);
    return () => clearInterval(id);
  }, []);

  const filtered = logs.filter(l => {
    if (filter === 'errors') return l.event_type.includes('failed') || l.event_type.includes('error');
    if (filter === 'renewals') return l.event_type.includes('provisioning') || l.event_type.includes('renewal');
    return true;
  });

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Activity Logs</h1>
          <p className="text-slate-400 text-sm mt-1">Certificate lifecycle and deployment events</p>
        </div>
        <button onClick={load} className="btn-secondary flex items-center gap-2">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="flex gap-2">
        {(['all', 'renewals', 'errors'] as const).map(f => (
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

      {loading && logs.length === 0 ? (
        <div className="flex items-center justify-center h-48">
          <RefreshCw size={20} className="animate-spin text-slate-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-12 text-center">
          <ScrollText size={40} className="text-slate-700 mx-auto mb-3" />
          <p className="text-slate-400">No log entries</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y divide-slate-800/50">
            {filtered.map((log, i) => {
              const meta = EVENT_META[log.event_type] ?? { icon: <Info size={13} />, color: 'text-slate-400' };
              return (
                <div key={log.id} className="flex gap-4 px-5 py-3.5 hover:bg-slate-800/30 transition-colors">
                  <span className={`flex-shrink-0 mt-0.5 ${meta.color}`}>{meta.icon}</span>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm ${meta.color}`}>{log.message || log.event_type}</p>
                    {log.metadata && (
                      <pre className="text-xs text-slate-600 mt-0.5 font-mono">
                        {JSON.stringify(JSON.parse(log.metadata), null, 0)}
                      </pre>
                    )}
                  </div>
                  <span className="text-xs text-slate-600 flex-shrink-0 whitespace-nowrap font-mono mt-0.5">
                    {format(new Date(log.created_at), 'MMM d, HH:mm:ss')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
