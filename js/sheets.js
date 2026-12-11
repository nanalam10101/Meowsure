// Bottom sheets: 確認卡 (confirm new item), 類別詳情, 改資料, 設定.
import { $, esc, icon, openSheet, toast, PEN, CHECK, CAMERA, SPARK } from './dom.js';
import { CATEGORIES, CUSTOM_ICONS, customTypes, typeOf, typesIn } from './taxonomy.js';
import { addCustomType, addToDoc, addUnit, deleteCustomType, editCustomType, addMonths, deleteProduct, editProduct, expiryStatus, findMatch, formatDate, productsOfType, setUnitExpiry, todayISO, useUnit } from './model.js';
import { commit, getDoc } from './store.js';
import { accountName } from './api.js';

const NEW_TYPE = '__new';

function typeOptions(selected) {
  return CATEGORIES.map((c) => `<optgroup label="${c.label}">${typesIn(c.key)
    .map((t) => `<option value="${t.key}"${t.key === selected ? ' selected' : ''}>${esc(t.label)}${t.custom ? ' ★' : ''}</option>`).join('')}</optgroup>`).join('')
    + `<optgroup label="自己加"><option value="${NEW_TYPE}">＋ 新類別…</option></optgroup>`;
}

// A <select> of categories whose last option creates a new one. onPick(key) gets the final choice.
function wireTypeSelect(select, getCurrent, onPick) {
  select.addEventListener('change', async () => {
    if (select.value !== NEW_TYPE) { onPick(select.value); return; }
    const key = await openTypeForm({ cat: typeOf(getCurrent()).cat });
    select.innerHTML = typeOptions(key || getCurrent());
    select.value = key || getCurrent();
    if (key) onPick(key);
  });
}

// 新類別 / 改類別. Resolves to the category key (or null if cancelled).
export function openTypeForm({ key = null, cat = 'makeup' } = {}) {
  const editing = key ? customTypes().find((t) => t.key === key) : null;
  const f = { label: editing?.label || '', cat: editing?.cat || cat, icon: editing?.icon || 'spark' };
  return new Promise((resolve) => {
    let result = null, armed = false;
    const sheet = openSheet(`
      <h2 style="margin-top:8px">${editing ? '改類別' : '新類別'}</h2>
      <label class="field"><span>類別名</span><input id="y-name" maxlength="12" placeholder="例如：頸霜、髮夾" value="${esc(f.label)}"></label>
      <div class="sub" style="margin:14px 0 8px">屬於</div>
      <div class="opts" id="y-cat">${CATEGORIES.map((c) => `<button type="button" class="opt${c.key === f.cat ? ' on' : ''}" data-cat="${c.key}">${c.label}</button>`).join('')}</div>
      <div class="sub" style="margin:16px 0 8px">Icon</div>
      <div class="opts icons" id="y-icon">${CUSTOM_ICONS.map((k) => `<button type="button" class="opt ic${k === f.icon ? ' on' : ''}" data-icon="${k}" aria-label="${k}">${icon(k, 20)}</button>`).join('')}</div>
      <button type="button" class="primary" id="y-save" style="margin-top:20px">${CHECK}${editing ? '儲存' : '建立類別'}</button>
      ${editing ? '<div style="text-align:center;margin-top:10px"><button type="button" class="linkbtn danger" id="y-del">刪除呢個類別</button></div>' : ''}
      <p class="sub" style="font-size:12px;margin-top:10px;text-align:center">AI 鑒定時都會識得揀你自己嘅類別</p>`,
    { label: editing ? '改類別' : '新類別', onClose: () => resolve(result) });
    const el = sheet.el;
    const name = $('#y-name', el);
    if (!editing) setTimeout(() => name.focus(), 300);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.cat) { f.cat = b.dataset.cat; el.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('on', x === b)); }
      if (b.dataset.icon) { f.icon = b.dataset.icon; el.querySelectorAll('[data-icon]').forEach((x) => x.classList.toggle('on', x === b)); }
      if (b.id === 'y-save') {
        const label = name.value.trim();
        if (!label) { toast('寫個類別名先'); name.focus(); return; }
        if (editing) { commit(editCustomType(getDoc(), key, { ...f, label })); result = key; toast('改好咗'); }
        else { const r = addCustomType(getDoc(), { ...f, label }); commit(r.doc); result = r.key; toast(`加咗「${label}」`); }
        sheet.close();
      }
      if (b.id === 'y-del') {
        const n = getDoc().products.filter((p) => p.type === key).reduce((s, p) => s + p.units.length, 0);
        if (!armed) { armed = true; b.textContent = n ? `再撳一次確認（入面 ${n} 件會搬去「其他」，唔會唔見）` : '再撳一次確認刪除'; return; }
        commit(deleteCustomType(getDoc(), key));
        toast(n ? `已刪除類別，${n} 件搬咗去「其他」` : '已刪除類別');
        result = null;
        sheet.close();
      }
    });
  });
}

