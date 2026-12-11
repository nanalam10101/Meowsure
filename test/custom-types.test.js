import test from 'node:test';
import assert from 'node:assert/strict';
import { addCustomType, addToDoc, deleteCustomType, editCustomType, emptyDoc, mergeDocs, sanitizeDoc, typeSummary, editProduct } from '../js/model.js';
import { TYPE_KEYS, setCustomTypes, typeOf, typesIn } from '../js/taxonomy.js';
import { buildPrompt, cleanResult } from '../api/_lib/gemini.js';

// Keys already used by saved items before this release — must never disappear.
const OLD_KEYS = ['eyeliner', 'brow', 'mascara', 'eyeshadow', 'lipstick', 'lipgloss', 'blush', 'foundation', 'cushion', 'concealer', 'powder', 'primer', 'setting', 'cleanser', 'remover', 'toner', 'serum', 'eyecream', 'lotion', 'moisturizer', 'sunscreen', 'mask', 'lipbalm', 'bodylotion', 'bodywash', 'handcream', 'shampoo', 'conditioner', 'perfume', 'tools', 'other'];

test('expanded defaults keep every old key (saved items stay in their category)', () => {
  for (const k of OLD_KEYS) assert.ok(TYPE_KEYS.includes(k), k);
  assert.ok(TYPE_KEYS.length >= 60);
  assert.equal(new Set(TYPE_KEYS).size, TYPE_KEYS.length);
  const old = sanitizeDoc({ products: OLD_KEYS.map((type, i) => ({ id: `p${i}`, name: 'x', type, units: [{ id: `u${i}` }] })) });
  assert.deepEqual(old.products.map((p) => p.type), OLD_KEYS);
});

test('user can add a category, use it, rename it; it survives save/load', () => {
  let { doc, key } = addCustomType(emptyDoc(), { label: '頸霜貼', cat: 'skincare', icon: 'jar' });
  assert.match(key, /^c_/);
  doc = addToDoc(doc, { name: 'A', type: key }, 2).doc;
  assert.equal(doc.products[0].type, key);
  doc = editCustomType(doc, key, { label: '頸膜' });
  const again = sanitizeDoc(JSON.parse(JSON.stringify(doc)));
  assert.equal(again.products[0].type, key);
  assert.equal(again.customTypes[0].label, '頸膜');
  setCustomTypes(again.customTypes);
  assert.equal(typeOf(key).label, '頸膜');
  assert.ok(typesIn('skincare').some((t) => t.key === key));
  assert.equal(typeSummary(again).find((c) => c.key === 'skincare').items[0].count, 2);
  // same name in same group isn't duplicated
  assert.equal(addCustomType(again, { label: '頸膜', cat: 'skincare' }).key, key);
  setCustomTypes([]);
});

test('deleting a category moves its items to 其他 — nothing is lost', () => {
  let { doc, key } = addCustomType(emptyDoc(), { label: '髮夾', cat: 'other' });
  doc = addToDoc(doc, { name: '珍珠夾', type: key }, 3).doc;
  doc = deleteCustomType(doc, key);
  assert.equal(doc.products[0].type, 'other');
  assert.equal(doc.products[0].units.length, 3);
  assert.equal(editProduct(doc, doc.products[0].id, { type: key }).products[0].type, 'other');
});

test('categories merge across phones; a delete on one phone wins', () => {
  const a = addCustomType(emptyDoc(), { label: 'A類', cat: 'makeup' });
  const b = addCustomType(emptyDoc(), { label: 'B類', cat: 'body' });
  let docA = addToDoc(a.doc, { name: 'x', type: a.key }, 1).doc;
  const merged = mergeDocs(docA, b.doc);
  assert.deepEqual(merged.customTypes.map((t) => t.label).sort(), ['A類', 'B類']);
  assert.equal(merged.products[0].type, a.key);
  const deletedOnB = deleteCustomType(merged, a.key);
  const back = mergeDocs(docA, deletedOnB);
  assert.equal(back.products[0].type, 'other');
  assert.equal(back.products[0].units.length, 1);
});

test('AI may return the user\'s own category, but nothing made up', () => {
  assert.match(buildPrompt({ side: 'front', custom: [{ key: 'c_abc123', label: '頸膜' }] }), /c_abc123=頸膜/);
  assert.equal(cleanResult({ type: 'c_abc123' }, ['c_abc123']).type, 'c_abc123');
  assert.equal(cleanResult({ type: 'c_zzz999' }, ['c_abc123']).type, 'other');
  assert.equal(cleanResult({ type: 'browgel' }).type, 'browgel');
});
