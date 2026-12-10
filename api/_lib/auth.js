// Account = random id + 4-digit PIN (scrypt hash). Token = HMAC-signed "id.expiry".
import crypto from 'node:crypto';
import { getJSON, setJSON } from './store.js';

const TOKEN_DAYS = 180;
const MAX_TRIES = 8;
const LOCK_SECONDS = 600;

function secret() {
  const s = process.env.APP_SECRET;
  if (s) return s;
  if (process.env.VERCEL_ENV === 'production') throw new Error('APP_SECRET missing');
  return 'dev-secret-only-for-local';
}

export function isValidPin(pin) {
  return typeof pin === 'string' && /^\d{4}$/.test(pin);
}

export function isValidUserId(id) {
  return typeof id === 'string' && /^[a-z0-9]{10}$/.test(id);
}

export function newUserId() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(10);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export function hashPin(pin, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(pin, salt, 32).toString('hex');
  return { salt, hash };
}

export function verifyPin(pin, record) {
  const { hash } = hashPin(pin, record.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(record.hash, 'hex'));
}

export function signToken(userId, now = Date.now()) {
  const exp = now + TOKEN_DAYS * 86400000;
  const body = `${userId}.${exp}`;
  const sig = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function readToken(token, now = Date.now()) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  const expect = crypto.createHmac('sha256', secret()).update(`${userId}.${exp}`).digest('base64url');
  if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
  if (Number(exp) < now) return null;
  return isValidUserId(userId) ? userId : null;
}

export function userFromRequest(req) {
  const h = req.headers?.authorization || '';
  return readToken(h.startsWith('Bearer ') ? h.slice(7) : '');
}

export async function createAccount(pin) {
  if (!isValidPin(pin)) return { error: 'PIN 要 4 位數字' };
  let userId;
  do { userId = newUserId(); } while (await getJSON(`acct:${userId}`));
  await setJSON(`acct:${userId}`, { ...hashPin(pin), createdAt: Date.now() });
  return { userId, token: signToken(userId) };
}

export async function login(userId, pin) {
  if (!isValidUserId(userId) || !isValidPin(pin)) return { error: '帳戶或 PIN 唔啱', status: 400 };
  const lockKey = `lock:${userId}`;
  const lock = (await getJSON(lockKey)) || { tries: 0 };
  if (lock.until && lock.until > Date.now()) {
    return { error: '試錯太多次，10 分鐘後再試', status: 429 };
  }
  const rec = await getJSON(`acct:${userId}`);
  if (!rec || !verifyPin(pin, rec)) {
    const tries = (lock.tries || 0) + 1;
    const next = tries >= MAX_TRIES ? { tries: 0, until: Date.now() + LOCK_SECONDS * 1000 } : { tries };
    await setJSON(lockKey, next, LOCK_SECONDS);
    return { error: tries >= MAX_TRIES ? '試錯太多次，10 分鐘後再試' : 'PIN 唔啱', status: 401 };
  }
  await setJSON(lockKey, { tries: 0 }, 1);
  return { userId, token: signToken(userId) };
}
