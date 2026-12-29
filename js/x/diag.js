/*
 * x/diag.js - diagnostics behind Developer Tools: a frame-time sampler, an environment report, a registry self-check and a plain-text
 * report that is safe to share (it never includes save data, names or levels). Sampling only runs while a panel asks for it.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;
  var KNOWN_SCREENS = ['Bird Collection', 'World & Environment', 'Statistics', 'Achievements', 'How to Play', 'Worlds', 'Shop', 'Journey', 'Level Editor', 'My Levels', 'Replays', 'Settings'];

  var D = X.Diag = {
    KNOWN_SCREENS: KNOWN_SCREENS,
    /* frame times in ms from requestAnimationFrame; stop() resolves the summary */
    sample: function (ms) {
      return new Promise(function (resolve) {
        var t0 = 0, last = 0, d = []; function tick(t) { if (!t0) { t0 = t; last = t; } else { d.push(t - last); last = t; } if (t - t0 < (ms || 2000)) requestAnimationFrame(tick); else resolve(D.frames(d)); }
        requestAnimationFrame(tick);
      });
    },
    frames: function (d) {
      if (!d.length) return { n: 0, avg: 0, fps: 0, p95: 0, worst: 0, dropped: 0 };
      var avg = U.mean(d); return { n: d.length, avg: U.round(avg, 2), fps: U.round(1000 / avg, 1), p95: U.round(U.percentile(d, 95), 2), worst: U.round(Math.max.apply(null, d), 2), dropped: d.filter(function (x) { return x > 25; }).length };
    },
    env: function () {
      var nav = navigator, c = nav.connection || {}, m = performance && performance.memory;
      return { version: X.version, schema: X.schemaVersion, online: nav.onLine, language: nav.language, touch: nav.maxTouchPoints | 0, cores: nav.hardwareConcurrency || 0, memoryGB: nav.deviceMemory || 0, screen: screen.width + 'x' + screen.height, dpr: window.devicePixelRatio || 1, viewport: innerWidth + 'x' + innerHeight,
        standalone: !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches), serviceWorker: 'serviceWorker' in nav, indexedDB: !!window.indexedDB, webAudio: !!(window.AudioContext || window.webkitAudioContext), heapMB: m ? U.round(m.usedJSHeapSize / 1048576, 1) : 0, saveData: !!c.saveData };
    },
    /* structural problems in the feature registry; an empty list means healthy */
    selfCheck: function () {
      var out = [], ids = {};
      X.Registry.list().forEach(function (f) {
        if (ids[f.id]) out.push('Duplicate id ' + f.id); ids[f.id] = 1;
        if (typeof f.panel !== 'function') out.push(f.id + ' has no panel'); if (!f.desc) out.push(f.id + ' has no description'); if (!f.icon) out.push(f.id + ' has no icon');
        (f.homes || []).forEach(function (h) { if (KNOWN_SCREENS.indexOf(h.screen) < 0) out.push(f.id + ' mounts on unknown screen "' + h.screen + '"'); if (typeof h.build !== 'function') out.push(f.id + ' has a home without a build function'); });
      });
      return out;
    },
    /* every screen that features mount into, with who mounts there */
    homesMap: function () { var m = {}; X.Registry.list().forEach(function (f) { (f.homes || []).forEach(function (h) { (m[h.screen] = m[h.screen] || []).push(f.id); }); }); return m; },
    storageReport: function () { var u = X.Store.usage(), v = X.Store.verify(); return { keys: u.keys, bytes: u.bytes, damaged: v.filter(function (r) { return !r.ok; }).map(function (r) { return r.ns; }), documents: v.length }; },
    report: function () {
      var e = D.env(), s = D.storageReport(), lines = ['Flappy Ultimate diagnostics', 'FB.X ' + e.version + ' (schema ' + e.schema + ')', 'Viewport ' + e.viewport + ' @' + e.dpr + 'x, screen ' + e.screen, 'Touch points ' + e.touch + ', cores ' + e.cores + ', memory ' + (e.memoryGB || '?') + ' GB', 'Installed as app: ' + e.standalone + ', service worker: ' + e.serviceWorker + ', IndexedDB: ' + e.indexedDB + ', Web Audio: ' + e.webAudio,
        'Features: ' + X.Registry.list().length + ', self-check problems: ' + D.selfCheck().length, 'Stored documents: ' + s.documents + ' (' + s.bytes + ' bytes), damaged: ' + (s.damaged.join(', ') || 'none'), 'Errors logged this session: ' + X.log.errors().length];
      X.log.errors().slice(-10).forEach(function (r) { lines.push('  ' + r.tag + ': ' + r.msg); });
      return lines.join('\n');
    }
  };

  X.Test.suite('diag', function (t) {
    t.test('frame summary maths', function (a) { var f = D.frames([16, 16, 16, 40]); a.eq(f.n, 4); a.near(f.avg, 22, 1e-9); a.eq(f.dropped, 1); a.eq(f.worst, 40); a.eq(D.frames([]).fps, 0); a.near(D.frames([20, 20]).fps, 50, 1e-9); });
    t.test('the live registry passes its own self-check', function (a) { a.eq(D.selfCheck().join('; '), ''); });
    t.test('self-check notices broken features', function (a) {
      var bad = { id: 'zz-bad', title: 'x', cat: 'x', homes: [{ screen: 'Nowhere' }] }, real = X.Registry.list; X.Registry.list = function () { return real().concat([bad, bad]); };
      var r = D.selfCheck(); X.Registry.list = real; a.ok(r.some(function (x) { return /Duplicate/.test(x); })); a.ok(r.some(function (x) { return /no panel/.test(x); })); a.ok(r.some(function (x) { return /unknown screen/.test(x); })); a.ok(r.some(function (x) { return /without a build/.test(x); }));
    });
    t.test('the report names the version and contains no save data', function (a) { var r = D.report(); a.ok(r.indexOf('FB.X ' + X.version) >= 0); a.ok(r.indexOf('"') < 0); a.ok(r.split('\n').length >= 8); });
    t.test('environment has sane values', function (a) { var e = D.env(); a.ok(e.dpr > 0); a.ok(/^\d+x\d+$/.test(e.viewport)); a.eq(typeof e.indexedDB, 'boolean'); });
    t.test('sampler resolves with frames', function (a) { return D.sample(250).then(function (f) { a.ok(f.n > 0); a.ok(f.avg > 0); }); });
    t.test('homes map lists each mount point', function (a) { var m = D.homesMap(); a.ok(Object.keys(m).length >= 4); Object.keys(m).forEach(function (k) { a.ok(D.KNOWN_SCREENS.indexOf(k) >= 0, k); }); });
  });
})(window.FB);
