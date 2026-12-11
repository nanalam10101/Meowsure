// App entry: PIN account, routing, and the 入倉庫 flow (camera → 魔法鑒定 → 確認卡).
import { $, esc, makeDust, toast } from './dom.js';
import { api, clearSession, saveSession, session, storage } from './api.js';
import { prepareMerge, pull, resetLocal, subscribe } from './store.js';
import { renderDone, renderHome } from './views.js';
import { customTypes } from './taxonomy.js';
import { openAccount, openConfirm, openSettings, openType } from './sheets.js';
import { openCamera } from './camera.js';
import { base64Of } from './image.js';
import { addMonths, todayISO } from './model.js';

const app = $('#app');
let page = null;
const FAST_MS = 3000; // after this, open 確認卡 and let the AI answer fill in later

makeDust();
// Auto-update: check for a new version whenever the app comes back to the screen.
// When one arrives, reload by itself — but never in the middle of adding/editing (data is
// already saved on the phone, only an open form would be lost).
if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 30 * 60 * 1000);
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // first install, nothing old on screen
    const busy = () => document.querySelector('.sheet, .camera');
    const go = () => { if (busy()) return setTimeout(go, 1500); sessionStorage.setItem('ms_updated', '1'); location.reload(); };
    go();
  });
}
subscribe(() => page?.redraw?.());
addEventListener('hashchange', route);
start();

async function start() {
  if (location.hash.startsWith('#acct=')) history.replaceState(null, '', '/');
  route();
  try { if (sessionStorage.getItem('ms_updated')) { sessionStorage.removeItem('ms_updated'); toast('已更新到最新版本 ✨'); } } catch {}
  if (!session()) await ensureGuest();
  pull();
}

// First open: no setup at all. A silent guest account lets AI + cloud sync work straight away.
async function ensureGuest() {
  const r = await api.guest();
  if (r.ok && !r.data.error) saveSession(r.data);
}

function route() {
  if (location.hash === '#/done') {
    page = renderDone(app, { onBack: () => history.back() });
  } else {
    page = renderHome(app, {
      onType: (t) => openType(t),
      onAdd: startAdd,
      onSettings: () => openSettings(),
      onAccount: () => openAccount({ onLogout: logout, onClaim: () => nameScreen('claim'), onLogin: () => nameScreen('login') }),
      onLogin: () => nameScreen('login'),
      onDone: () => { location.hash = '#/done'; },
    });
  }
  scrollTo(0, 0);
}

function logout() {
  clearSession();
  storage.del('ms_code');
  resetLocal();
  location.href = '/';
}

// ---------- 帳戶 ----------
// kind: 'claim' (開帳戶: keep this phone's items under a 魔法碼) | 'login' (new phone: same code)
const CODE_OK = (c) => /^[a-z0-9]{8,20}$/.test(c) && /[a-z]/.test(c) && /\d/.test(c);

function nameScreen(kind) {
  const claim = kind === 'claim';
  app.innerHTML = `
    <div class="auth">
      <img src="/assets/mascot-magnifier.png" alt="呀妹" width="140" height="168">
      <h1 style="font-size:26px;margin-top:8px">${claim ? '開帳戶' : '登入'}</h1>
      <p>${claim ? '改一組魔法碼，之後刪咗網站或者換手機<br>輸入同一組碼就搵返晒寶物' : '輸入你開帳戶時改嘅魔法碼'}</p>
      <input id="n-code" class="namebox" autocomplete="${claim ? 'new-password' : 'current-password'}" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" placeholder="例如 justina1010" aria-label="魔法碼">
      <p class="sub" style="font-size:12px;margin:8px 0 0">${claim ? '8–20 個字・細楷英文 + 數字・當佢係密碼，唔好話俾人知' : ''}</p>
      <p class="err" id="n-err"></p>
      <button type="button" class="primary" id="n-go">${claim ? '確定' : '登入'}</button>
      <button type="button" class="linkbtn" id="n-back" style="margin-top:8px;color:var(--muted)">返回</button>
    </div>`;
  scrollTo(0, 0);
  const input = $('#n-code', app);
  input.focus();
  input.addEventListener('input', () => { input.value = input.value.toLowerCase().replace(/[^a-z0-9]/g, ''); });
  $('#n-back', app).addEventListener('click', route);
  const go = async () => {
    const code = input.value.trim();
    const err = $('#n-err', app);
    if (!CODE_OK(code)) { err.textContent = claim ? '要 8–20 個字，同時有英文同數字' : '魔法碼係 8–20 個英文同數字'; return; }
    const btn = $('#n-go', app);
    btn.disabled = true;
    if (claim && !session()) await ensureGuest();
    const r = claim ? await api.claim(code) : await api.login(code);
    btn.disabled = false;
    if (!r.ok || r.data.error) { err.textContent = r.data.error || '出錯，再試一次'; return; }
    if (!claim) prepareMerge();
    saveSession(r.data, code);
    history.replaceState(null, '', '/');
    route();
    pull();
    toast(claim ? '開好帳戶！記住你嘅魔法碼' : '歡迎返嚟，寶物搵返晒');
  };
  $('#n-go', app).addEventListener('click', go);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
}

