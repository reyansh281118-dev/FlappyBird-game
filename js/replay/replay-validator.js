/*
 * replay-validator.js - imported files are untrusted: rebuild them from known fields with type and size limits,
 * and decide whether they can be played by this version of the game.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay, IN = R.IN;

  function fail(msg) { var e = new Error(msg); e.replay = true; throw e; }
  function num(v, lo, hi, what) { if (typeof v !== 'number' || !isFinite(v) || v < lo || v > hi) fail('Bad value in replay: ' + what); return v; }
  function int(v, lo, hi, what) { num(v, lo, hi, what); if (Math.floor(v) !== v) fail('Bad value in replay: ' + what); return v; }
  function str(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }
  function arr(v, max, what) { if (!Array.isArray(v) || v.length > max) fail('Bad or oversized list in replay: ' + what); return v; }
  function obj(v, what) { if (!v || typeof v !== 'object' || Array.isArray(v)) fail('Missing part in replay: ' + what); return v; }
  function prim(v) { return typeof v === 'boolean' || (typeof v === 'number' && isFinite(v)) || (typeof v === 'string' && v.length <= 80); }

  function settings(s, full) {
    var out = {}, D = FB.DEFAULTS, k;
    obj(s, 'settings');
    for (k in D) if (Object.prototype.hasOwnProperty.call(s, k) && typeof s[k] === typeof D[k] && prim(s[k])) out[k] = s[k];
    if (typeof s.modeId === 'string') out.modeId = str(s.modeId, 24);
    if (typeof s.worldActive === 'boolean') out.worldActive = s.worldActive;
    if (full) for (k in D) if (!(k in out)) out[k] = D[k];
    return out;
  }

  var STATES = { WAITING: 1, PLAYING: 1, GAME_OVER: 1, PANEL_SLIDING: 1 };
  var TEXT_FIELDS = { gameState: 1, roundEndCause: 1, flashColor: 1 };
  function snapshot(s) {
    obj(s, 'snapshot'); obj(s.v, 'snapshot state');
    var v = {};
    R.Snapshots.FIELDS.forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(s.v, k)) return;
      var x = s.v[k];
      if (TEXT_FIELDS[k]) { if (typeof x === 'string') v[k] = x.slice(0, 40); }
      else if (typeof x === 'boolean' || (typeof x === 'number' && isFinite(x))) v[k] = x;
    });
    if (!STATES[v.gameState]) fail('Bad game state in replay');
    int(v.currentBirdColor, 0, 14, 'bird'); int(v.birdFrame, 0, 2, 'bird frame'); num(v.pipeSpacing, 1, 1e5, 'pipe spacing');
    var out = {
      v: v,
      p: arr(s.p, 32, 'pipes').map(function (a) {
        arr(a, 8, 'pipe');
        return [num(a[0], -1e7, 2e9, 'pipe x'), num(a[1], -1e6, 1e6, 'pipe y'), num(a[2], -1e6, 1e6, 'pipe offset'), a[3] ? 1 : 0, int(a[4], 0, 64, 'pipe colour'), num(a[5], 1, 8192, 'pipe width'), num(a[6], 1, 16384, 'pipe height'), int(a[7], -2, 60, 'pipe index')];
      }),
      r: arr(s.r, 4, 'random state').map(function (x) { return num(x, 0, 1e18, 'random state'); }),
      m: null, a: null, S: settings(s.S || {}, false),
      br: arr(s.br, 4, 'hitbox').map(function (x) { return num(x, -1e6, 1e6, 'hitbox'); }),
      w: !!s.w
    };
    if (s.m) { var m = {}; ['rs', 'stage', 'rev', 'nextFlip', 'flash', 'banner', 'bannerText', 'perfect', 'bestPerfect', 'lastScore', 'won', 'phase'].forEach(function (k) { if (prim(s.m[k])) m[k] = s.m[k]; }); int(m.phase || 0, 0, 3, 'boss phase'); out.m = m; }
    if (s.a) {
      var a = { cd: num(s.a.cd || 0, -1, 1e4, 'ability'), active: num(s.a.active || 0, -1, 1e4, 'ability'), type: typeof s.a.type === 'string' ? str(s.a.type, 12) : 0, saved: null };
      if (s.a.saved) { a.saved = {}; ['hitbox', 'gravity', 'slow'].forEach(function (k) { if (prim(s.a.saved[k])) a.saved[k] = s.a.saved[k]; }); }
      out.a = a;
    }
    return out;
  }

  function dims(w, h, il, ir) { return [int(w, 100, 4096, 'width'), int(h, 200, 4096, 'height'), num(il, 0, 500, 'inset'), num(ir, 0, 500, 'inset')]; }

  /* throws with a readable message; returns a clean copy */
  function validate(raw) {
    obj(raw, 'replay');
    if (raw.magic !== R.MAGIC) fail('This is not a Flappy Bird replay');
    var f = raw.format;
    if (typeof f !== 'number') fail('The replay has no format version');
    if (f > R.FORMAT) fail('This replay was made by a newer version of the game (format ' + f + '). Update the game to open it');
    while (f < R.FORMAT) {
      if (!R.migrations[f]) fail('Replay format ' + f + ' is not supported');
      raw = R.migrations[f](raw); f = raw.format;
    }
    var features = arr(raw.features, 20, 'features').map(function (x) { return str(x, 40); });
    features.forEach(function (x) { if (R.FEATURES.indexOf(x) < 0) fail('This replay needs a feature this game does not have: ' + x); });
    var m = obj(raw.meta, 'details'), s = obj(raw.setup, 'setup'), end = obj(raw.end, 'ending');
    var mode = str(m.mode, 24);
    if (!FB.Modes.list.some(function (x) { return x.id === mode; })) fail('This replay uses a world this game does not have: ' + mode);
    var endTick = int(end.tick, 1, 120 * 60 * 60 * 6, 'length');
    var d = dims(s.w, s.h, s.il, s.ir);
    var tick = function (t) { return int(t, 0, endTick, 'time'); };
    var last = 0;
    var out = {
      magic: R.MAGIC, format: R.FORMAT, id: str(m && raw.id, 40).replace(/[^A-Za-z0-9_-]/g, '') || 'r' + Date.now().toString(36),
      gameVersion: str(raw.gameVersion, 20), physics: str(raw.physics, 30), world: int(raw.world, 0, 1000, 'world version'), features: features,
      meta: {
        title: str(m.title, 60), score: num(m.score, 0, 1e7, 'score'), duration: endTick, survival: tick(m.survival), at: num(m.at, 0, 1e14, 'date'),
        mode: mode, modeName: str(m.modeName, 40), sky: str(m.sky, 20), skin: str(m.skin, 30), level: str(m.level, 30), levelId: str(m.levelId, 40),
        bot: !!m.bot, assisted: !!m.assisted, interrupted: !!m.interrupted, fav: !!m.fav, pb: false
      },
      setup: { w: d[0], h: d[1], il: d[2], ir: d[3], S: settings(s.S, true), level: s.level ? FB.Levels.sanitize(s.level) : null, seed: typeof s.seed === 'number' && isFinite(s.seed) ? s.seed >>> 0 : null, start: snapshot(s.start) },
      inputs: arr(raw.inputs, 200000, 'inputs').map(function (e) {
        arr(e, 6, 'input');
        var t = tick(e[0]), c = int(e[1], 0, 6, 'input type');
        if (t < last) fail('Inputs are out of order');
        last = t;
        if (c === IN.RESIZE) return [t, c].concat(dims(e[2], e[3], e[4], e[5]));
        if (c === IN.SETTINGS) return [t, c, settings(e[2], false)];
        if (c === IN.DT) return [t, c, num(e[2], 0, 0.1, 'step')];
        return [t, c];
      }),
      events: arr(raw.events, 20000, 'events').map(function (e) {
        obj(e, 'event');
        var o = { t: tick(e.t), k: str(e.k, 12) };
        ['v', 'n', 'c', 'g', 'px', 'left', 'y', 'vy', 'speed', 'flaps'].forEach(function (k) { if (typeof e[k] === 'number' && isFinite(e[k])) o[k] = e[k]; });
        ['name', 'cause', 'side'].forEach(function (k) { if (typeof e[k] === 'string') o[k] = e[k].slice(0, 60); });
        return o;
      }),
      track: arr(raw.track, 600000, 'track').map(function (y) { return num(y, -1e5, 1e5, 'track'); }),
      snaps: arr(raw.snaps, 8000, 'snapshots').map(function (e) { arr(e, 2, 'snapshot'); return [tick(e[0]), snapshot(e[1])]; }),
      hashes: arr(raw.hashes, 30000, 'checksums').map(function (e) { arr(e, 2, 'checksum'); return [tick(e[0]), str(e[1], 10)]; }),
      marks: arr(raw.marks || [], 200, 'bookmarks').map(function (e) { obj(e, 'bookmark'); return { t: tick(e.t), name: str(e.name, 40) }; }),
      end: { tick: endTick, score: num(end.score, 0, 1e7, 'score'), hash: str(end.hash, 10) },
      stats: { dist: num((raw.stats || {}).dist || 0, 0, 1e12, 'distance'), vert: num((raw.stats || {}).vert || 0, 0, 1e12, 'distance') }
    };
    return out;
  }

  /* '' when this game can reproduce the replay, otherwise why it may not */
  function compatibility(rec) {
    if (rec.physics !== R.physicsHash()) return 'Recorded with different game physics (version ' + rec.gameVersion + '). Playback would not match, so it is turned off. Details and statistics are still available.';
    if (rec.world !== R.WORLD_VERSION && rec.meta.mode !== 'classic') return 'Recorded with different world rules (version ' + rec.gameVersion + '). Playback would not match, so it is turned off.';
    return '';
  }

  R.Validator = { validate: validate, compatibility: compatibility };
})(window.FB);
