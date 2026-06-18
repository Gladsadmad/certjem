import { CheckCircle2, AlertTriangle, XCircle, Clock, Loader2, Circle } from 'lucide-react';
import type { CertStatus, MachineStatus } from '../types';

export function CertStatusBadge({ status }: { status: CertStatus }) {
  const map: Record<CertStatus, { cls: string; icon: React.ReactNode; label: string }> = {
    valid:        { cls: 'badge-valid',        icon: <CheckCircle2 size={11} />, label: 'Valid' },
    expiring:     { cls: 'badge-expiring',     icon: <AlertTriangle size={11} />, label: 'Expiring Soon' },
    expired:      { cls: 'badge-expired',      icon: <XCircle size={11} />, label: 'Expired' },
    pending:      { cls: 'badge-pending',      icon: <Clock size={11} />, label: 'Pending' },
    provisioning: { cls: 'badge-provisioning', icon: <Loader2 size={11} className="animate-spin" />, label: 'Provisioning' },
    error:        { cls: 'badge-error',        icon: <XCircle size={11} />, label: 'Error' },
  };
  const { cls, icon, label } = map[status] ?? map.pending;
  return <span className={cls}>{icon}{label}</span>;
}

export function MachineStatusBadge({ status, lastSeen }: { status: MachineStatus; lastSeen: string | null }) {
  const isOnline = lastSeen && (Date.now() - new Date(lastSeen).getTime()) < 3_600_000;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full border ${
      isOnline ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20' : 'bg-slate-500/15 text-slate-400 border-slate-500/20'
    }`}>
      <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
      {isOnline ? 'Online' : 'Offline'}
    </span>
  );
}
