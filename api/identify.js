// POST /api/identify { image: base64 jpeg, side: 'front'|'back' } or { text }  -> product fields
import { readBody, send } from './_lib/http.js';
import { userFromRequest } from './_lib/auth.js';
import { identify } from './_lib/gemini.js';
import { getJSON, setJSON } from './_lib/store.js';

const DAILY_LIMIT = 150;

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  const userId = userFromRequest(req);
  if (!userId) return send(res, 401, { error: '請重新登入' });
  try {
    const usageKey = `aiuse:${new Date().toISOString().slice(0, 10)}:${userId}`;
    const used = (await getJSON(usageKey)) || 0;
    if (used >= DAILY_LIMIT) return send(res, 200, { error: '今日鑒定咗好多次，聽日再試', code: 'daily' });
    await setJSON(usageKey, used + 1, 86400);
    const body = await readBody(req);
    const imageBase64 = typeof body.image === 'string' ? body.image.replace(/^data:image\/\w+;base64,/, '') : null;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!imageBase64 && !text) return send(res, 400, { error: '冇相或者文字' });
    if (imageBase64 && imageBase64.length > 4_000_000) return send(res, 413, { error: '張相太大' });
    const result = await identify({ imageBase64, side: body.side === 'back' ? 'back' : 'front', text: imageBase64 ? undefined : text, custom: body.custom });
    return send(res, 200, result);
  } catch (e) {
    const MSG = {
      nokey: 'Vercel 未設定 GEMINI_API_KEY',
      key: 'Gemini API key 唔啱，請喺 Vercel 再貼一次',
      region: 'Gemini 喺你嘅地區用唔到',
      quota: '今日 AI 用量滿咗，等陣再試',
      timeout: '鑒定太耐',
      model: 'AI model 用唔到',
      empty: 'AI 冇俾到答案',
      ai: 'AI 暫時出錯',
    };
    console.error('[identify] failed', e.code, e.detail || e.message);
    return send(res, 200, { error: MSG[e.code] || '暫時認唔到', code: e.code || 'ai', detail: e.detail || '' });
  }
}
