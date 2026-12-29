/*
 * modes.js - web-port addition: Worlds (game modes). Classic is the default and untouched.
 * Hard mode lives in extras.js. The modes here lock the gameplay settings to their defaults (like Hard mode),
 * add their own rules on top, and keep their own best score:
 *   Nightmare, Survival, Time Attack, Reverse Gravity, Precision, Boss Challenge, Sunset Cruise, Frozen Peaks, Speed Run, Cloud Float.
 * A mode is chosen on the Worlds screen (setting worldMode) and only changes the main game, never the settings preview.
 */
(function (FB) {
  'use strict';
  var P = FB.Game.prototype;
  var base = { loadSettings: P.loadSettings, step: P.step, resetGame: P.resetGame, gameOver: P.gameOver, drawScreenEffects: P.drawScreenEffects };

  var BOSS = [
    { from: 0, name: 'THE GATEKEEPER', gap: 0.92, speed: 1.0 },
    { from: 10, name: 'THE WARDEN', gap: 0.82, speed: 1.1 },
    { from: 20, name: 'THE TITAN', gap: 0.74, speed: 1.2 },
    { from: 30, name: 'FINAL FORM', gap: 0.68, speed: 1.3 }
  ];
  var BOSS_WIN = 40, TA_SECONDS = 60;

  var MODES = [
    { id: 'classic', name: 'Classic', glyph: 'bird', desc: 'The original game with your own settings.', rules: ['Your settings'] },
    { id: 'hard', name: 'Hard', glyph: 'skull', desc: 'Fixed rules, tighter pipes, two pipes for one point.', rules: ['Tight gaps', '2 pipes = 1 point'] },
    { id: 'nightmare', name: 'Nightmare', glyph: 'ghost', desc: 'A dark stormy night with a small circle of light. Pipes start moving early.', rules: ['Night + storm', 'Limited sight', 'Moving pipes'],
      apply: function (s) { s.envTime = 3; s.weather = 3; s.weatherAmount = 0.8; s.spotlight = true; s.spotlightRadius = 1.15; s.fog = 0.45; s.pipeGap = 0.82; s.gameSpeed = 1.08; s.pipeMoveTier1 = 4; s.pipeMoveTier2 = 12; } },
    { id: 'survival', name: 'Survival', glyph: 'heart', desc: 'Every 5 points a new stage: faster pipes and smaller gaps, up to stage 12.', rules: ['Stages', 'Faster + tighter', 'No end'],
      apply: function (s) { s.gameSpeed = 1; s.pipeGap = 1; } },
    { id: 'timeattack', name: 'Time Attack', glyph: 'stopwatch', desc: 'Score as many points as you can in 60 seconds. You get two extra lives.', rules: ['60 seconds', '2 extra lives'],
      apply: function (s) { s.roundTimeLimit = TA_SECONDS; s.extraLives = 2; } },
    { id: 'reverse', name: 'Reverse Gravity', glyph: 'updown', desc: 'Gravity flips every few seconds. A warning shows just before.', rules: ['Gravity flips', 'Warning before flip'],
      apply: function (s) { s.gravity = 1; s.jumpStrength = 1; } },
    { id: 'precision', name: 'Precision', glyph: 'target', desc: 'Narrow gaps and heavier flaps. Fly through the middle for PERFECT streaks.', rules: ['Narrow gaps', 'Heavier bird', 'Perfect streaks'],
      apply: function (s) { s.pipeGap = 0.78; s.gravity = 1.12; s.pipeVariation = FB.DEFAULTS.pipeVariation * 1.25; } },
    { id: 'boss', name: 'Boss Challenge', glyph: 'crown', desc: 'Four phases, each harder, with moving pipes. Reach ' + BOSS_WIN + ' points to defeat the boss.', rules: ['4 phases', 'Moving pipes', 'Win at ' + BOSS_WIN],
      apply: function (s) { s.pipeGap = BOSS[0].gap; s.gameSpeed = BOSS[0].speed; s.pipeMoveTier1 = 10; s.pipeMoveTier2 = 20; } },
    { id: 'zen', name: 'Sunset Cruise', glyph: 'sunset', desc: 'A calm orange sunset with wide gaps and slow pipes. Good for relaxing.', rules: ['Sunset', 'Wide gaps', 'Slow pipes'],
      apply: function (s) { s.envTime = 2; s.weather = 0; s.pipeGap = 1.3; s.gameSpeed = 0.85; } },
    { id: 'ice', name: 'Frozen Peaks', glyph: 'snow', desc: 'Snowfall at sunrise. The bird is floaty and the gaps are a little tighter.', rules: ['Snow', 'Floaty bird', 'Tighter gaps'],
      apply: function (s) { s.envTime = 5; s.weather = 2; s.weatherAmount = 0.7; s.gravity = 0.85; s.jumpStrength = 0.92; s.pipeGap = 0.9; } },
    { id: 'speed', name: 'Speed Run', glyph: 'speed', desc: 'Everything is fast, but the gaps are wide. React quickly and keep your flaps short.', rules: ['Very fast', 'Wide gaps'],
      apply: function (s) { s.gameSpeed = 1.5; s.pipeGap = 1.15; } },
    { id: 'float', name: 'Cloud Float', glyph: 'cloudy', desc: 'Low gravity under a cloudy sky. Falls are slow, so aim carefully.', rules: ['Cloudy', 'Low gravity'],
      apply: function (s) { s.envTime = 1; s.weather = 4; s.gravity = 0.7; s.jumpStrength = 0.85; } }
    ,
    { id: 'daily', name: 'Daily Run', glyph: 'day', desc: 'Everyone gets the same pipes today. A new run every day, with its own best score.', rules: ['Same pipes for all', 'New every day', 'Daily best'],
      apply: function (s) { /* default rules */ } },
    { id: 'sea', name: 'Deep Sea', glyph: 'planet', desc: 'Slow, floaty swimming in the dark, with a little rain falling like marine snow.', rules: ['Dark water', 'Floaty', 'Wider gaps'],
      apply: function (s) { s.envTime = 3; s.weather = 1; s.weatherAmount = 0.35; s.gravity = 0.75; s.jumpStrength = 0.88; s.gameSpeed = 0.92; s.pipeGap = 1.1; } },
    { id: 'wind', name: 'Windy Canyon', glyph: 'speed', desc: 'Gusts push the bird up and down. Fly steady and correct early.', rules: ['Gusting wind', 'Cloudy', 'A bit faster'],
      apply: function (s) { s.envTime = 1; s.weather = 4; s.wind = 0.9; s.windSpeed = 1.3; s.gameSpeed = 1.08; s.pipeGap = 1.05; } }
  ];
  function byId(id) { for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i]; return MODES[0]; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function key(id) { return 'flappybird.highScore.mode.' + id + (id === 'daily' ? '.' + today() : ''); }
  function bestOf(id) { try { return Math.max(0, parseInt(localStorage.getItem(key(id)), 10) || 0); } catch (e) { return 0; } }
  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }
  function idOf(s) { return s.hardMode ? 'hard' : (s.worldMode && s.worldMode !== 'hard' && s.worldMode !== 'classic' ? byId(s.worldMode).id : 'classic'); }

  FB.Modes = {
    list: MODES, byId: byId, idOf: idOf,
    best: function (id) { return id === 'hard' ? FB.Extras.hardBest() : id === 'classic' ? FB.Store.getHighScore() : bestOf(id); },
    perfectBest: function () { try { return parseInt(localStorage.getItem('flappybird.perfect.best'), 10) || 0; } catch (e) { return 0; } },
    select: function (id) { FB.Settings.set('worldMode', id); FB.Settings.set('hardMode', id === 'hard'); }
  };

  P.loadSettings = function () {
    base.loadSettings.call(this);
    var s = this.S;
    s.modeId = 'classic'; s.worldActive = false;
    if (!isMain(this)) return;
    var id = idOf(s); s.modeId = id;
    if (id === 'classic' || id === 'hard') return;
    s.worldActive = true;
    FB.HARD_LOCKED.forEach(function (k) { s[k] = FB.DEFAULTS[k]; });
    s.hardMode = false;
    byId(id).apply(s);
    this.highScore = this.previousBest = bestOf(id); this.isNewBest = false;
  };

  P.resetGame = function () {
    base.resetGame.apply(this, arguments);
    this.mode = { rs: (Math.random() * 4294967296) >>> 0, stage: 1, rev: false, nextFlip: 8, flash: 0, banner: 0, bannerText: '', perfect: 0, bestPerfect: 0, lastScore: 0, won: false, phase: 0 };
  };

  /* mode timing uses its own recorded random state so a replay flips at the same moments */
  function seeded(m) { var t = (m.rs = (m.rs + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

  function banner(m, text) { m.bannerText = text; m.banner = 1.8; }

  P.step = function (dt) {
    var s = this.S, m = this.mode;
    var live = s && s.worldActive && m && this.gameState === 'PLAYING' && !this.isPaused;
    if (live) {
      var el = this.clock - this.roundStartClock;
      if (m.banner > 0) m.banner -= dt;
      if (m.flash > 0) m.flash -= dt;
      if (s.modeId === 'reverse' && el >= m.nextFlip) {
        m.rev = !m.rev; m.nextFlip = el + 6 + seeded(m) * 4;
        s.gravity = m.rev ? -1 : 1; s.jumpStrength = m.rev ? -1 : 1; this.applyTuning();
        this.birdVelocityY *= 0.3; m.flash = 0.6; banner(m, m.rev ? 'GRAVITY UP' : 'GRAVITY DOWN');
      }
    }
    base.step.call(this, dt);
    if (!live || this.gameState !== 'PLAYING') return;
    var id = s.modeId;
    if (id === 'reverse' && m.rev) { var lim = Math.abs(this.baseFlapVelocityPerSec) * 1.1; if (this.birdVelocityY < -lim) this.birdVelocityY = -lim; }
    if (this.score !== m.lastScore) {
      var gained = this.score > m.lastScore; m.lastScore = this.score;
      if (gained && id === 'survival') {
        var stage = Math.min(12, Math.floor(this.score / 5) + 1);
        if (stage !== m.stage) { m.stage = stage; s.gameSpeed = 1 + 0.06 * (stage - 1); s.pipeGap = Math.max(0.7, 1 - 0.035 * (stage - 1)); this.applyTuning(); banner(m, 'STAGE ' + stage); }
      }
      if (gained && id === 'boss') {
        var ph = 0; for (var i = 0; i < BOSS.length; i++) if (this.score >= BOSS[i].from) ph = i;
        if (ph !== m.phase) { m.phase = ph; s.gameSpeed = BOSS[ph].speed; s.pipeGap = BOSS[ph].gap; this.applyTuning(); banner(m, 'PHASE ' + (ph + 1) + ': ' + BOSS[ph].name); }
        if (this.score >= BOSS_WIN && !m.won) { m.won = true; this.roundEndCause = 'boss defeated'; this.gameOver(); }
      }
      if (gained && id === 'precision' && this.pipes) {
        var last = null;
        for (var j = 0; j < this.pipes.length; j++) { var p = this.pipes[j]; if (p.x + p.width <= this.birdX + 6 * (this.scale || 1) && (!last || p.x > last.x)) last = p; }
        if (last) {
          var centre = last.getCurrentTopPipeY() + this.pipeGap / 2;
          if (Math.abs(this.birdY - centre) <= this.pipeGap * 0.2) {
            m.perfect++; if (m.perfect > m.bestPerfect) m.bestPerfect = m.perfect; banner(m, m.perfect > 1 ? 'PERFECT x' + m.perfect : 'PERFECT');
            if (m.perfect > FB.Modes.perfectBest() && !s.practiceMode) { try { localStorage.setItem('flappybird.perfect.best', String(m.perfect)); } catch (e) { /* ignore */ } }
          } else m.perfect = 0;
        }
      }
    }
  };

  P.gameOver = function () {
    var s = this.S;
    if (s.worldActive && isMain(this)) {
      var st = FB.Store, hs0 = st.setHighScore, ar0 = st.addRound, best0 = this.highScore;
      st.setHighScore = st.addRound = function () {};
      try { base.gameOver.apply(this, arguments); } finally { st.setHighScore = hs0; st.addRound = ar0; }
      if (this.score > best0 && !s.practiceMode) { try { localStorage.setItem(key(s.modeId), String(this.score)); } catch (e) { /* ignore */ } }
      return;
    }
    base.gameOver.apply(this, arguments);
  };

  function label(ctx, str, x, y, size, color, align) {
    ctx.font = size + 'px FlappyFont, sans-serif'; ctx.textAlign = align || 'center'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#543847'; ctx.fillText(str, x + 1.5, y + 1.5); ctx.fillStyle = color || '#fff'; ctx.fillText(str, x, y);
  }

  P.drawScreenEffects = function () {
    base.drawScreenEffects.call(this);
    var s = this.S, m = this.mode;
    if (!s || !s.worldActive || this.gameState === 'HOME') return;
    var ctx = this.ctx, W = this.screenWidth, H = this.screenHeight, sc = this.scale || 1, top = (this.systemBarTop || 0) + 4 * sc;
    ctx.save();
    if (s.modeId === 'reverse' && m) {
      if (m.rev) { ctx.fillStyle = 'rgba(150,80,210,0.14)'; ctx.fillRect(0, 0, W, H); }
      var left = m.nextFlip - (this.clock - this.roundStartClock);
      if (this.gameState === 'PLAYING' && left < 1.2 && left > 0 && Math.floor(left * 6) % 2 === 0) { ctx.fillStyle = 'rgba(255,60,60,0.16)'; ctx.fillRect(0, 0, W, H); }
      if (m.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (m.flash / 0.6 * 0.5) + ')'; ctx.fillRect(0, 0, W, H); }
    }
    label(ctx, byId(s.modeId).name.toUpperCase(), W / 2, top, Math.max(8, Math.round(10 * sc)), '#ff9d4d');
    if (this.gameState === 'PLAYING' && m) {
      if (s.modeId === 'timeattack') {
        var rem = Math.max(0, TA_SECONDS - (this.clock - this.roundStartClock));
        label(ctx, rem.toFixed(1) + ' S', W / 2, top + 14 * sc, Math.max(14, Math.round(22 * sc)), rem < 10 ? '#ff6b60' : '#ffd23f');
      } else if (s.modeId === 'survival') label(ctx, 'STAGE ' + m.stage, W / 2, top + 14 * sc, Math.max(10, Math.round(14 * sc)), '#ffd23f');
      else if (s.modeId === 'boss') label(ctx, BOSS[m.phase].name, W / 2, top + 14 * sc, Math.max(10, Math.round(13 * sc)), '#ff6b60');
      else if (s.modeId === 'precision' && m.perfect > 0) label(ctx, 'STREAK ' + m.perfect, W / 2, top + 14 * sc, Math.max(10, Math.round(14 * sc)), '#7be39a');
      if (m.banner > 0) { ctx.globalAlpha = Math.min(1, m.banner); label(ctx, m.bannerText, W / 2, H * 0.3, Math.max(14, Math.round(20 * sc)), '#fff'); }
    }
    ctx.restore();
  };
})(window.FB);
