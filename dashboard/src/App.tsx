import { useState, useEffect, useCallback, createContext, useContext, type ReactNode } from 'react';
import { api } from './api';
import {
  Shield, ShieldOff, Square, Users, Activity, FileText,
  LogOut, RefreshCw, ChevronLeft, ChevronRight, Search,
  Power, UserX, UserCheck, Loader2, Sun, Moon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/*  Theme                                                              */
/* ------------------------------------------------------------------ */

const ThemeCtx = createContext<{ dark: boolean; toggle: () => void }>({ dark: true, toggle: () => {} });

function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));

  const toggle = useCallback(() => {
    setDark((d) => {
      const next = !d;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('theme', next ? 'dark' : 'light');
      return next;
    });
  }, []);

  return <ThemeCtx.Provider value={{ dark, toggle }}>{children}</ThemeCtx.Provider>;
}

/* ------------------------------------------------------------------ */
/*  Shared primitives                                                  */
/* ------------------------------------------------------------------ */

function Glass({ children, className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border backdrop-blur-xl',
        'bg-white/60 border-black/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.06)]',
        'dark:bg-white/[0.03] dark:border-white/[0.08] dark:shadow-[0_8px_32px_rgba(0,0,0,0.4)]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

function Btn({
  children, variant = 'default', size = 'md', loading = false, className, ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'danger' | 'ghost' | 'active';
  size?: 'sm' | 'md';
  loading?: boolean;
}) {
  const base = 'inline-flex items-center justify-center gap-1.5 font-medium transition-all duration-200 ease-out cursor-pointer select-none disabled:opacity-40 disabled:pointer-events-none rounded-xl';
  const sizes = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm' };
  const variants: Record<string, string> = {
    default: cn(
      'border bg-black/[0.03] border-black/[0.08] text-zinc-600 hover:bg-black/[0.06] hover:border-black/[0.12] hover:text-zinc-900 active:scale-[0.97]',
      'dark:bg-white/[0.03] dark:border-white/[0.08] dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:border-white/[0.15] dark:hover:text-white',
    ),
    danger: cn(
      'border border-red-500/30 bg-red-500/8 text-red-600 hover:bg-red-500/15 hover:border-red-500/50 active:scale-[0.97]',
      'dark:text-red-400 dark:hover:text-red-300',
    ),
    ghost: cn(
      'text-zinc-400 hover:text-zinc-700 hover:bg-black/[0.04] active:scale-[0.97]',
      'dark:text-zinc-500 dark:hover:text-zinc-300 dark:hover:bg-white/[0.06]',
    ),
    active: cn(
      'border border-black/15 bg-black/[0.06] text-zinc-900 shadow-[0_0_20px_rgba(0,0,0,0.04)]',
      'dark:border-white/20 dark:bg-white/10 dark:text-white dark:shadow-[0_0_20px_rgba(255,255,255,0.05)]',
    ),
  };
  return (
    <button className={cn(base, sizes[size], variants[variant], className)} disabled={loading || props.disabled} {...props}>
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
      {children}
    </button>
  );
}

function Badge({ children, variant = 'default' }: { children: ReactNode; variant?: 'success' | 'danger' | 'warn' | 'default' }) {
  const styles: Record<string, string> = {
    success: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400',
    danger: 'bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400',
    warn: 'bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400',
    default: cn('bg-black/[0.04] text-zinc-500 border-black/[0.06]', 'dark:bg-white/5 dark:text-zinc-400 dark:border-white/10'),
  };
  return (
    <span className={cn('inline-flex items-center px-2.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider border whitespace-nowrap', styles[variant])}>
      {children}
    </span>
  );
}

function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'rounded-xl px-3.5 py-2 text-sm outline-none transition-all duration-200 border',
        'bg-white/80 border-black/[0.08] text-zinc-800 placeholder:text-zinc-400',
        'hover:border-black/[0.15]',
        'focus:border-black/[0.2] focus:bg-white focus:shadow-[0_0_0_3px_rgba(0,0,0,0.04)]',
        'dark:bg-white/[0.03] dark:border-white/[0.08] dark:text-zinc-200 dark:placeholder:text-zinc-600',
        'dark:hover:border-white/[0.15]',
        'dark:focus:border-white/[0.2] dark:focus:bg-white/[0.06] dark:focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]',
        className,
      )}
      {...props}
    />
  );
}

