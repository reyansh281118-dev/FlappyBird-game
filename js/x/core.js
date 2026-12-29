/*
 * x/core.js - foundation of the "Ultimate" expansion (namespace FB.X).
 * Provides: utilities, seeded RNG, event bus, logger, tiny schema validator, feature registry, i18n helper.
 * Every other js/x/* module builds on this file and must not duplicate anything defined here.
 */
(function (FB) {
  'use strict';
  var X = FB.X = FB.X || {};
  X.version = '1.0.0';
  X.schemaVersion = 1;

  /* ---------------------------------------------------------------- utilities */
  var U = X.util = {
    clamp: function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    smoothstep: function (a, b, v) { var t = U.clamp((v - a) / (b - a || 1), 0, 1); return t * t * (3 - 2 * t); },
    num: function (v, d) { v = typeof v === 'string' ? parseFloat(v) : v; return typeof v === 'number' && isFinite(v) ? v : d; },
    int: function (v, d) { return Math.round(U.num(v, d)); },
    round: function (v, places) { var m = Math.pow(10, places || 0); return Math.round(v * m) / m; },
    isObj: function (v) { return v !== null && typeof v === 'object' && !Array.isArray(v); },
    clone: function (v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); },
    /* merge b into a copy of a; arrays are replaced, objects merged recursively; "__proto__" style keys are ignored */
    merge: function (a, b) {
      var out = U.isObj(a) ? U.clone(a) : {};
      if (!U.isObj(b)) return out;
      Object.keys(b).forEach(function (k) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
        out[k] = U.isObj(b[k]) && U.isObj(out[k]) ? U.merge(out[k], b[k]) : U.clone(b[k]);
      });
      return out;
    },
    uid: function (prefix) { return (prefix || 'x') + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); },
    /* 32-bit FNV-1a hash of a string */
    hash: function (str) {
      var h = 0x811c9dc5; str = String(str);
      for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
      return h >>> 0;
    },
    pad: function (n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; },
    dateKey: function (d) { d = d || new Date(); return d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate()); },
    /* ISO-8601 week key, e.g. 2026-W07 */
    weekKey: function (d) {
      d = new Date((d || new Date()).getTime()); d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
      var w1 = new Date(d.getFullYear(), 0, 4);
      var wk = 1 + Math.round(((d.getTime() - w1.getTime()) / 86400000 - 3 + ((w1.getDay() + 6) % 7)) / 7);
      return d.getFullYear() + '-W' + U.pad(wk);
    },
    seasonKey: function (d) {
      d = d || new Date(); var m = d.getMonth();
      var name = m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
      return d.getFullYear() + '-' + name;
    },
    fmtNum: function (n) { n = Math.round(U.num(n, 0)); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); },
    fmtTime: function (sec) {
      sec = Math.max(0, Math.round(U.num(sec, 0))); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
      return h ? h + 'h ' + U.pad(m) + 'm' : m ? m + 'm ' + U.pad(s) + 's' : s + 's';
    },
    fmtDate: function (ts) { if (!ts) return '-'; var d = new Date(ts); return U.dateKey(d) + ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()); },
    sanitizeText: function (s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max || 40); },
    debounce: function (fn, ms) { var t = 0; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); }; },
    throttle: function (fn, ms) { var last = 0; return function () { var now = Date.now(); if (now - last >= ms) { last = now; return fn.apply(this, arguments); } }; },
    /* percentile of a numeric array (0..100) */
    percentile: function (arr, p) {
      if (!arr.length) return 0; var s = arr.slice().sort(function (a, b) { return a - b; });
      var i = (s.length - 1) * p / 100, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo);
    },
    mean: function (arr) { if (!arr.length) return 0; var t = 0; for (var i = 0; i < arr.length; i++) t += arr[i]; return t / arr.length; },
    stddev: function (arr) { if (arr.length < 2) return 0; var m = U.mean(arr), t = 0; for (var i = 0; i < arr.length; i++) t += (arr[i] - m) * (arr[i] - m); return Math.sqrt(t / (arr.length - 1)); }
  };

  /* ------------------------------------------------------------- seeded RNG */
  /* mulberry32: small, fast, fully deterministic; state is one 32-bit integer so it can be saved and restored */
  function RNG(seed) { this.s = (typeof seed === 'string' ? U.hash(seed) : (seed >>> 0)) || 0x9e3779b9; }
  RNG.prototype.next = function () {
    var t = (this.s = (this.s + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  RNG.prototype.range = function (a, b) { return a + (b - a) * this.next(); };
  RNG.prototype.int = function (a, b) { return a + Math.floor(this.next() * (b - a + 1)); };       // inclusive
  RNG.prototype.chance = function (p) { return this.next() < p; };
  RNG.prototype.pick = function (arr) { return arr[Math.floor(this.next() * arr.length)]; };
  RNG.prototype.weighted = function (items, weightOf) {
    var total = 0, i; for (i = 0; i < items.length; i++) total += Math.max(0, weightOf(items[i]));
    if (total <= 0) return items[0];
    var r = this.next() * total;
    for (i = 0; i < items.length; i++) { r -= Math.max(0, weightOf(items[i])); if (r <= 0) return items[i]; }
    return items[items.length - 1];
  };
  RNG.prototype.shuffle = function (arr) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(this.next() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  RNG.prototype.gauss = function () { var u = 0, v = 0; while (!u) u = this.next(); while (!v) v = this.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  RNG.prototype.fork = function (label) { return new RNG((this.s ^ U.hash(label)) >>> 0); };
  X.RNG = RNG;
  X.rng = function (seed) { return new RNG(seed); };

  /* ------------------------------------------------------------- event bus */
  var handlers = {};
  X.Bus = {
    on: function (name, fn) { (handlers[name] = handlers[name] || []).push(fn); return function () { X.Bus.off(name, fn); }; },
    off: function (name, fn) { var l = handlers[name]; if (!l) return; var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); },
    once: function (name, fn) { var off = X.Bus.on(name, function (d) { off(); fn(d); }); return off; },
    emit: function (name, data) {
      var l = handlers[name]; if (!l) return;
      l.slice().forEach(function (fn) { try { fn(data); } catch (e) { X.log.error('bus:' + name, e); } });
    },
    count: function (name) { return (handlers[name] || []).length; },
    names: function () { return Object.keys(handlers); }
  };

  /* ---------------------------------------------------------------- logger */
  var MAX_LOG = 400, entries = [];
  X.log = {
    LEVELS: { debug: 0, info: 1, warn: 2, error: 3 },
    minLevel: 1,
    add: function (level, tag, msg, extra) {
      var e = { t: Date.now(), level: level, tag: String(tag || ''), msg: msg instanceof Error ? (msg.message || String(msg)) : String(msg), stack: msg instanceof Error ? String(msg.stack || '').split('\n').slice(0, 5).join('\n') : (extra ? String(extra) : '') };
      entries.push(e); if (entries.length > MAX_LOG) entries.shift();
      if (level === 'error' && typeof console !== 'undefined') console.error('[FB.X]', e.tag, e.msg);
      X.Bus.emit('log', e);
      return e;
    },
    debug: function (tag, msg) { if (X.log.minLevel <= 0) X.log.add('debug', tag, msg); },
    info: function (tag, msg) { if (X.log.minLevel <= 1) X.log.add('info', tag, msg); },
    warn: function (tag, msg) { X.log.add('warn', tag, msg); },
    error: function (tag, err) { X.log.add('error', tag, err); },
    all: function () { return entries.slice(); },
    errors: function () { return entries.filter(function (e) { return e.level === 'error'; }); },
    clear: function () { entries.length = 0; X.Bus.emit('log:clear'); },
    text: function () { return entries.map(function (e) { return new Date(e.t).toISOString() + ' ' + e.level.toUpperCase() + ' [' + e.tag + '] ' + e.msg + (e.stack ? '\n' + e.stack : ''); }).join('\n'); }
  };
  window.addEventListener('error', function (ev) { X.log.add('error', 'window', ev.message || 'error', (ev.filename || '') + ':' + (ev.lineno || 0)); });
  window.addEventListener('unhandledrejection', function (ev) { X.log.add('error', 'promise', ev.reason instanceof Error ? ev.reason : String(ev.reason)); });

  /* Run fn and swallow/log any error; returns fallback on failure. Used around every hook into the base game. */
  X.safe = function (tag, fn, fallback) { try { return fn(); } catch (e) { X.log.error(tag, e); return fallback; } };

  /* ------------------------------------------------------------ schema check */
  /*
   * Schema nodes: {type:'number'|'integer'|'string'|'boolean'|'array'|'object'|'enum', min, max, max (len for string), def,
   *                values:[...] (enum), items:node (array), maxItems, props:{k:node} (object), additional:false|true}
   * X.Schema.clean(value, schema) returns a sanitised deep copy with every field coerced or defaulted. It never throws.
   * X.Schema.check(value, schema) returns an array of error strings (empty = valid).
   */
  X.Schema = {
    clean: function (v, s) {
      switch (s.type) {
        case 'number': case 'integer':
          var n = U.num(v, s.def !== undefined ? s.def : 0); if (s.min !== undefined) n = Math.max(s.min, n); if (s.max !== undefined) n = Math.min(s.max, n);
          return s.type === 'integer' ? Math.round(n) : n;
        case 'boolean': return typeof v === 'boolean' ? v : !!s.def;
        case 'string': var str = typeof v === 'string' ? v : (s.def !== undefined ? s.def : ''); return U.sanitizeText(str, s.max || 80) || (s.def || '');
        case 'enum': return s.values.indexOf(v) >= 0 ? v : (s.def !== undefined ? s.def : s.values[0]);
        case 'array':
          var out = []; if (Array.isArray(v)) for (var i = 0; i < v.length && i < (s.maxItems || 1000); i++) out.push(X.Schema.clean(v[i], s.items));
          while (s.minItems && out.length < s.minItems) out.push(X.Schema.clean(undefined, s.items));
          return out;
        case 'object':
          var o = {}, src = U.isObj(v) ? v : {};
          Object.keys(s.props || {}).forEach(function (k) { o[k] = X.Schema.clean(src[k], s.props[k]); });
          return o;
        default: return v;
      }
    },
    check: function (v, s, path) {
      path = path || '$'; var errs = [];
      function bad(msg) { errs.push(path + ': ' + msg); }
      switch (s.type) {
        case 'number': case 'integer':
          if (typeof v !== 'number' || !isFinite(v)) bad('not a finite number');
          else { if (s.type === 'integer' && Math.floor(v) !== v) bad('not an integer'); if (s.min !== undefined && v < s.min) bad('below ' + s.min); if (s.max !== undefined && v > s.max) bad('above ' + s.max); }
          break;
        case 'boolean': if (typeof v !== 'boolean') bad('not a boolean'); break;
        case 'string': if (typeof v !== 'string') bad('not a string'); else if (s.max && v.length > s.max) bad('longer than ' + s.max); else if (s.pattern && !s.pattern.test(v)) bad('format'); break;
        case 'enum': if (s.values.indexOf(v) < 0) bad('not one of ' + s.values.join('|')); break;
        case 'array':
          if (!Array.isArray(v)) bad('not an array');
          else { if (s.maxItems && v.length > s.maxItems) bad('more than ' + s.maxItems + ' items'); if (s.minItems && v.length < s.minItems) bad('fewer than ' + s.minItems + ' items'); v.forEach(function (it, i) { errs.push.apply(errs, X.Schema.check(it, s.items, path + '[' + i + ']')); }); }
          break;
        case 'object':
          if (!U.isObj(v)) bad('not an object');
          else Object.keys(s.props || {}).forEach(function (k) { if (v[k] === undefined && !s.props[k].optional) bad('missing ' + k); else if (v[k] !== undefined) errs.push.apply(errs, X.Schema.check(v[k], s.props[k], path + '.' + k)); });
          break;
        default: break;
      }
      return errs;
    }
  };

  /* -------------------------------------------------------- feature registry */
  /*
   * A feature is one capability with ONE implementation that is reachable from several places (Extras hub + its home screen).
   *   X.register({
   *     id:'physics', title:'Physics Lab', cat:'Gameplay', icon:'physics', desc:'...',
   *     keywords:['gravity','drag'], available:function(){return true;},          // optional availability test
   *     panel:function(host, ctx){...},                                           // full UI, mounted in Extras AND in its home screen
   *     mini:function(host, ctx){...},                                            // optional compact UI for other screens
   *     homes:[{screen:'Bird Collection', title:'...', build:function(host){}}],  // where else it appears (see hub.js)
   *     actions:[{id:'..', label:'..', run:function(){}}]                         // searchable shortcuts
   *   });
   */
  var features = [], byId = {};
  X.Registry = {
    register: function (def) {
      if (!def || !def.id || byId[def.id]) { if (def && byId[def.id]) { var i = features.indexOf(byId[def.id]); features[i] = def; byId[def.id] = def; } return def; }
      def.keywords = def.keywords || []; def.actions = def.actions || []; def.homes = def.homes || [];
      features.push(def); byId[def.id] = def; X.Bus.emit('registry:add', def); return def;
    },
    list: function () { return features.slice(); },
    get: function (id) { return byId[id] || null; },
    categories: function () { var c = []; features.forEach(function (f) { if (c.indexOf(f.cat) < 0) c.push(f.cat); }); return c; },
    isAvailable: function (f) { try { return f.available ? !!f.available() : true; } catch (e) { return false; } }
  };
  X.register = X.Registry.register;

  /* ------------------------------------------------------------ test registry */
  /*
   * In-browser test framework (UI in Developer Tools, also runnable headless: await FB.X.Test.run()).
   *   X.Test.suite('physics', function (t) { t.test('gravity pulls down', function (a) { a.ok(x > 0); a.eq(1, 1); a.near(0.1, 0.1001, 0.01); }); });
   * A test may return a Promise. Assertion helpers: ok, eq (deep), near, throws, fail.
   */
  var suites = [];
  function deepEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  X.Test = {
    suite: function (name, fn) { suites = suites.filter(function (s) { return s.name !== name; }); suites.push({ name: name, fn: fn }); },
    names: function () { return suites.map(function (s) { return s.name; }); },
    run: function (filter) {
      var results = [], chain = Promise.resolve();
      suites.filter(function (s) { return !filter || s.name === filter || s.name.indexOf(filter) === 0; }).forEach(function (s) {
        var tests = []; try { s.fn({ test: function (n, f) { tests.push([n, f]); } }); } catch (e) { results.push({ suite: s.name, name: '(suite setup)', ok: false, error: String(e && e.message || e), ms: 0 }); return; }
        tests.forEach(function (t) {
          chain = chain.then(function () {
            var t0 = performance.now(), fails = [];
            var a = {
              ok: function (v, m) { if (!v) fails.push(m || 'expected truthy'); }, eq: function (x, y, m) { if (!deepEq(x, y)) fails.push((m || 'not equal') + ': ' + JSON.stringify(x) + ' vs ' + JSON.stringify(y)); },
              near: function (x, y, tol, m) { if (!(Math.abs(x - y) <= (tol === undefined ? 1e-6 : tol))) fails.push((m || 'not near') + ': ' + x + ' vs ' + y); },
              throws: function (f, m) { try { f(); fails.push(m || 'expected a throw'); } catch (e) { /* ok */ } }, fail: function (m) { fails.push(m || 'failed'); }
            };
            return Promise.resolve().then(function () { return t[1](a); }).then(function () {}, function (e) { fails.push('threw: ' + (e && e.message || e)); }).then(function () {
              results.push({ suite: s.name, name: t[0], ok: !fails.length, error: fails.join('; '), ms: Math.round((performance.now() - t0) * 10) / 10 });
            });
          });
        });
      });
      return chain.then(function () { var out = { total: results.length, passed: results.filter(function (r) { return r.ok; }).length, results: results }; X.Bus.emit('tests:done', out); return out; });
    }
  };

  /* ---------------------------------------------------------------- i18n */
  /* X.t('key', {n:3}) -> translated text. Dictionaries live in X.strings[lang]; English is the fallback. */
  X.strings = { en: {} };
  X.lang = function () { return (FB.I18n && FB.I18n.lang && FB.I18n.lang()) || 'en'; };
  X.t = function (key, params) {
    var l = X.lang(), s = (X.strings[l] && X.strings[l][key]) || X.strings.en[key] || key;
    if (params) s = s.replace(/\{(\w+)\}/g, function (m, k) { return params[k] !== undefined ? params[k] : m; });
    return s;
  };
  X.addStrings = function (lang, dict) { X.strings[lang] = Object.assign(X.strings[lang] || {}, dict); };

  /* ------------------------------------------------------------ main-game test */
  X.isMain = function (g) { return !!g && (g.isReplaySim || (g.canvas && g.canvas.id === 'game')); };

  /* inline SVG icon set (stroke icons, 24x24) used by the Extras dashboard and panels */
  var ICON = {
    duel: 'M5 20V8l3-4 3 4v12M13 20V10l3-4 3 4v10M3 20h18',
    controls: 'M6 9h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5 2l-1-1H8l-1 1a3 3 0 0 1-5-2v-1a4 4 0 0 1 4-4zM8 11v4M6 13h4M16 12h.01M18 14h.01',
    language: 'M4 5h9M8 3v2M6 5c1 4 3 6 6 7M12 5c-1 4-3 7-7 9M13 21l4-10 4 10M14.5 18h5',
    theme: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-2 0-3 3 0 5-1a9 9 0 0 0-7-12zM8 10h.01M12 7h.01M16 9h.01',
    trainer: 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z',
    trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8M10 18h4',
    guide: 'M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2zM4 21V5M9 8h5M9 12h5',
    profile: 'M12 12a4 4 0 1 0 0-.01M4 21c0-4 4-6 8-6s8 2 8 6',
    physics: 'M12 3a9 9 0 1 0 9 9M12 3v9l6 3M3 12h3',
    world: 'M3 18l5-8 4 5 3-4 6 7zM17 6a2 2 0 1 0 0 .01',
    campaign: 'M5 21V4M5 5h12l-2 4 2 4H5',
    multiplayer: 'M8 11a3 3 0 1 0 0-.01M16 11a3 3 0 1 0 0-.01M2 20c0-3 3-5 6-5s6 2 6 5M12 20c0-3 3-5 6-5s4 2 4 5',
    tournament: 'M7 4h10v5a5 5 0 0 1-10 0zM4 5h3M17 5h3M12 14v4M8 20h8',
    ai: 'M6 8h12v10H6zM12 4v4M9 13h.01M15 13h.01M9 16h6',
    editor: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3',
    birds: 'M3 14c4 0 6-2 8-6 1 3 3 5 7 5-1 4-4 7-9 7-3 0-5-2-6-6zM15 10h.01',
    weather: 'M7 18a4 4 0 0 1 0-8 5 5 0 0 1 10 1 3.5 3.5 0 0 1 0 7zM9 21l1-2M13 21l1-2',
    replay: 'M4 12a8 8 0 1 0 3-6M4 4v5h5M10 9l5 3-5 3z',
    mods: 'M9 3h6v4h3v6h-3v4H9v-4H6V7h3zM12 21v-4',
    challenges: 'M12 3l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.3 9.4l6-.9z',
    achievements: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM4 6h3M17 6h3',
    stats: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    audio: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12',
    access: 'M12 4a1.5 1.5 0 1 0 0 .01M5 8h14M12 8v6M8 21l4-7 4 7',
    save: 'M5 3h12l3 3v15H5zM8 3v6h8V3M8 21v-7h8v7',
    dev: 'M8 8l-5 4 5 4M16 8l5 4-5 4M14 5l-4 14',
    star: 'M12 3l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.3 9.4l6-.9z',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
    back: 'M15 5l-7 7 7 7',
    lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
    check: 'M5 12l5 5 9-10',
    close: 'M6 6l12 12M18 6L6 18',
    plus: 'M12 5v14M5 12h14',
    play: 'M7 4l13 8-13 8z',
    pause: 'M7 4h4v16H7zM13 4h4v16h-4z',
    extras: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM17 13v7M13.5 16.5h7',
    gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2'
  };
  X.icon = function (name, size, color) {
    var d = ICON[name] || ICON.extras, s = size || 22;
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', s); svg.setAttribute('height', s); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', color || 'currentColor'); svg.setAttribute('stroke-width', '2'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
    var p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.appendChild(p); return svg;
  };
  X.iconNames = Object.keys(ICON);
})(window.FB = window.FB || {});
