/*
 * x/replaystudio.js - Replay Studio logic over FB.Replay. The library, the recorder, the viewer and the exporter all stay in js/replay;
 * this adds what they lack: library health (capacity against the keep limits), breakdowns by world / bird / sky, a cleanup planner that
 * can never touch favourites or personal bests, and an advisor that explains what the keep limits will remove next.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util, R = FB.Replay;

  var RS = X.ReplayStudio = {
    ready: function () { return !!(R && R.Storage); },
    list: function () { return RS.ready() ? R.Storage.list() : Promise.resolve([]); },
    protectedMeta: function (m) { return !!(m.fav || m.pb); },
    summary: function (list) {
      var best = 0, bytes = 0, fav = 0, pb = 0, bot = 0, assisted = 0, oldest = 0, newest = 0;
      list.forEach(function (m) { best = Math.max(best, m.assisted ? 0 : m.score | 0); bytes += m.size || 0; if (m.fav) fav++; if (m.pb) pb++; if (m.bot) bot++; if (m.assisted) assisted++; oldest = !oldest || m.at < oldest ? m.at : oldest; newest = Math.max(newest, m.at || 0); });
      return { count: list.length, bytes: bytes, fav: fav, pb: pb, bot: bot, assisted: assisted, best: best, oldest: oldest, newest: newest, avgKB: list.length ? Math.round(bytes / list.length / 1024) : 0 };
    },
    groupBy: function (list, key) {
      var g = {}; list.forEach(function (m) { var k = String(m[key] || 'Unknown'); (g[k] = g[k] || []).push(m); });
      return Object.keys(g).map(function (k) { var rows = g[k]; return { key: k, count: rows.length, best: Math.max.apply(null, rows.map(function (m) { return m.assisted ? 0 : m.score | 0; })), bytes: rows.reduce(function (a, m) { return a + (m.size || 0); }, 0) }; }).sort(function (a, b) { return b.count - a.count || a.key.localeCompare(b.key); });
    },
    /* how full the library is against the keep limits: the two fractions and what will be dropped first when it overflows */
    capacity: function (list, limits) {
      var s = RS.summary(list), byCount = limits.count ? list.length / limits.count : 0, bySize = limits.mb ? s.bytes / (limits.mb * 1048576) : 0, frac = Math.max(byCount, bySize);
      var unprotected = list.filter(function (m) { return !RS.protectedMeta(m); }), next = unprotected.length ? unprotected[unprotected.length - 1] : null;
      return { count: list.length, limitCount: limits.count, bytes: s.bytes, limitBytes: limits.mb * 1048576, fraction: Math.min(1, frac), over: frac > 1, level: frac >= 1 ? 'full' : frac >= 0.8 ? 'near' : 'ok', nextToGo: next && frac >= 0.8 ? next : null, protectedCount: list.length - unprotected.length };
    },
    /* which replays a cleanup rule would remove. Favourites and personal bests are never included, whatever the rule says. */
    plan: function (list, rule, now) {
      rule = rule || {}; now = now || Date.now();
      var keepN = Math.max(0, U.int(rule.keepNewest, 0)), newest = list.slice().sort(function (a, b) { return b.at - a.at; }).slice(0, keepN).map(function (m) { return m.id; });
      return list.filter(function (m) {
        if (RS.protectedMeta(m) || newest.indexOf(m.id) >= 0) return false;
        if (rule.olderThanDays > 0 && now - m.at < rule.olderThanDays * 86400000) return false;
        if (rule.belowScore > 0 && (m.score | 0) >= rule.belowScore) return false;
        if (rule.onlyAssisted && !m.assisted && !m.bot) return false;
        return !!(rule.olderThanDays > 0 || rule.belowScore > 0 || rule.onlyAssisted);
      }).map(function (m) { return m.id; });
    },
    /* remove one by one so a failure leaves the rest intact; resolves how many were removed */
    removeAll: function (ids) { var n = 0; return ids.reduce(function (p, id) { return p.then(function () { return R.Storage.remove(id).then(function () { n++; }, function () {}); }); }, Promise.resolve()).then(function () { X.Bus.emit('replays:change'); return n; }); },
    open: function (id) { R.UI.openReplay(id); },
    title: function (m) { return m.title || (m.modeName || 'Round') + ' - ' + m.score; }
  };

  X.Test.suite('replaystudio', function (t) {
    var DAY = 86400000, now = 1e12, mk = function (id, o) { return Object.assign({ id: id, score: 10, size: 1024, at: now, mode: 'classic', modeName: 'Classic', skin: 'Default', sky: 'day', fav: false, pb: false, assisted: false, bot: false }, o || {}); };
    t.test('summary counts flags and bytes', function (a) {
      var s = RS.summary([mk('a', { fav: true, size: 2048 }), mk('b', { pb: true, score: 40 }), mk('c', { assisted: true, score: 99 }), mk('d', { bot: true, assisted: true })]);
      a.eq(s.count, 4); a.eq(s.fav, 1); a.eq(s.pb, 1); a.eq(s.assisted, 2); a.eq(s.bot, 1); a.eq(s.best, 40); a.eq(s.bytes, 5120); a.eq(RS.summary([]).count, 0);
    });
    t.test('groupBy sorts by count and tolerates missing keys', function (a) { var g = RS.groupBy([mk('a', { skin: 'Owl' }), mk('b', { skin: 'Owl' }), mk('c', { skin: '' })], 'skin'); a.eq(g[0].key, 'Owl'); a.eq(g[0].count, 2); a.eq(g[1].key, 'Unknown'); });
    t.test('capacity levels and the next replay to go', function (a) {
      var list = [mk('new', { at: 4 }), mk('mid', { at: 3, fav: true }), mk('older', { at: 2 }), mk('old', { at: 1 })];
      a.eq(RS.capacity(list, { count: 10, mb: 50 }).level, 'ok'); var c = RS.capacity(list, { count: 5, mb: 50 }); a.eq(c.level, 'near'); a.eq(c.nextToGo.id, 'old'); a.eq(c.protectedCount, 1);
      a.eq(RS.capacity(list, { count: 3, mb: 50 }).over, true); a.eq(RS.capacity(list, { count: 4, mb: 50 }).level, 'full'); a.eq(RS.capacity([], { count: 3, mb: 5 }).fraction, 0);
      a.eq(RS.capacity([mk('x', { size: 3 * 1048576 })], { count: 100, mb: 3 }).level, 'full');
    });
    t.test('plan never removes favourites or personal bests', function (a) {
      var list = [mk('fav', { fav: true, score: 1, at: now - 90 * DAY }), mk('pb', { pb: true, score: 1, at: now - 90 * DAY }), mk('old', { score: 1, at: now - 90 * DAY }), mk('fresh', { score: 1, at: now })];
      a.eq(RS.plan(list, { olderThanDays: 30 }, now).join(), 'old'); a.eq(RS.plan(list, { belowScore: 5 }, now).sort().join(), 'fresh,old'); a.eq(RS.plan(list, { belowScore: 5, olderThanDays: 30 }, now).join(), 'old');
    });
    t.test('plan with no rule removes nothing, keepNewest protects', function (a) {
      var list = [mk('a', { at: 3, score: 1 }), mk('b', { at: 2, score: 1 }), mk('c', { at: 1, score: 1 })]; a.eq(RS.plan(list, {}, now).length, 0); a.eq(RS.plan(list, { keepNewest: 2, belowScore: 5 }, now).join(), 'c'); a.eq(RS.plan(list, { onlyAssisted: true }, now).length, 0);
    });
    t.test('assisted-only rule picks assisted and bot rounds', function (a) { var l = [mk('a', { assisted: true }), mk('b', { bot: true }), mk('c')]; a.eq(RS.plan(l, { onlyAssisted: true }, now).sort().join(), 'a,b'); });
    t.test('titles fall back to mode and score', function (a) { a.eq(RS.title(mk('a', { score: 7 })), 'Classic - 7'); a.eq(RS.title(mk('a', { title: 'Mine' })), 'Mine'); });
  });
})(window.FB);
