/*
 * replay-engine.js - reconstructs a recorded round by running the real game code on a private canvas.
 * The private game has the recorded screen size, settings and random state, so replays do not depend on the current
 * screen or settings. It never writes scores, statistics, coins or medals.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay, P = FB.Game.prototype, IN = R.IN, C = FB.C;

  function Engine(replay, opts) {
    opts = opts || {};
    this.replay = replay;
    this.audible = !!opts.audible;
    this.quiet = false;
    this.overrides = opts.overrides || null;          // drawing-only settings (video export)
    this.canvas = document.createElement('canvas');
    var setup = replay.setup, engine = this;
    this.canvas.width = setup.w; this.canvas.height = setup.h;
    var g = this.g = new FB.Game(this.canvas);
    g.isReplaySim = true;
    g.replayLevel = setup.level ? { level: setup.level, won: false } : null;
    g.loadSettings = function () { this.S = Object.assign({}, FB.DEFAULTS, setup.S); this.settingGodFallSeconds = this.S.godFallSeconds; };
    g.playSound = function (name) { if (engine.audible && !engine.quiet) FB.Audio.play(name, Math.max(0, Math.min(100, FB.Settings.values.soundEnabled ? FB.Settings.values.soundVolume : 0)) / 100); };
    g.feel = function () {};
    g.emit = function () {};
    g.gameOver = function () { gameOver(this); };
    g.update = function (dt) {                         // flaps that happened inside a tick are applied at the same point
      var n = this._inStepFlaps || 0; this._inStepFlaps = 0;
      while (n-- > 0) this.flap();
      return P.update.call(this, dt);
    };
    g.resize(setup.w, setup.h, setup.il, setup.ir);
    if (!g.isReady) throw new Error('This screen size cannot be simulated');
    this.end = replay.end.tick;
    this.cache = [[0, setup.start]].concat(replay.snaps);
    this.hashes = {};
    replay.hashes.forEach(function (h) { engine.hashes[h[0]] = h[1]; });
    this.diverged = -1;
    this.verified = false;
    this.restore(this.cache[0]);
  }

  /* the state changes of Game.gameOver without saving anything */
  function gameOver(g) {
    if (g.gameState !== 'PLAYING') return;
    var s = g.S;
    g.gameState = 'GAME_OVER'; g.gameOverTime = g.clock; g.isPaused = false; g.invulnerableTimer = 0; g.cameraZoom = 1; g.timeDilation = 1;
    g.startCrashFlash(1); g.playSound('hit'); g.triggerShake(5.0, 0.4);
    g.previousBest = g.highScore; g.isNewBest = g.score > g.highScore; if (g.isNewBest) g.highScore = g.score;
    g.currentMedal = g.score >= s.medalPlatinum ? C.MEDAL_PLATINUM : g.score >= s.medalGold ? C.MEDAL_GOLD : g.score >= s.medalSilver ? C.MEDAL_SILVER : g.score >= s.medalBronze ? C.MEDAL_BRONZE : C.MEDAL_NONE;
    g.displayedScore = 0; g.lastScoreTickTime = -1; g.roundSeconds = Math.max(0, g.clock - g.roundStartClock);
    g.overAt = g.clock;
    if (FB.Juice) FB.Juice.burst(g);
  }

  var E = Engine.prototype;

  E.restore = function (entry) {
    var tick = entry[0], inputs = this.replay.inputs, setup = this.replay.setup, g = this.g;
    var size = [setup.w, setup.h, setup.il, setup.ir], dt = R.TICK, i = 0, S = null;
    for (; i < inputs.length && inputs[i][0] < tick; i++) {
      if (inputs[i][1] === IN.RESIZE) size = inputs[i].slice(2, 6);
      else if (inputs[i][1] === IN.DT) dt = inputs[i][2];
    }
    if (g.screenWidth !== size[0] || g.screenHeight !== size[1]) { this.canvas.width = size[0]; this.canvas.height = size[1]; g.resize(size[0], size[1], size[2], size[3]); }
    R.Snapshots.restore(g, entry[1], setup.S);
    g._inStepFlaps = 0;
    this.tick = tick; this.ptr = i; this.dt = dt;
    this.applyOverrides();
  };

  E.applyOverrides = function () { if (this.overrides) Object.assign(this.g.S, this.overrides); };

  E.step = function () {
    if (this.tick >= this.end) return false;
    var inputs = this.replay.inputs, g = this.g;
    while (this.ptr < inputs.length && inputs[this.ptr][0] <= this.tick) {
      var e = inputs[this.ptr++];
      switch (e[1]) {
        case IN.FLAP: g.flap(); break;
        case IN.FLAP_IN_STEP: g._inStepFlaps = (g._inStepFlaps || 0) + 1; break;
        case IN.START: g.handleGameplayTap(); break;
        case IN.ABILITY: if (FB.Ability) FB.Ability.apply(g); break;
        case IN.RESIZE: this.canvas.width = e[2]; this.canvas.height = e[3]; g.resize(e[2], e[3], e[4], e[5]); break;
        case IN.SETTINGS: g.S = Object.assign({}, FB.DEFAULTS, e[2], { autoRestart: false, autopilot: false, holdFlap: false }); g.settingGodFallSeconds = g.S.godFallSeconds; this.applyOverrides(); break;
        case IN.DT: this.dt = e[2]; break;
      }
    }
    g.step(this.dt);
    this.tick++;
    var want = this.hashes[this.tick];
    if (want && this.diverged < 0 && R.Snapshots.checksum(g) !== want) this.diverged = this.tick;
    if (this.tick === this.end && this.diverged < 0) {
      if (R.Snapshots.checksum(g) !== this.replay.end.hash || g.score !== this.replay.end.score) this.diverged = this.tick;
      else this.verified = true;
    }
    return true;
  };

  /* nearest snapshot at or before the target, then simulate forward to it */
  E.seek = function (target) {
    target = Math.max(0, Math.min(this.end, Math.round(target)));
    var best = this.cache[0];
    for (var i = 1; i < this.cache.length; i++) if (this.cache[i][0] <= target && this.cache[i][0] > best[0]) best = this.cache[i];
    this.quiet = true;
    if (target < this.tick || best[0] > this.tick) this.restore(best);
    while (this.tick < target) this.step();
    this.quiet = false;
    return this.tick;
  };

  /* run the whole recording and compare it with what was recorded */
  E.verify = function () {
    this.restore(this.cache[0]); this.diverged = -1; this.verified = false; this.quiet = true;
    while (this.step()) { /* to the end */ }
    this.quiet = false;
    var ok = this.verified && this.diverged < 0, out = { ok: ok, divergedAt: this.diverged, score: this.g.score, expected: this.replay.end.score };
    this.restore(this.cache[0]);
    return out;
  };

  E.draw = function () { this.g.draw(); };

  E.destroy = function () { this.g.stop(); this.canvas.width = this.canvas.height = 1; this.g = null; };

  R.Engine = Engine;
})(window.FB);
