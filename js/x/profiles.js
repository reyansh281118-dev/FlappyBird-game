/*
 * x/profiles.js - local player profiles (offline, no accounts). A profile is a name, a colour and its own rolling statistics.
 * The active profile receives the result of every normal round; hot-seat and tournament sessions credit the player whose turn it was
 * through X.Profiles.record(). Data lives in the 'profiles' store (localStorage, versioned, checksummed) and is part of every save slot.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;
  var COLOURS = ['#ffd23f', '#6fe39a', '#5cc8ff', '#ff8a5c', '#c792ff', '#ff6b9d', '#9be37a', '#f2f2f2'], MAX = 8, KEEP = 30;

  X.Store.define('profiles', { version: 1, def: { active: 'p1', next: 2, list: [{ id: 'p1', name: 'Player 1', colour: COLOURS[0], created: 0, games: 0, best: 0, total: 0, seconds: 0, last: 0, wins: 0, recent: [] }] } });

  function clean(p, i) {
    return { id: /^p\d{1,4}$/.test(String(p && p.id)) ? p.id : 'p' + (i + 1), name: U.sanitizeText(p && p.name, 16) || 'Player ' + (i + 1), colour: COLOURS.indexOf(p && p.colour) >= 0 ? p.colour : COLOURS[i % COLOURS.length],
      created: U.num(p && p.created, 0), games: Math.max(0, U.int(p && p.games, 0)), best: Math.max(0, U.int(p && p.best, 0)), total: Math.max(0, U.int(p && p.total, 0)), seconds: Math.max(0, U.num(p && p.seconds, 0)), last: U.num(p && p.last, 0), wins: Math.max(0, U.int(p && p.wins, 0)),
      recent: Array.isArray(p && p.recent) ? p.recent.slice(0, KEEP).map(function (n) { return Math.max(0, U.int(n, 0)); }) : [] };
  }
  /* repair whatever was loaded: unique ids, at least one profile, valid active id, no more than MAX */
  function normalise(d) {
    var seen = {}, list = (Array.isArray(d.list) ? d.list : []).slice(0, MAX).map(clean).filter(function (p) { if (seen[p.id]) return false; seen[p.id] = 1; return true; });
    if (!list.length) list = [clean({}, 0)];
    d.list = list; if (!seen[d.active] && !list.some(function (p) { return p.id === d.active; })) d.active = list[0].id; d.next = Math.max(U.int(d.next, 2), list.length + 1); return d;
  }

  var P = X.Profiles = {
    COLOURS: COLOURS, MAX: MAX,
    data: function () { var d = normalise(X.Store.get('profiles')); return d; },
    list: function () { return P.data().list; },
    get: function (id) { return P.list().filter(function (p) { return p.id === id; })[0] || null; },
    active: function () { var d = P.data(); return P.get(d.active) || d.list[0]; },
    save: function (d) { X.Store.set('profiles', normalise(d)); X.Bus.emit('profiles:change'); },
    create: function (name, colour) {
      var d = P.data(); if (d.list.length >= MAX) return null; var id = 'p' + d.next, p = clean({ id: id, name: name, colour: colour, created: Date.now() }, d.list.length);
      d.list.push(p); d.next++; P.save(d); return p;
    },
    update: function (id, patch) { var d = P.data(), p = d.list.filter(function (x) { return x.id === id; })[0]; if (!p) return false; if (patch.name !== undefined) p.name = U.sanitizeText(patch.name, 16) || p.name; if (COLOURS.indexOf(patch.colour) >= 0) p.colour = patch.colour; P.save(d); return true; },
    remove: function (id) { var d = P.data(); if (d.list.length <= 1) return false; var n = d.list.length; d.list = d.list.filter(function (p) { return p.id !== id; }); if (d.list.length === n) return false; if (d.active === id) d.active = d.list[0].id; P.save(d); return true; },
    setActive: function (id) { var d = P.data(); if (!d.list.some(function (p) { return p.id === id; })) return false; d.active = id; P.save(d); return true; },
    /* credit a finished round (score, seconds) to a profile; recent keeps the last KEEP scores for averages and sparklines */
    record: function (id, score, seconds, won) {
      var d = P.data(), p = d.list.filter(function (x) { return x.id === id; })[0]; if (!p) return false; score = Math.max(0, U.int(score, 0));
      p.games++; p.total += score; p.best = Math.max(p.best, score); p.seconds += Math.max(0, U.num(seconds, 0)); p.last = Date.now(); if (won) p.wins++; p.recent = [score].concat(p.recent).slice(0, KEEP); P.save(d); return true;
    },
    addWin: function (id) { var d = P.data(), p = d.list.filter(function (x) { return x.id === id; })[0]; if (!p) return false; p.wins++; P.save(d); return true; },
    average: function (p) { return p.games ? p.total / p.games : 0; },
    recentAverage: function (p) { return p.recent.length ? U.mean(p.recent) : 0; },
    ranking: function () { return P.list().slice().sort(function (a, b) { return b.best - a.best || b.wins - a.wins; }); },
    reset: function (id) { var d = P.data(), p = d.list.filter(function (x) { return x.id === id; })[0]; if (!p) return false; Object.assign(p, { games: 0, best: 0, total: 0, seconds: 0, wins: 0, recent: [], last: 0 }); P.save(d); return true; }
  };

  /* ordinary rounds are credited to the active profile; hot-seat and tournament sessions credit their own player */
  X.Hooks.on('gameover', function (g, info) {
    var k = X.Session.kind; if (k === 'mp' || k === 'tournament' || k === 'duel') return;
    P.record(P.active().id, info.score, info.seconds, false);
  });

  X.Test.suite('profiles', function (t) {
    var keep;
    t.test('setup', function () { keep = X.Store.get('profiles'); X.Store.set('profiles', { active: 'p1', next: 2, list: [clean({ id: 'p1', name: 'A' }, 0)] }); });
    t.test('create, rename, activate and remove', function (a) {
      var p = P.create('<b>Bob</b>', '#6fe39a'); a.ok(p && p.name.indexOf('<') < 0 && p.id !== 'p1'); a.ok(P.update(p.id, { name: 'Zed', colour: 'red' })); a.eq(P.get(p.id).name, 'Zed'); a.eq(P.get(p.id).colour, '#6fe39a');
      a.ok(P.setActive(p.id)); a.eq(P.active().id, p.id); a.ok(P.remove(p.id)); a.eq(P.active().id, 'p1'); a.eq(P.remove('p1'), false);
    });
    t.test('limit of profiles and unique ids', function (a) { for (var i = 0; i < 12; i++) P.create('n' + i); var l = P.list(); a.eq(l.length, MAX); a.eq(new Set(l.map(function (p) { return p.id; })).size, MAX); l.slice(1).forEach(function (p) { P.remove(p.id); }); a.eq(P.list().length, 1); });
    t.test('record keeps totals, best, wins and a bounded history', function (a) {
      for (var i = 1; i <= 40; i++) P.record('p1', i, 10, i === 40); var p = P.get('p1'); a.eq(p.games, 40); a.eq(p.best, 40); a.eq(p.wins, 1); a.eq(p.recent.length, KEEP); a.eq(p.recent[0], 40); a.near(P.average(p), 20.5, 1e-9); a.eq(P.record('nope', 5), false);
    });
    t.test('corrupt saved data is repaired', function (a) {
      X.Store.set('profiles', { active: 'zzz', next: 'x', list: [{ id: 'p3', name: 5, colour: 'bad', games: -4, best: 'x', recent: [1, 'a'] }, { id: 'p3', name: 'dup' }, null] }); var l = P.list(); a.eq(l.length >= 1, true); a.ok(P.active()); a.eq(new Set(l.map(function (p) { return p.id; })).size, l.length); a.ok(l.every(function (p) { return p.games >= 0 && p.recent.every(isFinite); }));
    });
    t.test('teardown', function () { X.Store.set('profiles', keep); X.Bus.emit('profiles:change'); });
  });
})(window.FB);
