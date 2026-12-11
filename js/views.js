// Pages: 魔法寶庫 (home + search results) and 任務完成.
import { $, esc, icon, LENS, SPARK, BACK, CAMERA } from './dom.js';
import { doneSummary, expiryStatus, formatDate, pickQuote, search, typeSummary, undoDone } from './model.js';
import { typeOf } from './taxonomy.js';
import { commit, getDoc } from './store.js';
import { accountName } from './api.js';

const REMIND_AFTER = 3; // items

export function renderHome(app, { onType, onAdd, onSettings, onDone, onAccount, onLogin }) {
  app.onclick = null;
  app.innerHTML = `
    <header class="head">
      <div class="head-text"><span class="brand-script">Meowsure</span><h1>魔法寶庫</h1></div>
      <img src="/assets/mascot-wink.png" alt="呀妹喺魔法盒探頭" width="150" height="193">
    </header>
    <label class="search">${LENS}<input id="q" type="text" placeholder="尋找倉庫" aria-label="尋找倉庫" autocomplete="off" enterkeyhint="search"><button type="button" class="clear" id="q-clear" aria-label="清除" hidden>×</button></label>
    <div id="list"></div>
    <nav class="links"><button type="button" id="go-done">任務完成</button><button type="button" id="go-acct" aria-label="帳戶">帳戶<span id="acct-dot" class="dot" hidden></span></button><button type="button" id="go-set">設定</button></nav>
    <a class="credit" href="https://www.instagram.com/mcjustina1010/" target="_blank" rel="noopener">by @MCjustina1010</a>
    <button type="button" class="fab" id="add">${CAMERA()}入倉庫</button>`;

  const q = $('#q', app);
  const draw = () => {
    const v = q.value.trim();
    $('#q-clear', app).hidden = !v;
    $('#list', app).innerHTML = v ? resultsHTML(v) : indexHTML();
    $('#acct-dot', app).hidden = !shouldNudge();
  };
  q.addEventListener('input', draw);
  $('#q-clear', app).addEventListener('click', () => { q.value = ''; draw(); q.focus(); });
  $('#add', app).addEventListener('click', onAdd);
  $('#go-set', app).addEventListener('click', onSettings);
  $('#go-done', app).addEventListener('click', onDone);
  $('#go-acct', app).addEventListener('click', onAccount);
  $('#list', app).addEventListener('click', (e) => {
    if (e.target.closest('[data-r-login]')) return onLogin();
    const b = e.target.closest('[data-type]');
    if (b) onType(b.dataset.type);
  });
  draw();
  return { redraw: draw };
}

// Guests with a few items get a small pink dot on 帳戶 (registration stays optional).
function shouldNudge() {
  if (accountName()) return false;
  return getDoc().products.reduce((n, p) => n + p.units.length, 0) >= REMIND_AFTER;
}

function indexHTML() {
  const cats = typeSummary(getDoc());
  if (!cats.length) {
    return `<p class="empty">魔法寶庫仲係空嘅<br>撳下面「入倉庫」影第一件寶物<br><button type="button" class="linkbtn" data-r-login style="font-size:14px">已經有帳戶？登入</button></p>`;
  }
  const anyAlert = cats.some((c) => c.items.some((i) => i.alert));
  return cats.map((c) => `
    <section class="sec">
      <div class="sec-head">${SPARK}<b>${c.label}</b><i></i></div>
      <div class="chips">${c.items.map((t) => `
        <button type="button" class="chip${t.alert ? ' alert' : ''}" data-type="${t.key}" aria-label="${esc(t.label)} ${t.count} 件${t.alert ? '，有嘢快過期' : ''}">
          ${icon(t.icon, 16)}<span class="nm">${esc(t.label)}</span><span class="ct">${t.count}</span>
        </button>`).join('')}
      </div>
    </section>`).join('') + (anyAlert ? '<p class="legend"><span class="swatch"></span>粉紅底：30 日內到期</p>' : '');
}

function resultsHTML(query) {
  const r = search(getDoc(), query);
  const types = [...new Set(r.products.map((p) => p.type))];
  const label = types.length === 1 ? esc(typeOf(types[0]).label) : '';
  const quote = pickQuote(r);
  const list = r.products.map((p) => {
    const t = typeOf(p.type);
    const first = p.units.map((u) => u.exp).filter(Boolean).sort()[0];
    const st = expiryStatus(first);
    const sub = first ? `最早到期 ${formatDate(first)}` : '未有到期日';
    return `<button type="button" class="row" data-type="${p.type}">
      <span class="l">${icon(t.icon, 18)}<span>${p.brand ? `<span class="bname">${esc(p.brand)}</span>` : ''}<span class="pname">${esc(p.name)}${p.shade ? ` · ${esc(p.shade)}` : ''}</span></span></span>
      <span class="r"><span class="cnt">×${p.units.length}</span><span class="sub">${st === 'soon' || st === 'expired' ? `<span class="shade">${sub}</span>` : sub}</span></span>
    </button>`;
  }).join('');
  return `
    <div class="result">
      <div style="flex:1">
        <span style="font-size:15px;color:var(--muted)">${r.total ? '屋企仲有' : '屋企冇'}</span>
        <div style="display:flex;align-items:baseline;gap:8px;margin-top:4px"><span class="big">${r.total}</span><span class="unit">件${esc(label)}</span></div>
        <span class="quote">${esc(quote)}</span>
      </div>
      <img src="/assets/mascot-lipstick.png" alt="呀妹攬住唇膏" width="140" height="163">
    </div>
    ${r.total ? `<section class="sec" style="padding-top:26px"><div class="sec-head">${SPARK}<b style="font-size:17px">邊幾款</b><i></i></div></section><div class="rows">${list}</div>` : ''}`;
}

export function renderDone(app, { onBack }) {
  const draw = () => {
    const groups = doneSummary(getDoc());
    app.innerHTML = `
      <button type="button" class="back" id="back" aria-label="返回">${BACK}</button>
      <header class="done-head">
        <div style="padding-bottom:18px"><span class="brand-script">Mission complete</span><h1>任務完成</h1><p class="sub" style="font-size:14px;margin:6px 0 0">用完嘅寶物收喺度，撳錯可以撤回</p></div>
        <img src="/assets/mascot-grad.png" alt="呀妹戴四方帽" width="132" height="153">
      </header>
      <div class="rows" style="margin-top:10px">${groups.length ? groups.map((g) => `
        <div class="row">
          <span class="l">${icon(typeOf(g.type).icon, 18)}<span>${g.brand ? `<span class="bname">${esc(g.brand)}</span>` : ''}<span class="pname">${esc(g.name)}${g.shade ? ` · ${esc(g.shade)}` : ''}</span></span></span>
          <span style="display:flex;align-items:center;gap:14px"><span class="sub" style="font-size:14px">用完 <b class="cnt" style="font-size:17px">${g.count}</b> 件</span><button type="button" class="linkbtn" data-undo="${g.lastId}" style="font-size:13px;color:#8A6A3C">撤回</button></span>
        </div>`).join('') : '<p class="empty">仲未有用完嘅寶物</p>'}</div>`;
    $('#back', app).addEventListener('click', onBack);
  };
  app.onclick = (e) => {
    const b = e.target.closest('[data-undo]');
    if (!b) return;
    commit(undoDone(getDoc(), b.dataset.undo));
    draw();
  };
  draw();
  return { redraw: draw };
}
