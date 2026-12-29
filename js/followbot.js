/* Pipe Followbot: while it is on, the gap of the nearest pipe is kept centred on the bird, so the bird cannot hit a pipe.
 * It moves pipes, which a replay cannot reproduce, so a followbot round is never recorded and, like the bot, never counts
 * (practice mode: no score, stats, achievements). The same rule the console snippet used, run once per game step. */
(function () {
  'use strict';
  var FB = window.FB, P = FB.Game.prototype, baseStep = P.step, baseLoad = P.loadSettings, baseFx = P.drawScreenEffects;
  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }

  function V() { return FB.Settings.values; }
  var Follow = FB.Follow = {
    setOn: function (v, game) {
      FB.Settings.set('followbot', !!v);                                              // lives in Settings, so the menu and Settings agree
      if (game && game.S) game.S.practiceMode = game.S.practiceMode || Follow.on;     // a round it touched never counts
      if (FB.Menu && FB.Menu.refreshBot) FB.Menu.refreshBot();
    },
    toggle: function (game) { Follow.setOn(!Follow.on, game); return Follow.on; },
    /* the next `range` pipes slide their gap towards the bird; smooth 1 jumps there at once, lower values glide */
    apply: function (g) {
      var ahead = [], k = Math.max(0.05, Math.min(1, V().followbotSmooth || 1)), n = Math.max(1, V().followbotRange | 0);
      for (var i = 0; i < g.pipes.length; i++) if (g.pipes[i].x + g.pipes[i].width > g.birdX) ahead.push(g.pipes[i]);
      ahead.sort(function (a, b) { return a.x - b.x; });
      for (var j = 0; j < ahead.length && j < n; j++) {
        var p = ahead[j], target = g.birdY - g.pipeGap / 2 - p.currentYOffset;
        p.topPipeY = Math.round(k >= 1 ? target : p.topPipeY + (target - p.topPipeY) * k);
      }
    }
  };
  Object.defineProperty(Follow, 'on', { get: function () { return !!V().followbot; }, set: function (v) { FB.Settings.set('followbot', !!v); } });

  P.loadSettings = function () {
    baseLoad.apply(this, arguments);
    if (isMain(this) && this.S && Follow.on) this.S.practiceMode = true;
  };

  P.step = function (dt) {
    if (Follow.on && isMain(this)) {
      this.S.practiceMode = true;
      if (this.gameState === 'PLAYING' && !this.isPaused) Follow.apply(this);
    }
    baseStep.call(this, dt);
  };

  P.drawScreenEffects = function () {
    baseFx.call(this);
    if (!Follow.on || !V().followbotHud || !isMain(this) || this.gameState === 'HOME') return;
    var ctx = this.ctx, sc = this.scale || 1, W = this.screenWidth, top = (this.systemBarTop || 0) + 38 * sc;
    var size = Math.max(8, Math.round(10 * sc)), txt = 'PIPE FOLLOWBOT';
    ctx.save(); ctx.font = size + 'px FlappyFont, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#543847'; ctx.fillText(txt, W / 2 + 1.5, top + 1.5); ctx.fillStyle = '#9dff7a'; ctx.fillText(txt, W / 2, top);
    ctx.restore();
  };
})();
