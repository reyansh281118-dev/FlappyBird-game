/*
 * replay-storage.js - the permanent library (IndexedDB "flappybird.replays").
 *   meta   one small record per replay (what the library lists)
 *   data   the compressed replay itself
 *   draft  the unfinished round, so an interrupted game can be recovered
 * meta and data are written in one transaction: a replay is either complete or absent.
 * Without IndexedDB everything is kept in memory for this visit and the library says so.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay, DB = 'flappybird.replays', LIMITS = 'flappybird.replay.limits';
  var dbp = null, memory = null, queue = Promise.resolve();

  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve) {
      function fallback() { memory = { meta: new Map(), data: new Map(), draft: new Map() }; resolve(null); }
      try {
        if (!window.indexedDB) return fallback();
        var q = indexedDB.open(DB, 1);
        q.onupgradeneeded = function () {
          var d = q.result;
          d.createObjectStore('meta', { keyPath: 'id' }); d.createObjectStore('data'); d.createObjectStore('draft');
        };
        q.onsuccess = function () { var d = q.result; d.onversionchange = function () { d.close(); dbp = null; }; resolve(d); };
        q.onerror = fallback;
      } catch (e) { fallback(); }
    });
    return dbp;
  }

  /* run fn(stores) inside one transaction; resolves with fn's request result */
  function tx(names, mode, fn) {
    return open().then(function (d) {
      if (!d) return fn(memoryStores());
      return new Promise(function (resolve, reject) {
        var t = d.transaction(names, mode), stores = {}, out;
        names.forEach(function (n) { stores[n] = t.objectStore(n); });
        t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : undefined); };
        t.onerror = t.onabort = function () { var e = t.error; reject(new Error(e && e.name === 'QuotaExceededError' ? 'Storage is full. Delete some replays' : 'Could not use replay storage' + (e ? ': ' + e.name : ''))); };
        out = fn(stores);
      });
    });
  }
  function memoryStores() {
    function wrap(map, keyPath) {
      return {
        put: function (v, k) { map.set(keyPath ? v[keyPath] : k, v); }, get: function (k) { return map.get(k); },
        getAll: function () { return Array.from(map.values()); }, delete: function (k) { map.delete(k); }
      };
    }
    return { meta: wrap(memory.meta, 'id'), data: wrap(memory.data), draft: wrap(memory.draft) };
  }

  function limits() {
    var v = FB.Settings.values;
    return { count: v.replayKeep > 0 ? v.replayKeep : 100, mb: v.replayMb > 0 ? v.replayMb : 50 };
  }

  function metaOf(rec, size) {
    return Object.assign({}, rec.meta, { id: rec.id, format: rec.format, gameVersion: rec.gameVersion, physics: rec.physics, world: rec.world, size: size });
  }

  function list() {
    return tx(['meta'], 'readonly', function (s) { return s.meta.getAll(); }).then(function (all) {
      all = (all || []).filter(function (m) { return m && m.id && typeof m.score === 'number'; });
      /* personal best: highest unassisted score per world / custom level */
      var best = {};
      all.forEach(function (m) {
        var k = m.mode + '|' + (m.levelId || '');
        if (!m.assisted && m.score > 0 && (!best[k] || m.score > best[k].score || (m.score === best[k].score && m.at < best[k].at))) best[k] = m;
      });
      all.forEach(function (m) { m.pb = best[m.mode + '|' + (m.levelId || '')] === m; });
      return all.sort(function (a, b) { return b.at - a.at; });
    });
  }

  /* oldest first; favourites and personal bests are never removed automatically */
  function prune(keepId) {
    return list().then(function (all) {
      var lim = limits(), total = all.reduce(function (a, m) { return a + (m.size || 0); }, 0), n = all.length, gone = [];
      for (var i = all.length - 1; i >= 0 && (n > lim.count || total > lim.mb * 1048576); i--) {
        var m = all[i];
        if (m.fav || m.pb || m.id === keepId) continue;
        gone.push(m.id); n--; total -= m.size || 0;
      }
      if (!gone.length) return 0;
      return tx(['meta', 'data'], 'readwrite', function (s) { gone.forEach(function (id) { s.meta.delete(id); s.data.delete(id); }); }).then(function () { return gone.length; });
    });
  }

  /* writes are queued so a draft can never overwrite a later clear */
  function queued(fn) { var p = queue.then(fn, fn); queue = p.catch(function () {}); return p; }

  R.Storage = {
    limits: limits,
    setLimits: function (count, mb) { FB.Settings.set('replayKeep', count); FB.Settings.set('replayMb', mb); return prune(); },
    persistent: function () { return open().then(function (d) { return !!d; }); },
    list: list,
    save: function (rec) {
      return queued(function () {
        return R.Serializer.pack(rec).then(function (bytes) {
          var m = metaOf(rec, bytes.length);
          return tx(['meta', 'data'], 'readwrite', function (s) { s.data.put(bytes, rec.id); s.meta.put(m); })
            .then(function () { return prune(rec.id); }).then(function () { return m; });
        });
      });
    },
    /* -> Promise<validated replay>; a damaged entry rejects and leaves the rest of the library alone */
    get: function (id) {
      return Promise.all([tx(['data'], 'readonly', function (s) { return s.data.get(id); }), tx(['meta'], 'readonly', function (s) { return s.meta.get(id); })]).then(function (r) {
        if (!r[0] || !r[1]) throw new Error('This replay is no longer in the library');
        return R.Serializer.unpack(r[0]).then(function (raw) {
          var rec = R.Validator.validate(raw);
          rec.id = id; rec.meta.title = r[1].title || ''; rec.meta.fav = !!r[1].fav; rec.meta.pb = !!r[1].pb; rec.size = r[1].size;
          return rec;
        });
      });
    },
    /* rename / favourite */
    update: function (id, patch) {
      return queued(function () {
        return tx(['meta'], 'readonly', function (s) { return s.meta.get(id); }).then(function (m) {
          if (!m) return null;
          if ('title' in patch) m.title = String(patch.title).slice(0, 60);
          if ('fav' in patch) m.fav = !!patch.fav;
          return tx(['meta'], 'readwrite', function (s) { s.meta.put(m); }).then(function () { return m; });
        });
      });
    },
    remove: function (id) { return queued(function () { return tx(['meta', 'data'], 'readwrite', function (s) { s.meta.delete(id); s.data.delete(id); }); }); },
    /* opts.skipExisting: a replay already in the library is left alone (used by Restore) */
    importFile: function (buffer, opts) {
      return R.Serializer.unpack(buffer).then(function (raw) {
        var rec = R.Validator.validate(raw);
        return list().then(function (all) {
          if (all.some(function (m) { return m.id === rec.id; })) { if (opts && opts.skipExisting) return null; rec.id += '-' + Date.now().toString(36); }
          return R.Storage.save(rec);
        });
      });
    },
    usage: function () {
      return list().then(function (all) {
        var out = { count: all.length, bytes: all.reduce(function (a, m) { return a + (m.size || 0); }, 0), limit: limits(), quota: 0 };
        if (navigator.storage && navigator.storage.estimate) return navigator.storage.estimate().then(function (e) { out.quota = e.quota || 0; return out; }, function () { return out; });
        return out;
      });
    },
    saveDraft: function (rec) {
      var copy = R.clone(rec);
      return queued(function () { return tx(['draft'], 'readwrite', function (s) { s.draft.put(copy, 'current'); }); }).catch(function () {});
    },
    clearDraft: function () { return queued(function () { return tx(['draft'], 'readwrite', function (s) { s.draft.delete('current'); }); }).catch(function () {}); },
    /* called once at start-up: turn a left-over draft into a library entry */
    recoverDraft: function () {
      return tx(['draft'], 'readonly', function (s) { return s.draft.get('current'); }).then(function (d) {
        if (!d) return null;
        var rec;
        try { rec = R.Validator.validate(d); } catch (e) { return R.Storage.clearDraft().then(function () { return null; }); }
        rec.inputs = rec.inputs.filter(function (e) { return e[0] < rec.end.tick; });
        return R.Storage.save(rec).then(function (m) { return R.Storage.clearDraft().then(function () { return m; }); });
      }).catch(function () { return null; });
    }
  };
})(window.FB);
