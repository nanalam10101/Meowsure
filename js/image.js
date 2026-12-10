// Shrink photos on the phone before upload: longest side 1024px, JPEG 0.8 (~100–200 KB).
const MAX = 1024;

export function fromCanvasSource(src, w, h) {
  const scale = Math.min(1, MAX / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}

export function fromVideo(video) {
  return fromCanvasSource(video, video.videoWidth, video.videoHeight);
}

export async function fromFile(file) {
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const url = fromCanvasSource(bmp, bmp.width, bmp.height);
      bmp.close?.();
      return url;
    } catch { /* fall back to <img> */ }
  }
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = src;
    });
    return fromCanvasSource(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function base64Of(dataUrl) {
  return dataUrl.split(',')[1] || '';
}
