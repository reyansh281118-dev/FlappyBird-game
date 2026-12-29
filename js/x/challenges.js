/*
 * x/challenges.js - daily, weekly and seasonal challenges, generated locally from the date (no server, no clock tricks needed).
 * The set for a period is a pure function of its key (2026-12-20, 2026-W51, 2026-winter), so it is identical on every device and
 * regenerates identically if the save is lost. Progress comes only from X.Bus events (round:end, campaign:result, ...).
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  X.Store.define('challenges', { version: 1, def: { daily: null, weekly: null, seasonal: null, done: 0 } });

  /* template: metric(event) -> amount; mode 'sum' adds up, 'max' keeps the largest. targets per period: [daily, weekly, seasonal] */
  var T = [
    { id: 'score-max', ev: 'round:end', mode: 'max', text: 'Score {n} in a single round', m: function (e) { return e.practice ? 0 : e.score; }, t: [12, 30, 60] },
    { id: 'rounds', ev: 'round:end', mode: 'sum', text: 'Play {n} rounds', m: function (e) { return e.practice ? 0 : 1; }, t: [5, 25, 120] },
    { id: 'score-sum', ev: 'round:end', mode: 'sum', text: 'Score {n} points in total', m: function (e) { return e.practice ? 0 : e.score; }, t: [40, 250, 1200] },
    { id: 'seconds', ev: 'round:end', mode: 'sum', text: 'Fly for {n} seconds in total', m: function (e) { return e.practice ? 0 : Math.round(e.seconds); }, t: [90, 600, 3000] },
    { id: 'coins', ev: 'round:end', mode: 'sum', text: 'Collect {n} coins', m: function (e) { return e.coins; }, t: [6, 30, 120] },
    { id: 'bad-weather', ev: 'round:end', mode: 'sum', text: 'Play {n} rounds in bad weather', m: function (e) { return e.bad && !e.practice ? 1 : 0; }, t: [2, 8, 40] },
    { id: 'physics', ev: 'round:end', mode: 'sum', text: 'Play {n} rounds with a special physics preset', m: function (e) { return e.physics !== 'classic' && !e.practice ? 1 : 0; }, t: [2, 8, 40] },
    { id: 'world', ev: 'round:end', mode: 'max', text: 'Score {n} in a generated world', m: function (e) { return e.kind === 'worldgen' ? e.score : 0; }, t: [8, 20, 45] },
    { id: 'long-run', ev: 'round:end', mode: 'max', text: 'Survive {n} seconds in one round', m: function (e) { return e.practice ? 0 : Math.round(e.seconds); }, t: [20, 40, 70] },
    { id: 'flaps', ev: 'round:end', mode: 'sum', text: 'Flap {n} times', m: function (e) { return e.flaps; }, t: [80, 500, 2500] },
    { id: 'campaign-stars', ev: 'campaign:result', mode: 'sum', text: 'Earn {n} campaign stars', m: function (e) { return e.improved; }, t: [1, 4, 20] },
    { id: 'campaign-clear', ev: 'campaign:result', mode: 'sum', text: 'Clear {n} campaign missions', m: function (e) { return e.first ? 1 : 0; }, t: [1, 3, 12] },
    { id: 'mp', ev: 'mp:finished', mode: 'sum', text: 'Finish {n} hot-seat matches', m: function () { return 1; }, t: [1, 3, 10] },
    { id: 'bench', ev: 'ai:result', mode: 'sum', text: 'Run {n} bot benchmarks', m: function () { return 1; }, t: [1, 2, 6] }
  ];
  var PERIODS = { daily: { n: 3, coins: 15, xp: 20, label: 'Daily' }, weekly: { n: 4, coins: 60, xp: 80, label: 'Weekly' }, seasonal: { n: 5, coins: 220, xp: 300, label: 'Seasonal' } };
  var IDX = { daily: 0, weekly: 1, seasonal: 2 };

  function keyFor(period, d) { return period === 'daily' ? U.dateKey(d) : period === 'weekly' ? U.weekKey(d) : U.seasonKey(d); }
  /* the challenges of one period, chosen by a seeded shuffle of the templates (so no two in a set repeat) */
  function generate(period, key) {
    var r = X.rng(U.hash('chal:' + period + ':' + key)), pool = T.slice(), out = [], p = PERIODS[period];
    while (out.length < p.n && pool.length) { var t = pool.splice(r.int(0, pool.length - 1), 1)[0], jitter = 1 + (r.next() - 0.5) * 0.3, target = Math.max(1, Math.round(t.t[IDX[period]] * jitter)); if (target > 20) target = Math.round(target / 5) * 5; out.push({ tpl: t.id, target: target, prog: 0, claimed: false }); }
    return out;
  }
  function tpl(id) { for (var i = 0; i < T.length; i++) if (T[i].id === id) return T[i]; return null; }
  function sane(set, period, key) {
    if (!set || set.key !== key || !Array.isArray(set.items)) return null;
    var items = set.items.filter(function (c) { return c && tpl(c.tpl) && U.num(c.target, 0) > 0; }).map(function (c) { return { tpl: c.tpl, target: Math.round(c.target), prog: Math.max(0, U.num(c.prog, 0)), claimed: !!c.claimed }; });
    return items.length ? { key: key, items: items.slice(0, PERIODS[period].n) } : null;
  }

  var Ch = X.Challenges = {
    PERIODS: PERIODS, templates: T, generate: generate, keyFor: keyFor,
    /* the active sets, created (or regenerated if the stored one is from an old period or damaged) on demand */
    current: function (now) {
      var d = now || new Date(), st = X.Store.get('challenges'), out = {}, dirty = false;
      Object.keys(PERIODS).forEach(function (p) { var key = keyFor(p, d), s = sane(st[p], p, key); if (!s) { s = { key: key, items: generate(p, key) }; dirty = true; } out[p] = s; });
      if (dirty) X.Store.update('challenges', function (c) { Object.keys(out).forEach(function (p) { c[p] = out[p]; }); return c; }); return out;
    },
    describe: function (c) { return tpl(c.tpl).text.replace('{n}', U.fmtNum(c.target)); },
    complete: function (c) { return c.prog >= c.target; },
    reward: function (period) { return { coins: PERIODS[period].coins, xp: PERIODS[period].xp }; },
    /* feed one event into every open challenge that listens to it */
    feed: function (ev, data, now) {
      var cur = Ch.current(now), changed = [];
      Object.keys(cur).forEach(function (p) { cur[p].items.forEach(function (c, i) { var t = tpl(c.tpl); if (t.ev !== ev || c.claimed) return; var v = Math.max(0, U.num(t.m(data), 0)), was = c.prog; c.prog = t.mode === 'max' ? Math.max(c.prog, v) : c.prog + v; if (c.prog > c.target * 1000) c.prog = c.target * 1000; if (c.prog !== was) { changed.push({ period: p, index: i, text: Ch.describe(c), done: Ch.complete(c) && was < c.target }); } }); });
      if (changed.length) { X.Store.update('challenges', function (s) { Object.keys(cur).forEach(function (p) { s[p] = cur[p]; }); return s; }); X.Bus.emit('challenges:change', changed); } return changed;
    },
    claim: function (period, index, now) {
      var cur = Ch.current(now), c = cur[period] && cur[period].items[index]; if (!c || c.claimed || !Ch.complete(c)) return null; c.claimed = true;
      X.Store.update('challenges', function (s) { s[period] = cur[period]; s.done++; return s; }); var r = X.Rewards.grant(Object.assign({ source: PERIODS[period].label + ' challenge' }, Ch.reward(period))); X.Bus.emit('challenges:change', [{ period: period, index: index, claimed: true }]); return r;
    },
    claimable: function () { var cur = Ch.current(), n = 0; Object.keys(cur).forEach(function (p) { cur[p].items.forEach(function (c) { if (!c.claimed && Ch.complete(c)) n++; }); }); return n; },
    completed: function () { return X.Store.get('challenges').done; },
    /* seconds until the period changes (local time) */
    timeLeft: function (period, now) {
      var d = now || new Date(), end;
      if (period === 'daily') end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      else if (period === 'weekly') end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (8 - (d.getDay() || 7)));
      else { var m = d.getMonth(), nm = m === 11 || m < 2 ? 2 : m < 5 ? 5 : m < 8 ? 8 : 11, y = d.getFullYear() + (m === 11 ? 1 : 0); end = new Date(y, nm, 1); }
      return Math.max(0, Math.round((end - d) / 1000));
    }
  };

  ['round:end', 'campaign:result', 'mp:finished', 'ai:result'].forEach(function (ev) { X.Bus.on(ev, function (d) { X.safe('challenges:' + ev, function () { Ch.feed(ev, d || {}); }); }); });

  X.Test.suite('challenges', function (t) {
    var keep, keepA, keepR, coins0;
    t.test('setup', function () { keepA = X.Store.get('achv'); keepR = X.Store.get('rewards'); coins0 = FB.Progress.coins(); keep = X.Store.get('challenges'); X.Store.set('challenges', { daily: null, weekly: null, seasonal: null, done: 0 }); });
    t.test('the same date always gives the same set, different dates differ', function (a) {
      a.eq(generate('daily', '2026-12-20'), generate('daily', '2026-12-20')); var seen = {}; for (var i = 1; i <= 20; i++) seen[JSON.stringify(generate('daily', '2026-12-' + U.pad(i)))] = 1; a.ok(Object.keys(seen).length >= 15);
    });
    t.test('sets have the right size and no repeated template', function (a) { Object.keys(PERIODS).forEach(function (p) { var s = generate(p, 'k'); a.eq(s.length, PERIODS[p].n); a.eq(new Set(s.map(function (c) { return c.tpl; })).size, s.length); s.forEach(function (c) { a.ok(c.target >= 1); }); }); });
    t.test('longer periods ask for more than shorter ones, on average', function (a) {
      var avg = function (p) { var r = 0, n = 0; for (var i = 0; i < 40; i++) generate(p, 'x' + i).forEach(function (c) { r += c.target / tpl(c.tpl).t[0]; n++; }); return r / n; }; a.ok(avg('weekly') > avg('daily') * 2); a.ok(avg('seasonal') > avg('weekly'));
    });
    t.test('events add up or keep the maximum, and practice rounds do not count', function (a) {
      var now = new Date(2026, 5, 10, 12), cur = Ch.current(now); cur.daily.items = [{ tpl: 'score-max', target: 10, prog: 0, claimed: false }, { tpl: 'rounds', target: 3, prog: 0, claimed: false }, { tpl: 'coins', target: 5, prog: 0, claimed: false }]; X.Store.update('challenges', function (s) { s.daily = cur.daily; return s; });
      Ch.feed('round:end', { score: 4, coins: 2, practice: false }, now); Ch.feed('round:end', { score: 9, coins: 1, practice: false }, now); Ch.feed('round:end', { score: 50, coins: 9, practice: true }, now);
      var d = Ch.current(now).daily.items; a.eq(d[0].prog, 9); a.eq(d[1].prog, 2); a.eq(d[2].prog, 12);
    });
    t.test('claim pays once and only when complete', function (a) {
      var now = new Date(2026, 5, 10, 12), coins = FB.Progress.coins(); a.eq(Ch.claim('daily', 0, now), null); Ch.feed('round:end', { score: 20, coins: 0, practice: false }, now); var r = Ch.claim('daily', 0, now); a.eq(r.coins, PERIODS.daily.coins); a.eq(Ch.claim('daily', 0, now), null); a.ok(FB.Progress.coins() >= coins + PERIODS.daily.coins);   // an achievement may add its own coins on top
    });
    t.test('a new day regenerates the daily set and keeps the weekly one', function (a) {
      var d1 = new Date(2026, 5, 10, 12), d2 = new Date(2026, 5, 11, 12), c1 = Ch.current(d1), c2 = Ch.current(d2); a.ok(c1.daily.key !== c2.daily.key); a.eq(c2.daily.items.every(function (c) { return c.prog === 0 && !c.claimed; }), true); a.eq(c1.weekly.key, c2.weekly.key);
    });
    t.test('damaged data is regenerated', function (a) { X.Store.set('challenges', { daily: { key: U.dateKey(), items: [{ tpl: 'nope', target: -1 }] }, weekly: 5, seasonal: null, done: 0 }); var c = Ch.current(); a.eq(c.daily.items.length, 3); a.eq(c.weekly.items.length, 4); });
    t.test('time left is positive and shrinks to the period length', function (a) { var d = new Date(2026, 5, 10, 23, 0, 0); a.eq(Ch.timeLeft('daily', d), 3600); a.ok(Ch.timeLeft('weekly', d) > 0 && Ch.timeLeft('weekly', d) <= 7 * 86400); a.ok(Ch.timeLeft('seasonal', d) > 0); a.eq(Ch.timeLeft('weekly', new Date(2026, 5, 14, 12)), 12 * 3600); });
    t.test('teardown', function () { X.Store.set('challenges', keep); X.Store.set('achv', keepA); X.Store.set('rewards', keepR); var d = FB.Progress.coins() - coins0; if (d > 0) FB.Progress.spend(d); });
  });
})(window.FB);
