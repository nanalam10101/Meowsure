import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, identify } from '../api/_lib/gemini.js';
import health, { aiCheckCode } from '../api/health.js';
import { sanitizeDoc } from '../js/model.js';
import { typeOf } from '../js/taxonomy.js';

const ok = (text) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });

test('no temperature sent; enough output room for thinking models', async () => {
  process.env.GEMINI_API_KEY = 'k';
  let body;
  await identify({ imageBase64: 'A' }, async (u, o) => { body = JSON.parse(o.body); return ok('{"type":"sunscreen"}'); });
  assert.equal(body.generationConfig.temperature, undefined);
  assert.ok(body.generationConfig.maxOutputTokens >= 1024);
  delete process.env.GEMINI_API_KEY;
});

test('server hiccup (503) or empty answer → tries the next model instead of giving up', async () => {
  process.env.GEMINI_API_KEY = 'k';
  const answers = [{ ok: false, status: 503, json: async () => ({ error: { message: 'The model is overloaded.' } }) }, ok(''), ok('{"brand":"SUNPLAY","type":"sunscreen"}')];
  const tried = [];
  const r = await identify({ imageBase64: 'A' }, async (u) => { tried.push(u); return answers.shift(); });
  assert.equal(tried.length, 3);
  assert.equal(r.type, 'sunscreen');
  assert.equal(r.brand, 'SUNPLAY');
  delete process.env.GEMINI_API_KEY;
});

test('when every model fails, the error says which model and why', async () => {
  process.env.GEMINI_API_KEY = 'k';
  await assert.rejects(
    identify({ imageBase64: 'A' }, async () => ({ ok: false, status: 500, json: async () => ({ error: { message: 'Internal error' } }) })),
    (e) => e.code === 'ai' && /500/.test(e.detail) && /Internal error/.test(e.detail),
  );
  delete process.env.GEMINI_API_KEY;
});

test('thought parts are ignored; only the JSON answer is read', async () => {
  process.env.GEMINI_API_KEY = 'k';
  const r = await identify({ imageBase64: 'A' }, async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'thinking…', thought: true }, { text: '{"type":"lipbalm","brand":"DHC","expiry":"2028-09-30"}' }] } }] }) }));
  assert.equal(r.type, 'lipbalm');
  assert.equal(r.expiry, '2028-09-30');
  delete process.env.GEMINI_API_KEY;
});

test('prompt teaches Chinese / dotted expiry formats and ignores manufacture dates', () => {
  const p = buildPrompt({ side: 'back' });
  assert.match(p, /使用期限/);
  assert.match(p, /2028\.09/);
  assert.match(p, /製造日期/);
  assert.match(p, /LAST day/);
  assert.match(buildPrompt({ side: 'front' }), /expiry date is visible/);
});

test('安瓶 merged into 精華: saved 安瓶 items move over, nothing lost', () => {
  const d = sanitizeDoc({ products: [{ id: 'a', name: '安瓶', type: 'ampoule', units: [{ id: 'u1' }, { id: 'u2' }] }], done: [{ id: 'd', type: 'ampoule' }] });
  assert.equal(d.products[0].type, 'serum');
  assert.equal(d.products[0].units.length, 2);
  assert.equal(d.done[0].type, 'serum');
  assert.match(typeOf('serum').label, /安瓶/);
});

test('AI self-test only runs with the owner check code', async () => {
  process.env.APP_SECRET = 's3cret';
  process.env.MOCK_AI = '1';
  const run = (url) => new Promise((resolve) => {
    const res = { statusCode: 0, setHeader() {}, end(b) { resolve(JSON.parse(b)); } };
    health({ url, method: 'GET', headers: {} }, res);
  });
  assert.equal((await run('/api/health?ai=wrong')).aiTest, undefined);
  const r = await run(`/api/health?ai=${aiCheckCode('s3cret')}`);
  assert.equal(r.aiTest.ok, true);
  delete process.env.APP_SECRET;
  delete process.env.MOCK_AI;
});
