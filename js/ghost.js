/*
 * ghost.js - web-port additions that race you:
 *   Ghost replay: a see-through bird flies your best round of this world next to you.
 *   Race the bot: a bot bird (the Bot level from Settings) flies the same pipes beside you, with its own score.
 *   Daily Run: the same pipe layout for everyone on the same day.
 * None of these change how you score. Only the main game uses them.
 */
(function (FB) {
  'use strict';
  var P = FB.Game.prototype, baseStep = P.step, baseFx = P.drawScreenEffects, baseOver = P.gameOver, baseReset = P.resetGame, baseSpawn = P.spawnPipes;
  var SAMPLE = 0.05, MAXS = 4000;
  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function gkey(g) { var id = g.S.modeId || 'classic'; return 'flappybird.ghost.' + id + (id === 'daily' ? '.' + today() : ''); }
  function seedOfDay() { var s = 'fb-daily-' + today(), h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  /* ---- Daily Run: same pipes all day ---- */
  P.spawnPipes = function (seed) {
    if (seed === undefined && isMain(this) && this.S && this.S.modeId === 'daily') seed = seedOfDay();
    return baseSpawn.call(this, seed);
  };

  function state(g) { return g._gh || (g._gh = { rec: [], t: 0, next: 0, ghost: null, rival: null }); }
  function loadGhost(g) {
    var j = state(g); j.ghost = null;
    if (!isMain(g) || !FB.Settings.values.ghost || g.S.practiceMode) return;
    try { var o = JSON.parse(localStorage.getItem(gkey(g)) || 'null'); if (o && o.y && o.y.length > 4) j.ghost = o; } catch (e) { /* none */ }
  }

  P.resetGame = function () {
    baseReset.apply(this, arguments);
    if (!isMain(this)) return;
    var j = state(this); j.rec = []; j.t = 0; j.next = 0; j.rival = null; loadGhost(this);
  };

  P.step = function (dt) {
    baseStep.call(this, dt);
    if (!isMain(this) || !this.S) return;
    var j = state(this), s = FB.Settings.values;
    if (this.gameState === 'PLAYING') {
      j.t += dt;
      while (j.t >= j.next) { j.rec.push(Math.round(this.birdY / (this.screenHeight || 800) * 1000)); j.next += SAMPLE; if (j.rec.length > MAXS) j.rec.length = MAXS; }
      if (s.rival) rivalStep(this, j, dt);
    } else if (this.gameState === 'WAITING') { j.t = 0; j.next = 0; j.rec = []; j.rival = null; }
  };

  P.gameOver = function () {
    var was = this.gameState === 'PLAYING';
    var prevBest = this.highScore;                                  // before this round
    baseOver.apply(this, arguments);
    if (!was || !isMain(this)) return;
    var j = state(this), sc = Math.floor(this.score);
    if (this.S.practiceMode || (FB.Bot && FB.Bot.on)) return;
    if (sc > 0 && (!j.ghost || sc > j.ghost.score) && sc >= prevBest) {
      try { localStorage.setItem(gkey(this), JSON.stringify({ score: sc, y: j.rec })); } catch (e) { /* storage full */ }
    }
  };

  /* ---- the rival bot ---- */
  function rivalStep(g, j, dt) {
    var S = g.S, r = j.rival;
    var hw = (g.birdRect.right - g.birdRect.left) / 2, hh = (g.birdRect.bottom - g.birdRect.top) / 2;
    if (!r) r = j.rival = { y: g.birdY, vy: 0, alive: true, score: 0, since: 999, bias: 0, biasAt: 0, passed: new Map() };
    if (!r.alive) { r.vy = g.capFall(r.vy + g.gravityPerSec * dt); r.y += r.vy * dt; return; }
    var lvN = FB.Bot.level(), lv = FB.Bot._effective(lvN, S.modeId || 'classic');
    if (g.clock >= r.biasAt) { r.biasAt = g.clock + 0.6; r.bias = (Math.random() * 2 - 1) * lv.bias * g.pipeGap; }
    var dtc = Math.max(1 / 200, Math.min(1 / 25, dt));
    var res = FB.Bot._plan(g, lv, r.bias, dtc, 0.6, { y: r.y, vy: r.vy, since: r.since });
    if (res.flapNow && !(lv.skip && Math.random() < lv.skip) && !(S.flapLimit && r.y - hh < g.systemBarTop)) { r.vy = g.flapVelocityPerSec; r.since = 0; }
    r.since++;
    r.vy = g.capFall(r.vy + g.gravityPerSec * dt); r.y += r.vy * dt;
    if (S.ceiling) { var cy = g.systemBarTop - hh - hh * FB.C.CEILING_OVERSHOOT; if (r.y < cy) { r.y = cy; if (r.vy < 0) r.vy = 0; } }
    var share = S.scorePoint === FB.C.SCORE_POINT_START ? 0 : S.scorePoint === FB.C.SCORE_POINT_MIDDLE ? 0.5 : 1;
    for (var i = 0; i < g.pipes.length; i++) {
      var p = g.pipes[i], top = p.getCurrentTopPipeY(), a = p.getTopHeadRect(S.pipeWidth), b = p.getTopBodyRect(S.pipeWidth);
      var l = Math.min(a.left, b.left), rr = Math.max(a.right, b.right);
      if (rr > g.birdX - hw && l < g.birdX + hw && (r.y - hh < top || r.y + hh > top + g.pipeGap)) r.alive = false;
      if (p.x > g.birdX + 40) r.passed.delete(p);
      else if (!r.passed.get(p) && p.x + p.width * share < g.birdX) { r.passed.set(p, true); r.score += (S.hardMode ? 0.5 : 1); }
    }
    if (r.y + hh >= g.groundTopY()) r.alive = false;
  }

  FB.Ghost = { refresh: function (g) { loadGhost(g); } };
  function sprite(g) { return g.birdBitmaps && g.birdBitmaps[g.birdFrame]; }
  function label(ctx, txt, x, y, size, col) { ctx.font = size + 'px FlappyFont, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = '#543847'; ctx.fillText(txt, x + 1.5, y + 1.5); ctx.fillStyle = col; ctx.fillText(txt, x, y); }

  P.drawScreenEffects = function () {
    baseFx.call(this);
    if (!isMain(this) || this.gameState === 'HOME') return;
    var j = this._gh; if (!j) return;
    var ctx = this.ctx, sc = this.scale || 1, bm = sprite(this), H = this.screenHeight || 800, top = (this.systemBarTop || 0) + 44 * sc, size = Math.max(8, Math.round(9 * sc)), line = 0;
    if (!bm) return;
    ctx.save();
    if (j.ghost && FB.Settings.values.ghost && this.gameState === 'PLAYING') {                  // your best round
      var idx = j.t / SAMPLE, i0 = Math.floor(idx), g0 = j.ghost.y;
      if (i0 + 1 < g0.length) {
        var gy = (g0[i0] + (g0[i0 + 1] - g0[i0]) * (idx - i0)) / 1000 * H;
        ctx.globalAlpha = 0.4; ctx.drawImage(bm, this.birdX - bm.width / 2, gy - bm.height / 2, bm.width, bm.height); ctx.globalAlpha = 1;
      }
      label(ctx, 'GHOST ' + j.ghost.score, 8 * sc, top + (line++) * (size + 4), size, '#d8e6ff');
    }
    var r = j.rival;
    if (FB.Settings.values.rival && r && (this.gameState === 'PLAYING' || this.gameState === 'PANEL_SLIDING' || this.gameState === 'GAME_OVER')) {
      ctx.globalAlpha = r.alive ? 0.55 : 0.3;
      try { ctx.filter = 'hue-rotate(150deg) saturate(1.6)'; } catch (e) { /* ignore */ }
      ctx.drawImage(bm, this.birdX - bm.width / 2, r.y - bm.height / 2, bm.width, bm.height);
      try { ctx.filter = 'none'; } catch (e2) { /* ignore */ }
      ctx.globalAlpha = 1;
      var me = Math.floor(this.score), rs = Math.floor(r.score);
      label(ctx, 'BOT ' + rs + (r.alive ? '' : ' OUT') + '  YOU ' + me, 8 * sc, top + (line++) * (size + 4), size, r.alive ? '#7be3ff' : '#ff9d9d');
    }
    ctx.restore();
  };
})(window.FB);
