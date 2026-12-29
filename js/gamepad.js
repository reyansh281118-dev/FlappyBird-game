/*
 * gamepad.js - web-port addition: play with a controller (Gamepad API; works with most USB and Bluetooth pads).
 *   A / Cross: flap, press Play, start the next round     X / Square: bird ability     B / Circle: back (closes screens)
 *   Start: pause or resume     Select / Back: restart the round     Left stick or D-pad up/down: scroll a screen
 * Off with the "Gamepad" setting. Uses the same game actions as the keyboard, nothing is faked.
 */
(function (FB) {
  'use strict';
  var prev = {}, lastId = null;
  function pressed(pad, i) { var b = pad.buttons[i]; return !!b && (typeof b === 'object' ? b.pressed : b === 1); }
  function poll() {
    requestAnimationFrame(poll);
    var g = window.game; if (!g || !FB.Settings.values.gamepad || !navigator.getGamepads) return;
    var pads = navigator.getGamepads(), pad = null;
    for (var i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected) { pad = pads[i]; break; }
    if (!pad) { if (lastId) { lastId = null; if (FB.Menu && FB.Menu.toast) FB.Menu.toast('Controller disconnected'); } return; }
    if (lastId !== pad.id) { lastId = pad.id; if (FB.Menu && FB.Menu.toast) FB.Menu.toast('Controller connected'); }
    var cur = { a: pressed(pad, 0), b: pressed(pad, 1), x: pressed(pad, 2), sel: pressed(pad, 8), start: pressed(pad, 9) };
    var edge = {}; for (var k in cur) edge[k] = cur[k] && !prev[k]; prev = cur;
    var blocked = FB.UI && FB.UI.isBlocked && FB.UI.isBlocked();
    var gs = g.gameState;
    if (edge.b && FB.Nav && FB.Nav.depth() > 0) { FB.Nav.back(); return; }
    if (blocked) return;
    if (FB.Menu && FB.Menu.hasScreen && FB.Menu.hasScreen()) { var dy = pad.axes[1] || 0, up = pressed(pad, 12), dn = pressed(pad, 13); if (dy > 0.4 || dn) FB.Menu.scrollScreen(14); else if (dy < -0.4 || up) FB.Menu.scrollScreen(-14); return; }
    if (edge.start) { if (gs === 'PLAYING') { if (g.isPaused) g.resumeFromPause(); else g.pauseGame(); } else if (gs === 'HOME' && FB.Menu.play) FB.Menu.play(); return; }
    if (edge.sel && (gs === 'PLAYING' || gs === 'WAITING') && FB.Menu.restartRound) { FB.Menu.restartRound(); return; }
    if (edge.x && FB.Ability) FB.Ability.use(g);
    if (edge.a) {
      if (gs === 'HOME') { if (FB.Menu.play) FB.Menu.play(); }
      else if (gs === 'PANEL_SLIDING' || gs === 'GAME_OVER') { if (FB.Menu.restartFromGameOver) FB.Menu.restartFromGameOver(); }
      else if (g.isPaused) g.resumeFromPause();
      else g.handleGameplayTap();
    }
  }
  requestAnimationFrame(poll);
  FB.Gamepad = { connected: function () { return !!lastId; } };
})(window.FB);
