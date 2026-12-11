// Fetch wrappers for /api. The token lives in localStorage (wrapped: storage can throw on iOS).
const TOKEN_KEY = 'ms_token';
const USER_KEY = 'ms_user';

export const storage = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage full or blocked */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

export function session() {
  const token = storage.get(TOKEN_KEY);
  const userId = storage.get(USER_KEY);
  return token && userId ? { token, userId } : null;
}

export function saveSession({ token, userId }, code) {
  storage.set(TOKEN_KEY, token);
  storage.set(USER_KEY, userId);
  if (code) storage.set('ms_code', code);
}

// The 魔法碼 is kept on this phone so 設定 can show it; empty = not saved yet (guest).
export function accountName() {
  return storage.get('ms_code') || '';
}

export function clearSession() {
  storage.del(TOKEN_KEY);
}

async function call(path, { method = 'GET', body, timeout = 15000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  const s = session();
  try {
    const res = await fetch(path, {
      method,
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', ...(s ? { Authorization: `Bearer ${s.token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: { error: e.name === 'AbortError' ? '網絡太慢' : '冇網絡' } };
  } finally {
    clearTimeout(t);
  }
}

export const api = {
  guest: () => call('/api/account', { method: 'POST', body: { action: 'guest' } }),
  claim: (code) => call('/api/account', { method: 'POST', body: { action: 'claim', code } }),
  login: (code) => call('/api/account', { method: 'POST', body: { action: 'login', code } }),
  pull: () => call('/api/inventory'),
  push: (doc, rev) => call('/api/inventory', { method: 'PUT', body: { doc, rev } }),
  identify: (payload) => call('/api/identify', { method: 'POST', body: payload, timeout: 12000 }),
};
