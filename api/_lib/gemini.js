// Product recognition with the Gemini API. One fast request, short JSON answer.
import { TYPES, TYPE_KEYS } from '../../js/taxonomy.js';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const TIMEOUT_MS = 9000;

const typeList = TYPES.map((t) => `${t.key}=${t.label}`).join(', ');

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

export function buildPrompt({ side, text }) {
  const base = `You identify cosmetics and skincare products for a Hong Kong user's home inventory.
Return JSON only. Fields: brand (as printed, Latin letters if printed so), name (short product name in Traditional Chinese if the product is commonly known that way, else as printed), shade (shade name/number or null), type (one of: ${typeList}).
expiry: printed expiry date as YYYY-MM-DD (use last day of month if only month/year), else null. paoMonths: the open-jar "period after opening" number (e.g. 12M -> 12), else null.
Do not guess brand or expiry if not visible: use null.`;
  if (text) return `${base}\nThe user typed: "${String(text).slice(0, 120)}". Infer the fields from it.`;
  if (side === 'back') return `${base}\nThis is the BACK of the product. Focus on expiry date and the period-after-opening symbol.`;
  return `${base}\nThis is the FRONT of the product.`;
}

export function cleanResult(raw) {
  const out = { brand: null, name: null, shade: null, type: 'other', expiry: null, paoMonths: null };
  if (!raw || typeof raw !== 'object') return out;
  for (const k of ['brand', 'name', 'shade']) {
    if (typeof raw[k] === 'string' && raw[k].trim()) out[k] = raw[k].trim().slice(0, 60);
  }
  if (TYPE_KEYS.includes(raw.type)) out.type = raw.type;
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

export async function identify({ imageBase64, side = 'front', text }, fetchImpl = fetch) {
  if (process.env.MOCK_AI === '1') return cleanResult(mockResult({ side, text }));
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error('GEMINI_API_KEY missing'), { status: 500 });
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const parts = [{ text: buildPrompt({ side, text }) }];
  if (imageBase64) parts.push({ inline_data: { mime_type: 'image/jpeg', data: imageBase64 } });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0, maxOutputTokens: 200 },
      }),
    });
    if (res.status === 429) throw Object.assign(new Error('rate limited'), { status: 429 });
    if (!res.ok) throw Object.assign(new Error(`gemini ${res.status}`), { status: 502 });
    const data = await res.json();
    const txt = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '{}';
    let parsed = {};
    try { parsed = JSON.parse(txt); } catch { parsed = {}; }
    return cleanResult(parsed);
  } catch (e) {
    if (e.name === 'AbortError') throw Object.assign(new Error('timeout'), { status: 504 });
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
