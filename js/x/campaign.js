/*
 * x/campaign.js - Campaign: 9 chapters, 44 missions, a boss gauntlet at the end of each chapter.
 * A mission is data: an objective (score / collect / survive) with three star thresholds, plus the rules it runs under (generated course,
 * physics preset, weather preset, speed, gap, moving pipes, pickups). The same Campaign.apply() builds the rules for real play and for the
 * automated feasibility test, so a mission that the test bot can clear is one the game really offers. Progress is local and versioned.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  X.Store.define('campaign', { version: 1, def: { progress: {}, last: null, intro: {} } });

  var CHAPTERS = [
    { id: 1, name: 'Meadow Mornings', blurb: 'A calm start: learn the rhythm of the flap.', biome: 'meadow', env: 1 },
    { id: 2, name: 'Dusty Dunes', blurb: 'Heat, sand and a long way between pipes.', biome: 'desert', env: 2 },
    { id: 3, name: 'Frozen Peaks', blurb: 'Thin air makes every flap float.', biome: 'arctic', env: 1 },
    { id: 4, name: 'Storm Coast', blurb: 'Rain, thunder and gusty winds.', biome: 'deepsea', env: 3 },
    { id: 5, name: 'Volcano Core', blurb: 'Fast, hot and the pipes move.', biome: 'volcano', env: 2 },
    { id: 6, name: 'Sky Realm', blurb: 'One long day and night above the clouds.', biome: 'clouds', env: 5 },
    { id: 7, name: 'Whispering Woods', blurb: 'Dense trees, autumn leaves and sudden gaps.', biome: 'forest', env: 2 },
    { id: 8, name: 'Sugar Rush', blurb: 'Sweet colours, bouncy air and a quick tempo.', biome: 'candy', env: 1 },
    { id: 9, name: 'Misty Marsh', blurb: 'Fog hides the way. Trust the rhythm.', biome: 'swamp', env: 4 }
  ];
  /* M(chapter, title, objective, [1 star, 2 stars, 3 stars], rules, extras) */
  var list = [], counter = {};
  function M(ch, title, obj, stars, mod, extra) {
    var n = counter[ch] = (counter[ch] || 0) + 1, c = CHAPTERS[ch - 1];
    list.push(Object.assign({ id: ch + '-' + n, ch: ch, n: n, title: title, obj: obj, stars: stars, mod: Object.assign({ biome: c.biome, env: c.env, d: 0.2 }, mod), boss: false }, extra));
  }
  var OBJ = { score: { label: 'Score', unit: 'points' }, collect: { label: 'Collect coins', unit: 'coins' }, survive: { label: 'Survive', unit: 'seconds' } };
  var COIN = { kind: 'coin', every: 2 };
  /* chapter 1 */
  M(1, 'First Flap', 'score', [3, 6, 10], { d: 0.05, gap: 1.15, speed: 0.9 }, { intro: 'Tap to flap. Pass three pipes.' });
  M(1, 'Gentle Hills', 'score', [8, 14, 20], { d: 0.15 });
  M(1, 'Coin Trail', 'collect', [4, 7, 10], { d: 0.2, pickups: COIN });
  M(1, 'Steady Wings', 'survive', [20, 30, 45], { d: 0.2 });
  M(1, 'Windmill Gauntlet', 'score', [15, 25, 35], { d: 0.4, moving: true, ramp: 2 }, { boss: true, intro: 'The first gauntlet: moving pipes ahead.' });
  /* chapter 2 */
  M(2, 'Hot Start', 'score', [8, 14, 20], { d: 0.25, weather: 'breeze' });
  M(2, 'Mirage', 'collect', [5, 8, 12], { d: 0.3, pickups: COIN, weather: 'sand' });
  M(2, 'Sandstorm', 'survive', [25, 40, 60], { d: 0.3, weather: 'sand' });
  M(2, 'Oasis Run', 'score', [12, 20, 30], { d: 0.35, speed: 1.05 });
  M(2, 'Sandworm Chase', 'score', [20, 32, 45], { d: 0.5, weather: 'sand', speed: 1.1, ramp: 3 }, { boss: true, intro: 'Something big follows you. Do not slow down.' });
  /* chapter 3 */
  M(3, 'Light as Snow', 'score', [10, 16, 24], { d: 0.3, physics: 'moon', weather: 'snow' });
  M(3, 'Glacier Coins', 'collect', [6, 10, 14], { d: 0.35, physics: 'moon', pickups: COIN, weather: 'snow' });
  M(3, 'Blizzard Drift', 'survive', [30, 45, 60], { d: 0.4, physics: 'feather', weather: 'blizzard' });
  M(3, 'Icy Ridge', 'score', [15, 24, 34], { d: 0.45, physics: 'highland', weather: 'snow' });
  M(3, 'Avalanche', 'score', [22, 34, 48], { d: 0.55, physics: 'moon', weather: 'blizzard', moving: true, ramp: 3 }, { boss: true, intro: 'The mountain is moving. Keep climbing.' });
  /* chapter 4 */
  M(4, 'First Drops', 'score', [12, 20, 28], { d: 0.4, weather: 'rain' });
  M(4, 'Wet Coins', 'collect', [6, 10, 15], { d: 0.45, weather: 'drizzle', pickups: COIN });
  M(4, 'Crosswind', 'survive', [30, 45, 65], { d: 0.45, weather: 'rain', physics: 'windy' });
  M(4, 'Lightning Lane', 'score', [16, 26, 38], { d: 0.5, weather: 'thunder' });
  M(4, 'Tempest', 'score', [24, 38, 52], { d: 0.6, weather: 'thunder', physics: 'storm', speed: 1.05 }, { boss: true, intro: 'The storm breaks. Gusts will push you around.' });
  /* chapter 5 */
  M(5, 'Ember Fields', 'score', [14, 22, 32], { d: 0.5, speed: 1.08, moving: true });
  M(5, 'Gem Cavern', 'collect', [7, 11, 16], { d: 0.5, pickups: { kind: 'gem', every: 2, value: 1 }, moving: true });
  M(5, 'Heat Wave', 'survive', [35, 50, 70], { d: 0.55, speed: 1.12, moving: true, physics: 'thermal' });
  M(5, 'Lava Stairs', 'score', [20, 32, 44], { d: 0.65, speed: 1.1, moving: true, ramp: 4 });
  M(5, 'Magma Titan', 'score', [28, 42, 60], { d: 0.75, speed: 1.15, moving: true, ramp: 5, shrink: 2 }, { boss: true, intro: 'The core is awake. This is the hardest gauntlet yet.' });
  /* chapter 6 */
  M(6, 'Above the Clouds', 'score', [16, 26, 36], { d: 0.5, physics: 'highland', cycle: true });
  M(6, 'Star Shower', 'collect', [8, 12, 18], { d: 0.55, pickups: { kind: 'star', every: 2, value: 1 }, cycle: true });
  M(6, 'Endless Dusk', 'survive', [40, 60, 90], { d: 0.6, cycle: true, weather: 'breeze' });
  M(6, 'The Last Gate', 'score', [30, 48, 70], { d: 0.8, speed: 1.12, moving: true, ramp: 5, shrink: 2, cycle: true, weather: 'thunder' }, { boss: true, intro: 'The final gate. Everything you learned counts now.' });
  /* chapter 7 */
  M(7, 'Fallen Leaves', 'score', [16, 26, 38], { d: 0.45, weather: 'autumn' });
  M(7, 'Acorn Hunt', 'collect', [8, 12, 18], { d: 0.5, pickups: { kind: 'coin', every: 2, value: 1 }, weather: 'autumn' });
  M(7, 'Deep Canopy', 'survive', [40, 60, 85], { d: 0.55, weather: 'mist' });
  M(7, 'Branch Maze', 'score', [22, 34, 48], { d: 0.65, moving: true, ramp: 4, weather: 'autumn' });
  M(7, 'Elder Oak', 'score', [30, 46, 64], { d: 0.78, speed: 1.1, moving: true, ramp: 5, shrink: 2, weather: 'drizzle' }, { boss: true, intro: 'The oldest tree guards the way out of the woods.' });
  /* chapter 8 */
  M(8, 'Candy Lane', 'score', [18, 28, 40], { d: 0.5, physics: 'arcade' });
  M(8, 'Sprinkle Shower', 'collect', [9, 14, 20], { d: 0.55, pickups: { kind: 'gem', every: 2, value: 1 }, physics: 'arcade' });
  M(8, 'Sugar Crash', 'survive', [40, 60, 85], { d: 0.6, speed: 1.1, physics: 'feather' });
  M(8, 'Taffy Twist', 'score', [24, 36, 50], { d: 0.68, speed: 1.1, moving: true, ramp: 4, physics: 'arcade' });
  M(8, 'Gingerbread Gate', 'score', [32, 48, 66], { d: 0.8, speed: 1.15, moving: true, ramp: 5, shrink: 2, physics: 'arcade' }, { boss: true, intro: 'Sweet to look at, tough to pass.' });
  /* chapter 9 */
  M(9, 'Reed Beds', 'score', [18, 28, 40], { d: 0.55, weather: 'fog' });
  M(9, 'Firefly Glow', 'collect', [9, 14, 20], { d: 0.58, pickups: { kind: 'star', every: 2, value: 1 }, weather: 'mist', cycle: true });
  M(9, 'Long Night', 'survive', [45, 65, 95], { d: 0.62, weather: 'fog', cycle: true });
  M(9, 'Sinking Path', 'score', [26, 38, 52], { d: 0.72, speed: 1.1, moving: true, ramp: 4, weather: 'fog' });
  M(9, 'Bog King', 'score', [34, 50, 70], { d: 0.85, speed: 1.15, moving: true, ramp: 5, shrink: 2, weather: 'fog', cycle: true }, { boss: true, intro: 'The final challenge in the fog. Nothing is hidden for long.' });

  function clean(o) {
    var out = {}; Object.keys(o || {}).forEach(function (id) { var m = Campaign.mission(id), p = o[id]; if (!m || !U.isObj(p)) return; out[id] = { stars: U.clamp(U.int(p.stars, 0), 0, 3), best: Math.max(0, U.num(p.best, 0)), attempts: Math.max(0, U.int(p.attempts, 0)), done: !!p.done && U.int(p.stars, 0) >= 1 }; }); return out;
  }

  var Campaign = X.Campaign = {
    chapters: CHAPTERS, missions: list, OBJ: OBJ,
    mission: function (id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; },
    ofChapter: function (ch) { return list.filter(function (m) { return m.ch === ch; }); },
    progress: function () { return clean(X.Store.get('campaign').progress); },
    stars: function (id) { var p = Campaign.progress()[id]; return p ? p.stars : 0; },
    totalStars: function () { var p = Campaign.progress(); return Object.keys(p).reduce(function (a, k) { return a + p[k].stars; }, 0); },
    maxStars: function () { return list.length * 3; },
    /* missions unlock one after another; the first mission is always open */
    unlocked: function (id) { var i = list.map(function (m) { return m.id; }).indexOf(id); if (i < 0) return false; if (i === 0) return true; return Campaign.stars(list[i - 1].id) >= 1; },
    next: function () { for (var i = 0; i < list.length; i++) if (Campaign.stars(list[i].id) < 1) return list[i]; return null; },
    chapterStars: function (ch) { return Campaign.ofChapter(ch).reduce(function (a, m) { return a + Campaign.stars(m.id); }, 0); },
    /* the number the objective measures, from the round that just ended */
    metric: function (m, g) {
      if (m.obj === 'score') return Math.floor(g.score); if (m.obj === 'collect') return X.Pickups.taken(g).byKind[(m.mod.pickups || COIN).kind] || 0; return Math.floor(g.roundSeconds || 0);
    },
    starsFor: function (m, value) { return m.stars.filter(function (t) { return value >= t; }).length; },
    describe: function (m) { return OBJ[m.obj].label + ': ' + m.stars[0] + ' ' + OBJ[m.obj].unit + ' (2 stars ' + m.stars[1] + ', 3 stars ' + m.stars[2] + ')'; },
    reward: function (m) { return 10 + m.ch * 5 + (m.boss ? 25 : 0); },

    /* the rules a mission runs under, written onto the settings S (used by real play and by the automated test) */
    apply: function (S, mod, seed) {
      S.x = S.x || {}; var d = mod.d;
      S.envTime = mod.env; S.backdrop = S.backdrop || 0; S.gameSpeed = (mod.speed || 1) * (S.gameSpeed || 1); S.pipeGap = (mod.gap || 1) * (S.pipeGap || 1); S.movingPipes = !!mod.moving;
      S.speedRamp = mod.ramp || 0; S.gapShrink = mod.shrink || 0; if (mod.ramp || mod.shrink) S.rampMinGap = 80;
      S.x.layout = 'world'; S.x.layoutCfg = { seed: seed, biome: mod.biome, difficulty: d, endless: true, length: 40 }; S.x.world = { biome: mod.biome, transitions: false };
      S.x.campaign = { pk: mod.pickups || null, seed: seed };
    },
    /* the same rules for a headless run: physics, weather and the mission rules (used by the feasibility test and AI benchmarks) */
    simApply: function (m) {
      return function (S, seed) {
        if (m.mod.physics) X.Physics.applyTo(S, X.Physics.get(m.mod.physics)); if (m.mod.weather) X.Weather.applyTo(S, X.Weather.presetConfig(m.mod.weather, m.mod.cycle)); Campaign.apply(S, m.mod, seed);
      };
    },
    cfgFor: function (m) { return { mission: m.id, seed: 'cmp-' + m.id, physics: m.mod.physics || undefined, weatherPreset: m.mod.weather || undefined, weatherCycle: !!m.mod.cycle, mod: m.mod }; },
    play: function (id) {
      var m = Campaign.mission(id); if (!m || !Campaign.unlocked(id)) return false;
      X.Store.update('campaign', function (c) { c.last = id; return c; }); X.Session.play('campaign', Campaign.cfgFor(m)); return true;
    },
    /* store a finished attempt; returns what changed so the UI can celebrate it */
    record: function (m, value) {
      var stars = Campaign.starsFor(m, value), res = { mission: m, value: value, stars: stars, first: false, improved: 0, coins: 0, best: false };
      X.Store.update('campaign', function (c) {
        var p = c.progress[m.id] = Object.assign({ stars: 0, best: 0, attempts: 0, done: false }, c.progress[m.id]); p.attempts++;
        if (value > p.best) { p.best = value; res.best = true; } if (stars > p.stars) { res.improved = stars - p.stars; if (!p.done && stars >= 1) { p.done = true; res.first = true; } p.stars = stars; } return c;
      });
      if (res.first) res.coins += Campaign.reward(m); res.coins += Math.max(0, res.improved - (res.first ? 1 : 0)) * 3;       // 3 coins for every extra star after the first clear
      if (res.coins > 0 && FB.Progress) FB.Progress.addCoins(res.coins);
      X.Bus.emit('campaign:result', res); return res;
    },
    reset: function () { X.Store.update('campaign', function (c) { c.progress = {}; c.last = null; return c; }); X.Bus.emit('campaign:reset'); }
  };

  X.Hooks.contribute('campaign', function (S, game, session) { if (session && session.kind === 'campaign' && session.cfg.mod) Campaign.apply(S, session.cfg.mod, session.cfg.seed); }, 50);

  /* pickups ride on every Nth pipe, at a seeded height so a mission is the same every time */
  X.Hooks.on('pipe', function (g, pipe, idx) {
    var c = g.S.x && g.S.x.campaign; if (!c || !c.pk || idx % c.pk.every !== 0) return;
    X.Pickups.attach(g, pipe, { dx: 26, dy: X.rng(U.hash(c.seed + ':' + idx)).int(-28, 28), kind: c.pk.kind, value: c.pk.value || 1, id: idx });
  });
  X.Hooks.on('gameover', function (g) {
    if (!X.Session.is('campaign')) return; var m = Campaign.mission(X.Session.cfg.mission); if (m) Campaign.record(m, Campaign.metric(m, g));
  });

  X.Test.suite('campaign', function (t) {
    t.test('data: 9 chapters, at least 26 missions, one boss closing each chapter', function (a) {
      a.eq(CHAPTERS.length, 9); a.ok(list.length >= 44, list.length + ' missions'); a.eq(new Set(list.map(function (m) { return m.id; })).size, list.length);
      CHAPTERS.forEach(function (c) { var ms = Campaign.ofChapter(c.id); a.ok(ms.length >= 4, 'chapter ' + c.id); a.ok(ms[ms.length - 1].boss, 'boss of chapter ' + c.id); a.eq(ms.filter(function (m) { return m.boss; }).length, 1); });
    });
    t.test('star thresholds rise, objectives are known, and rules reference real presets', function (a) {
      list.forEach(function (m) {
        a.ok(OBJ[m.obj], m.id); a.ok(m.stars[0] < m.stars[1] && m.stars[1] < m.stars[2], m.id + ' stars'); a.ok(m.mod.d >= 0 && m.mod.d <= 1, m.id + ' d');
        if (m.mod.physics) a.eq(X.Physics.get(m.mod.physics).id, m.mod.physics, m.id + ' physics'); if (m.mod.weather) a.ok(X.Weather.hasPreset(m.mod.weather), m.id + ' weather'); if (m.mod.pickups) a.ok(X.Pickups.colors[m.mod.pickups.kind], m.id + ' pickup kind');
        a.ok(X.World.biome(m.mod.biome).id === m.mod.biome, m.id + ' biome'); if (m.obj === 'collect') a.ok(m.mod.pickups, m.id + ' needs pickups');
      });
    });
    t.test('stars follow the thresholds', function (a) { var m = list[1]; a.eq(Campaign.starsFor(m, 0), 0); a.eq(Campaign.starsFor(m, m.stars[0]), 1); a.eq(Campaign.starsFor(m, m.stars[1]), 2); a.eq(Campaign.starsFor(m, 999), 3); });
    t.test('progress: unlock chain, best-only stars, coins once', function (a) {
      var keep = X.Store.get('campaign'), coins = FB.Progress.coins(); Campaign.reset();
      a.ok(Campaign.unlocked('1-1')); a.eq(Campaign.unlocked('1-2'), false); var m = Campaign.mission('1-1'), r = Campaign.record(m, 4); a.eq(r.stars, 1); a.ok(r.first); a.ok(Campaign.unlocked('1-2')); a.ok(r.coins >= Campaign.reward(m));
      var r2 = Campaign.record(m, 2); a.eq(r2.stars, 0); a.eq(Campaign.stars('1-1'), 1); a.eq(r2.coins, 0); var r3 = Campaign.record(m, 11); a.eq(r3.stars, 3); a.eq(r3.first, false); a.eq(r3.improved, 2); a.eq(Campaign.stars('1-1'), 3); a.eq(Campaign.progress()['1-1'].attempts, 3);
      a.eq(Campaign.next().id, '1-2'); a.eq(Campaign.totalStars(), 3); X.Store.set('campaign', keep); FB.Progress.reset(); FB.Progress.addCoins(coins);
    });
    t.test('corrupt progress is ignored', function (a) {
      var keep = X.Store.get('campaign'); X.Store.set('campaign', { progress: { '1-1': { stars: 99, best: 'x', attempts: -5, done: true }, 'zzz': { stars: 3 }, '1-2': 'bad' }, last: null, intro: {} }); var p = Campaign.progress(); a.eq(Object.keys(p), ['1-1']); a.eq(p['1-1'].stars, 3); a.eq(p['1-1'].attempts, 0); X.Store.set('campaign', keep);
    });
    t.test('apply writes the course and pickups into the settings', function (a) {
      var S = Object.assign({}, FB.DEFAULTS, { x: {} }), m = Campaign.mission('2-2'); Campaign.apply(S, m.mod, 'seed'); a.eq(S.x.layout, 'world'); a.eq(S.x.layoutCfg.biome, 'desert'); a.eq(S.x.campaign.pk.kind, 'coin'); a.eq(S.envTime, 2);
    });
  });
})(window.FB);
