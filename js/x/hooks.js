/*
 * x/hooks.js - the ONLY place where FB.X patches the base game (FB.Game.prototype). Everything else registers here.
 *
 *   Hooks.contribute(id, fn(S, game, ctx), prio)  runs after the base game (and worlds/levels) loaded its settings for a MAIN game;
 *                                                 fn may change the settings object S and may put data in S.x (S is saved with replays).
 *   Hooks.on(event, fn)                           events: reset(g) preStep(g,dt) postStep(g,dt) forces(g,dt) flap(g) score(g,score,prev)
 *                                                 gameover(g,info) pipe(g,pipe,index) drawBack(g,ctx) drawWorld(g,ctx) drawHud(g,ctx) pickup(g,pickup)
 *   Hooks.layout(id, fn(g, index, cfg) -> 0..1 | null)   a gap-height provider chosen by S.x.layout = id
 *   X.Session                                     what the player is doing right now (free play, campaign mission, tournament round...)
 *   X.Pickups                                     collectibles that ride on pipes (coins, stars, checkpoints) - one shared system
 * Every callback is wrapped in X.safe, so a bug in one feature can never freeze the game.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util, P = FB.Game.prototype;
  var listeners = {}, contributors = [], layouts = {};
  var base = {
    loadSettings: P.loadSettings, resetGame: P.resetGame, step: P.step, updatePlaying: P.updatePlaying, flap: P.flap, gameOver: P.gameOver,
    drawWorld: P.drawWorld, drawBackground: P.drawBackground, drawHud: P.drawHud, randomizePipe: P.randomizePipe, spawnPipes: P.spawnPipes
  };

  var Hooks = X.Hooks = {
    contribute: function (id, fn, prio) {
      contributors = contributors.filter(function (c) { return c.id !== id; });
      contributors.push({ id: id, fn: fn, prio: prio === undefined ? 50 : prio }); contributors.sort(function (a, b) { return a.prio - b.prio; });
    },
    on: function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); return function () { var i = listeners[ev].indexOf(fn); if (i >= 0) listeners[ev].splice(i, 1); }; },
    emit: function (ev, a, b, c) { var l = listeners[ev]; if (!l) return; for (var i = 0; i < l.length; i++) { try { l[i](a, b, c); } catch (e) { X.log.error('hook:' + ev, e); } } },
    layout: function (id, fn) { layouts[id] = fn; },
    layoutIds: function () { return Object.keys(layouts); },
    contributors: function () { return contributors.map(function (c) { return c.id; }); },
    /* is this game running with the fixed rules of Hard / a World / a custom level / a friend challenge? Casual extras stay out of those */
    isFixedRules: function (S) { return !!(S.hardMode || S.worldActive || S.levelActive); }
  };

  /* ----------------------------------------------------------------- session */
  var session = { kind: 'free', cfg: null, data: {}, started: 0 };
  X.Session = {
    get kind() { return session.kind; }, get cfg() { return session.cfg; }, get data() { return session.data; },
    is: function (k) { return session.kind === k; },
    active: function () { return session.kind !== 'free'; },
    /* start(kind, cfg): from now on every new round of the main game runs under this session until it ends or the player goes Home */
    start: function (kind, cfg, data) {
      var prev = session.kind; session = { kind: kind, cfg: cfg || {}, data: data || {}, started: Date.now() };
      X.Bus.emit('session:start', { kind: kind, prev: prev, cfg: session.cfg }); return session;
    },
    end: function (reason) {
      if (session.kind === 'free') return; var old = session; session = { kind: 'free', cfg: null, data: {}, started: 0 };
      X.Bus.emit('session:end', { kind: old.kind, cfg: old.cfg, data: old.data, reason: reason || 'ended' });
    },
    /* start the session and begin a round from the Home screen (or restart the current one) */
    play: function (kind, cfg, data) {
      var g = window.game; X.Session.start(kind, cfg, data);
      if (FB.Menu && FB.Menu.isBlocked && FB.Menu.isBlocked()) FB.Menu.close();
      if (X.Kit) X.Kit.popAll();
      if (g.gameState === 'HOME') { g.loadSettings(); g.resetGame(); if (FB.Menu && FB.Menu.play) FB.Menu.play(); }
      else if (g.gameState === 'WAITING') { g.loadSettings(); g.resetGame(); g.gameState = 'WAITING'; }
      else { g.isPaused = false; g.loadSettings(); g.resetGame(); g.gameState = 'WAITING'; g.transitionAlpha = 0; }
    }
  };

  /* leave the current round for the home screen (same steps as the pause menu's Home button) */
  X.goHome = function () {
    var g = window.game; if (!g) return; if (FB.Achievements && FB.Achievements.abandon) FB.Achievements.abandon();
    g.isPaused = false; g.loadSettings(); g.resetGame(); g.gameState = 'HOME'; g.transitionAlpha = 0; g.isFadingOut = false; g.isRestarting = false; g.returningHome = false;
  };

  function main(g) { return X.isMain(g); }

  /* ---------------------------------------------------------------- patches */
  P.loadSettings = function () {
    base.loadSettings.call(this);
    if (!main(this) || !this.S) return;
    var S = this.S, self = this; S.x = {};
    contributors.forEach(function (c) { X.safe('contribute:' + c.id, function () { c.fn(S, self, session); }); });
  };

  P.resetGame = function () {
    this._xPipeIndex = 0; this._xScore = 0;
    base.resetGame.apply(this, arguments);
    if (!main(this)) return;
    this._xScore = 0; this._xScroll = 0; X.Pickups.reset(this);
    Hooks.emit('reset', this);
  };

  P.randomizePipe = function (pipe) {
    base.randomizePipe.call(this, pipe);
    if (!main(this) || !this.S || !this.S.x) return;
    var idx = this._xPipeIndex = (this._xPipeIndex || 0) + 1;
    var lid = this.S.x.layout;
    if (lid && layouts[lid]) {
      var self = this, frac = X.safe('layout:' + lid, function () { return layouts[lid](self, idx, self.S.x.layoutCfg); }, null);
      if (typeof frac === 'number' && isFinite(frac)) {
        var playHeight = this.getPlayableHeight() - this.groundHeight, margin = Math.trunc(playHeight * 0.06);
        var range = Math.max(0, playHeight - this.pipeGap - 2 * margin);
        pipe.topPipeY = Math.trunc(U.clamp(frac, 0, 1) * range) + margin + this.systemBarTop; pipe.currentYOffset = 0;
      }
    }
    Hooks.emit('pipe', this, pipe, idx);
  };

  P.step = function (dt) {
    if (!main(this)) return base.step.call(this, dt);
    Hooks.emit('preStep', this, dt);
    base.step.call(this, dt);
    Hooks.emit('postStep', this, dt);
    var sc = this.score | 0;
    if (sc !== this._xScore) { var prev = this._xScore; this._xScore = sc; if (this.gameState === 'PLAYING') Hooks.emit('score', this, sc, prev); }
    if (this.gameState === 'HOME' && session.kind !== 'free' && session.cfg && !session.cfg.stayHome && this._xWasHome === false) X.Session.end('home');
    this._xWasHome = this.gameState === 'HOME';
  };

  P.updatePlaying = function (real, gdt) {
    if (main(this) && this.S && this.S.x && !this.isPaused) Hooks.emit('forces', this, gdt);
    base.updatePlaying.call(this, real, gdt);
  };

  P.flap = function () {
    var was = this.birdVelocityY; base.flap.call(this);
    if (main(this) && this.gameState === 'PLAYING' && this.birdVelocityY !== was) Hooks.emit('flap', this);
  };

  P.gameOver = function () {
    var wasPlaying = this.gameState === 'PLAYING';
    base.gameOver.call(this);
    if (wasPlaying && main(this) && !this.isReplaySim) Hooks.emit('gameover', this, { score: this.score, cause: this.roundEndCause, seconds: this.roundSeconds, best: this.highScore });
  };

  P.drawWorld = function (shaking) {
    base.drawWorld.call(this, shaking);
    if (main(this) && this.S && this.S.x && !this.isReplaySim) { var ctx = this.ctx; ctx.save(); Hooks.emit('drawWorld', this, ctx); ctx.restore(); }
  };
  /* 'drawBack': after sky/background, before pipes - decorations and weather layers that must sit behind the action */
  P.drawBackground = function () {
    base.drawBackground.call(this);
    if (main(this) && this.S && this.S.x && !this.isReplaySim) { var ctx = this.ctx; ctx.save(); Hooks.emit('drawBack', this, ctx); ctx.restore(); }
  };
  P.drawHud = function () {
    base.drawHud.call(this);
    if (main(this) && this.S && this.S.x && !this.isReplaySim) { var ctx = this.ctx; ctx.save(); Hooks.emit('drawHud', this, ctx); ctx.restore(); }
  };

  /* ----------------------------------------------------------------- pickups */
  /*
   * A pickup rides on a pipe: X.Pickups.attach(game, pipe, {dx, dy, kind, value, r}) with dx = pixels right of the pipe's left edge and
   * dy = pixels below the gap's centre. kinds: 'coin' | 'star' | 'gem' | 'checkpoint' | 'shield' | custom.
   * Taken pickups emit Hooks 'pickup' (g, p) and X.Bus 'pickup'. Drawing is simple vector art, scaled by game.scale.
   */
  var COLORS = { coin: '#ffd23f', star: '#fff27a', gem: '#6fe3ff', checkpoint: '#7dff9b', shield: '#8fb4ff', feather: '#f7f7f7', key: '#ff9d4a' };
  X.Pickups = {
    colors: COLORS,
    reset: function (g) { g._xPickups = []; g._xTaken = { n: 0, value: 0, byKind: {} }; },
    list: function (g) { return g._xPickups || []; },
    taken: function (g) { return g._xTaken || { n: 0, value: 0, byKind: {} }; },
    attach: function (g, pipe, o) {
      if (!g._xPickups) X.Pickups.reset(g);
      g._xPickups = g._xPickups.filter(function (p) { return p.pipe !== pipe || p.taken; });
      var p = { pipe: pipe, dx: o.dx || 0, dy: o.dy || 0, kind: o.kind || 'coin', value: o.value || 1, r: o.r || 9, taken: false, ph: Math.random() * 6.28, id: o.id || null };
      g._xPickups.push(p); return p;
    },
    clearFor: function (g, pipe) { if (g._xPickups) g._xPickups = g._xPickups.filter(function (p) { return p.pipe !== pipe; }); },
    pos: function (g, p) { return { x: p.pipe.x + p.dx * g.scale, y: p.pipe.getCurrentTopPipeY() + g.pipeGap / 2 + p.dy * g.scale }; },
    take: function (g, p) {
      if (p.taken) return; p.taken = true; var t = g._xTaken; t.n++; t.value += p.value; t.byKind[p.kind] = (t.byKind[p.kind] || 0) + 1;
      Hooks.emit('pickup', g, p); X.Bus.emit('pickup', { kind: p.kind, value: p.value, id: p.id });
    },
    update: function (g) {
      var list = g._xPickups; if (!list || !list.length || g.gameState !== 'PLAYING') return;
      var b = g.birdRect, bx = (b.left + b.right) / 2, by = (b.top + b.bottom) / 2, br = Math.max(b.right - b.left, b.bottom - b.top) / 2 + 2 * g.scale;
      for (var i = 0; i < list.length; i++) {
        var p = list[i]; if (p.taken) continue;
        var q = X.Pickups.pos(g, p), dx = q.x - bx, dy = q.y - by, rr = p.r * g.scale + br;
        if (dx * dx + dy * dy <= rr * rr) X.Pickups.take(g, p);
      }
      g._xPickups = list.filter(function (p) { return !p.taken && p.pipe.x + p.pipe.width > -40; });
    },
    draw: function (g, ctx) {
      var list = g._xPickups; if (!list || !list.length) return; var t = g.clock || 0;
      for (var i = 0; i < list.length; i++) {
        var p = list[i]; if (p.taken) continue; var q = X.Pickups.pos(g, p); if (q.x < -30 || q.x > g.screenWidth + 30) continue;
        var r = p.r * g.scale, bob = Math.sin(t * 3 + p.ph) * 2 * g.scale, col = COLORS[p.kind] || '#ffd23f';
        ctx.save(); ctx.translate(q.x, q.y + bob); ctx.fillStyle = col; ctx.strokeStyle = 'rgba(40,30,20,.85)'; ctx.lineWidth = Math.max(1, g.scale * 1.5);
        ctx.beginPath();
        if (p.kind === 'star') { for (var k = 0; k < 10; k++) { var a = -Math.PI / 2 + k * Math.PI / 5, rad = k % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } ctx.closePath(); }
        else if (p.kind === 'gem') { ctx.moveTo(0, -r); ctx.lineTo(r * 0.8, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.8, 0); ctx.closePath(); }
        else if (p.kind === 'checkpoint') { ctx.rect(-r * 0.15, -r * 1.5, r * 0.3, r * 3); ctx.moveTo(r * 0.15, -r * 1.5); ctx.lineTo(r * 1.4, -r * 0.9); ctx.lineTo(r * 0.15, -r * 0.3); }
        else if (p.kind === 'shield') { ctx.moveTo(0, -r); ctx.lineTo(r * 0.9, -r * 0.5); ctx.quadraticCurveTo(r * 0.9, r * 0.6, 0, r); ctx.quadraticCurveTo(-r * 0.9, r * 0.6, -r * 0.9, -r * 0.5); ctx.closePath(); }
        else ctx.arc(0, 0, r, 0, 6.2832);
        ctx.fill(); ctx.stroke(); ctx.restore();
      }
    }
  };
  Hooks.on('postStep', function (g, dt) { X.Pickups.update(g); if (g.gameState !== 'GAME_OVER' && !g.isPaused) g._xScroll = (g._xScroll || 0) + g.pipeSpeedPerSec * dt; });
  Hooks.on('drawWorld', function (g, ctx) { X.Pickups.draw(g, ctx); });
})(window.FB);