function expiryText(exp) {
  if (!exp) return '未有到期日';
  const st = expiryStatus(exp);
  return st === 'expired' ? `已過期 ${formatDate(exp)}` : `到期 ${formatDate(exp)}`;
}

// iPhone fires "change" on every wheel turn, so on touch screens we only take the date
// once the picker closes (✓ / tap outside). onLive lets the sheet preview the date meanwhile.
function pickDate(initial, onLive) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'date';
    input.value = initial || todayISO();
    input.style.cssText = 'position:fixed;left:50%;bottom:40%;opacity:0;pointer-events:none';
    document.body.append(input);
    const touch = matchMedia('(pointer: coarse)').matches;
    let done = false, last = null;
    const finish = (v) => { if (done) return; done = true; input.remove(); resolve(v); };
    input.addEventListener('change', () => {
      if (input.value) { last = input.value; onLive?.(last); }
      if (!touch) finish(last);
    });
    input.addEventListener('blur', () => setTimeout(() => finish(last), 300));
    input.focus();
    try { input.showPicker(); } catch { input.click(); }
  });
}

// ---------- 確認卡 ----------
// item: { image (dataURL|null), result (fields|null), pending (Promise|null) }
// onBackPhoto(): Promise<{expiry, paoMonths}|null>  (opens the camera on the back side)
export function openConfirm(item, { onBackPhoto, aiError } = {}) {
  return new Promise((resolve) => {
    const f = { brand: null, name: null, shade: null, type: 'other', qty: 1, exp: null };
    const touched = new Set();
    let waiting = !item.result && Boolean(item.pending);
    if (item.result) Object.assign(f, pick(item.result));

    const html = `
      <div style="display:flex;align-items:center;gap:16px;margin-top:10px">
        <span class="thumb">${item.image ? `<img src="${item.image}" alt="影咗嘅產品">` : icon('spark', 34, '#D2A657')}</span>
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;gap:8px">
            <input id="c-name" aria-label="產品名" placeholder="產品名" style="border:0;outline:0;background:transparent;font-family:var(--serif);font-size:24px;font-weight:700;min-width:0;flex:1;padding:0">
            <button class="pen" type="button" data-focus="c-name" aria-label="改名">${PEN}</button>
          </div>
          <input id="c-brand" aria-label="品牌" placeholder="品牌（可以留空）" style="border:0;outline:0;background:transparent;font-family:var(--brandfont);font-weight:700;font-size:15px;color:#B88A3E;width:100%;padding:4px 0 0">
          <span id="c-wait" class="sub">${waiting ? '<span class="shimmer" style="width:90px;height:14px"></span> 呀妹鑒定緊…' : ''}</span>
        </div>
      </div>
      <div id="c-note"></div>
      <label class="field"><span>類別</span><select id="c-type" aria-label="類別">${typeOptions(f.type)}</select></label>
      <label class="field"><span>色號</span><input id="c-shade" placeholder="可以留空"></label>
      <div class="field"><span>數量</span><span class="step"><button type="button" data-q="-1" aria-label="減少">−</button><b id="c-qty">1</b><button type="button" data-q="1" aria-label="增加">+</button></span></div>
      <div style="padding:14px 0 0"><span class="sub" style="font-size:15px">到期日（唔知可以留空）</span>
        <div id="c-exp" style="margin-top:8px;font-size:15px"></div>
        <div class="opts">
          <button type="button" class="opt cam" data-back>${CAMERA('#fff', 15)}影背面認到期日</button>
          <button type="button" class="opt" data-m="6">開封後 6 個月</button>
          <button type="button" class="opt" data-m="12">12 個月</button>
          <button type="button" class="opt" data-m="24">24 個月</button>
          <button type="button" class="opt" data-pick>揀日期</button>
        </div>
      </div>
      <button type="button" class="primary" id="c-save">${CHECK}入倉庫</button>
      <div style="text-align:center;margin-top:6px"><button type="button" class="linkbtn" id="c-skip" style="color:var(--muted)">唔要呢件</button></div>`;

    let saved = false;
    const sheet = openSheet(html, { label: '確認入倉庫', onClose: () => resolve(saved) });
    const el = sheet.el;
    const name = $('#c-name', el), brand = $('#c-brand', el), shade = $('#c-shade', el), type = $('#c-type', el);

    function fill() {
      if (!touched.has('name')) name.value = f.name || '';
      if (!touched.has('brand')) brand.value = f.brand || '';
      if (!touched.has('shade')) shade.value = f.shade || '';
      if (!touched.has('type')) type.value = f.type;
      $('#c-qty', el).textContent = f.qty;
      $('#c-exp', el).innerHTML = f.exp
        ? `<span class="${['soon', 'expired'].includes(expiryStatus(f.exp)) ? 'shade' : ''}">${expiryText(f.exp)}</span> <button type="button" class="linkbtn" data-clear style="font-size:13px;padding:4px 8px">清除</button>`
        : '<span class="sub">未揀</span>';
      note();
    }
    function note() {
      const doc = getDoc();
      const m = findMatch(doc, { ...f, name: f.name || typeOf(f.type).label });
      $('#c-note', el).innerHTML = m
        ? `<div class="note">${SPARK}倉入面已經有 ${m.units.length} 件${esc(m.name)}，會自動加到 ${m.units.length + f.qty} 件</div>`
        : '';
    }
    for (const [input, key] of [[name, 'name'], [brand, 'brand'], [shade, 'shade']]) {
      input.addEventListener('input', () => { touched.add(key); f[key] = input.value.trim() || null; note(); });
    }
    wireTypeSelect(type, () => f.type, (k) => { touched.add('type'); f.type = k; note(); });

    el.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.focus) { const i = $(`#${b.dataset.focus}`, el); i.focus(); i.select?.(); }
      if (b.dataset.q) { f.qty = Math.max(1, Math.min(50, f.qty + Number(b.dataset.q))); fill(); }
      if (b.dataset.m) { f.exp = addMonths(todayISO(), Number(b.dataset.m)); fill(); }
      if ('clear' in b.dataset) { f.exp = null; fill(); }
      if ('pick' in b.dataset) { const before = f.exp; const v = await pickDate(f.exp, (d) => { f.exp = d; fill(); }); f.exp = v || before; fill(); }
      if ('back' in b.dataset && onBackPhoto) {
        const r = await onBackPhoto();
        if (r?.expiry) { f.exp = r.expiry; fill(); toast('認到到期日'); }
        else if (r?.paoMonths) { f.exp = addMonths(todayISO(), r.paoMonths); fill(); toast(`開封後 ${r.paoMonths} 個月`); }
        else if (r) toast('背面認唔到日期，可以自己揀');
      }
      if (b.id === 'c-skip') { sheet.close(); return; }
      if (b.id === 'c-save') {
        const res = addToDoc(getDoc(), { ...f, name: f.name || typeOf(f.type).label }, f.qty, f.exp);
        commit(res.doc);
        saved = true;
        toast(res.merged ? `已加到 ${res.product.units.length} 件` : '已收入魔法寶庫');
        sheet.close();
      }
    });

    fill();
    if (waiting) {
      item.pending.then((r) => {
        $('#c-wait', el).textContent = r ? '' : `認唔到（${aiError?.() || '暫時用唔到'}），自己填住先`;
        if (r) { Object.assign(f, Object.fromEntries(Object.entries(pick(r)).filter(([k]) => !touched.has(k)))); fill(); }
      });
    }
  });
}

