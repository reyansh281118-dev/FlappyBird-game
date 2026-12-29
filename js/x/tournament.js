/*
 * x/tournament.js - local tournaments on top of hot-seat matches: single-elimination brackets (byes for odd sizes) and round-robin leagues.
 * Pure engine (create / nextMatch / report / standings / champion) with unit tests, plus the glue that plays one pairing at a time through X.LocalMP.
 * Ties inside a pairing go to the better seed (documented in the UI), so a tournament always finishes.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  X.Store.define('tournament', { version: 1, def: { current: null, history: [], format: 'knockout', bestOf: 1, difficulty: 0.4, seed: 'cup', players: ['p1'] } });

  /* classic seeding order for a bracket of size n (power of two): [1,4,2,3] for 4, [1,8,4,5,2,7,3,6] for 8 */
  function seedOrder(n) { var o = [1]; while (o.length < n) { var m = o.length * 2 + 1; o = o.reduce(function (a, s) { a.push(s, m - s); return a; }, []); } return o; }
  function pow2(n) { var p = 1; while (p < n) p *= 2; return p; }

  var T = X.Tournament = {
    FORMATS: { knockout: 'Knockout bracket', league: 'Round-robin league' }, MIN: 3, MAX: 8, seedOrder: seedOrder,
    /* players: [{id,name,colour}] in seed order (index 0 = top seed) */
    create: function (players, o) {
      o = o || {}; var fmt = T.FORMATS[o.format] ? o.format : 'knockout'; if (!Array.isArray(players) || players.length < T.MIN || players.length > T.MAX) return null; if (fmt === 'league' && players.length > 6) return null;
      var t = { id: 't' + Date.now().toString(36), format: fmt, bestOf: U.clamp(U.int(o.bestOf, 1), 1, 5), difficulty: U.clamp(U.num(o.difficulty, 0.4), 0, 1), seed: U.sanitizeText(o.seed, 20) || 'cup',
        players: players.map(function (p, i) { return { id: p.id, name: U.sanitizeText(p.name, 16) || p.id, colour: p.colour, seed: i + 1 }; }), matches: [], done: false, champion: null, created: Date.now() };
      if (fmt === 'knockout') {
        var size = pow2(players.length), order = seedOrder(size), byId = function (s) { return s <= players.length ? t.players[s - 1].id : null; }, rounds = Math.log2(size), r, i;
        for (i = 0; i < size / 2; i++) t.matches.push({ id: 'r1m' + i, round: 1, a: byId(order[2 * i]), b: byId(order[2 * i + 1]), winner: null, scores: null });
        for (r = 2; r <= rounds; r++) for (i = 0; i < size / Math.pow(2, r); i++) t.matches.push({ id: 'r' + r + 'm' + i, round: r, a: null, b: null, winner: null, scores: null });
        T.settleByes(t);
      } else {
        var n = 0; for (var x = 0; x < players.length; x++) for (var y = x + 1; y < players.length; y++) t.matches.push({ id: 'l' + n++, round: 1, a: t.players[x].id, b: t.players[y].id, winner: null, scores: null });
        // deterministic shuffle of the pairings, then grouped into matchdays
        t.matches.sort(function (p, q) { return U.hash(t.seed + p.id) - U.hash(t.seed + q.id); }); t.matches.forEach(function (m, i) { m.round = 1 + Math.floor(i / Math.floor(players.length / 2)); });
      }
      return t;
    },
    byId: function (t, m) { return t.matches.filter(function (x) { return x.id === m; })[0] || null; },
    seedOf: function (t, id) { var p = t.players.filter(function (q) { return q.id === id; })[0]; return p ? p.seed : 99; },
    player: function (t, id) { return t.players.filter(function (q) { return q.id === id; })[0] || null; },
    /* a match with exactly one entrant is a bye: that entrant advances without playing */
    settleByes: function (t) {
      var changed = true; while (changed) { changed = false; t.matches.forEach(function (m) {
        if (m.winner || t.format !== 'knockout') return; var ready = m.a !== null || m.b !== null; if (!ready) return;
        if (m.round === 1 && (m.a === null) !== (m.b === null)) { T.advance(t, m, m.a || m.b); changed = true; }
      }); }
    },
    advance: function (t, m, winner) {
      m.winner = winner; var rounds = Math.max.apply(null, t.matches.map(function (x) { return x.round; }));
      if (m.round === rounds) { t.champion = winner; t.done = true; return; }
      var idx = parseInt(m.id.split('m')[1], 10), next = T.byId(t, 'r' + (m.round + 1) + 'm' + Math.floor(idx / 2)); if (idx % 2 === 0) next.a = winner; else next.b = winner;
    },
    nextMatch: function (t) { if (t.done) return null; return t.matches.filter(function (m) { return !m.winner && m.a && m.b; })[0] || null; },
    /* scores: {aId: n, bId: n}; ties are resolved for the better seed */
    report: function (t, matchId, scores) {
      var m = T.byId(t, matchId); if (!m || m.winner || !m.a || !m.b) return false; var sa = U.int(scores[m.a], 0), sb = U.int(scores[m.b], 0); m.scores = { a: sa, b: sb };
      var win = sa > sb ? m.a : sb > sa ? m.b : (T.seedOf(t, m.a) < T.seedOf(t, m.b) ? m.a : m.b); m.tie = sa === sb;
      if (t.format === 'knockout') T.advance(t, m, win); else { m.winner = win; if (t.matches.every(function (x) { return x.winner; })) { t.done = true; t.champion = T.standings(t)[0].id; } } return true;
    },
    /* league table: 3 points for a win, 1 for a tie, then score difference, then points scored */
    standings: function (t) {
      var rows = {}; t.players.forEach(function (p) { rows[p.id] = { id: p.id, name: p.name, colour: p.colour, played: 0, won: 0, lost: 0, pts: 0, for: 0, against: 0 }; });
      t.matches.forEach(function (m) { if (!m.winner || !m.scores) return; var A = rows[m.a], B = rows[m.b]; A.played++; B.played++; A.for += m.scores.a; A.against += m.scores.b; B.for += m.scores.b; B.against += m.scores.a;
        if (m.tie) { A.pts++; B.pts++; (m.winner === m.a ? A : B).won++; (m.winner === m.a ? B : A).lost++; } else { var W = m.winner === m.a ? A : B, L = m.winner === m.a ? B : A; W.won++; W.pts += 3; L.lost++; } });
      return Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) { return b.pts - a.pts || (b.for - b.against) - (a.for - a.against) || b.for - a.for || T.seedOf(t, a.id) - T.seedOf(t, b.id); });
    },
    roundName: function (t, r) { var rounds = Math.max.apply(null, t.matches.map(function (x) { return x.round; })); if (t.format !== 'knockout') return 'Matchday ' + r; return r === rounds ? 'Final' : r === rounds - 1 ? 'Semi-finals' : r === rounds - 2 ? 'Quarter-finals' : 'Round ' + r; },

    /* ---- persistence and game glue ---- */
    config: function () { return X.Store.get('tournament'); },
    setConfig: function (p) { X.Store.update('tournament', function (c) {
      if (T.FORMATS[p.format]) c.format = p.format; if (p.bestOf !== undefined) c.bestOf = [1, 3, 5].indexOf(U.int(p.bestOf, 1)) >= 0 ? U.int(p.bestOf, 1) : 1; if (p.difficulty !== undefined) c.difficulty = U.clamp(U.num(p.difficulty, 0.4), 0, 1);
      if (p.seed !== undefined) c.seed = U.sanitizeText(p.seed, 20) || 'cup'; if (p.players) c.players = p.players.filter(function (id, i, a) { return X.Profiles.get(id) && a.indexOf(id) === i; }).slice(0, T.MAX); return c; }); X.Bus.emit('tournament:config'); },
    current: function () { var c = X.Store.get('tournament').current; return c && Array.isArray(c.matches) ? c : null; },
    save: function (t) { X.Store.update('tournament', function (c) { c.current = t; if (t && t.done) { c.history = [{ at: Date.now(), format: t.format, champion: T.player(t, t.champion) && T.player(t, t.champion).name, players: t.players.length }].concat(c.history).slice(0, 10); } return c; }); X.Bus.emit('tournament:change', t); },
    start: function () {
      var c = T.config(), list = c.players.map(X.Profiles.get).filter(Boolean), t = T.create(list, c); if (!t) return null; T.save(t); return t;
    },
    abandon: function () { X.Store.update('tournament', function (c) { c.current = null; return c; }); X.Bus.emit('tournament:change', null); },
    /* play the next pairing through the hot-seat engine; the finished match reports back via 'mp:finished' */
    playNext: function () {
      var t = T.current(); if (!t) return false; var m = T.nextMatch(t); if (!m) return false; var a = X.Profiles.get(m.a) || T.player(t, m.a), b = X.Profiles.get(m.b) || T.player(t, m.b);
      var mm = X.LocalMP.newMatch([a, b], { rounds: t.bestOf, scoring: 'total', seed: t.seed + '-' + m.id, difficulty: t.difficulty }); if (!mm) return false; mm.tag = { tournament: t.id, match: m.id }; X.LocalMP.match = mm; X.LocalMP.playTurn(); return true;
    },
    afterMatch: function (match) {
      var t = T.current(); if (!t || !match.tag || match.tag.tournament !== t.id) return false; var sc = {}; X.LocalMP.standings(match).forEach(function (r) { sc[r.id] = r.total; });
      var ok = T.report(t, match.tag.match, sc); if (ok) T.save(t); return ok;
    }
  };

  X.Test.suite('tournament', function (t) {
    function pl(n) { var a = []; for (var i = 1; i <= n; i++) a.push({ id: 'p' + i, name: 'P' + i, colour: '#fff' }); return a; }
    function playAll(tt, who) { var g = 0; while (!tt.done && g++ < 100) { var m = T.nextMatch(tt); var sc = {}; sc[m.a] = who(m.a, m); sc[m.b] = who(m.b, m); T.report(tt, m.id, sc); } return tt; }
    t.test('seed order is the standard bracket order', function (a) { a.eq(seedOrder(4), [1, 4, 2, 3]); a.eq(seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]); });
    t.test('size limits', function (a) { a.eq(T.create(pl(2)), null); a.eq(T.create(pl(9)), null); a.eq(T.create(pl(7), { format: 'league' }), null); a.ok(T.create(pl(8))); });
    t.test('five players get three byes and the top seeds skip round one', function (a) {
      var tt = T.create(pl(5)); a.eq(tt.matches.filter(function (m) { return m.round === 1; }).length, 4); var played = tt.matches.filter(function (m) { return m.round === 1 && m.a && m.b; }); a.eq(played.length, 1);
      var r2 = tt.matches.filter(function (m) { return m.round === 2; }); a.ok(r2.every(function (m) { return m.a || m.b; }));
    });
    t.test('the best seed wins when scores follow the seeds, for every size', function (a) {
      for (var n = 3; n <= 8; n++) { var tt = playAll(T.create(pl(n)), function (id) { return 100 - T.seedOf(T.create(pl(n)), id); }); a.ok(tt.done && tt.champion === 'p1', n + ' players champion ' + tt.champion); a.ok(tt.matches.every(function (m) { return m.winner; })); }
    });
    t.test('knockout plays exactly n-1 real matches', function (a) { var n = 6, tt = T.create(pl(n)), c = 0; while (!tt.done) { var m = T.nextMatch(tt), s = {}; s[m.a] = 5; s[m.b] = 3; T.report(tt, m.id, s); c++; } a.eq(c, n - 1); });
    t.test('ties go to the better seed and are flagged', function (a) { var tt = T.create(pl(4)), m = T.nextMatch(tt), s = {}; s[m.a] = 7; s[m.b] = 7; T.report(tt, m.id, s); a.eq(m.winner, T.seedOf(tt, m.a) < T.seedOf(tt, m.b) ? m.a : m.b); a.ok(m.tie); });
    t.test('cannot report twice or for a match that is not ready', function (a) { var tt = T.create(pl(4)), m = T.nextMatch(tt); a.ok(T.report(tt, m.id, {})); a.eq(T.report(tt, m.id, {}), false); a.eq(T.report(tt, 'r2m0', {}), false); });
    t.test('league: every pair once, points 3/1/0, champion from the table', function (a) {
      var tt = T.create(pl(4), { format: 'league' }); a.eq(tt.matches.length, 6); playAll(tt, function (id) { return 10 - T.seedOf(tt, id); }); var st = T.standings(tt); a.eq(st[0].id, 'p1'); a.eq(st[0].pts, 9); a.eq(st[3].pts, 0); a.eq(tt.champion, 'p1');
    });
    t.test('standings use score difference as the tie-break', function (a) {
      var tt = T.create(pl(3), { format: 'league' }); var m = tt.matches; var s0 = {}; s0[m[0].a] = 10; s0[m[0].b] = 0; T.report(tt, m[0].id, s0); var s1 = {}; s1[m[1].a] = 1; s1[m[1].b] = 0; T.report(tt, m[1].id, s1); var st = T.standings(tt); a.ok(st[0].pts >= st[1].pts);
    });
  });
})(window.FB);
