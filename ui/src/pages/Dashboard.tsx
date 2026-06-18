import { useState, useEffect } from 'react';
import { Shield, Server, CheckCircle2, AlertTriangle, XCircle, RefreshCw, TrendingUp, Clock, Search, Sparkles, ArrowRight } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import type { Stats, LogEntry, Certificate } from '../types';
import { CertStatusBadge } from '../components/StatusBadge';

function StatCard({ icon: Icon, label, value, color }: { icon: any; label: string; value: number; color: string }) {
  return (
    <div className="card p-5 flex items-center gap-4">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${color}`}>
        <Icon size={18} />
      </div>
      <div>
        <p className="text-2xl font-bold text-white">{value}</p>
        <p className="text-sm text-slate-400">{label}</p>
      </div>
    </div>
  );
}

function SecurityScoreWidget({ stats }: { stats: Stats }) {
  const navigate = useNavigate();
  const total = stats.total;
  const healthPct = total === 0 ? 100 : Math.round((stats.valid / total) * 100);
  const hasIssues = stats.expiring > 0 || stats.expired > 0 || stats.errors > 0;
  const color = healthPct >= 90 ? 'text-emerald-400' : healthPct >= 70 ? 'text-amber-400' : 'text-red-400';
  const bg = healthPct >= 90 ? 'bg-emerald-500' : healthPct >= 70 ? 'bg-amber-500' : 'bg-red-500';

  return (
    <div className="card p-5">
      <h2 className="font-semibold text-white mb-4 flex items-center gap-2">
        <Shield size={16} className="text-gem-400" />
        Fleet Health Score
      </h2>
      <div className="flex items-center gap-5 mb-4">
        <div className={`text-5xl font-black ${color}`}>{healthPct}%</div>
        <div className="flex-1">
          <div className="bg-slate-800 rounded-full h-2">
            <div className={`${bg} h-2 rounded-full transition-all duration-700`} style={{ width: `${healthPct}%` }} />
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            {stats.valid} of {total} certificate{total !== 1 ? 's' : ''} healthy
          </p>
        </div>
      </div>
      {hasIssues && (
        <div className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2 mb-3">
          Action needed: {[
            stats.expiring > 0 && `${stats.expiring} expiring`,
            stats.expired > 0 && `${stats.expired} expired`,
            stats.errors > 0 && `${stats.errors} error${stats.errors !== 1 ? 's' : ''}`,
          ].filter(Boolean).join(', ')}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => navigate('/scanner')}
          className="btn-secondary text-xs py-2 flex items-center justify-center gap-1.5"
        >
          <Search size={12} />Scan a Domain
        </button>
        <button
          onClick={() => navigate('/ai-assistant')}
          className="text-xs py-2 flex items-center justify-center gap-1.5 bg-gem-600/10 hover:bg-gem-600/20 text-gem-400 border border-gem-600/20 rounded-lg transition-colors"
        >
          <Sparkles size={12} />Ask AI
        </button>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [expiring, setExpiring] = useState<Certificate[]>([]);

  async function load() {
    const [s, l, c] = await Promise.all([
      api.get('/logs/stats').then(r => r.data),
      api.get('/logs?limit=10').then(r => r.data),
      api.get('/certificates').then(r => r.data.filter((c: Certificate) => c.status === 'expiring' || c.status === 'expired')),
    ]);
    setStats(s);
    setLogs(l);
    setExpiring(c);
  }

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener('certjem:refresh', handler);
    return () => window.removeEventListener('certjem:refresh', handler);
  }, []);

  if (!stats) return (
    <div className="flex items-center justify-center h-64">
      <RefreshCw size={20} className="animate-spin text-slate-500" />
    </div>
  );

  const eventColors: Record<string, string> = {
    provisioning_success: 'text-emerald-400',
    provisioning_failed: 'text-red-400',
    renewal_started: 'text-blue-400',
    deploy_installed: 'text-emerald-400',
    deploy_failed: 'text-red-400',
    created: 'text-slate-400',
    machine_created: 'text-gem-400',
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-slate-400 text-sm mt-1">Certificate fleet overview</p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Shield} label="Total Certs" value={stats.total} color="bg-gem-600/20 text-gem-400" />
        <StatCard icon={CheckCircle2} label="Valid" value={stats.valid} color="bg-emerald-500/20 text-emerald-400" />
        <StatCard icon={AlertTriangle} label="Expiring Soon" value={stats.expiring} color="bg-amber-500/20 text-amber-400" />
        <StatCard icon={XCircle} label="Expired / Error" value={stats.expired + stats.errors} color="bg-red-500/20 text-red-400" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Server} label="Machines" value={stats.machines} color="bg-blue-500/20 text-blue-400" />
        <StatCard icon={Server} label="Online Now" value={stats.activeMachines} color="bg-emerald-500/20 text-emerald-400" />
        <StatCard icon={TrendingUp} label="Renewals (7d)" value={stats.recentRenewals} color="bg-gem-600/20 text-gem-400" />
        <StatCard icon={Clock} label="Auto-renewing" value={stats.valid + stats.expiring} color="bg-slate-500/20 text-slate-400" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SecurityScoreWidget stats={stats} />

        {/* Quick actions */}
        <div className="card p-5 lg:col-span-2">
          <h2 className="font-semibold text-white mb-3 flex items-center gap-2">
            <ArrowRight size={16} className="text-slate-400" />
            Get Started
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { title: 'Add a Certificate', desc: 'Request a free SSL cert from Let\'s Encrypt', href: '/certificates', icon: Shield, color: 'text-gem-400' },
              { title: 'Scan a Domain', desc: 'Check SSL, security headers, and HTTPS setup', href: '/scanner', icon: Search, color: 'text-blue-400' },
              { title: 'Register a Machine', desc: 'Deploy certs automatically via the agent', href: '/machines', icon: Server, color: 'text-emerald-400' },
              { title: 'Ask AI', desc: 'Get beginner-friendly security guidance', href: '/ai-assistant', icon: Sparkles, color: 'text-amber-400' },
            ].map(({ title, desc, href, icon: Icon, color }) => (
              <a key={href} href={href} className="flex items-start gap-3 p-3 rounded-lg bg-slate-800/50 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 transition-colors group">
                <Icon size={16} className={`${color} flex-shrink-0 mt-0.5`} />
                <div>
                  <p className="text-sm font-medium text-white group-hover:text-gem-300 transition-colors">{title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                </div>
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Attention needed */}
        <div className="card p-5">
          <h2 className="font-semibold text-white mb-4 flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-400" />
            Needs Attention
          </h2>
          {expiring.length === 0 ? (
            <div className="text-center py-8">
              <CheckCircle2 size={32} className="text-emerald-400 mx-auto mb-2" />
              <p className="text-slate-400 text-sm">All certificates are healthy</p>
            </div>
          ) : (
            <div className="space-y-2">
              {expiring.map(cert => (
                <div key={cert.id} className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                  <div>
                    <p className="font-medium text-sm text-white">{cert.name}</p>
                    <p className="text-xs text-slate-500">
                      {cert.expires_at
                        ? `Expires ${formatDistanceToNow(new Date(cert.expires_at), { addSuffix: true })}`
                        : 'No expiry date'}
                    </p>
                  </div>
                  <CertStatusBadge status={cert.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Activity feed */}
        <div className="card p-5">
          <h2 className="font-semibold text-white mb-4 flex items-center gap-2">
            <Clock size={16} className="text-slate-400" />
            Recent Activity
          </h2>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {logs.map(log => (
              <div key={log.id} className="flex gap-3 text-sm">
                <span className="text-slate-600 text-xs whitespace-nowrap mt-0.5">
                  {formatDistanceToNow(new Date(log.created_at), { addSuffix: true })}
                </span>
                <span className={`${eventColors[log.event_type] ?? 'text-slate-400'} flex-1`}>
                  {log.message}
                </span>
              </div>
            ))}
            {logs.length === 0 && <p className="text-slate-500 text-sm">No activity yet</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
