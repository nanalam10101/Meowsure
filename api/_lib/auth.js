// Account = random id + 4-digit PIN (scrypt hash). Token = HMAC-signed "id.expiry".
import crypto from 'node:crypto';
import { getJSON, setJSON, setJSONIfAbsent } from './store.js';

const TOKEN_DAYS = 180;

function secret() {
  const s = process.env.APP_SECRET;
  if (s) return s;
  if (process.env.VERCEL_ENV === 'production') throw new Error('APP_SECRET missing');
  return 'dev-secret-only-for-local';
}

// 魔法碼: one code instead of name + PIN. Lowercase letters + numbers, 8–20 long, at least one of each.
export function normCode(code) {
  return String(code ?? '').normalize('NFKC').trim().toLowerCase();
}

export function isValidCode(code) {
  const c = normCode(code);
  return /^[a-z0-9]{8,20}$/.test(c) && /[a-z]/.test(c) && /\d/.test(c);
}

function codeKey(code) {
  return `code:${crypto.createHash('sha256').update(`meowsure:${normCode(code)}`).digest('hex')}`;
}

export function isValidUserId(id) {
  return typeof id === 'string' && /^[a-z0-9]{10}$/.test(id);
}

export function newUserId() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(10);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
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

// Guest = account with no name/PIN, created silently on first open. Limited per IP per day.
const GUESTS_PER_IP_PER_DAY = 20;

export async function createGuest(ip = 'unknown') {
  const day = new Date().toISOString().slice(0, 10);
  const rateKey = `guestrate:${day}:${ip}`;
  const n = ((await getJSON(rateKey)) || 0) + 1;
  if (n > GUESTS_PER_IP_PER_DAY) return { error: '今日開得太多次，聽日再試' };
  await setJSON(rateKey, n, 86400);
  let userId;
  do { userId = newUserId(); } while (await getJSON(`acct:${userId}`));
  await setJSON(`acct:${userId}`, { guest: true, createdAt: Date.now() });
  return { userId, token: signToken(userId) };
}

const MAX_WRONG_PER_HOUR = 10;

export const CODE_RULE = '魔法碼要 8–20 個字，只可以用細楷英文同數字，而且要有英文同數字（例如 justina1010）';

// 開帳戶: reserve a code for this phone's (guest) account, so the same data opens anywhere.
export async function claimCode(userId, code) {
  if (!isValidCode(code)) return { error: CODE_RULE };
  const rec = await getJSON(`acct:${userId}`);
  if (!rec) return { error: '請重新開過個網站' };
  if (rec.hasCode) return { error: '呢部手機已經有魔法碼' };
  if (!(await setJSONIfAbsent(codeKey(code), userId))) return { error: '呢組碼有人用咗，試吓另一組' };
  await setJSON(`acct:${userId}`, { ...rec, guest: false, hasCode: true, claimedAt: Date.now() });
  return { userId, token: signToken(userId) };
}

// 登入: the code is the key. Wrong codes are limited per network to stop guessing.
export async function loginWithCode(code, ip = 'unknown') {
  const guessKey = `guess:${ip}`;
  const wrong = (await getJSON(guessKey)) || 0;
  if (wrong >= MAX_WRONG_PER_HOUR) return { error: '試錯太多次，1 小時後再試', status: 429 };
  const userId = isValidCode(code) ? await getJSON(codeKey(code)) : null;
  if (!userId) {
    await setJSON(guessKey, wrong + 1, 3600);
    return { error: '搵唔到呢組魔法碼，睇吓有冇打錯', status: 401 };
  }
  return { userId, token: signToken(userId) };
}
