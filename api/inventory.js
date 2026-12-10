// GET /api/inventory            -> { doc, rev }
// PUT /api/inventory { doc, rev } -> { rev }   (409 + server copy if rev is stale)
import { readBody, send } from './_lib/http.js';
import { userFromRequest } from './_lib/auth.js';
import { assertDatabase, getJSON, setJSON } from './_lib/store.js';
import { sanitizeDoc } from '../js/model.js';

export default async function handler(req, res) {
  const userId = userFromRequest(req);
  if (!userId) return send(res, 401, { error: '請重新登入' });
  const key = `inv:${userId}`;
  try {
    assertDatabase();
    if (req.method === 'GET') {
      const saved = (await getJSON(key)) || { doc: sanitizeDoc({}), rev: 0 };
      return send(res, 200, saved);
    }
    if (req.method === 'PUT') {
      const body = await readBody(req);
      const current = (await getJSON(key)) || { doc: sanitizeDoc({}), rev: 0 };
      if (Number(body.rev) !== current.rev) return send(res, 409, current);
      const doc = sanitizeDoc(body.doc);
      const next = { doc, rev: current.rev + 1 };
      await setJSON(key, next);
      return send(res, 200, { rev: next.rev });
    }
    return send(res, 405, { error: 'method' });
  } catch (e) {
    if (e.code === 'nodb') return send(res, 503, { error: '資料庫未連接', code: 'nodb' });
    return send(res, e.status || 500, { error: '伺服器出錯，請再試' });
  }
}
