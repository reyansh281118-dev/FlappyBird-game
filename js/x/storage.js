/*
 * x/storage.js - the single local storage layer for every FB.X feature (works fully offline).
 *   Store.get/set/update/remove   small JSON documents in localStorage, wrapped in a versioned envelope with a checksum.
 *                                 A mirror copy (".bak") is written on every save; a document that fails its checksum or
 *                                 JSON parse is recovered from the mirror, otherwise reset to its default (and logged).
 *   Store.migrate(ns, v, fn)      register an upgrade step from version v to v+1 for a namespace.
 *   Store.db                      IndexedDB wrapper (levels, blobs, backups, saves) with an in-memory fallback.
 *   Store.slots / Store.backups   save slots, rolling autosaves, manual backups, import / export of everything.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util, PREFIX = 'fbx.', mem = {}, migrations = {}, defs = {}, cache = {};

  function lsGet(k) { try { var v = window.localStorage.getItem(k); return v === null ? (mem[k] === undefined ? null : mem[k]) : v; } catch (e) { return mem[k] === undefined ? null : mem[k]; } }
  function lsSet(k, v) { mem[k] = v; try { window.localStorage.setItem(k, v); return true; } catch (e) { X.log.warn('store', 'localStorage write failed for ' + k); return false; } }
  function lsDel(k) { delete mem[k]; try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  function sum(text) { return U.hash(text).toString(36); }

  function unwrap(raw, ns) {
    if (raw == null) return { ok: false, missing: true };
    var env; try { env = JSON.parse(raw); } catch (e) { return { ok: false, reason: 'parse' }; }
    if (!env || typeof env !== 'object' || typeof env.s !== 'string' || typeof env.c !== 'string') return { ok: false, reason: 'envelope' };
    if (sum(env.s) !== env.c) return { ok: false, reason: 'checksum' };
    var data; try { data = JSON.parse(env.s); } catch (e2) { return { ok: false, reason: 'payload' }; }
    return { ok: true, v: env.v | 0, data: data, t: env.t };
  }
  function wrap(ns, data) { var s = JSON.stringify(data); return JSON.stringify({ v: (defs[ns] && defs[ns].version) || 1, t: Date.now(), s: s, c: sum(s) }); }

  var Store = X.Store = {
    prefix: PREFIX,
    /* declare a namespace: Store.define('physics', {version:1, def:{...}, schema:node}) */
    define: function (ns, spec) { defs[ns] = Object.assign({ version: 1, def: {} }, spec); return Store; },
    defaults: function (ns) { return U.clone((defs[ns] && defs[ns].def) !== undefined ? defs[ns].def : null); },

    get: function (ns, def) {
      if (cache[ns] !== undefined) return U.clone(cache[ns]);
      var fallback = def !== undefined ? def : Store.defaults(ns);
      var r = unwrap(lsGet(PREFIX + ns), ns);
      if (!r.ok && !r.missing) {
        X.log.warn('store', 'document "' + ns + '" is damaged (' + r.reason + '); trying the mirror copy');
        var b = unwrap(lsGet(PREFIX + ns + '.bak'), ns);
        if (b.ok) { r = b; X.Bus.emit('store:recovered', { ns: ns, from: 'mirror' }); }
        else { X.Bus.emit('store:recovered', { ns: ns, from: 'default' }); lsDel(PREFIX + ns); return U.clone(fallback); }
      }
      if (!r.ok) return U.clone(fallback);
      var data = r.data, v = r.v, target = (defs[ns] && defs[ns].version) || 1;
      while (v < target && migrations[ns] && migrations[ns][v]) { try { data = migrations[ns][v](data); } catch (e) { X.log.error('migrate:' + ns, e); break; } v++; }
      if (defs[ns] && defs[ns].schema) data = X.Schema.clean(data, defs[ns].schema);
      else if (U.isObj(fallback) && U.isObj(data)) data = U.merge(fallback, data);
      cache[ns] = data; return U.clone(data);
    },
    set: function (ns, value) {
      var prev = lsGet(PREFIX + ns); if (prev && unwrap(prev, ns).ok) lsSet(PREFIX + ns + '.bak', prev);
      if (defs[ns] && defs[ns].schema) value = X.Schema.clean(value, defs[ns].schema);
      cache[ns] = U.clone(value);
      lsSet(PREFIX + ns, wrap(ns, value));
      X.Bus.emit('store:change', { ns: ns, value: value }); X.Bus.emit('store:change:' + ns, value);
      return value;
    },
    update: function (ns, fn, def) { var cur = Store.get(ns, def); var res = fn(cur); return Store.set(ns, res === undefined ? cur : res); },
    remove: function (ns) { delete cache[ns]; lsDel(PREFIX + ns); lsDel(PREFIX + ns + '.bak'); X.Bus.emit('store:change', { ns: ns, value: null }); },
    has: function (ns) { return lsGet(PREFIX + ns) !== null; },
    invalidate: function () { cache = {}; },
    migrate: function (ns, fromVersion, fn) { (migrations[ns] = migrations[ns] || {})[fromVersion] = fn; },
    keys: function () {
      var out = [];
      try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(PREFIX) === 0 && !/\.bak$/.test(k)) out.push(k.slice(PREFIX.length)); } } catch (e) { Object.keys(mem).forEach(function (k) { if (k.indexOf(PREFIX) === 0 && !/\.bak$/.test(k)) out.push(k.slice(PREFIX.length)); }); }
      return out.sort();
    },
    /* bytes used by every FB.X and base-game document (for the Save Manager) */
    usage: function () {
      var bytes = 0, n = 0;
      try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && (k.indexOf(PREFIX) === 0 || k.indexOf('flappybird.') === 0)) { bytes += k.length + (localStorage.getItem(k) || '').length; n++; } } } catch (e) { /* ignore */ }
      return { bytes: bytes * 2, keys: n };
    }
  };

  /* ---------------------------------------------------------------- IndexedDB */
  var DB_NAME = 'fbx-db', DB_VERSION = 1, STORES = ['levels', 'blobs', 'backups', 'saves', 'mods', 'replays2'];
  var dbp = null, memDb = {};
  function openDb() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve) {
      if (!window.indexedDB) return resolve(null);
      var req; try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { return resolve(null); }
      req.onupgradeneeded = function () { var db = req.result; STORES.forEach(function (s) { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s); }); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { X.log.warn('store', 'IndexedDB unavailable, using memory'); resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return openDb().then(function (db) {
      if (!db) { var m = memDb[store] = memDb[store] || {}; return fn(null, m); }
      return new Promise(function (resolve, reject) {
        var t = db.transaction(store, mode), s = t.objectStore(store), out;
        try { out = fn(s); } catch (e) { reject(e); return; }
        t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { reject(t.error); }; t.onabort = function () { reject(t.error); };
      });
    });
  }
  function reqResult(req) { return new Promise(function (resolve, reject) { req.onsuccess = function () { resolve(req.result); }; req.onerror = function () { reject(req.error); }; }); }
  Store.db = {
    put: function (store, key, value) {
      return openDb().then(function (db) {
        if (!db) { (memDb[store] = memDb[store] || {})[key] = U.clone(value); return key; }
        return reqResult(db.transaction(store, 'readwrite').objectStore(store).put(value, key));
      });
    },
    get: function (store, key) {
      return openDb().then(function (db) {
        if (!db) { var v = (memDb[store] || {})[key]; return v === undefined ? undefined : U.clone(v); }
        return reqResult(db.transaction(store, 'readonly').objectStore(store).get(key));
      });
    },
    del: function (store, key) {
      return openDb().then(function (db) {
        if (!db) { if (memDb[store]) delete memDb[store][key]; return true; }
        return reqResult(db.transaction(store, 'readwrite').objectStore(store).delete(key)).then(function () { return true; });
      });
    },
    keys: function (store) {
      return openDb().then(function (db) {
        if (!db) return Object.keys(memDb[store] || {});
        return reqResult(db.transaction(store, 'readonly').objectStore(store).getAllKeys());
      });
    },
    all: function (store) {
      return Store.db.keys(store).then(function (keys) { return Promise.all(keys.map(function (k) { return Store.db.get(store, k).then(function (v) { return { key: k, value: v }; }); })); });
    },
    clear: function (store) {
      return openDb().then(function (db) {
        if (!db) { memDb[store] = {}; return true; }
        return reqResult(db.transaction(store, 'readwrite').objectStore(store).clear()).then(function () { return true; });
      });
    },
    available: function () { return openDb().then(function (db) { return !!db; }); }
  };

  /* ----------------------------------------------------- snapshot / restore */
  /* A snapshot is every FB.X document plus every base-game localStorage key (the "flappybird.*" family), as plain text. */
  var SKIP = /^flappybird\.(replay|clip|seenTutorial)/;
  var IDB_EXPORT = ['levels', 'mods', 'blobs'];
  /* snapshot() -> Promise<{text, check, size, count}> (documents + base-game keys + the IndexedDB stores levels/mods/blobs) */
  Store.snapshot = function () {
    var docs = {}, base = {};
    Store.keys().forEach(function (ns) { var raw = lsGet(PREFIX + ns); if (raw) docs[ns] = raw; });
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('flappybird.') === 0 && !SKIP.test(k)) base[k] = localStorage.getItem(k); } } catch (e) { /* ignore */ }
    return Promise.all(IDB_EXPORT.map(function (st) { return Store.db.all(st).then(function (rows) { var o = {}; rows.forEach(function (r) { o[r.key] = r.value; }); return [st, o]; }); })).then(function (parts) {
      var idb = {}, n = 0; parts.forEach(function (p) { idb[p[0]] = p[1]; n += Object.keys(p[1]).length; });
      var body = { app: 'flappy-ultimate', schema: X.schemaVersion, made: Date.now(), docs: docs, base: base, idb: idb };
      var s = JSON.stringify(body); return { text: s, check: sum(s), size: s.length, count: Object.keys(docs).length + Object.keys(base).length + n };
    });
  };
  /* restoreSnapshot(text) -> Promise<{ok, restored, skipped} | {ok:false, error}> */
  Store.restoreSnapshot = function (text) {
    var body; try { body = JSON.parse(text); } catch (e) { return Promise.resolve({ ok: false, error: 'This is not a valid backup file (unreadable).' }); }
    if (!body || body.app !== 'flappy-ultimate' || !U.isObj(body.docs) || !U.isObj(body.base)) return Promise.resolve({ ok: false, error: 'This file is not a Flappy Ultimate backup.' });
    if ((body.schema | 0) > X.schemaVersion) return Promise.resolve({ ok: false, error: 'This backup comes from a newer version of the game.' });
    var good = 0, bad = [];
    Object.keys(body.docs).forEach(function (ns) {
      if (!/^[A-Za-z0-9_.:-]{1,60}$/.test(ns)) { bad.push(ns); return; }
      var r = unwrap(body.docs[ns], ns); if (!r.ok) { bad.push(ns); return; }
      lsSet(PREFIX + ns, body.docs[ns]); good++;
    });
    Object.keys(body.base).forEach(function (k) {
      if (k.indexOf('flappybird.') !== 0 || typeof body.base[k] !== 'string' || body.base[k].length > 5e6 || SKIP.test(k)) { bad.push(k); return; }
      lsSet(k, body.base[k]); good++;
    });
    var jobs = [];
    IDB_EXPORT.forEach(function (st) { var o = U.isObj(body.idb) && U.isObj(body.idb[st]) ? body.idb[st] : null; if (!o) return; Object.keys(o).slice(0, 500).forEach(function (k) { good++; jobs.push(Store.db.put(st, k, o[k])); }); });
    return Promise.all(jobs).then(function () { Store.invalidate(); X.Bus.emit('store:restored', { good: good, bad: bad }); return { ok: true, restored: good, skipped: bad }; });
  };

  /* ---------------------------------------------------------------- slots */
  var SLOT_COUNT = 3;
  Store.slots = {
    count: SLOT_COUNT,
    list: function () {
      var meta = Store.get('slotmeta', { slots: {} }), out = [];
      for (var i = 1; i <= SLOT_COUNT; i++) out.push(Object.assign({ slot: i, empty: true }, meta.slots[i] || {}));
      return out;
    },
    save: function (n, name) {
      n = U.clamp(U.int(n, 1), 1, SLOT_COUNT);
      return Store.snapshot().then(function (snap) {
        return Store.db.put('saves', 'slot' + n, snap).then(function () {
          Store.update('slotmeta', function (m) { m.slots[n] = { empty: false, name: U.sanitizeText(name, 24) || 'Slot ' + n, at: Date.now(), size: snap.size, count: snap.count }; return m; }, { slots: {} });
          X.Bus.emit('slots:change'); return true;
        });
      });
    },
    load: function (n) {
      n = U.clamp(U.int(n, 1), 1, SLOT_COUNT);
      return Store.db.get('saves', 'slot' + n).then(function (snap) {
        if (!snap) return { ok: false, error: 'Slot ' + n + ' is empty.' };
        if (sum(snap.text) !== snap.check) return { ok: false, error: 'Slot ' + n + ' is damaged.' };
        return Store.restoreSnapshot(snap.text);
      });
    },
    clear: function (n) {
      n = U.clamp(U.int(n, 1), 1, SLOT_COUNT);
      return Store.db.del('saves', 'slot' + n).then(function () { Store.update('slotmeta', function (m) { delete m.slots[n]; return m; }, { slots: {} }); X.Bus.emit('slots:change'); return true; });
    }
  };

  /* --------------------------------------------- rolling autosave + backups */
  var AUTOSAVES = 3;
  Store.backups = {
    autosave: function () {
      var meta = Store.get('autosavemeta', { next: 0, items: [] }), key = 'auto' + (meta.next % AUTOSAVES);
      return Store.snapshot().then(function (snap) {
        return Store.db.put('backups', key, snap).then(function () {
          Store.set('autosavemeta', { next: (meta.next + 1) % AUTOSAVES, items: [{ key: key, at: Date.now(), size: snap.size }].concat(meta.items.filter(function (i) { return i.key !== key; })).slice(0, AUTOSAVES) });
          X.Bus.emit('backups:change'); return key;
        });
      });
    },
    create: function (label) {
      var key = 'man' + Date.now().toString(36);
      return Store.snapshot().then(function (snap) {
        snap.label = U.sanitizeText(label, 30) || 'Backup';
        return Store.db.put('backups', key, snap).then(function () {
          Store.update('backupmeta', function (m) { m.items.unshift({ key: key, at: Date.now(), size: snap.size, label: snap.label }); m.items = m.items.slice(0, 12); return m; }, { items: [] });
          X.Bus.emit('backups:change'); return key;
        });
      });
    },
    list: function () {
      var a = Store.get('autosavemeta', { next: 0, items: [] }).items.map(function (i) { return Object.assign({ label: 'Autosave', auto: true }, i); });
      var m = Store.get('backupmeta', { items: [] }).items; return m.concat(a).sort(function (x, y) { return y.at - x.at; });
    },
    restore: function (key) {
      return Store.db.get('backups', key).then(function (snap) {
        if (!snap) return { ok: false, error: 'That backup no longer exists.' };
        if (sum(snap.text) !== snap.check) return { ok: false, error: 'That backup is damaged.' };
        return Store.restoreSnapshot(snap.text);
      });
    },
    remove: function (key) {
      return Store.db.del('backups', key).then(function () { Store.update('backupmeta', function (m) { m.items = m.items.filter(function (i) { return i.key !== key; }); return m; }, { items: [] }); X.Bus.emit('backups:change'); return true; });
    },
    exportText: function () { return Store.snapshot().then(function (s) { return s.text; }); },
    importText: function (text) { return Store.restoreSnapshot(text); }
  };

  /* (snapshot/restore/export are all asynchronous: they return Promises)
  autosave every 2 minutes while the page is visible, and when it is hidden */
  var autoTimer = 0;
  Store.startAutosave = function () {
    if (autoTimer) return; autoTimer = setInterval(function () { if (!document.hidden && Store.get('saveprefs', { auto: true }).auto) Store.backups.autosave().catch(function (e) { X.log.warn('store', 'autosave failed: ' + e); }); }, 120000);
    document.addEventListener('visibilitychange', function () { if (document.hidden && Store.get('saveprefs', { auto: true }).auto) Store.backups.autosave().catch(function () {}); });
  };

  /* integrity scan used by Developer Tools and the Save Manager */
  Store.verify = function () {
    var report = [];
    Store.keys().forEach(function (ns) { var r = unwrap(lsGet(PREFIX + ns), ns); report.push({ ns: ns, ok: r.ok, reason: r.reason || '', mirror: unwrap(lsGet(PREFIX + ns + '.bak'), ns).ok }); });
    return report;
  };
  Store.define('slotmeta', { def: { slots: {} } });
  Store.define('saveprefs', { def: { auto: true } });
})(window.FB);
