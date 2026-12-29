/*
 * x/a11y.js - Accessibility Center engine. Visual assists (colour-vision filters, pipe outlines, high contrast, large text, reduced motion)
 * are applied here; input and feedback assists are the base game's own settings (hold to flap, flap cooldown, slow motion, auto-pause, spoken
 * score), bundled into one-tap profiles. A WCAG contrast checker measures the colours of the Extras screens so they stay readable.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;
  X.Store.define('a11y', { version: 1, def: { cvd: 'none', outline: false, contrast: false, largeText: false, reduceMotion: false, followOs: true, profile: 'none' } });

  /* colour-vision assists: 5x4 colour matrices applied as an SVG filter on the game canvas */
  var CVD = {
    none: { name: 'Off', m: null },
    protan: { name: 'Red-weak assist', m: '0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0' },
    deutan: { name: 'Green-weak assist', m: '0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0' },
    tritan: { name: 'Blue-weak assist', m: '0.95 0.05 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0' },
    gray: { name: 'Greyscale', m: '0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0' },
    boost: { name: 'Strong colours', m: '1.4 -0.2 -0.2 0 0  -0.2 1.4 -0.2 0 0  -0.2 -0.2 1.4 0 0  0 0 0 1 0' }
  };
  /* base-game settings a profile may set: key -> [min,max] or boolean */
  var BASE = { holdFlap: 'b', holdFlapRate: [1, 12], flapCooldown: [0, 400], timeScale: [0.4, 1], autoPause: 'b', speakScore: 'b', reduceMotion: 'b', hapticScale: [0, 3], showHitboxes: 'b' };
  var PROFILES = [
    { id: 'low-vision', name: 'Low vision', desc: 'Pipe outlines, high contrast, large text and spoken score.', x: { outline: true, contrast: true, largeText: true }, b: { speakScore: true } },
    { id: 'colour', name: 'Colour-vision support', desc: 'Pipe outlines and a colour-vision filter (change it in the Visual tab).', x: { outline: true, cvd: 'deutan' }, b: {} },
    { id: 'motor', name: 'Easier input', desc: 'Hold to flap, a short flap cooldown and slightly slower game.', x: {}, b: { holdFlap: true, holdFlapRate: 4, flapCooldown: 120, timeScale: 0.85, autoPause: true } },
    { id: 'calm', name: 'Calm visuals', desc: 'Reduced motion and no flashes.', x: { reduceMotion: true }, b: { reduceMotion: true } },
    { id: 'reset', name: 'Defaults', desc: 'Turns all assists off.', x: { cvd: 'none', outline: false, contrast: false, largeText: false, reduceMotion: false }, b: { holdFlap: false, flapCooldown: 0, timeScale: 1, speakScore: false, reduceMotion: false } }
  ];

  /* WCAG 2 relative luminance and contrast ratio */
  function lum(hex) { var n = parseInt(hex.replace('#', ''), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function ratio(a, b) { var l1 = lum(a), l2 = lum(b), hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); }
  /* colour pairs used by the Extras screens (text, background) with the least contrast we accept */
  var PAIRS = [['Body text on cards', '#e8eefc', '#182134', 4.5], ['Body text on background', '#e8eefc', '#0d1321', 4.5], ['Muted text on cards', '#8aa0c8', '#182134', 4.5], ['Accent on background', '#ffd23f', '#0d1321', 4.5], ['Button text on accent', '#0d1321', '#ffd23f', 4.5], ['Error text on cards', '#ff6b5e', '#182134', 4.5], ['Success text on cards', '#6fe39a', '#182134', 4.5],
    ['High-contrast muted text', '#c8d6f0', '#0a0f1c', 7], ['High-contrast border on card', '#8aa0c8', '#0a0f1c', 3]];

  var A = X.A11y = X.A11y || {};
  Object.assign(A, {
    CVD: CVD, BASE: BASE, PROFILES: PROFILES, PAIRS: PAIRS, lum: lum, ratio: ratio,
    config: function () { return X.Store.get('a11y'); },
    set: function (p) {
      X.Store.update('a11y', function (c) {
        if (p.cvd !== undefined && CVD[p.cvd]) c.cvd = p.cvd; ['outline', 'contrast', 'largeText', 'reduceMotion', 'followOs'].forEach(function (k) { if (p[k] !== undefined) c[k] = !!p[k]; }); if (p.profile !== undefined) c.profile = String(p.profile).slice(0, 20); return c;
      }); A.applyAll(); X.Bus.emit('a11y:change');
    },
    osPrefers: function () { try { return { reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches, contrast: window.matchMedia('(prefers-contrast: more)').matches }; } catch (e) { return { reduceMotion: false, contrast: false }; } },
    /* is motion reduced right now (own switch, the base setting, or the device preference when following it) */
    motionReduced: function () { var c = A.config(); return c.reduceMotion || !!FB.Settings.values.reduceMotion || (c.followOs && A.osPrefers().reduceMotion); },
    /* write a base setting only if it is a known assist key with a valid value */
    setBase: function (k, v) { var t = BASE[k]; if (!t) return false; if (t === 'b') { if (typeof v !== 'boolean') return false; } else { v = Number(v); if (!isFinite(v)) return false; v = U.clamp(v, t[0], t[1]); } FB.Settings.set(k, v); return true; },
    applyProfile: function (id) {
      var p = PROFILES.filter(function (x) { return x.id === id; })[0]; if (!p) return false; Object.keys(p.b).forEach(function (k) { A.setBase(k, p.b[k]); }); A.set(Object.assign({}, p.x, { profile: id })); return true;
    },
    matchDevice: function () { var o = A.osPrefers(); A.set({ reduceMotion: o.reduceMotion, contrast: o.contrast, followOs: true }); if (o.reduceMotion) A.setBase('reduceMotion', true); return o; },
    filterId: function (cvd) { return CVD[cvd] && CVD[cvd].m ? 'fbx-cvd-' + cvd : ''; },
    /* classes on <html> for the Extras UI and a colour filter on the game canvas */
    applyAll: function () {
      var c = A.config(), root = document.documentElement, mr = A.motionReduced(), hc = c.contrast || (c.followOs && A.osPrefers().contrast);
      root.classList.toggle('a11y-high-contrast', !!hc); root.classList.toggle('a11y-large-text', !!c.largeText); root.classList.toggle('a11y-reduce-motion', !!mr);
      var svg = document.getElementById('fbx-cvd-defs');
      if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'fbx-cvd-defs'; svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute'; svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = '<defs>' + Object.keys(CVD).filter(function (k) { return CVD[k].m; }).map(function (k) { return '<filter id="fbx-cvd-' + k + '" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="' + CVD[k].m + '"/></filter>'; }).join('') + '</defs>'; document.body.appendChild(svg); }
      var cv = document.getElementById('game'), f = A.filterId(c.cvd); if (cv) cv.style.filter = f ? 'url(#' + f + ')' : '';
    },
    contrastReport: function () { return PAIRS.map(function (p) { var r = ratio(p[1], p[2]); return { name: p[0], fg: p[1], bg: p[2], ratio: r, min: p[3], pass: r >= p[3] }; }); }
  });

  /* bright outline around every pipe for people who lose pipe edges against the background */
  X.Hooks.on('drawWorld', function (g, ctx) {
    if (!A.config().outline || g.gameState === 'HOME') return; var pw = g.S.pipeWidth, sc = g.scale || 1;
    ctx.lineWidth = Math.max(2, 2.2 * sc); g.pipes.forEach(function (pipe) {
      if (pipe.x > g.screenWidth + 10 || pipe.x + pipe.width < -10) return;
      [pipe.getTopHeadRect(pw), pipe.getTopBodyRect(pw), pipe.getBottomHeadRect(g.pipeGap, pw), pipe.getBottomBodyRect(g.pipeGap, pw)].forEach(function (r) { var w = r.right - r.left, h = r.bottom - r.top; if (w <= 0 || h <= 0) return; ctx.strokeStyle = '#000'; ctx.strokeRect(r.left - 1, r.top - 1, w + 2, h + 2); ctx.strokeStyle = '#fff3a0'; ctx.strokeRect(r.left + 1, r.top + 1, w - 2, h - 2); });
    });
  });
  /* the card for each pipe pair also gets a bracket around the gap so the opening is easy to find */
  X.Hooks.on('drawWorld', function (g, ctx) {
    if (!A.config().outline || g.gameState === 'HOME') return; var pw = g.S.pipeWidth, sc = g.scale || 1, near = null;
    g.pipes.forEach(function (pipe) { if (pipe.x + pipe.width > g.birdX - 4 && (!near || pipe.x < near.x)) near = pipe; }); if (!near) return;
    var top = near.getTopBodyRect(pw), bot = near.getBottomBodyRect(g.pipeGap, pw), x = near.x, y0 = top.bottom, y1 = bot.top; ctx.strokeStyle = '#7dff9b'; ctx.lineWidth = Math.max(2, 2.5 * sc); ctx.setLineDash([6 * sc, 5 * sc]); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.moveTo(x + near.width, y0); ctx.lineTo(x + near.width, y1); ctx.stroke(); ctx.setLineDash([]);
  });

  FB.Settings && X.Bus.on('boot', function () { A.applyAll(); });
  try { window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', function () { A.applyAll(); }); } catch (e) { /* older browsers */ }

  X.Test.suite('a11y', function (t) {
    t.test('contrast maths matches known WCAG values', function (a) { a.near(ratio('#000000', '#ffffff'), 21, 1e-6); a.near(ratio('#ffffff', '#ffffff'), 1, 1e-9); a.near(ratio('#777777', '#ffffff'), 4.48, 0.02); a.near(ratio('#767676', '#ffffff'), 4.54, 0.02); });
    t.test('every colour pair of the Extras screens meets its minimum ratio', function (a) { A.contrastReport().forEach(function (r) { a.ok(r.pass, r.name + ' is ' + r.ratio.toFixed(2) + ', needs ' + r.min); }); });
    t.test('profiles only reference known assist keys with valid values', function (a) { PROFILES.forEach(function (p) { Object.keys(p.b).forEach(function (k) { a.ok(BASE[k], p.id + '.' + k); var t2 = BASE[k]; if (t2 === 'b') a.eq(typeof p.b[k], 'boolean'); else a.ok(p.b[k] >= t2[0] && p.b[k] <= t2[1]); }); Object.keys(p.x).forEach(function (k) { a.ok(['cvd', 'outline', 'contrast', 'largeText', 'reduceMotion'].indexOf(k) >= 0, k); }); }); });
    t.test('setBase rejects unknown keys and clamps numbers', function (a) { var keep = FB.Settings.values.timeScale; a.eq(A.setBase('gravity', 3), false); a.eq(A.setBase('holdFlap', 'yes'), false); a.ok(A.setBase('timeScale', 0.01)); a.eq(FB.Settings.values.timeScale, 0.4); a.eq(A.setBase('timeScale', 'x'), false); FB.Settings.set('timeScale', keep); });
    t.test('settings apply classes and the colour filter, and revert', function (a) {
      var keep = A.config(); A.set({ contrast: true, largeText: true, cvd: 'deutan', followOs: false }); var h = document.documentElement; a.ok(h.classList.contains('a11y-high-contrast') && h.classList.contains('a11y-large-text')); var cv = document.getElementById('game'); a.ok(cv.style.filter.indexOf('fbx-cvd-deutan') >= 0); a.ok(document.getElementById('fbx-cvd-deutan'));
      A.set({ contrast: false, largeText: false, cvd: 'none' }); a.eq(cv.style.filter, ''); a.eq(h.classList.contains('a11y-large-text'), false); a.eq(A.set({ cvd: 'bogus' }) || A.config().cvd, 'none'); X.Store.set('a11y', keep); A.applyAll();
    });
    t.test('applyProfile sets both the extras and the base settings', function (a) {
      var keepC = A.config(), keepB = { holdFlap: FB.Settings.values.holdFlap, flapCooldown: FB.Settings.values.flapCooldown, timeScale: FB.Settings.values.timeScale, autoPause: FB.Settings.values.autoPause };
      a.ok(A.applyProfile('motor')); a.eq(FB.Settings.values.holdFlap, true); a.eq(FB.Settings.values.timeScale, 0.85); a.eq(A.config().profile, 'motor'); a.eq(A.applyProfile('nope'), false); Object.keys(keepB).forEach(function (k) { FB.Settings.set(k, keepB[k]); }); X.Store.set('a11y', keepC); A.applyAll();
    });
  });
})(window.FB);
