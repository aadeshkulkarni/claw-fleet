import { Router } from 'express';

export const dashboardRouter = Router();

dashboardRouter.get('/', (_req, res) => {
  res.send(DASHBOARD_HTML);
});

const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ClawFleet Admin</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f1117; color: #e1e4e8; min-height: 100vh; }
    .container { max-width: 1100px; margin: 0 auto; padding: 24px; }
    h1 { font-size: 1.5rem; font-weight: 600; margin-bottom: 8px; }
    .subtitle { color: #8b949e; font-size: 0.875rem; margin-bottom: 24px; }
    .auth-bar { display: flex; gap: 8px; margin-bottom: 24px; align-items: center; }
    .auth-bar input { flex: 1; max-width: 320px; padding: 8px 12px; background: #161b22; border: 1px solid #30363d; border-radius: 6px; color: #e1e4e8; font-size: 0.875rem; }
    .auth-bar button { padding: 8px 16px; background: #238636; border: none; border-radius: 6px; color: #fff; font-weight: 500; cursor: pointer; font-size: 0.875rem; }
    .auth-bar button:hover { background: #2ea043; }
    .auth-bar .status { font-size: 0.75rem; color: #8b949e; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; }
    @media (max-width: 768px) { .grid { grid-template-columns: 1fr; } }
    .card { background: #161b22; border: 1px solid #30363d; border-radius: 8px; padding: 16px; }
    .card h2 { font-size: 0.875rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #8b949e; margin-bottom: 12px; }
    .card .big-number { font-size: 2rem; font-weight: 700; }
    .kill-switch { display: flex; gap: 12px; align-items: center; margin-top: 12px; }
    .kill-switch button { padding: 6px 14px; border: none; border-radius: 6px; font-weight: 500; cursor: pointer; font-size: 0.8rem; }
    .btn-danger { background: #da3633; color: #fff; }
    .btn-danger:hover { background: #f85149; }
    .btn-success { background: #238636; color: #fff; }
    .btn-success:hover { background: #2ea043; }
    .btn-outline { background: transparent; border: 1px solid #30363d; color: #e1e4e8; }
    .btn-outline:hover { border-color: #8b949e; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 12px; font-size: 0.7rem; font-weight: 600; }
    .badge-green { background: #0d3117; color: #3fb950; }
    .badge-red { background: #3d1114; color: #f85149; }
    .badge-yellow { background: #3d2e00; color: #d29922; }
    .badge-gray { background: #1c2028; color: #8b949e; }
    table { width: 100%; border-collapse: collapse; font-size: 0.8rem; }
    th { text-align: left; padding: 8px; border-bottom: 1px solid #30363d; color: #8b949e; font-weight: 500; }
    td { padding: 8px; border-bottom: 1px solid #21262d; }
    .section { margin-bottom: 24px; }
    .section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .section-header h2 { font-size: 1rem; }
    .user-actions { display: flex; gap: 6px; }
    .user-actions button { padding: 4px 10px; font-size: 0.7rem; }
    .empty { color: #484f58; text-align: center; padding: 24px; }
    .refresh-bar { display: flex; gap: 8px; align-items: center; }
    .auto-label { font-size: 0.75rem; color: #484f58; }
  </style>
</head>
<body>
  <div class="container">
    <h1>ClawFleet Admin Dashboard</h1>
    <p class="subtitle">Per-employee isolated runtime management</p>

    <div class="auth-bar">
      <input type="password" id="apiKey" placeholder="Admin API Key" />
      <button onclick="authenticate()">Connect</button>
      <span class="status" id="authStatus"></span>
    </div>

    <div class="grid">
      <div class="card">
        <h2>Global Kill Switch</h2>
        <div id="killSwitchStatus" class="big-number">—</div>
        <div class="kill-switch">
          <button class="btn-danger" onclick="toggleGlobalKill(true)">Activate Kill</button>
          <button class="btn-success" onclick="toggleGlobalKill(false)">Deactivate</button>
        </div>
      </div>
      <div class="card">
        <h2>Active Runtimes</h2>
        <div id="runtimeCount" class="big-number">—</div>
        <div class="kill-switch">
          <button class="btn-outline" onclick="refreshAll()">Refresh</button>
          <button class="btn-danger" onclick="stopAll()">Stop All</button>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-header">
        <h2>Runtimes</h2>
        <div class="refresh-bar">
          <span class="auto-label" id="lastRefresh"></span>
        </div>
      </div>
      <div class="card">
        <table>
          <thead><tr><th>User</th><th>Container</th><th>Status</th><th>Endpoint</th><th>Actions</th></tr></thead>
          <tbody id="runtimesTable"><tr><td colspan="5" class="empty">Click Connect to load</td></tr></tbody>
        </table>
      </div>
    </div>

    <div class="section">
      <div class="section-header">
        <h2>Audit Log</h2>
        <div class="refresh-bar">
          <input type="text" id="auditUserFilter" placeholder="Filter by user ID" style="padding:4px 8px;background:#161b22;border:1px solid #30363d;border-radius:4px;color:#e1e4e8;font-size:0.8rem;width:160px" />
          <button class="btn-outline" onclick="loadAudit()" style="padding:4px 10px;font-size:0.75rem">Filter</button>
        </div>
      </div>
      <div class="card">
        <table>
          <thead><tr><th>Time</th><th>User</th><th>Tool</th><th>Decision</th><th>Status</th><th>Latency</th><th>Error</th></tr></thead>
          <tbody id="auditTable"><tr><td colspan="7" class="empty">Click Connect to load</td></tr></tbody>
        </table>
      </div>
    </div>

    <div class="section">
      <div class="section-header">
        <h2>User Management</h2>
      </div>
      <div class="card">
        <div style="display:flex;gap:8px;margin-bottom:12px">
          <input type="text" id="userIdInput" placeholder="Slack User ID (e.g. U07J7PJA7QR)" style="flex:1;padding:8px 12px;background:#0d1117;border:1px solid #30363d;border-radius:6px;color:#e1e4e8;font-size:0.85rem" />
          <button class="btn-danger" onclick="disableUser()" style="font-size:0.8rem">Disable</button>
          <button class="btn-success" onclick="enableUser()" style="font-size:0.8rem">Enable</button>
          <button class="btn-outline" onclick="stopUser()" style="font-size:0.8rem">Stop Runtime</button>
        </div>
        <div id="disabledUsers"></div>
      </div>
    </div>
  </div>

  <script>
    let adminKey = '';
    const BASE = window.location.origin;

    function headers() {
      return { 'Content-Type': 'application/json', 'X-Admin-Key': adminKey };
    }

    async function authenticate() {
      adminKey = document.getElementById('apiKey').value;
      try {
        const res = await fetch(BASE + '/admin/kill-switch', { headers: headers() });
        if (!res.ok) throw new Error('Invalid key');
        document.getElementById('authStatus').textContent = 'Connected';
        document.getElementById('authStatus').style.color = '#3fb950';
        refreshAll();
      } catch {
        document.getElementById('authStatus').textContent = 'Auth failed';
        document.getElementById('authStatus').style.color = '#f85149';
      }
    }

    async function refreshAll() {
      await Promise.all([loadKillSwitch(), loadRuntimes(), loadAudit()]);
      document.getElementById('lastRefresh').textContent = 'Updated ' + new Date().toLocaleTimeString();
    }

    async function loadKillSwitch() {
      try {
        const res = await fetch(BASE + '/admin/kill-switch', { headers: headers() });
        const data = await res.json();
        const el = document.getElementById('killSwitchStatus');
        if (data.global_kill) {
          el.innerHTML = '<span class="badge badge-red">ACTIVE</span>';
        } else {
          el.innerHTML = '<span class="badge badge-green">INACTIVE</span>';
        }
        const disabled = data.disabled_users || [];
        document.getElementById('disabledUsers').innerHTML = disabled.length
          ? '<p style="font-size:0.8rem;color:#8b949e">Disabled users: ' + disabled.map(u => '<span class="badge badge-red">' + u + '</span>').join(' ') + '</p>'
          : '<p style="font-size:0.8rem;color:#484f58">No disabled users</p>';
      } catch {}
    }

    async function loadRuntimes() {
      try {
        const res = await fetch(BASE + '/runtime/status');
        const data = await res.json();
        document.getElementById('runtimeCount').textContent = data.filter(r => r.status === 'running').length;
        const tbody = document.getElementById('runtimesTable');
        if (!data.length) {
          tbody.innerHTML = '<tr><td colspan="5" class="empty">No runtimes</td></tr>';
          return;
        }
        tbody.innerHTML = data.map(r => '<tr>' +
          '<td>' + r.slack_user_id + '</td>' +
          '<td style="font-family:monospace;font-size:0.75rem">' + r.runtime_id + '</td>' +
          '<td><span class="badge ' + (r.status === 'running' ? 'badge-green' : 'badge-gray') + '">' + r.status + '</span></td>' +
          '<td style="font-family:monospace;font-size:0.75rem">' + (r.endpoint || '—') + '</td>' +
          '<td class="user-actions"><button class="btn-outline" onclick="stopUserRuntime(\\'' + r.slack_user_id + '\\')">Stop</button></td>' +
        '</tr>').join('');
      } catch {}
    }

    async function loadAudit() {
      try {
        const userId = document.getElementById('auditUserFilter').value;
        let url = BASE + '/audit/events?limit=50';
        if (userId) url += '&slack_user_id=' + userId;
        const res = await fetch(url);
        const data = await res.json();
        const tbody = document.getElementById('auditTable');
        if (!data.length) {
          tbody.innerHTML = '<tr><td colspan="7" class="empty">No audit events</td></tr>';
          return;
        }
        tbody.innerHTML = data.map(e => {
          const time = new Date(e.timestamp).toLocaleString();
          const decBadge = e.decision === 'allow' ? 'badge-green' : 'badge-red';
          const stsBadge = e.status === 'success' ? 'badge-green' : e.status === 'error' ? 'badge-red' : 'badge-yellow';
          return '<tr>' +
            '<td style="white-space:nowrap">' + time + '</td>' +
            '<td style="font-family:monospace;font-size:0.75rem">' + e.slack_user_id + '</td>' +
            '<td>' + e.tool_name + '</td>' +
            '<td><span class="badge ' + decBadge + '">' + e.decision + '</span></td>' +
            '<td><span class="badge ' + stsBadge + '">' + e.status + '</span></td>' +
            '<td>' + e.latency_ms + 'ms</td>' +
            '<td style="font-size:0.75rem;color:#f85149">' + (e.error_message || '') + '</td>' +
          '</tr>';
        }).join('');
      } catch {}
    }

    async function toggleGlobalKill(enabled) {
      if (enabled && !confirm('ACTIVATE global kill switch? This will stop ALL runtimes.')) return;
      await fetch(BASE + '/admin/kill-switch/global', { method: 'POST', headers: headers(), body: JSON.stringify({ enabled }) });
      refreshAll();
    }

    async function stopAll() {
      if (!confirm('Stop ALL runtime containers?')) return;
      await fetch(BASE + '/runtime/stop-all', { method: 'POST', headers: headers() });
      refreshAll();
    }

    async function disableUser() {
      const id = document.getElementById('userIdInput').value;
      if (!id) return;
      await fetch(BASE + '/admin/kill-switch/user/disable', { method: 'POST', headers: headers(), body: JSON.stringify({ slack_user_id: id }) });
      refreshAll();
    }

    async function enableUser() {
      const id = document.getElementById('userIdInput').value;
      if (!id) return;
      await fetch(BASE + '/admin/kill-switch/user/enable', { method: 'POST', headers: headers(), body: JSON.stringify({ slack_user_id: id }) });
      refreshAll();
    }

    async function stopUser() {
      const id = document.getElementById('userIdInput').value;
      if (!id) return;
      await fetch(BASE + '/runtime/stop', { method: 'POST', headers: headers(), body: JSON.stringify({ slack_user_id: id }) });
      refreshAll();
    }

    async function stopUserRuntime(id) {
      await fetch(BASE + '/runtime/stop', { method: 'POST', headers: headers(), body: JSON.stringify({ slack_user_id: id }) });
      refreshAll();
    }
  </script>
</body>
</html>`;
