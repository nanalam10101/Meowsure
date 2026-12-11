// Inventory data model. Pure functions, used by the app and by the API (sanitizeDoc).
//
// doc = {
//   v: 1,
//   products: [{ id, brand, name, shade, type, units: [{ id, exp }], createdAt }],
//   done:     [{ id, pid, uid (unit id), brand, name, shade, type, exp, at }]
// }
// Category → type (眼影盤) → product (brand + name + shade) → units (each with its own expiry).
import { CATEGORIES, CUSTOM_ICONS, CUSTOM_KEY, MERGED, TYPE_KEYS, typeOf, typesIn } from './taxonomy.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SOON_DAYS = 30;

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function str(v, max = 60) {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
}

function date(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

const CAT_KEYS = CATEGORIES.map((c) => c.key);

function sanitizeCustom(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list.slice(0, 100) : [])
    .filter((t) => t && typeof t === 'object' && CUSTOM_KEY.test(t.key) && !seen.has(t.key) && seen.add(t.key))
    .map((t) => ({
      key: t.key,
      label: str(t.label, 12) || '我的類別',
      cat: CAT_KEYS.includes(t.cat) ? t.cat : 'other',
      icon: CUSTOM_ICONS.includes(t.icon) ? t.icon : 'spark',
      ...(t.deleted ? { deleted: true } : {}),
    }));
}

// A type key is valid if it's a default one or one of this doc's live custom categories.
function validType(key, customs) {
  if (MERGED[key]) return MERGED[key];
  return TYPE_KEYS.includes(key) || customs.some((t) => t.key === key && !t.deleted) ? key : 'other';
}

export function sanitizeDoc(input) {
  const src = input && typeof input === 'object' ? input : {};
  const products = Array.isArray(src.products) ? src.products.slice(0, 2000) : [];
  const done = Array.isArray(src.done) ? src.done.slice(-1000) : [];
  const customTypes = sanitizeCustom(src.customTypes);
  return {
    v: 1,
    customTypes,
    products: products
      .filter((p) => p && typeof p === 'object')
      .map((p) => ({
        id: str(p.id, 24) || uid(),
        brand: str(p.brand),
        name: str(p.name) || typeOf(p.type).label,
        shade: str(p.shade),
        type: validType(p.type, customTypes),
        units: (Array.isArray(p.units) ? p.units.slice(0, 200) : [])
          .filter((u) => u && typeof u === 'object')
          .map((u) => ({ id: str(u.id, 24) || uid(), exp: date(u.exp) })),
        createdAt: Number(p.createdAt) || Date.now(),
      })),
    done: done
      .filter((d) => d && typeof d === 'object')
      .map((d) => ({
        id: str(d.id, 24) || uid(),
        pid: str(d.pid, 24),
        uid: str(d.uid, 24),
        brand: str(d.brand),
        name: str(d.name) || '',
        shade: str(d.shade),
        type: validType(d.type, customTypes),
        exp: date(d.exp),
        at: Number(d.at) || Date.now(),
      })),
  };
}

export function emptyDoc() {
  return sanitizeDoc({});
}

const norm = (s) => (s || '').toLowerCase().replace(/[\s·・\-_.]/g, '');

export function findMatch(doc, f) {
  return doc.products.find(
    (p) => p.type === f.type && norm(p.name) === norm(f.name) && norm(p.brand) === norm(f.brand) && norm(p.shade) === norm(f.shade),
  );
}

export function addToDoc(doc, fields, qty = 1, exp = null) {
  const next = structuredClone(doc);
  const f = {
    brand: str(fields.brand),
    name: str(fields.name) || typeOf(fields.type).label,
    shade: str(fields.shade),
    type: validType(fields.type, doc.customTypes || []),
  };
  const n = Math.max(1, Math.min(50, Number(qty) || 1));
  const units = Array.from({ length: n }, () => ({ id: uid(), exp: date(exp) }));
  let product = findMatch(next, f);
  const merged = Boolean(product);
  if (product) product.units.push(...units);
  else {
    product = { id: uid(), ...f, units, createdAt: Date.now() };
    next.products.push(product);
  }
  return { doc: next, merged, product };
}

