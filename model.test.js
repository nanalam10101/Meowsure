import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, addToDoc, doneSummary, emptyDoc, expiryStatus, findMatch, formatDate, mergeDocs, pickQuote, sanitizeDoc, search, typeSummary, undoDone, useUnit, editProduct } from '../js/model.js';

const TODAY = '2026-12-10';

test('same brand + name + shade merges into one product', () => {
  let { doc, merged } = addToDoc(emptyDoc(), { brand: 'Dior', name: '5 色眼影盤', shade: '879', type: 'eyeshadow' }, 1, '2026-12-28');
  assert.equal(merged, false);
  ({ doc, merged } = addToDoc(doc, { brand: 'dior ', name: '5色眼影盤', shade: '879', type: 'eyeshadow' }, 1, '2027-08-15'));
  assert.equal(merged, true);
  assert.equal(doc.products.length, 1);
  assert.equal(doc.products[0].units.length, 2);
});

test('different brand stays a separate product under the same type', () => {
  let { doc } = addToDoc(emptyDoc(), { brand: 'Dior', name: '眼影盤', type: 'eyeshadow' });
  ({ doc } = addToDoc(doc, { brand: 'ABC', name: '眼影盤', type: 'eyeshadow' }, 2));
  assert.equal(doc.products.length, 2);
  const [makeup] = typeSummary(doc, TODAY);
  assert.equal(makeup.items[0].count, 3);
});

test('expiry status: expired / soon (30 days) / ok', () => {
  assert.equal(expiryStatus('2026-12-01', TODAY), 'expired');
  assert.equal(expiryStatus('2027-01-05', TODAY), 'soon');
  assert.equal(expiryStatus('2027-03-01', TODAY), 'ok');
  assert.equal(expiryStatus(null, TODAY), null);
});

test('addMonths clamps to month end and formatDate uses DD MMM YYYY', () => {
  assert.equal(addMonths('2026-08-31', 6), '2027-02-28');
  assert.equal(addMonths('2026-12-10', 12), '2027-12-10');
  assert.equal(formatDate('2027-08-05'), '05 Aug 2027');
});

test('使用完 moves a unit to done, 撤回 brings it back', () => {
  let { doc } = addToDoc(emptyDoc(), { name: '唇膏', type: 'lipstick' }, 2);
  const p = doc.products[0];
  doc = useUnit(doc, p.id, p.units[0].id);
  assert.equal(doc.products[0].units.length, 1);
  assert.equal(doneSummary(doc)[0].count, 1);
  doc = undoDone(doc, doc.done[0].id);
  assert.equal(doc.products[0].units.length, 2);
  assert.equal(doc.done.length, 0);
});

test('search matches type words, brand and name; counts units', () => {
  let { doc } = addToDoc(emptyDoc(), { brand: 'Dior', name: '眼線筆', type: 'eyeliner' }, 2);
  ({ doc } = addToDoc(doc, { brand: 'ABC', name: '防水 liner', type: 'eyeliner' }));
  ({ doc } = addToDoc(doc, { name: '唇膏', type: 'lipstick' }));
  assert.equal(search(doc, '眼線').total, 3);
  assert.equal(search(doc, 'dior').total, 2);
  assert.equal(search(doc, '口紅').total, 1);
  assert.equal(search(doc, '香水').total, 0);
});

test('quotes follow the situation', () => {
  const none = pickQuote({ total: 0, products: [] }, TODAY, () => 0);
  assert.equal(none, '寶庫空咗，可以放心補貨');
  let { doc } = addToDoc(emptyDoc(), { name: '防曬', type: 'sunscreen' }, 1, '2026-12-20');
  assert.equal(pickQuote(search(doc, '防曬'), TODAY, () => 0), '屋企有一支就快過期，記得先用佢');
  ({ doc } = addToDoc(emptyDoc(), { name: '防曬', type: 'sunscreen' }, 1, '2028-01-01'));
  assert.equal(pickQuote(search(doc, '防曬'), TODAY, () => 0), '寶物夠用，荷包可以休息下');
});

test('sanitizeDoc drops junk and unknown types', () => {
  const doc = sanitizeDoc({ products: [{ name: '<b>x</b>', type: 'hack', units: [{ exp: 'bad' }, null] }, 'junk'], done: 'x' });
  assert.equal(doc.products.length, 1);
  assert.equal(doc.products[0].type, 'other');
  assert.deepEqual(doc.products[0].units.map((u) => u.exp), [null]);
  assert.deepEqual(doc.done, []);
});

test('mergeDocs keeps both devices\' additions and removes used units', () => {
  let { doc: base } = addToDoc(emptyDoc(), { name: '唇膏', type: 'lipstick' }, 2);
  const p = base.products[0];
  const phoneA = useUnit(base, p.id, p.units[0].id);
  const phoneB = addToDoc(base, { name: '面霜', type: 'moisturizer' }).doc;
  const merged = mergeDocs(phoneA, phoneB);
  assert.equal(merged.products.find((x) => x.name === '唇膏').units.length, 1);
  assert.ok(findMatch(merged, { name: '面霜', type: 'moisturizer' }));
  assert.equal(merged.done.length, 1);
});

test('editProduct renames without losing units', () => {
  let { doc } = addToDoc(emptyDoc(), { name: '眼影盤', type: 'eyeshadow' }, 3);
  doc = editProduct(doc, doc.products[0].id, { brand: 'Dior', name: '5 色眼影盤' });
  assert.equal(doc.products[0].brand, 'Dior');
  assert.equal(doc.products[0].units.length, 3);
});
