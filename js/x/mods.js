/*
 * x/mods.js - Modding Center engine. Mods are DATA ONLY: a JSON file that adds biomes, weather presets, physics profiles, levels and
 * translated texts. Nothing in a mod is ever evaluated or loaded as code. Every field goes through the same sanitisers the built-in
 * registries use, anything unknown is dropped and reported, and a mod can never replace a built-in item (it is skipped as a conflict).
 * Installed mods live in IndexedDB (store 'mods'); the small index (order, enabled flags) is a normal versioned document.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util, L = FB.Levels;

  X.Store.define('mods', { version: 1, def: { order: [], enabled: {} } });
  var LIMITS = { bytes: 80000, perKind: 20, strings: 200, text: 200 };
  var KINDS = ['biomes', 'weather', 'physics', 'levels', 'strings'];
  var owned = {};                      // modId -> {biomes:[], weather:[], physics:[], strings:{lang:[keys]}}
  var cache = {};                      // modId -> installed record (sanitised)

  var M = X.Mods = {
    KINDS: KINDS, LIMITS: LIMITS, ready: null,
    /* parse + sanitise a mod file. Returns {ok, mod, notes[]} or {ok:false, error}. Never throws, never executes anything. */
    parse: function (text) {
      if (typeof text !== 'string') return { ok: false, error: 'Not text.' }; if (text.length > LIMITS.bytes) return { ok: false, error: 'This file is too large (limit ' + Math.round(LIMITS.bytes / 1000) + ' KB).' };
      var o; try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'This is not valid JSON.' }; }
      if (!U.isObj(o) || o.type !== 'fb-mod') return { ok: false, error: 'This is not a mod file (missing "type": "fb-mod").' };
      if (!/^[a-z0-9-]{3,32}$/.test(String(o.id || ''))) return { ok: false, error: 'The mod id must be 3 to 32 characters: lowercase letters, digits and dashes.' };
      var notes = [], c = U.isObj(o.content) ? o.content : {}, out = { biomes: [], weather: [], physics: [], levels: [], strings: {} };
      Object.keys(c).forEach(function (k) { if (KINDS.indexOf(k) < 0) notes.push('Ignored unknown content "' + U.sanitizeText(k, 20) + '".'); });
      Object.keys(o).forEach(function (k) { if (['type', 'id', 'name', 'version', 'author', 'desc', 'content', 'v'].indexOf(k) < 0) notes.push('Ignored unknown field "' + U.sanitizeText(k, 20) + '".'); });
      function list(kind, fn) { var a = Array.isArray(c[kind]) ? c[kind] : []; if (a.length > LIMITS.perKind) notes.push('Only the first ' + LIMITS.perKind + ' ' + kind + ' are used.'); a.slice(0, LIMITS.perKind).forEach(function (d, i) { var r = U.isObj(d) ? fn(d) : null; if (r) out[kind].push(r); else notes.push('Skipped ' + kind + ' #' + (i + 1) + ' (invalid).'); }); }
      list('biomes', function (d) { return /^[a-z0-9_-]{1,30}$/.test(d.id || '') ? { id: d.id, name: U.sanitizeText(d.name || d.id, 24), desc: U.sanitizeText(d.desc, 80), envTime: d.envTime, weather: d.weather, weatherAmount: d.weatherAmount, backdrop: d.backdrop, pipeColor: d.pipeColor, deco: d.deco, tint: d.tint, sky: d.sky, speed: d.speed, moving: d.moving } : null; });
      list('weather', function (d) { return /^[a-z0-9_-]{2,24}$/.test(d.id || '') ? { id: d.id, name: U.sanitizeText(d.name || d.id, 30), desc: U.sanitizeText(d.desc, 80), base: d.base, amount: d.amount, fog: d.fog, sand: d.sand, clouds: d.clouds, storm: d.storm, wind: d.wind, dark: d.dark, season: d.season } : null; });
      list('physics', function (d) { return typeof d.id === 'string' && !X.Physics.validate(d).length ? X.Schema.clean(d, X.Physics.schema) : null; });
      list('levels', function (d) { return Array.isArray(d.pipes) && d.pipes.length >= L.MIN_PIPES && d.pipes.length <= L.MAX_PIPES * 2 ? L.sanitize(d) : null; });
      var sc = 0; U.isObj(c.strings) && Object.keys(c.strings).slice(0, 6).forEach(function (lang) {
        if (!/^[a-z]{2,3}$/.test(lang) || !U.isObj(c.strings[lang])) return; var d = {};
        Object.keys(c.strings[lang]).forEach(function (k) { if (sc >= LIMITS.strings) return; if (/^mod\.[a-z0-9_.-]{1,60}$/.test(k) && typeof c.strings[lang][k] === 'string') { d[k] = U.sanitizeText(c.strings[lang][k], LIMITS.text); sc++; } else notes.push('Skipped text key "' + U.sanitizeText(k, 30) + '" (keys must start with mod.).'); });
        out.strings[lang] = d;
      });
      var total = KINDS.reduce(function (n, k) { return n + (k === 'strings' ? sc : out[k].length); }, 0); if (!total) return { ok: false, error: 'The mod contains nothing usable.' };
      return { ok: true, notes: notes, mod: { id: o.id, name: U.sanitizeText(o.name, 40) || o.id, version: U.sanitizeText(o.version, 12) || '1.0', author: U.sanitizeText(o.author, 30), desc: U.sanitizeText(o.desc, 160), content: out, size: text.length, installed: Date.now() } };
    },
    counts: function (mod) { var c = mod.content; return { biomes: c.biomes.length, weather: c.weather.length, physics: c.physics.length, levels: c.levels.length, strings: Object.keys(c.strings).reduce(function (n, l) { return n + Object.keys(c.strings[l]).length; }, 0) }; },
    /* register one mod's content; returns what was skipped because of a conflict */
    activate: function (mod) {
      var own = owned[mod.id] = { biomes: [], weather: [], physics: [], strings: {} }, conflicts = [], c = mod.content;
      c.biomes.forEach(function (d) { if (X.World.biomes().some(function (b) { return b.id === d.id; })) return conflicts.push('biome ' + d.id); if (X.World.registerBiome(d)) own.biomes.push(d.id); });
      c.weather.forEach(function (d) { if (X.Weather.hasPreset(d.id)) return conflicts.push('weather ' + d.id); if (X.Weather.registerPreset(d)) own.weather.push(d.id); });
      c.physics.forEach(function (d) { if (X.Physics.profiles().some(function (p) { return p.id === d.id; })) return conflicts.push('physics ' + d.id); X.Physics.registerProfile(d); own.physics.push(d.id); });
      Object.keys(c.strings).forEach(function (lang) { var keys = Object.keys(c.strings[lang]).filter(function (k) { return !(X.strings[lang] && X.strings[lang][k] !== undefined); }); X.addStrings(lang, keys.reduce(function (o, k) { o[k] = c.strings[lang][k]; return o; }, {})); own.strings[lang] = keys; });
      X.Bus.emit('mods:change'); return conflicts;
    },
    deactivate: function (id) {
      var own = owned[id]; if (!own) return; own.biomes.forEach(X.World.unregisterBiome); own.weather.forEach(X.Weather.removePreset); own.physics.forEach(X.Physics.unregisterProfile);
      Object.keys(own.strings).forEach(function (lang) { own.strings[lang].forEach(function (k) { if (X.strings[lang]) delete X.strings[lang][k]; }); }); delete owned[id]; X.Bus.emit('mods:change');
    },
    list: function () { var idx = X.Store.get('mods'); return idx.order.filter(function (id) { return cache[id]; }).map(function (id) { return Object.assign({ enabled: !!idx.enabled[id] }, cache[id]); }); },
    get: function (id) { return cache[id] || null; },
    isEnabled: function (id) { return !!X.Store.get('mods').enabled[id]; },
    /* install (or update) from text; the mod starts enabled */
    install: function (text) {
      var r = M.parse(text); if (!r.ok) return Promise.resolve(r); var mod = r.mod, was = !!cache[mod.id];
      if (!was && Object.keys(cache).length >= 30) return Promise.resolve({ ok: false, error: 'You can keep up to 30 mods.' });
      if (was) M.deactivate(mod.id);
      return X.Store.db.put('mods', mod.id, mod).then(function () {
        cache[mod.id] = mod; X.Store.update('mods', function (s) { if (s.order.indexOf(mod.id) < 0) s.order.push(mod.id); s.enabled[mod.id] = true; return s; }); var conflicts = M.activate(mod);
        return { ok: true, mod: mod, notes: r.notes, conflicts: conflicts, updated: was };
      });
    },
    setEnabled: function (id, on) { if (!cache[id]) return false; var was = M.isEnabled(id); X.Store.update('mods', function (s) { s.enabled[id] = !!on; return s; }); if (on && !was) M.activate(cache[id]); else if (!on && was) M.deactivate(id); return true; },
    uninstall: function (id) { if (!cache[id]) return Promise.resolve(false); M.deactivate(id); delete cache[id]; X.Store.update('mods', function (s) { s.order = s.order.filter(function (x) { return x !== id; }); delete s.enabled[id]; return s; }); return X.Store.db.del('mods', id).then(function () { return true; }); },
    move: function (id, dir) { X.Store.update('mods', function (s) { var i = s.order.indexOf(id), j = i + (dir < 0 ? -1 : 1); if (i < 0 || j < 0 || j >= s.order.length) return s; s.order.splice(j, 0, s.order.splice(i, 1)[0]); return s; }); X.Bus.emit('mods:change'); },
    exportText: function (id) { var m = cache[id]; if (!m) return null; return JSON.stringify({ type: 'fb-mod', v: 1, id: m.id, name: m.name, version: m.version, author: m.author, desc: m.desc, content: m.content }); },
    /* copy a mod's levels into My Levels */
    addLevels: function (id) { var m = cache[id]; if (!m) return 0; var n = 0; m.content.levels.forEach(function (lv) { if (L.save(lv, true)) n++; }); return n; },
    owned: function (id) { return owned[id] || null; },
    /* load every installed mod at start-up (re-reads IndexedDB, re-validates, then activates the enabled ones in order) */
    load: function () {
      var idx = X.Store.get('mods');
      return Promise.all(idx.order.map(function (id) { return X.Store.db.get('mods', id).then(function (rec) { return rec ? M.parse(JSON.stringify({ type: 'fb-mod', id: rec.id, name: rec.name, version: rec.version, author: rec.author, desc: rec.desc, content: rec.content })) : null; }, function () { return null; }); })).then(function (rs) {
        rs.forEach(function (r) { if (r && r.ok) { cache[r.mod.id] = r.mod; if (idx.enabled[r.mod.id]) M.activate(r.mod); } }); return M.list().length;
      });
    }
  };

  /* bundled examples (also the format documentation): installing them uses exactly the same path as a file the player picks */
  M.examples = [
    { type: 'fb-mod', id: 'autumn-pack', name: 'Autumn Pack', version: '1.0', author: 'Flappy Ultimate', desc: 'An autumn biome and a leafy weather preset.', content: {
      biomes: [{ id: 'autumn-woods', name: 'Autumn Woods', desc: 'Orange pines under a low sun.', envTime: 2, weather: 0, backdrop: 3, pipeColor: 1, deco: ['pines', 'hills'], tint: '#d9822b', sky: '#f2b878', speed: 1 }],
      weather: [{ id: 'leaf-fall', name: 'Leaf fall', desc: 'Leaves on a gentle wind.', clouds: 0.4, wind: 0.3, season: 'autumn' }], strings: { en: { 'mod.autumn.hello': 'Welcome to autumn' } } } },
    { type: 'fb-mod', id: 'low-grav-gym', name: 'Low-gravity Gym', version: '1.0', author: 'Flappy Ultimate', desc: 'Two physics profiles for floaty practice.', content: {
      physics: [{ id: 'gym-light', name: 'Gym: Light', desc: 'Very floaty with a touch of drag.', gravityScale: 0.4, flapScale: 0.7, airDragLinear: 0.3 }, { id: 'gym-pulse', name: 'Gym: Pulse', desc: 'Gravity pulses every few seconds.', gravityMode: 'pulse', modeAmp: 0.25, modePeriod: 6 }] } },
    { type: 'fb-mod', id: 'starter-levels', name: 'Starter Levels', version: '1.0', author: 'Flappy Ultimate', desc: 'Three small hand-made levels.', content: {
      levels: [{ name: 'Stairs Up', pipes: [30, 26, 22, 18, 14, 10, 6, 10, 14, 18] }, { name: 'Zig Zag', pipes: [8, 24, 10, 22, 12, 20, 14, 18] }, { name: 'Tunnel', pipes: [17, 18, 17, 16, 17, 18, 17, 16, 17, 18, 17, 16] }] } }
  ].map(function (o) { return JSON.stringify(o); });

  X.Test.suite('mods', function (t) {
    var good = function (extra) { return JSON.stringify(Object.assign({ type: 'fb-mod', id: 'test-mod', name: 'T', content: { weather: [{ id: 'tm-fog', name: 'Fog+', fog: 0.5 }] } }, extra)); };
    t.test('a valid mod parses and is sanitised', function (a) {
      var r = M.parse(good()); a.ok(r.ok); a.eq(r.mod.content.weather[0].id, 'tm-fog'); var h = M.parse(JSON.stringify({ type: 'fb-mod', id: 'evil-mod', name: '<script>x</script>', code: 'alert(1)', content: { weather: [{ id: 'ok-id', name: '<b>x</b>', fog: 99 }], js: 'alert(1)', strings: { en: { 'core.title': 'hacked', 'mod.ok': '<i>fine</i>' } } } }));
      a.ok(h.ok); a.ok(h.mod.name.indexOf('<') < 0); a.ok(h.notes.some(function (n) { return n.indexOf('unknown content') >= 0; })); a.ok(h.notes.some(function (n) { return n.indexOf('unknown field') >= 0; })); a.eq(h.mod.content.strings.en, { 'mod.ok': 'ifine/i' });
    });
    t.test('bad files are rejected with a reason', function (a) {
      ['x', '{', '[]', '{"type":"other"}', JSON.stringify({ type: 'fb-mod', id: 'A B' }), JSON.stringify({ type: 'fb-mod', id: 'empty-mod', content: {} })].forEach(function (s) { a.eq(M.parse(s).ok, false, s.slice(0, 20)); });
      a.eq(M.parse('x'.repeat(LIMITS.bytes + 1)).ok, false); a.eq(M.parse(null).ok, false);
    });
    t.test('prototype pollution keys are inert', function (a) { M.parse('{"type":"fb-mod","id":"proto-mod","__proto__":{"polluted":1},"content":{"weather":[{"id":"pp-x","__proto__":{"polluted":2}}]}}'); a.eq({}.polluted, undefined); });
    t.test('limits: at most 20 per kind', function (a) { var w = []; for (var i = 0; i < 30; i++) w.push({ id: 'w-' + i }); var r = M.parse(JSON.stringify({ type: 'fb-mod', id: 'many-mod', content: { weather: w } })); a.eq(r.mod.content.weather.length, LIMITS.perKind); });
    t.test('invalid physics and levels are skipped', function (a) { var r = M.parse(JSON.stringify({ type: 'fb-mod', id: 'skip-mod', content: { physics: [{ id: 'p1', gravityScale: 'high' }, 5], levels: [{ pipes: [1] }], weather: [{ id: 'ok-w' }] } })); a.ok(r.ok); a.eq(r.mod.content.levels.length, 0); a.ok(r.notes.length >= 2); });
  });
  X.Test.suite('mods-install', function (t) {
    t.test('install, conflict, disable, update and uninstall (async)', function (a) {
      var before = X.Weather.presets().length;
      return M.install(JSON.stringify({ type: 'fb-mod', id: 'it-mod', name: 'IT', content: { weather: [{ id: 'it-fog', name: 'IT fog', fog: 0.4 }, { id: 'rain', name: 'Hijack rain', fog: 1 }], strings: { en: { 'mod.it': 'hello' } } } })).then(function (r) {
        a.ok(r.ok); a.ok(X.Weather.hasPreset('it-fog')); a.eq(X.Weather.preset('rain').name, 'Rain'); a.ok(r.conflicts.indexOf('weather rain') >= 0); a.eq(X.t('mod.it'), 'hello');
        M.setEnabled('it-mod', false); a.eq(X.Weather.hasPreset('it-fog'), false); a.eq(X.t('mod.it'), 'mod.it'); M.setEnabled('it-mod', true); a.ok(X.Weather.hasPreset('it-fog'));
        return M.uninstall('it-mod');
      }).then(function (ok) { a.ok(ok); a.eq(X.Weather.hasPreset('it-fog'), false); a.eq(X.Weather.presets().length, before); a.eq(M.get('it-mod'), null); });
    });
  });
})(window.FB);
