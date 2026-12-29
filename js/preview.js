/*
 * preview.js
 * Port of SettingsActivity's SettingsPreviewView ("LIVE" card on top of the settings screen).
 * The Android preview is a small simulation that flies by itself with the current settings.
 * Here it is a second, silent instance of the real game engine (FB.Game) on its own canvas with a
 * tiny autopilot, so every setting that changes flight, pipes, looks or effects shows up for real.
 * It never plays sounds, vibrates, or writes scores/high scores.
 */
(function (FB) {
  'use strict';

  var Preview = {
    game: null,
    canvas: null,
    restartTimer: 0,
    observer: null,

    attach: function (container) {
      this.detach();
      var canvas = document.createElement('canvas');
      canvas.className = 'st-preview-canvas';
      container.appendChild(canvas);
      this.canvas = canvas;

      var g = new FB.Game(canvas);
      this.game = g;

      // silent + stand-alone: never touches sound, vibration, scores or history
      var baseLoad = g.loadSettings;
      g.loadSettings = function () {
        baseLoad.call(this);
        this.S.soundEnabled = false;
        this.S.hapticFeedback = false;
        this.S.autoPause = false;
        this.S.pauseButton = false;
        this.S.frameLimit = 0;
        this.S.autopilot = false;
        this.S.dayNightSeconds = Math.min(this.S.dayNightSeconds, 12);   // "the preview runs it faster"
        this.highScore = 0;
        this.previousBest = 0;
      };
      g.loadSettings();
      g.gameOver = function () { if (this.gameState === 'PLAYING') Preview.restart(); };
      g.playSound = function () {};
      g.feel = function () {};

      var wait = 0;
      var baseStep = FB.Game.prototype.step;
      g.step = function (dt) {
        if (this.gameState === 'WAITING') {
          wait += dt;
          if (wait > 0.9) { wait = 0; this.handleGameplayTap(); }
        } else if (this.gameState === 'PLAYING') {
          this.autopilotTick(dt);
          if (this.score >= 30) Preview.restart();
        } else if (this.gameState !== 'HOME') {
          Preview.restart();
        }
        baseStep.call(this, dt);
      };

      var self = this;
      function fit() {
        var r = container.getBoundingClientRect();
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var w = Math.max(32, Math.round(r.width * dpr)), h = Math.max(64, Math.round(r.height * dpr));
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        g.resize(w, h, 0, 0);
        if (!g.started) { g.started = true; self.restart(); g.start(); }
      }
      this.fit = fit;
      if (window.ResizeObserver) {
        this.observer = new ResizeObserver(fit);
        this.observer.observe(container);
      } else {
        window.addEventListener('resize', fit);
      }
      fit();
    },

    restart: function () {
      var g = this.game;
      if (!g || !g.isReady) return;
      g.skinOverride = g.skinOverride;
      g.resetGame();
      g.gameState = 'WAITING';
      g.transitionAlpha = 0;
    },

    /* Skins page: try a skin (locked ones too) without choosing it */
    setSkin: function (id) { if (this.game) { this.game.skinOverride = id; this.game.loadSettings(); } this.refresh(); },

    /* Environment screen: try a time of day + weather without saving it */
    setEnv: function (time, weather) { if (this.game) { this.game.envOverride = { time: time, weather: weather }; this.game.loadSettings(); } this.refresh(); },

    /* Settings changed: rebuild the round shortly after the last change (like the Android preview). */
    refresh: function () {
      var self = this;
      clearTimeout(this.restartTimer);
      this.restartTimer = setTimeout(function () { self.restart(); }, 120);
    },

    detach: function () {
      clearTimeout(this.restartTimer);
      if (this.game) { this.game.stop(); }
      if (this.observer) { this.observer.disconnect(); this.observer = null; }
      if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
      this.game = null; this.canvas = null;
    }
  };

  FB.Preview = Preview;
})(window.FB);
