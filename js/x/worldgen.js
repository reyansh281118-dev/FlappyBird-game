/*
 * x/worldgen.js - procedural world generator: seeded, endless, difficulty-aware and always passable.
 *   X.World.generate({seed, biome, difficulty, length, start}) -> [{frac, kind, move}]   (frac 0..1 = gap height)
 *   The layout provider 'world' (X.Hooks.layout) evaluates the same function by pipe index, so a seed always gives the same course.
 * Passability: between two neighbouring gaps the bird has time T = spacing / speed. The largest vertical change a human can make in T is
 * measured with X.Physics.simulate (flap spam for climbing, free fall for descending); every step is capped to a safety share of that.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  X.Store.define('world', { version: 1, def: { seed: 'sunrise', biome: 'meadow', difficulty: 0.35, endless: true, length: 40, history: [], transitions: true } });

  var biomes = {}, biomeOrder = [];
  function biome(id, name, desc, o) { biomes[id] = Object.assign({ id: id, name: name, desc: desc, envTime: 1, weather: 0, weatherAmount: 1, backdrop: 0, pipeColor: 0, deco: [], tint: '#ffffff', sky: '#87ceeb', ground: '#6bbf59', speed: 1, moving: 0 }, o); if (biomeOrder.indexOf(id) < 0) biomeOrder.push(id); }
  biome('meadow', 'Meadow', 'Gentle green hills and soft clouds.', { envTime: 1, backdrop: 3, deco: ['hills', 'clouds', 'trees'], tint: '#9be37a' });
  biome('desert', 'Desert', 'Warm dunes, cacti and a low sun.', { envTime: 2, backdrop: 1, pipeColor: 1, deco: ['dunes', 'cacti', 'clouds'], tint: '#e0a23c', sky: '#f2c078' });
  biome('arctic', 'Arctic', 'Snowfall over icy ridges.', { envTime: 1, weather: 2, backdrop: 2, pipeColor: 2, deco: ['ridges', 'clouds'], tint: '#bfe6ff', sky: '#cfe9f7' });
  biome('forest', 'Forest', 'Dense pines and drifting mist.', { envTime: 5, backdrop: 3, pipeColor: 0, deco: ['pines', 'hills'], tint: '#3fa34d', sky: '#9ec9a0' });
  biome('candy', 'Candy Hills', 'Pastel pink sweets under a bright sky.', { envTime: 1, backdrop: 4, pipeColor: 3, deco: ['lollipops', 'clouds'], tint: '#ff9cc8', sky: '#ffd6ec' });
  biome('volcano', 'Volcano', 'Ash, embers and moving pipes.', { envTime: 2, weather: 4, backdrop: 1, pipeColor: 1, deco: ['peaks', 'embers'], tint: '#ff6f3c', sky: '#c9573a', moving: 1, speed: 1.05 });
  biome('deepsea', 'Deep Sea', 'Dim water with drifting fish.', { envTime: 3, backdrop: 2, pipeColor: 2, deco: ['bubbles', 'fish'], tint: '#2f7fb8', sky: '#14406b' });
  biome('clouds', 'Cloud Realm', 'High above the weather, soft and bright.', { envTime: 5, backdrop: 0, deco: ['clouds', 'ruins'], tint: '#ffffff', sky: '#bfe0ff' });
  biome('swamp', 'Night Swamp', 'A quiet night with fireflies and mist.', { envTime: 3, weather: 4, backdrop: 3, deco: ['reeds', 'stars', 'fireflies'], tint: '#335c4a', sky: '#14233a' });

  /* ---------------------------------------------------------- course maths */
  function hashStr(s) { return U.hash(String(s)); }
  var PATTERNS = ['wave', 'stairs', 'zigzag', 'tunnel', 'walk', 'rest'];

  /* vertical change (in px) a player can safely make between two neighbouring gaps */
  function reachable(spacingTime) {
    var phys = X.Physics, live = window.game, base = live && live.baseGravityPerSec ? { g: live.baseGravityPerSec, v: Math.abs(live.baseFlapVelocityPerSec) } : { g: 1500, v: 450 };
    var p = phys ? phys.active() : { gravityScale: 1, flapScale: 1, gravityMode: 'constant', airDragLinear: 0, airDragQuadratic: 0, gustStrength: 0, gustPeriod: 4, turbulence: 0, thermals: 0, modeAmp: 0, modePeriod: 5 };
    var flaps = []; for (var t = 0; t < spacingTime; t += 0.32) flaps.push(t);
    var up, down;
    if (phys) {
      up = 300 - phys.simulate(p, { base: base, flaps: flaps, y0: 300, seconds: spacingTime, floor: 9999, ceiling: -9999, dt: 1 / 120 }).y.slice(-1)[0];
      down = phys.simulate(p, { base: base, y0: 0, seconds: spacingTime, floor: 9999, ceiling: -9999, dt: 1 / 120 }).y.slice(-1)[0];
    } else { up = Math.max(0, base.v * 0.32 * flaps.length * 0.55); down = 0.5 * base.g * spacingTime * spacingTime; }
    return { up: Math.max(0, up), down: Math.max(0, down) };
  }

  /* convert a px safety cap to a fraction of the gap travel range for the current game geometry */
  function geometry() {
    var g = window.game, T = 1.6, range = 300;
    if (g && g.pipeSpeedPerSec > 0 && g.pipeSpacing) {
      T = g.pipeSpacing / g.pipeSpeedPerSec;
      var playH = g.groundTopY() - g.systemBarTop; range = Math.max(40, playH - g.pipeGap - 2 * Math.trunc(playH * 0.06));
    }
    return { T: T, range: range };
  }

  var cache = {};
  /*
   * Sequential generator, memoised per configuration: value k depends only on (seed, biome, difficulty, k) and on the capped previous value,
   * so any pipe index always yields the same gap, independent of the frame rate or of how often the layout is queried.
   */
  function course(cfg, upTo) {
    var key = [cfg.seed, cfg.biome, Math.round(cfg.difficulty * 100), cfg.maxStep.toFixed(3)].join('|');
    var c = cache[key]; if (!c) { c = cache[key] = { list: [], rng: X.rng(hashStr(cfg.seed) ^ hashStr(cfg.biome)), prev: 0.5, seg: -1, pat: 'rest', phase: 0, base: 0.5, amp: 0.2, dir: 1 }; if (Object.keys(cache).length > 12) delete cache[Object.keys(cache)[0]]; }
    var b = biomes[cfg.biome] || biomes.meadow, d = U.clamp(cfg.difficulty, 0, 1);
    while (c.list.length <= upTo) {
      var k = c.list.length, segLen = 9, seg = Math.floor(k / segLen), local = k % segLen, r = c.rng, tgt;
      if (seg !== c.seg) {                                     // new segment: choose pattern with a difficulty-weighted lottery
        c.seg = seg; c.phase = r.range(0, 6.28); c.base = r.range(0.3, 0.7); c.amp = r.range(0.12, 0.28) * (0.7 + d * 0.6); c.dir = r.chance(0.5) ? 1 : -1;
        var wRest = Math.max(0.15, 1 - d * 0.9);
        c.pat = seg === 0 ? 'rest' : r.weighted(PATTERNS, function (p) { return p === 'rest' ? wRest : p === 'zigzag' || p === 'stairs' ? 0.6 + d : 1; });
        if (b.id === 'volcano' && c.pat === 'rest') c.pat = 'wave';
      }
      switch (c.pat) {
        case 'wave': tgt = c.base + c.amp * Math.sin(c.phase + local * 0.8); break;
        case 'stairs': tgt = c.base + c.dir * c.amp * ((local % 5) - 2) * 0.5; break;
        case 'zigzag': tgt = c.base + c.amp * (local % 2 ? 1 : -1) * 0.9; break;
        case 'tunnel': tgt = c.base + c.amp * 0.15 * Math.sin(local * 2.1); break;
        case 'walk': tgt = c.prev + r.range(-1, 1) * c.amp * 1.1; break;
        default: tgt = 0.5 + r.range(-0.08, 0.08);
      }
      tgt = U.clamp(tgt, 0.06, 0.94);
      var ramp = U.lerp(0.4, 1, Math.min(1, k / 50)), cap = cfg.maxStep * ramp;            // early pipes are always gentler
      var v = k === 0 ? 0.5 : U.clamp(tgt, c.prev - cap, c.prev + cap);
      c.prev = v; c.list.push({ frac: v, kind: c.pat, move: b.moving ? d * 0.8 : d > 0.7 ? 0.3 : 0 });
    }
    return c.list;
  }

  /* safety share of the reachable distance: shrinks with difficulty (higher difficulty = closer to the limit) */
  function stepCap(difficulty) {
    var geo = geometry(), r = reachable(geo.T), px = Math.min(r.up, r.down), share = U.lerp(0.55, 0.85, U.clamp(difficulty, 0, 1));
    return { maxStep: U.clamp(px * share / geo.range, 0.04, 0.6), T: geo.T, range: geo.range, upPx: r.up, downPx: r.down, share: share };
  }

  var World = X.World = {
    biomeList: biomeOrder,
    registerBiome: function (def) {
      if (!def || !/^[a-z0-9_-]{1,30}$/.test(def.id || '')) return null;
      biome(def.id, U.sanitizeText(def.name || def.id, 24), U.sanitizeText(def.desc || '', 80), {
        envTime: U.clamp(U.int(def.envTime, 1), 0, 5), weather: U.clamp(U.int(def.weather, 0), 0, 4), weatherAmount: U.clamp(U.num(def.weatherAmount, 1), 0, 2), backdrop: U.clamp(U.int(def.backdrop, 0), 0, 5), pipeColor: U.clamp(U.int(def.pipeColor, 0), 0, 3),
        deco: (Array.isArray(def.deco) ? def.deco : []).filter(function (d) { return DECO[d]; }).slice(0, 4), tint: /^#[0-9a-f]{6}$/i.test(def.tint) ? def.tint : '#ffffff', sky: /^#[0-9a-f]{6}$/i.test(def.sky) ? def.sky : '#87ceeb', speed: U.clamp(U.num(def.speed, 1), 0.7, 1.4), moving: def.moving ? 1 : 0 });
      X.Bus.emit('world:biomes'); return biomes[def.id];
    },
    unregisterBiome: function (id) { if (['meadow', 'desert', 'arctic', 'forest', 'candy', 'volcano', 'deepsea', 'clouds', 'swamp'].indexOf(id) >= 0) return; delete biomes[id]; biomeOrder = World.biomeList = biomeOrder.filter(function (b) { return b !== id; }); X.Bus.emit('world:biomes'); },
    biomes: function () { return biomeOrder.map(function (id) { return biomes[id]; }); },
    biome: function (id) { return biomes[id] || biomes.meadow; },
    config: function () { return X.Store.get('world'); },
    setConfig: function (patch) {
      X.Store.update('world', function (c) {
        if (patch.seed !== undefined) c.seed = U.sanitizeText(patch.seed, 24) || 'sunrise'; if (patch.biome && biomes[patch.biome]) c.biome = patch.biome;
        if (patch.difficulty !== undefined) c.difficulty = U.clamp(U.num(patch.difficulty, 0.35), 0, 1); if (patch.endless !== undefined) c.endless = !!patch.endless;
        if (patch.length !== undefined) c.length = U.clamp(U.int(patch.length, 40), 10, 200); if (patch.transitions !== undefined) c.transitions = !!patch.transitions; return c;
      }); X.Bus.emit('world:config', World.config());
    },
    randomSeed: function () { var w = ['amber', 'birch', 'cedar', 'delta', 'ember', 'fjord', 'gale', 'harbor', 'iris', 'jade', 'koi', 'lumen', 'mesa', 'nova', 'opal', 'pine']; var r = X.rng(Date.now() & 0xffffff); return r.pick(w) + '-' + r.int(10, 99) + r.pick(w).charAt(0); },
    seedFromText: hashStr,
    shareCode: function (cfg) { cfg = cfg || World.config(); return 'FBW1-' + [cfg.biome, Math.round(cfg.difficulty * 100), cfg.endless ? 'E' : cfg.length, encodeURIComponent(cfg.seed)].join('.'); },
    parseCode: function (txt) {
      var m = /^FBW1-([a-z0-9_-]{1,30})\.(\d{1,3})\.(E|\d{1,3})\.([^\s]{1,60})$/.exec(String(txt || '').trim()); if (!m || !biomes[m[1]]) return null;
      var seed; try { seed = decodeURIComponent(m[4]); } catch (e) { return null; }
      return { biome: m[1], difficulty: U.clamp(+m[2] / 100, 0, 1), endless: m[3] === 'E', length: m[3] === 'E' ? 40 : U.clamp(+m[3], 10, 200), seed: U.sanitizeText(seed, 24) };
    },
    stepCap: stepCap,
    /* the gap list of a course: array of {frac, kind, move} (finite view of the endless generator) */
    generate: function (o) {
      o = Object.assign({}, World.config(), o || {}); var cap = stepCap(o.difficulty), start = o.start | 0, n = U.clamp(U.int(o.length, 40), 1, 400);
      var list = course({ seed: o.seed, biome: o.biome, difficulty: o.difficulty, maxStep: cap.maxStep }, start + n);
      return list.slice(start, start + n).map(function (e, i) { return { index: start + i, frac: e.frac, kind: e.kind, move: e.move }; });
    },
    /* proof of passability for a generated list: largest step vs the cap */
    analyse: function (list, cap) {
      var steps = [], i; for (i = 1; i < list.length; i++) steps.push(Math.abs(list[i].frac - list[i - 1].frac));
      var max = steps.length ? Math.max.apply(null, steps) : 0, avg = U.mean(steps);
      return { count: list.length, maxStep: max, avgStep: avg, cap: cap.maxStep, minMargin: cap.maxStep - max, passable: max <= cap.maxStep + 1e-9, steps: steps };
    },
    play: function (o) {
      var c = Object.assign({}, World.config(), o || {}); X.Store.update('world', function (w) { w.history = [{ seed: c.seed, biome: c.biome, at: Date.now() }].concat(w.history.filter(function (h) { return h.seed !== c.seed || h.biome !== c.biome; })).slice(0, 8); return w; });
      X.Session.play('worldgen', { seed: c.seed, biome: c.biome, difficulty: c.difficulty, endless: c.endless, length: c.length, transitions: c.transitions });
    },
    decorations: function () { return Object.keys(DECO); }
  };

  /* layout provider: index -> gap height */
  X.Hooks.layout('world', function (g, index, cfg) {
    if (!cfg) return null; var cap = stepCap(cfg.difficulty), i = Math.max(0, index - 1);
    if (!cfg.endless && cfg.length && i >= cfg.length) i = cfg.length - 1 - ((i - cfg.length) % 5);               // finite course: repeat the last easy tail
    return course({ seed: cfg.seed, biome: cfg.biome, difficulty: cfg.difficulty, maxStep: cap.maxStep }, i)[i].frac;
  });

  /* biome look as settings (only when the session asked for the world, or a custom world is set) */
  X.Hooks.contribute('worldgen', function (S, game, session) {
    if (!session || session.kind !== 'worldgen') return;
    var cfg = session.cfg, b = World.biome(cfg.biome), d = cfg.difficulty;
    S.envTime = b.envTime; S.weather = b.weather; S.weatherAmount = b.weatherAmount; S.backdrop = b.backdrop; S.pipeColor = b.pipeColor; S.backdropStrength = 55;
    S.gameSpeed *= b.speed * (0.92 + d * 0.2); S.movingPipes = !!b.moving || d > 0.8; S.speedRamp = Math.max(S.speedRamp, 2 + d * 6); S.gapShrink = Math.max(S.gapShrink, d * 4); S.rampMinGap = Math.min(S.rampMinGap || 100, 75);
    S.x.layout = 'world'; S.x.layoutCfg = { seed: cfg.seed, biome: cfg.biome, difficulty: d, endless: cfg.endless, length: cfg.length };
    S.x.world = { biome: b.id, transitions: cfg.transitions !== false };
  }, 30);

  /* ------------------------------------------------------------- decorations */
  /* each draws one parallax layer; x0 = scroll offset in px; all shapes are cheap paths filled with biome-derived colours */
  function shade(hex, f) { var n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; f = f > 1 ? 1 : f; var m = f < 0 ? 0 : 255, a = Math.abs(f); return 'rgb(' + Math.round(r + (m - r) * a) + ',' + Math.round(g + (m - g) * a) + ',' + Math.round(b + (m - b) * a) + ')'; }
  function tile(g, ctx, speed, w, draw) {
    var W = g.screenWidth, off = -((g._xScroll || 0) * speed) % w; for (var x = off - w; x < W + w; x += w) draw(x);
  }
  var DECO = {
    hills: function (g, ctx, b) { var gy = g.groundTopY(), w = 360 * g.scale; ctx.fillStyle = shade(b.tint, -0.1); tile(g, ctx, 0.12, w, function (x) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.quadraticCurveTo(x + w / 2, gy - 120 * g.scale, x + w, gy); ctx.fill(); }); },
    dunes: function (g, ctx, b) { var gy = g.groundTopY(), w = 300 * g.scale; ctx.fillStyle = shade(b.tint, 0.2); tile(g, ctx, 0.14, w, function (x) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.bezierCurveTo(x + w * 0.3, gy - 90 * g.scale, x + w * 0.6, gy - 20 * g.scale, x + w, gy); ctx.fill(); }); },
    cacti: function (g, ctx, b) { var gy = g.groundTopY(), w = 230 * g.scale, s = g.scale; ctx.fillStyle = '#2f7d3a'; tile(g, ctx, 0.35, w, function (x) { var cx = x + w * 0.5; ctx.fillRect(cx - 5 * s, gy - 48 * s, 10 * s, 48 * s); ctx.fillRect(cx - 18 * s, gy - 34 * s, 7 * s, 5 * s); ctx.fillRect(cx - 18 * s, gy - 44 * s, 6 * s, 14 * s); ctx.fillRect(cx + 11 * s, gy - 28 * s, 7 * s, 5 * s); ctx.fillRect(cx + 12 * s, gy - 38 * s, 6 * s, 14 * s); }); void b; },
    trees: function (g, ctx, b) { var gy = g.groundTopY(), w = 190 * g.scale, s = g.scale; tile(g, ctx, 0.3, w, function (x) { var cx = x + w * 0.4; ctx.fillStyle = '#6b4a2b'; ctx.fillRect(cx - 4 * s, gy - 30 * s, 8 * s, 30 * s); ctx.fillStyle = shade(b.tint, -0.25); ctx.beginPath(); ctx.arc(cx, gy - 40 * s, 18 * s, 0, 6.3); ctx.fill(); }); },
    pines: function (g, ctx, b) { var gy = g.groundTopY(), w = 120 * g.scale, s = g.scale; ctx.fillStyle = shade(b.tint, -0.45); tile(g, ctx, 0.28, w, function (x) { var cx = x + w * 0.5; for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx - (22 - i * 4) * s, gy - i * 18 * s); ctx.lineTo(cx, gy - (38 + i * 18) * s); ctx.lineTo(cx + (22 - i * 4) * s, gy - i * 18 * s); ctx.fill(); } }); },
    ridges: function (g, ctx, b) { var gy = g.groundTopY(), w = 340 * g.scale; ctx.fillStyle = shade(b.tint, -0.05); tile(g, ctx, 0.1, w, function (x) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w * 0.25, gy - 140 * g.scale); ctx.lineTo(x + w * 0.45, gy - 70 * g.scale); ctx.lineTo(x + w * 0.7, gy - 160 * g.scale); ctx.lineTo(x + w, gy); ctx.fill(); }); },
    peaks: function (g, ctx, b) { var gy = g.groundTopY(), w = 320 * g.scale; ctx.fillStyle = shade(b.tint, -0.55); tile(g, ctx, 0.1, w, function (x) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w * 0.5, gy - 170 * g.scale); ctx.lineTo(x + w, gy); ctx.fill(); ctx.fillStyle = shade(b.tint, 0.1); ctx.fillRect(x + w * 0.46, gy - 170 * g.scale, w * 0.08, 8 * g.scale); ctx.fillStyle = shade(b.tint, -0.55); }); },
    lollipops: function (g, ctx, b) { var gy = g.groundTopY(), w = 170 * g.scale, s = g.scale; tile(g, ctx, 0.3, w, function (x) { var cx = x + w * 0.5; ctx.fillStyle = '#fff'; ctx.fillRect(cx - 2 * s, gy - 40 * s, 4 * s, 40 * s); ctx.fillStyle = shade(b.tint, 0); ctx.beginPath(); ctx.arc(cx, gy - 48 * s, 14 * s, 0, 6.3); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.arc(cx, gy - 48 * s, 7 * s, 0, 6.3); ctx.stroke(); }); },
    reeds: function (g, ctx, b) { var gy = g.groundTopY(), w = 90 * g.scale, s = g.scale; ctx.strokeStyle = shade(b.tint, -0.3); ctx.lineWidth = 2 * s; tile(g, ctx, 0.32, w, function (x) { for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x + i * 12 * s, gy); ctx.lineTo(x + i * 12 * s + 3 * s, gy - (28 + i * 6) * s); ctx.stroke(); } }); },
    ruins: function (g, ctx) { var h = g.screenHeight, w = 400 * g.scale, s = g.scale; ctx.fillStyle = 'rgba(255,255,255,.55)'; tile(g, ctx, 0.08, w, function (x) { ctx.fillRect(x + 80 * s, h * 0.55, 10 * s, 70 * s); ctx.fillRect(x + 120 * s, h * 0.58, 10 * s, 60 * s); ctx.fillRect(x + 74 * s, h * 0.55 - 6 * s, 62 * s, 6 * s); }); },
    clouds: function (g, ctx) { var h = g.screenHeight, w = 280 * g.scale, s = g.scale; ctx.fillStyle = 'rgba(255,255,255,.7)'; tile(g, ctx, 0.05, w, function (x) { var y = h * 0.2; ctx.beginPath(); ctx.arc(x + 60 * s, y, 18 * s, 0, 6.3); ctx.arc(x + 82 * s, y - 8 * s, 22 * s, 0, 6.3); ctx.arc(x + 108 * s, y, 17 * s, 0, 6.3); ctx.fill(); }); },
    stars: function (g, ctx) { var w = 300 * g.scale, h = g.screenHeight; ctx.fillStyle = 'rgba(255,255,240,.85)'; tile(g, ctx, 0.02, w, function (x) { for (var i = 0; i < 9; i++) { var px = x + hash01(i, 3) * w, py = hash01(i, 9) * h * 0.45; ctx.fillRect(px, py, 2 * g.scale, 2 * g.scale); } }); },
    embers: function (g, ctx) { var t = g.clock || 0, w = g.screenWidth, h = g.screenHeight; ctx.fillStyle = 'rgba(255,140,60,.8)'; for (var i = 0; i < 14; i++) { var x = (hash01(i, 5) * w + t * 12) % w, y = h - ((hash01(i, 7) * h + t * (20 + i * 3)) % h); ctx.fillRect(x, y, 2 * g.scale, 2 * g.scale); } },
    bubbles: function (g, ctx) { var t = g.clock || 0, w = g.screenWidth, h = g.screenHeight; ctx.strokeStyle = 'rgba(200,235,255,.6)'; ctx.lineWidth = 1.5; for (var i = 0; i < 12; i++) { var x = hash01(i, 11) * w, y = h - ((hash01(i, 13) * h + t * (18 + i * 2)) % h); ctx.beginPath(); ctx.arc(x + Math.sin(t + i) * 6, y, (2 + i % 3) * g.scale, 0, 6.3); ctx.stroke(); } },
    fish: function (g, ctx) { var s = g.scale, w = 420 * s; ctx.fillStyle = 'rgba(255,190,90,.7)'; tile(g, ctx, 0.22, w, function (x) { for (var i = 0; i < 2; i++) { var fx = x + 90 * s + i * 170 * s, fy = g.screenHeight * (0.35 + i * 0.2); ctx.beginPath(); ctx.ellipse(fx, fy, 12 * s, 6 * s, 0, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.moveTo(fx + 10 * s, fy); ctx.lineTo(fx + 20 * s, fy - 6 * s); ctx.lineTo(fx + 20 * s, fy + 6 * s); ctx.fill(); } }); },
    fireflies: function (g, ctx) { var t = g.clock || 0, w = g.screenWidth, h = g.screenHeight; for (var i = 0; i < 10; i++) { var a = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.3 + i)); ctx.fillStyle = 'rgba(220,255,120,' + a.toFixed(2) + ')'; ctx.fillRect(hash01(i, 17) * w + Math.sin(t * 0.5 + i) * 10, h * 0.45 + hash01(i, 19) * h * 0.3 + Math.cos(t * 0.6 + i) * 8, 3 * g.scale, 3 * g.scale); } }
  };
  function hash01(i, k) { var h = Math.imul((i * 2654435761) ^ (k * 40503), 0x9e3779b1); h ^= h >>> 15; return ((h >>> 0) % 10000) / 10000; }
  World.decoNames = Object.keys(DECO);

  /* biome transition tint: during a world session the sky tint cross-fades every 25 pipes to the next biome's tint */
  X.Hooks.on('drawBack', function (g, ctx) {
    var w = g.S.x && g.S.x.world; if (!w || g.S.reduceMotion && false) return;
    var b = biomes[w.biome]; if (!b || g.gameState === 'HOME') return;
    if (!(window.FB.X.Weather && FB.X.Weather.drawsDecor === false)) b.deco.forEach(function (d) { if (DECO[d] && !(g.S.reduceMotion && (d === 'embers' || d === 'bubbles' || d === 'fireflies'))) DECO[d](g, ctx, b); });
    if (w.transitions) { var k = Math.floor(g.score / 25), nxt = biomes[biomeOrder[(biomeOrder.indexOf(w.biome) + 1) % biomeOrder.length]], f = (g.score % 25) / 25; if (f > 0.8 && nxt) { ctx.globalAlpha = (f - 0.8) * 1.5; ctx.fillStyle = nxt.tint; ctx.fillRect(0, 0, g.screenWidth, g.groundTopY()); ctx.globalAlpha = 1; } void k; }
  });
  /* sky tint of the biome over the base sky (kept subtle so pipes stay readable) */
  X.Hooks.on('drawBack', function (g, ctx) {
    var w = g.S.x && g.S.x.world; if (!w) return; var b = biomes[w.biome]; if (!b || g.gameState === 'HOME') return;
    ctx.globalAlpha = 0.18; ctx.fillStyle = b.sky; ctx.fillRect(0, 0, g.screenWidth, g.groundTopY()); ctx.globalAlpha = 1;
  });

  /* ----------------------------------------------------------------- tests */
  X.Test.suite('world', function (t) {
    t.test('same seed gives the same course, different seed differs', function (a) {
      var A = World.generate({ seed: 'abc', biome: 'meadow', difficulty: 0.5, length: 60 }), B = World.generate({ seed: 'abc', biome: 'meadow', difficulty: 0.5, length: 60 }), C = World.generate({ seed: 'abd', biome: 'meadow', difficulty: 0.5, length: 60 });
      a.eq(A, B); a.ok(JSON.stringify(A) !== JSON.stringify(C));
    });
    t.test('query order does not change values (endless, index-driven)', function (a) {
      var o = { seed: 'order', biome: 'forest', difficulty: 0.6 }; var late = World.generate(Object.assign({ start: 50, length: 5 }, o)); cache = {}; var all = World.generate(Object.assign({ start: 0, length: 55 }, o)); a.eq(all.slice(50), late);
    });
    t.test('every course is passable: steps never exceed the safety cap', function (a) {
      ['meadow', 'volcano', 'swamp', 'desert'].forEach(function (b) { [0, 0.5, 1].forEach(function (d) { var cap = stepCap(d), list = World.generate({ seed: 's-' + b, biome: b, difficulty: d, length: 120 }); var r = World.analyse(list, cap); a.ok(r.passable, b + ' d=' + d + ' maxStep ' + r.maxStep + ' > ' + cap.maxStep); a.ok(list.every(function (e) { return e.frac >= 0 && e.frac <= 1; })); }); });
    });
    t.test('higher difficulty allows bigger steps', function (a) { a.ok(stepCap(1).maxStep > stepCap(0).maxStep); });
    t.test('share codes round trip and reject garbage', function (a) {
      var cfg = { seed: 'my seed', biome: 'arctic', difficulty: 0.4, endless: false, length: 55 }, p = World.parseCode(World.shareCode(cfg)); a.eq(p.biome, 'arctic'); a.eq(p.length, 55); a.eq(p.seed, 'my seed'); a.near(p.difficulty, 0.4, 1e-9);
      a.eq(World.parseCode('FBW1-nope.1.E.x'), null); a.eq(World.parseCode('<script>'), null);
    });
    t.test('biomes are well formed and mod biomes are sanitised', function (a) {
      a.ok(World.biomes().length >= 9); var m = World.registerBiome({ id: 'x-test', name: '<b>Test</b>', deco: ['hills', 'evil'], envTime: 99, tint: 'red' }); a.ok(m && m.envTime === 5 && m.deco.length === 1 && m.name.indexOf('<') < 0 && m.tint === '#ffffff'); World.unregisterBiome('x-test'); a.eq(World.registerBiome({ id: 'Bad Id' }), null);
    });
    t.test('a world session round stays finite in the live game', function (a) {
      var g = window.game; X.Session.start('worldgen', { seed: 'live', biome: 'volcano', difficulty: 0.9, endless: true, length: 40, transitions: true, stayHome: true }); g.loadSettings(); g.resetGame(); g.gameState = 'PLAYING';
      var okLayout = g.S.x.layout === 'world', bad = false; for (var i = 0; i < 240; i++) { if (i % 15 === 0) g.flap(); g.update(1 / 60); if (!isFinite(g.birdY)) bad = true; if (g.gameState !== 'PLAYING') break; }
      X.Session.end('test'); g.loadSettings(); g.resetGame(); g.gameState = 'HOME'; a.ok(okLayout, 'layout provider active'); a.ok(!bad);
    });
  });
})(window.FB);