function pick(r) {
  const out = { brand: r.brand || null, name: r.name || null, shade: r.shade || null, type: r.type || 'other' };
  if (r.expiry) out.exp = r.expiry;
  return out;
}

// ---------- 類別詳情 ----------
export function openType(typeKey, { onChange } = {}) {
  const t = typeOf(typeKey);
  const cat = CATEGORIES.find((c) => c.key === t.cat);
  const sheet = openSheet('<div id="t-body"></div>', { label: t.label, onClose: onChange });
  const el = sheet.el;

  function render() {
    const products = productsOfType(getDoc(), typeKey);
    if (!products.length) { sheet.close(); return; }
    const total = products.reduce((s, p) => s + p.units.length, 0);
    $('#t-body', el).innerHTML = `
      <div style="display:flex;align-items:flex-end;justify-content:space-between;margin-top:8px">
        <div><span class="crumb">${cat.label}</span><h2>${esc(typeOf(typeKey).label)}${t.custom ? ` <button type="button" class="pen" data-manage aria-label="改類別">${PEN}</button>` : ''}</h2></div>
        <span style="font-size:14px;color:#6B5A3A;padding-bottom:4px">${products.length} 款 · 共 <b class="cnt" style="font-size:22px">${total}</b> 件</span>
      </div>
      ${products.map((p) => `
        <div class="prod">
          <div class="prod-head">
            ${icon(t.icon, 18)}
            <div style="flex:1;min-width:0">
              ${p.brand ? `<span class="bname">${esc(p.brand)}</span>` : ''}
              <span style="display:flex;align-items:center;gap:6px"><span style="font-size:16px;font-weight:500">${esc(p.name)}${p.shade ? ` · ${esc(p.shade)}` : ''}</span><button class="pen" type="button" data-edit="${p.id}" aria-label="改${esc(p.name)}">${PEN}</button></span>
            </div>
            <span class="cnt" style="font-size:20px">×${p.units.length}</span>
          </div>
          ${p.units.map((u) => {
            const st = expiryStatus(u.exp);
            return `<div class="unitrow"><button type="button" class="d" data-date="${p.id}|${u.id}" aria-label="改到期日">${st === 'soon' || st === 'expired' ? `<span class="shade">${expiryText(u.exp)}</span>` : expiryText(u.exp)}</button><button type="button" class="ghost" data-use="${p.id}|${u.id}">用完</button></div>`;
          }).join('')}
          <button type="button" class="linkbtn" data-add="${p.id}" style="padding:8px 0 4px 30px;font-size:14px">+ 加多一件</button>
        </div>`).join('')}
      <p class="sub" style="margin-top:12px">同一款買多件會自動歸埋一齊；每件可以有自己嘅到期日</p>`;
  }

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.use) {
      const [pid, uidv] = b.dataset.use.split('|');
      commit(useUnit(getDoc(), pid, uidv));
      toast('任務完成！收咗去任務完成區');
      render();
    }
    if (b.dataset.add) { commit(addUnit(getDoc(), b.dataset.add, null)); render(); }
    if (b.dataset.date) {
      const [pid, uidv] = b.dataset.date.split('|');
      const cur = getDoc().products.find((p) => p.id === pid)?.units.find((u) => u.id === uidv)?.exp;
      const v = await pickDate(cur);
      if (v) { commit(setUnitExpiry(getDoc(), pid, uidv, v)); render(); }
    }
    if (b.dataset.edit) openEdit(b.dataset.edit, { onDone: render });
    if ('manage' in b.dataset) { await openTypeForm({ key: typeKey }); render(); }
  });

  render();
}

