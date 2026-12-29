/*
 * replay-recorder.js - ReplayRecorder + the fixed 60 Hz step for the main game.
 *
 * The game is simulated in fixed ticks; a replay is the start state plus every outside input, tagged with its tick.
 * Loaded after all other game modules, so these wrappers are the outermost ones. Any error inside the recorder drops
 * the recording and leaves the game running.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay, P = FB.Game.prototype, IN = R.IN, isMain = R.isMain;
  var base = { frame: P.frame, step: P.step, flap: P.flap, tap: P.handleGameplayTap, reset: P.resetGame, resize: P.resize, load: P.loadSettings };
  var KEY = 'flappybird.replay.enabled';
  var rec = null, listeners = [], lastSaved = null, status = 'idle';

  function enabled() { return FB.Settings.values.replayRecord !== false; }
  function safe(fn) {
    try { fn(); } catch (e) { rec = null; status = 'error'; if (window.console) console.warn('[replay] recording stopped:', e && e.message || e); }
  }
  function emit(name, data) { listeners.forEach(function (f) { try { f(name, data); } catch (e) { /* listener */ } }); }

  /* ------------------------------------------------------------ fixed step + interpolated drawing */
  function remember(g) {
    var p = g._prev || (g._prev = { pipes: [] });
    p.y = g.birdY; p.r = g.birdRotation; p.gx = g.groundX; p.bx = g.backgroundX; p.state = g.gameState;
    p.n = g.pipes.length;
    for (var i = 0; i < p.n; i++) { var q = p.pipes[i] || (p.pipes[i] = [0, 0]); q[0] = g.pipes[i].x; q[1] = g.pipes[i].currentYOffset; }
  }
  /* draw between the previous and current tick so 60/90/144 Hz screens stay smooth; the state is put back afterwards */
  function drawBetween(g, a) {
    var p = g._prev;
    if (!p || g.isPaused || p.state !== g.gameState || p.n !== g.pipes.length) { g.draw(); return; }
    var lim = 40 * (g.scale || 1), keep = [g.birdY, g.birdRotation, g.groundX, g.backgroundX], pipes = [];
    function mix(from, to) { return Math.abs(to - from) > lim ? to : from + (to - from) * a; }
    g.birdY = mix(p.y, g.birdY); g.birdRotation = mix(p.r, g.birdRotation); g.groundX = mix(p.gx, g.groundX); g.backgroundX = mix(p.bx, g.backgroundX);
    for (var i = 0; i < p.n; i++) {
      var q = g.pipes[i]; pipes.push([q.x, q.currentYOffset]);
      q.x = mix(p.pipes[i][0], q.x); q.currentYOffset = mix(p.pipes[i][1], q.currentYOffset);
    }
    try { g.draw(); } finally {
      g.birdY = keep[0]; g.birdRotation = keep[1]; g.groundX = keep[2]; g.backgroundX = keep[3];
      for (i = 0; i < pipes.length; i++) { g.pipes[i].x = pipes[i][0]; g.pipes[i].currentYOffset = pipes[i][1]; }
    }
  }

  P.frame = function (t) {
    if (!isMain(this)) return base.frame.call(this, t);
    if (!this.isRunning) return;
    requestAnimationFrame(this._raf);
    if (this.lastFrameTime === 0) { this.lastFrameTime = t; this._acc = 0; return; }
    var limit = this.S && this.S.frameLimit;
    if (limit > 0 && (t - this.lastFrameTime) < 1000 / limit - 2) return;
    var delta = (t - this.lastFrameTime) / 1000;
    this.lastFrameTime = t;
    if (delta <= 0) return;
    this.fpsFrames++; this.fpsTimer += delta;
    if (this.fpsTimer >= FB.C.FPS_REFRESH_SEC) { this.shownFps = Math.min(999, Math.round(this.fpsFrames / this.fpsTimer)); this.fpsFrames = 0; this.fpsTimer = 0; }
    if (this.hasMouse) { this.cursorIdleSec += delta; this.updateCursor(); }
    if (!this.isReady || this.replayHidden) return;                 // a replay screen covers the game: do not waste frames
    var d = Math.min(delta, FB.C.MAX_FRAME_DELTA_SEC), whole = Math.round(d / R.TICK);
    var even = whole > 0 && Math.abs(d - whole * R.TICK) < 0.0015;
    if (even) d = whole * R.TICK;                                     // timer jitter must not turn 1 tick into 0 + 2
    this._even = even ? Math.min(30, (this._even || 0) + 1) : 0;
    this._acc = (this._acc || 0) + d;
    while (this._acc >= R.TICK - 1e-9) { remember(this); this.step(R.TICK); this._acc -= R.TICK; }
    /* on 60 Hz (and 30 Hz) screens draw the newest tick, so there is no added input delay */
    if (this._even >= 3 && this._acc < 1e-6) this.draw();
    else drawBetween(this, Math.max(0, Math.min(1, this._acc / R.TICK)));
  };

  /* ------------------------------------------------------------ recording */
  function levelSetup() {
    var a = FB.Levels && FB.Levels.active();
    return a ? { level: FB.Levels.sanitize(a.level), id: a.level.id || '' } : null;
  }

  function begin(g) {
    var S = R.clone(g.S), ins = [g.windowInsetLeft, g.windowInsetRight];
    var lv = levelSetup(), mode = S.modeId || 'classic';
    var skin = FB.Skins && FB.Skins.byId(FB.Settings.values.skin);
    var sky = ['Default', 'Day', 'Sunset', 'Night', 'Cycle', 'Sunrise'][S.envTime] || 'Default';
    var bot = !!(FB.Bot && FB.Bot.on);
    rec = {
      magic: R.MAGIC, format: R.FORMAT, id: 'r' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36),
      gameVersion: R.GAME_VERSION, physics: R.physicsHash(), world: R.WORLD_VERSION, features: ['fixed-tick-60'],
      meta: {
        title: '', score: 0, duration: 0, survival: 0, at: Date.now(), mode: mode, modeName: FB.Modes.byId(mode).name, sky: sky,
        skin: skin ? skin.name : 'Default', level: lv ? lv.level.name : '', levelId: lv ? (lv.id || R.hash(JSON.stringify(lv.level.pipes))) : '',
        bot: bot, assisted: bot || !!(S.practiceMode || S.noClip || S.autopilot || S.scoreMultiplier !== 1 || S.timeScale < 1 || S.bonusEvery > 0),
        interrupted: false, fav: false, pb: false
      },
      setup: { w: g.screenWidth, h: g.screenHeight, il: ins[0], ir: ins[1], S: S, level: lv ? lv.level : null, seed: g.replaySeed >>> 0, start: null },
      inputs: [[0, IN.START]], events: [], track: [], snaps: [], hashes: [], marks: [], end: null, stats: { dist: 0, vert: 0 }
    };
    if (mode !== 'classic') rec.features.push('world-rules');
    if (lv) rec.features.push('custom-level');
    rec.setup.start = R.Snapshots.capture(g, S);
    Object.defineProperty(rec, 'live', { writable: true, value: { tick: 0, score: g.score, lives: null, state: 'PLAYING', startBest: g.highScore, pipeX: [], mode: R.clone(g.mode), inStep: false, inTap: false, lastDraft: 0, over: false, y: g.birdY, pipeNo: 0, record: false } });
    status = 'recording';
  }

  function event(type, data) { if (rec.events.length < 20000) rec.events.push(Object.assign({ t: rec.live.tick, k: type }, data || {})); }

  function input(code) {
    if (rec.inputs.length >= 200000) return;
    var e = [rec.live.tick, code];
    for (var i = 1; i < arguments.length; i++) e.push(arguments[i]);
    rec.inputs.push(e);
  }

  /* after every tick: find out what happened */
  function observe(g, dt) {
    var L = rec.live, i, p;
    var playing = L.state === 'PLAYING', br = g.birdRect;
    if (playing) { rec.stats.dist += Math.abs(g.pipeSpeedPerSec) * dt / (g.scale || 1); rec.stats.vert += Math.abs(g.birdY - L.y) / (g.scale || 1); }
    L.y = g.birdY;
    for (i = 0; i < g.pipes.length; i++) {
      p = g.pipes[i];
      var t = p._rt;
      if (!t || p.x > L.pipeX[i] + 1) {                     // new or recycled pipe
        if (t && p.x < 1e8) event('pipe', { g: Math.round(p.topPipeY / g.screenHeight * 1000) });
        t = p._rt = { done: p.isScored, clear: 1e9, near: false };
      }
      L.pipeX[i] = p.x;
      var w = p.width * g.S.pipeWidth, left = p.x - (w - p.width) / 2;
      if (playing && left < br.right && left + w > br.left) {
        var top = p.getCurrentTopPipeY();
        t.clear = Math.min(t.clear, br.top - top, top + g.pipeGap - br.bottom);
      }
      if (p.isScored && !t.done) {
        t.done = true; L.pipeNo++;
        var off = Math.abs(g.birdY - (p.getCurrentTopPipeY() + g.pipeGap / 2)) / (g.pipeGap / 2);
        event('pass', { n: L.pipeNo, c: Math.round(Math.max(0, 1 - off) * 100) });
      }
      if (t.done && !t.near && t.clear < 1e9 && left + w < br.left) {
        t.near = true;
        if (t.clear >= 0 && t.clear < g.pipeGap * 0.07) event('near', { px: Math.round(t.clear / (g.scale || 1) * 10) / 10 });
      }
    }
    if (g.score !== L.score) {
      if (g.score > L.score) {
        event('score', { v: g.score });
        if (Math.floor(g.score / 10) > Math.floor(L.score / 10)) event('mile', { v: Math.floor(g.score / 10) * 10 });
        if (!L.record && !rec.meta.assisted && L.startBest > 0 && g.score > L.startBest) { L.record = true; event('record', { v: g.score }); }
      }
      L.score = g.score;
    }
    if (L.lives === null) L.lives = g.livesLeft;
    if (g.livesLeft < L.lives) event('life', { left: g.livesLeft });
    L.lives = g.livesLeft;
    var m = g.mode, o = L.mode;
    if (m && o && g.S.worldActive) {
      if (m.stage !== o.stage) event('power', { name: 'Stage ' + m.stage });
      if (m.phase !== o.phase) event('power', { name: 'Boss phase ' + (m.phase + 1) });
      if (m.rev !== o.rev) event('power', { name: m.rev ? 'Gravity up' : 'Gravity down' });
      if (m.perfect > o.perfect) event('combo', { v: m.perfect });
      o.stage = m.stage; o.phase = m.phase; o.rev = m.rev; o.perfect = m.perfect;
    }
    if (playing && g.gameState !== 'PLAYING') {
      L.state = g.gameState; L.over = true;
      var cause = g.roundEndCause || 'unknown', side = '';
      if (/pipe/.test(cause)) {
        side = 'top';
        for (i = 0; i < g.pipes.length; i++) {
          p = g.pipes[i];
          if (p.x < br.right && p.x + p.width > br.left) { side = g.birdY < p.getCurrentTopPipeY() + g.pipeGap / 2 ? 'top' : 'bottom'; break; }
        }
      }
      var vy = Math.round(g.birdVelocityY / (g.scale || 1));
      event('crash', { cause: cause, side: side, v: g.score, y: Math.round((1 - g.birdY / Math.max(1, g.groundTopY())) * 100), vy: vy, speed: Math.round(Math.abs(g.pipeSpeedPerSec) / (g.scale || 1)), flaps: g.roundFlaps });
      rec.meta.survival = L.tick;
      rec.meta.score = g.score;
    }
  }

  function summarise(g) {
    rec.end = { tick: rec.live.tick, score: rec.live.over ? rec.meta.score : g.score, hash: R.Snapshots.checksum(g) };
    rec.meta.duration = rec.live.tick;
    if (!rec.live.over) { rec.meta.survival = rec.live.tick; rec.meta.score = g.score; }
  }

  function finish(g) {
    if (!rec) return;
    summarise(g);
    var done = rec; rec = null; status = 'saving';
    emit('finished', done);
    FB.Replay.Storage.save(done).then(function (m) { lastSaved = m; status = 'saved'; emit('saved', m); FB.Replay.Storage.clearDraft(); },
      function (e) { status = 'error'; emit('error', e); });
  }

  function discard() { if (rec) { rec = null; status = 'idle'; if (FB.Replay.Storage) FB.Replay.Storage.clearDraft(); } }

  /* the app may be killed while in the background: keep a copy of the unfinished round */
  function draft(g) {
    if (!rec || rec.live.tick < 60) return;
    var copy = Object.assign({}, rec);
    copy.meta = Object.assign({}, rec.meta, { score: rec.live.over ? rec.meta.score : g.score, duration: rec.live.tick, survival: rec.live.over ? rec.meta.survival : rec.live.tick, interrupted: true });
    copy.end = { tick: rec.live.tick, score: copy.meta.score, hash: R.Snapshots.checksum(g) };
    FB.Replay.Storage.saveDraft(copy);
  }

  P.handleGameplayTap = function () {
    if (!isMain(this)) return base.tap.apply(this, arguments);
    var g = this, starting = this.gameState === 'WAITING' && !this.isPaused;
    if (starting) { lastSaved = null; if (enabled() && !(FB.Follow && FB.Follow.on)) safe(function () { begin(g); }); else status = 'off'; }
    if (rec && starting) rec.live.inTap = true;
    try { return base.tap.apply(this, arguments); }
    finally {
      if (rec && starting) { rec.live.inTap = false; if (this.gameState !== 'PLAYING') rec = null; else { rec.live.lives = this.livesLeft; } }
    }
  };

  P.flap = function () {
    var before = this.roundFlaps, out = base.flap.apply(this, arguments);
    if (rec && isMain(this) && !rec.live.inTap && this.roundFlaps > before && !rec.live.over) {
      var g = this;
      /* the built-in autopilot flaps just before the physics update; every other flap (finger, key, hold, bot)
         happens before the step's wind and gravity rules, so it is replayed before the step */
      safe(function () { input(g._autoFlap ? IN.FLAP_IN_STEP : IN.FLAP); });
    }
    return out;
  };

  var autopilot = P.autopilotTick;
  P.autopilotTick = function () {
    this._autoFlap = true;
    try { return autopilot.apply(this, arguments); } finally { this._autoFlap = false; }
  };

  P.step = function (dt) {
    if (!isMain(this)) return base.step.call(this, dt);
    var g = this, paused = this.isPaused;
    if (rec && !paused) {
      if (Math.abs(dt - (rec.live.dt || R.TICK)) > 1e-12) safe(function () { input(IN.DT, dt); rec.live.dt = dt; });
      if (rec) rec.live.inStep = true;
    }
    var fresh = !rec;
    base.step.call(this, dt);
    if (!rec) return;
    if (fresh) rec.live.lives = this.livesLeft;                     // a bot started the round during this step
    rec.live.inStep = false;
    if (paused) return;
    safe(function () {
      var L = rec.live, T = L.tick;
      if (FB.Bot && FB.Bot.on) { rec.meta.bot = rec.meta.assisted = true; }
      observe(g, dt);
      L.tick = T + 1;
      if (L.tick % R.TRACK_TICKS === 0) rec.track.push(Math.round((g.birdY - g.systemBarTop) / Math.max(1, g.groundTopY() - g.systemBarTop) * 1000));
      if (L.tick % R.HASH_TICKS === 0) rec.hashes.push([L.tick, R.Snapshots.checksum(g)]);
      if (L.tick % R.SNAP_TICKS === 0) rec.snaps.push([L.tick, R.Snapshots.capture(g, rec.setup.S)]);
      if (g.gameState === 'PANEL_SLIDING') finish(g);
      else if (g.gameState !== 'PLAYING' && g.gameState !== 'GAME_OVER') discard();
      else if (L.tick - L.lastDraft >= 300) { L.lastDraft = L.tick; draft(g); }
    });
  };

  /* leaving a round (Restart / Home in the pause menu) discards it; after the crash it is kept */
  P.resetGame = function () {
    if (rec && isMain(this)) { var g = this; safe(function () { if (rec.live.over) finish(g); else discard(); }); }
    return base.reset.apply(this, arguments);
  };
  P.resize = function (w, h, il, ir) {
    if (rec && isMain(this)) safe(function () { input(IN.RESIZE, w, h, il || 0, ir || 0); });
    return base.resize.apply(this, arguments);
  };
  P.loadSettings = function () {
    var out = base.load.apply(this, arguments);
    if (rec && isMain(this)) { var g = this; safe(function () { input(IN.SETTINGS, R.clone(g.S)); }); }
    return out;
  };

  if (FB.Ability) {
    var use = FB.Ability.use;
    FB.Ability.use = function (g) {
      var name = FB.Ability.info(g).name, ok = use.apply(this, arguments);
      if (ok && rec && isMain(g)) safe(function () { input(IN.ABILITY); event('power', { name: name }); });
      return ok;
    };
  }

  document.addEventListener('visibilitychange', function () { if (document.hidden && rec && window.game) safe(function () { draft(window.game); }); });
  window.addEventListener('pagehide', function () { if (rec && window.game) safe(function () { draft(window.game); }); });

  R.Recorder = {
    enabled: enabled,
    setEnabled: function (on) { FB.Settings.set('replayRecord', !!on); if (!on) discard(); },
    active: function () { return rec; },
    status: function () { return status; },
    lastSaved: function () { return lastSaved; },
    on: function (fn) { listeners.push(fn); },
    discard: discard
  };
})(window.FB);
