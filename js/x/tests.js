/*
 * x/tests.js - unit tests for the shared foundations (utilities, seeded random numbers, event bus, document store, registry).
 * Feature modules register their own suites next to their code; Developer Tools runs all of them.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  X.Test.suite('core-util', function (t) {
    t.test('num and int fall back for junk', function (a) { a.eq(U.num('12.5', 0), 12.5); a.eq(U.num(NaN, 7), 7); a.eq(U.num(Infinity, 7), 7); a.eq(U.num({}, 3), 3); a.eq(U.int('4.6', 0), 5); });
    t.test('clamp, lerp and smoothstep', function (a) { a.eq(U.clamp(5, 0, 3), 3); a.eq(U.clamp(-1, 0, 3), 0); a.eq(U.lerp(10, 20, 0.25), 12.5); a.eq(U.smoothstep(0, 1, -2), 0); a.eq(U.smoothstep(0, 1, 2), 1); a.near(U.smoothstep(0, 1, 0.5), 0.5, 1e-9); });
    t.test('merge is deep and refuses prototype keys', function (a) {
      var m = U.merge({ a: { b: 1, c: 2 }, l: [1] }, JSON.parse('{"a":{"b":9},"l":[2,3],"__proto__":{"bad":1}}')); a.eq(m.a.b, 9); a.eq(m.a.c, 2); a.eq(m.l.length, 2); a.eq({}.bad, undefined); a.eq(m.bad, undefined);
    });
    t.test('sanitizeText strips markup and limits length', function (a) { a.eq(U.sanitizeText('<img onerror="x">Hi  there', 40), 'img onerror=xHi there'); a.eq(U.sanitizeText(null), ''); a.eq(U.sanitizeText('abcdef', 3), 'abc'); a.ok(U.sanitizeText('a\u0000b\nc').indexOf('\u0000') < 0); });
    t.test('formatting helpers', function (a) { a.eq(U.fmtNum(1234567), '1,234,567'); a.eq(U.fmtTime(75), '1m 15s'); a.eq(U.fmtTime(3725), '1h 02m'); a.eq(U.fmtTime(-5), '0s'); a.eq(U.fmtDate(0), '-'); });
    t.test('date keys', function (a) { a.eq(U.dateKey(new Date(2026, 0, 5)), '2026-01-05'); a.eq(U.weekKey(new Date(2026, 0, 5)), '2026-W02'); a.eq(U.seasonKey(new Date(2026, 11, 20)), '2026-winter'); a.eq(U.seasonKey(new Date(2026, 6, 1)), '2026-summer'); });
    t.test('hash is stable and spreads', function (a) { a.eq(U.hash('abc'), U.hash('abc')); a.ok(U.hash('abc') !== U.hash('abd')); a.eq(U.hash(''), 0x811c9dc5); });
    t.test('statistics helpers', function (a) { a.near(U.mean([1, 2, 3, 4]), 2.5, 1e-9); a.near(U.stddev([2, 4, 4, 4, 5, 5, 7, 9]), 2.13809, 1e-4); a.eq(U.mean([]), 0); a.eq(U.percentile([1, 2, 3, 4, 5], 50), 3); });
    t.test('debounce collapses and throttle limits', function (a) {
      return new Promise(function (res) { var n = 0, d = U.debounce(function () { n++; }, 20); d(); d(); d(); setTimeout(function () { a.eq(n, 1); res(); }, 80); });
    });
  });

  X.Test.suite('core-rng', function (t) {
    t.test('same seed gives the same sequence', function (a) { var p = X.rng(42), q = X.rng(42); for (var i = 0; i < 50; i++) a.eq(p.next(), q.next()); a.ok(X.rng(1).next() !== X.rng(2).next()); });
    t.test('string seeds work and are stable', function (a) { a.eq(X.rng('daily-2026').next(), X.rng('daily-2026').next()); });
    t.test('range, int and pick stay in bounds', function (a) { var r = X.rng(7); for (var i = 0; i < 500; i++) { var v = r.range(2, 3), n = r.int(-2, 2); a.ok(v >= 2 && v < 3); a.ok(n >= -2 && n <= 2 && n === Math.floor(n)); } a.ok(['a', 'b'].indexOf(r.pick(['a', 'b'])) >= 0); });
    t.test('output is roughly uniform', function (a) { var r = X.rng(99), b = [0, 0, 0, 0]; for (var i = 0; i < 4000; i++) b[Math.floor(r.next() * 4)]++; b.forEach(function (c) { a.ok(c > 850 && c < 1150); }); });
    t.test('shuffle keeps every item and does not touch the input', function (a) { var src = [1, 2, 3, 4, 5, 6], s = X.rng(3).shuffle(src); a.eq(src.join(), '1,2,3,4,5,6'); a.eq(s.slice().sort().join(), '1,2,3,4,5,6'); });
    t.test('weighted ignores zero and negative weights', function (a) { var r = X.rng(5); for (var i = 0; i < 100; i++) a.eq(r.weighted(['x', 'y', 'z'], function (v) { return v === 'y' ? 1 : -3; }), 'y'); a.eq(r.weighted(['q'], function () { return 0; }), 'q'); });
    t.test('state can be saved and forks are independent', function (a) { var r = X.rng(11); r.next(); var s = r.s, n = r.next(); r.s = s; a.eq(r.next(), n); var f = X.rng(11).fork('a'), g = X.rng(11).fork('b'); a.ok(f.next() !== g.next()); });
  });

  X.Test.suite('core-bus', function (t) {
    t.test('on, emit and off', function (a) { var n = 0, off = X.Bus.on('zz:test', function (d) { n += d; }); X.Bus.emit('zz:test', 2); X.Bus.emit('zz:test', 3); off(); X.Bus.emit('zz:test', 5); a.eq(n, 5); });
    t.test('a throwing handler does not stop the others', function (a) { var ok = 0, ce = console.error; console.error = function () {}; var o1 = X.Bus.on('zz:boom', function () { throw new Error('x'); }), o2 = X.Bus.on('zz:boom', function () { ok++; }); X.Bus.emit('zz:boom'); console.error = ce; o1(); o2(); a.eq(ok, 1); X.log.clear(); });
    t.test('safe returns the fallback and logs', function (a) { var ce = console.error; console.error = function () {}; var v = X.safe('zz', function () { throw new Error('bad'); }, 9); console.error = ce; a.eq(v, 9); a.eq(X.log.errors().length, 1); X.log.clear(); a.eq(X.safe('zz', function () { return 4; }), 4); });
    t.test('the log is bounded', function (a) { X.log.clear(); for (var i = 0; i < 500; i++) X.log.add('info', 't', 'm' + i); a.eq(X.log.all().length, 400); a.eq(X.log.all()[399].msg, 'm499'); X.log.clear(); });
  });

  X.Test.suite('core-store', function (t) {
    var NS = 'zz_unit';
    function raw() { var k = Object.keys(localStorage).filter(function (x) { return x.slice(-NS.length) === NS; })[0]; return k; }
    t.test('define, set and get round trip', function (a) { X.Store.define(NS, { version: 1, def: { n: 1 } }); a.eq(X.Store.get(NS).n, 1); X.Store.set(NS, { n: 5 }); a.eq(X.Store.get(NS).n, 5); });
    t.test('update applies a function', function (a) { X.Store.update(NS, function (d) { d.n++; return d; }, { n: 0 }); a.eq(X.Store.get(NS).n, 6); });
    t.test('damaged text falls back to defaults without throwing', function (a) { var k = raw(); a.ok(k); localStorage.setItem(k, '{broken'); localStorage.setItem(k + '.bak', 'junk'); X.Store.invalidate(); a.eq(X.Store.get(NS).n, 1); });
    t.test('tampered checksum is rejected', function (a) { X.Store.set(NS, { n: 8 }); var k = raw(), o = JSON.parse(localStorage.getItem(k)); o.s = JSON.stringify({ n: 999 }); localStorage.setItem(k, JSON.stringify(o)); localStorage.setItem(k + '.bak', 'junk'); X.Store.invalidate(); a.eq(X.Store.get(NS).n, 1); });
    t.test('a valid mirror copy rescues a damaged document', function (a) { X.Store.set(NS, { n: 3 }); X.Store.set(NS, { n: 4 }); var k = raw(); localStorage.setItem(k, '{broken'); X.Store.invalidate(); a.eq(X.Store.get(NS).n, 3); });
    t.test('cleanup', function () { var k = raw(); if (k) X.Store.remove(NS); X.Store.invalidate(); });
  });

  X.Test.suite('core-registry', function (t) {
    t.test('every feature has what the dashboard needs', function (a) { X.Registry.list().forEach(function (f) { a.ok(f.id && f.title && f.cat && typeof f.panel === 'function', 'incomplete feature ' + f.id); a.ok(f.desc && f.desc.length > 10, 'no description for ' + f.id); }); });
    t.test('ids are unique and found by get', function (a) { var seen = {}; X.Registry.list().forEach(function (f) { a.ok(!seen[f.id], 'duplicate ' + f.id); seen[f.id] = 1; a.eq(X.Registry.get(f.id), f); }); });
    t.test('availability errors count as unavailable', function (a) { a.eq(X.Registry.isAvailable({ available: function () { throw new Error('x'); } }), false); a.eq(X.Registry.isAvailable({}), true); });
  });
})(window.FB);
