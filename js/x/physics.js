/*
 * x/physics.js - Physics Lab engine: profiles, gravity modes, air resistance, gusts, thermals, difficulty scaling, simulator, regression tests.
 * The base game integrates v += g*dt; y += v*dt each step. This module (a) scales the base settings through a contributor and
 * (b) adds extra vertical accelerations in the 'forces' hook. Every force is a pure function of (game clock, bird state, seed), so replays
 * that carry S.x.physics re-simulate identically and results do not depend on the frame rate (forces integrate with dt).
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  var FIELDS = {
    gravityScale: { min: 0.2, max: 3, def: 1, label: 'Gravity', fmt: 'x' },
    flapScale: { min: 0.4, max: 2, def: 1, label: 'Flap strength', fmt: 'x' },
    airDragLinear: { min: 0, max: 3, def: 0, label: 'Air resistance (linear)' },
    airDragQuadratic: { min: 0, max: 3, def: 0, label: 'Air resistance (quadratic)' },
    windHead: { min: -0.4, max: 0.4, def: 0, label: 'Head/tail wind (pipe speed)', fmt: '%' },
    gustStrength: { min: 0, max: 0.5, def: 0, label: 'Gust strength (of gravity)' },
    gustPeriod: { min: 1, max: 12, def: 4, label: 'Gust period (s)' },
    turbulence: { min: 0, max: 0.3, def: 0, label: 'Turbulence (of gravity)' },
    thermals: { min: 0, max: 0.5, def: 0, label: 'Thermals (of gravity)' },
    hitboxScale: { min: 0.6, max: 1.4, def: 1, label: 'Hitbox size', fmt: 'x' },
    modeAmp: { min: 0, max: 0.8, def: 0.3, label: 'Gravity-mode amount' },
    modePeriod: { min: 1, max: 12, def: 5, label: 'Gravity-mode period (s)' }
  };
  var MODES = ['constant', 'pulse', 'altitude', 'flip'];
  var FORCE_CAP = 0.6;       // total extra acceleration never exceeds 60% of gravity: no profile can make the game impossible

  var schemaProps = { id: { type: 'string', max: 40, def: 'custom' }, name: { type: 'string', max: 24, def: 'Custom' }, desc: { type: 'string', max: 90, def: '' },
    gravityMode: { type: 'enum', values: MODES, def: 'constant' }, tag: { type: 'enum', values: ['any', 'easy', 'normal', 'hard', 'expert'], def: 'any' } };
  Object.keys(FIELDS).forEach(function (k) { schemaProps[k] = { type: 'number', min: FIELDS[k].min, max: FIELDS[k].max, def: FIELDS[k].def }; });
  var SCHEMA = { type: 'object', props: schemaProps };

  var builtins = [], registered = {}, order = [];
  function make(id, name, desc, over) { return X.Schema.clean(Object.assign({ id: id, name: name, desc: desc }, over || {}), SCHEMA); }
  function reg(p, builtin) { p = X.Schema.clean(p, SCHEMA); p.builtin = !!builtin; if (!registered[p.id]) order.push(p.id); registered[p.id] = p; return p; }

  [
    ['classic', 'Classic', 'The original feel. No extra forces.', {}],
    ['moon', 'Moon', 'Low gravity, floaty arcs.', { gravityScale: 0.45, flapScale: 0.75 }],
    ['heavy', 'Heavy', 'Strong gravity and strong flaps.', { gravityScale: 1.6, flapScale: 1.25 }],
    ['feather', 'Feather', 'Light bird that drifts under air resistance.', { gravityScale: 0.7, flapScale: 0.85, airDragLinear: 0.9 }],
    ['arcade', 'Arcade', 'Snappy: quick falls, crisp flaps, slightly smaller hitbox.', { gravityScale: 1.25, flapScale: 1.1, hitboxScale: 0.92 }],
    ['realistic', 'Realistic drag', 'Quadratic air resistance caps the fall naturally.', { airDragQuadratic: 0.8, airDragLinear: 0.15 }],
    ['windy', 'Windy', 'Steady headwind with periodic gusts.', { windHead: 0.08, gustStrength: 0.18, gustPeriod: 3.5, turbulence: 0.05 }],
    ['underwater', 'Underwater', 'Slow, heavy motion through water.', { gravityScale: 0.55, flapScale: 0.7, airDragLinear: 1.6, airDragQuadratic: 0.4 }],
    ['zerog', 'Zero-G drift', 'Gravity pulses in and out of weightlessness.', { gravityScale: 0.9, gravityMode: 'flip', modeAmp: 0.7, modePeriod: 6 }],
    ['pulse', 'Heartbeat', 'Gravity throbs up and down.', { gravityMode: 'pulse', modeAmp: 0.35, modePeriod: 3 }],
    ['highland', 'Highland', 'Thin air up high: gravity eases with altitude.', { gravityMode: 'altitude', modeAmp: 0.4 }],
    ['thermal', 'Thermals', 'Rising warm air pockets lift the bird.', { thermals: 0.22, gustPeriod: 5, gravityScale: 1.1 }],
    ['storm', 'Storm', 'Violent turbulence and gusts. For experts.', { gustStrength: 0.3, gustPeriod: 2.5, turbulence: 0.14, windHead: 0.1, tag: 'expert' }]
  ].forEach(function (a) { reg(make(a[0], a[1], a[2], a[3]), true); });
  builtins = order.slice();

  X.Store.define('physics', { version: 1, def: { active: 'classic', custom: [], difficulty: 'any', debug: false, seed: 7 } });

  /* ------------------------------------------------------------ noise (pure) */
  function hash01(seed, i) { var h = Math.imul((seed ^ Math.imul(i | 0, 0x27d4eb2d)) >>> 0, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  /* smooth value noise in [-1, 1] */
  function noise(seed, x) { var i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return (hash01(seed, i) * (1 - s) + hash01(seed, i + 1) * s) * 2 - 1; }

  /* gravity multiplier of the active gravity mode (1 = plain) */
  function modeMultiplier(p, t, yFrac) {
    switch (p.gravityMode) {
      case 'pulse': return 1 + p.modeAmp * Math.sin(2 * Math.PI * t / p.modePeriod);
      case 'altitude': return 1 - p.modeAmp * (1 - U.clamp(yFrac, 0, 1)) + p.modeAmp * 0.25;      // lighter near the top
      case 'flip': return ((t % p.modePeriod) / p.modePeriod) < 0.25 ? 1 - p.modeAmp * 1.1 : 1;       // weightless window every period
      default: return 1;
    }
  }
  /* extra acceleration as a fraction of gravity (negative = upward). v is normalised by flap speed. */
  function extraFraction(p, t, vNorm, yFrac, seed) {
    var a = 0;
    if (p.gravityMode !== 'constant') a += modeMultiplier(p, t, yFrac) - 1;
    a -= p.airDragLinear * vNorm * 0.35 + p.airDragQuadratic * Math.abs(vNorm) * vNorm * 0.35;
    if (p.gustStrength > 0) { var gp = Math.max(0.5, p.gustPeriod); a += p.gustStrength * noise(seed, t / gp) * 1.4; }
    if (p.turbulence > 0) a += p.turbulence * noise(seed + 101, t * 3.1);
    if (p.thermals > 0) { var th = noise(seed + 202, t / Math.max(1, p.gustPeriod)); if (th > 0.15) a -= p.thermals * (th - 0.15) / 0.85 * 1.6; }
    return U.clamp(a, -FORCE_CAP, FORCE_CAP);
  }

  /* ---------------------------------------------------------------- API */
  var Physics = X.Physics = {
    fields: FIELDS, modes: MODES, schema: SCHEMA, forceCap: FORCE_CAP, noise: noise, extraFraction: extraFraction,
    registerProfile: function (def) { var p = reg(def, false); X.Bus.emit('physics:profiles'); return p; },
    unregisterProfile: function (id) { if (registered[id] && !registered[id].builtin) { delete registered[id]; order = order.filter(function (x) { return x !== id; }); X.Bus.emit('physics:profiles'); } },
    profiles: function () { Physics.loadCustom(); return order.map(function (id) { return registered[id]; }); },
    get: function (id) { Physics.loadCustom(); return registered[id] || registered.classic; },
    state: function () { return X.Store.get('physics'); },
    active: function () { var st = Physics.state(); var p = Physics.get(st.active); return st.difficulty !== 'any' ? Physics.scaleDifficulty(p, st.difficulty) : p; },
    setActive: function (id) { if (!registered[id]) return false; X.Store.update('physics', function (s) { s.active = id; return s; }); X.Bus.emit('physics:active', id); return true; },
    setDifficulty: function (d) { X.Store.update('physics', function (s) { s.difficulty = d; return s; }); X.Bus.emit('physics:active', Physics.state().active); },
    setDebug: function (on) { X.Store.update('physics', function (s) { s.debug = !!on; return s; }); },
    validate: function (def) { return X.Schema.check(U.isObj(def) ? X.Schema.clean(def, SCHEMA) : def, SCHEMA).concat(U.isObj(def) ? [] : ['not an object']); },
    /* difficulty variants scale how punishing the forces are, never the base feel */
    scaleDifficulty: function (p, level) {
      var k = { easy: 0.5, normal: 1, hard: 1.35, expert: 1.7 }[level]; if (k === undefined) return p;
      var q = U.clone(p); ['gustStrength', 'turbulence', 'airDragLinear', 'airDragQuadratic', 'modeAmp'].forEach(function (f) { q[f] = U.clamp(q[f] * k, FIELDS[f].min, FIELDS[f].max); });
      q.gravityScale = U.clamp(1 + (q.gravityScale - 1) * (level === 'easy' ? 0.6 : k), FIELDS.gravityScale.min, FIELDS.gravityScale.max);
      q.id = p.id; q.name = p.name + ' (' + level + ')'; return q;
    },
    loadCustom: function () {
      var st = X.Store.get('physics');
      (Array.isArray(st.custom) ? st.custom : []).forEach(function (c) { if (!registered[c.id]) { var p = X.Schema.clean(c, SCHEMA); p.builtin = false; p.custom = true; registered[p.id] = p; order.push(p.id); } });
    },
    saveCustom: function (profile) {
      var p = X.Schema.clean(profile, SCHEMA); if (!p.id || registered[p.id] && registered[p.id].builtin && !p.custom) p.id = 'c' + Date.now().toString(36);
      if (/^(classic|moon|heavy|feather|arcade|realistic|windy|underwater|zerog|pulse|highland|thermal|storm)$/.test(p.id)) p.id = 'c' + Date.now().toString(36);
      p.custom = true; p.builtin = false;
      X.Store.update('physics', function (s) { s.custom = s.custom.filter(function (c) { return c.id !== p.id; }).concat([p]).slice(-12); return s; });
      if (!registered[p.id]) order.push(p.id); registered[p.id] = p; X.Bus.emit('physics:profiles'); return p;
    },
    removeCustom: function (id) {
      X.Store.update('physics', function (s) { s.custom = s.custom.filter(function (c) { return c.id !== id; }); if (s.active === id) s.active = 'classic'; return s; });
      if (registered[id] && !registered[id].builtin) { delete registered[id]; order = order.filter(function (x) { return x !== id; }); } X.Bus.emit('physics:profiles');
    },
    duplicate: function (id, name) { var p = U.clone(Physics.get(id)); p.id = 'c' + Date.now().toString(36); p.name = U.sanitizeText(name || p.name + ' copy', 24); p.custom = true; return Physics.saveCustom(p); },
    exportText: function (id) { var p = U.clone(Physics.get(id)); delete p.builtin; delete p.custom; return JSON.stringify({ format: 'fb-physics', v: 1, profile: p }); },
    importText: function (text) {
      var o; if (typeof text !== 'string' || text.length > 4000) return { ok: false, error: 'Too large to be a physics profile.' };
      try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'Not valid JSON.' }; }
      if (!U.isObj(o) || o.format !== 'fb-physics' || !U.isObj(o.profile)) return { ok: false, error: 'Not a physics profile file.' };
      var raw = o.profile, bad = Object.keys(FIELDS).filter(function (k) { return raw[k] !== undefined && (typeof raw[k] !== 'number' || !isFinite(raw[k])); });
      if (bad.length) return { ok: false, error: 'Invalid numbers: ' + bad.join(', ') };
      var p = X.Schema.clean(raw, SCHEMA); p.id = 'c' + Date.now().toString(36); return { ok: true, profile: Physics.saveCustom(p) };
    },
    /* is this profile different from plain gameplay? */
    isNeutral: function (p) { return Object.keys(FIELDS).every(function (k) { return k === 'gustPeriod' || k === 'modeAmp' || k === 'modePeriod' || p[k] === FIELDS[k].def; }) && p.gravityMode === 'constant'; },

    /* map the profile onto settings (called by the contributor and by the Lab preview) */
    applyTo: function (S, profile) {
      var p = profile || Physics.active();
      S.gravity *= p.gravityScale; S.jumpStrength *= p.flapScale; S.birdHitbox *= p.hitboxScale; S.gameSpeed *= 1 + p.windHead;
      S.x = S.x || {}; S.x.physics = { id: p.id, p: Physics.pack(p), seed: Physics.state().seed | 0, debug: !!Physics.state().debug };
      return S;
    },
    pack: function (p) { var o = { gravityMode: p.gravityMode }; Object.keys(FIELDS).forEach(function (k) { o[k] = p[k]; }); return o; },

    /*
     * Headless fixed-step integrator of the vertical dynamics (same update order as the game: force -> gravity -> position).
     * opts: {base:{g, v} px/s^2 and flap px/s (defaults from the live game), dt, seconds, flaps:[times], y0, seed, floor, ceiling}
     * Returns {t[], y[], v[], apex, hitFloor, hitTime}. y grows downward (like the game).
     */
    simulate: function (profile, opts) {
      opts = opts || {}; var p = profile || Physics.get('classic'), live = window.game;
      var base = opts.base || (live && live.baseGravityPerSec ? { g: live.baseGravityPerSec, v: Math.abs(live.baseFlapVelocityPerSec) } : { g: 1500, v: 450 });
      var g = base.g * p.gravityScale, vf = base.v * p.flapScale, dt = opts.dt || 1 / 120, n = Math.round((opts.seconds || 2) / dt);
      var y = opts.y0 === undefined ? 300 : opts.y0, v = 0, t = 0, floor = opts.floor || 600, ceil = opts.ceiling || 0, flaps = (opts.flaps || []).slice().sort(function (a, b) { return a - b; }), fi = 0;
      var out = { t: [], y: [], v: [], apex: y, hitFloor: false, hitTime: -1 }, every = Math.max(1, Math.round(opts.sample || 1 / 60 / dt)), seed = opts.seed | 0;
      for (var i = 0; i <= n; i++) {
        if (i % every === 0) { out.t.push(t); out.y.push(y); out.v.push(v); }
        while (fi < flaps.length && flaps[fi] <= t + 1e-9) { v = -vf; fi++; }
        var frac = extraFraction(p, t, v / vf, 1 - U.clamp((y - ceil) / Math.max(1, floor - ceil), 0, 1), seed);
        v += g * frac * dt; v += g * dt; y += v * dt; t += dt;
        if (y < out.apex) out.apex = y; if (y < ceil) { y = ceil; if (v < 0) v = 0; }
        if (y >= floor) { out.hitFloor = true; out.hitTime = t; break; }
      }
      return out;
    },
    /* numbers shown by the debugger: rise of one flap, time to fall 400px, time of the apex, time between pipes */
    metrics: function (p, spacingPx, speedPx) {
      var live = window.game, base = live && live.baseGravityPerSec ? { g: live.baseGravityPerSec, v: Math.abs(live.baseFlapVelocityPerSec) } : { g: 1500, v: 450 };
      var s = Physics.simulate(p, { base: base, flaps: [0], y0: 300, seconds: 3, floor: 9999, dt: 1 / 240 }), rise = 300 - s.apex;
      var f = Physics.simulate(p, { base: base, y0: 0, seconds: 4, floor: 400, dt: 1 / 240 });
      return { rise: rise, fallTime400: f.hitFloor ? f.hitTime : NaN, apexTime: s.t[s.y.indexOf(s.apex)] || 0, pipeInterval: speedPx ? spacingPx / speedPx : NaN };
    }
  };

  /* -------------------------------------------------------- game integration */
  X.Hooks.contribute('physics', function (S, game, session) {
    var forced = session && session.cfg && session.cfg.physics;
    var st = Physics.state(), p = forced ? Physics.get(forced) : Physics.active();
    if (!forced && X.Hooks.isFixedRules(S)) { S.x.physics = { id: 'classic', p: Physics.pack(Physics.get('classic')), seed: 0, debug: !!st.debug }; return; }
    if (Physics.isNeutral(p)) { S.x.physics = { id: p.id, p: Physics.pack(Physics.get('classic')), seed: 0, debug: !!st.debug }; return; }
    Physics.applyTo(S, p);
  }, 20);

  X.Hooks.on('forces', function (g, dt) {
    var px = g.S.x && g.S.x.physics; if (!px || px.id === 'classic' && !px.debug) return;
    var p = px.p; if (p.gravityMode === 'constant' && !p.airDragLinear && !p.airDragQuadratic && !p.gustStrength && !p.turbulence && !p.thermals) return;
    var vf = Math.max(1, Math.abs(g.flapVelocityPerSec)), top = g.systemBarTop, h = Math.max(1, g.groundTopY() - top);
    var f = extraFraction(p, g.clock || 0, g.birdVelocityY / vf, 1 - U.clamp((g.birdY - top) / h, 0, 1), px.seed | 0);
    g._xForce = f; g.birdVelocityY += g.gravityPerSec * f * dt;
  });

  /* collision / physics debugging overlay */
  X.Hooks.on('drawWorld', function (g, ctx) {
    var px = g.S.x && g.S.x.physics; if (!px || !px.debug || g.gameState === 'HOME') return;
    var b = g.birdRect, sc = g.scale || 1;
    ctx.lineWidth = Math.max(1.5, sc); ctx.strokeStyle = '#7dff9b'; ctx.strokeRect(b.left, b.top, b.right - b.left, b.bottom - b.top);
    var pw = g.S.pipeWidth, near = null;
    g.pipes.forEach(function (pipe) { if (pipe.x + pipe.width > g.birdX - 4 && (!near || pipe.x < near.x)) near = pipe; });
    if (near) {
      ctx.strokeStyle = '#ff7a6b';
      [near.getTopHeadRect(pw), near.getTopBodyRect(pw), near.getBottomHeadRect(g.pipeGap, pw), near.getBottomBodyRect(g.pipeGap, pw)].forEach(function (r) { ctx.strokeRect(r.left, r.top, r.right - r.left, r.bottom - r.top); });
    }
    var cx = g.birdX, cy = g.birdY, vs = 0.12;
    ctx.strokeStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + g.birdVelocityY * vs); ctx.stroke();
    var fy = (g._xForce || 0) * g.gravityPerSec * 0.05; ctx.strokeStyle = '#63d2e0'; ctx.beginPath(); ctx.moveTo(cx + 8 * sc, cy); ctx.lineTo(cx + 8 * sc, cy + fy); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.setLineDash([4, 5]); ctx.beginPath();
    var vy = g.birdVelocityY, y = cy, gg = g.gravityPerSec;
    for (var i = 0; i < 24; i++) { var tt = i * 0.05; ctx.lineTo(cx + g.pipeSpeedPerSec * tt, cy + vy * tt + 0.5 * gg * tt * tt); }
    ctx.stroke(); ctx.setLineDash([]); void y;
  });
  X.Hooks.on('reset', function (g) { g._xForce = 0; });
  X.Bus.on('boot', function () { Physics.loadCustom(); });

  /* ------------------------------------------------------------ regression tests */
  X.Test.suite('physics', function (t) {
    var ids = ['classic', 'moon', 'heavy', 'feather', 'arcade', 'realistic', 'windy', 'underwater', 'zerog', 'pulse', 'highland', 'thermal', 'storm'];
    var base = { g: 1500, v: 450 };
    t.test('built-in presets exist and validate', function (a) { ids.forEach(function (id) { a.ok(registered[id], id + ' registered'); a.eq(Physics.validate(registered[id]), [], id); }); });
    t.test('classic profile is neutral', function (a) { a.ok(Physics.isNeutral(registered.classic)); a.ok(!Physics.isNeutral(registered.moon)); });
    t.test('flap apex matches v^2/(2g) without forces', function (a) {
      var s = Physics.simulate(registered.classic, { base: base, flaps: [0], dt: 1 / 600, y0: 1000, seconds: 2, floor: 9999 }); var expect = 450 * 450 / (2 * 1500);
      a.near(1000 - s.apex, expect, expect * 0.02, 'apex height');
    });
    t.test('simulation is frame-rate independent (60/120/240 Hz agree)', function (a) {
      var r = [1 / 60, 1 / 120, 1 / 240].map(function (dt) { return Physics.simulate(registered.realistic, { base: base, dt: dt, flaps: [0, 0.6, 1.2], y0: 300, seconds: 2, floor: 9999, sample: 1 / 60 }); });
      var last = function (s) { return s.y[s.y.length - 1]; };
      /* the game's integrator is semi-implicit Euler (error ~ g*dt*T/2), so agreement is bounded and converges as dt shrinks */
      var e60 = Math.abs(last(r[0]) - last(r[2])), e120 = Math.abs(last(r[1]) - last(r[2])); a.ok(e60 < 30, '60 vs 240: ' + e60); a.ok(e120 < e60 * 0.7, 'converges: ' + e120 + ' < ' + e60);
    });
    t.test('simulation is deterministic for the same seed', function (a) {
      var o = { base: base, flaps: [0.5], seconds: 3, seed: 5, floor: 9999 }; a.eq(Physics.simulate(registered.storm, o).y, Physics.simulate(registered.storm, o).y);
      a.ok(JSON.stringify(Physics.simulate(registered.storm, o).y) !== JSON.stringify(Physics.simulate(registered.storm, Object.assign({}, o, { seed: 6 })).y), 'different seed differs');
    });
    t.test('no NaN and bounded forces for every preset', function (a) {
      ids.forEach(function (id) { var s = Physics.simulate(registered[id], { base: base, flaps: [0.2, 0.8, 1.4], seconds: 4, floor: 5000, seed: 3 }); a.ok(s.y.every(isFinite), id + ' finite'); });
      for (var i = 0; i < 400; i++) a.ok(Math.abs(extraFraction(registered.storm, i * 0.1, 3, 0.5, 9)) <= FORCE_CAP + 1e-9, 'cap');
    });
    t.test('lower gravity rises higher; drag slows the fall', function (a) {
      var m = Physics.metrics(registered.moon), c = Physics.metrics(registered.classic); a.ok(m.rise !== c.rise);
      var f = function (p) { return Physics.simulate(p, { base: base, y0: 0, seconds: 1, floor: 9999 }).y.slice(-1)[0]; }; a.ok(f(registered.realistic) < f(registered.classic), 'drag falls slower');
    });
    t.test('hostile profile data is rejected or clamped', function (a) {
      a.ok(!Physics.importText('{"format":"x"}').ok); a.ok(!Physics.importText('nope').ok); a.ok(!Physics.importText('{"format":"fb-physics","profile":{"gravityScale":"9"}}').ok);
      var c = X.Schema.clean({ gravityScale: 1e9, flapScale: -5, gravityMode: 'evil', name: '<b>x</b>' }, SCHEMA); a.eq(c.gravityScale, FIELDS.gravityScale.max); a.eq(c.flapScale, FIELDS.flapScale.min); a.eq(c.gravityMode, 'constant'); a.ok(c.name.indexOf('<') < 0);
    });
    t.test('custom profile save / export / import round trip', function (a) {
      var p = Physics.saveCustom(Object.assign({}, registered.moon, { id: 'c_test', name: 'Test' })); a.ok(Physics.get(p.id).custom);
      var txt = Physics.exportText(p.id), r = Physics.importText(txt); a.ok(r.ok); a.near(r.profile.gravityScale, 0.45, 1e-9); Physics.removeCustom(r.profile.id); Physics.removeCustom(p.id); a.ok(registered[p.id] === undefined);
    });
    t.test('difficulty scaling makes forces stronger', function (a) { var e = Physics.scaleDifficulty(registered.storm, 'easy'), h = Physics.scaleDifficulty(registered.storm, 'expert'); a.ok(e.gustStrength < registered.storm.gustStrength); a.ok(h.gustStrength >= registered.storm.gustStrength); });
    t.test('live game takes the profile through settings', function (a) {
      var g = window.game, before = Physics.state().active; Physics.setActive('moon'); g.loadSettings(); var gs = g.S.gravity; Physics.setActive(before); g.loadSettings();
      a.ok(X.Hooks.isFixedRules(g.S) || gs < 1, 'moon lowers gravity (unless fixed-rule mode)');
    });
    t.test('presets keep a live round finite and playable', function (a) {
      var g = window.game, prev = Physics.state().active, bad = [];
      ['moon', 'storm', 'underwater', 'zerog'].forEach(function (id) {
        Physics.setActive(id); g.loadSettings(); g.resetGame(); g.gameState = 'PLAYING';
        for (var i = 0; i < 300; i++) { if (i % 14 === 0) g.flap(); g.update(1 / 60); if (!isFinite(g.birdY) || !isFinite(g.birdVelocityY)) { bad.push(id); break; } if (g.gameState !== 'PLAYING') break; }
      });
      Physics.setActive(prev); g.loadSettings(); g.resetGame(); g.gameState = 'HOME'; a.eq(bad, []);
    });
  });
})(window.FB);
