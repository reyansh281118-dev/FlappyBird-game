/*
 * extras.js - web-port additions on top of the ported GameView (no Android counterpart):
 * screen filters/scanlines/vignette, HUD options (scale, opacity, medal progress, flap counter,
 * round timer, gap guide, score popups), round options (auto restart, practice mode, milestone
 * flash), wind, fullscreen and screenshot. All values live in FB.Settings like every other setting.
 * Implemented as wrappers around FB.Game methods so the ported logic itself stays untouched.
 */
(function (FB) {
  'use strict';
  var P = FB.Game.prototype;
  var base = {};
  ['step', 'resetGame', 'gameOver', 'drawHud', 'drawScoreWithImages', 'onFingerDown', 'onFingerUp', 'loadSettings', 'playSound', 'flap', 'handleGameplayTap'].forEach(function (n) { base[n] = P[n]; });

  /* ---------------------------------------------------------- screen filters */
  var FILTERS = ['none', 'grayscale(1)', 'sepia(1)', 'invert(1)', 'hue-rotate(95deg) saturate(1.6) brightness(1.1)'];
  var fx = null;
  function overlay() {
    if (fx) return fx;
    fx = document.createElement('div');
    fx.id = 'fx-overlay';
    fx.style.cssText = 'position:fixed;inset:0;z-index:3;pointer-events:none;display:none';
    document.body.appendChild(fx);
    return fx;
  }
  function filterText(s) {
    var f = [];
    if (FILTERS[s.displayFilter]) f.push(FILTERS[s.displayFilter]);
    if (s.brightness !== 1) f.push('brightness(' + s.brightness + ')');
    if (s.contrast !== 1) f.push('contrast(' + s.contrast + ')');
    if (s.saturation !== 1) f.push('saturate(' + s.saturation + ')');
    if (s.colorShift) f.push('hue-rotate(' + s.colorShift + 'deg)');
    if (s.blur > 0) f.push('blur(' + s.blur + 'px)');
    return f.length ? f.join(' ') : 'none';
  }
  var session = { rounds: 0, best: 0 };
  var PALETTE = ['#ffffff', '#ffd23f', '#63d2e0', '#9be15d', '#ff8fc7'];
  var TINTS = [null, '255,60,60', '60,120,255', '60,200,90', '255,200,40', '170,90,255'];
  var SFX = { wing: 'sfxWing', point: 'sfxPoint', hit: 'sfxHit', die: 'sfxDie', swooshing: 'sfxSwoosh' };
  FB.Extras = {
    session: session,
    applyDisplay: function () {
      var s = FB.Settings.values, text = filterText(s);
      var g = document.getElementById('game'); if (g) g.style.filter = text;
      var pv = document.querySelector('.st-preview-canvas'); if (pv) pv.style.filter = text;
      var o = overlay(), layers = [];
      if (s.scanlines) layers.push('repeating-linear-gradient(to bottom, rgba(0,0,0,.22) 0, rgba(0,0,0,.22) 1px, transparent 1px, transparent 3px)');
      if (s.vignette) layers.push('radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.55) 100%)');
      o.style.background = layers.join(',');
      o.style.display = layers.length ? 'block' : 'none';
    },
    screenshot: function () {
      var g = window.game; if (!g || !g.canvas) return false;
      g.canvas.toBlob(function (blob) {
        if (!blob) return;
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'flappy-bird-' + Date.now() + '.png';
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      }, 'image/png');
      return true;
    },
    fullscreen: function () {
      var d = document, e = d.documentElement;
      if (d.fullscreenElement || d.webkitFullscreenElement) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return 'off'; }
      var f = e.requestFullscreen || e.webkitRequestFullscreen;
      if (!f) return 'unsupported';
      try { var r = f.call(e); if (r && r.catch) r.catch(function () {}); } catch (x) { return 'unsupported'; }
      return 'on';
    },
    resetSession: function () { session.rounds = 0; session.best = 0; },
    hardBest: hardBest,
    stats: function () {
      var h = FB.Store.history(), total = 0, best = 0;
      h.forEach(function (r) { total += r.score; if (r.score > best) best = r.score; });
      return { rounds: h.length, total: total, best: Math.max(best, FB.Store.getHighScore()), average: h.length ? total / h.length : 0 };
    }
  };

  /* ---- Hard mode: fixed rules, tighter pipes, two pipes = one point, own high score ---- */
  var HARD_KEY = 'flappybird.highScore.hard';
  var GAMEPLAY = ['gravity', 'jumpStrength', 'birdHangDelay', 'pipeGap', 'pipeSpacing', 'birdHitbox', 'pipeVariation', 'scoreMultiplier', 'movingPipes',
    'pipeMoveTier1', 'pipeMoveTier2', 'noClip', 'godFall', 'godFallSeconds', 'pipeSpeedVariation', 'birdSize', 'pipeWidth', 'gameSpeed', 'speedRamp',
    'gapShrink', 'rampTopSpeed', 'rampMinGap', 'extraLives', 'maxFallSpeed', 'ceiling', 'flapLimit', 'crashGravity', 'hitboxShape', 'gapPlacement',
    'scorePoint', 'timeScale', 'tempoWobble', 'flapCooldown', 'holdFlap', 'holdFlapRate', 'wind', 'windSpeed', 'autopilot', 'practiceMode', 'invincibleStart',
    'bonusEvery', 'bonusPoints', 'roundTimeLimit', 'scoreGoal', 'medalBronze', 'medalSilver', 'medalGold', 'medalPlatinum', 'birdPosition', 'startHeight'];
  var HARD_RULES = { pipeGap: 0.8, gameSpeed: 1.1, pipeSpacing: 0.9 };
  function hardBest() { try { return Math.max(0, parseInt(window.localStorage.getItem(HARD_KEY), 10) || 0); } catch (e) { return 0; } }
  FB.HARD_LOCKED = GAMEPLAY;

  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }
  P.loadSettings = function () {
    base.loadSettings.call(this);
    var s = this.S;
    if (s.hardMode) {                              // fixed rules: gameplay settings are ignored
      GAMEPLAY.forEach(function (k) { s[k] = FB.DEFAULTS[k]; });
      for (var hk in HARD_RULES) s[hk] = HARD_RULES[hk];
      s.hardMode = true;
      this.highScore = this.previousBest = hardBest(); this.isNewBest = false;
    }
    if (s.reduceMotion) { s.screenShake = false; s.crashFlash = false; s.birdTrail = false; s.scorePopups = false; s.milestoneFlash = false; s.flashOnScore = false; s.gameSpeedWobble = 0; s.tempoWobble = 0; }
    if (isMain(this)) FB.Extras.applyDisplay();
  };

  /* sounds: per-sound switches */
  P.playSound = function (name) {
    if (name === 'point' && this.S.hardMode && (this.hardPasses || 0) % 2 === 0) return;   // first pipe of a pair scores nothing
    var key = SFX[name];
    if (key && this.S[key] === false) return;
    return base.playSound.apply(this, arguments);
  };

  /* flap cooldown */
  P.flap = function () {
    var cd = this.S.flapCooldown;
    if (cd > 0 && this.clock - (this.lastFlapTime || -9) < cd / 1000) return;
    return base.flap.apply(this, arguments);
  };

  /* invincible start + wake lock + hold state */
  P.handleGameplayTap = function () {
    var was = this.gameState;
    base.handleGameplayTap.apply(this, arguments);
    if (was === 'WAITING' && this.gameState === 'PLAYING') {
      if (this.S.invincibleStart > 0) this.invulnerableTimer = Math.max(this.invulnerableTimer || 0, this.S.invincibleStart);
      if (isMain(this) && this.S.keepAwake && navigator.wakeLock && !this._lock) {
        var self = this;
        navigator.wakeLock.request('screen').then(function (l) { self._lock = l; l.addEventListener('release', function () { self._lock = null; }); }, function () {});
      }
    }
  };
  P.onFingerUp = function () { this.holdingX = false; return base.onFingerUp.apply(this, arguments); };
  window.addEventListener('keydown', function (e) { if (window.game && (e.code === 'Space' || e.code === 'ArrowUp') && !(FB.UI && FB.UI.isBlocked())) window.game.holdingKey = true; });
  window.addEventListener('keyup', function (e) { if (window.game && (e.code === 'Space' || e.code === 'ArrowUp')) window.game.holdingKey = false; });
  window.addEventListener('beforeunload', function (e) {
    var g = window.game; if (g && g.S && g.S.confirmLeave && g.gameState === 'PLAYING') { e.preventDefault(); e.returnValue = ''; }
  });
  (function wrapVibrate() {
    if (!navigator.vibrate) return;
    var orig = navigator.vibrate.bind(navigator);
    navigator.vibrate = function (pattern) {
      var k = FB.Settings.values.hapticScale;
      if (k <= 0) return false;
      if (k === 1) return orig(pattern);
      return orig(Array.isArray(pattern) ? pattern.map(function (v) { return Math.round(v * k); }) : Math.round(pattern * k));
    };
  })();

  /* ---------------------------------------------------------- rounds + wind */
  P.resetGame = function () {
    base.resetGame.apply(this, arguments);
    this.prevScoreX = 0; this.passes = 0; this.hardPasses = 0; this.holdingX = false; this.popups = []; this.windT = 0; this.milestoneT = 0; this.overAt = null;
  };

  P.step = function (dt) {
    var s = this.S;
    if (this.gameState === 'PLAYING' && !this.isPaused) {
      if (s.wind > 0) {
        this.windT = (this.windT || 0) + dt * s.windSpeed;
        this.birdVelocityY += Math.sin(this.windT * 1.7) * Math.sin(this.windT * 0.6 + 1) * s.wind * this.gravityPerSec * 0.5 * dt;
      }
      var score = this.score, prev = this.prevScoreX || 0;
      if (score > prev) {
        if (s.scorePopups) (this.popups = this.popups || []).push({ x: this.birdX, y: this.birdY, age: 0, text: '+' + (score - prev) });
        this.passes = (this.passes || 0) + 1;
        if (s.bonusEvery > 0 && this.passes % s.bonusEvery === 0) {
          this.score += s.bonusPoints; score = this.score;
          (this.popups = this.popups || []).push({ x: this.birdX, y: this.birdY - 24 * (this.scale || 1), age: 0, text: 'BONUS +' + s.bonusPoints });
        }
        if (s.milestoneFlash && s.milestoneEvery > 0 && Math.floor(score / s.milestoneEvery) > Math.floor(prev / s.milestoneEvery)) {
          this.milestoneT = 0.45; if (s.milestoneSound) this.playSound('swooshing');
        }
        if (s.flashOnScore) this.scoreFlashT = 0.14;
        if (isMain(this)) {
          if (s.hapticOnScore && s.hapticFeedback && navigator.vibrate) { try { navigator.vibrate(8); } catch (e) { /* ignore */ } }
          if (s.tabTitleScore) document.title = 'Flappy Bird - ' + score;
          if (s.speakScore && window.speechSynthesis && s.milestoneEvery > 0 && score % s.milestoneEvery === 0) {
            try { var u = new SpeechSynthesisUtterance(String(score)); window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); } catch (e2) { /* ignore */ }
          }
        }
        this.prevScoreX = score;
      }
    }
    if (this.popups) for (var i = this.popups.length - 1; i >= 0; i--) { this.popups[i].age += dt; if (this.popups[i].age > 0.9) this.popups.splice(i, 1); }
    if (this.milestoneT > 0) this.milestoneT -= dt;
    if (this.scoreFlashT > 0) this.scoreFlashT -= dt;
    if (s.autoRestart && this.overAt != null && (this.gameState === 'PANEL_SLIDING' || this.gameState === 'GAME_OVER') &&
        this.clock - this.overAt > 1.6 + s.autoRestartDelay && !this.isRestarting && !this.settingsOpening) {
      this.overAt = null; this.isRestarting = true;
    }
    // timing: slow motion, tempo wobble, death slow-mo
    var scaleT = 1;
    if (this.gameState === 'PLAYING') {
      scaleT = s.timeScale;
      if (s.tempoWobble > 0) scaleT *= 1 + s.tempoWobble * Math.sin(this.clock * 0.9);
      // round limits
      var elapsed = this.clock - this.roundStartClock;
      if (!this.isPaused && s.roundTimeLimit > 0 && elapsed >= s.roundTimeLimit) { this.roundEndCause = 'time is up'; this.gameOver(); }
      else if (!this.isPaused && s.scoreGoal > 0 && this.score >= s.scoreGoal) { this.roundEndCause = 'goal reached'; this.gameOver(); }
      // hold to flap
      if (!this.isPaused && s.holdFlap && (this.holdingX || this.holdingKey) && this.clock - (this.lastFlapTime || -9) >= 1 / Math.max(0.5, s.holdFlapRate)) this.flap();
    } else if (s.deathSlowMo && this.overAt != null && this.clock - this.overAt < 0.8) scaleT = 0.3;
    base.step.call(this, dt * Math.max(0.05, scaleT));
    // Hard mode: 2 pipes = 1 point. Corrected in the same frame the engine counts the pipe, so the screen never shows the extra point.
    if (s.hardMode && (this.gameState === 'PLAYING' || this.gameState === 'GAME_OVER' || this.gameState === 'PANEL_SLIDING')) {
      var before = this.prevScoreX || 0;
      if (this.score > before && this.gameState === 'PLAYING') {
        this.hardPasses = (this.hardPasses || 0) + 1;
        this.score = this.hardPasses % 2 === 0 ? before + 1 : before;
      }
    }
  };

  P.gameOver = function () {
    var self = this;
    if (this.S.hardMode && !this.S.practiceMode) {   // hard mode keeps its own best score
      var st = FB.Store, hs0 = st.setHighScore, ar0 = st.addRound, best0 = this.highScore;
      st.setHighScore = st.addRound = function () {};
      try { base.gameOver.apply(this, arguments); } finally { st.setHighScore = hs0; st.addRound = ar0; }
      if (this.score > best0 && isMain(this)) { try { window.localStorage.setItem(HARD_KEY, String(this.score)); } catch (e) { /* ignore */ } }
      if (!isMain(this)) { this.highScore = best0; this.isNewBest = false; }
    } else if (this.S.practiceMode) {                     // practice: nothing is saved
      var store = FB.Store, hs = store.setHighScore, ar = store.addRound, best = this.highScore;
      store.setHighScore = store.addRound = function () {};
      try { base.gameOver.apply(this, arguments); } finally { store.setHighScore = hs; store.addRound = ar; }
      this.highScore = best; this.isNewBest = false;
    } else base.gameOver.apply(this, arguments);
    this.overAt = self.clock;
    if (isMain(this)) {
      session.rounds++; if (this.score > session.best) session.best = this.score;
      if (this._lock) { try { this._lock.release(); } catch (e) { /* ignore */ } this._lock = null; }
      if (this.S.tabTitleScore) document.title = 'Flappy Bird - game over (' + this.score + ')';
    }
  };

  P.onFingerDown = function () {
    this.holdingX = true;
    if (this.S.fullscreenOnStart && !this._fsTried && this.canvas && this.canvas.id === 'game') { this._fsTried = true; FB.Extras.fullscreen(); }
    return base.onFingerDown.apply(this, arguments);
  };

  /* ---------------------------------------------------------- HUD */
  P.drawScoreWithImages = function (n, x, y, alpha) {
    var s = this.S;
    if (this.gameState !== 'PLAYING' || (s.hudScale === 1 && s.hudOpacity === 1 && !s.scoreOffset && !(s.hardMode && s.hardScoreStyle === 0))) return base.drawScoreWithImages.call(this, n, x, y, alpha);
    var ctx = this.ctx;
    y += (s.scoreOffset / 100) * this.getPlayableHeight();
    if (s.hardMode && s.hardScoreStyle === 0 && this.gameState === 'PLAYING') {   // Hard mode shows 0, 0.5, 1, 1.5 ...
      var half = (this.hardPasses || 0) / 2, label = half % 1 ? half.toFixed(1) : String(half);
      var size = Math.round((this.bm.numbers[0].height || 36) * 0.9 * s.hudScale);
      ctx.save(); ctx.globalAlpha = alpha * s.hudOpacity; ctx.font = size + 'px FlappyFont, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size / 6); ctx.strokeStyle = '#000'; ctx.strokeText(label, x, y);
      ctx.fillStyle = '#fff'; ctx.fillText(label, x, y); ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(x, y); ctx.scale(s.hudScale, s.hudScale); ctx.translate(-x, -y);
    base.drawScoreWithImages.call(this, n, x, y, alpha * s.hudOpacity);
    ctx.restore();
  };

  function text(ctx, str, x, y, size, align, color) {
    ctx.font = size + 'px FlappyFont, sans-serif'; ctx.textAlign = align || 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#543847'; ctx.fillText(str, x + 1, y + 1);
    ctx.fillStyle = color || '#fff'; ctx.fillText(str, x, y);
  }

  /* tint / fog / spotlight sit over the world but under the HUD */
  P.drawScreenEffects = function () {
    var s = this.S, ctx = this.ctx, W = this.screenWidth, H = this.screenHeight, sc = this.scale || 1;
    if (s.tintColor > 0 && TINTS[s.tintColor]) {
      ctx.save(); ctx.fillStyle = 'rgba(' + TINTS[s.tintColor] + ',' + s.tintStrength + ')'; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    if (s.fog > 0) {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(235,240,245,0)'); g.addColorStop(0.45, 'rgba(235,240,245,' + (0.25 * s.fog) + ')'); g.addColorStop(1, 'rgba(235,240,245,' + (0.8 * s.fog) + ')');
      ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    if (s.spotlight && (this.gameState === 'PLAYING' || this.gameState === 'WAITING')) {
      var r = s.spotlightRadius * 90 * sc, cx = this.birdX + 12 * sc, cy = this.birdY;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
      ctx.fillStyle = 'rgba(0,0,0,0.88)'; ctx.fill('evenodd'); ctx.restore();
    }
  };

  P.drawHud = function () {
    this.drawScreenEffects();
    base.drawHud.call(this);
    var s = this.S, ctx = this.ctx, sc = this.scale || 1;
    if (s.hardMode && this.gameState !== 'HOME') {
      var hf = Math.max(8, Math.round(10 * sc));
      text(ctx, 'HARD', this.screenWidth / 2, (this.systemBarTop || 0) + 4 * sc, hf, 'center', '#ff6b60');
    }
    var ink = PALETTE[s.readoutColor] || '#fff';
    if (this.gameState === 'PLAYING') {
      var fs = Math.max(8, Math.round(11 * sc * s.readoutSize));
      if (s.gapGuide) {
        var t = null, i;
        for (i = 0; i < this.pipes.length; i++) { var p = this.pipes[i]; if (p.x + p.width > this.birdX && (!t || p.x < t.x)) t = p; }
        if (t && t.x < this.screenWidth) {
          var gy = t.getCurrentTopPipeY() + this.pipeGap / 2;
          ctx.save(); ctx.globalAlpha = 0.65; ctx.strokeStyle = PALETTE[s.gapGuideColor] || '#fff'; ctx.lineWidth = Math.max(1, sc);
          ctx.setLineDash(s.gapGuideStyle === 1 ? [] : [4 * sc, 5 * sc]);
          ctx.beginPath(); ctx.moveTo(this.birdX + 20 * sc, this.birdY); ctx.lineTo(t.x + t.width / 2, gy); ctx.stroke(); ctx.restore();
        }
      }
      var elapsed = Math.max(0, this.clock - this.roundStartClock), lines = [];
      if (s.showBest) lines.push('BEST ' + this.highScore);
      if (s.showSessionBest) lines.push('SESSION BEST ' + session.best);
      if (s.showSessionRounds) lines.push('ROUND ' + (session.rounds + 1));
      if (s.showFlaps) lines.push('FLAPS ' + this.roundFlaps);
      if (s.showFlapRate) lines.push('FLAPS/S ' + (elapsed > 0.5 ? (this.roundFlaps / elapsed).toFixed(1) : '0.0'));
      if (s.showTimer) lines.push('TIME ' + elapsed.toFixed(1) + ' S');
      if (s.roundTimeLimit > 0) lines.push('LEFT ' + Math.max(0, s.roundTimeLimit - elapsed).toFixed(1) + ' S');
      if (s.scoreGoal > 0) lines.push('GOAL ' + this.score + '/' + s.scoreGoal);
      if (s.showClock) { var d = new Date(); lines.push((d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes()); }
      if (s.showAltitude) {
        var ph = this.getPlayableHeight() || 1, alt = Math.round(100 * (1 - (this.birdY - (this.systemBarTop || 0)) / ph));
        lines.push('HEIGHT ' + Math.max(0, Math.min(100, alt)) + '%');
      }
      if (s.showVelocity) lines.push('V ' + Math.round(-this.birdVelocityY / (this.scale || 1)));
      var right = s.hudAlign === 1, top = (this.systemBarTop || 0) + (s.showFps ? 26 : 8) * sc;
      if (right) top = Math.max(top, (this.systemBarTop || 0) + 52 * sc);        // keep clear of the pause button
      lines.forEach(function (l, k) { text(ctx, l, right ? this.screenWidth - 8 * sc : 8 * sc, top + k * (fs + 4), fs, right ? 'right' : 'left', ink); }, this);
      if (s.showProgress) {
        var th = [['BRONZE', s.medalBronze], ['SILVER', s.medalSilver], ['GOLD', s.medalGold], ['PLATINUM', s.medalPlatinum]], next = null, from = 0;
        for (i = 0; i < th.length; i++) { if (this.score < th[i][1]) { next = th[i]; break; } from = th[i][1]; }
        var bw = 120 * sc * s.progressWidth, bh = 7 * sc, bx = (this.screenWidth - bw) / 2, by = (this.systemBarTop || 0) + Math.trunc(this.getPlayableHeight() * 0.15) + 40 * sc;
        ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(bx - sc, by - sc, bw + 2 * sc, bh + 2 * sc);
        var ratio = next ? (this.score - from) / Math.max(1, next[1] - from) : 1;
        ctx.fillStyle = PALETTE[s.progressColor] === '#ffffff' ? '#ffd23f' : (PALETTE[s.progressColor] || '#ffd23f');
        ctx.fillRect(bx, by, bw * Math.max(0, Math.min(1, ratio)), bh); ctx.restore();
        text(ctx, next ? next[0] + ' ' + next[1] : 'ALL MEDALS', this.screenWidth / 2, by + bh + 4 * sc, fs, 'center');
      }
      if (this.popups) this.popups.forEach(function (pp) {
        ctx.save(); ctx.globalAlpha = Math.max(0, 1 - pp.age / 0.9);
        text(ctx, pp.text, pp.x, pp.y - 20 * sc - pp.age * 40 * sc, Math.round(14 * sc), 'center', PALETTE[s.popupColor] || '#fff'); ctx.restore();
      });
    }
    if (this.milestoneT > 0) {
      ctx.save(); ctx.globalAlpha = Math.min(1, this.milestoneT / 0.45) * 0.45; ctx.fillStyle = PALETTE[s.milestoneColor] === '#ffffff' && s.milestoneColor === 0 ? '#ffe38a' : PALETTE[s.milestoneColor];
      ctx.fillRect(0, 0, this.screenWidth, this.screenHeight); ctx.restore();
    }
    if (this.scoreFlashT > 0) {
      ctx.save(); ctx.globalAlpha = Math.min(1, this.scoreFlashT / 0.14) * 0.2; ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, this.screenWidth, this.screenHeight); ctx.restore();
    }
  };

  document.addEventListener('visibilitychange', function () { if (window.game) FB.Extras.applyDisplay(); });
})(window.FB);
