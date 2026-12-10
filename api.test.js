import test from 'node:test';
import assert from 'node:assert/strict';
import { _resetMemory } from '../api/_lib/store.js';
import account from '../api/account.js';
import inventory from '../api/inventory.js';
import identifyApi from '../api/identify.js';
import { buildPrompt, cleanResult, identify } from '../api/_lib/gemini.js';
import { readToken, signToken } from '../api/_lib/auth.js';

function call(handler, { method = 'POST', body, token } = {}) {
  return new Promise((resolve) => {
    const req = { method, headers: token ? { authorization: `Bearer ${token}` } : {}, body };
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(k, v) { this.headers[k] = v; },
      end(data) { resolve({ status: this.statusCode, data: JSON.parse(data) }); },
    };
    handler(req, res);
  });
}

test('create account, login, wrong PIN, lockout after 8 tries', async () => {
  _resetMemory();
  const bad = await call(account, { body: { action: 'create', pin: '12a4' } });
  assert.ok(bad.data.error);
  const made = await call(account, { body: { action: 'create', pin: '1234' } });
  assert.equal(made.status, 200);
  const { userId } = made.data;
  assert.match(userId, /^[a-z0-9]{10}$/);
  const ok = await call(account, { body: { action: 'login', userId, pin: '1234' } });
  assert.equal(ok.status, 200);
  for (let i = 0; i < 8; i++) assert.equal((await call(account, { body: { action: 'login', userId, pin: '0000' } })).data.code, 401);
  const locked = await call(account, { body: { action: 'login', userId, pin: '1234' } });
  assert.equal(locked.data.code, 429);
  assert.equal(locked.data.token, undefined);
});

test('token: valid, tampered, expired', () => {
  const t = signToken('abcdefghjk');
  assert.equal(readToken(t), 'abcdefghjk');
  assert.equal(readToken(t.replace('abcdefghjk', 'abcdefghjm')), null);
  assert.equal(readToken(signToken('abcdefghjk', 0)), null);
});

test('inventory: needs token, saves with revision, 409 on stale revision', async () => {
  _resetMemory();
  const { data } = await call(account, { body: { action: 'create', pin: '4321' } });
  assert.equal((await call(inventory, { method: 'GET' })).status, 401);
  const first = await call(inventory, { method: 'GET', token: data.token });
  assert.equal(first.data.rev, 0);
  const doc = { products: [{ id: 'p1', name: '唇膏', type: 'lipstick', units: [{ id: 'u1', exp: null }] }], done: [] };
  const put = await call(inventory, { method: 'PUT', token: data.token, body: { doc, rev: 0 } });
  assert.equal(put.data.rev, 1);
  const stale = await call(inventory, { method: 'PUT', token: data.token, body: { doc, rev: 0 } });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.doc.products[0].name, '唇膏');
});

test('identify (mock AI) returns clean fields; refuses without token or input', async () => {
  _resetMemory();
  process.env.MOCK_AI = '1';
  const { data } = await call(account, { body: { action: 'create', pin: '1111' } });
  assert.equal((await call(identifyApi, { body: { text: 'x' } })).status, 401);
  assert.equal((await call(identifyApi, { token: data.token, body: {} })).status, 400);
  const front = await call(identifyApi, { token: data.token, body: { image: 'AAAA', side: 'front' } });
  assert.equal(front.data.type, 'lipstick');
  const back = await call(identifyApi, { token: data.token, body: { image: 'AAAA', side: 'back' } });
  assert.equal(back.data.expiry, '2027-08-31');
  delete process.env.MOCK_AI;
});

test('gemini: request shape, parses JSON answer, maps errors', async () => {
  process.env.GEMINI_API_KEY = 'k';
  let sent;
  const fake = async (url, opts) => {
    sent = { url, body: JSON.parse(opts.body), headers: opts.headers };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"brand":"Dior","name":"唇膏","type":"lipstick","expiry":"2027-02-30"}' }] } }] }) };
  };
  const r = await identify({ imageBase64: 'AAAA', side: 'front' }, fake);
  assert.match(sent.url, /gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(sent.headers['x-goog-api-key'], 'k');
  assert.equal(sent.body.generationConfig.responseMimeType, 'application/json');
  assert.equal(r.brand, 'Dior');
  assert.equal(r.type, 'lipstick');
  await assert.rejects(identify({ imageBase64: 'A' }, async () => ({ ok: false, status: 429 })), (e) => e.status === 429);
  delete process.env.GEMINI_API_KEY;
});

test('cleanResult and prompt guard against bad output', () => {
  const r = cleanResult({ brand: '  ', name: 'x'.repeat(100), type: 'rocket', expiry: '1999-01-01', paoMonths: 999 });
  assert.equal(r.brand, null);
  assert.equal(r.name.length, 60);
  assert.equal(r.type, 'other');
  assert.equal(r.expiry, null);
  assert.equal(r.paoMonths, null);
  assert.match(buildPrompt({ side: 'back' }), /BACK/);
});
