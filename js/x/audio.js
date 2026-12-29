/*
 * x/audio.js - Audio Studio engine: one-tap sound profiles, saved custom profiles, quiet hours and a sound check.
 * A profile is a bundle of the base game's own audio settings (FB.Settings), so applying one is the same as moving those sliders in Settings.
 * Quiet hours lower effects and music at play time without touching the saved settings.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  /* key -> [type, min, max]; the only settings a profile may touch */
  var KEYS = { soundEnabled: ['b'], soundVolume: ['n', 0, 100], musicEnabled: ['b'], musicVolume: ['n', 0, 100], soundPitch: ['n', 0.5, 2], sfxWing: ['b'], sfxPoint: ['b'], sfxHit: ['b'], sfxDie: ['b'], sfxSwoosh: ['b'], milestoneSound: ['b'], hapticScale: ['n', 0, 3] };
  var SFX = [['wing', 'Flap'], ['point', 'Point'], ['hit', 'Hit'], ['die', 'Fall'], ['swooshing', 'Swoosh']];

  X.Store.define('audio', { version: 1, def: { custom: [], quiet: { on: false, from: 22, to: 7, level: 0.4 }, last: 'balanced' } });

  var BUILTIN = [
    { id: 'balanced', name: 'Balanced', desc: 'Everything on at comfortable levels.', v: { soundEnabled: true, soundVolume: 80, musicEnabled: true, musicVolume: 40, soundPitch: 1, sfxWing: true, sfxPoint: true, sfxHit: true, sfxDie: true, sfxSwoosh: true } },
    { id: 'arcade', name: 'Arcade', desc: 'Bright, higher-pitched sounds and louder effects.', v: { soundEnabled: true, soundVolume: 100, musicEnabled: true, musicVolume: 35, soundPitch: 1.25, sfxWing: true, sfxPoint: true, sfxHit: true, sfxDie: true, sfxSwoosh: true } },
    { id: 'deep', name: 'Deep', desc: 'Lower, heavier sounds.', v: { soundEnabled: true, soundVolume: 85, musicEnabled: true, musicVolume: 40, soundPitch: 0.75, sfxWing: true, sfxPoint: true, sfxHit: true, sfxDie: true, sfxSwoosh: true } },
    { id: 'focus', name: 'Focus', desc: 'No music and no flap sound, only points and crashes.', v: { soundEnabled: true, soundVolume: 70, musicEnabled: false, musicVolume: 0, soundPitch: 1, sfxWing: false, sfxPoint: true, sfxHit: true, sfxDie: true, sfxSwoosh: false } },
    { id: 'night', name: 'Night', desc: 'Quiet effects and soft music for late play.', v: { soundEnabled: true, soundVolume: 35, musicEnabled: true, musicVolume: 15, soundPitch: 1, sfxWing: true, sfxPoint: true, sfxHit: true, sfxDie: true, sfxSwoosh: false, hapticScale: 0.5 } },
    { id: 'silent', name: 'Silent', desc: 'All sound off. Vibration stays as set.', v: { soundEnabled: false, musicEnabled: false } }
  ];

  /* keep only known keys with in-range values */
  function cleanValues(v) {
    var out = {}; if (!U.isObj(v)) return out;
    Object.keys(KEYS).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(v, k)) return; var t = KEYS[k]; if (t[0] === 'b') { if (typeof v[k] === 'boolean') out[k] = v[k]; } else { var n = Number(v[k]); if (isFinite(n)) out[k] = U.clamp(n, t[1], t[2]); } });
    return out;
  }
  function cleanQuiet(q) { q = U.isObj(q) ? q : {}; return { on: !!q.on, from: U.clamp(U.int(q.from, 22), 0, 23), to: U.clamp(U.int(q.to, 7), 0, 23), level: U.clamp(U.num(q.level, 0.4), 0, 1) }; }

  var A = X.Audio = {
    KEYS: KEYS, SFX: SFX, builtin: BUILTIN, cleanValues: cleanValues,
    profiles: function () { return BUILTIN.concat(X.Store.get('audio').custom.map(function (c) { return { id: c.id, name: c.name, desc: 'Your saved profile.', v: cleanValues(c.v), custom: true }; })); },
    get: function (id) { return A.profiles().filter(function (p) { return p.id === id; })[0] || null; },
    /* apply a bundle through FB.Settings (persisted like any change in Settings) */
    apply: function (id) { var p = A.get(id); if (!p) return false; Object.keys(p.v).forEach(function (k) { FB.Settings.set(k, p.v[k]); }); X.Store.update('audio', function (s) { s.last = id; return s; }); X.Bus.emit('audio:change'); return true; },
    current: function () { var o = {}; Object.keys(KEYS).forEach(function (k) { o[k] = FB.Settings.values[k]; }); return cleanValues(o); },
    /* the profile that matches the current settings exactly, if any */
    matching: function () { var cur = A.current(); var m = A.profiles().filter(function (p) { return Object.keys(p.v).every(function (k) { return cur[k] === p.v[k]; }); })[0]; return m ? m.id : null; },
    saveCurrent: function (name) {
      var n = U.sanitizeText(name, 20); if (!n) return null; var s = X.Store.get('audio'); if (s.custom.length >= 12) return null; var id = 'a' + Date.now().toString(36);
      X.Store.update('audio', function (st) { st.custom.push({ id: id, name: n, v: A.current() }); return st; }); X.Bus.emit('audio:change'); return id;
    },
    remove: function (id) { X.Store.update('audio', function (s) { s.custom = s.custom.filter(function (c) { return c.id !== id; }); return s; }); X.Bus.emit('audio:change'); },
    exportProfile: function (id) { var p = A.get(id); return p ? JSON.stringify({ type: 'fb-audio', v: 1, name: p.name, values: p.v }) : null; },
    importProfile: function (text) {
      if (typeof text !== 'string' || text.length > 4000) return null; var o; try { o = JSON.parse(text); } catch (e) { return null; } if (!U.isObj(o) || o.type !== 'fb-audio') return null; var v = cleanValues(o.values); if (!Object.keys(v).length) return null;
      var s = X.Store.get('audio'); if (s.custom.length >= 12) return null; var id = 'a' + Date.now().toString(36); X.Store.update('audio', function (st) { st.custom.push({ id: id, name: U.sanitizeText(o.name, 20) || 'Imported', v: v }); return st; }); X.Bus.emit('audio:change'); return id;
    },
    /* quiet hours */
    quiet: function () { return cleanQuiet(X.Store.get('audio').quiet); },
    setQuiet: function (p) { X.Store.update('audio', function (s) { s.quiet = cleanQuiet(Object.assign({}, s.quiet, p)); return s; }); X.Bus.emit('audio:change'); },
    /* pure: is `hour` inside from..to (a window may wrap past midnight; from == to means never) */
    inQuiet: function (q, hour) { if (!q.on || q.from === q.to) return false; return q.from < q.to ? hour >= q.from && hour < q.to : hour >= q.from || hour < q.to; },
    quietGain: function (d) { var q = A.quiet(); return A.inQuiet(q, (d || new Date()).getHours()) ? q.level : 1; },
    test: function (name) { var g = window.game; if (g && g.S) { var s = g.S.soundEnabled; return FB.Audio.play(name, Math.max(0, Math.min(100, FB.Settings.values.soundVolume)) / 100 * A.quietGain()) !== false && s !== undefined; } return false; },
    status: function () { var a = FB.Audio; return { available: !!a.available, unlocked: !!a.unlocked, state: a.ctx ? a.ctx.state : 'none', sounds: Object.keys(a.buffers || {}).length, failed: (a.failed || []).length, played: a.playCount || 0, last: a.lastPlayed || '' }; }
  };

  /* quiet hours lower this round's effects volume and the music, never the stored settings */
  X.Hooks.contribute('audio-quiet', function (S) { var k = A.quietGain(); if (k < 1) S.soundVolume = Math.round(S.soundVolume * k); }, 90);
  if (FB.Music && FB.Music.sync) { var baseSync = FB.Music.sync; FB.Music.sync = function (on, vol, tune) { return baseSync.call(this, on, vol * A.quietGain(), tune); }; }

  X.Test.suite('audio', function (t) {
    t.test('quiet window handles midnight wrap, equal ends and the off switch', function (a) {
      var q = { on: true, from: 22, to: 7 }; a.ok(A.inQuiet(q, 23)); a.ok(A.inQuiet(q, 0)); a.ok(A.inQuiet(q, 6)); a.eq(A.inQuiet(q, 7), false); a.eq(A.inQuiet(q, 12), false); a.eq(A.inQuiet({ on: true, from: 9, to: 17 }, 8), false); a.ok(A.inQuiet({ on: true, from: 9, to: 17 }, 9));
      a.eq(A.inQuiet({ on: true, from: 5, to: 5 }, 5), false); a.eq(A.inQuiet({ on: false, from: 22, to: 7 }, 23), false);
    });
    t.test('only audio keys with valid values survive cleaning', function (a) { var c = cleanValues({ soundVolume: 999, soundPitch: 'x', musicEnabled: 'yes', sfxWing: false, autopilot: true, gravity: 5, __proto__: { x: 1 } }); a.eq(c, { soundVolume: 100, sfxWing: false }); a.eq(cleanValues(null), {}); });
    t.test('built-in profiles are valid and apply through Settings, then restore', function (a) {
      var keep = A.current(); BUILTIN.forEach(function (p) { a.eq(cleanValues(p.v), p.v, p.id); a.ok(Object.keys(p.v).length >= 2); });
      a.ok(A.apply('arcade')); a.eq(FB.Settings.values.soundPitch, 1.25); a.eq(A.matching(), 'arcade'); a.ok(A.apply('focus')); a.eq(FB.Settings.values.sfxWing, false); a.eq(A.apply('nope'), false);
      Object.keys(keep).forEach(function (k) { FB.Settings.set(k, keep[k]); });
    });
    t.test('save, export, import and remove custom profiles', function (a) {
      var keep = X.Store.get('audio'), id = A.saveCurrent('<b>Mine</b>'); a.ok(id); a.ok(A.get(id).name.indexOf('<') < 0); var txt = A.exportProfile(id), id2 = A.importProfile(txt); a.ok(id2); a.eq(A.get(id2).v, A.get(id).v);
      a.eq(A.importProfile('{"type":"x"}'), null); a.eq(A.importProfile('x'.repeat(5000)), null); a.eq(A.importProfile(JSON.stringify({ type: 'fb-audio', values: { evil: 1 } })), null); a.eq(A.saveCurrent('   '), null); A.remove(id); A.remove(id2); a.eq(A.get(id), null); X.Store.set('audio', keep);
    });
    t.test('quiet settings are clamped', function (a) { var keep = X.Store.get('audio'); A.setQuiet({ on: true, from: 99, to: -4, level: 7 }); var q = A.quiet(); a.eq(q.from, 23); a.eq(q.to, 0); a.eq(q.level, 1); X.Store.set('audio', keep); });
  });
})(window.FB);
