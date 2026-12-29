/*
 * replay-camera.js - cameras only choose which part of the already drawn frame is shown. They never touch the game.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay;
  var MODES = [['standard', 'Standard'], ['follow', 'Bird follow'], ['cinematic', 'Cinematic'], ['zoom', 'Zoom'], ['free', 'Free']];

  function Camera() { this.mode = 'standard'; this.zoom = 2; this.panX = 0.5; this.panY = 0.5; this.cx = null; this.cy = null; this.z = 1; }
  var P = Camera.prototype;
  P.setMode = function (m) {
    this.mode = m; this.cx = null;
    if (m === 'free') { this.zoom = Math.max(1, this.zoom); this.panX = this.panY = 0.5; }
  };
  P.setZoom = function (z) { this.zoom = Math.max(1, Math.min(4, z)); };
  P.pan = function (dx, dy) { this.panX = Math.max(0, Math.min(1, this.panX + dx)); this.panY = Math.max(0, Math.min(1, this.panY + dy)); };
  P.snap = function () { this.cx = null; };

  /* -> {x, y, w, h} of the source canvas to show. dt = seconds of real time since the last frame */
  P.view = function (g, dt) {
    var W = g.screenWidth, H = g.screenHeight, z = 1, cx = W / 2, cy = H / 2, m = this.mode;
    if (m === 'follow') { z = 1.6; cx = g.birdX + W * 0.14; cy = g.birdY; }
    else if (m === 'zoom') { z = this.zoom; cx = g.birdX + W * 0.08 / z; cy = g.birdY; }
    else if (m === 'free') { z = this.zoom; cx = this.panX * W; cy = this.panY * H; }
    else if (m === 'cinematic') {
      var next = null;
      for (var i = 0; i < g.pipes.length; i++) { var p = g.pipes[i]; if (p.x + p.width > g.birdX && (!next || p.x < next.x)) next = p; }
      var near = next ? Math.max(0, 1 - Math.max(0, next.x - g.birdX) / (W * 0.55)) : 0;
      z = g.gameState === 'PLAYING' ? 1.2 + 0.4 * near : 1.9;
      cx = g.birdX + W * (g.gameState === 'PLAYING' ? 0.2 : 0);
      cy = next && g.gameState === 'PLAYING' ? (g.birdY + next.getCurrentTopPipeY() + g.pipeGap / 2) / 2 : g.birdY;
    }
    var glide = m === 'cinematic' || m === 'follow';
    if (glide && this.cx !== null) {
      var k = 1 - Math.exp(-Math.max(0, dt) * (m === 'cinematic' ? 3 : 9));
      cx = this.cx + (cx - this.cx) * k; cy = this.cy + (cy - this.cy) * k; z = this.z + (z - this.z) * k;
    }
    this.cx = cx; this.cy = cy; this.z = z;
    var w = W / z, h = H / z;
    return { x: Math.max(0, Math.min(W - w, cx - w / 2)), y: Math.max(0, Math.min(H - h, cy - h / 2)), w: w, h: h, z: z };
  };

  /* draw the engine's frame into ctx at (dx, dy, dw, dh), keeping the aspect ratio */
  P.render = function (ctx, engine, dw, dh, dt) {
    var g = engine.g, v = this.view(g, dt), k = Math.min(dw / v.w, dh / v.h), w = v.w * k, h = v.h * k, x = (dw - w) / 2, y = (dh - h) / 2;
    ctx.fillStyle = '#05070d'; ctx.fillRect(0, 0, dw, dh);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(engine.canvas, v.x, v.y, v.w, v.h, x, y, w, h);
    if (this.mode === 'cinematic') { ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h * 0.055); ctx.fillRect(x, y + h * 0.945, w, h * 0.055); }
    if (this.mode !== 'standard' && g.S.showScore && g.gameState !== 'PANEL_SLIDING') {     // the score may be cropped away: show it again
      var size = Math.round(h * 0.07);
      ctx.save(); ctx.font = size + 'px FlappyFont, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineWidth = size / 6; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff';
      ctx.strokeText(String(g.score), x + w / 2, y + h * 0.04); ctx.fillText(String(g.score), x + w / 2, y + h * 0.04); ctx.restore();
    }
    return { x: x, y: y, w: w, h: h, view: v };
  };

  R.Camera = Camera;
  R.CAMERA_MODES = MODES;
})(window.FB);
