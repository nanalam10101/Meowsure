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
  for (let i = 0; i < 6; i++) await page.locator(`.pin input[data-i="${i}"]`).fill(pin[i]);
}

await step('首次開啟：唔使開帳戶，直接見到魔法寶庫', async () => {
  await page.goto(BASE);
  await expectText('h1', '魔法寶庫');
  await expectText('.empty', '魔法寶庫仲係空嘅');
  await page.waitForFunction(() => localStorage.getItem('ms_token'));
  await shot('01-first-open');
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

await step('確認卡：「唔要呢件」唔會入倉；可以揀潤唇膏', async () => {
  await page.click('#add');
  await page.waitForFunction(() => document.querySelector('#k-video')?.videoWidth > 0, null, { timeout: 8000 });
  await page.click('#k-shoot');
  await page.waitForSelector('.sheet.on');
  await page.selectOption('#c-type', 'lipbalm');
  await page.click('#c-skip');
  await sheetClosed();
  if (await page.locator('.chip', { hasText: '潤唇膏' }).count()) throw new Error('skipped item was saved');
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

await step('伺服器資料庫被清空：手機資料唔會冇，仲會自動補返上去', async () => {
  const { del } = await import('../api/_lib/store.js');
  const before = await page.locator('.chip').count();
  const uid = await page.evaluate(() => localStorage.getItem('ms_user'));
  await del(`inv:${uid}`);
  await page.reload();
  await page.waitForTimeout(1200);
  if (await page.locator('.chip').count() !== before) throw new Error('local data lost after server reset');
  await page.evaluate(() => localStorage.removeItem('ms_doc'));
  await page.reload();
  await page.waitForTimeout(1200);
  if (await page.locator('.chip').count() !== before) throw new Error('data was not re-uploaded to server');
});

await step('App 更新（新版本＋登入失效／新訪客帳戶）：倉庫嘢一件都唔少', async () => {
  const before = await page.locator('.chip').allInnerTexts();
  await page.evaluate(() => { localStorage.removeItem('ms_token'); localStorage.removeItem('ms_user'); });
  await page.reload();
  await page.waitForTimeout(1500);
  const after = await page.locator('.chip').allInnerTexts();
  if (after.join() !== before.join()) throw new Error(`lost items: ${before} -> ${after}`);
});

await step('iPhone 揀日期：轉緊轆唔會自動確認，撳 ✓ 先用', async () => {
  await page.click('#add');
  await page.waitForFunction(() => document.querySelector('#k-video')?.videoWidth > 0);
  await page.click('#k-shoot');
  await page.waitForSelector('#c-name');
  await page.click('[data-pick]');
  const stillOpen = await page.evaluate(async () => {
    const i = document.querySelector('body > input[type=date]');
    i.value = '2028-09-11'; i.dispatchEvent(new Event('change'));  // turn year wheel
    await new Promise((r) => setTimeout(r, 400));
    const open = document.contains(i);
    i.value = '2028-03-20'; i.dispatchEvent(new Event('change'));  // then month/day
    i.blur(); i.dispatchEvent(new Event('blur'));                  // ✓
    return open;
  });
  if (!stillOpen) throw new Error('picker closed after first wheel turn');
  await page.waitForTimeout(500);
  await expectText('#c-exp', '20 Mar 2028');
  await page.click('#c-skip');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
});

await step('有幾件寶物之後：「帳戶」有粉紅點 → 開帳戶（可選）→ 資料保留', async () => {
  await page.click('#q-clear').catch(() => {});
  if (await page.locator('#acct-dot').isHidden()) throw new Error('no pink dot on 帳戶 for guest with items');
  await page.click('#go-acct');
  await expectText('.sheet', '唔開帳戶都用得');
  await page.click('#s-claim');
  await page.fill('#n-code', 'justinagood');
  await page.click('#n-go');
  await expectText('#n-err', '英文同數字');
  await page.fill('#n-code', 'justina1010');
  await shot('08-claim');
  await page.click('#n-go');
  await expectText('.chip', '唇膏');
  if (await page.locator('#acct-dot').isVisible()) throw new Error('dot still showing after account made');
});

await step('刪咗網站／換手機：輸入同一組魔法碼搵返資料；打錯有提示', async () => {
  await page.waitForTimeout(800);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expectText('.empty', '魔法寶庫仲係空嘅');
  await page.click('[data-r-login]');
  await page.fill('#n-code', 'justina1011');
  await page.click('#n-go');
  await expectText('#n-err', '搵唔到');
  await page.fill('#n-code', 'justina1010');
  await page.click('#n-go');
  await expectText('.chip', '唇膏');
  await page.click('#go-acct');
  await page.click('#s-show');
  await expectText('#s-code', 'justina1010');
  await shot('09-settings');
  await page.mouse.click(195, 40);
});

await step('自訂類別：確認卡「＋ 新類別」→ 入倉 → 主頁出現；設定刪除類別，寶物搬去「其他」唔會唔見', async () => {
  await page.click('#add');
  await page.waitForFunction(() => document.querySelector('#k-video')?.videoWidth > 0);
  await page.click('#k-shoot');
  await page.waitForSelector('#c-name');
  await page.fill('#c-name', '珍珠髮夾');
  await page.selectOption('#c-type', '__new');
  await page.waitForSelector('#y-name');
  await page.fill('#y-name', '髮飾');
  await page.click('[data-cat="other"]');
  await page.click('[data-icon="heart"]');
  await page.click('#y-save');
  await page.waitForFunction(() => !document.querySelector('#y-name'));
  const sel = await page.$eval('#c-type', (s) => s.options[s.selectedIndex].text);
  if (!sel.includes('髮飾')) throw new Error(`select shows ${sel}`);
  await page.click('#c-save');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  await page.waitForFunction(() => [...document.querySelectorAll('.chip')].some((c) => c.textContent.includes('髮飾')));
  await page.click('#go-set');
  await page.waitForSelector('[data-ct]');
  await page.click('[data-ct]');
  await page.waitForSelector('#y-del');
  await page.click('#y-del');
  await page.click('#y-del');
  await page.waitForFunction(() => !document.querySelector('#y-name'));
  await page.mouse.click(195, 40);
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  await page.waitForFunction(() => ![...document.querySelectorAll('.chip')].some((c) => c.textContent.includes('髮飾')));
  const other = await page.evaluate(() => JSON.parse(localStorage.getItem('ms_doc')).doc.products.find((p) => p.name === '珍珠髮夾'));
  if (!other || other.type !== 'other' || other.units.length !== 1) throw new Error('item lost or not moved');
});

await step('連拍：預設影正面，影完都留喺正面；撳上面「② 背面」先影背面，影完返正面；確認卡到期日已填好', async () => {
  await page.click('#add');
  await page.click('[data-mode="burst"]');
  await page.waitForFunction(() => document.querySelector('#k-video')?.videoWidth > 0);
  await expectText('.side .on', '正面');
  await page.click('[data-side="back"]');                         // 未影正面 → 唔會轉
  await expectText('.side .on', '正面');
  await page.click('#k-shoot');                                   // 第 1 件正面
  await page.waitForTimeout(300);
  await expectText('.side .on', '正面');                           // 影完仍然係正面
  await page.click('[data-side="back"]');                         // 用戶自己轉背面
  await expectText('.side .on', '背面');
  await page.waitForFunction(() => document.querySelector('#k-video')?.videoWidth > 0);
  await page.click('#k-shoot');                                   // 第 1 件背面
  await page.waitForTimeout(300);
  await expectText('.side .on', '正面');
  await expectText('.backpill', '已影背面');
  await page.waitForFunction(() => document.querySelector('#k-video')?.videoWidth > 0);
  await page.click('#k-shoot');                                   // 第 2 件正面
  await page.waitForTimeout(300);
  await expectText('.badge', '2');
  await page.click('#k-done');
  await page.waitForFunction(() => document.querySelector('#c-name')?.value === '唇膏');
  await expectText('#c-exp', '31 Aug 2027');
  await page.click('#c-skip');
  await page.waitForFunction(() => document.querySelector('#c-name')?.value === '唇膏' && !document.querySelector('#c-exp')?.textContent.includes('2027'));
  await page.click('#c-skip');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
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