// ---------- 改資料 ----------
export function openEdit(pid, { onDone } = {}) {
  const p = getDoc().products.find((x) => x.id === pid);
  if (!p) return;
  let armed = false;
  const sheet = openSheet(`
    <h2 style="margin-top:8px">改資料</h2>
    <label class="field"><span>產品名</span><input id="e-name" value="${esc(p.name)}"></label>
    <label class="field"><span>品牌</span><input id="e-brand" value="${esc(p.brand || '')}" placeholder="可以留空"></label>
    <label class="field"><span>色號</span><input id="e-shade" value="${esc(p.shade || '')}" placeholder="可以留空"></label>
    <label class="field"><span>類別</span><select id="e-type">${typeOptions(p.type)}</select></label>
    <button type="button" class="primary" id="e-save">${CHECK}儲存</button>
    <div style="text-align:center;margin-top:10px"><button type="button" class="linkbtn danger" id="e-del">刪除呢款</button></div>`, { label: '改資料', onClose: onDone });
  const el = sheet.el;
  let eType = p.type;
  wireTypeSelect($('#e-type', el), () => eType, (k) => { eType = k; });
  $('#e-save', el).addEventListener('click', () => {
    commit(editProduct(getDoc(), pid, { name: $('#e-name', el).value, brand: $('#e-brand', el).value, shade: $('#e-shade', el).value, type: eType }));
    toast('改好咗');
    sheet.close();
  });
  $('#e-del', el).addEventListener('click', (e) => {
    if (!armed) { armed = true; e.currentTarget.textContent = '再撳一次確認刪除（所有件數都會刪）'; return; }
    commit(deleteProduct(getDoc(), pid));
    toast('已刪除');
    sheet.close();
  });
}

