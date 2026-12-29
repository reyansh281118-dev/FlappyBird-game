/*
 * x/studio.js - Level Studio engine, a layer over the base level system (FB.Levels): the same saved levels and the same draft,
 * with generators, safe transforms, a validator that uses the game's own geometry, undo/redo and file import/export.
 * A level is FB.Levels' {name, gap, speed, spacing, pipes:[0..35]} (0 = gap high, 35 = low). Nothing here keeps a second copy.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util, L = FB.Levels, STEPS = L.STEPS;

  var PATTERNS = {
    wave: function (n, r) { var ph = r.next() * 6.28, amp = 8 + r.int(0, 8); return range(n, function (i) { return 17 + Math.sin(i * 0.7 + ph) * amp; }); },
    stairs: function (n, r) { var dir = r.next() < 0.5 ? 1 : -1, v = dir > 0 ? 6 : 28; return range(n, function (i) { if (i && i % 3 === 0) v += dir * 5; if (v > 30 || v < 5) { dir = -dir; v += dir * 10; } return v; }); },
    zigzag: function (n) { return range(n, function (i) { return i % 2 ? 24 : 10; }); },
    tunnel: function (n, r) { var c = r.int(10, 24); return range(n, function () { return c + r.int(-2, 2); }); },
    random: function (n, r) { return range(n, function () { return r.int(3, 32); }); },
    world: function (n, r, o) { return X.World.generate({ seed: o.seed || 'studio', biome: o.biome || 'meadow', difficulty: o.difficulty == null ? 0.4 : o.difficulty, length: n }).map(function (e) { return Math.round(e.frac * STEPS); }); }
  };
  function range(n, f) { var o = []; for (var i = 0; i < n; i++) o.push(f(i)); return o; }
  function clampPipes(a) { return a.map(function (v) { return U.clamp(Math.round(U.num(v, 17)), 0, STEPS); }); }

  var S = X.Studio = {
    PATTERNS: Object.keys(PATTERNS), MAX_IMPORT_BYTES: 20000,
    generate: function (kind, n, seed, o) {
      if (!PATTERNS[kind]) return null; n = U.clamp(U.int(n, 20), L.MIN_PIPES, L.MAX_PIPES); var pipes = clampPipes(PATTERNS[kind](n, X.rng(U.hash(String(seed || 'studio')) + n), Object.assign({ seed: seed }, o || {}))); return S.limitSteps(pipes);
    },
    /* the largest climb (in steps) the bird can make between two neighbouring pipes, from the live game geometry */
    maxClimb: function (lv) { var g = window.game, geo = L.geometry(g, L.sanitize(lv)), per = geo.avail > 0 ? geo.avail / STEPS : 1; return Math.max(1, Math.floor(geo.maxRise / per)); },
    /* make every climb at most `climb` steps; falling is free */
    limitSteps: function (pipes, climb) { climb = climb || S.maxClimb(L.blank()); var o = pipes.slice(); for (var i = 1; i < o.length; i++) if (o[i - 1] - o[i] > climb) o[i] = o[i - 1] - climb; return clampPipes(o); },
    transform: function (lv, op, arg) {
      var p = lv.pipes.slice(), r = X.rng(U.hash(String(arg || 'x')));
      if (op === 'reverse') p.reverse(); else if (op === 'mirror') p = p.map(function (v) { return STEPS - v; });
      else if (op === 'shift') p = p.map(function (v) { return v + U.int(arg, 0); });
      else if (op === 'scale') { var k = U.clamp(U.num(arg, 1), 0.2, 2); p = p.map(function (v) { return 17.5 + (v - 17.5) * k; }); }
      else if (op === 'smooth') p = p.map(function (v, i) { var a = p[i - 1] == null ? v : p[i - 1], b = p[i + 1] == null ? v : p[i + 1]; return (a + 2 * v + b) / 4; });
      else if (op === 'jitter') p = p.map(function (v) { return v + r.int(-2, 2); });
      else if (op === 'append') p = p.concat(S.generate(arg || 'wave', 10, 'app' + p.length)); else if (op === 'trim') p = p.slice(0, Math.max(L.MIN_PIPES, p.length - U.int(arg, 5)));
      else return lv;
      return Object.assign({}, lv, { pipes: S.limitSteps(clampPipes(p), S.maxClimb(lv)).slice(0, L.MAX_PIPES) });
    },
    /* numbers for the validator card */
    analyse: function (lv) {
      lv = L.sanitize(lv); var steps = [], i; for (i = 1; i < lv.pipes.length; i++) steps.push(lv.pipes[i] - lv.pipes[i - 1]);
      var climb = S.maxClimb(lv), ups = steps.map(function (s) { return -s; }), steep = []; ups.forEach(function (u, k) { if (u > climb) steep.push(k + 2); });
      var abs = steps.map(Math.abs), avg = U.mean(abs), mx = abs.length ? Math.max.apply(null, abs) : 0, load = avg / Math.max(1, climb);
      var rating = steep.length ? 'Impossible spots' : load < 0.25 ? 'Easy' : load < 0.5 ? 'Medium' : load < 0.8 ? 'Hard' : 'Extreme';
      return { count: lv.pipes.length, avgStep: avg, maxStep: mx, maxClimb: climb, steep: steep, rating: rating, ok: !steep.length, seconds: lv.pipes.length * L.geometry(window.game, lv).secPerPipe };
    },
    /* ---- files ---- */
    exportText: function (lv) { lv = L.sanitize(lv); return JSON.stringify({ type: 'fb-level', v: 1, name: lv.name, gap: lv.gap, speed: lv.speed, spacing: lv.spacing, pipes: lv.pipes }); },
    importText: function (text) {
      if (typeof text !== 'string' || text.length > S.MAX_IMPORT_BYTES) return { ok: false, error: 'File is too large or not text.' };
      var o; try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'Not valid JSON.' }; }
      if (Array.isArray(o)) return S.importMany(o); if (!U.isObj(o) || o.type !== 'fb-level' || !Array.isArray(o.pipes) || o.pipes.length < L.MIN_PIPES) return { ok: false, error: 'This is not a level file.' };
      if (o.pipes.length > L.MAX_PIPES * 2) return { ok: false, error: 'Too many pipes.' }; return { ok: true, levels: [L.sanitize(o)] };
    },
    importMany: function (arr) { var ok = arr.slice(0, 20).filter(function (o) { return U.isObj(o) && Array.isArray(o.pipes) && o.pipes.length >= L.MIN_PIPES; }).map(L.sanitize); return ok.length ? { ok: true, levels: ok } : { ok: false, error: 'No levels found.' }; },
    exportAll: function () { return JSON.stringify(L.list().map(function (l) { return { type: 'fb-level', v: 1, name: l.name, gap: l.gap, speed: l.speed, spacing: l.spacing, pipes: l.pipes }; })); },
    saveImported: function (levels) { var n = 0; levels.forEach(function (lv) { if (L.save(lv, true)) n++; }); X.Bus.emit('studio:change'); return n; },
    duplicate: function (id) { var lv = L.get(id); if (!lv) return null; var c = Object.assign({}, lv, { name: L.cleanName(lv.name + ' copy') }); delete c.id; delete c.res; var s = L.save(c, true); X.Bus.emit('studio:change'); return s; },
    rename: function (id, name) { var lv = L.get(id); if (!lv) return false; lv.name = L.cleanName(name) || lv.name; L.save(lv); X.Bus.emit('studio:change'); return true; },
    remove: function (id) { L.remove(id); X.Bus.emit('studio:change'); },
    /* play or test a level from anywhere (same steps as the editor's own buttons) */
    play: function (lv, opts) {
      var g = window.game; L.begin(lv, opts || {}); X.Kit.popAll(); if (FB.Menu && FB.Menu.isBlocked && FB.Menu.isBlocked() && FB.Menu.close) FB.Menu.close();
      g.isPaused = false; g.loadSettings(); g.resetGame(); g.gameState = 'WAITING'; g.transitionAlpha = 0;
    },
    /* snapshot undo/redo of a level while it is edited */
    history: function (start) {
      var past = [JSON.stringify(start)], at = 0;
      return { push: function (lv) { var s = JSON.stringify(lv); if (s === past[at]) return; past = past.slice(0, at + 1); past.push(s); if (past.length > 60) past.shift(); at = past.length - 1; },
        undo: function () { if (at > 0) at--; return JSON.parse(past[at]); }, redo: function () { if (at < past.length - 1) at++; return JSON.parse(past[at]); }, canUndo: function () { return at > 0; }, canRedo: function () { return at < past.length - 1; } };
    }
  };

  X.Test.suite('studio', function (t) {
    var lv0 = function () { return L.sanitize({ name: 'T', speed: 1.8, spacing: 0.7, gap: 0.6, pipes: [5, 35, 5, 35, 5, 35, 5] }); };   // fast and tight: the climbs are too big
    t.test('every generator makes valid, climbable levels', function (a) {
      S.PATTERNS.forEach(function (k) { var p = S.generate(k, 25, 'seed', { difficulty: 0.6 }); a.eq(p.length, 25, k); a.ok(p.every(function (v) { return v >= 0 && v <= STEPS && v === Math.round(v); }), k); a.ok(S.analyse({ pipes: p }).ok, k + ' passable'); a.eq(S.generate(k, 25, 'seed', { difficulty: 0.6 }), p, k + ' deterministic'); });
      a.eq(S.generate('nope', 10), null); a.eq(S.generate('wave', 9999, 'x').length, L.MAX_PIPES);
    });
    t.test('the validator finds impossible climbs and limitSteps repairs them', function (a) { var an = S.analyse(lv0()); a.eq(an.ok, false); a.ok(an.steep.length > 0); a.eq(an.rating, 'Impossible spots'); var l0 = lv0(), fixed = S.limitSteps(l0.pipes, S.maxClimb(l0)); a.ok(S.analyse(Object.assign({}, l0, { pipes: fixed })).ok); });
    t.test('transforms keep the range, the count limits and passability', function (a) {
      var lv = { pipes: S.generate('wave', 20, 'a') }; ['reverse', 'mirror', 'smooth', 'jitter'].forEach(function (op) { var o = S.transform(lv, op, 'x'); a.eq(o.pipes.length, 20, op); a.ok(o.pipes.every(function (v) { return v >= 0 && v <= STEPS; }), op); a.ok(S.analyse(o).ok, op); });
      a.eq(S.transform(lv, 'append').pipes.length, 30); a.eq(S.transform(lv, 'trim', 5).pipes.length, 15); a.eq(S.transform({ pipes: [1, 2, 3, 4] }, 'trim', 50).pipes.length, L.MIN_PIPES); a.eq(S.transform(lv, 'bogus'), lv);
      a.eq(S.transform({ pipes: [10, 12, 14] }, 'reverse').pipes[0], 14);
    });
    t.test('import accepts levels and rejects hostile files', function (a) {
      var txt = S.exportText({ name: 'Round Trip', pipes: [10, 12, 14, 13] }), r = S.importText(txt); a.ok(r.ok); a.eq(r.levels[0].pipes, [10, 12, 14, 13]); a.eq(r.levels[0].name, 'Round Trip');
      a.eq(S.importText('{bad').ok, false); a.eq(S.importText('{"type":"other","pipes":[1,2,3]}').ok, false); a.eq(S.importText('x'.repeat(S.MAX_IMPORT_BYTES + 1)).ok, false);
      var h = S.importText(JSON.stringify({ type: 'fb-level', name: '<img onerror=x>', pipes: [999, -5, 'a', 10], gap: 99 })); a.ok(h.ok); a.ok(h.levels[0].pipes.every(function (v) { return v >= 0 && v <= STEPS; })); a.ok(h.levels[0].name.indexOf('<') < 0 && h.levels[0].gap <= L.RANGE.gap[1]);
      a.eq(S.importText('[]').ok, false); a.eq(S.importText(JSON.stringify([{ pipes: [1, 2, 3] }, { pipes: [1] }, 5])).levels.length, 1);
    });
    t.test('library operations use the base level list', function (a) {
      var before = L.list().length, s = L.save({ name: 'Studio test', pipes: [10, 11, 12, 13] }, true); a.ok(s); var d = S.duplicate(s.id); a.ok(d && d.id !== s.id); a.ok(S.rename(d.id, 'Renamed')); a.eq(L.get(d.id).name, 'Renamed'); S.remove(s.id); S.remove(d.id); a.eq(L.list().length, before);
    });
    t.test('undo and redo walk the history', function (a) { var h = S.history({ v: 1 }); h.push({ v: 2 }); h.push({ v: 3 }); a.eq(h.undo().v, 2); a.eq(h.undo().v, 1); a.eq(h.canUndo(), false); a.eq(h.redo().v, 2); h.push({ v: 9 }); a.eq(h.canRedo(), false); a.eq(h.undo().v, 2); });
  });
})(window.FB);