export function addUnit(doc, pid, exp = null) {
  const next = structuredClone(doc);
  const p = next.products.find((x) => x.id === pid);
  if (p) p.units.push({ id: uid(), exp: date(exp) });
  return next;
}

export function setUnitExpiry(doc, pid, unitId, exp) {
  const next = structuredClone(doc);
  const u = next.products.find((x) => x.id === pid)?.units.find((x) => x.id === unitId);
  if (u) u.exp = date(exp);
  return next;
}

export function editProduct(doc, pid, fields) {
  const next = structuredClone(doc);
  const p = next.products.find((x) => x.id === pid);
  if (!p) return next;
  if ('brand' in fields) p.brand = str(fields.brand);
  if ('name' in fields) p.name = str(fields.name) || p.name;
  if ('shade' in fields) p.shade = str(fields.shade);
  if ('type' in fields) p.type = validType(fields.type, next.customTypes || []);
  return next;
}

export function deleteProduct(doc, pid) {
  const next = structuredClone(doc);
  next.products = next.products.filter((p) => p.id !== pid);
  return next;
}

export function useUnit(doc, pid, unitId, now = Date.now()) {
  const next = structuredClone(doc);
  const p = next.products.find((x) => x.id === pid);
  if (!p) return next;
  const i = p.units.findIndex((u) => u.id === unitId);
  if (i < 0) return next;
  const [u] = p.units.splice(i, 1);
  next.done.push({ id: uid(), pid: p.id, uid: u.id, brand: p.brand, name: p.name, shade: p.shade, type: p.type, exp: u.exp, at: now });
  return next;
}

export function undoDone(doc, doneId) {
  const next = structuredClone(doc);
  const i = next.done.findIndex((d) => d.id === doneId);
  if (i < 0) return next;
  const [d] = next.done.splice(i, 1);
  let p = next.products.find((x) => x.id === d.pid) || findMatch(next, d);
  if (!p) {
    p = { id: d.pid || uid(), brand: d.brand, name: d.name, shade: d.shade, type: d.type, units: [], createdAt: Date.now() };
    next.products.push(p);
  }
  p.units.push({ id: uid(), exp: d.exp });
  return next;
}

// ---- dates ----

export function todayISO(now = new Date()) {
  const d = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 10);
}

export function addMonths(iso, months) {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

export function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}

export function expiryStatus(exp, today = todayISO()) {
  if (!exp) return null;
  if (exp < today) return 'expired';
  return exp <= addDays(today, SOON_DAYS) ? 'soon' : 'ok';
}

function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---- views ----

export function typeSummary(doc, today = todayISO()) {
  const byType = new Map();
  for (const p of doc.products) {
    if (!p.units.length) continue;
    const t = byType.get(p.type) || { count: 0, alert: false };
    t.count += p.units.length;
    if (p.units.some((u) => ['soon', 'expired'].includes(expiryStatus(u.exp, today)))) t.alert = true;
    byType.set(p.type, t);
  }
  return CATEGORIES.map((c) => ({
    ...c,
    items: typesIn(c.key).filter((t) => byType.has(t.key)).map((t) => ({ ...t, ...byType.get(t.key) })),
  })).filter((c) => c.items.length);
}

export function productsOfType(doc, type) {
  return doc.products
    .filter((p) => p.type === type && p.units.length)
    .map((p) => ({ ...p, units: [...p.units].sort((a, b) => (a.exp || '9999').localeCompare(b.exp || '9999')) }));
}

export function search(doc, q) {
  const k = norm(q);
  if (!k) return { products: [], total: 0 };
  const products = doc.products.filter((p) => {
    if (!p.units.length) return false;
    const t = typeOf(p.type);
    const hay = norm([p.brand, p.name, p.shade, t.label, t.words].join(' '));
    return hay.includes(k);
  });
  return { products, total: products.reduce((s, p) => s + p.units.length, 0) };
}

export function doneSummary(doc) {
  const groups = new Map();
  for (const d of [...doc.done].reverse()) {
    const key = [d.type, norm(d.brand), norm(d.name), norm(d.shade)].join('|');
    const g = groups.get(key) || { key, brand: d.brand, name: d.name, shade: d.shade, type: d.type, count: 0, lastId: d.id, at: d.at };
    g.count += 1;
    groups.set(key, g);
  }
  return [...groups.values()];
}

// ---- 金句 ----

