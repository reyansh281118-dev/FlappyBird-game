/*
 * replay-events.js - Replay System 2.0: shared constants, versions and small helpers. Loaded first of the replay modules.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay = {
    MAGIC: 'FBREPLAY',
    FORMAT: 2,                       // replay file format. 1 was never written to disk (the old clips are video only)
    GAME_VERSION: '2.0.0',
    PHYSICS_VERSION: 1,              // bump when movement or collision code changes
    WORLD_VERSION: 1,                // bump when rules that run during a world/level round change
    TICK: 1 / 60,                   // fixed simulation step, seconds
    SNAP_TICKS: 180,                 // a snapshot every 3 s
    HASH_TICKS: 60,                 // a state checksum every 1 s
    TRACK_TICKS: 3,                  // bird height sample for graphs (20 per second)
    /* input codes: everything that can change the simulation from outside */
    IN: { FLAP: 0, FLAP_IN_STEP: 1, START: 2, ABILITY: 3, RESIZE: 4, SETTINGS: 5, DT: 6 },
    FEATURES: ['fixed-tick-60', 'world-rules', 'custom-level', 'abilities'],
    migrations: {}                   // format number -> function(raw) returning the next format
  };
  R.hash = function (str) {          // FNV-1a, 32 bit: detects corruption and divergence (not a security check)
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16);
  };
  R.physicsHash = function () { var C = FB.C; return R.PHYSICS_VERSION + '-' + R.hash(Object.keys(C).sort().map(function (k) { return k + '=' + JSON.stringify(C[k]); }).join(';')); };
  R.clone = function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); };
  R.time = function (ticks) {
    var s = Math.max(0, ticks * R.TICK), m = Math.floor(s / 60), r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1);
  };
  R.isMain = function (g) { return !!(g && g.canvas && g.canvas.id === 'game'); };
})(window.FB);