// ---------- 設定 ----------
// 帳戶 (optional): keep this phone's items under a 魔法碼, or log in on a new phone.
export function openAccount({ onLogout, onClaim, onLogin }) {
  const code = accountName();
  const sheet = openSheet(`
    <h2 style="margin-top:8px">帳戶</h2>
    ${code ? `
      <div class="field"><span>你嘅魔法碼</span><span style="display:flex;align-items:center;gap:8px"><b id="s-code" style="font-size:16px;letter-spacing:1px">${esc(code.slice(0, 2))}••••${esc(code.slice(-2))}</b><button type="button" class="linkbtn" id="s-show" style="font-size:13px;padding:6px 0">顯示</button></span></div>
      <p class="sub" style="font-size:14px;line-height:1.7;margin:10px 0 4px">換手機或者刪咗網站：撳「已經有帳戶？登入」，輸入魔法碼就搵返晒。唔好話俾人知。</p>
      <div style="text-align:center;margin-top:16px"><button type="button" class="linkbtn danger" id="s-out">登出呢部手機</button></div>`
    : `
      <p class="sub" style="font-size:14px;line-height:1.7;margin:10px 0 4px">唔開帳戶都用得。不過而家啲寶物只係記喺呢部手機，刪咗網站、換手機或者清咗 Safari 就會冇晒。<br>改一組魔法碼（可選），之後喺邊部手機都搵得返。</p>
      <div class="opts" style="margin-top:14px"><button type="button" class="opt cam" id="s-claim">開帳戶</button><button type="button" class="opt" id="s-login">已經有帳戶？登入</button></div>`}`, { label: '帳戶' });
  const el = sheet.el;
  $('#s-claim', el)?.addEventListener('click', () => { sheet.close(); onClaim(); });
  $('#s-login', el)?.addEventListener('click', () => { sheet.close(); onLogin(); });
  $('#s-show', el)?.addEventListener('click', (e) => { $('#s-code', el).textContent = code; e.currentTarget.remove(); });
  $('#s-out', el)?.addEventListener('click', () => { sheet.close(); onLogout(); });
}

export function openSettings() {
  const sheet = openSheet(`
    <h2 style="margin-top:8px">設定</h2>
    <div class="sub" style="margin-top:14px">我的類別</div>
    <div class="opts" id="s-types" style="margin-top:8px"></div>
    <div class="opts" style="margin-top:18px"><button type="button" class="opt" id="s-export">下載備份</button></div>
    <p class="sub" style="font-size:13px;line-height:1.7;margin-top:16px">iPhone：Safari 撳「Share」→「Add to Home Screen」，就可以好似 app 咁用。</p>`, { label: '設定' });
  const el = sheet.el;
  const drawTypes = () => {
    $('#s-types', el).innerHTML = customTypes().map((t) => `<button type="button" class="opt" data-ct="${t.key}" style="display:inline-flex;align-items:center;gap:5px">${icon(t.icon, 14)}${esc(t.label)}</button>`).join('')
      + '<button type="button" class="opt" id="s-newtype">＋ 新類別</button>';
  };
  drawTypes();
  $('#s-types', el).addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    await openTypeForm(b.dataset.ct ? { key: b.dataset.ct } : {});
    drawTypes();
  });
  $('#s-export', el).addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(getDoc(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `meowsure-backup-${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
}
