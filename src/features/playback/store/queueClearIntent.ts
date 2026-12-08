import { useAuthStore } from '@/store/authStore';

// Durable explicit clear intent is bound to the server profile and account.
// Never replay a clear into a profile whose address or username has changed.
const KEY = 'psysonic-pending-queue-clears-v1';
type Intent = { token: string; scope: string | null; durable: boolean };
let sequence = 0;
let intents: Map<string, Intent> | undefined;

function ownerScope(serverId: string): string | null {
  const profile = useAuthStore.getState().servers?.find(server => server.id === serverId);
  return profile ? JSON.stringify([profile.url, profile.username]) : null;
}

function load(): Map<string, Intent> {
  if (intents) return intents;
  intents = new Map();
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(parsed)) return intents;
    for (const row of parsed) {
      if (!Array.isArray(row) || row.length !== 3) continue;
      const [id, token, scope] = row;
      if (typeof id === 'string' && typeof token === 'string' && typeof scope === 'string') {
        intents.set(id, { token, scope, durable: true });
      }
    }
  } catch { /* malformed/unavailable storage: no destructive recovery */ }
  return intents;
}

function persist(): void {
  try {
    const rows = [...load()].filter(([, intent]) => intent.durable && intent.scope !== null)
      .map(([id, intent]) => [id, intent.token, intent.scope]);
    if (rows.length) localStorage.setItem(KEY, JSON.stringify(rows));
    else localStorage.removeItem(KEY);
  } catch { /* best effort: keep the current session intent */ }
}

export function rememberQueueClear(serverId: string, durable: boolean): string {
  const token = `${Date.now()}:${++sequence}`;
  load().set(serverId, { token, scope: ownerScope(serverId), durable });
  persist();
  return token;
}

export function forgetQueueClear(serverId: string, token?: string): void {
  const intent = load().get(serverId);
  if (!intent || (token !== undefined && intent.token !== token)) return;
  load().delete(serverId);
  persist();
}

export function pendingQueueClearToken(serverId: string): string | undefined {
  const intent = load().get(serverId);
  if (!intent) return undefined;
  if (intent.scope !== ownerScope(serverId)) {
    forgetQueueClear(serverId, intent.token);
    return undefined;
  }
  return intent.token;
}

export function pendingQueueClearServers(): string[] {
  return [...load().keys()].filter(id => pendingQueueClearToken(id) !== undefined);
}

export function forgetAllQueueClears(): void {
  load().clear();
  persist();
}

/** Test-only: simulate a process restart without deleting durable records. */
export function _reloadQueueClearIntentsForTest(): void {
  intents = undefined;
}
