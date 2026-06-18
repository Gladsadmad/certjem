import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useEffect, useRef } from 'react';
import {
  LayoutDashboard, Shield, Server, Package, ScrollText,
  Settings, LogOut, Search, Sparkles,
} from 'lucide-react';

const nav = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/certificates', icon: Shield, label: 'Certificates' },
  { to: '/machines', icon: Server, label: 'Machines' },
  { to: '/ca-bundles', icon: Package, label: 'CA Bundles' },
  { to: '/scanner', icon: Search, label: 'Security Scanner' },
  { to: '/ai-assistant', icon: Sparkles, label: 'AI Assistant' },
  { to: '/logs', icon: ScrollText, label: 'Activity Logs' },
];

export default function Layout() {
  const navigate = useNavigate();
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'cert_updated') {
          // Trigger a page refresh signal via custom event
          window.dispatchEvent(new CustomEvent('certjem:refresh', { detail: msg.data }));
        }
      } catch {}
    };
    return () => ws.close();
  }, []);

  function logout() {
    localStorage.removeItem('certjem_token');
    localStorage.removeItem('certjem_user');
    navigate('/login');
  }

  const user = JSON.parse(localStorage.getItem('certjem_user') || '{}');

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="w-60 flex-shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col">
        {/* Logo */}
        <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-800">
          <div className="w-8 h-8 flex-shrink-0">
            <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
              <polygon points="16,2 28,10 28,22 16,30 4,22 4,10" fill="#7c3aed" opacity="0.9"/>
              <polygon points="16,6 24,11 24,21 16,26 8,21 8,11" fill="#a78bfa" opacity="0.5"/>
              <polygon points="16,10 20,13 20,19 16,22 12,19 12,13" fill="white" opacity="0.95"/>
            </svg>
          </div>
          <div>
            <span className="font-bold text-white tracking-tight">CertJem</span>
            <p className="text-xs text-slate-500">Certificate Manager</p>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {nav.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-gem-600/20 text-gem-400 border border-gem-600/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Bottom */}
        <div className="px-3 py-4 border-t border-slate-800 space-y-0.5">
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                isActive
                  ? 'bg-gem-600/20 text-gem-400 border border-gem-600/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`
            }
          >
            <Settings size={16} />
            Settings
          </NavLink>
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-all"
          >
            <LogOut size={16} />
            Sign out
          </button>
          <div className="px-3 pt-2 text-xs text-slate-600 truncate">{user.email}</div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-7xl mx-auto px-6 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
