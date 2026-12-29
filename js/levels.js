/*
 * levels.js - web-port addition: CUSTOM LEVELS (the level editor's engine). The editor screens are in js/menu.js.
 *
 * A level is {name, gap, speed, spacing, pipes:[0..35]}:
 *   pipes   one number per pipe, the height of its gap (0 = high, 35 = low), placed by hand in the editor
 *   gap     size of every gap  (0.6 - 1.8 x normal)
 *   speed   pipe speed         (0.6 - 1.8 x normal)
 *   spacing distance between pipes (0.7 - 1.6 x normal)
 * Playing: the pipes come in exactly that order and the level ends when the last one is passed ("LEVEL COMPLETE", with your time).
 * Rules are fixed so shared results are fair: your own gravity, hitbox and similar tweaks are replaced by the defaults, the
 * level's own gap/speed/spacing apply, pipes do not move, the ghost is off. Custom-level rounds never pay coins/XP and never
 * touch your Classic best (so a level made easy cannot be farmed).
 * Saving: "flappybird.levels.v1" (the list) and "flappybird.levels.draft" (what the editor is working on).
 * Sharing: a link  index.html?lv=1.110.90.100.<pipe letters>.<name>[&by=<pipes passed>.<time in tenths of a second>]
 * Opening a link offers to play the level; with &by it is also a challenge against the sender's result.
 */
