/*
 * replay-player.js - ReplayPlayer: playback controls around a ReplayEngine.
 * Speed only changes how many recorded ticks run per screen frame; each tick is simulated exactly as recorded.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay;
  var SPEEDS = [0.25, 0.5, 0.75, 1, 1.5, 2, 4];

  function Player(engine, canvas, camera, onUpdate) {
    this.engine = engine; this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
    this.camera = camera; this.onUpdate = onUpdate || function () {};
    this.playing = false; this.speed = SPEEDS.indexOf(FB.Settings.values.replaySpeed) >= 0 ? FB.Settings.values.replaySpeed : 1; this.acc = 0; this.last = 0; this.pending = null; this.alive = true; this.rect = null;
    var self = this;
    this._loop = function (t) { self.loop(t); };
    this._raf = requestAnimationFrame(this._loop);
  }
  var P = Player.prototype;

  P.loop = function (t) {
    if (!this.alive) return;
    this._raf = requestAnimationFrame(this._loop);
    var dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 0;
    this.last = t;
    this.frame(dt);
  };

  P.frame = function (dt) {
    var e = this.engine;
    if (this.pending !== null) { e.seek(this.pending); this.pending = null; this.camera.snap(); this.acc = 0; }
    if (this.playing) {
      this.acc += dt * this.speed;
      e.quiet = this.speed > 2;
      var n = 0;
      while (this.acc >= R.TICK - 1e-9 && n++ < 60) {
        if (!e.step()) { this.playing = false; break; }
        this.acc -= R.TICK;
      }
      e.quiet = false;
    }
    this.render(dt);
    this.onUpdate(this);
  };

  P.fit = function () {
    var c = this.canvas, d = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(1, Math.round(c.clientWidth * d)), h = Math.max(1, Math.round(c.clientHeight * d));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  };
  P.render = function (dt) {
    this.fit();
    var S = this.engine.g.S, score = S.showScore;
    if (this.camera.mode !== 'standard') S.showScore = false;          // the camera draws the score itself, uncropped
    try { this.engine.draw(); } finally { S.showScore = score; }
    this.rect = this.camera.render(this.ctx, this.engine, this.canvas.width, this.canvas.height, dt);
  };

  P.tick = function () { return this.pending !== null ? this.pending : this.engine.tick; };
  P.play = function () { if (this.tick() >= this.engine.end) this.seek(0); this.playing = true; };
  P.resume = P.play;
  P.pause = function () { this.playing = false; };
  P.toggle = function () { if (this.playing) this.pause(); else this.play(); };
  P.stop = function () { this.pause(); this.seek(0); };
  P.restart = function () { this.seek(0); this.playing = true; };
  P.seek = function (tick) { this.pending = Math.max(0, Math.min(this.engine.end, Math.round(tick))); };
  P.skip = function (seconds) { this.seek(this.tick() + seconds / R.TICK); };
  P.toStart = function () { this.seek(0); };
  P.toEnd = function () { this.pause(); this.seek(this.engine.end); };
  P.setSpeed = function (s) { if (SPEEDS.indexOf(s) >= 0) this.speed = s; };

  /* jump to just before the previous / next pipe passage */
  P.pipe = function (dir) {
    var lead = Math.round(0.6 / R.TICK), now = this.tick();
    var marks = this.engine.replay.events.filter(function (e) { return e.k === 'pass'; }).map(function (e) { return Math.max(0, e.t - lead); });
    var target = null;
    if (dir > 0) { for (var i = 0; i < marks.length; i++) if (marks[i] > now + 2) { target = marks[i]; break; } if (target === null) target = this.engine.end; }
    else { for (var j = marks.length - 1; j >= 0; j--) if (marks[j] < now - 15) { target = marks[j]; break; } if (target === null) target = 0; }
    this.seek(target);
  };

  P.destroy = function () { this.alive = false; cancelAnimationFrame(this._raf); this.engine.destroy(); };

  R.Player = Player;
  R.SPEEDS = SPEEDS;
})(window.FB);
