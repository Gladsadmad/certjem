import { useState, useEffect } from 'react';
import { Save, RefreshCw, AlertCircle, CheckCircle2, Sparkles, Eye, EyeOff } from 'lucide-react';
import api from '../api/client';

export default function Settings() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [aiKeyInput, setAiKeyInput] = useState('');
  const [aiTestMsg, setAiTestMsg] = useState('');
  const [aiTesting, setAiTesting] = useState(false);

  useEffect(() => {
    api.get('/settings').then(r => { setSettings(r.data); setLoading(false); });
  }, []);

  function set(key: string, value: string) {
    setSettings(s => ({ ...s, [key]: value }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload: Record<string, string> = { ...settings };
      if (aiKeyInput.trim() && aiKeyInput !== '••••••••') {
        payload.anthropic_api_key = aiKeyInput.trim();
      }
      await api.patch('/settings', payload);
      setSaved(true);
      if (aiKeyInput.trim()) setAiKeyInput('');
      setTimeout(() => setSaved(false), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function testAiKey() {
    const key = aiKeyInput.trim();
    if (!key || key === '••••••••') { setAiTestMsg('Enter your Anthropic API key first'); return; }
    setAiTesting(true);
    setAiTestMsg('');
    // Save first, then test
    await api.patch('/settings', { anthropic_api_key: key });
    try {
      const { data } = await api.post('/ai/chat', { message: 'Say "API key is working!" in 5 words.', history: [] });
      setAiTestMsg(data.reply ? 'Connection successful!' : 'Connected but got empty response');
    } catch (err: any) {
      setAiTestMsg(err.response?.data?.error || 'Connection failed');
    } finally {
      setAiTesting(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg('');
    try {
      await api.post('/auth/change-password', { currentPassword: currentPw, newPassword: newPw });
      setPwMsg('Password changed successfully');
      setCurrentPw(''); setNewPw('');
    } catch (err: any) {
      setPwMsg(err.response?.data?.error || 'Failed');
    }
  }

  if (loading) return <div className="flex items-center justify-center h-48"><RefreshCw size={20} className="animate-spin text-slate-500" /></div>;

  return (
    <div className="space-y-6 animate-fade-in max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-white">Settings</h1>
        <p className="text-slate-400 text-sm mt-1">Configure CertJem behavior</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-3 py-2 text-sm">
          <AlertCircle size={14} />{error}
        </div>
      )}
      {saved && (
        <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg px-3 py-2 text-sm">
          <CheckCircle2 size={14} />Settings saved
        </div>
      )}

      <form onSubmit={save} className="space-y-6">
        {/* ACME */}
        <div className="card p-5 space-y-4">
          <h2 className="font-semibold text-white">Let's Encrypt / ACME</h2>

          <div>
            <label className="label">Contact Email</label>
            <input className="input" type="email" placeholder="admin@yourdomain.com"
              value={settings.acme_email || ''} onChange={e => set('acme_email', e.target.value)} />
            <p className="text-xs text-slate-600 mt-1">Used for Let's Encrypt account and expiry notifications</p>
          </div>

          <div>
            <label className="label">ACME Directory URL</label>
            <input className="input font-mono text-sm"
              value={settings.acme_directory || ''} onChange={e => set('acme_directory', e.target.value)} />
            <div className="flex gap-3 mt-1.5">
              <button type="button" className="text-xs text-gem-400 hover:underline"
                onClick={() => set('acme_directory', 'https://acme-v02.api.letsencrypt.org/directory')}>
                Production
              </button>
              <button type="button" className="text-xs text-amber-400 hover:underline"
                onClick={() => set('acme_directory', 'https://acme-staging-v02.api.letsencrypt.org/directory')}>
                Staging (testing)
              </button>
            </div>
          </div>

          <div>
            <label className="label">Renew this many days before expiry</label>
            <input className="input" type="number" min="7" max="60"
              value={settings.renewal_days_before || '30'} onChange={e => set('renewal_days_before', e.target.value)} />
          </div>
        </div>

        {/* AI Assistant */}
        <div className="card p-5 space-y-4">
          <h2 className="font-semibold text-white flex items-center gap-2">
            <Sparkles size={16} className="text-gem-400" />AI Assistant
          </h2>
          <p className="text-xs text-slate-500">
            Enables the AI Security Assistant and "Explain with AI" button in the Security Scanner.
            Get your API key at{' '}
            <a href="https://console.anthropic.com" target="_blank" rel="noopener noreferrer" className="text-gem-400 hover:underline">
              console.anthropic.com
            </a>
          </p>
          <div>
            <label className="label">Anthropic API Key</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  className="input pr-10"
                  type={showApiKey ? 'text' : 'password'}
                  placeholder="sk-ant-…"
                  value={aiKeyInput || (settings.anthropic_api_key === '••••••••' ? '••••••••' : '')}
                  onChange={e => setAiKeyInput(e.target.value)}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                  onClick={() => setShowApiKey(v => !v)}
                >
                  {showApiKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              <button
                type="button"
                onClick={testAiKey}
                disabled={aiTesting || (!aiKeyInput.trim() && settings.anthropic_api_key !== '••••••••')}
                className="btn-secondary px-4 whitespace-nowrap"
              >
                {aiTesting ? <RefreshCw size={14} className="animate-spin" /> : 'Test'}
              </button>
            </div>
            {aiTestMsg && (
              <p className={`text-xs mt-1.5 ${aiTestMsg.includes('success') ? 'text-emerald-400' : 'text-red-400'}`}>
                {aiTestMsg}
              </p>
            )}
            <p className="text-xs text-slate-600 mt-1">
              {settings.anthropic_api_key === '••••••••' ? 'API key is set. Enter a new key to replace it.' : 'No API key configured.'}
            </p>
          </div>
        </div>

        {/* Notifications */}
        <div className="card p-5 space-y-4">
          <h2 className="font-semibold text-white">Email Notifications</h2>
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={settings.notifications_enabled === 'true'}
              onChange={e => set('notifications_enabled', String(e.target.checked))}
              className="w-4 h-4 rounded accent-gem-600" />
            <span className="text-sm text-slate-300">Enable email notifications for expiry and renewal events</span>
          </label>
          {settings.notifications_enabled === 'true' && (
            <div className="grid grid-cols-2 gap-4 pt-2">
              <div className="col-span-2 sm:col-span-1">
                <label className="label">SMTP Host</label>
                <input className="input" placeholder="smtp.gmail.com" value={settings.smtp_host || ''} onChange={e => set('smtp_host', e.target.value)} />
              </div>
              <div>
                <label className="label">SMTP Port</label>
                <input className="input" type="number" placeholder="587" value={settings.smtp_port || ''} onChange={e => set('smtp_port', e.target.value)} />
              </div>
              <div>
                <label className="label">SMTP User</label>
                <input className="input" value={settings.smtp_user || ''} onChange={e => set('smtp_user', e.target.value)} />
              </div>
              <div>
                <label className="label">SMTP Password</label>
                <input className="input" type="password" placeholder="Current password hidden"
                  onChange={e => set('smtp_pass', e.target.value)} />
              </div>
              <div className="col-span-2">
                <label className="label">From Address</label>
                <input className="input" type="email" placeholder="certjem@yourdomain.com" value={settings.smtp_from || ''} onChange={e => set('smtp_from', e.target.value)} />
              </div>
            </div>
          )}
        </div>

        <button type="submit" className="btn-primary flex items-center gap-2" disabled={saving}>
          {saving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
          Save Settings
        </button>
      </form>

      {/* Change Password */}
      <div className="card p-5">
        <h2 className="font-semibold text-white mb-4">Change Password</h2>
        {pwMsg && (
          <div className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm mb-4 border ${
            pwMsg.includes('successfully')
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
              : 'bg-red-500/10 border-red-500/20 text-red-400'
          }`}>
            {pwMsg.includes('successfully') ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            {pwMsg}
          </div>
        )}
        <form onSubmit={changePassword} className="space-y-4">
          <div>
            <label className="label">Current Password</label>
            <input className="input" type="password" value={currentPw} onChange={e => setCurrentPw(e.target.value)} required />
          </div>
          <div>
            <label className="label">New Password</label>
            <input className="input" type="password" value={newPw} onChange={e => setNewPw(e.target.value)} minLength={8} required placeholder="At least 8 characters" />
          </div>
          <button type="submit" className="btn-secondary">Update Password</button>
        </form>
      </div>

      {/* About */}
      <div className="card p-5">
        <h2 className="font-semibold text-white mb-2">About CertJem</h2>
        <p className="text-sm text-slate-400">Version 1.0.0</p>
        <p className="text-xs text-slate-600 mt-1">
          Automated Let's Encrypt certificate management and CA distribution for your fleet.
        </p>
      </div>
    </div>
  );
}
