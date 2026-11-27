/* ==========================================================================
   cutout.js — photo loading, automatic background removal and the
   touch-up editor (magic erase, erase/restore brush, pinch zoom, undo).
   A mask is a Uint8ClampedArray of alpha values (255 keep, 0 removed).
   ========================================================================== */
const Cutout = (() => {
  function loadFile(file, max = 1000) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        let w = img.naturalWidth, h = img.naturalHeight;
        const s = Math.min(1, max / Math.max(w, h));
        w = Math.max(1, Math.round(w * s)); h = Math.max(1, Math.round(h * s));
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        res(c);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("That file isn't a photo this browser can open. Try a JPG or PNG.")); };
      img.src = url;
    });
  }
  const getData = c => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);

  // perceptual-ish distance², scaled so values compare to tol² on a 0..255 scale
  function d2(d, i, r, g, b) { const dr = d[i] - r, dg = d[i + 1] - g, db = d[i + 2] - b; return (2 * dr * dr + 4 * dg * dg + 3 * db * db) / 9; }

  function borderCenters(img) {
    const { width: w, height: h, data: d } = img;
    const S = [], step = Math.max(1, Math.floor((w + h) / 500));
    for (let x = 0; x < w; x += step) S.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y += step) S.push(y * w, y * w + w - 1);
    let C = [];
    for (let k = 0; k < 4; k++) { const i = S[Math.floor((k + .5) / 4 * S.length)] * 4; C.push([d[i], d[i + 1], d[i + 2], 0]); }
    for (let it = 0; it < 8; it++) {
      const acc = C.map(() => [0, 0, 0, 0]);
      for (const p of S) {
        const i = p * 4; let best = 0, bd = Infinity;
        for (let k = 0; k < C.length; k++) { const v = d2(d, i, C[k][0], C[k][1], C[k][2]); if (v < bd) { bd = v; best = k; } }
        const a = acc[best]; a[0] += d[i]; a[1] += d[i + 1]; a[2] += d[i + 2]; a[3]++;
      }
      C = acc.map((a, k) => a[3] ? [a[0] / a[3], a[1] / a[3], a[2] / a[3], a[3]] : [C[k][0], C[k][1], C[k][2], 0]);
    }
    return C.filter(c => c[3] >= S.length * .1);
  }

  function alphaMask(img) {
    const { width: w, height: h, data: d } = img, N = w * h;
    let clear = 0, n = 0;
    for (let x = 0; x < w; x += 4) { n += 2; if (d[x * 4 + 3] < 20) clear++; if (d[((h - 1) * w + x) * 4 + 3] < 20) clear++; }
    if (clear / n < .6) return null;
    const m = new Uint8ClampedArray(N);
    for (let p = 0; p < N; p++) m[p] = d[p * 4 + 3];
    return m;
  }

  function autoMask(img, tol = 30) {
    const pre = alphaMask(img);
    if (pre) return { mask: pre, ok: true };
    const { width: w, height: h, data: d } = img, N = w * h;
    const C = borderCenters(img);
    const T2 = tol * tol, Tl2 = (tol * .45) ** 2, Tw2 = (tol * 2.4) ** 2;
    const near = p => { const i = p * 4; let bd = Infinity; for (let k = 0; k < C.length; k++) { const v = d2(d, i, C[k][0], C[k][1], C[k][2]); if (v < bd) bd = v; } return bd; };
    const bg = new Uint8Array(N), q = new Int32Array(N);
    let qh = 0, qt = 0;
    const seed = p => { if (!bg[p] && near(p) < T2) { bg[p] = 1; q[qt++] = p; } };
    for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
    while (qh < qt) {
      const p = q[qh++], x = p % w, pi = p * 4;
      const r = d[pi], g = d[pi + 1], b = d[pi + 2];
      for (let k = 0; k < 4; k++) {
        let n;
        if (k === 0) { if (x === 0) continue; n = p - 1; }
        else if (k === 1) { if (x === w - 1) continue; n = p + 1; }
        else if (k === 2) { if (p < w) continue; n = p - w; }
        else { if (p >= N - w) continue; n = p + w; }
        if (bg[n]) continue;
        const dn = near(n);
        if (dn < T2 || (d2(d, n * 4, r, g, b) < Tl2 && dn < Tw2)) { bg[n] = 1; q[qt++] = n; }
      }
    }
    const mask = new Uint8ClampedArray(N);
    for (let p = 0; p < N; p++) mask[p] = bg[p] ? 0 : 255;
    removeIslands(mask, w, h, Math.max(40, N * .003));
    let fg = 0;
    for (let p = 0; p < N; p++) if (mask[p]) fg++;
    const ratio = fg / N;
    if (ratio < .02 || ratio > .985) return { mask: new Uint8ClampedArray(N).fill(255), ok: false };
    return { mask, ok: true };
  }

  function removeIslands(mask, w, h, min) {
    const N = w * h, lab = new Int32Array(N).fill(-1), q = new Int32Array(N);
    for (let s = 0; s < N; s++) {
      if (!mask[s] || lab[s] !== -1) continue;
      let qh = 0, qt = 0; q[qt++] = s; lab[s] = s;
      while (qh < qt) {
        const p = q[qh++], x = p % w;
        if (x > 0 && mask[p - 1] && lab[p - 1] === -1) { lab[p - 1] = s; q[qt++] = p - 1; }
        if (x < w - 1 && mask[p + 1] && lab[p + 1] === -1) { lab[p + 1] = s; q[qt++] = p + 1; }
        if (p >= w && mask[p - w] && lab[p - w] === -1) { lab[p - w] = s; q[qt++] = p - w; }
        if (p < N - w && mask[p + w] && lab[p + w] === -1) { lab[p + w] = s; q[qt++] = p + w; }
      }
      if (qt < min) for (let i = 0; i < qt; i++) mask[q[i]] = 0;
    }
  }

  function magic(img, mask, x, y, tol, value = 0) {
    const { width: w, height: h, data: d } = img;
    x = Math.max(0, Math.min(w - 1, x | 0)); y = Math.max(0, Math.min(h - 1, y | 0));
    const p0 = y * w + x, i0 = p0 * 4, r = d[i0], g = d[i0 + 1], b = d[i0 + 2], T2 = tol * tol, N = w * h;
    const seen = new Uint8Array(N), q = new Int32Array(N);
    let qh = 0, qt = 0; q[qt++] = p0; seen[p0] = 1;
    let x0 = x, y0 = y, x1 = x, y1 = y;
    while (qh < qt) {
      const p = q[qh++], px = p % w, py = (p / w) | 0;
      mask[p] = value;
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
      const ns = [px > 0 ? p - 1 : -1, px < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < N - w ? p + w : -1];
      for (const n of ns) { if (n < 0 || seen[n]) continue; seen[n] = 1; if (d2(d, n * 4, r, g, b) < T2) q[qt++] = n; }
    }
    return [x0, y0, x1 + 1, y1 + 1];
  }

  // Apply mask, soften the edge by a pixel, trim to content, cap size.
  function render(src, mask, max = 820) {
    const w = src.width, h = src.height, img = getData(src), d = img.data;
    const soft = new Uint8ClampedArray(mask.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (!mask[p]) continue;
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) { s += 255; n++; continue; }
        s += mask[yy * w + xx]; n++;
      }
      soft[p] = Math.min(mask[p], s / n);
    }
    let minx = w, miny = h, maxx = -1, maxy = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, a = soft[p] * d[p * 4 + 3] / 255;
      d[p * 4 + 3] = a;
      if (a > 14) { if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; }
    }
    if (maxx < 0) return null;
    const pad = 2;
    minx = Math.max(0, minx - pad); miny = Math.max(0, miny - pad); maxx = Math.min(w - 1, maxx + pad); maxy = Math.min(h - 1, maxy + pad);
    const cw = maxx - minx + 1, ch = maxy - miny + 1;
    const full = document.createElement('canvas'); full.width = w; full.height = h;
    full.getContext('2d').putImageData(img, 0, 0);
    const s = Math.min(1, max / Math.max(cw, ch));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(cw * s)); out.height = Math.max(1, Math.round(ch * s));
    const ctx = out.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(full, minx, miny, cw, ch, 0, 0, out.width, out.height);
    return out;
  }

  function toBlob(canvas) {
    return new Promise(res => {
      canvas.toBlob(b => {
        if (b && b.type === 'image/webp') return res(b);
        canvas.toBlob(p => res(p), 'image/png');
      }, 'image/webp', .9);
    });
  }

  /* ---------- the touch-up editor ---------- */
  function openEditor(src, mask0, { tol = 30 } = {}) {
    return new Promise(resolve => {
      const ov = document.getElementById('editor');
      const w = src.width, h = src.height, img = getData(src);
      let mask = new Uint8ClampedArray(mask0);
      const undo = [];
      let tool = 'magic', brush = 26, tolerance = tol;
      ov.innerHTML = `
        <div class="ed-head">
          <button class="btn ghost" data-a="cancel" type="button">Cancel</button>
          <div class="ed-title">TOUCH UP</div>
          <button class="btn pink" data-a="done" type="button">Done</button>
        </div>
        <div class="ed-stage checker" id="edStage"><div class="ed-wrap" id="edWrap"><canvas id="edCanvas"></canvas></div></div>
        <div class="ed-hint" id="edHint"></div>
        <div class="ed-tools">
          <div class="seg" role="group" aria-label="Tool">
            <button type="button" data-t="magic" class="on">Magic erase</button>
            <button type="button" data-t="erase">Erase</button>
            <button type="button" data-t="restore">Restore</button>
          </div>
          <div class="ed-sliders">
            <label class="slider"><span>Brush</span><input id="edBrush" type="range" min="6" max="90" value="${brush}"></label>
            <label class="slider"><span>Match</span><input id="edTol" type="range" min="6" max="80" value="${tolerance}"></label>
          </div>
          <div class="ed-row">
            <button class="btn" type="button" data-a="undo">Undo</button>
            <button class="btn" type="button" data-a="auto">Auto cut</button>
            <button class="btn" type="button" data-a="all">Keep all</button>
          </div>
        </div>`;
      ov.hidden = false;
      const cv = ov.querySelector('#edCanvas'), wrap = ov.querySelector('#edWrap'), stage = ov.querySelector('#edStage');
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d');
      const out = ctx.createImageData(w, h);
      const hints = { magic: 'Tap a background area to erase everything that colour around it. Pinch with two fingers to zoom.', erase: 'Paint over anything that should go. Pinch with two fingers to zoom.', restore: 'Paint to bring back parts of the photo. Faded areas are what you removed.' };
      const hint = () => { ov.querySelector('#edHint').textContent = hints[tool]; };
      function draw(x0 = 0, y0 = 0, x1 = w, y1 = h) {
        x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(w, Math.ceil(x1)); y1 = Math.min(h, Math.ceil(y1));
        const d = img.data, o = out.data, ghost = tool === 'restore' ? 70 : 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const p = y * w + x, i = p * 4;
          o[i] = d[i]; o[i + 1] = d[i + 1]; o[i + 2] = d[i + 2];
          o[i + 3] = (mask[p] || ghost) * d[i + 3] / 255;
        }
        ctx.putImageData(out, 0, 0, x0, y0, x1 - x0, y1 - y0);
      }
      // fit canvas into stage
      let view = { s: 1, tx: 0, ty: 0 };
      function layout() {
        const r = stage.getBoundingClientRect();
        const sc = Math.min(r.width / w, r.height / h);
        cv.style.width = (w * sc) + 'px'; cv.style.height = (h * sc) + 'px';
        wrap.style.left = ((r.width - w * sc) / 2) + 'px'; wrap.style.top = ((r.height - h * sc) / 2) + 'px';
        applyView();
      }
      const applyView = () => { wrap.style.transform = `translate(${view.tx}px, ${view.ty}px) scale(${view.s})`; };
      const toImg = (cx, cy) => { const r = cv.getBoundingClientRect(); return [(cx - r.left) / r.width * w, (cy - r.top) / r.height * h, w / r.width]; };
      const pushUndo = () => { undo.push(mask.slice()); if (undo.length > 20) undo.shift(); };

      function stamp(x, y, rad, val, box) {
        const r2 = rad * rad, xa = Math.max(0, Math.floor(x - rad)), xb = Math.min(w - 1, Math.ceil(x + rad)), ya = Math.max(0, Math.floor(y - rad)), yb = Math.min(h - 1, Math.ceil(y + rad));
        for (let yy = ya; yy <= yb; yy++) for (let xx = xa; xx <= xb; xx++) { const dx = xx - x, dy = yy - y; if (dx * dx + dy * dy <= r2) mask[yy * w + xx] = val; }
        box[0] = Math.min(box[0], xa); box[1] = Math.min(box[1], ya); box[2] = Math.max(box[2], xb + 1); box[3] = Math.max(box[3], yb + 1);
      }

      const pts = new Map();
      let mode = null, last = null, gesture = null, moved = 0, downAt = null;
      stage.addEventListener('pointerdown', e => {
        stage.setPointerCapture(e.pointerId);
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 1) {
          mode = 'paint'; moved = 0; downAt = [e.clientX, e.clientY];
          pushUndo();
          last = toImg(e.clientX, e.clientY);
          if (tool !== 'magic') { const box = [w, h, 0, 0]; stamp(last[0], last[1], brush / 2 * last[2], tool === 'erase' ? 0 : 255, box); draw(...box); }
        } else if (pts.size === 2) {
          if (mode === 'paint' && undo.length) { mask = undo.pop(); draw(); }
          mode = 'gesture';
          const [a, b] = [...pts.values()];
          gesture = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, s: view.s, tx: view.tx, ty: view.ty };
        }
      });
      stage.addEventListener('pointermove', e => {
        if (!pts.has(e.pointerId)) return;
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (mode === 'paint') {
          moved = Math.max(moved, Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]));
          if (tool === 'magic') return;
          const cur = toImg(e.clientX, e.clientY), rad = brush / 2 * cur[2];
          const box = [w, h, 0, 0], dist = Math.hypot(cur[0] - last[0], cur[1] - last[1]), steps = Math.max(1, Math.ceil(dist / Math.max(1, rad / 3)));
          for (let i = 1; i <= steps; i++) stamp(last[0] + (cur[0] - last[0]) * i / steps, last[1] + (cur[1] - last[1]) * i / steps, rad, tool === 'erase' ? 0 : 255, box);
          draw(...box); last = cur;
        } else if (mode === 'gesture' && pts.size >= 2) {
          const [a, b] = [...pts.values()];
          const dd = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          const s = Math.max(1, Math.min(8, gesture.s * dd / gesture.d));
          const r = stage.getBoundingClientRect(), wl = parseFloat(wrap.style.left) || 0, wt = parseFloat(wrap.style.top) || 0;
          // keep the point under the starting midpoint under the fingers
          const ox = gesture.mx - r.left - wl, oy = gesture.my - r.top - wt;
          const ix = (ox - gesture.tx) / gesture.s, iy = (oy - gesture.ty) / gesture.s;
          view = { s, tx: mx - r.left - wl - ix * s, ty: my - r.top - wt - iy * s };
          applyView();
        }
      });
      const end = e => {
        if (!pts.has(e.pointerId)) return;
        pts.delete(e.pointerId);
        if (mode === 'paint' && tool === 'magic' && moved < 10 && e.type === 'pointerup') {
          const p = toImg(e.clientX, e.clientY);
          const box = magic(img, mask, p[0], p[1], tolerance, 0);
          draw(...box);
        } else if (mode === 'paint' && tool === 'magic' && undo.length) undo.pop();
        if (pts.size === 0) mode = null;
      };
      stage.addEventListener('pointerup', end);
      stage.addEventListener('pointercancel', end);

      ov.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => {
        tool = b.dataset.t;
        ov.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b));
        hint(); draw();
      }));
      ov.querySelector('#edBrush').addEventListener('input', e => { brush = +e.target.value; });
      ov.querySelector('#edTol').addEventListener('input', e => { tolerance = +e.target.value; });
      const close = val => { ov.hidden = true; ov.innerHTML = ''; window.removeEventListener('resize', layout); resolve(val); };
      ov.querySelector('[data-a="cancel"]').addEventListener('click', () => close(null));
      ov.querySelector('[data-a="done"]').addEventListener('click', () => close({ mask, tol: tolerance }));
      ov.querySelector('[data-a="undo"]').addEventListener('click', () => { if (undo.length) { mask = undo.pop(); draw(); } });
      ov.querySelector('[data-a="auto"]').addEventListener('click', () => { pushUndo(); mask = autoMask(img, tolerance).mask; draw(); });
      ov.querySelector('[data-a="all"]').addEventListener('click', () => { pushUndo(); mask = new Uint8ClampedArray(w * h).fill(255); draw(); });
      window.addEventListener('resize', layout);
      hint(); draw();
      requestAnimationFrame(layout);
    });
  }

  // Average colour of a small square around (x,y) — for picking makeup shades from photos.
  function sample(canvas, x, y, r = 3) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const x0 = Math.max(0, Math.round(x - r)), y0 = Math.max(0, Math.round(y - r));
    const ww = Math.min(canvas.width - x0, r * 2 + 1), hh = Math.min(canvas.height - y0, r * 2 + 1);
    const d = ctx.getImageData(x0, y0, ww, hh).data;
    let R = 0, G = 0, B = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 20) continue; R += d[i]; G += d[i + 1]; B += d[i + 2]; n++; }
    if (!n) return null;
    return '#' + [R / n, G / n, B / n].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  }

  return { loadFile, getData, autoMask, render, toBlob, openEditor, sample };
})();
