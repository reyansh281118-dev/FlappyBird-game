/*
 * x/localmp.js - local hot-seat multiplayer (2-4 players on one device, no network).
 * Every player flies the SAME generated course (X.World layout, one seed per round), so a score difference is skill, not luck.
 * Pure match logic (X.LocalMP.newMatch / submit / standings) is separate from the game glue below, so it is unit tested without a game.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  X.Store.define('mp', { version: 1, def: { players: ['p1'], rounds: 3, scoring: 'total', difficulty: 0.35, seed: 'party', history: [] } });

  var MP = X.LocalMP = {
    MIN: 2, MAX: 4, SCORING: { total: 'Highest total', best: 'Best single round', wins: 'Most round wins' },
    config: function () { return X.Store.get('mp'); },
    setConfig: function (patch) {
      X.Store.update('mp', function (c) {
        if (patch.players) { var ids = X.Profiles.list().map(function (p) { return p.id; }); c.players = patch.players.filter(function (id, i, a) { return ids.indexOf(id) >= 0 && a.indexOf(id) === i; }).slice(0, MP.MAX); }
        if (patch.rounds !== undefined) c.rounds = U.clamp(U.int(patch.rounds, 3), 1, 9); if (patch.scoring && MP.SCORING[patch.scoring]) c.scoring = patch.scoring;
        if (patch.difficulty !== undefined) c.difficulty = U.clamp(U.num(patch.difficulty, 0.35), 0, 1); if (patch.seed !== undefined) c.seed = U.sanitizeText(patch.seed, 20) || 'party'; return c;
      }); X.Bus.emit('mp:config', MP.config());
    },
    /* ---- pure match logic ---- */
    newMatch: function (players, o) {
      o = o || {}; if (!Array.isArray(players) || players.length < MP.MIN || players.length > MP.MAX) return null;
      return { players: players.map(function (p) { return { id: p.id, name: U.sanitizeText(p.name, 16) || p.id, colour: p.colour, scores: [] }; }), rounds: U.clamp(U.int(o.rounds, 3), 1, 9), scoring: MP.SCORING[o.scoring] ? o.scoring : 'total', round: 0, turn: 0, done: false, seed: U.sanitizeText(o.seed, 20) || 'party', difficulty: U.clamp(U.num(o.difficulty, 0.35), 0, 1) };
    },
    /* who flies now: the starting player rotates every round so nobody always goes first */
    current: function (m) { return m.done ? null : m.players[(m.round + m.turn) % m.players.length]; },
    courseSeed: function (m) { return m.seed + '-r' + (m.round + 1); },
    submit: function (m, score) {
      if (m.done) return m; var p = MP.current(m); p.scores[m.round] = Math.max(0, U.int(score, 0)); m.turn++;
      if (m.turn >= m.players.length) { m.turn = 0; m.round++; if (m.round >= m.rounds) m.done = true; } return m;
    },
    roundWinners: function (m, r) {
      var best = -1, ids = []; m.players.forEach(function (p) { var s = p.scores[r]; if (s == null) return; if (s > best) { best = s; ids = [p.id]; } else if (s === best) ids.push(p.id); }); return best > 0 ? ids : [];
    },
    standings: function (m) {
      var rows = m.players.map(function (p) {
        var done = p.scores.filter(function (s) { return s != null; }), wins = 0; for (var r = 0; r < m.rounds; r++) if (MP.roundWinners(m, r).indexOf(p.id) >= 0) wins++;
        return { id: p.id, name: p.name, colour: p.colour, scores: p.scores.slice(), total: done.reduce(function (a, b) { return a + b; }, 0), best: done.length ? Math.max.apply(null, done) : 0, wins: wins };
      });
      var key = { total: 'total', best: 'best', wins: 'wins' }[m.scoring];
      rows.sort(function (a, b) { return b[key] - a[key] || b.total - a.total || b.best - a.best; });
      rows.forEach(function (r, i) { r.rank = i && r[key] === rows[i - 1][key] && r.total === rows[i - 1].total ? rows[i - 1].rank : i + 1; }); return rows;
    },
    winners: function (m) { var s = MP.standings(m); return s.filter(function (r) { return r.rank === 1; }); },

    /* ---- game glue ---- */
    match: null,
    start: function (ids) {
      var c = MP.config(), list = (ids || c.players).map(X.Profiles.get).filter(Boolean), m = MP.newMatch(list, c); if (!m) return null; MP.match = m; MP.playTurn(); return m;
    },
    playTurn: function () {
      var m = MP.match; if (!m || m.done) return; var cur = MP.current(m);
      X.Session.play('mp', { seed: MP.courseSeed(m), difficulty: m.difficulty, round: m.round + 1, rounds: m.rounds, player: cur.id, name: cur.name }, { match: m });
    },
    abandon: function () { MP.match = null; if (X.Session.is('mp')) X.Session.end('abandoned'); },
    finish: function () {
      var m = MP.match; if (!m) return; var st = MP.standings(m), win = st.filter(function (r) { return r.rank === 1; }).map(function (r) { return r.id; });
      win.forEach(function (id) { X.Profiles.addWin(id); });
      if (!m.tag) X.Store.update('mp', function (c) { c.history = [{ at: Date.now(), scoring: m.scoring, rounds: m.rounds, rows: st.map(function (r) { return { name: r.name, total: r.total, rank: r.rank }; }) }].concat(c.history).slice(0, 10); return c; });
      X.Bus.emit('mp:finished', { match: m, standings: st }); X.Session.end('finished');
    }
  };

  X.Hooks.contribute('mp', function (S, game, session) {
    if (!session || session.kind !== 'mp') return; var c = session.cfg;
    S.x.layout = 'world'; S.x.layoutCfg = { seed: c.seed, biome: 'meadow', difficulty: c.difficulty, endless: true, length: 40 }; S.x.world = null;
    S.gameSpeed = 1; S.pipeGap = 1; S.movingPipes = false;
  }, 40);

  /* record the score for the player whose turn it was, then let the UI show the hand-over screen */
  X.Hooks.on('gameover', function (g, info) {
    if (!X.Session.is('mp') || !MP.match || MP.match.done) return; var m = MP.match, cur = MP.current(m); if (!cur) return;
    MP.submit(m, info.score); X.Profiles.record(cur.id, info.score, info.seconds, false); X.Bus.emit('mp:turn', { match: m, player: cur, score: info.score });
  });

  X.Test.suite('localmp', function (t) {
    function mk(sc) { return MP.newMatch([{ id: 'a', name: 'A', colour: '#fff' }, { id: 'b', name: 'B', colour: '#fff' }, { id: 'c', name: 'C', colour: '#fff' }], { rounds: 2, scoring: sc || 'total' }); }
    t.test('match needs 2-4 players', function (a) { a.eq(MP.newMatch([{ id: 'a' }]), null); a.eq(MP.newMatch([1, 2, 3, 4, 5].map(function (i) { return { id: 'x' + i }; })), null); a.ok(mk()); });
    t.test('turn order rotates each round and the match ends after the last turn', function (a) {
      var m = mk(), order = []; while (!m.done) { order.push(MP.current(m).id); MP.submit(m, 1); } a.eq(order, ['a', 'b', 'c', 'b', 'c', 'a']); a.eq(MP.current(m), null); a.eq(MP.submit(m, 5).done, true);
    });
    t.test('each round has its own course seed', function (a) { var m = mk(); var s1 = MP.courseSeed(m); [1, 2, 3].forEach(function () { MP.submit(m, 1); }); a.ok(MP.courseSeed(m) !== s1); });
    t.test('standings by total, with ties sharing a rank', function (a) {
      var m = mk(); [10, 4, 7, 3, 9, 7].forEach(function (s) { MP.submit(m, s); });
      var st = MP.standings(m); a.eq(st.map(function (r) { return r.id + r.total; }), ['a17', 'c16', 'b7']); a.eq(st.map(function (r) { return r.rank; }), [1, 2, 3]);
      var m2 = mk(); [5, 5, 1, 5, 1, 5].forEach(function (s) { MP.submit(m2, s); }); var s2 = MP.standings(m2); a.ok(s2.filter(function (r) { return r.rank === 1; }).length >= 1);
    });
    t.test('scoring modes: best round and round wins', function (a) {
      var m = mk('best'); [3, 12, 4, 6, 6, 6].forEach(function (s) { MP.submit(m, s); }); a.eq(MP.standings(m)[0].id, 'b');
      var w = mk('wins'); [9, 1, 1, 1, 1, 9].forEach(function (s) { MP.submit(w, s); }); var st = MP.standings(w); a.ok(st[0].wins >= st[1].wins);
    });
    t.test('zero scores never win a round', function (a) { var m = mk(); [0, 0, 0].forEach(function (s) { MP.submit(m, s); }); a.eq(MP.roundWinners(m, 0), []); });
    t.test('config keeps only known profiles, 4 at most', function (a) { var keep = MP.config(); MP.setConfig({ players: ['p1', 'p1', 'zzz', 'p2', 'p3', 'p4', 'p5'], rounds: 99, scoring: 'x' }); var c = MP.config(); a.ok(c.players.length <= 4 && c.players.every(function (id) { return X.Profiles.get(id); })); a.eq(c.rounds, 9); a.ok(MP.SCORING[c.scoring]); X.Store.set('mp', keep); });
  });
})(window.FB);
