/*
 * ability.js - web-port addition: every bird has a button ability (E, Shift, the star button, or gamepad X).
 *   Shrink: a smaller hitbox for 2.5 s.   Hover: much lower gravity for 2 s.   Slow time: the world runs at 60% for 2 s.
 * Which one depends on the bird (skin id mod 3). One use every 15 s. Only in Classic: Hard and the Worlds have fixed rules.
 */
(function (FB) {
  'use strict';
  var P = FB.Game.prototype, baseStep = P.step, baseReset = P.resetGame;
  var TYPES = [
    { id: 'shrink', name: 'SHRINK', dur: 2.5, text: 'Smaller hitbox for 2.5 seconds' },
    { id: 'hover', name: 'HOVER', dur: 2, text: 'Much lower gravity for 2 seconds' },
    { id: 'slow', name: 'SLOW TIME', dur: 2, text: 'The world slows to 60% for 2 seconds' }
  ];
  var COOLDOWN = 15, FIRST = 3;
  function isMain(g) { return g.isReplaySim || (g.canvas && g.canvas.id === 'game'); }
  function ab(g) { return g._ab || (g._ab = { cd: FIRST, active: 0, saved: null, type: 0 }); }
  function typeOf(g) { var id = (g.S && g.S.skin) | 0; return TYPES[Math.abs(id) % 3]; }
  function end(g) {
    var a = ab(g); if (!a.saved) return;
    if (a.saved.hitbox !== undefined) { g.S.birdHitbox = a.saved.hitbox; }
    if (a.saved.gravity !== undefined) g.applyTuning();
    a.saved = null; a.active = 0;
  }

  P.resetGame = function () { if (this._ab) end(this); baseReset.apply(this, arguments); if (isMain(this)) { this._ab = null; ab(this); } };

  P.step = function (dt) {
    if (!isMain(this) || !this.S) return baseStep.call(this, dt);
    var a = ab(this), real = dt;
    if (this.gameState === 'PLAYING' && !this.isPaused) {
      if (a.cd > 0) a.cd = Math.max(0, a.cd - real);
      if (a.active > 0) { a.active -= real; if (a.active <= 0) end(this); }
    } else if (this.gameState !== 'PLAYING' && a.active > 0) end(this);
    if (a.active > 0 && a.saved && a.saved.slow) dt = dt * 0.6;
    return baseStep.call(this, dt);
  };

  FB.Ability = {
    types: TYPES,
    info: function (g) { return typeOf(g); },
    allowed: function (g) { var s = g.S; return !!(s && isMain(g) && !s.worldActive && !s.hardMode && FB.Settings.values.abilityButton); },
    visible: function (g) { return FB.Ability.allowed(g) && g.gameState === 'PLAYING'; },
    ready: function (g) { var a = ab(g); return a.cd <= 0 && a.active <= 0; },
    cooldown: function (g) { return Math.ceil(ab(g).cd); },
    active: function (g) { return ab(g).active > 0; },
    use: function (g) {
      if (!FB.Ability.visible(g) || !FB.Ability.ready(g) || g.isPaused) return false;
      FB.Ability.apply(g);
      g.playSound && g.playSound('swooshing');
      return true;
    },
    /* the effect itself (also used by the replay engine) */
    apply: function (g) {
      var a = ab(g), t = typeOf(g); a.type = t.id; a.active = t.dur; a.cd = COOLDOWN + t.dur; a.saved = {};
      if (t.id === 'shrink') { a.saved.hitbox = g.S.birdHitbox; g.S.birdHitbox = g.S.birdHitbox * 0.55; }
      else if (t.id === 'hover') { a.saved.gravity = g.gravityPerSec; g.gravityPerSec = g.gravityPerSec * 0.4; }
      else a.saved.slow = true;
    }
  };

  window.addEventListener('keydown', function (e) {
    var g = window.game; if (!g || e.repeat) return;
    if ((e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !(FB.UI && FB.UI.isBlocked && FB.UI.isBlocked()) && !/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) FB.Ability.use(g);
  });
})(window.FB);
