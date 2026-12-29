/*
 * juice.js - web-port addition: extra game-feel effects drawn on top of the game.
 *   flap puffs, gold sparkles for every point, a feather burst when the bird crashes, and confetti for a new best.
 * Only the main game uses it. Off when "Extra effects" is off or "Reduce motion" is on. No images: all drawn on the canvas.
 */
(function (FB) {
  'use strict';
  var P = FB.Game.prototype, baseStep = P.step, baseFx = P.drawScreenEffects, baseFlap = P.flap, baseOver = P.gameOver, baseReset = P.resetGame;
  function isMain(g) { return g.isReplaySim || (g.canvas && g.canvas.id === 'game'); }
  function on(g) { var s = g.S; return isMain(g) && s && s.juice !== false && !s.reduceMotion; }
  function st(g) { return g._juice || (g._juice = { p: [], last: 0, confetti: 0 }); }
  function add(j, o) { if (j.p.length < 220) j.p.push(o); }
  var FEATHER = ['#FFD23F', '#F7B500', '#FFFFFF', '#FF8A3D'], CONF = ['#FF5A5F', '#FFD23F', '#4EC0CA', '#7BE06B', '#B07CFF', '#FFFFFF'];
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pal(cat, d) { var p = FB.Shop && FB.Shop.palette(cat); return p && p.length ? p : d; }

  P.resetGame = function () { baseReset.apply(this, arguments); if (this._juice) { this._juice.p.length = 0; this._juice.last = 0; this._juice.confetti = 0; } };

  P.flap = function () {
    var was = this.gameState;
    var r = baseFlap.apply(this, arguments);
    if (on(this) && (was === 'PLAYING' || this.gameState === 'PLAYING')) {
      var j = st(this), sc = this.scale || 1;
      for (var i = 0; i < 4; i++) add(j, { k: 'puff', x: this.birdX - 14 * sc + rnd(-4, 4) * sc, y: this.birdY + 8 * sc + rnd(-4, 4) * sc, vx: rnd(-90, -30) * sc, vy: rnd(10, 70) * sc, r: rnd(3, 6) * sc, life: 0, max: rnd(0.3, 0.5), c: '#FFFFFF' });
    }
    return r;
  };

  P.gameOver = function () {
    var was = this.gameState === 'PLAYING';
    baseOver.apply(this, arguments);
    if (was && on(this)) burst(this);
  };
  FB.Juice = { burst: function (g) { if (on(g)) burst(g); } };
  function burst(g) {
    var j = st(g), sc = g.scale || 1, bp = pal('burst', FEATHER);
    for (var i = 0; i < 18; i++) {
      var a = rnd(0, 6.283), v = rnd(80, 320) * sc;
      add(j, { k: 'feather', x: g.birdX, y: g.birdY, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90 * sc, r: rnd(2.5, 5) * sc, life: 0, max: rnd(0.6, 1.1), c: bp[i % bp.length], g: 900 * sc });
    }
    if (g.isNewBest && g.score > 0) j.confetti = 2.6;
  }

  P.step = function (dt) {
    baseStep.call(this, dt);
    if (!on(this)) return;
    var j = st(this), sc = this.scale || 1, W = this.screenWidth || 360;
    var s = Math.floor(this.score || 0);
    if (this.gameState === 'PLAYING' && s > j.last) {                       // a point: sparkles (colour from the shop)
      var sp = pal('spark', ['#FFE066']);
      for (var i = 0; i < 6; i++) { var a = rnd(0, 6.283), v = rnd(40, 140) * sc; add(j, { k: 'spark', x: this.birdX + rnd(-8, 8) * sc, y: this.birdY + rnd(-8, 8) * sc, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rnd(1.5, 3) * sc, life: 0, max: rnd(0.3, 0.6), c: sp[i % sp.length] }); }
    }
    if (this.gameState === 'PLAYING' || s === 0) j.last = s;
    if (j.confetti > 0) {
      j.confetti -= dt;
      for (var k = 0, kn = dt > 1 / 90 ? 2 : 1; k < kn; k++) add(j, { k: 'conf', x: rnd(0, W), y: -10, vx: rnd(-40, 40) * sc, vy: rnd(120, 260) * sc, r: rnd(3, 6) * sc, life: 0, max: 3, c: CONF[Math.floor(Math.random() * CONF.length)], g: 60 * sc, spin: rnd(0, 6) });
    }
    for (var n = j.p.length - 1; n >= 0; n--) {
      var q = j.p[n]; q.life += dt;
      if (q.life >= q.max) { j.p.splice(n, 1); continue; }
      if (q.g) q.vy += q.g * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
    }
  };

  P.drawScreenEffects = function () {
    baseFx.call(this);
    if (!isMain(this) || !this._juice || !this._juice.p.length) return;
    var ctx = this.ctx, j = this._juice;
    ctx.save();
    for (var i = 0; i < j.p.length; i++) {
      var q = j.p[i], t = q.life / q.max;
      ctx.fillStyle = q.c;
      if (q.k === 'puff') { ctx.globalAlpha = 0.7 * (1 - t); ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (1 + t), 0, 6.283); ctx.fill(); }
      else if (q.k === 'conf') { ctx.globalAlpha = 1 - t * t; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.spin + q.life * 8); ctx.fillRect(-q.r, -q.r * 0.5, q.r * 2, q.r); ctx.restore(); }
      else { ctx.globalAlpha = 1 - t; ctx.fillRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2); }
    }
    ctx.restore();
  };
})(window.FB);
