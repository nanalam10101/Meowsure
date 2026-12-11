// Product recognition with the Gemini API. One fast request, short JSON answer.
import { TYPES, TYPE_KEYS } from '../../js/taxonomy.js';

const TIMEOUT_MS = 10000;

// The user's own categories arrive with each request: [{key:'c_xxxx', label}].
export function cleanCustom(list) {
  return (Array.isArray(list) ? list.slice(0, 50) : [])
    .filter((t) => t && /^c_[a-z0-9]{4,12}$/.test(t.key) && typeof t.label === 'string' && t.label.trim())
    .map((t) => ({ key: t.key, label: t.label.trim().slice(0, 12).replace(/["\n=,]/g, ' ') }));
}

function schemaFor(keys) {
  return { ...SCHEMA, properties: { ...SCHEMA.properties, type: { type: 'STRING', enum: keys } } };
}

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    brand: { type: 'STRING', nullable: true },
    name: { type: 'STRING', nullable: true },
    shade: { type: 'STRING', nullable: true },
    type: { type: 'STRING', enum: TYPE_KEYS },
    expiry: { type: 'STRING', nullable: true, description: 'YYYY-MM-DD' },
    paoMonths: { type: 'INTEGER', nullable: true },
  },
  required: ['type'],
};

export function buildPrompt({ side, text, custom = [] }) {
  const typeList = [...TYPES, ...custom].map((t) => `${t.key}=${t.label}`).join(', ');
  const base = `You identify cosmetics and skincare products for a Hong Kong user's home inventory.
Return JSON only. Fields: brand (as printed, Latin letters if printed so), name (short product name in Traditional Chinese if the product is commonly known that way, else as printed), shade (shade name/number or null), type (one of: ${typeList}; prefer the user's own c_ categories when they fit; pick the closest type even if the photo is blurry, e.g. a UV/SPF spray is sunscreen, a lip cream is lipbalm).
expiry: the EXPIRY / use-by date as YYYY-MM-DD. Read any format: 2028.09, 09/2028, 2028-09, 09 2028, EXP 2028.09, 使用期限 2028.09, 有效期至, 保質期至, 期限, 賞味/使用期限 (Japanese), ★ marks. If only year and month, use the LAST day of that month. Never use a manufacture date (製造日期, MFG, 生產日期) or a batch/lot code as expiry. Else null.
paoMonths: the open-jar "period after opening" number (e.g. 12M -> 12), else null.
Do not guess brand or expiry if not visible: use null.`;
  if (text) return `${base}\nThe user typed: "${String(text).slice(0, 120)}". Infer the fields from it.`;
  if (side === 'back') return `${base}\nThis is the BACK of the product. Look carefully for the expiry date (often printed small, stamped or embossed) and the period-after-opening symbol.`;
  return `${base}\nThis is the FRONT of the product. If an expiry date is visible anywhere, fill it too.`;
}

export function cleanResult(raw, customKeys = []) {
  const out = { brand: null, name: null, shade: null, type: 'other', expiry: null, paoMonths: null };
  if (!raw || typeof raw !== 'object') return out;
  for (const k of ['brand', 'name', 'shade']) {
    if (typeof raw[k] === 'string' && raw[k].trim()) out[k] = raw[k].trim().slice(0, 60);
  }
  if (TYPE_KEYS.includes(raw.type) || customKeys.includes(raw.type)) out.type = raw.type;
  if (typeof raw.expiry === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.expiry)) {
    const d = new Date(`${raw.expiry}T00:00:00Z`);
    const real = !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === raw.expiry;
    if (real && d.getUTCFullYear() >= 2020 && d.getUTCFullYear() <= 2040) out.expiry = raw.expiry;
  }
  const pao = Number(raw.paoMonths);
  if (Number.isInteger(pao) && pao > 0 && pao <= 60) out.paoMonths = pao;
  return out;
}

function mockResult({ side, text }) {
  if (side === 'back') return { brand: null, name: null, shade: null, type: 'other', expiry: '2027-08-31', paoMonths: 12 };
  if (text) return { brand: null, name: String(text).slice(0, 20), shade: null, type: 'eyeliner', expiry: null, paoMonths: null };
  return { brand: 'Dior', name: '唇膏', shade: '999', type: 'lipstick', expiry: null, paoMonths: null };
}

const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const TOTAL_MS = 14000; // whole answer, including a retry on another model

function fail(code, message, status = 502, detail = '') {
  return Object.assign(new Error(message), { code, status, detail });
}

async function callModel(model, key, parts, fetchImpl, customKeys = [], timeoutMs = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        // no temperature: newer Gemini models ignore it (and will reject it). Thinking tokens count
        // toward maxOutputTokens, so leave plenty of room for the short JSON answer.
        generationConfig: { responseMimeType: 'application/json', responseSchema: schemaFor([...TYPE_KEYS, ...customKeys]), maxOutputTokens: 2048 },
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const cand = data?.candidates?.[0];
      const txt = cand?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || '').join('') || '';
      let parsed = null;
      try { parsed = JSON.parse(txt); } catch { parsed = null; }
      if (!parsed || typeof parsed !== 'object') {
        const why = cand?.finishReason || data?.promptFeedback?.blockReason || 'empty';
        console.error(`[identify] ${model} -> unreadable answer (${why})`);
        throw fail('empty', 'unreadable answer', 502, `${model} ${why}`);
      }
      return cleanResult(parsed, customKeys);
    }
    let detail = '';
    try { detail = JSON.stringify(await res.json()).slice(0, 300); } catch { /* no body */ }
    console.error(`[identify] ${model} -> ${res.status} ${detail}`);
    const short = `${model} ${res.status}`;
    if (res.status === 404) throw fail('model', `model ${model} not found`, 404, short);
    if (res.status === 429) throw fail('quota', 'rate limited', 429, short);
    if (res.status === 400 && /API key/i.test(detail)) throw fail('key', 'bad key', 401, short);
    if (res.status === 400 && /location|region|country/i.test(detail)) throw fail('region', 'region', 403, short);
    if (res.status === 403) throw fail(/location|region|country/i.test(detail) ? 'region' : 'key', 'forbidden', 403, short);
    if (res.status === 400 && /model/i.test(detail)) throw fail('model', 'model unsupported', 404, short);
    throw fail('ai', `gemini ${res.status}`, 502, `${short} ${(detail.match(/"message":"([^"]{0,80})/) || [])[1] || ''}`.trim());
  } catch (e) {
    if (e.name === 'AbortError') throw fail('timeout', 'timeout', 504, `${model} timeout`);
    if (!e.code) throw fail('ai', e.message, 502, `${model} ${e.message}`.slice(0, 120));
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// Errors worth trying another model for (the key / region / quota ones won't get better).
const RETRY = new Set(['model', 'ai', 'empty', 'timeout']);

export async function identify({ imageBase64, side = 'front', text, custom = [], onModel }, fetchImpl = fetch) {
  custom = cleanCustom(custom);
  const customKeys = custom.map((t) => t.key);
  if (process.env.MOCK_AI === '1') return cleanResult(mockResult({ side, text }), customKeys);
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) throw fail('nokey', 'GEMINI_API_KEY missing', 500);
  const parts = [{ text: buildPrompt({ side, text, custom }) }];
  if (imageBase64) parts.push({ inline_data: { mime_type: 'image/jpeg', data: imageBase64 } });
  const models = [...new Set([(process.env.GEMINI_MODEL || '').trim(), ...FALLBACK_MODELS].filter(Boolean))];
  const start = Date.now();
  let last;
  for (const model of models) {
    const left = TOTAL_MS - (Date.now() - start);
    if (left < 2500) break;
    try {
      const r = await callModel(model, key, parts, fetchImpl, customKeys, Math.min(TIMEOUT_MS, left));
      onModel?.(model);
      return r;
    } catch (e) {
      last = e;
      if (!RETRY.has(e.code)) throw e;
    }
  }
  throw last || fail('timeout', 'timeout', 504, 'no time left');
}
