// GET /api/health -> which parts are set up (no secrets shown)
// GET /api/health?ai=<check code> -> also runs one real AI test (owner only; the code is derived from APP_SECRET)
import crypto from 'node:crypto';
import { send } from './_lib/http.js';
import { usingRedis } from './_lib/store.js';
import { identify } from './_lib/gemini.js';

export function aiCheckCode(secret = process.env.APP_SECRET || '') {
  return crypto.createHmac('sha256', secret).update('meowsure-health-ai').digest('hex').slice(0, 12);
}

export default async function handler(req, res) {
  const out = {
    database: usingRedis() ? 'connected' : 'NOT connected',
    ai: process.env.GEMINI_API_KEY ? 'key set' : 'NO key',
    secret: process.env.APP_SECRET ? 'set' : 'NOT set',
  };
  const q = new URL(req.url, 'http://x').searchParams.get('ai');
  if (q && process.env.APP_SECRET && q === aiCheckCode()) {
    const t = Date.now();
    let model = '';
    try {
      const r = await identify({ text: 'SUNPLAY Complete UV Spray SPF50+ PA+++ 使用期限 2028.09', onModel: (m) => { model = m; } });
      out.aiTest = { ok: true, model, ms: Date.now() - t, result: r };
    } catch (e) {
      out.aiTest = { ok: false, ms: Date.now() - t, code: e.code || 'ai', detail: e.detail || e.message };
    }
  }
  send(res, 200, out);
}