export const QUOTES = {
  have: ['寶物夠用，荷包可以休息下', '呀妹幫你睇住咗，仲未使補貨', '先用完屋企嗰支先啦', '魔法盒仲好飽滿喎', '慳返呢筆，留俾下一個心頭好', '唔好俾 sale 嘅魔法迷惑咗呀', '用多幾次先再諗買唔買', '買多支都係放喺度等過期咋', '你嘅寶庫已經好夠力', '今日唔買，聽日更靚'],
  none: ['寶庫空咗，可以放心補貨', '呀妹批准你買', '係時候添新寶物喇'],
  soon: ['屋企有一支就快過期，記得先用佢'],
};

export function pickQuote(result, today = todayISO(), rand = Math.random) {
  let pool = QUOTES.have;
  if (!result.total) pool = QUOTES.none;
  else if (result.products.some((p) => p.units.some((u) => ['soon', 'expired'].includes(expiryStatus(u.exp, today))))) pool = QUOTES.soon;
  return pool[Math.floor(rand() * pool.length) % pool.length];
}

// Merge two copies edited on different devices: keep every product and unit from both,
// minus units that either side has marked as used (done). Edits to the same product: local wins.
export function mergeDocs(local, remote) {
  const out = structuredClone(remote);
  out.customTypes = out.customTypes || [];
  for (const lt of local.customTypes || []) {
    const rt = out.customTypes.find((t) => t.key === lt.key);
    if (!rt) { out.customTypes.push({ ...lt }); continue; }
    if (lt.deleted || rt.deleted) rt.deleted = true;
    Object.assign(rt, { label: lt.label, cat: lt.cat, icon: lt.icon });
  }
  const doneUnits = new Set([...remote.done, ...local.done].map((d) => d.uid).filter(Boolean));
  for (const d of local.done) if (!out.done.some((x) => x.id === d.id)) out.done.push(d);
  out.done.sort((a, b) => a.at - b.at);
  for (const lp of local.products) {
    const rp = out.products.find((p) => p.id === lp.id);
    if (!rp) { out.products.push(structuredClone(lp)); continue; }
    Object.assign(rp, { brand: lp.brand, name: lp.name, shade: lp.shade, type: lp.type });
    for (const u of lp.units) if (!rp.units.some((x) => x.id === u.id)) rp.units.push({ ...u });
  }
  for (const p of out.products) p.units = p.units.filter((u) => !doneUnits.has(u.id));
  const gone = new Set(out.customTypes.filter((t) => t.deleted).map((t) => t.key));
  for (const p of out.products) if (gone.has(p.type)) p.type = 'other';
  return out;
}

// ---- user-made categories ----

export function addCustomType(doc, { label, cat, icon }) {
  const next = structuredClone(doc);
  next.customTypes = next.customTypes || [];
  const name = str(label, 12);
  if (!name) return { doc, key: null };
  const same = next.customTypes.find((t) => !t.deleted && norm(t.label) === norm(name) && t.cat === cat);
  if (same) return { doc, key: same.key };
  const key = `c_${Math.random().toString(36).slice(2, 10).padEnd(6, '0')}`;
  next.customTypes.push({
    key,
    label: name,
    cat: CAT_KEYS.includes(cat) ? cat : 'other',
    icon: CUSTOM_ICONS.includes(icon) ? icon : 'spark',
  });
  return { doc: next, key };
}

export function editCustomType(doc, key, fields) {
  const next = structuredClone(doc);
  const t = (next.customTypes || []).find((x) => x.key === key && !x.deleted);
  if (!t) return doc;
  if (fields.label && str(fields.label, 12)) t.label = str(fields.label, 12);
  if (CAT_KEYS.includes(fields.cat)) t.cat = fields.cat;
  if (CUSTOM_ICONS.includes(fields.icon)) t.icon = fields.icon;
  return next;
}

// Deleting a category never deletes items: they move to 「其他」.
export function deleteCustomType(doc, key) {
  const next = structuredClone(doc);
  const t = (next.customTypes || []).find((x) => x.key === key);
  if (!t) return doc;
  t.deleted = true;
  for (const p of next.products) if (p.type === key) p.type = 'other';
  for (const d of next.done) if (d.type === key) d.type = 'other';
  return next;
}