// ---------- 入倉庫 ----------
let lastAiError = '';
function identify(payload) {
  const custom = customTypes().map((t) => ({ key: t.key, label: t.label }));
  return api.identify(custom.length ? { ...payload, custom } : payload)
    .then((r) => {
      if (r.ok && !r.data.error) return r.data;
      lastAiError = (r.data.error || `連唔到伺服器 ${r.status || ''}`.trim()) + (r.data.detail ? `｜${r.data.detail}` : '');
      return null;
    })
    .catch(() => { lastAiError = '冇網絡'; return null; });
}

function settleWithin(promise, ms) {
  return Promise.race([promise.then((v) => ({ v })), new Promise((ok) => setTimeout(() => ok(null), ms))]);
}

function showLoading(image, counter) {
  const el = document.createElement('div');
  el.className = 'loading';
  el.setAttribute('role', 'status');
  el.innerHTML = `
    <div class="bg" aria-hidden="true" style="position:absolute;z-index:-1"></div>
    <div class="ring"><span class="disc">${image ? `<img src="${image}" alt="">` : ''}</span><img class="cat" src="/assets/mascot-magnifier.png" alt="呀妹拎住放大鏡"></div>
    <h2>魔法鑒定中…</h2>
    <div class="bar"><span></span></div>
    ${counter ? `<p>${esc(counter)}</p>` : ''}`;
  document.body.append(el);
  return () => el.remove();
}

async function backPhoto() {
  const r = await openCamera({ side: 'back', single: true });
  if (!r?.photos?.length) return null;
  const close = showLoading(r.photos[0]);
  const res = await identify({ image: base64Of(r.photos[0]), side: 'back' });
  close();
  return res || {};
}

// Front gives name/brand/type, back gives the expiry (or open-jar months).
function withBack(front, back) {
  const exp = back?.expiry || (back?.paoMonths ? addMonths(todayISO(), back.paoMonths) : null);
  if (!front) return exp ? { type: 'other', expiry: exp } : null;
  return exp ? { ...front, expiry: exp } : front;
}

async function startAdd() {
  const r = await openCamera();
  if (!r) return;
  if (r.text) {
    const pending = identify({ text: r.text });
    const close = showLoading(null);
    const quick = await settleWithin(pending, FAST_MS);
    close();
    if (quick && !quick.v) toast(`呀妹認唔到：${lastAiError}`);
    await openConfirm({ image: null, result: quick?.v || { name: r.text, type: 'other' } }, { onBackPhoto: backPhoto });
    return;
  }
  // start every identification straight away, then confirm one by one
  const items = r.photos.map((image, i) => {
    const front = identify({ image: base64Of(image), side: 'front' });
    const backImg = r.backs?.[i];
    if (!backImg) return { image, pending: front };
    const back = identify({ image: base64Of(backImg), side: 'back' });
    return { image, pending: Promise.all([front, back]).then(([f, b]) => withBack(f, b)) };
  });
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const close = showLoading(it.image, items.length > 1 ? `${i + 1} / ${items.length}` : '');
    const quick = await settleWithin(it.pending, FAST_MS);
    close();
    if (quick && !quick.v) toast(`呀妹認唔到：${lastAiError}`);
    await openConfirm({ image: it.image, result: quick?.v || null, pending: quick ? null : it.pending }, { onBackPhoto: backPhoto, aiError: () => lastAiError });
  }
}
