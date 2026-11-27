/* ==========================================================================
   app.js — UI: stage, category bar, closet drawer, fitting, import flow,
   looks, settings, backup.
   ========================================================================== */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = n => Math.round(n * 10) / 10;
  const clone = o => JSON.parse(JSON.stringify(o));
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rid = p => p + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  const CATS = [
    { id: 'tops', label: 'TOPS', one: 'Top' },
    { id: 'jackets', label: 'JACKETS', one: 'Jacket' },
    { id: 'bottoms', label: 'BOTTOMS', one: 'Bottoms' },
    { id: 'dresses', label: 'DRESSES', one: 'Dress' },
    { id: 'socks', label: 'SOCKS', one: 'Socks' },
    { id: 'shoes', label: 'SHOES', one: 'Shoes' },
    { id: 'hats', label: 'HATS', one: 'Hat' },
    { id: 'glasses', label: 'GLASSES', one: 'Glasses' },
    { id: 'jewelry', label: 'JEWELRY', one: 'Jewelry' },
    { id: 'hair', label: 'HAIR', one: 'Hair' },
    { id: 'makeup', label: 'MAKEUP', one: 'Makeup' },
    { id: 'body', label: 'BODY', one: 'Body' },
  ];
  // outfit slots; "hair" is a photo hairstyle worn instead of the drawn one
  const CLOTHING = ['tops', 'jackets', 'bottoms', 'dresses', 'socks', 'shoes', 'hats', 'glasses', 'jewelry', 'hair'];
  // kinds of photo someone can add ("model" = a full-length photo used instead of the drawn doll)
  const PHOTO_TYPES = [...CLOTHING, 'model'];
  const catInfo = id => CATS.find(c => c.id === id) || (id === 'model' ? { id: 'model', label: 'MODEL', one: 'Model' } : CATS[0]);
  const MK = [['eyes', 'Eyes'], ['liner', 'Liner'], ['cheeks', 'Cheeks'], ['lips', 'Lips']];
  const SUBS = [['neck', 'Neck'], ['ears', 'Ears'], ['wrist', 'Wrist'], ['hair', 'Hair']];

  const ICON = {
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
    none: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M6.5 17.5 17.5 6.5" stroke="currentColor" stroke-width="2.6"/></svg>',
    camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.6" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
    photos: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="m5 17 5-5 3 3 2-2 4 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="16" cy="9" r="1.8" fill="currentColor"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>',
    star: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="${ART.starPath(20, 21, 18, 8)}" fill="currentColor"/></svg>`,
    zoom: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="m15 15 5 5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    zoomOut: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="m15 15 5 5M7 10h6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    palette: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.5-4-8-9-8z" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="7.5" cy="11" r="1.6" fill="currentColor"/><circle cx="10" cy="7" r="1.6" fill="currentColor"/><circle cx="15" cy="7" r="1.6" fill="currentColor"/></svg>',
  };

  const DEFAULT_STATE = () => ({
    v: 1,
    avatar: { skin: 2, hair: 'long', hairColor: '#3b2219', eyes: '#6b4426', base: '#f1e4ff', room: 'pink', model: 'doll' },
    outfit: { tops: 'b-cami-lilac', jackets: null, bottoms: 'b-flare-light', dresses: null, socks: null, shoes: 'b-sneaker-white', hats: null, glasses: null, jewelry: ['b-hoops-gold'], hair: null, tuck: false, shoesOver: false },
    makeup: { eyes: 'm-eyes-0', liner: 'm-liner-0', cheeks: 'm-cheeks-0', lips: 'm-lips-1' },
    shades: [],
    settings: { starter: true, tour: false },
  });
  function merge(base, over) {
    if (!over || typeof over !== 'object') return base;
    for (const k of Object.keys(base)) {
      if (!(k in over)) continue;
      const b = base[k], o = over[k];
      if (b && typeof b === 'object' && !Array.isArray(b) && o && typeof o === 'object' && !Array.isArray(o)) base[k] = merge(b, o);
      else if (o !== undefined) base[k] = o;
    }
    return base;
  }

  let S = DEFAULT_STATE();
  let ITEMS = [];
  let LOOKS = [];
  const BUILTIN = new Map(ART.CATALOG.map(i => [i.id, i]));
  const ui = { cat: 'tops', mk: 'lips', zoom: null, fitting: null, ready: false };

  const stageEl = $('#stage'), screenEl = $('#screen'), drawerIn = $('#drawerInner'), catsEl = $('#cats');

  /* ---------- lookups ---------- */
  const itemById = id => ITEMS.find(i => i.id === id) || BUILTIN.get(id) || null;
  const allShades = t => [...ART.MAKEUP.filter(m => m.type === t), ...S.shades.filter(s => s.type === t)];
  const shadeById = id => ART.MAKEUP.find(m => m.id === id) || S.shades.find(s => s.id === id) || null;
  const idsWorn = (cat, outfit = S.outfit) => { const v = outfit[cat]; return Array.isArray(v) ? v : (v ? [v] : []); };
  const isWorn = id => S.avatar.model === id || CLOTHING.some(c => idsWorn(c).includes(id));
  const modelItem = (av = S.avatar) => (av && av.model && av.model !== 'doll' && ITEMS.find(i => i.id === av.model && i.cat === 'model')) || null;
  function unwear(id) {
    for (const c of CLOTHING) { if (Array.isArray(S.outfit[c])) S.outfit[c] = S.outfit[c].filter(x => x !== id); else if (S.outfit[c] === id) S.outfit[c] = null; }
    if (S.avatar.model === id) S.avatar.model = 'doll';
  }
  const photoTile = (i, on, attr = 'data-wear') => `<div class="tile-wrap"><button type="button" class="tile photo${on ? ' on' : ''}" ${attr}="${i.id}" aria-label="${esc(i.name)}" aria-pressed="${on}"><img src="${esc(Store.imageURL(i.id))}" alt="" loading="lazy" draggable="false"></button><button type="button" class="tile-edit" data-edit="${i.id}" aria-label="Edit ${esc(i.name)}">${ICON.pencil}</button></div>`;
  function wornList(outfit = S.outfit) {
    const out = [];
    for (const cat of CLOTHING) for (const id of idsWorn(cat, outfit)) {
      const it = itemById(id);
      if (it) out.push({ item: it, url: it.builtin ? '' : Store.imageURL(it.id) });
    }
    return out;
  }
  function makeupObj(mk = S.makeup) { const o = {}; for (const [t] of MK) o[t] = mk && mk[t] ? shadeById(mk[t]) : null; return o; }
  const pool = cat => [...ITEMS.filter(i => i.cat === cat), ...(S.settings.starter ? ART.CATALOG.filter(i => i.cat === cat) : [])];

  /* ---------- default placement for photo pieces (doll coordinates) ---------- */
  function defaultFit(cat, sub, iw, ih) {
    const a = ih / Math.max(1, iw);
    const byW = (w, cx, top) => ({ cx, cy: top + w * a / 2, w, h: w * a });
    const byH = (h, cx, top) => ({ cx, cy: top + h / 2, w: h / a, h });
    let r;
    switch (cat) {
      case 'tops': r = byH(215, 200, 262); if (r.w > 300) r = byW(300, 200, 262); if (r.w < 130) r = byW(130, 200, 262); break;
      case 'jackets': r = byH(275, 200, 254); if (r.w > 330) r = byW(330, 200, 254); if (r.w < 170) r = byW(170, 200, 254); break;
      case 'dresses': r = byW(190, 200, 262); if (r.h > 660) r = byH(660, 200, 262); if (r.h < 260) r = byH(300, 200, 262); break;
      case 'bottoms': r = a > 1.5 ? { cx: 200, cy: 438 + 226, w: 152, h: 452 } : byW(152, 200, 434); break;
      case 'socks': r = byW(104, 200, 0); if (r.h > 380) r = byH(380, 200, 0); r.cy = 952 - r.h / 2; break;
      case 'shoes': r = byW(128, 200, 0); if (r.h > 220) r = byH(220, 200, 0); r.cy = 962 - r.h / 2; break;
      case 'hats': r = byW(210, 200, 0); if (r.h > 160) r = byH(160, 200, 0); r.cy = 120 - r.h / 2 + r.h * .15; break;
      case 'glasses': r = byW(164, 200, 0); r.cy = 160; break;
      case 'hair': r = byW(204, 200, 34); if (r.h > 560) r = byH(560, 200, 34); break;
      case 'model': r = byH(912, 200, 40); break;
      case 'jewelry':
        if (sub === 'ears') { r = byH(40, 128, 176); if (r.w > 34) r = byW(34, 128, 176); }
        else if (sub === 'wrist') { r = byW(34, 109, 524); }
        else if (sub === 'hair') { r = byW(48, 158, 70); }
        else { r = byW(84, 200, 250); if (r.h > 130) r = byH(130, 200, 250); }
        break;
      default: r = byW(150, 200, 300);
    }
    return { cx: f1(r.cx), cy: f1(r.cy), w: f1(r.w), h: f1(r.h), r: 0, z: 0 };
  }

  /* ---------- status + toast ---------- */
  function setStatus(kind) {
    const labels = { loading: 'LOADING CLOSET…', saving: 'SAVING…', saved: Store.mode === 'cloud' ? 'SAVED TO ACCOUNT' : 'SAVED ON DEVICE', error: 'NOT SAVED', memory: 'NOT SAVING' };
    const led = $('#led');
    led.dataset.s = kind; led.title = labels[kind] || '';
    $('#saveStatus').textContent = labels[kind] || '';
  }
  let toastT = 0;
  function toast(msg, opt = {}) {
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>` + (opt.action ? `<button type="button">${esc(opt.action)}</button>` : '');
    t.hidden = false;
    if (opt.action) t.querySelector('button').onclick = () => { t.hidden = true; opt.onAction(); };
    clearTimeout(toastT);
    toastT = setTimeout(() => { t.hidden = true; }, opt.ms || (opt.action ? 5000 : 2800));
  }
  function errMsg(e) {
    const code = e && e.code;
    if (code === 'quota_or_state' || code === 'quota_exceeded') return 'Your closet storage is full. Delete a few pieces and try again.';
    if (code === 'too_large') return 'That photo is too large to save. Try a smaller one.';
    if (code === 'rate_limited' || code === 'resource_exhausted') return 'Saving too fast. Wait a moment and try again.';
    if (e && e.name === 'QuotaExceededError') return 'This device is out of storage for the closet. Delete a few pieces and try again.';
    return (e && e.message) || 'Something went wrong. Try again.';
  }

  /* ---------- saving ---------- */
  let saveTimer = 0, savePending = false;
  function scheduleSave() {
    if (!ui.ready) return;
    savePending = true;
    setStatus(Store.mode === 'memory' ? 'memory' : 'saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 900);
  }
  async function flushSave() {
    clearTimeout(saveTimer);
    if (!savePending || !ui.ready) return;
    savePending = false;
    try { await Store.saveState(S); setStatus(Store.mode === 'memory' ? 'memory' : 'saved'); }
    catch (e) { setStatus('error'); toast(errMsg(e)); }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });

  /* ---------- stage ---------- */
  const FULL = [ART.VB.x, ART.VB.y, ART.VB.w, ART.VB.h];
  const FACE = [90, 30, 220, 252];
  let vbCur = FULL.slice(), vbRaf = 0;
  function wantVB() {
    if (ui.fitting) {
      const it = fitItem();
      if (it) {
        const s = Math.max(it.fit.w, it.fit.h) * 2.3;
        if (s < ART.VB.h * .75) { const z = Math.max(230, s); return [it.fit.cx - z / 2, it.fit.cy - z / 2, z, z]; }
      }
      return FULL;
    }
    const zoomed = ui.zoom == null ? ui.cat === 'makeup' : ui.zoom;
    return zoomed ? FACE : FULL;
  }
  function applyVB(animate) {
    const to = wantVB();
    const zoomed = to !== FULL;
    const zb = $('#zoomBtn');
    zb.innerHTML = zoomed ? ICON.zoomOut : ICON.zoom;
    zb.setAttribute('aria-label', zoomed ? 'Show whole doll' : 'Zoom in on face');
    cancelAnimationFrame(vbRaf);
    if (!animate || reduceMotion) { vbCur = to.slice(); stageEl.setAttribute('viewBox', vbCur.map(f1).join(' ')); return; }
    const from = vbCur.slice(), t0 = performance.now(), dur = 320;
    const step = now => {
      const t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
      vbCur = from.map((v, i) => v + (to[i] - v) * e);
      stageEl.setAttribute('viewBox', vbCur.map(f1).join(' '));
      if (t < 1) vbRaf = requestAnimationFrame(step);
    };
    vbRaf = requestAnimationFrame(step);
  }
  function renderStage() {
    const m = modelItem(), fi = fitItem();
    stageEl.innerHTML = ART.doll(S.avatar, makeupObj(), wornList(), {
      fitId: ui.fitting && ui.fitting.id, withRoom: true,
      model: m ? { item: m, url: Store.imageURL(m.id) } : null,
      guide: !!(fi && fi.cat === 'model'),
      layers: { tuck: !!S.outfit.tuck, shoesOver: !!S.outfit.shoesOver },
    });
    updateLabel();
  }
  function updateLabel() {
    const c = catInfo(ui.cat);
    let txt = '';
    if (ui.cat === 'hair') {
      const ph = S.outfit.hair && itemById(S.outfit.hair);
      txt = ph ? ph.name : modelItem() ? 'Own hair' : ((ART.HAIR[S.avatar.hair] || {}).name || '');
    } else if (CLOTHING.includes(ui.cat)) {
      const ids = idsWorn(ui.cat);
      txt = ids.length ? ids.map(id => (itemById(id) || {}).name).filter(Boolean).join(' + ') : 'Nothing on';
    } else if (ui.cat === 'makeup') {
      const sh = S.makeup[ui.mk] && shadeById(S.makeup[ui.mk]);
      txt = MK.find(m => m[0] === ui.mk)[1] + ' · ' + (sh ? sh.name : 'none');
    } else { const m = modelItem(); txt = m ? m.name : 'Drawn doll'; }
    $('#stageCat').textContent = ui.fitting ? 'FITTING' : c.label;
    $('#stageItem').textContent = txt;
  }
  function flash() {
    if (reduceMotion) return;
    screenEl.classList.remove('flash'); void screenEl.offsetWidth; screenEl.classList.add('flash');
  }

  /* ---------- category bar ---------- */
  function renderCats() {
    catsEl.innerHTML = CATS.map(c => {
      let has = false;
      if (CLOTHING.includes(c.id)) has = idsWorn(c.id).length > 0;
      else if (c.id === 'makeup') has = MK.some(([t]) => S.makeup[t]);
      return `<button type="button" role="tab" class="cat${c.id === ui.cat ? ' on' : ''}" aria-selected="${c.id === ui.cat}" data-cat="${c.id}">${c.label}${has ? '<i class="dot" aria-hidden="true">✦</i>' : ''}</button>`;
    }).join('');
    const on = catsEl.querySelector('.on');
    if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  }
  function setCat(cat) {
    if (ui.fitting) endFit(true);
    ui.cat = cat; ui.zoom = null;
    try { localStorage.setItem('dressup26.cat', cat); } catch (e) { }
    renderCats(); renderDrawer(); updateLabel(); applyVB(true);
    drawerIn.scrollTop = 0;
  }

  /* ---------- drawer ---------- */
  function renderDrawer() {
    if (ui.fitting) return renderFitPanel();
    if (ui.cat === 'makeup') return renderMakeup();
    if (ui.cat === 'body') return renderBody();
    if (ui.cat === 'hair') return renderHair();
    renderCloset(ui.cat);
  }
  const measureG = () => $('#measure');
  function vbFor(item) {
    if (item.vb) return item.vb;
    const g = measureG();
    g.innerHTML = item.svg;
    let b = null;
    try { b = g.getBBox(); } catch (e) { }
    g.innerHTML = '';
    if (!b || !b.width) return '100 100 200 200';
    const size = Math.max(b.width, b.height) * 1.12 + 6, cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    item.vb = `${f1(cx - size / 2)} ${f1(cy - size / 2)} ${f1(size)} ${f1(size)}`;
    return item.vb;
  }
  function renderCloset(cat) {
    const mine = ITEMS.filter(i => i.cat === cat);
    const starter = S.settings.starter ? ART.CATALOG.filter(i => i.cat === cat) : [];
    const worn = new Set(idsWorn(cat));
    const one = catInfo(cat).one.toLowerCase();
    let h = `<div class="grid">`;
    if (cat === 'tops' || cat === 'shoes') {
      const key = cat === 'tops' ? 'tuck' : 'shoesOver', on = S.outfit[key] ? 1 : 0;
      const labels = cat === 'tops' ? ['Untucked', 'Tucked in'] : ['Under pants', 'Over pants'];
      h += `<div class="layer-row"><span class="px">LAYER</span><div class="seg sm" role="group" aria-label="${cat === 'tops' ? 'Tuck tops into bottoms' : 'Shoes over or under pants'}">${labels.map((l, i) => `<button type="button" data-layer="${key}" data-v="${i}" class="${on === i ? 'on' : ''}" aria-pressed="${on === i}">${l}</button>`).join('')}</div></div>`;
    }
    h += `<div class="grid-label">MY CLOSET${mine.length ? ' · ' + mine.length : ''}</div>`;
    h += `<button type="button" class="tile add" data-add="${cat}"><span class="ic">${ICON.plus}</span><span class="cap">ADD PHOTOS</span></button>`;
    h += `<button type="button" class="tile none${worn.size ? '' : ' on'}" data-none="${cat}" aria-label="Wear no ${esc(one)}"><span class="ic">${ICON.none}</span><span class="cap">NONE</span></button>`;
    h += mine.map(i => `<div class="tile-wrap"><button type="button" class="tile photo${worn.has(i.id) ? ' on' : ''}" data-wear="${i.id}" aria-label="${esc(i.name)}" aria-pressed="${worn.has(i.id)}"><img src="${esc(Store.imageURL(i.id))}" alt="" loading="lazy" draggable="false"></button><button type="button" class="tile-edit" data-edit="${i.id}" aria-label="Edit ${esc(i.name)}">${ICON.pencil}</button></div>`).join('');
    if (!mine.length) h += `<p class="grid-note">Add photos of your own ${esc(cat === 'jewelry' ? 'jewelry' : catInfo(cat).label.toLowerCase())} to try them on the doll.</p>`;
    if (starter.length) {
      h += `<div class="grid-label">STARTER RACK</div>`;
      h += starter.map(i => `<button type="button" class="tile${worn.has(i.id) ? ' on' : ''}" data-wear="${i.id}" aria-label="${esc(i.name)}" aria-pressed="${worn.has(i.id)}" title="${esc(i.name)}"><svg viewBox="${vbFor(i)}" aria-hidden="true">${i.svg.replace(/ clip-path="url\(#noarms\)"/g, '')}</svg></button>`).join('');
    }
    h += '</div>';
    drawerIn.innerHTML = h;
  }
  function mkIcon(t, s) {
    const c = s.color || '#ffc2d8';
    if (t === 'eyes') return `<svg viewBox="0 0 60 44" aria-hidden="true"><path d="M8 26 C14 8 46 4 54 24 C56 12 44 4 30 4 C18 4 8 12 8 26Z" fill="${c}"/><path d="M10 26 C18 14 42 12 52 26 C42 36 18 36 10 26Z" fill="#fff"/><circle cx="31" cy="26" r="7" fill="#5a3a2a"/><circle cx="33" cy="23" r="2" fill="#fff"/><path d="M8 26 C16 12 44 10 54 26" fill="none" stroke="#1d0f1a" stroke-width="3" stroke-linecap="round"/></svg>`;
    if (t === 'liner') return `<svg viewBox="0 0 60 44" aria-hidden="true"><path d="M10 28 C18 14 42 12 52 28 C42 38 18 38 10 28Z" fill="#fff"/><circle cx="31" cy="28" r="7" fill="#5a3a2a"/><path d="M6 28 C14 10 44 8 54 26 L58 14 L50 26 C44 16 16 16 6 28Z" fill="${c}" stroke="${c === '#ffffff' ? '#bbb' : c}" stroke-width="1"/></svg>`;
    if (t === 'cheeks') return `<svg viewBox="0 0 60 44" aria-hidden="true"><circle cx="30" cy="22" r="19" fill="#f6cfb5"/><circle cx="30" cy="22" r="12" fill="${c}" opacity=".75"/><circle cx="25" cy="17" r="4" fill="#fff" opacity=".35"/></svg>`;
    return `<svg viewBox="0 0 60 44" aria-hidden="true"><path d="M8 22 C16 10 26 8 30 14 C34 8 44 10 52 22 C42 25 18 25 8 22Z" fill="${ART.dk(c, .12)}"/><path d="M8 22 C18 40 42 40 52 22 C42 27 18 27 8 22Z" fill="${c}"${s.color ? '' : ' opacity=".55"'}/>${s.gloss ? '<ellipse cx="36" cy="30" rx="6" ry="2" fill="#fff" opacity=".7"/>' : ''}</svg>`;
  }
  function renderMakeup() {
    const t = ui.mk, cur = S.makeup[t];
    let h = `<div class="seg mk-tabs" role="tablist">${MK.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === t}" data-mk="${k}" class="${k === t ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    if (modelItem()) h += `<p class="grid-note mk-note">Makeup is drawn on the doll's face, so it doesn't show while a photo model is on. Switch back to the drawn doll in BODY to see it.</p>`;
    h += '<div class="grid">';
    h += `<button type="button" class="tile none${cur ? '' : ' on'}" data-shade=""><span class="ic">${ICON.none}</span><span class="cap">NONE</span></button>`;
    h += allShades(t).map(s => {
      const tile = `<button type="button" class="tile swatch${cur === s.id ? ' on' : ''}" data-shade="${s.id}" aria-pressed="${cur === s.id}">${mkIcon(t, s)}<span class="cap">${esc(s.name)}</span></button>`;
      return s.builtin ? tile : `<div class="tile-wrap">${tile}<button type="button" class="tile-edit x" data-delshade="${s.id}" aria-label="Delete ${esc(s.name)}">✕</button></div>`;
    }).join('');
    h += `<label class="tile add"><input type="color" id="mixColor" value="#ff6fb5" class="vh"><span class="ic">${ICON.palette}</span><span class="cap">MIX A COLOR</span></label>`;
    h += `<button type="button" class="tile add" data-add="makeup"><span class="ic">${ICON.camera}</span><span class="cap">FROM A PHOTO</span></button>`;
    h += '</div>';
    drawerIn.innerHTML = h;
    $('#mixColor').addEventListener('change', e => {
      const color = e.target.value;
      const sh = { id: rid('s'), type: t, name: `My ${MK.find(m => m[0] === t)[1].toLowerCase()} ${color.toUpperCase()}`, color, gloss: t === 'lips', shimmer: false };
      S.shades.push(sh); S.makeup[t] = sh.id;
      changed(true);
    });
  }
  function swatchRow(key, list, extra = '') {
    return `<div class="swatches"${extra}>${list.map(([name, c, v]) => `<button type="button" class="sw${String(S.avatar[key]) === String(v) ? ' on' : ''}" style="--c:${c}" data-av="${key}" data-v="${esc(v)}" aria-label="${esc(name)}" title="${esc(name)}"></button>`).join('')}</div>`;
  }
  function renderBody() {
    const av = S.avatar, m = modelItem(), models = ITEMS.filter(i => i.cat === 'model');
    let h = `<div class="body-panel">
      <div class="grid-label">MODEL</div>
      <div class="grid">
        <button type="button" class="tile${m ? '' : ' on'}" data-model="doll" aria-label="Drawn doll" title="Drawn doll"><svg viewBox="56 14 288 300" aria-hidden="true">${ART.headOnly(av, makeupObj())}</svg></button>
        <button type="button" class="tile add" data-add="model"><span class="ic">${ICON.camera}</span><span class="cap">ADD PHOTO</span></button>
        ${models.map(i => photoTile(i, !!m && m.id === i.id, 'data-model')).join('')}
      </div>`;
    if (!models.length) h += `<p class="grid-note">Add a full-length photo of yourself, or anyone, to dress up instead of the drawn doll. Stand against a plain wall with your arms a little away from your sides.</p>`;
    if (m) h += `<p class="grid-note">Skin, eyes and the base layer belong to the drawn doll. To line your photo up again, tap the pencil on it and choose <b>Adjust fit on doll</b>.</p>`;
    else h += `<div class="grid-label">SKIN</div>${swatchRow('skin', ART.SKIN.map((c, i) => ['Skin tone ' + (i + 1), c, i]))}
      <div class="grid-label">EYES</div>${swatchRow('eyes', ART.EYE_COLORS.map(([n, c]) => [n, c, c]))}
      <div class="grid-label">BASE LAYER</div>${swatchRow('base', ART.BASE_COLORS.map(([n, c]) => [n, c, c]))}`;
    h += `<div class="grid-label">ROOM</div>
      <div class="grid">${ART.ROOMS.map(r => `<button type="button" class="tile room${av.room === r.id ? ' on' : ''}" data-av="room" data-v="${r.id}" aria-label="${esc(r.name)}" title="${esc(r.name)}"><svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${r.wall}"/><ellipse cx="50" cy="84" rx="40" ry="10" fill="${r.rug}" stroke="#3a1d3f" stroke-opacity=".3"/></svg></button>`).join('')}</div>
    </div>`;
    drawerIn.innerHTML = h;
  }
  function renderHair() {
    const av = S.avatar, m = modelItem(), mine = ITEMS.filter(i => i.cat === 'hair'), cur = S.outfit.hair;
    let h = `<div class="grid"><div class="grid-label">MY HAIR PHOTOS${mine.length ? ' · ' + mine.length : ''}</div>
      <button type="button" class="tile add" data-add="hair"><span class="ic">${ICON.plus}</span><span class="cap">ADD PHOTOS</span></button>`;
    if (m) h += `<button type="button" class="tile none${cur ? '' : ' on'}" data-none="hair"><span class="ic">${ICON.none}</span><span class="cap">OWN HAIR</span></button>`;
    h += mine.map(i => photoTile(i, cur === i.id)).join('');
    if (!mine.length) h += `<p class="grid-note">Add photos of hairstyles to try them on. In <b>Touch up</b>, erase the face so only the hair is left and it frames the doll's face.</p>`;
    if (m) h += `<p class="grid-note">Your photo model keeps its own hair until you put a hair photo on. Drawn hairstyles are for the drawn doll.</p>`;
    else {
      h += `<div class="grid-label">DRAWN STYLES</div>` + Object.entries(ART.HAIR).map(([k, hh]) => `<button type="button" class="tile${!cur && av.hair === k ? ' on' : ''}" data-av="hair" data-v="${k}" aria-label="${esc(hh.name)}" title="${esc(hh.name)}"><svg viewBox="56 14 288 300" aria-hidden="true">${ART.headOnly({ ...av, hair: k }, makeupObj())}</svg></button>`).join('');
      h += `<div class="grid-label">HAIR COLOR</div>` + swatchRow('hairColor', ART.HAIR_COLORS.map(([n, c]) => [n, c, c]), ' style="grid-column:1/-1"');
    }
    drawerIn.innerHTML = h + '</div>';
  }

  /* ---------- wearing ---------- */
  function wearDirect(it) {
    const cat = it.cat;
    if (cat === 'model') { S.avatar.model = it.id; return; }
    if (cat === 'jewelry') { if (!S.outfit.jewelry.includes(it.id)) S.outfit.jewelry = [...S.outfit.jewelry, it.id].slice(-8); return; }
    S.outfit[cat] = it.id;
    if (cat === 'dresses') { S.outfit.tops = null; S.outfit.bottoms = null; }
    if (cat === 'tops' || cat === 'bottoms') S.outfit.dresses = null;
  }
  function toggleWear(id) {
    const it = itemById(id);
    if (!it) return;
    if (it.cat === 'jewelry') {
      const a = S.outfit.jewelry.slice(), i = a.indexOf(id);
      if (i >= 0) a.splice(i, 1); else a.push(id);
      S.outfit.jewelry = a.slice(-8);
    } else if (S.outfit[it.cat] === id) S.outfit[it.cat] = null;
    else wearDirect(it);
    try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { }
    changed();
  }
  function changed(full) {
    renderStage(); renderCats();
    if (full) renderDrawer(); else updateSelection();
    scheduleSave();
  }
  function updateSelection() {
    if (ui.fitting) return;
    if (CLOTHING.includes(ui.cat) && ui.cat !== 'hair') {
      const worn = new Set(idsWorn(ui.cat));
      $$('[data-wear]', drawerIn).forEach(t => { const on = worn.has(t.dataset.wear); t.classList.toggle('on', on); t.setAttribute('aria-pressed', on); });
      const n = $('[data-none]', drawerIn); if (n) n.classList.toggle('on', !worn.size);
    } else renderDrawer();
  }
  function cycle(dir) {
    if (ui.fitting) return;
    const cat = ui.cat;
    if (cat === 'makeup') {
      const list = [null, ...allShades(ui.mk).map(s => s.id)];
      const i = list.indexOf(S.makeup[ui.mk] || null);
      S.makeup[ui.mk] = list[(i + dir + list.length) % list.length];
      return changed();
    }
    if (cat === 'body') {
      const ids = ['doll', ...ITEMS.filter(i => i.cat === 'model').map(i => i.id)];
      if (ids.length > 1) { const i = Math.max(0, ids.indexOf(S.avatar.model || 'doll')); S.avatar.model = ids[(i + dir + ids.length) % ids.length]; }
      else S.avatar.skin = (S.avatar.skin + dir + ART.SKIN.length) % ART.SKIN.length;
      return changed(true);
    }
    if (cat === 'hair') {
      const photos = ITEMS.filter(i => i.cat === 'hair').map(i => 'p:' + i.id);
      const list = modelItem() ? ['own', ...photos] : [...Object.keys(ART.HAIR).map(k => 's:' + k), ...photos];
      const cur = S.outfit.hair ? 'p:' + S.outfit.hair : modelItem() ? 'own' : 's:' + S.avatar.hair;
      const next = list[(Math.max(0, list.indexOf(cur)) + dir + list.length) % list.length];
      if (next.startsWith('p:')) S.outfit.hair = next.slice(2);
      else { S.outfit.hair = null; if (next.startsWith('s:')) S.avatar.hair = next.slice(2); }
      return changed(true);
    }
    const list = [null, ...pool(cat).map(i => i.id)];
    const cur = idsWorn(cat).at(-1) || null;
    const next = list[(list.indexOf(cur) + dir + list.length) % list.length];
    if (cat === 'jewelry') S.outfit.jewelry = next ? [next] : [];
    else if (next) wearDirect(itemById(next)); else S.outfit[cat] = null;
    changed();
    const t = next && $(`[data-wear="${next}"]`, drawerIn);
    if (t) t.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  }
  function shuffle() {
    const before = clone({ outfit: S.outfit, makeup: S.makeup });
    const rand = a => a[Math.floor(Math.random() * a.length)];
    const pick = cat => {
      const mine = ITEMS.filter(i => i.cat === cat), st = S.settings.starter ? ART.CATALOG.filter(i => i.cat === cat) : [];
      const p = mine.length && (Math.random() < .7 || !st.length) ? mine : st;
      return p.length ? rand(p).id : null;
    };
    const o = { tops: null, jackets: null, bottoms: null, dresses: null, socks: null, shoes: null, hats: null, glasses: null, jewelry: [], hair: S.outfit.hair, tuck: Math.random() < .3, shoesOver: Math.random() < .3 };
    if (pool('dresses').length && (Math.random() < .25 || !pool('tops').length)) o.dresses = pick('dresses');
    else { o.tops = pick('tops'); o.bottoms = pick('bottoms'); }
    o.shoes = pick('shoes');
    if (Math.random() < .4) o.socks = pick('socks');
    if (Math.random() < .35) o.jackets = pick('jackets');
    if (Math.random() < .3) o.hats = pick('hats');
    if (Math.random() < .3) o.glasses = pick('glasses');
    const jp = pool('jewelry');
    for (let i = 0, n = Math.floor(Math.random() * 3); i < n && jp.length; i++) { const id = rand(jp).id; if (!o.jewelry.includes(id)) o.jewelry.push(id); }
    S.outfit = o;
    const mk = (t, p) => Math.random() < p ? rand(allShades(t)).id : null;
    S.makeup = { eyes: mk('eyes', .8), liner: mk('liner', .6), cheeks: mk('cheeks', .8), lips: mk('lips', .9) };
    flash();
    changed(true);
    toast('New look!', { action: 'Undo', onAction: () => { S.outfit = before.outfit; S.makeup = before.makeup; changed(true); } });
  }
  function undress() {
    const before = clone(S.outfit);
    S.outfit = { tops: null, jackets: null, bottoms: null, dresses: null, socks: null, shoes: null, hats: null, glasses: null, jewelry: [], hair: S.outfit.hair, tuck: S.outfit.tuck, shoesOver: S.outfit.shoesOver };
    changed(true);
    toast('Undressed', { action: 'Undo', onAction: () => { S.outfit = before; changed(true); } });
  }

  /* ---------- fitting a photo piece ---------- */
  function fitItem() { return ui.fitting ? ITEMS.find(i => i.id === ui.fitting.id) : null; }
  function startFit(it) {
    if (!isWorn(it.id)) wearDirect(it);
    if (!it.fit) it.fit = defaultFit(it.cat, it.sub, it.iw, it.ih);
    ui.fitting = { id: it.id, orig: clone(it.fit) };
    ui.cat = it.cat === 'model' ? 'body' : it.cat;
    screenEl.classList.add('fitting'); document.body.classList.add('is-fitting');
    renderCats(); renderStage(); renderDrawer(); applyVB(true);
    scheduleSave();
  }
  function endFit(save) {
    const it = fitItem(), orig = ui.fitting && ui.fitting.orig;
    ui.fitting = null;
    fptr.clear();
    screenEl.classList.remove('fitting'); document.body.classList.remove('is-fitting');
    if (it) {
      if (!save && orig) it.fit = clone(orig);
      if (save) Store.updateItem(it).catch(e => toast(errMsg(e)));
    }
    renderCats(); renderStage(); renderDrawer(); applyVB(true);
  }
  const cancelFit = () => endFit(false);
  function renderFitPanel() {
    const it = fitItem();
    if (!it) { ui.fitting = null; return renderDrawer(); }
    const asp0 = it.ih / it.iw, stretch = Math.round((it.fit.h / it.fit.w) / asp0 * 100);
    const zl = it.cat === 'tops' ? ['Tucked in', 'Normal', 'Over all'] : it.cat === 'hair' ? ['Behind', 'Wrap head', 'Over face'] : ['Behind', 'Normal', 'In front'];
    const isModel = it.cat === 'model';
    drawerIn.innerHTML = `<div class="fit">
      <div class="fit-title"><span class="px">${isModel ? 'ALIGN MODEL' : 'ADJUST FIT'}</span><b>${esc(it.name)}</b></div>
      <p class="fit-hint">${isModel
        ? 'Line your photo up with the dashed doll outline: top of the head, eyes, shoulders, hips and feet. Clothes are placed by that outline. Drag to move, pinch to resize, or use the sliders, then tap <b>SAVE FIT</b>.'
        : 'Drag the piece on the doll to move it. Pinch to resize and turn it, or use the sliders. Tap <b>SAVE FIT</b> under the screen when it looks right.'}</p>
      <label class="slider"><span>Size</span><input type="range" id="fSize" min="12" max="480" value="${Math.round(it.fit.w)}"></label>
      <label class="slider"><span>Stretch</span><input type="range" id="fStretch" min="40" max="260" value="${Math.max(40, Math.min(260, stretch))}"></label>
      <label class="slider"><span>Turn</span><input type="range" id="fTurn" min="-90" max="90" value="${Math.round(it.fit.r || 0)}"></label>
      ${isModel ? '' : `<div class="field-label">LAYER</div>
      <div class="seg" id="fLayer">${[-15, 0, 15].map((z, i) => `<button type="button" data-z="${z}" class="${(it.fit.z || 0) === z ? 'on' : ''}">${zl[i]}</button>`).join('')}</div>`}
      ${['tops', 'jackets', 'dresses', 'bottoms'].includes(it.cat) ? `<div class="field-label">DOLL'S ARMS</div>
      <div class="seg" id="fArms"><button type="button" data-arms="1" class="${it.fit.arms !== false ? 'on' : ''}">In front of it</button><button type="button" data-arms="0" class="${it.fit.arms === false ? 'on' : ''}">Behind it</button></div>` : ''}
      <div class="fit-row"><button type="button" class="chip" data-flip="1">Flip sideways</button></div>
    </div>`;
    let raf = 0;
    const redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderStage(); }); };
    $('#fSize').addEventListener('input', e => { const ratio = it.fit.h / it.fit.w; it.fit.w = +e.target.value; it.fit.h = it.fit.w * ratio; redraw(); });
    $('#fStretch').addEventListener('input', e => { it.fit.h = it.fit.w * asp0 * (+e.target.value) / 100; redraw(); });
    $('#fTurn').addEventListener('input', e => { it.fit.r = +e.target.value; redraw(); });
  }
  function syncFitSliders() {
    const it = fitItem(); if (!it) return;
    const s = $('#fSize'), st = $('#fStretch'), tu = $('#fTurn');
    if (s) s.value = Math.round(it.fit.w);
    if (st) st.value = Math.round((it.fit.h / it.fit.w) / (it.ih / it.iw) * 100);
    if (tu) tu.value = Math.round(it.fit.r || 0);
  }
  // gestures on the screen while fitting
  const fptr = new Map();
  let fbase = null, fraf = 0;
  const stageScale = () => { const m = stageEl.getScreenCTM(); return m ? m.a : 1; };
  function fitBase() { const it = fitItem(); if (!it) return; fbase = { fit: clone(it.fit), p: [...fptr.values()].map(q => ({ ...q })) }; }
  function fitApply() {
    const it = fitItem(); if (!it || !fbase) return;
    const k = stageScale(), p = [...fptr.values()];
    if (p.length === 1 && fbase.p.length === 1) {
      it.fit.cx = fbase.fit.cx + (p[0].x - fbase.p[0].x) / k;
      it.fit.cy = fbase.fit.cy + (p[0].y - fbase.p[0].y) / k;
    } else if (p.length >= 2 && fbase.p.length >= 2) {
      const [a0, b0] = fbase.p, [a, b] = p;
      const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, d = Math.hypot(b.x - a.x, b.y - a.y);
      const s = Math.max(.15, Math.min(6, d / d0));
      const ang = (Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x)) * 180 / Math.PI;
      it.fit.w = Math.max(8, fbase.fit.w * s); it.fit.h = Math.max(8, fbase.fit.h * s);
      let r = (fbase.fit.r || 0) + ang; while (r > 180) r -= 360; while (r < -180) r += 360;
      it.fit.r = r;
      it.fit.cx = fbase.fit.cx + ((a.x + b.x) / 2 - (a0.x + b0.x) / 2) / k;
      it.fit.cy = fbase.fit.cy + ((a.y + b.y) / 2 - (a0.y + b0.y) / 2) / k;
    }
    if (!fraf) fraf = requestAnimationFrame(() => { fraf = 0; renderStage(); });
  }
  screenEl.addEventListener('pointerdown', e => {
    if (!ui.fitting || e.target.closest('button')) return;
    e.preventDefault();
    try { screenEl.setPointerCapture(e.pointerId); } catch (_) { }
    fptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    fitBase();
  });
  screenEl.addEventListener('pointermove', e => {
    if (!ui.fitting || !fptr.has(e.pointerId)) return;
    const p = fptr.get(e.pointerId); p.x = e.clientX; p.y = e.clientY;
    fitApply();
  });
  const fitUp = e => { if (!fptr.has(e.pointerId)) return; fptr.delete(e.pointerId); fitBase(); syncFitSliders(); };
  screenEl.addEventListener('pointerup', fitUp);
  screenEl.addEventListener('pointercancel', fitUp);
  screenEl.addEventListener('wheel', e => {
    const it = fitItem(); if (!it) return;
    e.preventDefault();
    const s = Math.exp(-e.deltaY * .0015);
    it.fit.w = Math.max(8, it.fit.w * s); it.fit.h = Math.max(8, it.fit.h * s);
    renderStage(); syncFitSliders();
  }, { passive: false });

  /* ---------- sheets ---------- */
  function openSheet(title, build) {
    const sh = $('#sheet');
    sh.innerHTML = `<div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="sheetTitle"><div class="sheet-head"><h2 id="sheetTitle">${esc(title)}</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div><div class="sheet-body"></div></div>`;
    sh.hidden = false;
    sh.onclick = e => { if (e.target === sh || e.target.closest('[data-close]')) closeSheet(); };
    build($('.sheet-body', sh));
    const x = $('[data-close]', sh); if (x) x.focus({ preventScroll: true });
  }
  function closeSheet() {
    const sh = $('#sheet');
    if (sh.hidden) return;
    sh.hidden = true; sh.innerHTML = '';
    imp.queue = []; imp.body = null;
  }

  /* ---------- adding photos ---------- */
  const imp = { queue: [], i: 0, cur: null, cat: 'tops', sub: 'neck', mkType: 'lips', added: [], shades: 0, body: null, nameDraft: '' };
  function openAdd(cat) {
    if (!ui.ready) { toast('Your closet is still loading. Try again in a moment.'); return; }
    imp.cat = cat && (PHOTO_TYPES.includes(cat) || cat === 'makeup') ? cat : 'tops';
    if (cat === 'makeup') imp.mkType = ui.mk;
    imp.queue = []; imp.added = []; imp.shades = 0; imp.nameDraft = '';
    openSheet('Add to your closet', renderAddStart);
  }
  function renderAddStart(body) {
    imp.body = body;
    body.innerHTML = `
      <p class="lede">Pick photos of your clothes from your photo library, as many as you like, then sort them one at a time. Each piece is cut out from its background and hung in your closet.</p>
      <div class="pick-row">
        <label class="bigbtn pink"><span class="ic">${ICON.photos}</span><span>Choose photos</span><input type="file" id="pickLib" accept="image/*" multiple class="vh"></label>
        <label class="bigbtn"><span class="ic">${ICON.camera}</span><span>Take a photo</span><input type="file" id="pickCam" accept="image/*" capture="environment" class="vh"></label>
      </div>
      <div class="tips"><div class="px">TIPS FOR CLEAN CUTOUTS</div><ul>
        <li>Lay clothes flat on the floor or bed, or hang them on a plain wall. A background that contrasts with the piece cuts out best.</li>
        <li>One piece per photo. You can touch up any cutout with your finger.</li>
        <li>Choose <b>Model</b> for a full-length photo of yourself to dress up instead of the drawn doll, or <b>Hair</b> for hairstyles to try on.</li>
        <li>Snap a lipstick or eyeshadow and choose <b>Makeup</b> to add its color to your makeup bag.</li>
      </ul></div>`;
    const onPick = e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) startQueue(files); };
    $('#pickLib', body).addEventListener('change', onPick);
    $('#pickCam', body).addEventListener('change', onPick);
  }
  async function startQueue(files) {
    imp.queue = files.filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(f.name || ''));
    if (!imp.queue.length) { toast('Those files are not photos. Pick JPG, PNG or HEIC images.'); return; }
    imp.i = 0;
    await loadCurrent();
  }
  async function loadCurrent() {
    const body = imp.body;
    imp.cur = null; renderTriage();
    await nextFrame();
    const file = imp.queue[imp.i];
    let cur;
    try {
      const canvas = await Cutout.loadFile(file, 1000);
      await nextFrame();
      const { mask, ok } = Cutout.autoMask(Cutout.getData(canvas), 30);
      cur = { canvas, mask, ok, cut: ok, tol: 30, color: null, preview: null };
    } catch (e) { cur = { error: errMsg(e) }; }
    if (imp.body !== body || $('#sheet').hidden) return;
    imp.cur = cur;
    renderTriage();
  }
  function renderTriage() {
    const body = imp.body; if (!body) return;
    const cur = imp.cur, n = imp.queue.length, cat = imp.cat, isMk = cat === 'makeup';
    const done = imp.added.length + imp.shades;
    const head = `<div class="tri-head"><span class="px">PHOTO ${imp.i + 1} OF ${n}</span>${done ? `<span class="px dim">${done} ADDED</span>` : ''}</div>`;
    if (!cur) { body.innerHTML = head + `<div class="tri-preview loading"><div class="spinner" aria-hidden="true"></div><span class="px">CUTTING OUT…</span></div>`; return; }
    if (cur.error) {
      body.innerHTML = head + `<p class="note">${esc(cur.error)}</p><div class="sheet-actions"><button type="button" class="btn pink" data-a="skip">Next photo</button></div>`;
      $('[data-a="skip"]', body).onclick = nextInQueue;
      return;
    }
    body.innerHTML = head + `
      <div class="tri-preview${isMk ? ' pickable' : ' checker'}"><canvas id="triCanvas"></canvas>${isMk ? '<div class="tri-tap px">TAP THE COLOR YOU WANT</div>' : ''}</div>
      ${isMk ? `<div class="tri-row"><span class="pick-sw" style="--c:${cur.color || 'transparent'}"></span><span>${cur.color ? 'Picked ' + cur.color.toUpperCase() : 'No color picked yet'}</span></div>`
        : `<div class="tri-row"><div class="seg" id="triCut"><button type="button" data-cut="1" class="${cur.cut ? 'on' : ''}">Cut out</button><button type="button" data-cut="0" class="${cur.cut ? '' : 'on'}">Whole photo</button></div><button type="button" class="btn" data-a="touch">Touch up</button></div>
           ${!cur.ok && cur.cut ? '<p class="note">The background wasn’t plain enough to cut out automatically. Tap <b>Touch up</b> and use Magic erase on the background.</p>' : ''}`}
      <div class="field-label">WHAT IS IT?</div>
      <div class="chips" id="triCat">${[...PHOTO_TYPES, 'makeup'].map(c => `<button type="button" class="chip${c === cat ? ' on' : ''}" data-c="${c}">${catInfo(c).one}</button>`).join('')}</div>
      ${cat === 'jewelry' ? `<div class="field-label">WEAR IT ON</div><div class="chips">${SUBS.map(([k, l]) => `<button type="button" class="chip${k === imp.sub ? ' on' : ''}" data-sub="${k}">${l}</button>`).join('')}</div>` : ''}
      ${cat === 'hair' ? '<p class="note">Tap <b>Touch up</b> and erase the face so only the hair is left. It wraps around the doll\'s head.</p>' : ''}
      ${cat === 'model' ? '<p class="note">A full-length photo against a plain wall works best. After adding it you\'ll line it up with the doll outline so clothes land in the right places.</p>' : ''}
      ${isMk ? `<div class="field-label">MAKEUP TYPE</div><div class="chips">${MK.map(([k, l]) => `<button type="button" class="chip${k === imp.mkType ? ' on' : ''}" data-mk="${k}">${l}</button>`).join('')}</div>` : ''}
      <label class="field"><span>NAME (OPTIONAL)</span><input id="triName" maxlength="60" autocomplete="off" placeholder="${isMk ? 'e.g. Cherry lip gloss' : 'e.g. Black cardigan'}" value="${esc(imp.nameDraft)}"></label>
      <div class="sheet-actions"><button type="button" class="btn" data-a="skip">Skip</button><button type="button" class="btn pink" data-a="add"${isMk && !cur.color ? ' disabled' : ''}>${isMk ? 'Add color' : 'Add to closet'}</button></div>`;
    drawTri();
    const keepName = () => { const i = $('#triName', body); if (i) imp.nameDraft = i.value; };
    body.onclick = async e => {
      const b = e.target.closest('button'); if (!b || !body.contains(b)) return;
      if (b.dataset.c) { keepName(); imp.cat = b.dataset.c; return renderTriage(); }
      if (b.dataset.sub) { keepName(); imp.sub = b.dataset.sub; return renderTriage(); }
      if (b.dataset.mk) { keepName(); imp.mkType = b.dataset.mk; return renderTriage(); }
      if (b.dataset.cut) { keepName(); cur.cut = b.dataset.cut === '1'; return renderTriage(); }
      if (b.dataset.a === 'touch') {
        keepName();
        const res = await Cutout.openEditor(cur.canvas, cur.cut ? cur.mask : new Uint8ClampedArray(cur.canvas.width * cur.canvas.height).fill(255), { tol: cur.tol });
        if (res) { cur.mask = res.mask; cur.tol = res.tol; cur.cut = true; cur.ok = true; cur.preview = null; }
        return renderTriage();
      }
      if (b.dataset.a === 'skip') { imp.nameDraft = ''; return nextInQueue(); }
      if (b.dataset.a === 'add') return commitTriage(b);
    };
    if (isMk) {
      const cv = $('#triCanvas', body);
      cv.addEventListener('click', e => {
        // the canvas is letterboxed with object-fit: contain
        const r = cv.getBoundingClientRect(), cw = cur.canvas.width, ch = cur.canvas.height;
        const k = Math.min(r.width / cw, r.height / ch), ox = (r.width - cw * k) / 2, oy = (r.height - ch * k) / 2;
        const x = (e.clientX - r.left - ox) / k, y = (e.clientY - r.top - oy) / k;
        if (x < 0 || y < 0 || x >= cw || y >= ch) return;
        const c = Cutout.sample(cur.canvas, x, y, 3);
        if (c) { keepName(); cur.color = c; renderTriage(); }
      });
    }
  }
  function drawTri() {
    const cur = imp.cur, cv = $('#triCanvas');
    if (!cv || !cur || !cur.canvas) return;
    let src = cur.canvas;
    if (imp.cat !== 'makeup' && cur.cut) { if (!cur.preview) cur.preview = Cutout.render(cur.canvas, cur.mask, 640); src = cur.preview || cur.canvas; }
    cv.width = src.width; cv.height = src.height;
    cv.getContext('2d').drawImage(src, 0, 0);
  }
  const defaultName = cat => `${catInfo(cat).one} ${ITEMS.filter(i => i.cat === cat).length + 1}`;
  async function commitTriage(btn) {
    const cur = imp.cur, cat = imp.cat;
    const name = (($('#triName') || {}).value || '').trim();
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      if (cat === 'makeup') {
        const sh = { id: rid('s'), type: imp.mkType, name: name || `${MK.find(m => m[0] === imp.mkType)[1]} ${cur.color.toUpperCase()}`, color: cur.color, gloss: imp.mkType === 'lips', shimmer: false };
        S.shades.push(sh); S.makeup[sh.type] = sh.id; imp.shades++;
        changed();
      } else {
        const mask = cur.cut ? cur.mask : new Uint8ClampedArray(cur.canvas.width * cur.canvas.height).fill(255);
        const out = Cutout.render(cur.canvas, mask, cat === 'model' ? 1000 : 820);
        if (!out) throw new Error('Nothing is left after the cutout. Tap Touch up and restore the piece.');
        const blob = await Cutout.toBlob(out);
        const sub = cat === 'jewelry' ? imp.sub : null;
        const item = await Store.addItem({ cat, sub, name: name || defaultName(cat), iw: out.width, ih: out.height, fit: defaultFit(cat, sub, out.width, out.height) }, blob);
        ITEMS.unshift(item); imp.added.push(item);
      }
      imp.nameDraft = '';
      nextInQueue();
    } catch (e) {
      btn.disabled = false; btn.textContent = label;
      toast(errMsg(e));
    }
  }
  function nextInQueue() {
    imp.i++;
    if (imp.i < imp.queue.length) loadCurrent(); else renderAddDone();
  }
  function renderAddDone() {
    const body = imp.body; if (!body) return;
    const n = imp.added.length, m = imp.shades;
    const parts = [];
    if (n) parts.push(`${n} piece${n > 1 ? 's' : ''}`);
    if (m) parts.push(`${m} makeup color${m > 1 ? 's' : ''}`);
    body.innerHTML = `<div class="done"><div class="done-star">${ICON.star}</div><h3>${parts.length ? 'Added ' + parts.join(' and ') : 'Nothing added this time'}</h3>
      ${n ? `<div class="done-strip checker">${imp.added.slice(-12).map(i => `<img src="${esc(Store.imageURL(i.id))}" alt="">`).join('')}</div>` : ''}
      <div class="sheet-actions"><button type="button" class="btn" data-a="more">Add more</button><button type="button" class="btn pink" data-a="see">${n ? 'Try them on' : 'Close'}</button></div></div>`;
    body.onclick = e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'more') { imp.added = []; imp.shades = 0; return renderAddStart(body); }
      const added = imp.added.slice(), shades = imp.shades;
      closeSheet();
      if (added.length) { for (const it of added) wearDirect(it); const last = added[added.length - 1]; ui.cat = last.cat === 'model' ? 'body' : last.cat; ui.zoom = null; }
      else if (shades) { ui.cat = 'makeup'; }
      renderCats(); renderDrawer(); renderStage(); applyVB(true); scheduleSave();
      const newModel = added.filter(i => i.cat === 'model').pop();
      if (newModel) { startFit(newModel); toast('Line your photo up with the dashed outline, then tap SAVE FIT.', { ms: 6000 }); }
    };
  }

  /* ---------- editing a photo piece ---------- */
  function openItem(id) {
    const it = ITEMS.find(i => i.id === id);
    if (!it) return;
    let cat = it.cat, sub = it.sub || 'neck';
    openSheet('Edit piece', body => {
      const draw = () => {
        const name = $('#itName', body) ? $('#itName', body).value : it.name;
        body.innerHTML = `
          <div class="item-preview checker"><img src="${esc(Store.imageURL(it.id))}" alt=""></div>
          <label class="field"><span>NAME</span><input id="itName" maxlength="60" autocomplete="off" value="${esc(name)}"></label>
          <div class="field-label">WHAT IS IT?</div>
          <div class="chips">${PHOTO_TYPES.map(c => `<button type="button" class="chip${c === cat ? ' on' : ''}" data-c="${c}">${catInfo(c).one}</button>`).join('')}</div>
          ${cat === 'jewelry' ? `<div class="field-label">WEAR IT ON</div><div class="chips">${SUBS.map(([k, l]) => `<button type="button" class="chip${k === sub ? ' on' : ''}" data-sub="${k}">${l}</button>`).join('')}</div>` : ''}
          <div class="btn-row"><button type="button" class="btn" data-a="fit">Adjust fit on doll</button><button type="button" class="btn" data-a="touch">Touch up cutout</button></div>
          <div class="del-zone" id="delZone"><button type="button" class="btn ghost-danger" data-a="del">Delete from closet</button></div>
          <div class="sheet-actions"><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn pink" data-a="save">Save</button></div>`;
      };
      draw();
      const apply = async () => {
        const name = ($('#itName', body).value || '').trim() || it.name;
        const moved = cat !== it.cat || (cat === 'jewelry' && sub !== it.sub);
        if (moved) {
          const wasWorn = isWorn(it.id);
          if (wasWorn) unwear(it.id);
          it.cat = cat; it.sub = cat === 'jewelry' ? sub : null;
          it.fit = defaultFit(it.cat, it.sub, it.iw, it.ih);
          if (wasWorn) wearDirect(it);
        }
        it.name = name;
        await Store.updateItem(it);
        if (moved) scheduleSave();
      };
      body.onclick = async e => {
        const b = e.target.closest('button'); if (!b || b.hasAttribute('data-close')) return;
        if (b.dataset.c) { cat = b.dataset.c; return draw(); }
        if (b.dataset.sub) { sub = b.dataset.sub; return draw(); }
        const a = b.dataset.a;
        try {
          if (a === 'save') { b.disabled = true; await apply(); closeSheet(); renderAll(); toast('Saved'); }
          else if (a === 'fit') { await apply(); closeSheet(); startFit(it); }
          else if (a === 'touch') { await apply(); await touchUpItem(it); renderAll(); draw(); }
          else if (a === 'del') {
            $('#delZone', body).innerHTML = `<p>Delete “${esc(it.name)}”? The photo is removed from your closet and from any saved looks.</p><div class="btn-row"><button type="button" class="btn" data-a="keep">Keep it</button><button type="button" class="btn danger" data-a="really">Delete</button></div>`;
          } else if (a === 'keep') draw();
          else if (a === 'really') {
            b.disabled = true;
            await Store.deleteItem(it);
            ITEMS = ITEMS.filter(i => i.id !== it.id);
            unwear(it.id);
            closeSheet(); renderAll(); scheduleSave(); toast('Deleted from your closet');
          }
        } catch (err) { b.disabled = false; toast(errMsg(err)); }
      };
    });
  }
  async function touchUpItem(it) {
    const blob = await Store.blobFor(it.id);
    if (!blob) throw new Error('Could not open this photo.');
    const canvas = await Cutout.loadFile(blob, 1000);
    const data = Cutout.getData(canvas), N = canvas.width * canvas.height, mask = new Uint8ClampedArray(N);
    for (let p = 0; p < N; p++) mask[p] = data.data[p * 4 + 3];
    const res = await Cutout.openEditor(canvas, mask, { tol: 30 });
    if (!res) return;
    const out = Cutout.render(canvas, res.mask, 820);
    if (!out) throw new Error('Nothing is left after the cutout, so the photo was kept as it was.');
    const k = it.fit ? it.fit.w / it.iw : 1;
    const nb = await Cutout.toBlob(out);
    if (it.fit) { it.fit.w = out.width * k; it.fit.h = out.height * k; }
    it.iw = out.width; it.ih = out.height;
    await Store.replaceImage(it, nb);
    dataURLCache.delete(it.id);
  }

  /* ---------- looks ---------- */
  const dataURLCache = new Map();
  const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not draw this look.')); i.src = src; });
  async function urlToDataURL(u) {
    try { const r = await fetch(u); if (r.ok) return await blobToDataURL(await r.blob()); } catch (e) { }
    const img = await loadImg(u);
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/png');
  }
  async function photoDataURL(id) {
    if (!dataURLCache.has(id)) dataURLCache.set(id, await urlToDataURL(Store.imageURL(id)));
    return dataURLCache.get(id);
  }
  async function renderLookCanvas(look, width) {
    const worn = [];
    for (const w of wornList(look.outfit)) {
      if (w.item.builtin) worn.push(w);
      else { try { worn.push({ item: w.item, url: await photoDataURL(w.item.id) }); } catch (e) { } }
    }
    const mi = modelItem(look.avatar);
    let model = null;
    if (mi) { try { model = { item: mi, url: await photoDataURL(mi.id) }; } catch (e) { } }
    const inner = ART.doll(look.avatar, makeupObj(look.makeup), worn, { withRoom: true, model, layers: { tuck: !!look.outfit.tuck, shoesOver: !!look.outfit.shoesOver } }).replace(/<image href=/g, '<image xlink:href=');
    const vb = ART.VB, height = Math.round(width * vb.h / vb.w);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}"><defs>${ART.DEFS}</defs>${inner}</svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      const img = await loadImg(url);
      const c = document.createElement('canvas'); c.width = width; c.height = height;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#ffc6e4'; ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      return c;
    } finally { URL.revokeObjectURL(url); }
  }
  const currentLook = () => ({ outfit: clone(S.outfit), makeup: clone(S.makeup), avatar: clone(S.avatar) });
  async function saveLook() {
    if (!ui.ready) return toast('Your closet is still loading. Try again in a moment.');
    const btn = $('#saveLookBtn'); btn.disabled = true;
    try {
      const look = { ...currentLook(), name: `Look ${String(LOOKS.length + 1).padStart(2, '0')}` };
      try { look.thumb = (await renderLookCanvas(look, 200)).toDataURL('image/jpeg', .8); } catch (e) { look.thumb = ''; }
      const rec = await Store.addLook(look);
      LOOKS.unshift(rec); updateLooksCount(); flash();
      toast(`Saved “${rec.name}”`, { action: 'See looks', onAction: openLooks });
    } catch (e) { toast(errMsg(e)); }
    finally { btn.disabled = false; }
  }
  async function saveFile(blob, name) {
    if (window.claude && typeof window.claude.use === 'function') {
      try {
        const dl = await claude.use('downloads');
        if (dl) { await dl.save({ filename: name, data: blob }); return toast('Saved'); }
      } catch (e) {
        if (e && e.code === 'declined') return;
        if (e && e.code === 'host_unavailable') return toast('This app can’t save files here. Open the page in a browser to save it.');
      }
    }
    try {
      const file = new File([blob], name, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  async function saveLookImage(look) {
    toast('Drawing your look…');
    const c = await renderLookCanvas(look, 880);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    await saveFile(blob, `${(look.name || 'my-look').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`);
  }
  function updateLooksCount() { $('#looksCount').textContent = LOOKS.length ? LOOKS.length : ''; }
  function openLooks() {
    openSheet('Saved looks', body => {
      const draw = () => {
        if (!LOOKS.length) {
          body.innerHTML = `<div class="empty"><div class="done-star">${ICON.star}</div><p><b>No saved looks yet.</b></p><p>Dress your doll, then tap <span class="kbd">SAVE LOOK</span> on the screen. Your looks collect here so you can wear them again or save them as pictures.</p><div class="btn-row center"><button type="button" class="btn" data-a="img-now">Save current look as picture</button></div></div>`;
          return;
        }
        body.innerHTML = `<div class="btn-row"><button type="button" class="btn" data-a="img-now">Save current look as picture</button></div><div class="looks">${LOOKS.map(l => `
          <div class="look" data-id="${esc(l.id)}">
            <button type="button" class="look-img" data-a="wear" aria-label="Wear ${esc(l.name)}">${l.thumb ? `<img src="${esc(l.thumb)}" alt="">` : ICON.star}</button>
            <div class="look-meta"><button type="button" class="look-name" data-a="rename" aria-label="Rename ${esc(l.name)}">${esc(l.name)}${ICON.pencil}</button><span>${new Date(l.created).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span></div>
            <div class="look-acts"><button type="button" class="mini" data-a="wear">Wear</button><button type="button" class="mini" data-a="img">Picture</button><button type="button" class="mini danger" data-a="del" aria-label="Delete ${esc(l.name)}">✕</button></div>
          </div>`).join('')}</div>`;
      };
      draw();
      body.onclick = async e => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        const card = b.closest('.look'), look = card && LOOKS.find(l => l.id === card.dataset.id);
        const a = b.dataset.a;
        try {
          if (a === 'img-now') { b.disabled = true; await saveLookImage({ ...currentLook(), name: 'my-look' }); b.disabled = false; return; }
          if (!look) return;
          if (a === 'wear') {
            const before = currentLook();
            S.outfit = merge(DEFAULT_STATE().outfit, clone(look.outfit));
            S.makeup = merge(DEFAULT_STATE().makeup, clone(look.makeup));
            if (look.avatar) S.avatar = merge(DEFAULT_STATE().avatar, clone(look.avatar));
            if (!modelItem()) S.avatar.model = 'doll';
            closeSheet(); flash(); changed(true);
            toast(`Wearing “${look.name}”`, { action: 'Undo', onAction: () => { Object.assign(S, before); changed(true); } });
          } else if (a === 'rename') {
            const meta = card.querySelector('.look-meta');
            meta.innerHTML = `<input class="look-input" maxlength="40" value="${esc(look.name)}" aria-label="Look name">`;
            const inp = meta.querySelector('input');
            inp.focus(); inp.select();
            let committed = false;
            const commit = async () => {
              if (committed) return;
              committed = true; inp.onblur = null;
              const v = inp.value.trim().slice(0, 40);
              if (v && v !== look.name) { look.name = v; try { await Store.updateLook(look); } catch (err) { toast(errMsg(err)); } }
              draw();
            };
            inp.onblur = commit; inp.onchange = commit;
            inp.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); commit(); } else if (ev.key === 'Escape') { ev.stopPropagation(); committed = true; draw(); } };
          } else if (a === 'img') { b.disabled = true; await saveLookImage(look); b.disabled = false; }
          else if (a === 'del') {
            card.querySelector('.look-acts').innerHTML = `<span class="confirm">Delete?</span><button type="button" class="mini" data-a="keep">Keep</button><button type="button" class="mini danger" data-a="really">Delete</button>`;
          } else if (a === 'keep') draw();
          else if (a === 'really') { await Store.deleteLook(look.id); LOOKS = LOOKS.filter(l => l.id !== look.id); updateLooksCount(); draw(); }
        } catch (err) { b.disabled = false; toast(errMsg(err)); }
      };
    });
  }

  /* ---------- settings & backup ---------- */
  const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  function openMenu() {
    openSheet('Closet settings', body => {
      const modeTxt = {
        cloud: 'Your closet is saved to your Claude account. Open this page on your phone or your computer and everything is there.',
        local: 'Your closet is saved in this browser on this device. Add the app to your home screen so the browser keeps it, and save a backup now and then.',
        memory: 'This browser is blocking storage (private browsing can do this), so anything you add disappears when you close the page.',
      }[Store.mode];
      body.innerHTML = `
        <section class="menu-sec"><div class="field-label">STORAGE</div><p>${modeTxt}</p><p class="dim">${ITEMS.length} photo piece${ITEMS.length === 1 ? '' : 's'} · ${LOOKS.length} saved look${LOOKS.length === 1 ? '' : 's'} · ${S.shades.length} custom color${S.shades.length === 1 ? '' : 's'}</p></section>
        <section class="menu-sec"><label class="toggle"><input type="checkbox" id="optStarter"${S.settings.starter ? ' checked' : ''}><span>Show the starter rack of built-in clothes</span></label></section>
        <section class="menu-sec"><div class="field-label">BACKUP</div><p>Save your whole closet (photos, looks and colors) as one file, or load a backup onto this device. Loading adds to what's here and deletes nothing.</p>
          <div class="btn-row"><button type="button" class="btn" data-a="export">Save backup</button><label class="btn">Load backup<input type="file" id="importFile" accept="application/json,.json" class="vh"></label></div><div id="importZone"></div></section>
        ${Store.mode === 'local' && !isStandalone() ? `<section class="menu-sec"><div class="field-label">INSTALL ON YOUR PHONE</div><p><b>iPhone:</b> tap Share, then <i>Add to Home Screen</i>.<br><b>Android:</b> open the browser menu and tap <i>Install app</i>.</p></section>` : ''}
        <section class="menu-sec"><div class="field-label">HELP</div><div class="btn-row"><button type="button" class="btn" data-a="tour">Replay the tour</button><button type="button" class="btn" data-a="resetdoll">Reset doll's look</button></div></section>`;
      $('#optStarter', body).addEventListener('change', e => { S.settings.starter = e.target.checked; renderDrawer(); scheduleSave(); });
      $('#importFile', body).addEventListener('change', async e => {
        const f = e.target.files[0]; e.target.value = '';
        if (!f) return;
        let data;
        try { data = JSON.parse(await f.text()); if (!data || data.app !== 'dressup26') throw new Error(); }
        catch (err) { return toast('That file isn’t a Dressup 26 backup.'); }
        const z = $('#importZone', body);
        z.innerHTML = `<div class="confirm-box"><p>Add ${(data.items || []).length} pieces, ${(data.looks || []).length} looks and ${((data.state || {}).shades || []).length} colors from this backup?</p><div class="btn-row"><button type="button" class="btn" data-a="imp-no">Cancel</button><button type="button" class="btn pink" data-a="imp-yes">Add them</button></div></div>`;
        z.onclick = async ev => {
          const b = ev.target.closest('[data-a]'); if (!b) return;
          if (b.dataset.a === 'imp-no') { z.innerHTML = ''; return; }
          b.disabled = true; b.textContent = 'Adding…';
          try { const n = await importBackup(data, (i, t) => { b.textContent = `Adding ${i} of ${t}…`; }); z.innerHTML = `<p class="dim">Added ${n} pieces.</p>`; renderAll(); }
          catch (err) { b.disabled = false; b.textContent = 'Add them'; toast(errMsg(err)); }
        };
      });
      body.onclick = async e => {
        const b = e.target.closest('button[data-a]'); if (!b) return;
        if (b.dataset.a === 'export') {
          b.disabled = true; b.textContent = 'Packing…';
          try { await exportBackup(); } catch (err) { toast(errMsg(err)); }
          b.disabled = false; b.textContent = 'Save backup';
        }
        if (b.dataset.a === 'tour') { closeSheet(); return startTour(); }
        if (b.dataset.a === 'resetdoll') {
          const before = clone(S.avatar);
          S.avatar = DEFAULT_STATE().avatar; changed(true);
          toast('Doll reset', { action: 'Undo', onAction: () => { S.avatar = before; changed(true); } });
        }
      };
    });
  }
  async function exportBackup() {
    const items = [];
    for (const it of ITEMS) {
      const b = await Store.blobFor(it.id);
      const { asset, vb, ...meta } = it;
      items.push({ ...meta, image: b ? await blobToDataURL(b) : await urlToDataURL(Store.imageURL(it.id)) });
    }
    const data = { app: 'dressup26', version: 1, exported: new Date().toISOString(), state: S, items, looks: LOOKS };
    await saveFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), `dressup26-backup-${new Date().toISOString().slice(0, 10)}.json`);
  }
  function dataURLToBlob(u) {
    const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(u || '');
    if (!m) throw new Error('A photo in the backup is damaged.');
    const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: m[1] });
  }
  async function importBackup(data, progress) {
    const map = new Map(), items = data.items || [];
    let n = 0;
    for (const raw of items) {
      progress(n + 1, items.length);
      if (!raw || !PHOTO_TYPES.includes(raw.cat) || !raw.image) continue;
      const blob = dataURLToBlob(raw.image);
      const meta = { cat: raw.cat, sub: raw.sub || null, name: String(raw.name || defaultName(raw.cat)).slice(0, 60), iw: +raw.iw || 400, ih: +raw.ih || 400, fit: raw.fit || defaultFit(raw.cat, raw.sub, +raw.iw || 400, +raw.ih || 400) };
      const it = await Store.addItem(meta, blob);
      ITEMS.unshift(it); map.set(raw.id, it.id); n++;
    }
    const shades = ((data.state || {}).shades || []).filter(s => s && s.id && /^#[0-9a-f]{6}$/i.test(s.color || '') && MK.some(m => m[0] === s.type));
    for (const s of shades) if (!S.shades.some(x => x.id === s.id)) S.shades.push({ id: s.id, type: s.type, name: String(s.name || 'Color').slice(0, 60), color: s.color, gloss: !!s.gloss, shimmer: !!s.shimmer });
    const remap = id => (id && id.startsWith('b-')) ? id : (map.get(id) || null);
    for (const l of data.looks || []) {
      if (!l || !l.outfit) continue;
      const outfit = {};
      for (const c of CLOTHING) outfit[c] = c === 'jewelry' ? (l.outfit.jewelry || []).map(remap).filter(Boolean) : remap(l.outfit[c]);
      const thumb = typeof l.thumb === 'string' && l.thumb.startsWith('data:image/') ? l.thumb : '';
      const avatar = l.avatar ? { ...l.avatar, model: l.avatar.model && l.avatar.model !== 'doll' ? (map.get(l.avatar.model) || 'doll') : 'doll' } : clone(S.avatar);
      const rec = await Store.addLook({ name: String(l.name || 'Look').slice(0, 60), outfit, makeup: l.makeup || {}, avatar, thumb });
      LOOKS.unshift(rec);
    }
    scheduleSave(); updateLooksCount();
    return n;
  }

  /* ---------- events ---------- */
  catsEl.addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) setCat(b.dataset.cat); });
  drawerIn.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.wear) return toggleWear(b.dataset.wear);
    if (b.dataset.edit) return openItem(b.dataset.edit);
    if (b.dataset.add) return openAdd(b.dataset.add);
    if (b.dataset.none) { const c = b.dataset.none; S.outfit[c] = c === 'jewelry' ? [] : null; return changed(); }
    if (b.dataset.mk) { ui.mk = b.dataset.mk; renderDrawer(); return updateLabel(); }
    if (b.dataset.shade !== undefined) { const v = b.dataset.shade || null; S.makeup[ui.mk] = S.makeup[ui.mk] === v ? null : v; return changed(true); }
    if (b.dataset.delshade) { const id = b.dataset.delshade; S.shades = S.shades.filter(s => s.id !== id); for (const [t] of MK) if (S.makeup[t] === id) S.makeup[t] = null; return changed(true); }
    if (b.dataset.model) { S.avatar.model = b.dataset.model; return changed(true); }
    if (b.dataset.av) { const k = b.dataset.av; S.avatar[k] = k === 'skin' ? +b.dataset.v : b.dataset.v; if (k === 'hair') S.outfit.hair = null; return changed(true); }
    if (b.dataset.layer) { S.outfit[b.dataset.layer] = b.dataset.v === '1'; return changed(true); }
    if (b.dataset.arms !== undefined) { const it = fitItem(); if (it) { it.fit.arms = b.dataset.arms === '1'; $$('#fArms button').forEach(x => x.classList.toggle('on', x === b)); renderStage(); } return; }
    if (b.dataset.flip) { const it = fitItem(); if (it) { it.fit.flip = !it.fit.flip; renderStage(); } return; }
    if (b.dataset.z !== undefined) { const it = fitItem(); if (it) { it.fit.z = +b.dataset.z; $$('#fLayer button').forEach(x => x.classList.toggle('on', x === b)); renderStage(); } return; }
  });
  $('#fitBar').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'), it = fitItem();
    if (!b || !it) return;
    if (b.dataset.f === 'reset') { it.fit = defaultFit(it.cat, it.sub, it.iw, it.ih); renderStage(); renderFitPanel(); applyVB(true); }
    if (b.dataset.f === 'cancel') cancelFit();
    if (b.dataset.f === 'save') { endFit(true); toast('Fit saved'); }
  });
  stageEl.addEventListener('click', e => {
    if (ui.fitting) return;
    const g = e.target.closest('[data-cat]');
    if (g && g.dataset.cat !== ui.cat) setCat(g.dataset.cat);
  });
  $('#prevBtn').addEventListener('click', () => cycle(-1));
  $('#nextBtn').addEventListener('click', () => cycle(1));
  $('#zoomBtn').addEventListener('click', () => { const zoomed = wantVB() !== FULL; if (ui.fitting) return; ui.zoom = !zoomed; applyVB(true); });
  $('#shuffleBtn').addEventListener('click', shuffle);
  $('#clearBtn').addEventListener('click', undress);
  $('#saveLookBtn').addEventListener('click', saveLook);
  $('#btnLooks').addEventListener('click', openLooks);
  $('#btnAdd').addEventListener('click', () => openAdd(ui.cat === 'body' ? 'model' : PHOTO_TYPES.includes(ui.cat) || ui.cat === 'makeup' ? ui.cat : 'tops'));
  $('#btnMenu').addEventListener('click', openMenu);
  document.addEventListener('keydown', e => {
    if (tourI >= 0) {
      if (e.key === 'Escape') endTour();
      else if (e.key === 'ArrowRight') tourStep(1);
      else if (e.key === 'ArrowLeft') tourStep(-1);
      return;
    }
    if (e.key === 'Escape') { if (e.target.closest && e.target.closest('input')) return; if (!$('#editor').hidden) return; if (!$('#sheet').hidden) return closeSheet(); if (ui.fitting) return cancelFit(); }
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    if (!$('#sheet').hidden || !$('#editor').hidden) return;
    if (e.key === 'ArrowLeft') cycle(-1);
    if (e.key === 'ArrowRight') cycle(1);
  });

  /* ---------- first-time tour ---------- */
  const TOUR = [
    { title: 'Welcome to Dressup 26', text: 'This is your closet computer. Dress the doll from the starter rack, then fill the closet with photos of your own clothes.', next: 'Show me around' },
    { target: '#screen', title: 'Your doll', text: 'Tap anything the doll is wearing to jump to it. The arrows flip through pieces one at a time, and the magnifier zooms in on the face.' },
    { target: '#cats', title: 'Closet sections', text: 'Tops, shoes, hair, makeup and more. Slide the strip sideways to see them all. <b>BODY</b> changes the doll, or swaps it for a full-length photo of you.' },
    { target: '.drawer', title: 'Try things on', text: 'Tap a piece to put it on and tap it again to take it off. The yellow star marks what\'s on now. Tops and shoes have a <b>LAYER</b> switch for tucking in and boots over pants.' },
    { target: '#btnAdd', title: 'Add your own clothes', text: 'Choose photos from your library. Each piece is cut out from its background and hung in your closet. Tap the pencil on a piece to fit it to the doll.' },
    { target: '.chin-set.dress', title: 'Make looks', text: '<b>AUTO DRESS</b> picks a surprise outfit. <b>SAVE LOOK</b> keeps the one you made, and <b>LOOKS</b> holds them all.' },
    { title: 'You\'re all set', text: 'Everything you change saves by itself. You can replay this tour from the <b>⋯</b> menu.', next: 'Start dressing' },
  ];
  let tourI = -1;
  function startTour() {
    if (ui.fitting) cancelFit();
    tourI = 0;
    $('#tour').hidden = false;
    showTour();
  }
  function endTour() {
    $('#tour').hidden = true;
    tourI = -1;
    if (!S.settings.tour) { S.settings.tour = true; scheduleSave(); }
  }
  function tourStep(d) {
    const n = tourI + d;
    if (n < 0) return;
    if (n >= TOUR.length) return endTour();
    tourI = n; showTour();
  }
  function showTour() {
    const st = TOUR[tourI], card = $('#tourCard');
    card.innerHTML = `<div class="tour-top"><span class="px tour-step">${tourI + 1} / ${TOUR.length}</span>${tourI < TOUR.length - 1 ? '<button type="button" class="tour-skip" data-t="skip">Skip tour</button>' : ''}</div>
      ${st.target ? '' : `<div class="done-star">${ICON.star}</div>`}
      <h3 id="tourTitle">${esc(st.title)}</h3><p>${st.text}</p>
      <div class="tour-acts">${tourI > 0 ? '<button type="button" class="btn" data-t="back">Back</button>' : '<span></span>'}<button type="button" class="btn pink" data-t="next">${esc(st.next || 'Next')}</button></div>`;
    placeTour();
    const nb = $('[data-t="next"]', card); if (nb) nb.focus({ preventScroll: true });
  }
  function placeTour() {
    if (tourI < 0) return;
    const st = TOUR[tourI], hole = $('#tourHole'), card = $('#tourCard');
    const el = st.target && $(st.target);
    card.style.top = ''; card.style.bottom = ''; card.style.left = ''; card.style.right = ''; card.style.width = ''; card.classList.remove('mid');
    if (!el) { hole.classList.add('none'); card.classList.add('mid'); return; }
    if (el.scrollIntoView && st.target === '.chin-set.dress') el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect(), pad = 6, vh = window.innerHeight;
    hole.classList.remove('none');
    Object.assign(hole.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
    const ch = card.offsetHeight, below = r.bottom + pad + 12, above = r.top - pad - 12;
    const vw = window.innerWidth, cw = Math.min(380, vw - 32);
    const side = x => { card.style.width = cw + 'px'; card.style.left = x + 'px'; card.style.right = 'auto'; card.style.top = Math.max(16, Math.min(vh - card.offsetHeight - 16, r.top + r.height / 2 - card.offsetHeight / 2)) + 'px'; };
    if (vh - below >= ch + 10) card.style.top = below + 'px';
    else if (above >= ch + 10) card.style.top = (above - ch) + 'px';
    else if (r.left >= cw + 36) side(r.left - cw - 20);
    else if (vw - r.right >= cw + 36) side(r.right + 20);
    else card.style.bottom = 'calc(env(safe-area-inset-bottom, 0px) + 14px)';
  }
  $('#tour').addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    if (b.dataset.t === 'skip') endTour();
    else tourStep(b.dataset.t === 'back' ? -1 : 1);
  });
  window.addEventListener('resize', placeTour);

  /* ---------- boot ---------- */
  function renderAll() { renderCats(); renderDrawer(); renderStage(); updateLooksCount(); applyVB(false); }
  function registerSW() {
    try {
      if ('serviceWorker' in navigator && !window.claude && /^https?:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && document.querySelector('link[rel="manifest"]')) navigator.serviceWorker.register('sw.js').catch(() => { });
    } catch (e) { }
  }
  async function boot() {
    $('#defs').insertAdjacentHTML('afterbegin', `<defs>${ART.DEFS}</defs>`);
    document.body.style.setProperty('--leo-img', `url("data:image/svg+xml,${encodeURIComponent(ART.leoSVG())}")`);
    document.body.classList.add('leo');
    renderAll();
    setStatus('loading');
    const mode = await Store.init();
    try {
      const data = await Store.loadAll();
      if (data.state) S = merge(DEFAULT_STATE(), data.state);
      ITEMS = data.items || [];
      LOOKS = data.looks || [];
      ui.ready = true;
      setStatus(mode === 'memory' ? 'memory' : 'saved');
      if (mode === 'memory') toast('This browser is blocking storage, so changes won’t be kept after you close the page.', { ms: 6000 });
    } catch (e) {
      setStatus('error');
      toast((e && e.message) || 'Could not load your closet. Reload to try again.', { ms: 7000 });
    }
    try { const c = localStorage.getItem('dressup26.cat'); if (c && CATS.some(x => x.id === c)) ui.cat = c; } catch (e) { }
    renderAll();
    registerSW();
    if (ui.ready && !S.settings.tour) setTimeout(startTour, 350);
  }

  window.__dressup = { get state() { return S; }, get items() { return ITEMS; }, startQueue: files => { openAdd(ui.cat); return startQueue(files); }, openItem, startFit, defaultFit };
  boot();
})();
