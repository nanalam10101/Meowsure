// Real service-worker update test: new version deploys while app is open.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
process.env.MOCK_AI = '1';
const require = createRequire(import.meta.url);
const pw = require(`${execSync('npm root -g').toString().trim()}/playwright`);
const { createServer } = await import('./dev-server.js');
const swPath = new URL('../sw.js', import.meta.url);
const original = fs.readFileSync(swPath, 'utf8');
const server = createServer().listen(3127);
const browser = await pw.chromium.launch();
const ctx = await browser.newContext({ ...pw.devices['iPhone 13'] });
const page = await ctx.newPage();
const out = [];
try {
  await page.goto('http://localhost:3127');
  await page.waitForFunction(() => localStorage.getItem('ms_token'));
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  // put 2 items in
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('ms_doc')); });
  await page.fill('#q', ''); // noop if exists
} catch {}
try {
  // add via typing flow is long; seed through the store module instead
  await page.evaluate(async () => {
    const m = await import('/js/model.js'); const s = await import('/js/store.js');
    let doc = s.getDoc();
    doc = m.addToDoc(doc, { type: 'lipstick', name: '測試唇膏' }, 2, null).doc;
    s.commit(doc);
  });
  await page.waitForTimeout(1000);
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('ms_doc')).doc.products.length);
  // open a sheet (busy), then deploy a new version
  await page.click('#go-set');
  await page.waitForSelector('.sheet');
  await page.evaluate(() => { window.__marker = 1; });
  fs.writeFileSync(swPath, original.replace(/meowsure-v\d+/, 'meowsure-test-next'));
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await page.waitForTimeout(3000);
  out.push(['等用戶做完先更新（開住表單唔會 reload）', await page.evaluate(() => window.__marker === 1)]);
  await page.mouse.click(195, 40);
  await page.waitForFunction(() => !window.__marker, null, { timeout: 8000 }).catch(() => {});
  out.push(['關咗表單之後自動 reload 到新版本', await page.evaluate(() => !window.__marker)]);
  await page.waitForLoadState('domcontentloaded'); const tt = await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('已更新'), null, { timeout: 4000 }).then(() => true).catch(async () => { console.log('toast:', await page.evaluate(() => document.querySelector('#toast')?.textContent), await page.evaluate(() => sessionStorage.getItem('ms_updated'))); return false; }); out.push(['顯示「已更新」', tt]);
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('ms_doc')).doc.products.length);
  out.push([`倉庫資料一件都唔少（${before} → ${after}）`, before === after && after > 0]);
} finally {
  fs.writeFileSync(swPath, original);
  await browser.close(); server.close();
}
for (const [n, ok] of out) console.log(ok ? 'PASS' : 'FAIL', n);
process.exit(out.every(([, ok]) => ok) ? 0 : 1);
