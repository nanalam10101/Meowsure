// POST /api/identify { image: base64 jpeg, side: 'front'|'back' } or { text }  -> product fields
import { readBody, send } from './_lib/http.js';
import { userFromRequest } from './_lib/auth.js';
import { identify } from './_lib/gemini.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  if (!userFromRequest(req)) return send(res, 401, { error: '請重新登入' });
  try {
    const body = await readBody(req);
    const imageBase64 = typeof body.image === 'string' ? body.image.replace(/^data:image\/\w+;base64,/, '') : null;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!imageBase64 && !text) return send(res, 400, { error: '冇相或者文字' });
    if (imageBase64 && imageBase64.length > 4_000_000) return send(res, 413, { error: '張相太大' });
    const result = await identify({ imageBase64, side: body.side === 'back' ? 'back' : 'front', text: imageBase64 ? undefined : text });
    return send(res, 200, result);
  } catch (e) {
    const msg = e.status === 429 ? '今日用咗好多次，等陣再試' : e.status === 504 ? '鑒定太耐，自己填住先' : '認唔到，自己填住先';
    return send(res, e.status && e.status < 600 ? e.status : 502, { error: msg });
  }
}
