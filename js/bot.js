/*
 * bot.js - web-port addition: a real Flappy Bird bot.
 *
 * It does NOT cheat: it never touches the bird, never turns on no-clip or invincibility, and flies by pressing
 * the same flap the player presses. It reads what a player can see (bird position and speed, the next pipes, the
 * ground and the rules of the current world), then PLANS: it simulates the game's own physics a second or more
 * ahead for many "flap in N frames" plans, drops every plan that crashes, and picks the safest one that stays
 * closest to the middle of the gaps. This runs every frame (Perfect) or at a human-like reaction rate (Rookie, Pro).
 * Works in every world, including moving pipes and flipping gravity.
 *
 * Bot rounds never count: the round is marked as practice, so no best score, statistics, XP, coins or medals are
 * recorded. The bot keeps its own best score per level.
 */
(function (FB) {
  'use strict';
  var P = FB.Game.prototype, C = FB.C;
  var baseStep = P.step, baseFx = P.drawScreenEffects, baseLoad = P.loadSettings;
  var BKEY = 'flappybird.bot.best.';

  var LEVELS = {
    1: { name: 'ROOKIE', every: 0, react: 0, bias: 0.06, late: 0.35, skip: 0.01, horizon: 1.0, beam: 12, margin: 1.6 },
    2: { name: 'PRO', every: 0, react: 0, bias: 0.012, late: 0.05, skip: 0, horizon: 1.5, beam: 32, margin: 0.8 },
    3: { name: 'PERFECT', every: 0, react: 0, bias: 0, late: 0, skip: 0, horizon: 2.3, beam: 64, margin: 0.5 }
  };

    /* ------------------------------------------------------------ learning: remembered between sessions */
  var BRAIN = 'flappybird.bot.brain.v1', brain = loadBrain();
  function loadBrain() { try { var o = JSON.parse(localStorage.getItem(BRAIN) || 'null'); if (o && o.worlds) return o; } catch (e) { /* fresh */ } return { rounds: { 1: 0, 2: 0, 3: 0 }, worlds: {} }; }
  function saveBrain() { try { localStorage.setItem(BRAIN, JSON.stringify(brain)); } catch (e) { /* ignore */ } }
  function mem(world) { return brain.worlds[world] || (brain.worlds[world] = { games: 0, extra: 0, top: 0, bottom: 0, ground: 0, best: 0 }); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  /* The level's settings after practice: Rookie and Pro slowly get steadier, faster and look further ahead. */
  function effective(l, world) {
    var b = LEVELS[l], t = Math.min(1, (brain.rounds[l] || 0) / 40), e = {};
    for (var k in b) e[k] = b[k];
    if (l === 1) { e.bias = lerp(0.06, 0.02, t); e.late = lerp(0.35, 0.08, t); e.skip = lerp(0.01, 0.003, t); e.horizon = lerp(1.0, 1.5, t); e.beam = Math.round(lerp(12, 28, t)); e.margin = lerp(1.6, 0.9, t); }
    else if (l === 2) { e.bias = lerp(0.012, 0.004, t); e.late = lerp(0.05, 0.02, t); e.margin = lerp(0.8, 0.6, t); }
    e.margin += mem(world).extra;                                   // what this world has taught it about close calls
    e.skill = t; e.every = 0; e.react = 0;
    return e;
  }
  function learnFrom(g, sc) {
    var m = mem(g.S.modeId || 'classic'), cause = g.roundEndCause || '';
    m.games++; brain.rounds[level()] = (brain.rounds[level()] || 0) + 1; if (sc > m.best) m.best = sc;
    if (/pipe/.test(cause)) {                                       // which side of the gap did it hit?
      var side = 'top';
      for (var i = 0; i < g.pipes.length; i++) {
        var p = g.pipes[i];
        if (p.x < g.birdX + 60 && p.x + p.width > g.birdX - 60) { side = g.birdY < p.getCurrentTopPipeY() + g.pipeGap / 2 ? 'top' : 'bottom'; break; }
      }
      m[side]++; m.extra = Math.min(0.8, m.extra + 0.15);             // a crash: leave more room next time
    } else if (/ground/.test(cause)) { m.ground++; m.extra = Math.min(0.8, m.extra + 0.1); }
    else if (sc >= 15) m.extra = Math.max(0, m.extra - 0.1);
    if (sc >= 25) m.extra = Math.max(0, m.extra - 0.15);            // a long clean run: it can trust itself a little more
    saveBrain();
  }

  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }
  function level() { var l = FB.Settings.values.botLevel; return LEVELS[l] ? l : 2; }

  /* ------------------------------------------------------------ what the bot sees */
  function look(g) {
    var rect = g.birdRect, o = { hw: (rect.right - rect.left) / 2, hh: (rect.bottom - rect.top) / 2, x: (rect.left + rect.right) / 2, pipes: [] };
    var pw = g.S.pipeWidth;
    for (var i = 0; i < g.pipes.length; i++) {
      var p = g.pipes[i], a = p.getTopHeadRect(pw), b = p.getTopBodyRect(pw);
      var l = Math.min(a.left, b.left) - p.x, r = Math.max(a.right, b.right) - p.x;
      o.pipes.push({ x: p.x, l: l, r: r, top: p.topPipeY, off: p.currentYOffset, w: p.width, scored: !!p.isScored });
    }
    o.pipes.sort(function (u, v) { return u.x - v.x; });
    return o;
  }

  /* ------------------------------------------------------------ forward model (the game's own rules) */
  /* What the pipes will be doing at every future step (this does not depend on what the bird does). */
  function future(g, v, steps, H, margin) {
    var S = g.S, spd = g.pipeSpeedPerSec, gap = g.pipeGap, n = v.pipes.length;
    var stopping = !!(S.movingPipes && g.pipesAreStopping), moving = !!(S.movingPipes && g.pipesAreMoving) && !stopping, counter = g.pipeAnimationCounter || 0;
    var animRate = (g.pipeAnimationSpeed || 0) * C.TARGET_FPS, range = g.currentPipeMoveRange || 0, wave = C.PIPE_WAVE_LENGTH * g.fxScale;
    var decay = Math.pow(C.PIPE_STOP_DECAY_PER_FRAME, H * C.TARGET_FPS);
    var offs = []; for (var q = 0; q < n; q++) offs.push(v.pipes[q].off);
    var curRange = range, maxRange = g.maxPipeMoveRange || range, ramp = C.PIPE_MOVE_RAMP_PER_FRAME * g.scale * C.TARGET_FPS;
    var stopAt = g.pipeMoveStartTime >= 0 ? g.pipeMoveStartTime + C.PIPE_MOVE_DURATION_SEC : -1;
    var vscore = g.score || 0, t1 = !!g.hasTier1Triggered, t2 = !!g.hasTier2Triggered, inc = S.scoreMultiplier || 1;
    var share = S.scorePoint === C.SCORE_POINT_START ? 0 : S.scorePoint === C.SCORE_POINT_MIDDLE ? 0.5 : 1, scored = [];
    for (var z = 0; z < n; z++) scored.push(v.pipes[z].scored);
    var gTop = g.groundTopY(), mid = (gTop + g.systemBarTop) / 2, hhM = v.hh + margin, floorY = gTop - hhM;
    var out = { lo: new Float64Array(steps), hi: new Float64Array(steps), tcy: new Float64Array(steps), near: new Float64Array(steps) };
    for (var s = 0; s < steps; s++) {
      var px = spd * s * H, xs = new Array(n), ts = new Array(n), tgt = -1;
      for (var z2 = 0; z2 < n; z2++) {                         // passing a pipe scores a point, and points start the moving-pipe tiers
        if (scored[z2]) continue;
        var pz = v.pipes[z2], xz = pz.x - px;
        if (S.scorePoint === C.SCORE_POINT_CLASSIC ? xz <= v.x - v.hw : xz + pz.w * share < v.x) {
          scored[z2] = true; vscore += inc;
          if (S.movingPipes) {
            var nt = (!t1 && vscore >= S.pipeMoveTier1) ? (t1 = true, C.PIPE_MOVE_SPEED_TIER_1) : (!t2 && vscore >= S.pipeMoveTier2) ? (t2 = true, C.PIPE_MOVE_SPEED_TIER_2) : 0;
            if (nt) { moving = true; stopping = false; animRate = nt * C.TARGET_FPS; stopAt = g.clock + s * H + C.PIPE_MOVE_DURATION_SEC; }
          }
        }
      }
      if (moving) {
        counter += animRate * H;
        if (curRange < maxRange) curRange = Math.min(maxRange, curRange + ramp * H);
        if (stopAt >= 0 && g.clock + s * H > stopAt) {              // the game stops the wobble after 30 s: pipes settle back
          moving = false; stopping = true;
          for (var m = 0; m < n; m++) offs[m] = Math.sin(counter + ((v.pipes[m].x - px) / wave) * Math.PI) * curRange;
        }
      }
      for (var j = 0; j < n; j++) {
        var p = v.pipes[j], x2 = p.x - px, off;
        if (moving) off = Math.sin(counter + (x2 / wave) * Math.PI) * curRange;
        else if (stopping) { off = offs[j] * decay; if (Math.abs(off) < 0.1) off = 0; offs[j] = off; }
        else off = 0;
        xs[j] = x2; ts[j] = p.top + off;
        if (tgt < 0 && x2 + p.r > v.x - v.hw) tgt = j;
      }
      var lo = -1e9, hi = floorY;                                  // where the bird's centre may be at this moment
      for (var jj = 0; jj < n; jj++) {
        var pj = v.pipes[jj];
        if (xs[jj] + pj.r > v.x - v.hw - margin && xs[jj] + pj.l < v.x + v.hw + margin) { if (ts[jj] + hhM > lo) lo = ts[jj] + hhM; if (ts[jj] + gap - hhM < hi) hi = ts[jj] + gap - hhM; }
      }
      out.lo[s] = lo; out.hi[s] = hi;
      out.tcy[s] = tgt >= 0 ? ts[tgt] + gap / 2 : mid;
      out.near[s] = tgt >= 0 && xs[tgt] < v.x + 6 * v.hw ? 3 : 1;
    }
    return out;
  }

  /* Beam search over "flap / don't flap" every 3 sub-steps. Returns whether to flap now, and the planned path. */
  function plan(g, lv, noise, H, effort, who) {
    var v = look(g), S = g.S, steps = Math.round(lv.horizon / H), EVERY = Math.max(1, Math.round((lv.react || lv.every) / H)), depthN = Math.ceil(steps / EVERY);
    var margin = lv.margin * g.scale, fut = future(g, v, steps + EVERY, H, margin), gr = g.gravityPerSec, fv = g.flapVelocityPerSec, gap = g.pipeGap;
    var groundTop = g.groundTopY(), ceilY = g.systemBarTop - v.hh - v.hh * C.CEILING_OVERSHOOT, useCeil = !!S.ceiling && !S.noClip;
    var cdSteps = Math.ceil((S.flapCooldown || 0) / 1000 / H), sinceNow = Math.min(9999, Math.floor((g.clock - (g.lastFlapTime || -99)) / H));
    var beam = [{ y: (who ? who.y : g.birdY) + noise, vy: who ? who.vy : g.birdVelocityY, since: who ? who.since : sinceNow, dev: 0, root: -1, node: null }];
    var bestDead = null, reached = 0, wantPath = !!FB.Settings.values.botVision && lv.horizon >= 1;
    for (var d = 0; d < depthN; d++) {
      var next = [], seen = new Map();
      for (var bi = 0; bi < beam.length; bi++) {
        var st = beam[bi];
        for (var act = 0; act < 2; act++) {
          var y = st.y, vy = st.vy, since = st.since, dev = st.dev, dead = false, died = 0;
          if (act === 1) {
            if (since < cdSteps || (S.flapLimit && y - v.hh < g.systemBarTop)) continue;      // a flap is not possible right now
            vy = fv; since = 0; dev += 0.03;
          }
          for (var u = 0; u < EVERY; u++) {
            var idx = d * EVERY + u;
            if (y < fut.lo[idx] || y > fut.hi[idx]) dead = true;
            if (dead) { died = idx; break; }
            vy = g.capFall(vy + gr * H); y += vy * H;
            if (useCeil && y < ceilY) { y = ceilY; if (vy < 0) vy = 0; }
            var dn = Math.abs(y - fut.tcy[idx]) / Math.max(1, gap / 2 - v.hh); dev += (dn < 0.5 ? dn * 0.1 : 0.05 + (dn - 0.5) * (dn - 0.5) * 6) * fut.near[idx]; since++;
          }
          var root = d === 0 ? act : st.root;
          if (dead) { if (!bestDead || died > bestDead.at || (died === bestDead.at && dev < bestDead.dev)) bestDead = { at: died, dev: dev, root: root }; continue; }
          var key = ((Math.round(y / 2) + 2048) * 8192 + Math.round(vy / 50) + 4096) * 2 + (since < cdSteps ? 1 : 0), nd = wantPath ? { y: y, prev: st.node } : null, hit = seen.get(key);
          if (hit !== undefined) { var o = next[hit]; if (dev < o.dev) { o.y = y; o.vy = vy; o.since = since; o.dev = dev; o.root = root; o.node = nd; } continue; }
          seen.set(key, next.length); next.push({ y: y, vy: vy, since: since, dev: dev, root: root, node: nd });
        }
      }
      if (!next.length) break;
      next.sort(function (a, b) { return a.dev - b.dev; });
      var cap = Math.max(6, Math.round(lv.beam * (effort || 1)));
      if (next.length > cap) next.length = cap;
      beam = next; reached = d + 1;
    }
    var flapNow, path = null;
    if (reached === depthN) {
      var top = beam[0]; flapNow = top.root === 1;
      if (wantPath) { path = []; for (var n = top.node; n; n = n.prev) path.unshift(n.y); }
    } else flapNow = !!bestDead && bestDead.root === 1;                              // every path crashes: take the one that lasts longest
    return { flapNow: flapNow, path: path, step: EVERY * H, speed: g.pipeSpeedPerSec, x: v.x, doomed: reached !== depthN };
  }

  /* ------------------------------------------------------------ the bot itself */
  var Bot = FB.Bot = {
    _plan: plan, _effective: effective,
    on: false, wait: 0, pending: 0, bias: 0, biasAt: 0, scale: 1, avgMs: 0, last: null, nextAt: 0, waitFrom: -1, overAt: -1,
    levels: LEVELS, level: level, _dbg: { look: look, future: future },
    levelName: function () { return LEVELS[level()].name; },
    learned: function () { return (brain.rounds[level()] || 0); },
    skill: function () { return Math.min(1, (brain.rounds[level()] || 0) / 40); },
    forget: function () { brain = { rounds: { 1: 0, 2: 0, 3: 0 }, worlds: {} }; saveBrain(); if (FB.Menu && FB.Menu.refreshBot) FB.Menu.refreshBot(); },
    brain: function () { return brain; },
    best: function (l) { try { return Math.max(0, parseInt(localStorage.getItem(BKEY + (l || level())), 10) || 0); } catch (e) { return 0; } },
    setOn: function (v, game) {
      Bot.on = !!v; Bot.last = null; Bot.nextAt = 0; Bot.waitFrom = -1; Bot.overAt = -1;
      if (game && game.S) game.S.practiceMode = game.S.practiceMode || Bot.on;     // a round the bot touched never counts
      if (FB.Menu && FB.Menu.refreshBot) FB.Menu.refreshBot();
    },
    toggle: function (game) { Bot.setOn(!Bot.on, game); return Bot.on; },
    cycleLevel: function () { FB.Settings.set('botLevel', level() % 3 + 1); if (FB.Menu && FB.Menu.refreshBot) FB.Menu.refreshBot(); }
  };

  P.loadSettings = function () {
    baseLoad.apply(this, arguments);
    if (isMain(this) && this.S && Bot.on) this.S.practiceMode = true;
  };

  P.botTick = function (dt) {
    var gs = this.gameState, lv = effective(level(), this.S.modeId || 'classic'), now = this.clock;
    if (this.isPaused) return;
    this.S.practiceMode = true;
    if (gs === 'WAITING') {                                    // tap to start, like a player would
      if (Bot.waitFrom < 0) Bot.waitFrom = now;
      if (now - Bot.waitFrom > 0.6) { Bot.waitFrom = -1; this.handleGameplayTap(); }
      return;
    }
    if (gs === 'PANEL_SLIDING' || gs === 'GAME_OVER') {        // after a crash: remember the score, then try again
      if (Bot.overAt < 0) {
        Bot.overAt = now; var sc = Math.floor(this.score), key = BKEY + level();
        try { if (sc > Bot.best()) localStorage.setItem(key, String(sc)); } catch (e) { /* ignore */ }
        learnFrom(this, sc);
        if (FB.Menu && FB.Menu.refreshBot) FB.Menu.refreshBot();
      }
      if (FB.Settings.values.botAutoRestart && now - Bot.overAt > 2.2 && !this.isRestarting && FB.Menu && FB.Menu.restartFromGameOver) { Bot.overAt = -1; FB.Menu.restartFromGameOver(); }
      return;
    }
    Bot.overAt = -1;
    if (gs !== 'PLAYING') return;
    if (Bot.pending > 0 && --Bot.pending === 0) this.flap();                    // a flap that came a frame or two late
    var dtc = Math.max(1 / 200, Math.min(1 / 25, dt)), every = Math.max(1, Math.round(lv.react / dtc));   // decide every N frames exactly, so the plan matches what really happens
    if (lv.react > 0 && Bot.wait > 0) { Bot.wait--; return; }
    Bot.wait = every - 1;
    if (now >= Bot.biasAt) { Bot.biasAt = now + 0.6; Bot.bias = (Math.random() * 2 - 1) * lv.bias * this.pipeGap; }   // a steady misjudgement of height, changing now and then
    var noise = Bot.bias || 0;
    var t0 = performance.now(), r = plan(this, lv, noise, Math.max(1 / 200, Math.min(1 / 25, dt)), Bot.scale);
    var ms = performance.now() - t0; Bot.avgMs = Bot.avgMs ? Bot.avgMs * 0.9 + ms * 0.1 : ms;      // slow phone: think a little less, never stall the game
    if (Bot.avgMs > 10 && Bot.scale > 0.4) Bot.scale = Math.max(0.4, Bot.scale * 0.8), Bot.avgMs = 5;
    else if (Bot.avgMs < 2 && Bot.scale < 1) Bot.scale = Math.min(1, Bot.scale * 1.1);
    Bot.last = r;
    if (r.flapNow && !(lv.skip && Math.random() < lv.skip)) Bot.late = Math.random() < lv.late ? 1 + Math.floor(Math.random() * 2) : 0, Bot.late ? (Bot.pending = Bot.late) : this.flap();
  };

  P.step = function (dt) {
    if (Bot.on && isMain(this)) this.botTick(dt);
    baseStep.call(this, dt);
  };

  /* what the player sees: a BOT tag and, if wanted, the path the bot has planned */
  P.drawScreenEffects = function () {
    baseFx.call(this);
    if (!Bot.on || !isMain(this) || this.gameState === 'HOME') return;
    var ctx = this.ctx, sc = this.scale || 1, W = this.screenWidth, top = (this.systemBarTop || 0) + 22 * sc;
    ctx.save();
    var size = Math.max(8, Math.round(10 * sc)), txt = 'BOT ' + LEVELS[level()].name + '  BEST ' + Bot.best() + '  LEARNED ' + Bot.learned();
    ctx.font = size + 'px FlappyFont, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#543847'; ctx.fillText(txt, W / 2 + 1.5, top + 1.5); ctx.fillStyle = '#7be3ff'; ctx.fillText(txt, W / 2, top);
    var r = Bot.last;
    if (FB.Settings.values.botVision && r && r.path && this.gameState === 'PLAYING') {
      ctx.fillStyle = 'rgba(123,227,255,0.9)';
      for (var i = 0; i < r.path.length; i++) {
        var x = r.x + r.speed * (i + 1) * r.step;
        ctx.globalAlpha = 1 - i / r.path.length * 0.8;
        ctx.beginPath(); ctx.arc(x, r.path[i], Math.max(1.5, 2.2 * sc), 0, 6.3); ctx.fill();
      }
    }
    ctx.restore();
  };
})(window.FB);
