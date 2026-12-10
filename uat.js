// End-to-end UAT with a fake camera and mock AI. `MOCK_AI=1 node scripts/uat.js`
// Needs Playwright (global install is fine: NODE_PATH=$(npm root -g)).
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from './dev-server.js';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g').toString().trim()}/playwright`); }

process.env.MOCK_AI = '1';
const PORT = 3123;
const BASE = `http://localhost:${PORT}`;
const SHOTS = 'uat-shots';
fs.mkdirSync(SHOTS, { recursive: true });

const server = createServer().listen(PORT);
const browser = await pw.chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const ctx = await browser.newContext({ ...pw.devices['iPhone 13'], permissions: ['camera', 'clipboard-read', 'clipboard-write'], serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));

const results = [];
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name, e.message.split('\n')[0]]); await page.screenshot({ path: `${SHOTS}/fail-${results.length}.png` }); }
}
const shot = (n) => page.screenshot({ path: `${SHOTS}/${n}.png` });
const expectText = async (sel, text) => {
  await page.locator(sel).filter({ hasText: text }).first().waitFor({ timeout: 5000 });
};
const sheetClosed = () => page.waitForFunction(() => !document.querySelector('.sheet'), null, { timeout: 5000 });
async function typePin(pin) {
  for (let i = 0; i < 4; i++) await page.locator(`.pin input[data-i="${i}"]`).fill(pin[i]);
}

await step('首次開啟：歡迎頁 + 設定 PIN', async () => {
  await page.goto(BASE);
  await expectText('h1', '喵之魔法盒');
  await shot('01-welcome');
  await page.click('#w-new');
  await typePin('1234');
  await expectText('#p-title', '再輸入一次');
  await typePin('1234');
  await expectText('h1', '魔法寶庫');
  await expectText('.empty', '魔法寶庫仲係空嘅');
});

await step('入倉庫：影相 → 魔法鑒定 → 確認卡自動填好 → 揀 12 個月 → 入倉', async () => {
  await page.click('#add');
  await page.waitForSelector('#k-video');
  await page.waitForFunction(() => document.querySelector('#k-video')?.videoWidth > 0, null, { timeout: 8000 });
  await shot('02-camera');
  await page.click('#k-shoot');
  await page.waitForSelector('.sheet.on');
  await page.waitForFunction(() => document.querySelector('#c-name')?.value === '唇膏');
  if (await page.inputValue('#c-brand') !== 'Dior') throw new Error('brand not filled');
  await page.click('[data-m="12"]');
  await expectText('#c-exp', '到期');
  await shot('03-confirm');
  await page.click('#c-save');
  await sheetClosed();
  await expectText('.chip', '唇膏');
  await expectText('.chip .ct', '1');
});

await step('同一款再入倉：出現「已經有」提示 + 自動合併成 2 件', async () => {
  await page.click('#add');
  await page.waitForFunction(() => document.querySelector('#k-video')?.videoWidth > 0, null, { timeout: 8000 });
  await page.click('#k-shoot');
  await page.waitForSelector('.sheet.on');
  await page.waitForFunction(() => document.querySelector('#c-name')?.value === '唇膏');
  await expectText('#c-note', '已經有 1 件');
  await page.click('#c-save');
  await sheetClosed();
  await expectText('.chip .ct', '2');
});

await step('連拍兩件 → 逐張確認（顯示 1 / 2）', async () => {
  await page.click('#add');
  await page.click('[data-mode="burst"]');
  await page.waitForFunction(() => document.querySelector('#k-video')?.videoWidth > 0, null, { timeout: 8000 });
  await page.click('#k-shoot');
  await page.waitForSelector('.badge');
  await page.click('#k-shoot');
  await expectText('.badge', '2');
  await page.click('#k-done');
  for (let i = 0; i < 2; i++) {
    await page.waitForFunction(() => document.querySelector('.sheet.on #c-shade')?.value === '999', null, { timeout: 5000 });
    await page.fill('.sheet.on #c-shade', `00${i + 1}`);
    await page.click('.sheet.on #c-save');
    await page.waitForTimeout(400);
  }
  await sheetClosed();
  await expectText('.chip .ct', '4');
});

