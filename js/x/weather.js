/*
 * x/weather.js - Weather Laboratory: presets, fog, sandstorms, clouds, thunderstorms, seasons, a day/night cycle, fronts and a fairness layer.
 *
 * Rendering is a pure function of (settings, game clock): no particle state, so replays and different frame rates look the same.
 * Gameplay influence is limited to one thing - gusts that nudge the bird vertically - and it is capped (MAX_GUST) and switched off in modes
 * with fixed rules. Everything that could hide a pipe (fog, sand) keeps a clear window around the bird and never exceeds MAX_OBSCURE.
 * Rain and snow textures come from the base game (S.weather); this module adds what the base game lacks.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  var MAX_GUST = 0.2;          // fraction of gravity, much weaker than the Physics Lab cap
  var MAX_OBSCURE = 0.72;      // highest opacity of fog / sand
  var MAX_FLASH = 0.32;        // highest lightning flash opacity
  var MIN_STRIKE_GAP = 2.6;    // seconds between lightning flashes (well below 3 flashes per second)
  var SEASONS = { none: 'None', spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
  var SEASON_TINT = { spring: 'rgba(255,182,210,0.10)', summer: 'rgba(255,214,120,0.10)', autumn: 'rgba(224,120,40,0.14)', winter: 'rgba(200,225,255,0.14)' };

  X.Store.define('weather', { version: 1, def: { enabled: false, preset: 'clear', fog: -1, sand: -1, clouds: -1, storm: -1, wind: -1, season: 'none', cycle: false, cycleSeconds: 120, fronts: true, transitions: true, quality: 'auto', seed: 'sky', favourites: [], custom: [] } });

  var presets = {}, order = [];
  /* base: 0 clear, 1 rain, 2 snow, 3 storm, 4 overcast (base game values); the rest are this module's extras, all 0..1 */
  function preset(id, name, desc, o) { presets[id] = Object.assign({ id: id, name: name, desc: desc, base: 0, amount: 1, fog: 0, sand: 0, clouds: 0, storm: 0, wind: 0, season: 'none', dark: 0, builtin: true }, o); if (order.indexOf(id) < 0) order.push(id); return presets[id]; }
  preset('clear', 'Clear sky', 'No weather effects at all.', {});
  preset('breeze', 'Light breeze', 'A few clouds and very gentle gusts.', { clouds: 0.35, wind: 0.2 });
  preset('overcast', 'Overcast', 'A grey, heavy sky.', { base: 4, clouds: 0.7, dark: 0.1 });
  preset('mist', 'Morning mist', 'Thin fog far ahead, clear near the bird.', { fog: 0.4, clouds: 0.25 });
  preset('fog', 'Dense fog', 'Thick fog; pipes appear late but never vanish.', { fog: 0.95, clouds: 0.4, dark: 0.08 });
  preset('drizzle', 'Drizzle', 'Light rain under soft clouds.', { base: 1, amount: 0.4, clouds: 0.5, wind: 0.15 });
  preset('rain', 'Rain', 'Steady rain with a breeze.', { base: 1, amount: 1.1, clouds: 0.65, wind: 0.3, dark: 0.1 });
  preset('thunder', 'Thunderstorm', 'Heavy rain, dark clouds, lightning and gusts.', { base: 3, amount: 1.4, clouds: 0.9, storm: 0.8, wind: 0.5, dark: 0.22 });
  preset('snow', 'Snowfall', 'Quiet snowflakes drifting down.', { base: 2, amount: 0.9, clouds: 0.4, season: 'winter' });
  preset('blizzard', 'Blizzard', 'Heavy snow, wind and low visibility.', { base: 2, amount: 2, fog: 0.6, wind: 0.65, clouds: 0.8, season: 'winter', dark: 0.1 });
  preset('sand', 'Sandstorm', 'Horizontal sand streaks and a warm haze.', { sand: 0.85, wind: 0.6, clouds: 0.2, dark: 0.06 });
  preset('autumn', 'Autumn winds', 'Falling leaves on a breezy day.', { clouds: 0.5, wind: 0.4, season: 'autumn' });
  preset('spring', 'Spring showers', 'Petals and a light shower.', { base: 1, amount: 0.5, clouds: 0.45, season: 'spring', wind: 0.15 });
  preset('summer', 'Summer haze', 'Warm light and lazy clouds.', { clouds: 0.3, season: 'summer' });

  function cleanColour(c, d) { return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? c : d; }

  var Weather = X.Weather = {
    MAX_GUST: MAX_GUST, MAX_OBSCURE: MAX_OBSCURE, MAX_FLASH: MAX_FLASH, MIN_STRIKE_GAP: MIN_STRIKE_GAP, SEASONS: SEASONS,
    presets: function () { return order.map(function (id) { return presets[id]; }); },
    preset: function (id) { return presets[id] || presets.clear; },
    hasPreset: function (id) { return !!presets[id]; },
    /* custom / mod presets: every number is clamped and text sanitised, so data from a file cannot break rendering */
    registerPreset: function (o) {
      if (!o || !/^[a-z0-9_-]{2,24}$/.test(String(o.id || ''))) return null; if (presets[o.id] && presets[o.id].builtin) return null;
      var p = preset(o.id, U.sanitizeText(o.name, 30) || o.id, U.sanitizeText(o.desc, 80), {
        base: U.clamp(U.int(o.base, 0), 0, 4), amount: U.clamp(U.num(o.amount, 1), 0.2, 2), fog: U.clamp(U.num(o.fog, 0), 0, 1), sand: U.clamp(U.num(o.sand, 0), 0, 1), clouds: U.clamp(U.num(o.clouds, 0), 0, 1),
        storm: U.clamp(U.num(o.storm, 0), 0, 1), wind: U.clamp(U.num(o.wind, 0), 0, 1), dark: U.clamp(U.num(o.dark, 0), 0, 0.3), season: SEASONS[o.season] ? o.season : 'none' });
      p.builtin = false; X.Bus.emit('weather:presets'); return p;
    },
    removePreset: function (id) { if (!presets[id] || presets[id].builtin) return false; delete presets[id]; order = order.filter(function (x) { return x !== id; }); X.Bus.emit('weather:presets'); return true; },

    config: function () { return X.Store.get('weather'); },
    setConfig: function (patch) {
      X.Store.update('weather', function (c) {
        if (patch.enabled !== undefined) c.enabled = !!patch.enabled;
        if (patch.preset !== undefined && presets[patch.preset]) { c.preset = patch.preset; c.fog = c.sand = c.clouds = c.storm = c.wind = -1; if (patch.season === undefined) c.season = 'none'; }
        ['fog', 'sand', 'clouds', 'storm', 'wind'].forEach(function (k) { if (patch[k] !== undefined) c[k] = patch[k] < 0 ? -1 : U.clamp(U.num(patch[k], 0), 0, 1); });
        if (patch.season !== undefined && SEASONS[patch.season]) c.season = patch.season;
        ['cycle', 'fronts', 'transitions'].forEach(function (k) { if (patch[k] !== undefined) c[k] = !!patch[k]; });
        if (patch.cycleSeconds !== undefined) c.cycleSeconds = U.clamp(U.int(patch.cycleSeconds, 120), 30, 600);
        if (patch.quality !== undefined && ['auto', 'low', 'high'].indexOf(patch.quality) >= 0) c.quality = patch.quality;
        if (patch.seed !== undefined) c.seed = U.sanitizeText(patch.seed, 20) || 'sky';
        return c;
      }); X.Bus.emit('weather:config', Weather.config());
    },
    toggleFavourite: function (id) { X.Store.update('weather', function (c) { var i = c.favourites.indexOf(id); if (i >= 0) c.favourites.splice(i, 1); else if (presets[id]) c.favourites.push(id); return c; }); X.Bus.emit('weather:config', Weather.config()); },
    /* the effective settings: the preset's values unless the player moved a slider (>= 0) */
    effective: function (cfg) {
      cfg = cfg || Weather.config(); var p = Weather.preset(cfg.preset), o = { id: p.id, base: p.base, amount: p.amount, dark: p.dark };
      ['fog', 'sand', 'clouds', 'storm', 'wind'].forEach(function (k) { o[k] = cfg[k] >= 0 ? cfg[k] : p[k]; });
      o.season = cfg.season !== 'none' ? cfg.season : p.season; o.cycle = !!cfg.cycle; o.cycleSeconds = cfg.cycleSeconds; o.fronts = cfg.fronts !== false; o.transitions = cfg.transitions !== false; o.quality = cfg.quality; o.seed = U.hash(String(cfg.seed));
      o.fog = Math.min(o.fog, 1); return o;
    },
    /* start a practice round with a preset without changing the saved settings */
    tryPreset: function (id) { if (presets[id]) X.Session.play('practice', { label: 'Weather: ' + presets[id].name, weatherPreset: id }); },

    /* ---- pure functions of time ---- */
    noise: function (t, seed) { var i = Math.floor(t), f = t - i, a = h01(i, seed), b = h01(i + 1, seed); f = f * f * (3 - 2 * f); return (a + (b - a) * f) * 2 - 1; },
    /* vertical gust as a fraction of gravity, always within +-MAX_GUST */
    gust: function (wx, t) { if (!wx || !wx.wind) return 0; var n = 0.65 * Weather.noise(t * 0.45, wx.seed) + 0.35 * Weather.noise(t * 1.3, wx.seed ^ 77); return U.clamp(n * wx.wind * MAX_GUST, -MAX_GUST, MAX_GUST); },
    /* strike k happens at this time; spacing is always >= MIN_STRIKE_GAP */
    strikeTime: function (wx, k) { var t = 2; for (var i = 0; i <= k; i++) t += MIN_STRIKE_GAP + (1 - wx.storm * 0.8) * 4 + h01(i, wx.seed ^ 31) * 5 * (1.1 - wx.storm); return t; },
    /* current flash opacity (0..MAX_FLASH) and the strike index it belongs to */
    flash: function (wx, t) {
      if (!wx || wx.storm <= 0) return { a: 0, k: -1 }; var k = Math.max(0, Math.floor(t / (MIN_STRIKE_GAP + 2 * (1.1 - wx.storm) + 2.5)) - 1), best = { a: 0, k: -1 };
      for (var j = Math.max(0, k - 1); j <= k + 4; j++) { var d = t - Weather.strikeTime(wx, j); if (d >= 0 && d < 0.35) { var a = (1 - d / 0.35); a = a * a * MAX_FLASH * (0.6 + 0.4 * wx.storm); if (a > best.a) best = { a: a, k: j }; } }
      return best;
    },
    /* slow weather fronts: intensity swings between 0.55 and 1 over about a minute */
    front: function (wx, t) { return wx && wx.fronts ? 0.775 + 0.225 * Math.sin(t / 9.5 + (wx.seed % 7)) : 1; },
    /* all draw intensities for the current moment (fade in, fronts, quality, reduced motion) */
    params: function (wx, t, opts) {
      opts = opts || {}; var ramp = wx.transitions ? U.clamp(t / 4, 0, 1) : 1, f = Weather.front(wx, t) * ramp, q = opts.quality === 'low' ? 0.5 : opts.quality === 'high' ? 1.25 : 1, rm = !!opts.reduceMotion;
      return { fog: Math.min(MAX_OBSCURE, wx.fog * f * 0.8), sand: Math.min(MAX_OBSCURE, wx.sand * f * 0.8), clouds: wx.clouds * ramp, storm: wx.storm * ramp, dark: wx.dark * f, wind: wx.wind * f,
        count: rm ? 0 : Math.round(30 * q * (opts.perf || 1)), flash: !rm, season: wx.season };
    },
    /* day/night cycle: phase 0..1 (0 sunrise, .25 noon, .5 sunset, .75 midnight) and the sky overlay colour */
    cycleState: function (wx, t) {
      var ph = ((t / Math.max(30, wx.cycleSeconds) + (wx.seed % 100) / 100) % 1 + 1) % 1, tau = Math.PI * 2;
      var warm = Math.max(0, 1 - Math.min(ph, 1 - ph) * 6) + Math.max(0, 1 - Math.abs(ph - 0.5) * 6);
      return { phase: ph, dark: (1 - Math.cos((ph - 0.25) * tau)) / 2 * 0.55, warm: U.clamp(warm, 0, 1) * 0.22, day: ph < 0.5 };
    },
    summary: function (cfg) { cfg = cfg || Weather.config(); var p = Weather.preset(cfg.preset); return cfg.enabled ? p.name + (cfg.season !== 'none' ? ' / ' + SEASONS[cfg.season] : '') + (cfg.cycle ? ' / day-night cycle' : '') : 'Off (using the sky and weather from Settings)'; }
  };
  function h01(i, k) { var h = Math.imul((i * 2654435761) ^ (k * 40503 + 12345), 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return ((h >>> 0) % 100000) / 100000; }

  /* ---------------------------------------------------------- game integration */
  /* write a weather configuration onto the settings; shared by the game contributor and by headless simulations */
  Weather.applyTo = function (S, c) {
    var wx = Weather.effective(c); S.x = S.x || {}; S.weather = wx.base; S.weatherAmount = wx.amount;
    if (wx.base === 1 || wx.base === 2 || wx.base === 3) S.weatherWind = Math.max(S.weatherWind || 0, Math.round(wx.wind * 70));
    S.x.weather = { wx: wx, gust: wx.wind > 0 };
  };
  Weather.presetConfig = function (id, cycle) { return Object.assign({}, Weather.config(), { enabled: true, preset: id, fog: -1, sand: -1, clouds: -1, storm: -1, wind: -1, season: 'none', cycle: !!cycle }); };
  X.Hooks.contribute('weather', function (S, game, session) {
    var c = Weather.config(), tryId = session && session.cfg && session.cfg.weatherPreset;
    if (tryId && presets[tryId]) c = Weather.presetConfig(tryId, session.cfg.weatherCycle);
    if (!c.enabled) return;
    if (X.Hooks.isFixedRules(S)) return;                              // fixed-rule modes keep their own sky
    if (session && session.kind === 'worldgen') return;              // a world's biome owns its weather
    Weather.applyTo(S, c);
  }, 25);

  X.Hooks.on('forces', function (g, dt) {
    var w = g.S.x && g.S.x.weather; if (!w || !w.gust) return;
    g.birdVelocityY += g.gravityPerSec * Weather.gust(w.wx, g.clock || 0) * dt;
  });

  /* frame-time governor: drawing detail drops when frames get slow (drawing only - never changes the simulation) */
  var perf = 1, avg = 1 / 60;
  X.Hooks.on('postStep', function (g, dt) { if (!g.S.x || !g.S.x.weather) return; avg += (Math.min(dt, 0.1) - avg) * 0.03; perf = avg > 1 / 38 ? 0.4 : avg > 1 / 50 ? 0.7 : 1; });
  Weather.perf = function () { return perf; };

  function opts(g, wx) { return { quality: wx.quality === 'auto' ? (g.S.renderQuality === 3 ? 'low' : 'mid') : wx.quality, reduceMotion: !!g.S.reduceMotion, perf: perf }; }
  function now(g) { return g.clock || 0; }

  var seasonParticles = {
    spring: { col: 'rgba(255,170,205,0.9)', w: 5, h: 3, sway: 26, speed: 26 }, autumn: { col: 'rgba(214,106,32,0.95)', w: 7, h: 4, sway: 34, speed: 44 },
    winter: { col: 'rgba(255,255,255,0.9)', w: 3, h: 3, sway: 14, speed: 30 }, summer: { col: 'rgba(255,240,150,0.8)', w: 2, h: 2, sway: 40, speed: 6 }
  };

  /* behind the pipes: clouds, sun / moon, day-night tint, season tint */
  X.Hooks.on('drawBack', function (g, ctx) {
    var w = g.S.x && g.S.x.weather; if (!w || g.gameState === 'HOME') return;
    var wx = w.wx, t = now(g), P = Weather.params(wx, t, opts(g, wx)), W = g.screenWidth, H = g.groundTopY(), sc = g.scale || 1, scroll = g._xScroll || 0;
    if (wx.cycle) {
      var cs = Weather.cycleState(wx, t), sx = W * (0.12 + 0.76 * ((cs.phase * 2) % 1)), sy = H * (0.78 - 0.6 * Math.sin(((cs.phase * 2) % 1) * Math.PI));
      ctx.globalAlpha = 1; ctx.fillStyle = cs.day ? '#ffe9a8' : '#e8eefc'; ctx.beginPath(); ctx.arc(sx, sy, 20 * sc, 0, 6.3); ctx.fill();
      if (!cs.day) { ctx.fillStyle = 'rgba(20,30,60,0.5)'; ctx.beginPath(); ctx.arc(sx + 7 * sc, sy - 3 * sc, 18 * sc, 0, 6.3); ctx.fill(); }
      ctx.fillStyle = 'rgba(10,20,60,' + cs.dark.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
      if (cs.warm > 0) { ctx.fillStyle = 'rgba(255,140,60,' + cs.warm.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    }
    if (P.clouds > 0) {
      var n = Math.round(3 + P.clouds * 6), grey = 255 - Math.round(P.dark * 420 + (wx.storm > 0 ? 70 * wx.storm : 0)), cw = 230 * sc;
      ctx.fillStyle = 'rgba(' + grey + ',' + grey + ',' + (grey + 6 > 255 ? 255 : grey + 6) + ',' + (0.35 + P.clouds * 0.45).toFixed(2) + ')';
      for (var i = 0; i < n; i++) {
        var lane = i % 3, sp = 0.04 + lane * 0.03, x0 = h01(i, wx.seed) * (W + cw) * 1.4, x = ((x0 - (scroll * sp + t * (8 + P.wind * 40) * (1 + lane * 0.4))) % (W + cw * 2) + (W + cw * 2)) % (W + cw * 2) - cw, y = H * (0.08 + 0.12 * lane + h01(i, 5) * 0.1), s = (0.7 + h01(i, 9) * 0.7) * sc;
        ctx.beginPath(); ctx.arc(x + 40 * s, y, 22 * s, 0, 6.3); ctx.arc(x + 70 * s, y - 10 * s, 28 * s, 0, 6.3); ctx.arc(x + 104 * s, y, 24 * s, 0, 6.3); ctx.arc(x + 130 * s, y + 4 * s, 16 * s, 0, 6.3); ctx.fill();
      }
    }
    var st = SEASON_TINT[P.season]; if (st) { ctx.fillStyle = st; ctx.fillRect(0, 0, W, H); }
    if (P.dark > 0) { ctx.fillStyle = 'rgba(15,20,40,' + P.dark.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  });

  /* in front of the pipes: fog, sand, season particles, lightning. Fog and sand leave a clear window around the bird. */
  X.Hooks.on('drawWorld', function (g, ctx) {
    var w = g.S.x && g.S.x.weather; if (!w || g.gameState === 'HOME') return;
    var wx = w.wx, t = now(g), P = Weather.params(wx, t, opts(g, wx)), W = g.screenWidth, H = g.groundTopY(), sc = g.scale || 1, i;
    var bx = (g.birdX != null ? g.birdX : W * 0.3), clearTo = Math.min(W, bx + W * 0.28);
    function veil(r, gg, b, a) {
      var gr = ctx.createLinearGradient(0, 0, W, 0), s0 = Math.max(0.01, Math.min(0.98, clearTo / W));
      gr.addColorStop(0, 'rgba(' + r + ',' + gg + ',' + b + ',' + (a * 0.12).toFixed(3) + ')'); gr.addColorStop(s0, 'rgba(' + r + ',' + gg + ',' + b + ',' + (a * 0.2).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + r + ',' + gg + ',' + b + ',' + a.toFixed(3) + ')');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    }
    if (P.fog > 0.01) { veil(228, 234, 240, P.fog); var gr = ctx.createLinearGradient(0, H * 0.55, 0, H); gr.addColorStop(0, 'rgba(228,234,240,0)'); gr.addColorStop(1, 'rgba(228,234,240,' + (P.fog * 0.6).toFixed(3) + ')'); ctx.fillStyle = gr; ctx.fillRect(0, H * 0.55, W, H * 0.45); }
    if (P.sand > 0.01) {
      veil(214, 168, 96, P.sand); ctx.strokeStyle = 'rgba(236,200,130,0.55)'; ctx.lineWidth = 1.5 * sc; ctx.beginPath();
      var streaks = Math.round(P.count * (0.4 + P.sand)); for (i = 0; i < streaks; i++) { var sp = 260 + h01(i, 3) * 380, x = ((h01(i, 1) * W - t * sp * sc) % (W + 60) + (W + 60)) % (W + 60) - 30, y = h01(i, 2) * H; ctx.moveTo(x, y); ctx.lineTo(x + (14 + h01(i, 4) * 26) * sc, y + 1.5 * sc); }
      ctx.stroke();
    }
    var sp0 = seasonParticles[P.season];
    if (sp0 && P.count > 0) {
      ctx.fillStyle = sp0.col; var dir = 1 + P.wind * 2.2;
      for (i = 0; i < P.count; i++) { var ph = h01(i, 7) * 100, y2 = ((h01(i, 8) * H + t * sp0.speed * sc * (0.7 + h01(i, 9))) % (H + 20)) - 10, x2 = ((h01(i, 6) * W - t * 22 * sc * dir + Math.sin(t * 1.4 + ph) * sp0.sway * sc) % (W + 20) + (W + 20)) % (W + 20) - 10; ctx.fillRect(x2, y2, sp0.w * sc, sp0.h * sc); }
    }
    if (wx.storm > 0) {
      var fl = P.flash ? Weather.flash(wx, t) : { a: 0, k: -1 };
      if (fl.a > 0.01) {
        ctx.fillStyle = 'rgba(255,255,255,' + Math.min(MAX_FLASH, fl.a).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
        var bx0 = W * (0.15 + 0.7 * h01(fl.k, wx.seed)), y0 = 0, x1 = bx0; ctx.strokeStyle = 'rgba(255,255,230,' + Math.min(1, fl.a * 3).toFixed(2) + ')'; ctx.lineWidth = 2.5 * sc; ctx.beginPath(); ctx.moveTo(x1, y0);
        for (i = 1; i <= 7; i++) { x1 += (h01(fl.k * 9 + i, 4) - 0.5) * 60 * sc; y0 = H * 0.8 * i / 7; ctx.lineTo(x1, y0); } ctx.stroke();
      }
    }
  });

  /* ----------------------------------------------------------------- tests */
  X.Test.suite('weather', function (t) {
    t.test('presets are well formed', function (a) { Weather.presets().forEach(function (p) { a.ok(p.base >= 0 && p.base <= 4, p.id); ['fog', 'sand', 'clouds', 'storm', 'wind', 'dark'].forEach(function (k) { a.ok(p[k] >= 0 && p[k] <= 1, p.id + '.' + k); }); }); a.ok(Weather.presets().length >= 12); });
    t.test('gusts are deterministic and never exceed the cap', function (a) {
      var wx = Weather.effective({ preset: 'thunder', seed: 'abc', fog: -1, sand: -1, clouds: -1, storm: -1, wind: 1, season: 'none' }), mx = 0;
      for (var i = 0; i < 4000; i++) { var f = Weather.gust(wx, i / 20); a.eq(f, Weather.gust(wx, i / 20)); mx = Math.max(mx, Math.abs(f)); } a.ok(mx <= MAX_GUST + 1e-12); a.ok(mx > 0.05);
    });
    t.test('lightning never flashes faster than the safe rate and stays below the opacity cap', function (a) {
      var wx = Weather.effective({ preset: 'thunder', seed: 'x', fog: -1, sand: -1, clouds: -1, storm: 1, wind: -1, season: 'none' }), prev = -99, i;
      for (i = 0; i < 60; i++) { var s = Weather.strikeTime(wx, i); a.ok(s - prev >= MIN_STRIKE_GAP - 1e-9, 'gap ' + (s - prev)); prev = s; }
      var mf = 0, flashes = 0, was = false; for (var tt = 0; tt < 300; tt += 0.02) { var f = Weather.flash(wx, tt).a; mf = Math.max(mf, f); if (f > 0.02 && !was) flashes++; was = f > 0.02; } a.ok(mf <= MAX_FLASH + 1e-9); a.ok(flashes / 300 < 1 / MIN_STRIKE_GAP + 0.01, 'rate'); a.ok(flashes > 10);
    });
    t.test('fog and sand are capped, and reduced motion removes particles and flashes', function (a) {
      var wx = Weather.effective({ preset: 'fog', seed: 's', fog: 1, sand: 1, clouds: -1, storm: -1, wind: -1, season: 'autumn' }), P = Weather.params(wx, 60, { reduceMotion: false }); a.ok(P.fog <= MAX_OBSCURE && P.sand <= MAX_OBSCURE);
      var R = Weather.params(wx, 60, { reduceMotion: true }); a.eq(R.count, 0); a.eq(R.flash, false);
    });
    t.test('weather fades in at round start', function (a) { var wx = Weather.effective({ preset: 'fog', seed: 's', fog: -1, sand: -1, clouds: -1, storm: -1, wind: -1, season: 'none', transitions: true }); a.ok(Weather.params(wx, 0, {}).fog < Weather.params(wx, 4, {}).fog); });
    t.test('day-night cycle is periodic and bounded', function (a) {
      var wx = Weather.effective({ preset: 'clear', seed: 'c', cycle: true, cycleSeconds: 100, fog: -1, sand: -1, clouds: -1, storm: -1, wind: -1, season: 'none' });
      for (var s = 0; s < 400; s += 7) { var c = Weather.cycleState(wx, s); a.ok(c.dark >= 0 && c.dark <= 0.56 && c.warm >= 0 && c.warm <= 0.23); a.near(Weather.cycleState(wx, s + 100).phase, c.phase, 1e-9); }
    });
    t.test('custom presets are sanitised and built-ins are protected', function (a) {
      var p = Weather.registerPreset({ id: 'x-test', name: '<i>Hi</i>', fog: 9, wind: -3, base: 99, season: 'evil' }); a.ok(p && p.fog === 1 && p.wind === 0 && p.base === 4 && p.season === 'none' && p.name.indexOf('<') < 0);
      a.eq(Weather.registerPreset({ id: 'rain' }), null); a.eq(Weather.registerPreset({ id: 'Bad Id' }), null); a.ok(Weather.removePreset('x-test')); a.eq(Weather.removePreset('rain'), false);
    });
    t.test('config setter validates input', function (a) {
      var keep = Weather.config(); Weather.setConfig({ preset: 'nope', quality: 'ultra', cycleSeconds: 99999, season: 'x', fog: 5 }); var c = Weather.config(); a.ok(c.preset === keep.preset && c.quality === keep.quality && c.cycleSeconds === 600 && c.fog === 1); Weather.setConfig(keep); Weather.setConfig({ fog: -1 });
    });
  });
})(window.FB);
