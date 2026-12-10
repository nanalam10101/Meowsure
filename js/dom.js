// Tiny DOM helpers: escaped templates, icons, toast, bottom sheets.
import { ICONS } from './taxonomy.js';

export const $ = (sel, root = document) => root.querySelector(sel);

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function icon(key, size = 16, color = '#C4974A', width = 1.6) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0"><path d="${ICONS[key] || ICONS.spark}"></path></svg>`;
}

export const SPARK = '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0"><path d="M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2z" fill="#D2A657"></path></svg>';
export const LENS = '<span class="lens"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="m20 20-4-4"></path></svg></span>';
export const CAMERA = (c = '#FFF6E6', s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>`;
export const PEN = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#B4547A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l3-1 11-11-2-2L5 17l-1 3zM14 6l2-2 4 4-2 2"></path></svg>';
export const CLOSE = (c = '#FFFFFF') => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"></path></svg>`;
export const BACK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4A2B37" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"></path></svg>';
export const CHECK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFF6E6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"></path></svg>';

let toastTimer;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
}

// Bottom sheet. Returns { el, close }. onClose runs once when it closes.
export function openSheet(html, { onClose, label = '詳情' } = {}) {
  const layer = $('#layer');
  const back = document.createElement('div');
  back.className = 'backdrop';
  const sheet = document.createElement('section');
  sheet.className = 'sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', label);
  sheet.innerHTML = `<span class="handle" aria-hidden="true"></span>${html}`;
  layer.append(back, sheet);
  requestAnimationFrame(() => { back.classList.add('on'); sheet.classList.add('on'); });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    back.classList.remove('on');
    sheet.classList.remove('on');
    setTimeout(() => { back.remove(); sheet.remove(); }, 260);
    onClose?.();
  };
  back.addEventListener('click', close);
  return { el: sheet, close };
}

export function makeDust() {
  const box = $('#dust');
  if (!box || box.childElementCount) return;
  let html = '';
  const stars = [[6, 5, 10, .9], [38, 3, 7, .7], [62, 16, 9, .8], [5, 30, 8, .6], [92, 36, 11, .7], [87, 56, 7, .6], [3, 62, 9, .55], [94, 76, 9, .6], [8, 90, 7, .5], [52, 96, 8, .5]];
  for (const [x, y, s, o] of stars) html += `<svg width="${s}" height="${s}" viewBox="0 0 24 24" style="left:${x}%;top:${y}%;opacity:${o}"><path d="M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2z" fill="#D9B46A"></path></svg>`;
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 46; i++) {
    const s = [2, 2, 3, 3, 4][Math.floor(rnd() * 5)];
    html += `<span style="left:${(rnd() * 98).toFixed(1)}%;top:${(rnd() * 98).toFixed(1)}%;width:${s}px;height:${s}px;opacity:${(0.35 + rnd() * 0.45).toFixed(2)}"></span>`;
  }
  box.innerHTML = html;
}
