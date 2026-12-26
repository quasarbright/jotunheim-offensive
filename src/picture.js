// A small still of what's drawn right now, for a clip's row on the Clips board. The canvas is only good till the browser shows it, so call this right after drawing.
const W = 256, H = 144;
export function still(canvas) {
  const to = Object.assign(document.createElement('canvas'), { width: W, height: H }), { width: w, height: h } = canvas, k = Math.min(w / W, h / H), sw = W * k, sh = H * k; to.getContext('2d').drawImage(canvas, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, W, H);
  return new Promise((yes) => to.toBlob((b) => { if (!b) { yes(''); return; } const r = new FileReader(); r.onload = () => yes(r.result); r.onerror = () => yes(''); r.readAsDataURL(b); }, 'image/jpeg', 0.75));
}
