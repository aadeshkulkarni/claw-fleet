const BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

function headers(): Record<string, string> {
  const key = localStorage.getItem('adminKey') || '';
  return { 'Content-Type': 'application/json', 'X-Admin-Key': key };
}

async function request(path: string, opts: RequestInit = {}) {
  const res = await fetch(`${BASE}${path}`, { ...opts, headers: { ...headers(), ...opts.headers } });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status}: ${body}`);
  }
  return res.json();
}

export const api = {
  getRuntimes: () => request('/runtime/status'),
  stopRuntime: (id: string) => request('/runtime/stop', { method: 'POST', body: JSON.stringify({ slack_user_id: id }) }),
  stopAllRuntimes: () => request('/runtime/stop-all', { method: 'POST' }),

  getKillSwitch: () => request('/admin/kill-switch'),
  setGlobalKill: (enabled: boolean) => request('/admin/kill-switch/global', { method: 'POST', body: JSON.stringify({ enabled }) }),

  getUsers: () => request('/admin/users'),
  disableUser: (id: string) => request('/admin/kill-switch/user/disable', { method: 'POST', body: JSON.stringify({ slack_user_id: id }) }),
  enableUser: (id: string) => request('/admin/kill-switch/user/enable', { method: 'POST', body: JSON.stringify({ slack_user_id: id }) }),

  getAuditEvents: (userId?: string, limit = 50) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (userId) params.set('slack_user_id', userId);
    return request(`/audit/events?${params}`);
  },
};
