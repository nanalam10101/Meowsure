// POST /api/account
//   { action: 'guest' }               -> { userId, token }   (first open, no setup)
//   { action: 'claim', code } + token -> { userId, token }   (開帳戶: reserve a 魔法碼 for this phone's data)
//   { action: 'login', code }         -> { userId, token }   (new phone: same code, same data)
// Business errors come back as 200 { error } so the browser console stays clean.
import { readBody, send } from './_lib/http.js';
import { claimCode, createGuest, loginWithCode, userFromRequest } from './_lib/auth.js';
import { assertDatabase } from './_lib/store.js';

function clientIp(req) {
  const fwd = String(req.headers?.['x-forwarded-for'] || '');
  return fwd.split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  try {
    assertDatabase();
    const body = await readBody(req);
    if (body.action === 'guest') return send(res, 200, await createGuest(clientIp(req)));
    if (body.action === 'claim') {
      const userId = userFromRequest(req);
      if (!userId) return send(res, 200, { error: '請重新開過個網站' });
      return send(res, 200, await claimCode(userId, body.code));
    }
    if (body.action === 'login') {
      const r = await loginWithCode(body.code, clientIp(req));
      return send(res, 200, r.error ? { error: r.error, code: r.status } : r);
    }
    return send(res, 400, { error: 'action' });
  } catch (e) {
    if (e.code === 'nodb') return send(res, 200, { error: '資料庫未連接（Vercel 未接 Upstash）', code: 'nodb' });
    return send(res, e.status || 500, { error: '伺服器出錯，請再試' });
  }
}
