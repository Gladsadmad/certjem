export interface User {
  id: number;
  email: string;
  password_hash: string;
  role: string;
  created_at: string;
}

export interface Certificate {
  id: number;
  name: string;
  domains: string; // JSON array
  cert_pem: string | null;
  key_pem: string | null;
  chain_pem: string | null;
  status: 'pending' | 'provisioning' | 'valid' | 'expiring' | 'expired' | 'error';
  challenge_type: 'http' | 'dns';
  auto_renew: number;
  expires_at: string | null;
  issued_at: string | null;
  last_renewed_at: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface Machine {
  id: number;
  name: string;
  hostname: string | null;
  os: string | null;
  api_key: string;
  status: 'active' | 'inactive' | 'error';
  last_seen_at: string | null;
  ip_address: string | null;
  agent_version: string | null;
  created_at: string;
}

export interface MachineCertificate {
  id: number;
  machine_id: number;
  certificate_id: number;
  install_path: string | null;
  status: 'pending' | 'installed' | 'failed';
  installed_at: string | null;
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

export interface RenewalLog {
  id: number;
  certificate_id: number | null;
  event_type: string;
  message: string | null;
  metadata: string | null;
  created_at: string;
}

export interface JwtPayload {
  userId: number;
  email: string;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
      machine?: Machine;
    }
  }
}