await step('打字入倉：眼線', async () => {
  await page.click('#add');
  await page.click('[data-mode="type"]');
  await page.fill('#k-text', 'KATE 眼線');
  await page.click('#k-go');
  await page.waitForSelector('.sheet.on');
  await page.waitForFunction(() => document.querySelector('#c-type')?.value === 'eyeliner');
  await page.fill('#c-brand', 'KATE');
  await page.fill('#c-name', '眼線筆');
  await page.click('#c-save');
  await sheetClosed();
  await expectText('.chip', '眼線筆');
  await shot('04-home');
});

await step('確認卡：影背面認到期日', async () => {
  await page.click('#add');
  await page.waitForFunction(() => document.querySelector('#k-video')?.videoWidth > 0, null, { timeout: 8000 });
  await page.click('#k-shoot');
  await page.waitForSelector('.sheet.on');
  await page.fill('#c-name', '防曬');
  await page.selectOption('#c-type', 'sunscreen');
  await page.click('[data-back]');
  await page.waitForFunction(() => document.querySelector('#k-video')?.videoWidth > 0, null, { timeout: 8000 });
  await page.click('#k-shoot');
  await expectText('#c-exp', '31 Aug 2027');
  await page.click('#c-save');
  await sheetClosed();
  await expectText('.chip', '防曬');
});

await step('類別詳情：按品牌分組、改名、用完、加多一件', async () => {
  await page.click('[data-type="lipstick"]');
  await page.waitForSelector('.sheet.on .prod');
  if (await page.locator('.sheet .prod').count() !== 3) throw new Error('expected 3 lipstick products');
  await shot('05-detail');
  await page.locator('.sheet [data-edit]').first().click();
  await page.waitForSelector('#e-name');
  await page.fill('#e-name', 'Rouge 唇膏');
  await page.click('#e-save');
  await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 1);
  await expectText('.sheet .prod', 'Rouge 唇膏');
  await page.locator('.sheet [data-use]').first().click();
  await page.locator('.sheet [data-add]').first().click();
  await page.mouse.click(195, 40);
  await sheetClosed();
});

await step('搜尋「眼線」：大數字 + 隨機金句 + 款式', async () => {
  await page.fill('#q', '眼線');
  await expectText('.result .big', '1');
  await expectText('.result .unit', '眼線筆');
  const quote = await page.textContent('.quote');
  if (!quote || quote.length < 4) throw new Error('no quote');
  await expectText('.rows .bname', 'KATE');
  await shot('06-search');
  await page.fill('#q', '香水');
  await expectText('.result', '屋企冇');
  await page.click('#q-clear');
});

await step('任務完成頁：見到用完 1 件，撤回後消失', async () => {
  await page.click('#go-done');
  await expectText('h1', '任務完成');
  await expectText('.rows', '用完');
  await shot('07-done');
  await page.click('[data-undo]');
  await expectText('.empty', '仲未有用完');
  await page.click('#back');
  await expectText('h1', '魔法寶庫');
});

await step('資料已同步到伺服器（重新整理後仲喺度）', async () => {
  await page.waitForTimeout(800);
  await page.reload();
  await expectText('.chip', '唇膏');
  await expectText('.chip', '防曬');
});

await step('還原連結：登出 → 用連結 + PIN 搵返資料；錯 PIN 有提示', async () => {
  await page.click('#go-set');
  const link = await page.inputValue('#s-link');
  await shot('08-settings');
  await page.click('#s-out');
  await page.waitForURL(`${BASE}/`);
  await expectText('h1', '喵之魔法盒');
  await page.goto(link);
  await expectText('#p-title', '輸入 PIN');
  await typePin('9999');
  await expectText('#p-err', 'PIN 唔啱');
  await typePin('1234');
  await expectText('.chip', '唇膏');
});

await step('冇 console error', async () => {
  const real = errors.filter((e) => !/fonts\.(googleapis|gstatic)|net::ERR/.test(e));
  if (real.length) throw new Error(real.join(' | '));
});

await browser.close();
server.close();
for (const r of results) console.log(r.join('  '));
const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