type PageSize = 10 | 25 | 50;

function Pagination({ page, pageSize, total, onPage, onPageSize }: {
  page: number; pageSize: PageSize; total: number;
  onPage: (p: number) => void; onPageSize: (s: PageSize) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
      <div className="flex items-center gap-1.5 text-xs text-zinc-400 dark:text-zinc-500">
        <span className="mr-1">Rows</span>
        {([10, 25, 50] as PageSize[]).map((s) => (
          <button
            key={s}
            onClick={() => { onPageSize(s); onPage(1); }}
            className={cn(
              'px-2 py-1 rounded-lg transition-all duration-200 cursor-pointer',
              s === pageSize
                ? 'bg-black/8 text-zinc-900 dark:bg-white/10 dark:text-white'
                : 'hover:bg-black/[0.04] text-zinc-400 hover:text-zinc-700 dark:hover:bg-white/[0.06] dark:text-zinc-500 dark:hover:text-zinc-300',
            )}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 text-xs text-zinc-400 dark:text-zinc-500">
        <span>{page} / {totalPages}</span>
        <Btn variant="ghost" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="w-3.5 h-3.5" />
        </Btn>
        <Btn variant="ghost" size="sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          <ChevronRight className="w-3.5 h-3.5" />
        </Btn>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Data list: responsive table (desktop) → cards (mobile)             */
/* ------------------------------------------------------------------ */

const ROW_H = 49;
const MIN_ROWS = 10;

interface Column<T> {
  key: string;
  label: string;
  width?: string;
  align?: 'left' | 'right';
  hideOnMobile?: boolean;
  render: (row: T) => ReactNode;
}

function DataList<T>({ columns, data, rowKey, pageSize, page, total, onPage, onPageSize, emptyText = 'No data' }: {
  columns: Column<T>[];
  data: T[];
  rowKey: (row: T, index: number) => string;
  pageSize: PageSize;
  page: number;
  total: number;
  onPage: (p: number) => void;
  onPageSize: (s: PageSize) => void;
  emptyText?: string;
}) {
  const minH = MIN_ROWS * ROW_H;
  const mobileColumns = columns.filter((c) => !c.hideOnMobile);

  return (
    <Glass className="overflow-hidden">
      {/* Desktop table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full table-fixed">
          <thead>
            <tr className="border-b border-black/[0.06] dark:border-white/[0.08]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    'px-5 py-3.5 text-[11px] font-semibold uppercase tracking-widest',
                    'text-zinc-400 dark:text-zinc-500',
                    col.align === 'right' ? 'text-right' : 'text-left',
                    col.width,
                  )}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody style={{ minHeight: minH }}>
            {data.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="text-center text-zinc-400 dark:text-zinc-600 text-sm" style={{ height: minH }}>
                  {emptyText}
                </td>
              </tr>
            )}
            {data.map((row, i) => (
              <tr
                key={rowKey(row, i)}
                className={cn(
                  'border-b last:border-0 transition-colors duration-150',
                  'border-black/[0.04] hover:bg-black/[0.02]',
                  'dark:border-white/[0.06] dark:hover:bg-white/[0.03]',
                )}
              >
                {columns.map((col) => (
                  <td key={col.key} className={cn('px-5 py-3.5 text-sm', col.align === 'right' && 'text-right', col.width)}>
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
            {data.length > 0 && data.length < MIN_ROWS && (
              <tr>
                <td colSpan={columns.length} style={{ height: (MIN_ROWS - data.length) * ROW_H }} />
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="md:hidden" style={{ minHeight: minH }}>
        {data.length === 0 && (
          <div className="flex items-center justify-center text-zinc-400 dark:text-zinc-600 text-sm" style={{ height: minH }}>
            {emptyText}
          </div>
        )}
        {data.map((row, i) => (
          <div
            key={rowKey(row, i)}
            className={cn(
              'px-4 py-3.5 border-b last:border-0 transition-colors duration-150',
              'border-black/[0.04] dark:border-white/[0.06]',
            )}
          >
            <div className="space-y-2">
              {mobileColumns.map((col) => (
                <div key={col.key} className="flex items-start justify-between gap-3">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 pt-0.5 shrink-0 w-20">
                    {col.label}
                  </span>
                  <div className="text-sm text-right flex-1 min-w-0">
                    {col.render(row)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="px-5 pb-3.5">
        <Pagination page={page} pageSize={pageSize} total={total} onPage={onPage} onPageSize={onPageSize} />
      </div>
    </Glass>
  );
}

/* ------------------------------------------------------------------ */
/*  Inline helpers                                                     */
/* ------------------------------------------------------------------ */

function UserCell({ name, id, avatar }: { name?: string; id: string; avatar?: string }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      {avatar ? (
        <img src={avatar} alt="" className="w-6 h-6 rounded-full shrink-0" />
      ) : (
        <div className="w-6 h-6 rounded-full shrink-0 bg-black/[0.06] dark:bg-white/[0.08] flex items-center justify-center text-[10px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase">
          {(name || id).charAt(0)}
        </div>
      )}
      <div className="min-w-0">
        {name && (
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate leading-tight">{name}</p>
        )}
        <p className={cn('text-xs text-zinc-400 dark:text-zinc-500 truncate', !name && 'text-sm text-zinc-700 dark:text-zinc-300')}>{id}</p>
      </div>
    </div>
  );
}

function Mono({ children }: { children: ReactNode }) {
  return <span className="text-[13px] font-mono text-zinc-500 dark:text-zinc-500 break-all">{children}</span>;
}

/* ------------------------------------------------------------------ */
/*  Tabs                                                               */
/* ------------------------------------------------------------------ */

type Tab = 'runtimes' | 'users' | 'audit';

const TABS: { id: Tab; label: string; icon: typeof Activity }[] = [
  { id: 'runtimes', label: 'Runtimes', icon: Activity },
  { id: 'users', label: 'Members', icon: Users },
  { id: 'audit', label: 'Activity Log', icon: FileText },
];

/* ------------------------------------------------------------------ */
/*  App                                                                */
/* ------------------------------------------------------------------ */

function App() {
  const [adminKey, setAdminKey] = useState(localStorage.getItem('adminKey') || '');
  const [authed, setAuthed] = useState(!!localStorage.getItem('adminKey'));
  const [tab, setTab] = useState<Tab>('runtimes');
  const [error, setError] = useState('');

  const handleLogin = () => {
    if (!adminKey.trim()) return;
    localStorage.setItem('adminKey', adminKey);
    setAuthed(true);
  };

  const handleLogout = () => {
    localStorage.removeItem('adminKey');
    setAdminKey('');
    setAuthed(false);
  };

  if (!authed) {
    return (
      <ThemeProvider>
        <LoginScreen adminKey={adminKey} setAdminKey={setAdminKey} onLogin={handleLogin} />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <div className="min-h-screen bg-[#fafafa] dark:bg-[#050505] transition-colors duration-300">
        <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(0,0,0,0.02),transparent_50%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.02),transparent_50%)]" />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-6">
          <Header onLogout={handleLogout} />

          <Glass className="p-1 mb-6 flex gap-1">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer',
                  tab === id
                    ? cn('bg-black/[0.06] text-zinc-900 shadow-[0_0_20px_rgba(0,0,0,0.02)]',
                        'dark:bg-white/[0.08] dark:text-white dark:shadow-[0_0_20px_rgba(255,255,255,0.03)]')
                    : cn('text-zinc-400 hover:text-zinc-700 hover:bg-black/[0.03]',
                        'dark:text-zinc-500 dark:hover:text-zinc-300 dark:hover:bg-white/[0.04]'),
                )}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </Glass>

          {error && (
            <Glass className="!border-red-500/20 !bg-red-500/5 p-3 mb-4 flex items-center justify-between text-sm text-red-600 dark:text-red-400">
              <span>{error}</span>
              <button onClick={() => setError('')} className="text-red-500 hover:text-red-300 transition-colors cursor-pointer ml-2">&times;</button>
            </Glass>
          )}

          <div className="animate-[fadeIn_0.3s_ease-out]">
            {tab === 'runtimes' && <RuntimesPanel onError={setError} />}
            {tab === 'users' && <MembersPanel onError={setError} />}
            {tab === 'audit' && <ActivityPanel onError={setError} />}
          </div>

          <p className="text-center text-[10px] text-zinc-400 dark:text-zinc-700 mt-12 pb-6 tracking-wide font-medium">
            ClawFleet &middot; Ayrin Digital
          </p>
        </div>
      </div>
    </ThemeProvider>
  );
}

/* ------------------------------------------------------------------ */
/*  Header                                                             */
/* ------------------------------------------------------------------ */

function Header({ onLogout }: { onLogout: () => void }) {
  const { dark, toggle } = useContext(ThemeCtx);
  return (
    <div className="flex items-center justify-between mb-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">ClawFleet</h1>
        <p className="text-[10px] text-zinc-400 dark:text-zinc-600 tracking-[0.2em] uppercase font-medium">Administration</p>
      </div>
      <div className="flex items-center gap-1.5">
        <Btn variant="ghost" size="sm" onClick={toggle} className="w-8 h-8 !p-0">
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </Btn>
        <Btn variant="ghost" size="sm" onClick={onLogout}><LogOut className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Sign Out</span></Btn>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Login                                                              */
/* ------------------------------------------------------------------ */

function LoginScreen({ adminKey, setAdminKey, onLogin }: { adminKey: string; setAdminKey: (k: string) => void; onLogin: () => void }) {
  const { dark, toggle } = useContext(ThemeCtx);
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#fafafa] dark:bg-[#050505] transition-colors duration-300">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(0,0,0,0.03),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.03),transparent_60%)]" />
      <div className="absolute top-4 right-4 z-20">
        <Btn variant="ghost" size="sm" onClick={toggle} className="w-8 h-8 !p-0">
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </Btn>
      </div>
      <Glass className="w-full max-w-sm p-8 relative z-10">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">ClawFleet</h1>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1.5 tracking-[0.2em] uppercase font-medium">Administration</p>
        </div>
        <Input
          type="password"
          placeholder="Enter your API key"
          value={adminKey}
          onChange={(e) => setAdminKey(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onLogin()}
          className="w-full mb-3"
        />
        <Btn variant="active" className="w-full" onClick={onLogin}>Authenticate</Btn>
        <p className="text-center text-[10px] text-zinc-400 dark:text-zinc-600 mt-6 tracking-wider font-medium">Ayrin Digital</p>
      </Glass>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Runtimes                                                           */
/* ------------------------------------------------------------------ */

function RuntimesPanel({ onError }: { onError: (e: string) => void }) {
  const [runtimes, setRuntimes] = useState<any[]>([]);
  const [killSwitch, setKillSwitch] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(10);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [rt, ks] = await Promise.all([api.getRuntimes(), api.getKillSwitch()]);
      setRuntimes(rt);
      setKillSwitch(ks);
    } catch (e: any) { onError(e.message); }
    setLoading(false);
  }, [onError]);

  useEffect(() => { refresh(); }, [refresh]);

  const paginated = runtimes.slice((page - 1) * pageSize, page * pageSize);

  const cols: Column<any>[] = [
    {
      key: 'user', label: 'Operator', width: 'w-[20%]',
      render: (r) => <span className="text-sm text-zinc-700 dark:text-zinc-300">{r.slack_user_id}</span>,
    },
    { key: 'container', label: 'Instance', width: 'w-[28%]', render: (r) => <Mono>{r.runtime_id}</Mono>, hideOnMobile: true },
    {
      key: 'status', label: 'Health', width: 'w-[12%]',
      render: (r) => <Badge variant={r.status === 'running' ? 'success' : 'danger'}>{r.status === 'running' ? 'Operational' : 'Offline'}</Badge>,
    },
    { key: 'endpoint', label: 'Endpoint', width: 'w-[25%]', render: (r) => <Mono>{r.endpoint || '—'}</Mono>, hideOnMobile: true },
    {
      key: 'actions', label: '', width: 'w-[15%]', align: 'right' as const,
      render: (r: any) => (
        <Btn size="sm" variant="danger" onClick={async () => { try { await api.stopRuntime(r.slack_user_id); refresh(); } catch (e: any) { onError(e.message); } }}>
          <Power className="w-3 h-3" /> Terminate
        </Btn>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-white">Active Runtimes</h2>
        <div className="flex gap-2 flex-wrap">
          <Btn size="sm" onClick={refresh} loading={loading}><RefreshCw className="w-3.5 h-3.5" /> Refresh</Btn>
          <Btn size="sm" variant="danger" onClick={async () => { if (confirm('Terminate all active runtimes?')) { try { await api.stopAllRuntimes(); refresh(); } catch (e: any) { onError(e.message); } } }}>
            <Square className="w-3.5 h-3.5" /> Terminate All
          </Btn>
          <Btn
            size="sm"
            variant={killSwitch?.global_kill ? 'danger' : 'default'}
            onClick={async () => { try { await api.setGlobalKill(!killSwitch?.global_kill); refresh(); } catch (e: any) { onError(e.message); } }}
          >
            {killSwitch?.global_kill ? <ShieldOff className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
            {killSwitch?.global_kill ? 'Resume Services' : 'Emergency Halt'}
          </Btn>
        </div>
      </div>

      {killSwitch?.global_kill && (
        <Glass className="!border-amber-500/20 !bg-amber-500/5 p-3 text-sm text-amber-600 dark:text-amber-400 font-medium">
          Emergency halt is active — all incoming requests are suspended.
        </Glass>
      )}

      <DataList
        columns={cols}
        data={paginated}
        rowKey={(r) => r.runtime_id}
        pageSize={pageSize}
        page={page}
        total={runtimes.length}
        onPage={setPage}
        onPageSize={setPageSize}
        emptyText="No active runtimes"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Members                                                            */
/* ------------------------------------------------------------------ */

function MembersPanel({ onError }: { onError: (e: string) => void }) {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(10);

  const refresh = useCallback(async () => {
    setLoading(true);
    try { setUsers(await api.getUsers()); }
    catch (e: any) { onError(e.message); }
    setLoading(false);
  }, [onError]);

  useEffect(() => { refresh(); }, [refresh]);

  const paginated = users.slice((page - 1) * pageSize, page * pageSize);

  const toggle = async (id: string, disabled: boolean) => {
    try {
      if (disabled) await api.enableUser(id);
      else await api.disableUser(id);
      refresh();
    } catch (e: any) { onError(e.message); }
  };

  const cols: Column<any>[] = [
    {
      key: 'user', label: 'Member', width: 'w-[24%]',
      render: (u) => (
        <UserCell
          name={u.display_name || u.real_name}
          id={u.slack_user_id}
          avatar={u.avatar}
        />
      ),
    },
    {
      key: 'status', label: 'Access', width: 'w-[13%]',
      render: (u) => <Badge variant={u.disabled ? 'danger' : 'success'}>{u.disabled ? 'Revoked' : 'Granted'}</Badge>,
    },
    {
      key: 'google', label: 'Workspace', width: 'w-[15%]',
      render: (u) => <Badge variant={u.google_connected ? 'success' : 'default'}>{u.google_connected ? 'Linked' : 'Unlinked'}</Badge>,
    },
    {
      key: 'runtime', label: 'Runtime', width: 'w-[13%]',
      render: (u) => <Badge variant={u.runtime_status === 'running' ? 'success' : 'default'}>{u.runtime_status === 'running' ? 'Operational' : 'Idle'}</Badge>,
    },
    {
      key: 'actions', label: '', width: 'w-[35%]', align: 'right' as const,
      render: (u: any) => (
        <div className="flex gap-1.5 justify-end flex-wrap">
          <Btn size="sm" variant={u.disabled ? 'default' : 'danger'} onClick={() => toggle(u.slack_user_id, u.disabled)}>
            {u.disabled ? <><UserCheck className="w-3 h-3" /> Restore</> : <><UserX className="w-3 h-3" /> Revoke</>}
          </Btn>
          <Btn size="sm" variant="ghost" onClick={async () => { try { await api.stopRuntime(u.slack_user_id); refresh(); } catch (e: any) { onError(e.message); } }}>
            <Power className="w-3 h-3" /> Terminate
          </Btn>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-white">Members</h2>
        <Btn size="sm" onClick={refresh} loading={loading}><RefreshCw className="w-3.5 h-3.5" /> Refresh</Btn>
      </div>

      <DataList
        columns={cols}
        data={paginated}
        rowKey={(u) => u.slack_user_id}
        pageSize={pageSize}
        page={page}
        total={users.length}
        onPage={setPage}
        onPageSize={setPageSize}
        emptyText="No members registered"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Activity Log                                                       */
/* ------------------------------------------------------------------ */

function ActivityPanel({ onError }: { onError: (e: string) => void }) {
  const [events, setEvents] = useState<any[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(10);

  const refresh = useCallback(async () => {
    setLoading(true);
    try { setEvents(await api.getAuditEvents(filter || undefined, 500)); }
    catch (e: any) { onError(e.message); }
    setLoading(false);
  }, [filter, onError]);

  useEffect(() => { refresh(); }, [refresh]);

  const paginated = events.slice((page - 1) * pageSize, page * pageSize);

  const cols: Column<any>[] = [
    {
      key: 'time', label: 'Timestamp', width: 'w-[18%]',
      render: (e) => <span className="text-[13px] text-zinc-500 dark:text-zinc-500 whitespace-nowrap">{new Date(e.timestamp).toLocaleString()}</span>,
    },
    {
      key: 'user', label: 'Member', width: 'w-[15%]',
      render: (e) => <span className="text-sm text-zinc-700 dark:text-zinc-300">{e.slack_user_id}</span>,
    },
    { key: 'tool', label: 'Operation', width: 'w-[14%]', render: (e) => <Mono>{e.tool_name}</Mono> },
    {
      key: 'decision', label: 'Policy', width: 'w-[11%]',
      render: (e) => <Badge variant={e.decision === 'allow' ? 'success' : 'danger'}>{e.decision === 'allow' ? 'Permitted' : 'Denied'}</Badge>,
    },
    {
      key: 'status', label: 'Outcome', width: 'w-[11%]',
      render: (e) => <Badge variant={e.status === 'success' ? 'success' : 'danger'}>{e.status === 'success' ? 'Success' : 'Failed'}</Badge>,
    },
    {
      key: 'latency', label: 'Duration', width: 'w-[9%]',
      render: (e) => <span className="text-[13px] text-zinc-500">{e.latency_ms}ms</span>,
      hideOnMobile: true,
    },
    {
      key: 'error', label: 'Details', width: 'w-[22%]',
      render: (e) => (
        <span
          title={e.error_message || ''}
          className="text-[13px] text-zinc-400 dark:text-zinc-600 block max-w-full overflow-hidden leading-snug"
          style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}
        >
          {e.error_message || '—'}
        </span>
      ),
      hideOnMobile: true,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-white">Activity Log</h2>
        <div className="flex gap-2">
          <Input
            placeholder="Search by member ID"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && refresh()}
            className="w-44 sm:w-52"
          />
          <Btn size="sm" onClick={refresh} loading={loading}><Search className="w-3.5 h-3.5" /> Search</Btn>
        </div>
      </div>

      <DataList
        columns={cols}
        data={paginated}
        rowKey={(_, i) => String(i)}
        pageSize={pageSize}
        page={page}
        total={events.length}
        onPage={setPage}
        onPageSize={setPageSize}
        emptyText="No activity recorded"
      />
    </div>
  );
}

export default App;
