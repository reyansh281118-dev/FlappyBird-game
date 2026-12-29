/*
 * x/stats.js - Statistics Center data. The base game's FB.Stats keeps lifetime totals; this module keeps a richer, bounded history of
 * every finished round (mode, biome, physics, weather, pickups, cause of death) so the player can slice results and see trends.
 * It never writes to FB.Stats, so the original Statistics screen is unchanged. History lives in the 'stats2' store (<= 400 rounds).
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util, MAX = 400;
  X.Store.define('stats2', { version: 1, def: { rounds: [] } });

  function clean(r) {
    if (!r || typeof r !== 'object') return null;
    return { at: U.num(r.at, 0), score: Math.max(0, U.int(r.score, 0)), seconds: Math.max(0, Math.min(36000, U.num(r.seconds, 0))), flaps: Math.max(0, U.int(r.flaps, 0)),
      cause: ['pipe', 'ground', 'ceiling', 'other'].indexOf(r.cause) >= 0 ? r.cause : 'other', kind: U.sanitizeText(r.kind || 'free', 14) || 'free', biome: U.sanitizeText(r.biome || 'day', 20) || 'day',
      physics: U.sanitizeText(r.physics || 'classic', 20) || 'classic', weather: U.sanitizeText(r.weather || 'clear', 20) || 'clear', pickups: Math.max(0, U.int(r.pickups, 0)), practice: !!r.practice, bird: Math.max(0, Math.min(99, U.int(r.bird === undefined ? r.skin : r.bird, 0))) };
  }
  var S = X.Stats = {
    MAX: MAX, clean: clean,
    all: function () { var d = X.Store.get('stats2'); return Array.isArray(d.rounds) ? d.rounds.map(clean).filter(Boolean).slice(-MAX) : []; },
    record: function (e) { var r = clean(e); if (!r) return null; var d = { rounds: S.all() }; d.rounds.push(r); if (d.rounds.length > MAX) d.rounds.splice(0, d.rounds.length - MAX); X.Store.set('stats2', d); X.Bus.emit('stats:change'); return r; },
    clear: function () { X.Store.set('stats2', { rounds: [] }); X.Bus.emit('stats:change'); },
    /* rows optionally filtered: {kind, biome, physics, weather, practice:false} - a missing key means "any" */
    filter: function (rows, f) { f = f || {}; return rows.filter(function (r) { return ['kind', 'biome', 'physics', 'weather'].every(function (k) { return !f[k] || r[k] === f[k]; }) && (f.practice === undefined || r.practice === f.practice); }); },
    summary: function (rows) {
      var n = rows.length, sum = function (k) { return rows.reduce(function (a, r) { return a + r[k]; }, 0); }, best = n ? Math.max.apply(null, rows.map(function (r) { return r.score; })) : 0;
      return { games: n, best: best, total: sum('score'), average: n ? sum('score') / n : 0, seconds: sum('seconds'), flaps: sum('flaps'), pickups: sum('pickups'), median: S.median(rows.map(function (r) { return r.score; })),
        flapsPerPoint: sum('score') ? sum('flaps') / sum('score') : 0, perMinute: sum('seconds') ? sum('score') / (sum('seconds') / 60) : 0 };
    },
    median: function (a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; },
    /* group rows by a key and summarise each group, best groups first */
    groupBy: function (rows, key) {
      var g = {}; rows.forEach(function (r) { (g[r[key]] = g[r[key]] || []).push(r); });
      return Object.keys(g).map(function (k) { var s = S.summary(g[k]); s.key = k; return s; }).sort(function (a, b) { return b.games - a.games || b.best - a.best; });
    },
    causes: function (rows) { var c = { pipe: 0, ground: 0, ceiling: 0, other: 0 }; rows.forEach(function (r) { c[r.cause]++; }); return c; },
    /* moving average of the score over a window, one value per round */
    trend: function (rows, win) { win = Math.max(1, win | 0 || 5); return rows.map(function (r, i) { var s = rows.slice(Math.max(0, i - win + 1), i + 1); return s.reduce(function (a, x) { return a + x.score; }, 0) / s.length; }); },
    /* buckets of equal width; the last bucket is open ended */
    histogram: function (rows, width, buckets) { var h = []; for (var i = 0; i < buckets; i++) h.push(0); rows.forEach(function (r) { h[Math.min(buckets - 1, Math.floor(r.score / width))]++; }); return h; },
    /* longest run of rounds that each reach `min`, and the run that is still going */
    streak: function (rows, min) { var best = 0, cur = 0; rows.forEach(function (r) { if (r.score >= min) { cur++; best = Math.max(best, cur); } else cur = 0; }); return { best: best, current: cur }; },
    /* progress: average of the first and the last third, as a percentage change; null when there is not enough data */
    improvement: function (rows) { if (rows.length < 9) return null; var t = Math.floor(rows.length / 3), a = S.summary(rows.slice(0, t)).average, b = S.summary(rows.slice(-t)).average; return a > 0 ? (b - a) / a * 100 : (b > 0 ? 100 : 0); },
    byBird: function (rows) { var o = {}; rows.forEach(function (r) { (o[r.bird] = o[r.bird] || []).push(r); }); return o; },
    values: function (rows, key) { var o = {}; rows.forEach(function (r) { o[r[key]] = 1; }); return Object.keys(o).sort(); },
    toCsv: function (rows) { var cols = ['at', 'score', 'seconds', 'flaps', 'cause', 'kind', 'biome', 'physics', 'weather', 'pickups', 'bird']; return [cols.join(',')].concat(rows.map(function (r) { return cols.map(function (c) { return c === 'at' ? new Date(r.at).toISOString() : r[c]; }).join(','); })).join('\n'); },
    /* rounds that FB.Stats counted before this history existed are not invented: the base totals are shown separately */
    lifetime: function () { var b = FB.Stats && FB.Stats.get ? FB.Stats.get() : null; return b ? { games: b.games | 0, points: b.points | 0, best: FB.Stats.average ? Math.round(FB.Stats.average() * 10) / 10 : 0 } : { games: 0, points: 0, best: 0 }; }
  };
  X.Bus.on('round:end', function (e) { if (e) X.safe('stats', function () { S.record(e); }); });

  X.Test.suite('stats', function (t) {
    var keep, mk = function (o) { return Object.assign({ at: 1e12, score: 5, seconds: 10, flaps: 20, cause: 'pipe', kind: 'free', biome: 'day', physics: 'classic', weather: 'clear', pickups: 0 }, o); };
    t.test('setup', function () { keep = X.Store.get('stats2'); S.clear(); });
    t.test('record sanitises and bounds history', function (a) {
      S.record({ score: -5, seconds: 1e9, cause: '<x>', kind: '<b>mode</b>' }); var r = S.all()[0]; a.eq(r.score, 0); a.eq(r.seconds, 36000); a.eq(r.cause, 'other'); a.ok(r.kind.indexOf('<') < 0); a.eq(S.record('junk'), null);
      for (var i = 0; i < MAX + 20; i++) S.record(mk({ score: i })); a.eq(S.all().length, MAX); a.eq(S.all()[MAX - 1].score, MAX + 19); S.clear(); a.eq(S.all().length, 0);
    });
    t.test('summary, median and rates', function (a) {
      var rows = [3, 9, 6, 12].map(function (s) { return clean(mk({ score: s, seconds: 30, flaps: s * 2 })); }), s = S.summary(rows);
      a.eq(s.games, 4); a.eq(s.best, 12); a.near(s.average, 7.5, 1e-9); a.near(s.median, 7.5, 1e-9); a.near(s.flapsPerPoint, 2, 1e-9); a.near(s.perMinute, 15, 1e-9); a.eq(S.summary([]).average, 0); a.eq(S.median([4, 1, 9]), 4);
    });
    t.test('filter and group', function (a) {
      var rows = [mk({ biome: 'night', score: 8 }), mk({ biome: 'day', score: 2 }), mk({ biome: 'night', score: 4, practice: true })].map(clean);
      a.eq(S.filter(rows, { biome: 'night' }).length, 2); a.eq(S.filter(rows, { biome: 'night', practice: false }).length, 1); var g = S.groupBy(rows, 'biome'); a.eq(g[0].key, 'night'); a.eq(g[0].games, 2); a.eq(S.values(rows, 'biome').join(), 'day,night');
    });
    t.test('causes, histogram, streak and trend', function (a) {
      var rows = [1, 5, 6, 7, 2, 8].map(function (s, i) { return clean(mk({ score: s, cause: i % 2 ? 'ground' : 'pipe' })); });
      a.eq(S.causes(rows).ground, 3); a.eq(S.histogram(rows, 5, 2).join(), '2,4'); a.eq(S.streak(rows, 5).best, 3); a.eq(S.streak(rows, 5).current, 1);
      var tr = S.trend(rows, 2); a.eq(tr.length, 6); a.near(tr[1], 3, 1e-9); a.near(tr[5], 5, 1e-9);
    });
    t.test('improvement needs enough rounds and handles zero', function (a) {
      a.eq(S.improvement([]), null); var low = [1, 1, 1, 2, 2, 2, 4, 4, 4].map(function (s) { return clean(mk({ score: s })); }); a.near(S.improvement(low), 300, 1e-9);
      a.eq(S.improvement([0, 0, 0, 0, 0, 0, 0, 0, 0].map(function (s) { return clean(mk({ score: s })); })), 0);
    });
    t.test('csv has a header and one line per round', function (a) { var c = S.toCsv([clean(mk({}))]).split('\n'); a.eq(c.length, 2); a.ok(c[0].indexOf('score') > 0); a.ok(/^\d{4}-/.test(c[1])); });
    t.test('teardown', function () { X.Store.set('stats2', keep); });
  });
})(window.FB);
