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

async function guest() {
  return (await call(account, { body: { action: 'guest' } })).data;
}

test('guest first, then 開帳戶 with one 魔法碼; same code opens the same data; rules + guess limit', async () => {
  _resetMemory();
  const g = await guest();
  const claim = (token, code) => call(account, { token, body: { action: 'claim', code } });
  for (const bad of ['justinagood', '12345678', 'ab1', '呀妹nana1', 'justina 10']) assert.ok((await claim(g.token, bad)).data.error, `${bad} refused`);
  const ok = await claim(g.token, 'Justina1010');
  assert.equal(ok.data.userId, g.userId, 'keeps the same account, so the phone data stays');
  assert.match((await claim(g.token, 'other1234')).data.error, /已經有魔法碼/);
  const g2 = await guest();
  assert.match((await claim(g2.token, 'justina1010')).data.error, /有人用咗/);
  const login = await call(account, { body: { action: 'login', code: 'justina1010' } });
  assert.equal(login.data.userId, g.userId);
  const wrong = await call(account, { body: { action: 'login', code: 'nobody1234' } });
  assert.match(wrong.data.error, /搵唔到/);
  for (let i = 0; i < 10; i++) await call(account, { body: { action: 'login', code: `guess${i}abc1` } });
  const blocked = await call(account, { body: { action: 'login', code: 'justina1010' } });
  assert.equal(blocked.data.code, 429);
  assert.equal(blocked.data.token, undefined);
});

test('guest accounts are limited per IP per day', async () => {
  _resetMemory();
  for (let i = 0; i < 20; i++) assert.ok((await guest()).token);
  assert.ok((await guest()).error);
});

test('token: valid, tampered, expired', () => {
  const t = signToken('abcdefghjk');
  assert.equal(readToken(t), 'abcdefghjk');
  assert.equal(readToken(t.replace('abcdefghjk', 'abcdefghjm')), null);
  assert.equal(readToken(signToken('abcdefghjk', 0)), null);
});

test('inventory: needs token, saves with revision, 409 on stale revision', async () => {
  _resetMemory();
  const data = await guest();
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
  const data = await guest();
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

test('gemini: falls back to the next model on 404, maps key errors', async () => {
  process.env.GEMINI_API_KEY = 'k';
  process.env.GEMINI_MODEL = 'no-such-model';
  const tried = [];
  const fake = async (url) => {
    tried.push(url.match(/models\/([^:]+)/)[1]);
    if (tried.length === 1) return { ok: false, status: 404, json: async () => ({ error: { message: 'not found' } }) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"type":"lipbalm","name":"潤唇膏"}' }] } }] }) };
  };
  const r = await identify({ imageBase64: 'A' }, fake);
  assert.equal(tried[0], 'no-such-model');
  assert.equal(r.type, 'lipbalm');
  const badKey = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'API key not valid' } }) });
  await assert.rejects(identify({ imageBase64: 'A' }, badKey), (e) => e.code === 'key');
  delete process.env.GEMINI_MODEL;
  delete process.env.GEMINI_API_KEY;
});

test('identify API explains missing key in plain words', async () => {
  _resetMemory();
  delete process.env.GEMINI_API_KEY;
  const data = await guest();
  const r = await call(identifyApi, { token: data.token, body: { image: 'AAAA' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.code, 'nokey');
  assert.match(r.data.error, /GEMINI_API_KEY/);
});

test('on Vercel without a database the API refuses instead of losing data', async () => {
  process.env.VERCEL = '1';
  const r = await call(account, { body: { action: 'guest' } });
  assert.equal(r.data.code, 'nodb');
  const health = await new Promise((ok) => import('../api/health.js').then((m) => m.default({}, { setHeader() {}, end: (d) => ok(JSON.parse(d)) })));
  assert.equal(health.database, 'NOT connected');
  delete process.env.VERCEL;
});
