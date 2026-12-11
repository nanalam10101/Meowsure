// Full-screen camera: 影相 / 連拍 / 打字 / 貼圖. Uses the live camera when allowed,
// otherwise falls back to the system camera / photo picker.
import { $, toast, CLOSE } from './dom.js';
import { fromFile, fromVideo } from './image.js';

const MODES = [['photo', '影相'], ['burst', '連拍'], ['type', '打字'], ['paste', '貼圖']];

// opts: { side: 'front'|'back', single: bool }
// resolves { photos: [dataURL...], backs: [dataURL|null...] } | { text } | null (closed)
// 連拍: every shot is a front by default; 「＋ 影背面」 makes the NEXT shot the back of the last product.
export function openCamera({ side = 'front', single = false } = {}) {
  return new Promise((resolve) => {
    let mode = 'photo';
    let stream = null;
    const shots = [];
    const backs = [];
    let nextBack = false;
    const root = document.createElement('section');
    root.className = 'camera';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', '入倉庫');
    document.body.append(root);

    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = 'image/*';
    picker.hidden = true;
    root.append(picker);

    function finish(value) {
      stream?.getTracks().forEach((t) => t.stop());
      root.remove();
      resolve(value);
    }

    function render() {
      const backNow = side === 'back' || (mode === 'burst' && nextBack);
      // 連拍: the 正面／背面 pill is a real switch (背面 = back of the last product shot).
      const sideBar = mode === 'burst' && side === 'front'
        ? `<div class="side switch" role="group" aria-label="影正面定背面"><button type="button" data-side="front" class="${backNow ? '' : 'on'}">① 正面</button><button type="button" data-side="back" class="${backNow ? 'on' : ''}">② 背面${shots.length ? ` · 第 ${shots.length} 件` : ''}</button></div>`
        : backNow
          ? '<div class="side"><span>① 正面</span><span class="on">② 背面 · 影到期日</span></div>'
          : '<div class="side"><span class="on">① 正面</span><span>② 背面 · 可略過</span></div>';
      const body = mode === 'type'
        ? `<div class="view" style="display:flex;align-items:center"><div class="typebox"><input id="k-text" placeholder="例如：Dior 唇膏 999" aria-label="產品名" autocomplete="off"><button type="button" class="primary" id="k-go" style="margin-top:0">魔法鑒定</button></div></div>`
        : mode === 'paste'
          ? `<div class="view"><div class="nocam"><p>喺網上搵到產品相？<br>複製張相，再撳下面個掣</p><button type="button" class="primary" id="k-paste" style="width:220px">貼上圖片</button><button type="button" class="linkbtn" id="k-pick" style="color:#E3C17E">或者由相簿揀</button></div></div>`
          : `<div class="view" id="k-view">
              <video id="k-video" playsinline muted autoplay></video>
              <span class="corner" style="left:22px;top:22px;border-left-width:2px;border-top-width:2px;border-radius:10px 0 0 0"></span>
              <span class="corner" style="right:22px;top:22px;border-right-width:2px;border-top-width:2px;border-radius:0 10px 0 0"></span>
              <span class="corner" style="left:22px;bottom:22px;border-left-width:2px;border-bottom-width:2px;border-radius:0 0 0 10px"></span>
              <span class="corner" style="right:22px;bottom:22px;border-right-width:2px;border-bottom-width:2px;border-radius:0 0 10px 0"></span>
              <p class="hint">${backNow ? '影背面嘅到期日或者開封後符號（例如 12M）' : '對準產品正面，影到個名最好'}</p>
            </div>`;
      const last = shots[shots.length - 1];
      const lastHasBack = Boolean(backs[shots.length - 1]);
      const backBtn = mode === 'burst' && lastHasBack && !nextBack
        ? `<span class="backpill done">✓ 第 ${shots.length} 件已影背面</span>` : '';
      const controls = mode === 'photo' || mode === 'burst'
        ? `${backBtn}<div class="shutter-row">
             <button type="button" class="sqbtn" id="k-gallery" aria-label="由相簿揀">${mode === 'burst' && last ? `<img src="${last}" alt=""><span class="badge">${shots.length}${lastHasBack ? '·背' : ''}</span>` : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#E3C17E" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v14H4zM4 15l5-5 5 5 2-2 4 4"></path></svg>'}</button>
             <button type="button" class="shutter" id="k-shoot" aria-label="影相"><span></span></button>
             ${mode === 'burst' ? `<button type="button" class="sqbtn" id="k-done" style="width:auto;padding:0 12px"${shots.length ? '' : ' disabled'}>完成</button>` : '<span style="width:52px"></span>'}
           </div>`
        : '';
      root.innerHTML = `
        <div class="cam-top"><button type="button" class="iconbtn" id="k-close" aria-label="關閉">${CLOSE()}</button><b>${side === 'back' ? '影背面' : '入倉庫'}</b><span style="width:44px"></span></div>
        <div style="text-align:center">${sideBar}</div>
        ${body}
        <div class="cam-bottom">
          ${single ? '' : `<nav class="modes">${MODES.map(([k, l]) => `<button type="button" data-mode="${k}" class="${k === mode ? 'on' : ''}">${l}</button>`).join('')}</nav>`}
          ${controls}
        </div>`;
      root.append(picker);
      if (mode === 'photo' || mode === 'burst') startVideo();
      if (mode === 'type') setTimeout(() => $('#k-text', root)?.focus(), 50);
    }

    async function startVideo() {
      const video = $('#k-video', root);
      if (!video) return;
      if (!navigator.mediaDevices?.getUserMedia) return noCamera();
      try {
        if (!stream) stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false });
        video.srcObject = stream;
        await video.play().catch(() => {});
      } catch {
        noCamera();
      }
    }

    function noCamera() {
      const view = $('#k-view', root);
      if (view) view.innerHTML = '<div class="nocam"><p>開唔到相機（可能未俾權限）<br>撳下面個掣用手機相機影</p><button type="button" class="primary" id="k-sys" style="width:220px">用相機影</button></div>';
    }

    async function takeFromFile(file) {
      if (!file) return;
      try {
        const url = await fromFile(file);
        got(url);
      } catch {
        toast('開唔到張相');
      }
    }

    function got(url) {
      if (mode === 'burst' && nextBack && shots.length) { backs[shots.length - 1] = url; nextBack = false; toast(`已加第 ${shots.length} 件背面`); render(); return; }
      if (mode === 'burst') { shots.push(url); backs.push(null); render(); return; }
      finish({ photos: [url] });
    }

    root.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'k-close') return finish(shots.length ? { photos: shots, backs } : null);
      if (b.dataset.side) {
        const want = b.dataset.side === 'back';
        if (want && !shots.length) return toast('先影咗正面，再撳背面');
        if (want === nextBack) return;
        nextBack = want;
        return render();
      }
      if (b.dataset.mode) {
        mode = b.dataset.mode;
        nextBack = false;
        if (mode !== 'photo' && mode !== 'burst') { stream?.getTracks().forEach((t) => t.stop()); stream = null; }
        return render();
      }
      if (b.id === 'k-shoot') {
        const video = $('#k-video', root);
        if (video && video.videoWidth) return got(fromVideo(video));
        picker.setAttribute('capture', 'environment');
        picker.multiple = false;
        return picker.click();
      }
      if (b.id === 'k-sys') { picker.setAttribute('capture', 'environment'); picker.multiple = false; return picker.click(); }
      if (b.id === 'k-gallery' || b.id === 'k-pick') { picker.removeAttribute('capture'); picker.multiple = mode === 'burst' && !nextBack; return picker.click(); }
      if (b.id === 'k-done') return finish({ photos: shots, backs });
      if (b.id === 'k-go') {
        const text = $('#k-text', root).value.trim();
        if (!text) return toast('打個產品名先');
        return finish({ text });
      }
      if (b.id === 'k-paste') {
        try {
          const items = await navigator.clipboard.read();
          for (const it of items) {
            const t = it.types.find((x) => x.startsWith('image/'));
            if (t) return takeFromFile(await it.getType(t));
          }
          toast('剪貼簿冇圖片');
        } catch {
          toast('讀唔到剪貼簿，試吓由相簿揀');
        }
      }
    });

    root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.id === 'k-text') $('#k-go', root)?.click();
    });

    picker.addEventListener('change', async () => {
      const files = [...picker.files];
      picker.value = '';
      if (mode === 'burst' && nextBack) { if (files[0]) takeFromFile(files[0]); return; }
      if (mode === 'burst') {
        for (const f of files) { const url = await fromFile(f).catch(() => null); if (url) { shots.push(url); backs.push(null); } }
        render();
        return;
      }
      takeFromFile(files[0]);
    });

    render();
  });
}
