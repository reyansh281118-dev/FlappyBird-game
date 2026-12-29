/*
 * x/achv.js - extension achievements (63 goals) for the features added by FB.X. The base game's own medals stay where they are
 * (js/achievements.js); these are tracked separately and listed next to them. Everything is derived from X.Bus events into a few
 * counters, so adding an achievement is one row in a ladder table and cannot break the others. Rewards go through X.Rewards.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  X.Store.define('achv', { version: 1, def: { c: {}, sets: {}, unlocked: {} } });
  var NUM = ['best', 'rounds', 'score', 'seconds', 'flaps', 'coins', 'longest', 'cleared', 'stars', 'bosses', 'world', 'bad', 'mp', 'cups', 'bench', 'chal'], SETS = ['biomes', 'physics', 'weather'];

  var list = [], ids = {};
  /* ladder(family, category, counter, label, [targets], coinsPerTier, text(target) , tag(group)) */
  function ladder(fam, cat, key, title, targets, text, o) {
    o = o || {}; targets.forEach(function (t, i) {
      var id = fam + '-' + t; ids[id] = list.length; list.push({ id: id, cat: cat, key: key, set: !!o.set, target: t, title: title[Math.min(i, title.length - 1)], desc: text.replace('{n}', U.fmtNum(t)), coins: (o.coins || 10) * (i + 1), tier: i + 1 });
    });
  }
  ladder('best', 'Skill', 'best', ['Getting Started', 'Rising Star', 'Pipe Master', 'Centurion', 'Legend'], [10, 25, 50, 100, 150], 'Score {n} in one round');
  ladder('longest', 'Skill', 'longest', ['Steady', 'Marathon', 'Endurance'], [30, 60, 120], 'Survive {n} seconds in one round', { coins: 15 });
  ladder('rounds', 'Activity', 'rounds', ['Warm-up', 'Regular', 'Dedicated', 'Veteran'], [10, 50, 250, 1000], 'Play {n} rounds');
  ladder('score', 'Activity', 'score', ['Collector', 'Accumulator', 'Hoarder', 'Mountain'], [100, 1000, 5000, 20000], 'Score {n} points in total');
  ladder('seconds', 'Activity', 'seconds', ['Five Minutes', 'Half an Hour', 'Two Hours', 'Ten Hours'], [300, 1800, 7200, 36000], 'Fly for {n} seconds in total');
  ladder('flaps', 'Activity', 'flaps', ['Wing Warm-up', 'Wing Workout', 'Wing Marathon'], [100, 1000, 10000], 'Flap {n} times');
  ladder('coins', 'Collecting', 'coins', ['Pocket Change', 'Coin Jar', 'Treasure Chest', 'Dragon Hoard'], [25, 100, 500, 2000], 'Collect {n} coins in rounds');
  ladder('cleared', 'Campaign', 'cleared', ['First Mission', 'Getting Around', 'Halfway', 'Almost There', 'Campaign Complete'], [1, 5, 10, 20, 29], 'Clear {n} campaign missions', { coins: 12 });
  ladder('stars', 'Campaign', 'stars', ['Bronze Stars', 'Silver Stars', 'Gold Stars', 'Perfect Sky'], [10, 30, 60, 87], 'Earn {n} campaign stars', { coins: 15 });
  ladder('bosses', 'Campaign', 'bosses', ['Boss Slayer', 'Boss Hunter', 'Boss Champion'], [1, 3, 6], 'Defeat {n} campaign bosses', { coins: 30 });
  ladder('biomes', 'Worlds', 'biomes', ['Tourist', 'Explorer', 'Globetrotter'], [3, 6, 9], 'Fly in {n} different generated biomes', { set: true, coins: 15 });
  ladder('world', 'Worlds', 'world', ['World Walker', 'World Master'], [20, 40], 'Score {n} in a generated world', { coins: 20 });
  ladder('physics', 'Labs', 'physics', ['Curious', 'Experimenter', 'Physicist'], [3, 8, 13], 'Play with {n} different physics presets', { set: true, coins: 15 });
  ladder('bad', 'Labs', 'bad', ['Rain Check', 'Stormchaser'], [5, 25], 'Play {n} rounds in bad weather', { coins: 15 });
  ladder('weather', 'Labs', 'weather', ['Forecaster', 'Meteorologist'], [5, 10], 'Fly under {n} different Weather Lab presets', { set: true, coins: 20 });
  ladder('mp', 'Social', 'mp', ['Pass the Phone', 'Friendly Rivals', 'Party Host'], [1, 5, 20], 'Finish {n} hot-seat matches', { coins: 15 });
  ladder('cups', 'Social', 'cups', ['Cup Winner', 'Cup Collector'], [1, 5], 'Finish {n} tournaments', { coins: 25 });
  ladder('bench', 'Labs', 'bench', ['Lab Assistant', 'Lab Scientist'], [1, 10], 'Run {n} bot benchmarks', { coins: 15 });
  ladder('chal', 'Challenges', 'chal', ['Challenger', 'Go-getter', 'Challenge Master'], [1, 10, 50], 'Claim {n} challenges', { coins: 15 });
  ladder('profiles', 'Social', 'profiles', ['Two Players', 'Full House'], [2, 4], 'Create {n} local player profiles', { coins: 10 });

  function counters() { var s = X.Store.get('achv'), c = {}; NUM.forEach(function (k) { c[k] = Math.max(0, U.num(s.c && s.c[k], 0)); }); SETS.forEach(function (k) { c[k] = Array.isArray(s.sets && s.sets[k]) ? s.sets[k].filter(function (v) { return typeof v === 'string'; }).slice(0, 40) : []; }); return c; }
  function value(a, c) { if (a.key === 'profiles') return X.Profiles.list().length; return a.set ? c[a.key].length : c[a.key]; }

  var A = X.Achv = {
    list: function () { return list; }, byId: function (id) { return list[ids[id]] || null; }, cats: function () { return list.reduce(function (a, x) { if (a.indexOf(x.cat) < 0) a.push(x.cat); return a; }, []); },
    unlockedMap: function () { var u = X.Store.get('achv').unlocked, o = {}; Object.keys(u || {}).forEach(function (k) { if (ids[k] !== undefined) o[k] = U.num(u[k], 0); }); return o; },
    isUnlocked: function (id) { return !!A.unlockedMap()[id]; },
    progress: function (a) { var v = value(a, counters()); return { value: Math.min(v, a.target), target: a.target, frac: U.clamp(v / a.target, 0, 1) }; },
    counts: function () { return { unlocked: Object.keys(A.unlockedMap()).length, total: list.length, coins: list.reduce(function (s, a) { return s + (A.isUnlocked(a.id) ? a.coins : 0); }, 0) }; },
    /* add to counters (event handlers call this), then unlock everything that is now reached */
    bump: function (patch) {
      X.Store.update('achv', function (s) {
        s.c = s.c || {}; s.sets = s.sets || {};
        Object.keys(patch.add || {}).forEach(function (k) { if (NUM.indexOf(k) >= 0) s.c[k] = Math.max(0, U.num(s.c[k], 0) + U.num(patch.add[k], 0)); });
        Object.keys(patch.max || {}).forEach(function (k) { if (NUM.indexOf(k) >= 0) s.c[k] = Math.max(U.num(s.c[k], 0), U.num(patch.max[k], 0)); });
        Object.keys(patch.sets || {}).forEach(function (k) { if (SETS.indexOf(k) < 0) return; var cur = Array.isArray(s.sets[k]) ? s.sets[k] : [], v = U.sanitizeText(patch.sets[k], 30); if (v && cur.indexOf(v) < 0) cur.push(v); s.sets[k] = cur.slice(0, 40); });
        return s;
      }); return A.check();
    },
    check: function () {
      var c = counters(), have = A.unlockedMap(), fresh = [];
      list.forEach(function (a) { if (!have[a.id] && value(a, c) >= a.target) fresh.push(a); });
      if (!fresh.length) return [];
      X.Store.update('achv', function (s) { s.unlocked = s.unlocked || {}; fresh.forEach(function (a) { s.unlocked[a.id] = Date.now(); }); return s; });
      fresh.forEach(function (a) { X.Rewards.grant({ coins: a.coins, source: 'Achievement: ' + a.title }); X.Bus.emit('achv:unlock', a); }); return fresh;
    },
    reset: function () { X.Store.set('achv', { c: {}, sets: {}, unlocked: {} }); X.Bus.emit('achv:reset'); }
  };

  function on(ev, fn) { X.Bus.on(ev, function (d) { X.safe('achv:' + ev, function () { fn(d || {}); }); }); }
  on('round:end', function (e) {
    if (e.practice) return; var add = { rounds: 1, score: e.score, seconds: Math.round(e.seconds), flaps: e.flaps, coins: e.coins, bad: e.bad ? 1 : 0 }, sets = { physics: e.physics, weather: e.weatherPreset }, mx = { best: e.score, longest: Math.round(e.seconds) };
    if (e.kind === 'worldgen') { mx.world = e.score; if (e.biome) sets.biomes = e.biome; } A.bump({ add: add, max: mx, sets: sets });
  });
  on('campaign:result', function (r) {
    var C = X.Campaign; A.bump({ max: { cleared: C.missions.filter(function (m) { return C.stars(m.id) >= 1; }).length, stars: C.totalStars(), bosses: C.missions.filter(function (m) { return m.boss && C.stars(m.id) >= 1; }).length } });
  });
  on('mp:finished', function (e) { if (!e.match.tag) A.bump({ add: { mp: 1 } }); });
  on('tournament:change', function (t) { if (t && t.done && !t._counted) { t._counted = true; A.bump({ add: { cups: 1 } }); } });
  on('ai:result', function () { A.bump({ add: { bench: 1 } }); });
  on('challenges:change', function (ch) { var n = ch.filter(function (c) { return c.claimed; }).length; if (n) A.bump({ add: { chal: n } }); });
  on('profiles:change', function () { A.check(); });

  X.Test.suite('achv', function (t) {
    var keep, coins;
    t.test('setup', function () { keep = X.Store.get('achv'); coins = FB.Progress.coins(); A.reset(); });
    t.test('at least 60 achievements with unique ids and rising ladders', function (a) {
      a.ok(list.length >= 60, list.length + ' achievements'); a.eq(new Set(list.map(function (x) { return x.id; })).size, list.length);
      var by = {}; list.forEach(function (x) { (by[x.key] = by[x.key] || []).push(x); }); Object.keys(by).forEach(function (k) { var tg = by[k].map(function (x) { return x.target; }); a.eq(tg.slice().sort(function (p, q) { return p - q; }), tg, k + ' ascending'); });
      list.forEach(function (x) { a.ok(x.title && x.desc && x.coins > 0 && x.cat, x.id); });
    });
    t.test('a round unlocks matching tiers once and pays once', function (a) {
      var seen = []; var off = X.Bus.on('achv:unlock', function (x) { seen.push(x.id); }), c0 = FB.Progress.coins();
      X.Bus.emit('round:end', { score: 30, seconds: 40, flaps: 120, coins: 3, bad: false, physics: 'moon', kind: 'free', practice: false });
      a.ok(seen.indexOf('best-10') >= 0 && seen.indexOf('best-25') >= 0 && seen.indexOf('best-50') < 0); a.ok(seen.indexOf('flaps-100') >= 0); a.ok(FB.Progress.coins() > c0);
      var n = seen.length; X.Bus.emit('round:end', { score: 30, seconds: 40, flaps: 0, coins: 0, physics: 'moon', kind: 'free', practice: false }); a.eq(seen.filter(function (id) { return id === 'best-10'; }).length, 1); a.ok(seen.length >= n); off();
    });
    t.test('practice rounds never count', function (a) { var b = counters().rounds; X.Bus.emit('round:end', { score: 500, seconds: 500, flaps: 500, coins: 50, practice: true, physics: 'classic', kind: 'free' }); a.eq(counters().rounds, b); a.eq(A.isUnlocked('best-150'), false); });
    t.test('sets count distinct values only', function (a) { A.bump({ sets: { physics: 'moon' } }); A.bump({ sets: { physics: 'moon' } }); A.bump({ sets: { physics: 'heavy' } }); a.eq(counters().physics.length, 2); A.bump({ sets: { nonsense: 'x' } }); a.eq(Object.keys(X.Store.get('achv').sets).indexOf('nonsense'), -1); });
    t.test('progress reports value and fraction, clamped', function (a) { var p = A.progress(A.byId('rounds-50')); a.ok(p.frac >= 0 && p.frac <= 1 && p.value <= 50); });
    t.test('corrupt data is tolerated', function (a) { X.Store.set('achv', { c: { best: 'x', rounds: -4, evil: 9 }, sets: { physics: [1, 'ok'] }, unlocked: { zzz: 5, 'best-10': 7 } }); var c = counters(); a.eq(c.best, 0); a.eq(c.rounds, 0); a.eq(c.physics, ['ok']); a.eq(Object.keys(A.unlockedMap()), ['best-10']); });
    t.test('teardown', function () { X.Store.set('achv', keep); var d = FB.Progress.coins() - coins; if (d > 0) FB.Progress.spend(d); X.Store.update('rewards', function (s) { s.log = s.log.filter(function (l) { return l.source.indexOf('Achievement') !== 0; }); return s; }); });
  });
})(window.FB);