(function (FB) {
  'use strict';
  var C = FB.C, P = FB.Game.prototype;
  var KEY = 'flappybird.levels.v1', DRAFT = 'flappybird.levels.draft', MAX_SAVED = 50, MIN_PIPES = 3, MAX_PIPES = 60, STEPS = 35;
  var RANGE = { gap: [0.6, 1.8], speed: [0.6, 1.8], spacing: [0.7, 1.6] };
  var base = { loadSettings: P.loadSettings, spawnPipes: P.spawnPipes, randomizePipe: P.randomizePipe, step: P.step, gameOver: P.gameOver,
    drawScreenEffects: P.drawScreenEffects, resetGame: P.resetGame };

  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function num(v, d) { v = parseFloat(v); return isFinite(v) ? v : d; }
  function cleanName(n) { return String(n == null ? '' : n).replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, ' ').slice(0, 20); }

  /* hidden "world" so labels and per-world code treat a custom level like any other world */
  FB.Modes.list.push({ id: 'level', name: 'Custom Level', hidden: true, desc: '', rules: [] });

  function sanitize(o) {
    o = o || {};
    var pipes = Array.isArray(o.pipes) ? o.pipes.map(function (v) { return clamp(Math.round(num(v, 17)), 0, STEPS); }) : [];
    pipes = pipes.slice(0, MAX_PIPES); while (pipes.length < MIN_PIPES) pipes.push(17);
    var out = {
      name: cleanName(o.name) || 'My Level',
      gap: clamp(num(o.gap, 1.1), RANGE.gap[0], RANGE.gap[1]), speed: clamp(num(o.speed, 1), RANGE.speed[0], RANGE.speed[1]),
      spacing: clamp(num(o.spacing, 1), RANGE.spacing[0], RANGE.spacing[1]), pipes: pipes
    };
    out.gap = Math.round(out.gap * 100) / 100; out.speed = Math.round(out.speed * 100) / 100; out.spacing = Math.round(out.spacing * 100) / 100;
    if (o.id) out.id = String(o.id);
    if (o.res && typeof o.res === 'object') out.res = { best: Math.max(0, num(o.res.best, 0) | 0), done: !!o.res.done, time: o.res.time > 0 ? +o.res.time : 0 };
    return out;
  }
  function blank() { return sanitize({ name: 'My Level', gap: 1.1, speed: 1, spacing: 1, pipes: [17, 17, 17, 17, 17, 17, 17, 17] }); }

  /* ---------------------------------------------------------------- examples */
  function ramp(n, a, b) { var o = []; for (var i = 0; i < n; i++) o.push(Math.round(a + (b - a) * i / (n - 1))); return o; }
  function zig(n, lo, hi) { var o = []; for (var i = 0; i < n; i++) o.push(i % 2 ? hi : lo); return o; }
  var EXAMPLES = [
    { name: 'Staircase', gap: 1.2, speed: 0.95, spacing: 1.1, pipes: ramp(6, 28, 8).concat(ramp(6, 8, 28)) },
    { name: 'Zig Zag', gap: 1.15, speed: 1, spacing: 1.15, pipes: zig(10, 9, 26) },
    { name: 'The Tunnel', gap: 0.85, speed: 1.1, spacing: 0.9, pipes: [17, 18, 17, 16, 17, 18, 17, 16, 17, 18, 17, 16, 17, 17, 17] }
  ].map(sanitize);

  /* ---------------------------------------------------------------- storage */
  function readList() { try { var l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l.map(sanitize).filter(function (x) { return x.id; }) : []; } catch (e) { return []; } }
  function writeList(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) { /* ignore */ } }
  function newId() { return 'L' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }

  /* ---------------------------------------------------------------- links */
  function pageUrl() { return /^https?:/.test(location.protocol) ? location.origin + location.pathname : location.href.split(/[?#]/)[0]; }
  function encode(lv) {
    lv = sanitize(lv);
    return '1.' + Math.round(lv.gap * 100) + '.' + Math.round(lv.speed * 100) + '.' + Math.round(lv.spacing * 100) + '.' +
      lv.pipes.map(function (v) { return v.toString(36); }).join('') + '.' + encodeURIComponent(lv.name);
  }
  function decode(text) {
    var parts = String(text || '').split('.');
    if (parts.length < 6 || parts[0] !== '1') return null;
    var gap = +parts[1] / 100, speed = +parts[2] / 100, spacing = +parts[3] / 100, letters = parts[4];
    if (!/^[0-9a-z]{3,60}$/.test(letters) || !(gap >= 0.6 && gap <= 1.8 && speed >= 0.6 && speed <= 1.8 && spacing >= 0.7 && spacing <= 1.6)) return null;
    var pipes = letters.split('').map(function (c) { return parseInt(c, 36); });
    if (pipes.some(function (v) { return !(v >= 0 && v <= STEPS); })) return null;
    var name = ''; try { name = decodeURIComponent(parts.slice(5).join('.')); } catch (e) { name = 'Shared Level'; }
    return sanitize({ name: name, gap: gap, speed: speed, spacing: spacing, pipes: pipes });
  }
  function parseBy(text) {
    var m = /^(\d{1,3})\.(\d{1,5})$/.exec(String(text || '')); if (!m) return null;
    return { passed: parseInt(m[1], 10), time: parseInt(m[2], 10) / 10 };
  }
  /* accepts a whole link, a "?lv=..." query or just the code */
  function parseLink(text) {
    text = String(text || '').trim();
    var q = /[?&]lv=([^&#\s]*)/.exec(text), code = q ? q[1] : text, by = /[?&]by=([^&#\s]*)/.exec(text);
    try { code = decodeURIComponent(code); } catch (e) { /* keep as typed */ }
    code = code.replace(/%20/g, ' ');
    var lv = decode(encodeCodeName(code)); if (!lv) return null;
    return { level: lv, by: by ? parseBy(by[1]) : null };
  }
  function encodeCodeName(code) {                     // re-encode the name part so decode() can decodeURIComponent it again
    var p = code.split('.'); if (p.length < 6) return code;
    return p.slice(0, 5).join('.') + '.' + encodeURIComponent(p.slice(5).join('.'));
  }

  /* ---------------------------------------------------------------- the running level */
  var active = null, result = null, pending = null;
  try {
    var m = /[?&]lv=([^&#]*)/.exec(location.search), by = /[?&]by=([^&#]*)/.exec(location.search);
    if (m) {
      var lv0 = decode(m[1]);
      if (lv0) pending = { level: lv0, by: by ? parseBy(by[1]) : null };
      if (history.replaceState) history.replaceState(null, '', location.pathname + location.hash);
    }
  } catch (e) { /* ignore */ }

  function geometry(g, lv) {
    var D = FB.DEFAULTS, scale = g.scale || 1;
    var playH = g.getPlayableHeight() - g.groundHeight;
    var gapPx = Math.trunc(C.UNSCALED_BIRD_HEIGHT_FOR_GAP * scale * C.PIPE_GAP_BIRD_HEIGHT_MULTIPLIER * D.pipeGap * lv.gap);
    var margin = Math.trunc(playH * C.PIPE_BASE_MARGIN_PERCENT), avail = playH - 2 * margin - gapPx;
    var spacing = Math.max(1, Math.trunc(g.u.bgDay.width * C.PIPE_SPACING_FACTOR * scale * D.pipeSpacing * lv.spacing));
    var speed = g.basePipeSpeedPerSec * D.gameSpeed * lv.speed, v0 = Math.abs(g.baseFlapVelocityPerSec) * D.jumpStrength, grav = Math.abs(g.baseGravityPerSec) * D.gravity;
    var sec = spacing / Math.max(1, speed), T = 0.3, climb = Math.max(0, (v0 * T - 0.5 * grav * T * T) / T);
    return { playH: playH, gapPx: gapPx, margin: margin, avail: avail, spacing: spacing, secPerPipe: sec, maxRise: climb * sec * 0.75 };
  }
  /* gap top (px, from the top of the play area) of pipe letter v */
  function topFor(geo, v) { return geo.avail <= 0 ? Math.trunc(geo.playH / 2) - Math.trunc(geo.gapPx / 2) : geo.margin + Math.round(clamp(v, 0, STEPS) / STEPS * geo.avail); }

  P.loadSettings = function () {
    base.loadSettings.call(this);
    if (!active || !isMain(this)) return;
    var s = this.S, D = FB.DEFAULTS, lv = active.level;
    FB.HARD_LOCKED.forEach(function (k) { s[k] = D[k]; });
    s.hardMode = false; s.worldActive = true; s.modeId = 'level';
    s.pipeGap = D.pipeGap * lv.gap; s.gameSpeed = D.gameSpeed * lv.speed; s.pipeSpacing = D.pipeSpacing * lv.spacing;
    s.gapPlacement = C.GAP_PLACEMENT_EVEN; s.pipeVariation = 1; s.movingPipes = false; s.speedRamp = 0; s.gapShrink = 0;
    s.scoreMultiplier = 1; s.roundTimeLimit = 0; s.scoreGoal = 0; s.ghost = false; s.rival = false; s.randomPipeColors = false;
    s.invincibleStart = 0.001;                          // marks the round as "assisted" so it pays no coins or XP
    this.highScore = this.previousBest = (active.level.res && active.level.res.best) || 0; this.isNewBest = false;
  };

  P.spawnPipes = function (seed) { this._lvIndex = 0; return base.spawnPipes.call(this, seed); };
  P.randomizePipe = function (pipe) {
    base.randomizePipe.call(this, pipe);
    var run = this.isReplaySim ? this.replayLevel : isMain(this) ? active : null;
    if (!run || this.S.modeId !== 'level') return;
    var i = this._lvIndex = (this._lvIndex || 0) + 1, lv = run.level;
    i -= 1;
    if (i < lv.pipes.length) {
      pipe.topPipeY = (this.systemBarTop || 0) + topFor(geometry(this, lv), lv.pipes[i]); pipe.currentYOffset = 0; pipe.isScored = false; pipe.levelIndex = i;
    } else { pipe.x = 1e9; pipe.isScored = true; pipe.levelIndex = -1; }     // past the end: no more pipes
  };
  P.resetGame = function () { result = null; return base.resetGame.apply(this, arguments); };

  function end() {
    if (!active) return;
    active = null; result = null;
    if (FB.Menu && FB.Menu.applyToGame) FB.Menu.applyToGame();
  }
  P.step = function (dt) {
    base.step.call(this, dt);
    var run = this.isReplaySim ? this.replayLevel : isMain(this) ? active : null;
    if (!run) return;
    if (!this.isReplaySim) {
      if (this.gameState !== 'HOME') run.started = true;
      else if (run.started) { end(); return; }                   // back on the home screen: leave the level
    }
    if (this.gameState === 'PLAYING' && this.S.modeId === 'level' && !run.won && this.score >= run.level.pipes.length) {
      run.won = true; this.roundEndCause = 'level complete'; this.gameOver();
    }
  };

  function compare(me, by) {
    if (!by) return null;
    var n = me.n, theirsDone = by.passed >= n;
    if (me.done && theirsDone) {
      if (me.time < by.time - 0.05) return { win: true, tie: false, text: 'FASTER THAN YOUR FRIEND! ' + me.time.toFixed(1) + ' S TO ' + by.time.toFixed(1) + ' S' };
      if (me.time > by.time + 0.05) return { win: false, tie: false, text: 'FRIEND WAS FASTER: ' + by.time.toFixed(1) + ' S (YOU ' + me.time.toFixed(1) + ' S)' };
      return { win: false, tie: true, text: 'SAME TIME AS YOUR FRIEND!' };
    }
    if (me.done) return { win: true, tie: false, text: 'YOU FINISHED, YOUR FRIEND DID NOT!' };
    if (theirsDone) return { win: false, tie: false, text: 'YOUR FRIEND FINISHED. YOU REACHED ' + me.passed + ' OF ' + n };
    if (me.passed > by.passed) return { win: true, tie: false, text: 'FARTHER THAN YOUR FRIEND! ' + me.passed + ' TO ' + by.passed };
    if (me.passed === by.passed) return { win: false, tie: true, text: 'TIED AT ' + me.passed + ' PIPES' };
    return { win: false, tie: false, text: (by.passed - me.passed) + ' PIPES SHORT OF YOUR FRIEND' };
  }

  P.gameOver = function () {
    var was = this.gameState === 'PLAYING';
    base.gameOver.apply(this, arguments);
    if (!was || !active || !isMain(this) || this.S.modeId !== 'level') return;
    var lv = active.level, n = lv.pipes.length, passed = Math.min(n, Math.floor(this.score)), done = !!active.won;
    var time = done ? Math.round((this.clock - this.roundStartClock) * 10) / 10 : 0;
    result = { n: n, passed: passed, done: done, time: time, test: !!active.test, cmp: null, newBest: false };
    result.cmp = compare(result, active.target);
    if (active.test) return;
    var r = lv.res || (lv.res = { best: 0, done: false, time: 0 });
    if (passed > r.best) { r.best = passed; result.newBest = true; }
    if (done && (!r.done || time < r.time)) { r.done = true; r.time = time; result.newBest = true; }
    if (lv.id) { var l = readList(); for (var i = 0; i < l.length; i++) if (l[i].id === lv.id) { l[i].res = r; writeList(l); break; } }
  };

  P.drawScreenEffects = function () {
    base.drawScreenEffects.call(this);
    var run = this.isReplaySim ? this.replayLevel : isMain(this) ? active : null;
    if (!run || this.gameState === 'HOME') return;
    var ctx = this.ctx, W = this.screenWidth, sc = this.scale || 1, y = ((this.systemBarTop || 0) + 4 * sc) + 16 * sc, n = run.level.pipes.length;
    function label(str, yy, size, color) {
      ctx.font = size + 'px FlappyFont, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = '#543847'; ctx.fillText(str, W / 2 + 1.5, yy + 1.5); ctx.fillStyle = color; ctx.fillText(str, W / 2, yy);
    }
    ctx.save();
    label(run.level.name.toUpperCase() + '   ' + Math.min(n, Math.floor(this.score)) + ' / ' + n, y, Math.max(9, Math.round(11 * sc)), '#ffd23f');
    if (run.won) label('LEVEL COMPLETE!', this.screenHeight * 0.3, Math.max(14, Math.round(20 * sc)), '#7be39a');
    ctx.restore();
  };

  FB.Levels = {
    MIN_PIPES: MIN_PIPES, MAX_PIPES: MAX_PIPES, STEPS: STEPS, RANGE: RANGE, MAX_SAVED: MAX_SAVED,
    sanitize: sanitize, blank: blank, cleanName: cleanName, examples: function () { return EXAMPLES.map(sanitize); },
    list: readList,
    get: function (id) { var l = readList(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; },
    /* saves (or updates when it has an id). Returns the saved level, or null when the list is full */
    save: function (lv, asNew) {
      lv = sanitize(lv); var l = readList(), i;
      if (!asNew && lv.id) { for (i = 0; i < l.length; i++) if (l[i].id === lv.id) { lv.res = l[i].res; l[i] = lv; writeList(l); return lv; } }
      if (l.length >= MAX_SAVED) return null;
      lv.id = newId(); delete lv.res; l.push(lv); writeList(l); return lv;
    },
    remove: function (id) { writeList(readList().filter(function (x) { return x.id !== id; })); },
    draft: function () { try { var d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); if (d) return sanitize(d); } catch (e) { /* none */ } return blank(); },
    saveDraft: function (lv) { try { localStorage.setItem(DRAFT, JSON.stringify(sanitize(lv))); } catch (e) { /* ignore */ } },
    geometry: geometry, topFor: topFor,
    /* problem spots: a pipe that needs a bigger climb than the bird can make in the distance to it (a rough estimate) */
    steep: function (g, lv) {
      var geo = geometry(g, lv), out = [], limit = geo.maxRise;
      for (var i = 0; i + 1 < lv.pipes.length; i++) {
        var rise = topFor(geo, lv.pipes[i]) - topFor(geo, lv.pipes[i + 1]);
        if (rise > limit) out.push(i + 1);
      }
      return { list: out, geo: geo };
    },
    /* lower the climbs that are too steep (keeps the shape as much as it can) */
    fixSteep: function (g, lv) {
      var geo = geometry(g, lv), per = geo.avail > 0 ? geo.avail / STEPS : 1, maxSteps = Math.max(1, Math.floor(geo.maxRise / per));
      for (var i = 0; i + 1 < lv.pipes.length; i++) if (lv.pipes[i] - lv.pipes[i + 1] > maxSteps) lv.pipes[i + 1] = lv.pipes[i] - maxSteps;
      return lv;
    },
    begin: function (lv, opts) {
      opts = opts || {};
      active = { level: sanitize(lv), target: opts.target || null, test: !!opts.test, started: false, won: false };
      if (lv.id) active.level.id = lv.id; if (lv.res) active.level.res = lv.res;
      result = null; return true;
    },
    active: function () { return active; }, result: function () { return result; }, end: end,
    pending: function () { return pending; }, decline: function () { pending = null; },
    /* accept a level from a link: keep a copy in My Levels and return what to play */
    accept: function () {
      if (!pending) return null; var p = pending; pending = null;
      var saved = FB.Levels.save(p.level, true);
      return { level: saved || p.level, by: p.by, stored: !!saved };
    },
    encode: encode, decode: decode, parseLink: parseLink,
    link: function (lv, res) {
      var url = pageUrl() + '?lv=' + encode(lv);
      if (res && res.passed != null) url += '&by=' + Math.min(999, res.passed) + '.' + Math.min(99999, Math.round((res.done ? res.time : 0) * 10));
      return url;
    },
    compare: compare
  };
})(window.FB);
