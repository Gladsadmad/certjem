export type CertStatus = 'pending' | 'provisioning' | 'valid' | 'expiring' | 'expired' | 'error';
export type MachineStatus = 'active' | 'inactive' | 'error';
export type DeployStatus = 'pending' | 'installed' | 'failed';

export interface Certificate {
  id: number;
  name: string;
  domains: string;
  cert_pem?: string;
  chain_pem?: string;
  has_key?: boolean;
  status: CertStatus;
  challenge_type: 'http' | 'dns';
  auto_renew: number;
  expires_at: string | null;
  issued_at: string | null;
  last_renewed_at: string | null;
  error_message: string | null;
  machine_count?: number;
  created_at: string;
  updated_at: string;
}

export interface Machine {
  id: number;
  name: string;
  hostname: string | null;
  os: string | null;
  api_key: string;
  status: MachineStatus;
  last_seen_at: string | null;
  ip_address: string | null;
  agent_version: string | null;
  cert_count: number;
  installed_count: number;
  created_at: string;
}

export interface CaBundle {
  id: number;
  name: string;
  description: string | null;
  bundle_pem: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface LogEntry {
  id: number;
  certificate_id: number | null;
  event_type: string;
  message: string | null;
  metadata: string | null;
  created_at: string;
}

export interface Stats {
  total: number;
  valid: number;
  expiring: number;
  expired: number;
  errors: number;
  machines: number;
  activeMachines: number;
  recentRenewals: number;
}

export interface User {
  id: number;
  email: string;
  role: string;
}
