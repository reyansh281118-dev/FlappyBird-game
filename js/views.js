/* Screen tricks and pipe fade. They only change how the main game is shown, never how it plays:
 * Mirror and Upside down flip the canvas (touches are mapped back in input.js), Pipe fade hides pipes until they are near. */
(function () {
  'use strict';
  var FB = window.FB, P = FB.Game.prototype, baseFx = P.drawScreenEffects, basePair = P.drawPipePair, basePipes = P.drawPipes;
  function V() { return FB.Settings.values; }
  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }

  /* the flip is a CSS class on the canvas, updated every frame so a Settings change shows up at once */
  P.drawScreenEffects = function () {
    baseFx.call(this);
    if (!isMain(this)) return;
    var c = this.canvas, v = V(), playing = this.gameState === 'PLAYING' || this.gameState === 'WAITING' || this.gameState === 'PAUSED';
    c.classList.toggle('fx-mirror', !!v.mirror && playing);
    c.classList.toggle('fx-upside', !!v.upsideDown && playing);
  };

  P.drawPipes = function (shaking) {
    this._fadeOn = isMain(this) && V().pipeFade && this.gameState !== 'HOME';
    basePipes.call(this, shaking);
    this._fadeOn = false;
  };
  P.drawPipePair = function (set, left, right) {
    if (!this._fadeOn) return basePair.apply(this, arguments);
    var reach = Math.max(0.1, V().pipeFadeDistance / 100), d = (left - this.birdX) / this.screenWidth, a = d <= reach * 0.6 ? 1 : d >= reach ? 0 : (reach - d) / (reach * 0.4);
    if (a <= 0.01) return undefined;
    var ctx = this.ctx, prev = ctx.globalAlpha; ctx.globalAlpha = prev * a;
    basePair.apply(this, arguments); ctx.globalAlpha = prev;
    return undefined;
  };
})();
