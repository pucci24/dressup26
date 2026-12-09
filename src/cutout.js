/* ==========================================================================
   cutout.js — photo loading, automatic background removal, shape reading
   (type guess, pairs, garment width) and the touch-up editor (magic erase/keep,
   lasso, erase/restore brush, quick fixes, rotate, pinch zoom, undo).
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

  // the main background colours among some sample pixels (k-means), plus how much they vary
  function centersOf(d, S) {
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
    const keep = C.filter(c => c[3] >= S.length * .1);
    // how much the background itself varies (fabric, wood, noise): sets the default tolerance
    let dev = 0;
    for (const p of S) { const i = p * 4; let bd = Infinity; for (const c of keep) bd = Math.min(bd, d2(d, i, c[0], c[1], c[2])); dev += Math.sqrt(bd); }
    keep.spread = dev / S.length;
    return keep;
  }
  function borderSamples(w, h) {
    const S = [], step = Math.max(1, Math.floor((w + h) / 500));
    for (let x = 0; x < w; x += step) S.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y += step) S.push(y * w, y * w + w - 1);
    return S;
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

  /* Flood the background in from seed pixels S (the photo's border, or the line of a lasso loop).
     A pixel joins if it is close to a background colour, or if it continues a smooth shadow or lighting
     change; it never crosses a real edge. `allowed` (optional) keeps the flood inside a region.
     Returns the background map and the tolerance used. */
  function floodBackground(img, S, tol, allowed) {
    const { width: w, height: h, data: d } = img, N = w * h;
    const C = centersOf(d, S);
    if (!tol) tol = Math.round(Math.max(18, Math.min(34, 14 + C.spread * 2.2)));
    const T2 = tol * tol, Tl2 = (tol * .35) ** 2, Tw2 = (tol * 2.4) ** 2;
    // a lightly blurred copy: steps are judged over two pixels on it, so photo noise can't sneak the
    // background across a real edge (a white stripe on a beige sheet), while soft shadows still pass
    const bl = new Uint8ClampedArray(d.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; const i = (yy * w + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } }
      const o = (y * w + x) * 4; bl[o] = r / n; bl[o + 1] = g / n; bl[o + 2] = b / n;
    }
    // distance of every pixel to the nearest background colour, worked out once
    const NR = new Float32Array(N);
    for (let p = 0; p < N; p++) { const i = p * 4; let bd = Infinity; for (let k = 0; k < C.length; k++) { const v = d2(d, i, C[k][0], C[k][1], C[k][2]); if (v < bd) bd = v; } NR[p] = bd; }
    const near = p => NR[p];
    const bg = new Uint8Array(N), q = new Int32Array(N);
    if (allowed) for (let p = 0; p < N; p++) if (!allowed[p]) bg[p] = 2;   // outside the region: off limits
    let qh = 0, qt = 0;
    for (const p of S) if (!bg[p] && near(p) < T2) { bg[p] = 1; q[qt++] = p; }
    while (qh < qt) {
      const p = q[qh++], x = p % w;
      for (let k = 0; k < 4; k++) {
        let n;
        if (k === 0) { if (x === 0) continue; n = p - 1; }
        else if (k === 1) { if (x === w - 1) continue; n = p + 1; }
        else if (k === 2) { if (p < w) continue; n = p - w; }
        else { if (p >= N - w) continue; n = p + w; }
        if (bg[n]) continue;
        const dn = near(n);
        if (dn < T2) { bg[n] = 1; q[qt++] = n; continue; }
        if (dn >= Tw2) continue;
        let back = 2 * p - n;   // the pixel behind the current one, in the direction of travel
        if (back < 0 || back >= N || (k < 2 && (back / w | 0) !== (p / w | 0))) back = p;
        const bi = back * 4;
        if (d2(bl, n * 4, bl[bi], bl[bi + 1], bl[bi + 2]) >= Tl2) continue;
        // and only through areas that are smooth in every direction (shadows, lighting), never along
        // the soft rim of an object's edge
        const nx = n % w, l = nx > 0 ? n - 1 : n, rr = nx < w - 1 ? n + 1 : n, u = n >= w ? n - w : n, dn2 = n < N - w ? n + w : n;
        if (d2(bl, l * 4, bl[rr * 4], bl[rr * 4 + 1], bl[rr * 4 + 2]) >= Tl2 || d2(bl, u * 4, bl[dn2 * 4], bl[dn2 * 4 + 1], bl[dn2 * 4 + 2]) >= Tl2) continue;
        bg[n] = 1; q[qt++] = n;
      }
    }
    // background showing through closed gaps (glasses lenses, hoops, straps): same colour, a sizeable patch
    const Th2 = T2 * .5, minHole = Math.max(150, N * .002), seen = new Uint8Array(N);
    for (let s = 0; s < N; s++) {
      if (bg[s] || seen[s] || near(s) >= Th2) continue;
      let qh2 = 0, qt2 = 0; q[qt2++] = s; seen[s] = 1;
      while (qh2 < qt2) {
        const p = q[qh2++], x = p % w;
        const ns = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < N - w ? p + w : -1];
        for (const n of ns) if (n >= 0 && !seen[n] && !bg[n] && near(n) < Th2) { seen[n] = 1; q[qt2++] = n; }
      }
      if (qt2 >= minHole) for (let i = 0; i < qt2; i++) bg[q[i]] = 1;
    }
    return { bg, tol };
  }
  // the piece = everything that isn't background, tidied
  function pieceMask(bg, w, h) {
    const N = w * h, mask = new Uint8ClampedArray(N);
    for (let p = 0; p < N; p++) mask[p] = bg[p] ? 0 : 255;
    removeIslands(mask, w, h, Math.max(40, N * .003));
    mask.set(fillHoles(mask, w, h, Math.max(30, N * .0015)));
    return mask;
  }

  // tol: how far a colour may be from the background and still count as background.
  // Left out, it is chosen from how plain the background is (tight for a clean sheet, looser for texture).
  function autoMask(img, tol) {
    const pre = alphaMask(img);
    if (pre) return { mask: pre, ok: true, tol: tol || 20 };
    const { width: w, height: h } = img, N = w * h;
    const r = floodBackground(img, borderSamples(w, h), tol);
    const mask = pieceMask(r.bg, w, h);
    let fg = 0;
    for (let p = 0; p < N; p++) if (mask[p]) fg++;
    const ratio = fg / N;
    if (ratio < .02 || ratio > .985) return { mask: new Uint8ClampedArray(N).fill(255), ok: false, tol: r.tol };
    return { mask, ok: true, tol: r.tol };
  }
  // Cut out again inside a loop someone drew around the piece: whatever lies along the loop is background.
  // Returns null when that would leave almost nothing (the loop cut through the piece).
  function recutInside(img, inside) {
    const { width: w, height: h } = img, N = w * h, S = [];
    let area = 0;
    for (let p = 0; p < N; p++) {
      if (!inside[p]) continue;
      area++;
      const x = p % w;
      if ((x > 0 && !inside[p - 1]) || (x < w - 1 && !inside[p + 1]) || (p >= w && !inside[p - w]) || (p < N - w && !inside[p + w])) S.push(p);
    }
    if (S.length < 8) return null;
    const step = Math.max(1, Math.floor(S.length / 1500)), Ss = step > 1 ? S.filter((_, i) => i % step === 0) : S;
    const { bg } = floodBackground(img, Ss, 0, inside);
    const mask = pieceMask(bg, w, h);
    let fg = 0;
    for (let p = 0; p < N; p++) if (mask[p]) fg++;
    return fg >= area * .08 ? mask : null;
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

  /* ---------- mask clean-up (each returns a new mask) ---------- */
  function components(mask, w, h) {
    const N = w * h, lab = new Int32Array(N).fill(-1), q = new Int32Array(N), comps = [];
    for (let s = 0; s < N; s++) {
      if (mask[s] < 128 || lab[s] !== -1) continue;
      const id = comps.length;
      let qh = 0, qt = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
      q[qt++] = s; lab[s] = id;
      while (qh < qt) {
        const p = q[qh++], x = p % w, y = (p - x) / w;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && mask[p - 1] >= 128 && lab[p - 1] === -1) { lab[p - 1] = id; q[qt++] = p - 1; }
        if (x < w - 1 && mask[p + 1] >= 128 && lab[p + 1] === -1) { lab[p + 1] = id; q[qt++] = p + 1; }
        if (y > 0 && mask[p - w] >= 128 && lab[p - w] === -1) { lab[p - w] = id; q[qt++] = p - w; }
        if (y < h - 1 && mask[p + w] >= 128 && lab[p + w] === -1) { lab[p + w] = id; q[qt++] = p + w; }
      }
      comps.push({ id, area: qt, x0, y0, x1, y1 });
    }
    return { lab, comps };
  }
  // keep the biggest piece, plus any piece at least `frac` of its size (the other shoe of a pair)
  function keepMain(mask, w, h, frac = .3) {
    const { lab, comps } = components(mask, w, h), out = new Uint8ClampedArray(mask);
    if (comps.length < 2) return out;
    const big = Math.max(...comps.map(c => c.area)), keep = comps.map(c => c.area >= big * frac);
    for (let p = 0; p < out.length; p++) if (out[p] && (lab[p] < 0 || !keep[lab[p]])) out[p] = 0;
    return out;
  }
  // fill see-through gaps the piece fully surrounds (up to maxArea pixels each)
  function fillHoles(mask, w, h, maxArea = Infinity) {
    const inv = new Uint8ClampedArray(mask.length);
    for (let p = 0; p < inv.length; p++) inv[p] = mask[p] < 128 ? 255 : 0;
    const { lab, comps } = components(inv, w, h), out = new Uint8ClampedArray(mask);
    const fill = comps.map(c => c.x0 > 0 && c.y0 > 0 && c.x1 < w - 1 && c.y1 < h - 1 && c.area <= maxArea);
    for (let p = 0; p < out.length; p++) if (lab[p] >= 0 && fill[lab[p]]) out[p] = 255;
    return out;
  }
  // 3×3 majority vote: rounds off jagged edges and drops stray pixels
  function smooth(mask, w, h) {
    const out = new Uint8ClampedArray(mask.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; n++; if (mask[yy * w + xx] >= 128) s++; }
      }
      out[y * w + x] = s * 2 > n ? 255 : 0;
    }
    return out;
  }
  // grow (dir 1) or shrink (dir -1) the kept area by a pixel
  function grow(mask, w, h, dir = 1) {
    const out = new Uint8ClampedArray(mask);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, on = mask[p] >= 128;
      if (dir > 0 ? on : !on) continue;
      const nb = (x > 0 && mask[p - 1] >= 128) + (x < w - 1 && mask[p + 1] >= 128) + (y > 0 && mask[p - w] >= 128) + (y < h - 1 && mask[p + w] >= 128);
      if (dir > 0 ? nb > 0 : nb < 4) out[p] = dir > 0 ? 255 : 0;
    }
    return out;
  }
  // a quarter turn clockwise, photo and mask together
  function rotate(src, mask) {
    const w = src.width, h = src.height, c = document.createElement('canvas');
    c.width = h; c.height = w;
    const ctx = c.getContext('2d');
    ctx.translate(h, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(src, 0, 0);
    const m = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[x * h + (h - 1 - y)] = mask[y * w + x];
    return { canvas: c, mask: m };
  }

  /* ---------- reading a cut-out's shape: what is it, and how big is its body ---------- */
  function analyze(mask, w, h, img) {
    const { comps } = components(mask, w, h);
    const total = comps.reduce((a, c) => a + c.area, 0);
    if (!total) return null;
    const big = comps.filter(c => c.area >= total * .06).sort((a, b) => b.area - a.area);
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (const c of big) { x0 = Math.min(x0, c.x0); y0 = Math.min(y0, c.y0); x1 = Math.max(x1, c.x1); y1 = Math.max(y1, c.y1); }
    const W = x1 - x0 + 1, H = y1 - y0 + 1, cx = x0 + W / 2, minRun = Math.max(2, W * .025);
    // solid stretches of the piece along one row (fy: 0 top … 1 bottom)
    const runsAt = fy => {
      const y = Math.round(y0 + Math.max(0, Math.min(1, fy)) * (H - 1)), runs = [];
      let s = -1;
      for (let x = x0; x <= x1 + 1; x++) {
        const on = x <= x1 && mask[y * w + x] >= 128;
        if (on && s < 0) s = x;
        if (!on && s >= 0) { if (x - s >= minRun) runs.push([s, x - 1]); s = -1; }
      }
      return runs;
    };
    const widthAt = fy => { const r = runsAt(fy); return r.length ? r[r.length - 1][1] - r[0][0] + 1 : 0; };
    // width of the stretch through the middle (a top's body without its sleeves)
    const centralRun = fy => {
      let best = 0, bd = Infinity;
      for (const q of runsAt(fy)) { const d = q[0] <= cx && q[1] >= cx ? 0 : Math.min(Math.abs(q[0] - cx), Math.abs(q[1] - cx)); if (d < bd) { bd = d; best = q[1] - q[0] + 1; } }
      return best;
    };
    let split = 0;   // rows in the lower half with a gap down the middle (trouser legs)
    for (let k = 0; k < 10; k++) {
      const r = runsAt(.55 + k * .045);
      if (!r.some(q => q[0] <= cx && q[1] >= cx) && r.some(q => q[1] < cx) && r.some(q => q[0] > cx)) split++;
    }
    // how far the top part leans to one side (a shoe from the side) versus sitting centred (a hat)
    let sx = 0, sn = 0;
    for (let y = y0; y <= y0 + H * .4; y += Math.max(1, Math.round(H / 60))) for (let x = x0; x <= x1; x += Math.max(1, Math.round(W / 80))) if (mask[y * w + x] >= 128) { sx += x; sn++; }
    const lean = sn ? Math.abs(sx / sn - cx) / W : 0;
    let pair = false, pairCut = 0;
    if (big.length >= 2) {
      const [a, b] = big, ov = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), vov = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      pair = b.area >= a.area * .45 && ov < Math.min(a.x1 - a.x0, b.x1 - b.x0) * .25 && vov > Math.min(a.y1 - a.y0, b.y1 - b.y0) * .4;
      if (pair) { const [l, r] = a.x0 < b.x0 ? [a, b] : [b, a]; pairCut = Math.round((l.x1 + r.x0) / 2); }   // a line between the two
    }
    let skin = 0, n = 0;
    if (img) {
      const d = img.data, st = Math.max(1, Math.round(Math.sqrt(W * H / 20000)));
      for (let y = y0; y <= y1; y += st) for (let x = x0; x <= x1; x += st) {
        const p = y * w + x; if (mask[p] < 128) continue;
        n++; const i = p * 4, r = d[i], g = d[i + 1], b = d[i + 2];
        if (r > 95 && g > 40 && b > 20 && r > g && r > b && r - Math.min(g, b) > 15 && Math.abs(r - g) > 15) skin++;
      }
    }
    const pieceA = (big[0].y1 - big[0].y0 + 1) / (big[0].x1 - big[0].x0 + 1);
    return { x0, y0, x1, y1, W, H, a: H / W, fill: total / (W * H), parts: big.length, pair, pairCut, pieceA, split: split / 10, lean, skin: n ? skin / n : 0, runsAt, widthAt, centralRun };
  }
  /* ---------- straightening a piece photographed at a slant ----------
     Most clothes are mirror-symmetric when laid or hung straight. Try small turns and keep the one
     where the outline best matches its own mirror image; only when that match is clearly better. */
  // how well the piece, turned by deg about its centre, matches its own mirror image (0..1)
  function symmetryAt(mask, w, h, mx, my, R, deg) {
    const G = 64, a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = R / (G / 2), grid = new Uint8Array(G * G);
    for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
      const X = (gx + .5 - G / 2) * k, Y = (gy + .5 - G / 2) * k;
      const x = Math.round(mx + X * c + Y * s), y = Math.round(my - X * s + Y * c);
      if (x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] >= 128) grid[gy * G + gx] = 1;
    }
    let both = 0, any = 0;
    for (let y = 0; y < G; y++) for (let x = 0; x < G / 2; x++) {
      const a1 = grid[y * G + x], a2 = grid[y * G + (G - 1 - x)];
      if (a1 && a2) both++; if (a1 || a2) any++;
    }
    return any ? both / any : 0;
  }
  // the turn (degrees, clockwise) that stands the piece up straight, or 0
  function uprightAngle(mask, w, h) {
    const st = Math.max(1, Math.round(Math.sqrt(w * h / 20000)));
    let mx = 0, my = 0, n = 0;
    for (let y = 0; y < h; y += st) for (let x = 0; x < w; x += st) if (mask[y * w + x] >= 128) { mx += x; my += y; n++; }
    if (n < 60) return { angle: 0, score: 0 };
    mx /= n; my /= n;
    let R = 1;
    for (let y = 0; y < h; y += st) for (let x = 0; x < w; x += st) if (mask[y * w + x] >= 128) R = Math.max(R, Math.hypot(x - mx, y - my));
    const sym = d => symmetryAt(mask, w, h, mx, my, R, d), s0 = sym(0);
    let best = 0, bs = s0;
    for (let d = -32; d <= 32; d += 2) { if (!d) continue; const v = sym(d); if (v > bs) { bs = v; best = d; } }
    for (let d = best - 1.5; d <= best + 1.5; d += .5) { const v = sym(d); if (v > bs) { bs = v; best = d; } }
    const ok = Math.abs(best) >= 3 && bs > .72 && bs - s0 > .05;
    if (ok || bs > .72) return { angle: ok ? best : 0, score: bs, before: s0 };
    // not mirror-symmetric (a shoe from the side, a bag at an angle): square it to its tightest box, sole flat
    const pts = [];
    for (let y = 0; y < h; y += st) for (let x = 0; x < w; x += st) if (mask[y * w + x] >= 128) pts.push(x - mx, y - my);
    const box = d => {
      const a = d * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < pts.length; i += 2) { const X = pts[i] * c - pts[i + 1] * sn, Y = pts[i] * sn + pts[i + 1] * c; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
      return { area: (x1 - x0) * (y1 - y0), wide: (x1 - x0) / Math.max(1, y1 - y0) };
    };
    const b0 = box(0);
    let bd = 0, ba = b0.area;
    for (let d = -30; d <= 30; d += 1) { const v = box(d); if (v.area < ba) { ba = v.area; bd = d; } }
    const wide = box(bd).wide > 1.15;   // only lay flat what is wider than tall once squared (shoes, bags, glasses)
    return { angle: Math.abs(bd) >= 3 && wide && ba < b0.area * .9 ? bd : 0, score: bs, before: s0, box: true };
  }
  // turn a photo (and optionally its mask) by deg about its centre, growing the canvas to fit
  function turn(src, mask, deg) {
    const a = deg * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = src.width, h = src.height;
    const W = Math.round(w * c + h * s), H = Math.round(w * s + h * c);
    const draw = (from) => { const o = document.createElement('canvas'); o.width = W; o.height = H; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.translate(W / 2, H / 2); x.rotate(a); x.drawImage(from, -w / 2, -h / 2); return o; };
    const canvas = draw(src);
    if (!mask) return { canvas };
    const mc = document.createElement('canvas'); mc.width = w; mc.height = h;
    const md = mc.getContext('2d').createImageData(w, h);
    for (let p = 0; p < mask.length; p++) { md.data[p * 4 + 3] = mask[p]; }
    mc.getContext('2d').putImageData(md, 0, 0);
    const rd = getData(draw(mc)).data, m = new Uint8ClampedArray(W * H);
    for (let p = 0; p < m.length; p++) m[p] = rd[p * 4 + 3] >= 128 ? 255 : 0;
    return { canvas, mask: m };
  }
  // a short description of a cut-out's shape, for matching it against pieces the player has typed before
  function features(f) {
    if (!f) return null;
    const mid = Math.max(1, f.widthAt(.5)), r = v => Math.round(v * 1000) / 1000;
    return [r(Math.log(f.a)), r(f.fill), f.parts > 1 ? 1 : 0, f.pair ? 1 : 0, r(f.split), r(f.lean), r(f.skin),
      r(f.widthAt(.05) / mid), r(f.widthAt(.95) / mid), Math.min(3, f.runsAt(.3).length) / 3, Math.min(3, f.runsAt(.75).length) / 3];
  }
  const FW = [2.2, 1.6, .6, 1.2, 1.2, 1, 1.4, 1, 1, .6, .6];
  function nearestType(v, examples) {
    if (!v || !examples || !examples.length) return null;
    let best = null, bd = Infinity;
    for (const ex of examples) {
      if (!ex || !Array.isArray(ex.v) || ex.v.length !== v.length) continue;
      let d = 0; for (let i = 0; i < v.length; i++) d += FW[i] * (v[i] - ex.v[i]) ** 2;
      if (d < bd) { bd = d; best = ex.c; }
    }
    return bd < .05 ? best : null;
  }
  const NAME_HINTS = [
    [/sneaker|boot|heel|loafer|sandal|trainer|pump|shoe|mule|slipper|clog/i, 'shoes'],
    [/sock|tights|stocking|warmer/i, 'socks'],
    [/dress|gown|romper|jumpsuit/i, 'dresses'],
    [/jean|pant|trouser|skirt|\bshorts\b|legging|cargo|jogger/i, 'bottoms'],
    [/jacket|coat|blazer|cardigan|hoodie|puffer|parka|bomber/i, 'jackets'],
    [/\bhat\b|\bcap\b|beanie|beret|bucket|headband|tiara/i, 'hats'],
    [/glasses|shades|sunnies|sunglass/i, 'glasses'],
    [/\bbag\b|handbag|purse|\btote\b|clutch|crossbody|baguette|backpack/i, 'bags'],
    [/\brings?\b|engagement|solitaire|signet/i, 'rings'],
    [/necklace|earring|bracelet|bangle|jewel|chain|pendant|choker|anklet|\bring\b/i, 'jewelry'],
    [/\bwig\b|hairstyle|\bhair\b/i, 'hair'],
    [/lipstick|lip ?gloss|eyeshadow|blush|eyeliner|makeup|palette/i, 'makeup'],
    [/\btop\b|\btee\b|t-?shirt|shirt|blouse|cami|tank|sweater|crop|bodysuit|corset|vest|polo|jersey/i, 'tops'],
  ];
  // Best guess at what a cut-out is: a hint in the file name wins, otherwise its shape decides.
  // `learned` holds shapes the player has typed by hand; a close match to one of those wins over the rules.
  function guess(f, name = '', learned = null) {
    const nm = String(name).replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ');
    for (const [re, c] of NAME_HINTS) if (re.test(nm)) return c;
    if (!f) return 'tops';
    const known = nearestType(features(f), learned);
    if (known) return known;
    if (f.a > 2 && f.skin > .12) return 'model';
    if (f.pair) return f.pieceA > 2.4 ? 'socks' : 'shoes';
    if (f.a < .6 && f.fill < .4) return 'glasses';
    if (f.split >= .5 && f.a > .7) return 'bottoms';
    const top = f.widthAt(.04), mid = f.widthAt(.5), bot = f.widthAt(.94);
    const lowMax = Math.max(f.widthAt(.6), f.widthAt(.7), f.widthAt(.8), f.widthAt(.9));
    // narrow on top, widest low down: a hat if it sits centred, a shoe seen from the side if it leans
    if (f.a < 1.05 && f.a > .22 && top < lowMax * .45) return f.lean > .1 ? 'shoes' : 'hats';
    if (f.a > 1.55) return 'dresses';
    if (f.a < 1.4 && top > bot * .45 && bot > mid * 1.08 && f.runsAt(.3).length === 1) return 'bottoms';
    if (f.a > .9 && f.runsAt(.75).length >= 3) return 'jackets';
    return 'tops';
  }
  // the piece's main colour: the most saturated quarter of its pixels (for makeup photos)
  function dominant(img, mask) {
    const d = img.data, N = mask.length, st = Math.max(1, Math.round(N / 40000)), px = [];
    for (let p = 0; p < N; p += st) {
      if (mask[p] < 128) continue;
      const i = p * 4, r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      px.push([mx ? (mx - mn) / mx : 0, r, g, b, mx]);
    }
    if (!px.length) return null;
    px.sort((a, b) => b[0] - a[0]);
    let use = px.slice(0, Math.max(1, Math.round(px.length * .25))).filter(q => q[4] > 40);
    if (!use.length) use = px;
    let R = 0, G = 0, B = 0;
    for (const q of use) { R += q[1]; G += q[2]; B += q[3]; }
    return '#' + [R, G, B].map(v => Math.round(v / use.length).toString(16).padStart(2, '0')).join('');
  }

  /* ---------- the touch-up editor ---------- */
  function openEditor(src0, mask0, { tol = 30 } = {}) {
    return new Promise(resolve => {
      const ov = document.getElementById('editor');
      let src = src0, w = src.width, h = src.height, img = getData(src), out = null;
      let mask = new Uint8ClampedArray(mask0), undo = [], tool = 'magic', brush = 26, tolerance = tol;
      const TOOLS = [['magic', 'Erase area'], ['keep', 'Keep area'], ['lasso', 'Lasso'], ['erase', 'Erase'], ['restore', 'Restore']];
      const FIXES = [['auto', 'Auto cut'], ['main', 'Main piece'], ['holes', 'Fill holes'], ['smooth', 'Smooth edge'], ['grow', 'Grow'], ['shrink', 'Shrink'], ['rotate', 'Rotate'], ['all', 'Keep all']];
      ov.innerHTML = `
        <div class="ed-head">
          <button class="btn ghost" data-a="cancel" type="button">Cancel</button>
          <div class="ed-title">TOUCH UP</div>
          <button class="btn pink" data-a="done" type="button">Done</button>
        </div>
        <div class="ed-stage checker" id="edStage"><div class="ed-wrap" id="edWrap"><canvas id="edCanvas"></canvas><canvas id="edLasso"></canvas></div></div>
        <div class="ed-hint" id="edHint"></div>
        <div class="ed-tools">
          <div class="seg ed-seg" role="group" aria-label="Tool">${TOOLS.map(([k, l]) => `<button type="button" data-t="${k}" class="${k === tool ? 'on' : ''}">${l}</button>`).join('')}</div>
          <div class="ed-sliders">
            <label class="slider"><span>Brush</span><input id="edBrush" type="range" min="6" max="90" value="${brush}"></label>
            <label class="slider"><span>Match</span><input id="edTol" type="range" min="6" max="80" value="${tolerance}"></label>
          </div>
          <div class="ed-fixes" role="group" aria-label="Quick fixes"><button class="btn" type="button" data-a="undo">Undo</button>${FIXES.map(([k, l]) => `<button type="button" class="chip" data-f="${k}">${l}</button>`).join('')}</div>
        </div>`;
      ov.hidden = false;
      const cv = ov.querySelector('#edCanvas'), lc = ov.querySelector('#edLasso'), wrap = ov.querySelector('#edWrap'), stage = ov.querySelector('#edStage');
      const ctx = cv.getContext('2d'), lctx = lc.getContext('2d');
      const hints = {
        magic: 'Tap the background to erase everything that colour around it. Pinch with two fingers to zoom.',
        keep: 'Tap part of the piece that went missing to bring back everything that colour around it.',
        lasso: 'Draw a loop around the piece with your finger. Everything outside it goes, and the background inside it is cut away too.',
        erase: 'Paint over anything that should go. Pinch with two fingers to zoom.',
        restore: 'Paint to bring back parts of the photo. Faded areas are what you removed.',
      };
      const hint = () => { ov.querySelector('#edHint').textContent = hints[tool]; };
      function draw(x0 = 0, y0 = 0, x1 = w, y1 = h) {
        x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(w, Math.ceil(x1)); y1 = Math.min(h, Math.ceil(y1));
        const d = img.data, o = out.data, ghost = tool === 'restore' || tool === 'keep' ? 70 : 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const p = y * w + x, i = p * 4;
          o[i] = d[i]; o[i + 1] = d[i + 1]; o[i + 2] = d[i + 2];
          o[i + 3] = (mask[p] || ghost) * d[i + 3] / 255;
        }
        ctx.putImageData(out, 0, 0, x0, y0, x1 - x0, y1 - y0);
      }
      let view = { s: 1, tx: 0, ty: 0 };
      function layout() {
        const r = stage.getBoundingClientRect();
        const sc = Math.min(r.width / w, r.height / h);
        for (const c of [cv, lc]) { c.style.width = (w * sc) + 'px'; c.style.height = (h * sc) + 'px'; }
        wrap.style.left = ((r.width - w * sc) / 2) + 'px'; wrap.style.top = ((r.height - h * sc) / 2) + 'px';
        applyView();
      }
      function setup() {
        cv.width = lc.width = w; cv.height = lc.height = h;
        out = ctx.createImageData(w, h);
        view = { s: 1, tx: 0, ty: 0 };
        draw(); layout();
      }
      const applyView = () => { wrap.style.transform = `translate(${view.tx}px, ${view.ty}px) scale(${view.s})`; };
      const toImg = (cx, cy) => { const r = cv.getBoundingClientRect(); return [(cx - r.left) / r.width * w, (cy - r.top) / r.height * h, w / r.width]; };
      const pushUndo = () => { undo.push(mask.slice()); if (undo.length > 20) undo.shift(); };

      function stamp(x, y, rad, val, box) {
        const r2 = rad * rad, xa = Math.max(0, Math.floor(x - rad)), xb = Math.min(w - 1, Math.ceil(x + rad)), ya = Math.max(0, Math.floor(y - rad)), yb = Math.min(h - 1, Math.ceil(y + rad));
        for (let yy = ya; yy <= yb; yy++) for (let xx = xa; xx <= xb; xx++) { const dx = xx - x, dy = yy - y; if (dx * dx + dy * dy <= r2) mask[yy * w + xx] = val; }
        box[0] = Math.min(box[0], xa); box[1] = Math.min(box[1], ya); box[2] = Math.max(box[2], xb + 1); box[3] = Math.max(box[3], yb + 1);
      }
      let lasso = null;
      function drawLasso() {
        lctx.clearRect(0, 0, w, h);
        if (!lasso || lasso.length < 2) return;
        const k = toImg(0, 0)[2] / view.s;
        lctx.beginPath(); lasso.forEach((p, i) => i ? lctx.lineTo(p[0], p[1]) : lctx.moveTo(p[0], p[1]));
        lctx.lineJoin = 'round'; lctx.lineCap = 'round';
        lctx.strokeStyle = '#2b0e47'; lctx.lineWidth = 5 * k; lctx.stroke();
        lctx.strokeStyle = '#ffe45c'; lctx.lineWidth = 2.5 * k; lctx.setLineDash([8 * k, 6 * k]); lctx.stroke(); lctx.setLineDash([]);
      }
      function applyLasso() {
        if (!lasso || lasso.length < 3) return false;
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d');
        x.beginPath(); lasso.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fill();
        const a = x.getImageData(0, 0, w, h).data, N = w * h, inside = new Uint8Array(N);
        let area = 0, before = 0;
        for (let p = 0; p < N; p++) if (a[p * 4 + 3] >= 128) { inside[p] = 1; area++; if (mask[p]) before++; }
        if (area < N * .002) return false;
        // cut out afresh inside the loop, treating what the loop runs over as background;
        // if that leaves too little (the loop crossed the piece), just clear outside the loop
        const re = recutInside(img, inside);
        let after = 0;
        if (re) for (let p = 0; p < N; p++) if (re[p]) after++;
        if (re && after >= before * .3) mask = re;
        else for (let p = 0; p < N; p++) if (!inside[p]) mask[p] = 0;
        return true;
      }

      const pts = new Map();
      let mode = null, last = null, gesture = null, moved = 0, downAt = null;
      stage.addEventListener('pointerdown', e => {
        try { stage.setPointerCapture(e.pointerId); } catch (_) { }
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 1) {
          mode = 'paint'; moved = 0; downAt = [e.clientX, e.clientY];
          pushUndo();
          last = toImg(e.clientX, e.clientY);
          if (tool === 'lasso') { lasso = [last.slice(0, 2)]; drawLasso(); }
          else if (tool === 'erase' || tool === 'restore') { const box = [w, h, 0, 0]; stamp(last[0], last[1], brush / 2 * last[2], tool === 'erase' ? 0 : 255, box); draw(...box); }
        } else if (pts.size === 2) {
          if (mode === 'paint' && undo.length) { mask = undo.pop(); draw(); }
          lasso = null; drawLasso();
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
          const cur = toImg(e.clientX, e.clientY);
          if (tool === 'lasso') { const l = lasso[lasso.length - 1]; if (Math.hypot(cur[0] - l[0], cur[1] - l[1]) > 3 * cur[2]) { lasso.push(cur.slice(0, 2)); drawLasso(); } return; }
          if (tool !== 'erase' && tool !== 'restore') return;
          const rad = brush / 2 * cur[2];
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
        if (mode === 'paint' && e.type === 'pointerup') {
          if ((tool === 'magic' || tool === 'keep') && moved < 10) {
            const p = toImg(e.clientX, e.clientY);
            draw(...magic(img, mask, p[0], p[1], tolerance, tool === 'magic' ? 0 : 255));
          } else if (tool === 'lasso') {
            if (applyLasso()) draw(); else if (undo.length) undo.pop();
            lasso = null; drawLasso();
          } else if (tool === 'magic' || tool === 'keep') { if (undo.length) undo.pop(); }
        } else if (mode === 'paint' && (tool === 'magic' || tool === 'keep' || tool === 'lasso')) { if (undo.length) undo.pop(); lasso = null; drawLasso(); }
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
      ov.querySelector('[data-a="done"]').addEventListener('click', () => close({ mask, tol: tolerance, canvas: src !== src0 ? src : null }));
      ov.querySelector('[data-a="undo"]').addEventListener('click', () => { if (undo.length) { mask = undo.pop(); draw(); } });
      ov.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => {
        const f = b.dataset.f;
        if (f === 'rotate') {
          const r = rotate(src, mask);
          src = r.canvas; mask = r.mask; w = src.width; h = src.height; img = getData(src); undo = [];
          return setup();
        }
        pushUndo();
        if (f === 'auto') mask = autoMask(img, tolerance).mask;
        else if (f === 'main') mask = keepMain(mask, w, h);
        else if (f === 'holes') mask = fillHoles(mask, w, h);
        else if (f === 'smooth') mask = smooth(smooth(mask, w, h), w, h);
        else if (f === 'grow') mask = grow(grow(mask, w, h, 1), w, h, 1);
        else if (f === 'shrink') mask = grow(grow(mask, w, h, -1), w, h, -1);
        else if (f === 'all') mask = new Uint8ClampedArray(w * h).fill(255);
        draw();
      }));
      window.addEventListener('resize', layout);
      hint();
      requestAnimationFrame(setup);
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

  return { loadFile, getData, autoMask, render, toBlob, openEditor, sample, analyze, guess, dominant, keepMain, fillHoles, smooth, grow, rotate, uprightAngle, turn, features };
})();
