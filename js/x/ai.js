/*
 * x/ai.js - AI Laboratory engine: headless bot benchmarks on a private game, with the same physics and generated courses as real play.
 * The bot itself is FB.Bot (it flies by pressing the same flap a player does). A benchmark never touches saved scores, statistics, the
 * bot's own best or its learning: it runs on a private canvas, the round-over handler is replaced, and stepping stops at the crash.
 * Courses come from X.World with one seed per trial, so two benchmarks with the same settings fly the same courses.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  X.Store.define('ai', { version: 1, def: { level: 2, rounds: 8, seconds: 45, physics: 'classic', difficulty: 0.5, seed: 'lab', history: [] } });

  var AI = X.AI = {
    LEVELS: { 1: 'Rookie', 2: 'Pro', 3: 'Perfect' }, MAX_ROUNDS: 40, MAX_SECONDS: 180,
    config: function () { return X.Store.get('ai'); },
    setConfig: function (p) {
      X.Store.update('ai', function (c) {
        if (AI.LEVELS[p.level]) c.level = +p.level; if (p.rounds !== undefined) c.rounds = U.clamp(U.int(p.rounds, 8), 1, AI.MAX_ROUNDS); if (p.seconds !== undefined) c.seconds = U.clamp(U.int(p.seconds, 45), 10, AI.MAX_SECONDS);
        if (p.physics !== undefined && X.Physics && X.Physics.get(p.physics).id === p.physics) c.physics = p.physics; if (p.difficulty !== undefined) c.difficulty = U.clamp(U.num(p.difficulty, 0.5), 0, 1); if (p.seed !== undefined) c.seed = U.sanitizeText(p.seed, 20) || 'lab'; return c;
      }); X.Bus.emit('ai:config');
    },
    /* the bot settings shown here are the very same FB.Settings values the base Settings screen edits */
    botSetting: function (k, v) { if (v === undefined) return FB.Settings.values[k]; FB.Settings.set(k, v); X.Bus.emit('ai:config'); return v; },
    learned: function () { var b = FB.Bot.brain(); return [1, 2, 3].map(function (l) { return { level: l, name: AI.LEVELS[l], rounds: b.rounds[l] || 0, skill: Math.min(1, (b.rounds[l] || 0) / 40), best: FB.Bot.best(l) }; }); },
    forget: function () { FB.Bot.forget(); X.Bus.emit('ai:config'); },
    /* summary statistics of a list of scores */
    summarise: function (scores, secs, limit) {
      var n = scores.length; if (!n) return { n: 0, mean: 0, median: 0, best: 0, worst: 0, std: 0, p25: 0, p75: 0, survived: 0, seconds: 0 };
      var s = scores.slice().sort(function (a, b) { return a - b; }), mean = U.mean(s), q = function (f) { var i = (n - 1) * f, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
      var sd = Math.sqrt(U.mean(s.map(function (v) { return (v - mean) * (v - mean); })));
      return { n: n, mean: mean, median: q(0.5), best: s[n - 1], worst: s[0], std: sd, p25: q(0.25), p75: q(0.75), survived: secs.filter(function (t) { return t >= limit - 0.02; }).length / n, seconds: U.mean(secs) };
    },
    histogram: function (scores, bins) { var mx = Math.max.apply(null, scores.concat([1])), w = Math.max(1, Math.ceil((mx + 1) / bins)), h = []; for (var i = 0; i < bins; i++) h.push(0); scores.forEach(function (v) { h[Math.min(bins - 1, Math.floor(v / w))]++; }); return { counts: h, width: w }; },

    /* a private game on an off-screen canvas; nothing it does is saved */
    simGame: function (o) {
      var cv = document.createElement('canvas'); cv.width = 390; cv.height = 780; cv.id = 'game';        // the bot only flies games whose canvas is called 'game'
      var g = new FB.Game(cv), S = Object.assign({}, FB.DEFAULTS, { practiceMode: true, soundEnabled: false, juice: false, reduceMotion: true }); S.x = {};
      var ph = X.Physics && X.Physics.get(o.physics); if (ph && o.physics !== 'classic') X.Physics.applyTo(S, ph);
      S.x.layout = 'world'; S.x.layoutCfg = { seed: o.seed, biome: 'meadow', difficulty: o.difficulty, endless: true, length: 40 }; if (o.apply) o.apply(S, o.seed);
      g.isReplaySim = true; g.loadSettings = function () { this.S = Object.assign({}, S, { x: S.x }); this.settingGodFallSeconds = this.S.godFallSeconds; };
      g.playSound = g.feel = g.emit = function () {};
      g.gameOver = function () { if (this.gameState === 'PLAYING') { this.gameState = 'GAME_OVER'; this.roundSeconds = Math.max(0, this.clock - this.roundStartClock); } };
      g.resize(390, 780, 0, 0); if (!g.isReady) throw new Error('cannot simulate this screen size'); return g;
    },
    /* one bot round on a private game; returns {score, seconds, crashed} (steps at most maxSteps, in slices so the page stays responsive) */
    newRun: function (o, trial) {
      var cfg = Object.assign({}, o, { seed: o.seed + '-' + trial }), g = AI.simGame(cfg), run = { g: g, steps: 0, max: Math.round(o.seconds * 60), done: false, score: 0, seconds: 0, crashed: false };
      g.loadSettings(); g.resetGame(); g.gameState = 'WAITING'; g.isRunning = true; return run;
    },
    slice: function (run, level, budgetMs) {
      var vals = FB.Settings.values, oldLevel = vals.botLevel, wasOn = FB.Bot.on, t0 = performance.now(), g = run.g;
      try {
        vals.botLevel = level; FB.Bot.on = true;
        while (!run.done && performance.now() - t0 < budgetMs) {
          g.step(1 / 60); run.steps++;
          if (g.gameState === 'GAME_OVER') { run.done = true; run.crashed = true; } else if (run.steps >= run.max) run.done = true;
        }
      } finally { vals.botLevel = oldLevel; FB.Bot.on = wasOn; FB.Bot.last = null; FB.Bot.waitFrom = -1; FB.Bot.overAt = -1; }
      if (run.done) { run.score = Math.floor(g.score); run.seconds = Math.min(run.steps / 60, run.max / 60); }
      return run.done;
    },
    /* the whole benchmark; resolves with the result and stores it. onProgress(done, total, partialScores) keeps a progress bar moving. */
    bench: function (o, onProgress) {
      o = Object.assign({}, AI.config(), o || {}); o.rounds = U.clamp(U.int(o.rounds, 8), 1, AI.MAX_ROUNDS); o.seconds = U.clamp(U.int(o.seconds, 45), 10, AI.MAX_SECONDS);
      return new Promise(function (resolve, reject) {
        var trial = 0, run = null, scores = [], secs = [], cancelled = false, startedAt = Date.now();
        AI.cancel = function () { cancelled = true; };
        function tick() {
          if (cancelled) return reject(new Error('cancelled'));
          try {
            if (!run) run = AI.newRun(o, trial);
            if (AI.slice(run, o.level, 14)) { scores.push(run.score); secs.push(run.seconds); run = null; trial++; if (onProgress) onProgress(trial, o.rounds, scores.slice()); }
          } catch (e) { return reject(e); }
          if (trial >= o.rounds) {
            var sm = AI.summarise(scores, secs, o.seconds), res = { at: Date.now(), took: Date.now() - startedAt, level: o.level, physics: o.physics, difficulty: o.difficulty, seconds: o.seconds, seed: o.seed, scores: scores, summary: sm };
            X.Store.update('ai', function (c) { c.history = [res].concat(c.history).slice(0, 12); return c; }); X.Bus.emit('ai:result', res); return resolve(res);
          }
          setTimeout(tick, 0);
        }
        tick();
      });
    },
    /* watch the bot fly a real (practice) round, optionally in a world or with a physics preset */
    watch: function () { var c = AI.config(); FB.Settings.set('botLevel', c.level); X.Session.play('ai', { physics: c.physics }); FB.Bot.setOn(true, window.game); },
    compare: function (a, b) { return { mean: b.summary.mean - a.summary.mean, median: b.summary.median - a.summary.median, survived: b.summary.survived - a.summary.survived }; }
  };

  X.Hooks.contribute('ai', function (S, game, session) { if (session && session.kind === 'ai' && session.cfg.physics && X.Physics.get(session.cfg.physics)) { var p = X.Physics.get(session.cfg.physics); if (session.cfg.physics !== 'classic') X.Physics.applyTo(S, p); } }, 45);

  X.Test.suite('ai', function (t) {
    t.test('summarise computes quartiles and survival', function (a) {
      var s = AI.summarise([0, 2, 4, 6, 8], [1, 2, 3, 4, 5], 5); a.eq(s.n, 5); a.near(s.mean, 4, 1e-9); a.near(s.median, 4, 1e-9); a.near(s.p25, 2, 1e-9); a.near(s.p75, 6, 1e-9); a.near(s.survived, 0.2, 1e-9); a.eq(s.best, 8); a.eq(AI.summarise([], [], 5).n, 0);
    });
    t.test('histogram bins every score', function (a) { var h = AI.histogram([0, 1, 5, 9, 10, 10], 5); a.eq(h.counts.reduce(function (x, y) { return x + y; }, 0), 6); a.eq(h.counts.length, 5); });
    t.test('config rejects bad values', function (a) { var keep = AI.config(); AI.setConfig({ level: 9, rounds: 9999, seconds: 1, physics: 'nope', difficulty: 7 }); var c = AI.config(); a.eq(c.level, keep.level); a.eq(c.rounds, AI.MAX_ROUNDS); a.eq(c.seconds, 10); a.eq(c.physics, keep.physics); a.eq(c.difficulty, 1); X.Store.set('ai', keep); });
    t.test('a Perfect bot benchmark is deterministic, and leaves bot learning and saved bests untouched', function (a) {
      var snap = function () { var b = FB.Bot.brain(); return JSON.stringify([b.rounds, Object.keys(b.worlds).filter(function (k) { return b.worlds[k].games; }).map(function (k) { return k + b.worlds[k].games + ':' + b.worlds[k].best; })]); }, before = snap(), best = FB.Bot.best(3), vals = FB.Settings.values.botLevel, o = { level: 3, seconds: 10, seed: 'det', difficulty: 0.3, physics: 'classic' };
      var A = AI.newRun(o, 0), B = AI.newRun(o, 0); while (!AI.slice(A, 3, 50)); while (!AI.slice(B, 3, 50)); a.eq(A.score, B.score); a.ok(A.score >= 1, 'perfect bot should score on an easy course, got ' + A.score);
      a.eq(snap(), before); a.eq(FB.Bot.best(3), best); a.eq(FB.Settings.values.botLevel, vals); a.eq(FB.Bot.on, false);
    });
  });
})(window.FB);
