// Key-value store: Upstash Redis (REST) when configured, in-memory fallback for local dev and tests.

const memory = new Map();

function redisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

async function redis(cmd) {
  const cfg = redisConfig();
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(`redis ${data.error}`);
  return data.result;
}

export function usingRedis() {
  return Boolean(redisConfig());
}

// On Vercel the in-memory fallback would lose data on every redeploy, so refuse instead.
export function assertDatabase() {
  if (process.env.VERCEL && !redisConfig()) {
    throw Object.assign(new Error('no database'), { status: 503, code: 'nodb' });
  }
}

export async function getJSON(key) {
  if (!redisConfig()) {
    const hit = memory.get(key);
    if (!hit) return null;
    if (hit.exp && hit.exp < Date.now()) { memory.delete(key); return null; }
    return JSON.parse(hit.v);
  }
  const raw = await redis(['GET', key]);
  return raw == null ? null : JSON.parse(raw);
}

export async function setJSON(key, value, ttlSeconds) {
  const v = JSON.stringify(value);
  if (!redisConfig()) {
    memory.set(key, { v, exp: ttlSeconds ? Date.now() + ttlSeconds * 1000 : 0 });
    return;
  }
  const cmd = ['SET', key, v];
  if (ttlSeconds) cmd.push('EX', String(ttlSeconds));
  await redis(cmd);
}

// Returns true if the key was free and is now set (atomic on Redis).
export async function setJSONIfAbsent(key, value) {
  const v = JSON.stringify(value);
  if (!redisConfig()) {
    if (memory.has(key)) return false;
    memory.set(key, { v, exp: 0 });
    return true;
  }
  return (await redis(['SET', key, v, 'NX'])) === 'OK';
}

export async function del(key) {
  if (!redisConfig()) { memory.delete(key); return; }
  await redis(['DEL', key]);
}

export function _resetMemory() {
  memory.clear();
}
