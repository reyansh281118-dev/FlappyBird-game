/*
 * main.js - bootstrap: GearslogoActivity (1 s splash) -> MainActivity (GameView).
 */
(function (FB) {
  'use strict';

  var canvas = document.getElementById('game');
  var splash = document.getElementById('splash');
  var started = Date.now();

  function safeInsets() {
    var probe = document.getElementById('inset-probe');
    var cs = getComputedStyle(probe);
    return [parseFloat(cs.paddingLeft) || 0, parseFloat(cs.paddingRight) || 0];
  }

  function fail(err) {
    console.error(err);
    var m = document.getElementById('error');
    m.textContent = 'Could not start the game: ' + (err && err.message || err);
    m.hidden = false;
    splash.hidden = true;
  }

  Promise.all([FB.Assets.load(), FB.Audio.init()]).then(function () {
    var game = new FB.Game(canvas);
    window.game = game;                           // handy for debugging / tests
    FB.UI.init(game, document.getElementById('overlay-root'));
    FB.Menu.init(game, canvas);
    if (FB.X && FB.X.boot) FB.X.boot(game);
    if (FB.Replay && FB.Replay.UI) FB.Replay.UI.init();
    FB.Input.attach(game, canvas, function () { return FB.UI.isBlocked() || FB.Menu.isBlocked() || !splash.hidden; });

    function layout() {
      var q = FB.Settings.values.renderQuality, cap = q === 1 ? 3 : q === 2 ? 2 : q === 3 ? 1 : 1.5;      // Balanced (default) = 1.5x, Sharp = 3x, Good = 2x, Fast = 1x
      var dpr = Math.min(window.devicePixelRatio || 1, cap);
      var w = Math.max(1, Math.round(window.innerWidth * dpr)), h = Math.max(1, Math.round(window.innerHeight * dpr));
      var maxPx = 9e6;                             // keep the backing store reasonable on huge screens
      if (w * h > maxPx) { var k = Math.sqrt(maxPx / (w * h)); w = Math.round(w * k); h = Math.round(h * k); }
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      var ins = safeInsets();
      game.resize(w, h, Math.round(ins[0] * dpr), Math.round(ins[1] * dpr));
    }
    layout();
    var shownQuality = FB.Settings.values.renderQuality;
    setInterval(function () { if (FB.Settings.values.renderQuality !== shownQuality) { shownQuality = FB.Settings.values.renderQuality; layout(); } }, 400);
    window.addEventListener('resize', layout);
    window.addEventListener('orientationchange', function () { setTimeout(layout, 100); });
    game.start();

    var wait = Math.max(0, FB.C.GEARS_SPLASH_MS - (Date.now() - started));
    setTimeout(function () { splash.hidden = true; game.lastFrameTime = 0; }, wait);
  }).catch(fail);
})(window.FB);
