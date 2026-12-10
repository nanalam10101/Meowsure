// App entry: PIN account, routing, and the 入倉庫 flow (camera → 魔法鑒定 → 確認卡).
import { $, esc, makeDust, toast } from './dom.js';
import { api, clearSession, saveSession, session } from './api.js';
import { pull, resetLocal, subscribe } from './store.js';
import { renderDone, renderHome } from './views.js';
import { openConfirm, openSettings, openType } from './sheets.js';
import { openCamera } from './camera.js';
import { base64Of } from './image.js';

const app = $('#app');
let page = null;
const FAST_MS = 3000; // after this, open 確認卡 and let the AI answer fill in later

makeDust();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
subscribe(() => page?.redraw?.());
addEventListener('hashchange', route);
start();

function start() {
  const m = location.hash.match(/acct=([a-z0-9]{10})/);
  if (!session()) return m ? pinScreen('login', m[1]) : welcome();
  if (m) history.replaceState(null, '', '/');
  route();
  pull();
}

function route() {
  if (!session()) return start();
  if (location.hash === '#/done') {
    page = renderDone(app, { onBack: () => history.back() });
  } else {
    page = renderHome(app, {
      onType: (t) => openType(t),
      onAdd: startAdd,
      onSettings: () => openSettings({ onLogout: logout }),
      onDone: () => { location.hash = '#/done'; },
    });
  }
  scrollTo(0, 0);
}

function logout() {
  clearSession();
  resetLocal();
  location.href = '/';
}

// ---------- 帳戶 ----------
function welcome() {
  app.innerHTML = `
    <div class="auth">
      <img src="/assets/mascot-wink.png" alt="呀妹喺魔法盒探頭" width="170" height="219">
      <span class="brand-script">Meowsure</span>
      <h1>喵之魔法盒</h1>
      <p>影相就記低屋企嘅化妝品同護膚品<br>買嘢前搜一搜，就知仲有幾多</p>
      <button type="button" class="primary" id="w-new">開始：設定 4 位 PIN</button>
      <p style="font-size:13px;margin-top:20px">換咗手機？打開你嘅還原連結就得</p>
    </div>`;
  $('#w-new', app).addEventListener('click', () => pinScreen('create'));
}

function pinScreen(kind, userId) {
  let first = null;
  const title = kind === 'login' ? '輸入 PIN' : '設定 4 位 PIN';
  app.innerHTML = `
    <div class="auth">
      <img src="/assets/mascot-magnifier.png" alt="呀妹" width="140" height="168">
      <h1 style="font-size:26px;margin-top:8px" id="p-title">${title}</h1>
      <p id="p-sub">${kind === 'login' ? '輸入你嘅 4 位 PIN 打開魔法寶庫' : '之後換手機都要用，記得記住'}</p>
      <div class="pin">${[0, 1, 2, 3].map((i) => `<input inputmode="numeric" pattern="[0-9]*" maxlength="1" aria-label="PIN 第 ${i + 1} 位" data-i="${i}" autocomplete="one-time-code">`).join('')}</div>
      <p class="err" id="p-err"></p>
    </div>`;
  const boxes = [...app.querySelectorAll('.pin input')];
  boxes[0].focus();
  const clear = () => { boxes.forEach((b) => { b.value = ''; }); boxes[0].focus(); };
  boxes.forEach((b, i) => {
    b.addEventListener('input', async () => {
      b.value = b.value.replace(/\D/g, '').slice(-1);
      if (b.value && i < 3) boxes[i + 1].focus();
      const pin = boxes.map((x) => x.value).join('');
      if (pin.length < 4) return;
      $('#p-err', app).textContent = '';
      if (kind === 'create' && !first) {
        first = pin;
        $('#p-title', app).textContent = '再輸入一次';
        return clear();
      }
      if (kind === 'create' && pin !== first) {
        first = null;
        $('#p-title', app).textContent = title;
        $('#p-err', app).textContent = '兩次唔一樣，重新設定';
        return clear();
      }
      boxes.forEach((x) => { x.disabled = true; });
      const r = kind === 'create' ? await api.createAccount(pin) : await api.login(userId, pin);
      boxes.forEach((x) => { x.disabled = false; });
      if (!r.ok || r.data.error) { $('#p-err', app).textContent = r.data.error || '出錯，再試一次'; return clear(); }
      saveSession(r.data);
      history.replaceState(null, '', '/');
      route();
      pull();
      if (kind === 'create') setTimeout(() => toast('記得喺「設定」複製還原連結'), 600);
    });
    b.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !b.value && i > 0) boxes[i - 1].focus(); });
  });
}

// ---------- 入倉庫 ----------
let lastAiError = '';
function identify(payload) {
  return api.identify(payload)
    .then((r) => {
      if (r.ok && !r.data.error) return r.data;
      lastAiError = r.data.error || '暫時認唔到';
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
  const items = r.photos.map((image) => ({ image, pending: identify({ image: base64Of(image), side: 'front' }) }));
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const close = showLoading(it.image, items.length > 1 ? `${i + 1} / ${items.length}` : '');
    const quick = await settleWithin(it.pending, FAST_MS);
    close();
    if (quick && !quick.v) toast(`呀妹認唔到：${lastAiError}`);
    await openConfirm({ image: it.image, result: quick?.v || null, pending: quick ? null : it.pending }, { onBackPhoto: backPhoto, aiError: () => lastAiError });
  }
}
