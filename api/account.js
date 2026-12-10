// POST /api/account  { action: 'create', pin }            -> { userId, token }
//                    { action: 'login', userId, pin }      -> { userId, token }
import { readBody, send } from './_lib/http.js';
import { createAccount, login } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  try {
    const body = await readBody(req);
    if (body.action === 'create') {
      const r = await createAccount(body.pin);
      return send(res, 200, r);
    }
    if (body.action === 'login') {
      const r = await login(body.userId, body.pin);
      // wrong PIN / lockout are normal answers, not server errors: keep 200 so the browser console stays clean
      return r.error ? send(res, 200, { error: r.error, code: r.status }) : send(res, 200, r);
    }
    return send(res, 400, { error: 'action' });
  } catch (e) {
    return send(res, e.status || 500, { error: '伺服器出錯，請再試' });
  }
}
