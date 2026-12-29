/*
 * environment.js - web-port addition: environment system.
 *   Time of day  : Default / Day / Sunset / Night / Cycle (smooth day -> sunset -> night -> sunset)
 *   Weather      : Rain, Snow, Storm (rain + lightning) with amount and wind slant
 *   Backdrops    : colour themes for the sky and skyline (Desert, Arctic, Forest, Candy, Mono)
 * Day and night are the original atlas backgrounds; sunset and themes are colour blends drawn over them.
 */
(function (FB) {
  'use strict';
  var P = FB.Game.prototype;
  var base = { loadSettings: P.loadSettings, drawBackground: P.drawBackground, drawScreenEffects: P.drawScreenEffects, step: P.step, resetGame: P.resetGame };
  var THEMES = [null, ['color', '#e0a23c'], ['color', '#5fc4f0'], ['color', '#3fa34d'], ['color', '#ff6fb1'], ['saturation', '#808080']];

  P.loadSettings = function () {
    base.loadSettings.call(this);
    var s = this.S;
    this.sunsetFixed = false; this.sunriseFixed = false;
    if (this.envOverride) { s.envTime = this.envOverride.time; s.weather = this.envOverride.weather; }
    switch (s.envTime) {
      case 1: s.dynamicDayNight = false; s.background = 0; break;
      case 2: s.dynamicDayNight = false; s.background = 0; this.sunsetFixed = true; break;
      case 3: s.dynamicDayNight = false; s.background = 1; break;
      case 5: s.dynamicDayNight = false; s.background = 0; this.sunriseFixed = true; break;
      case 4: s.dynamicDayNight = true; break;
      default: break;
    }
    var forced = this.skinOverride != null;
    FB.Skins.apply(s, forced ? this.skinOverride : s.skin, forced);
  };

  /* sunset glow + backdrop theme go over the sky only (pipes and ground are drawn afterwards) */
  P.drawBackground = function () {
    base.drawBackground.call(this);
    var s = this.S, ctx = this.ctx, W = this.screenWidth, H = this.screenHeight, f = 0;
    if (this.sunsetFixed) f = 1;
    else if (s.dynamicDayNight && s.envTime === 4) {
      var n = (1 - Math.cos(this.dayNightCycleProgress * 2 * Math.PI)) / 2;
      f = 1 - Math.abs(2 * n - 1);
    }
    if (f > 0.01) {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgb(255,130,120)'); g.addColorStop(0.55, 'rgb(255,185,120)'); g.addColorStop(1, 'rgb(255,215,150)');
      ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = Math.min(1, f) * 0.75; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    if (this.sunriseFixed) {
      var gr = ctx.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, 'rgb(150,170,255)'); gr.addColorStop(0.5, 'rgb(255,170,200)'); gr.addColorStop(1, 'rgb(255,225,160)');
      ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.7; ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    var th = THEMES[s.backdrop];
    if (th && s.backdropStrength > 0) {
      ctx.save(); ctx.globalCompositeOperation = th[0]; ctx.globalAlpha = Math.min(1, s.backdropStrength / 100); ctx.fillStyle = th[1]; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
  };

  /* ---------------------------------------------------------- weather */
  /* Rain and snow are two seamless textures (assets/images/weather_*.png) scrolled in 1-3 layers: no particles. */
  var LAYERS = {
    rain: [{ k: 1.0, vy: 1000, a: 0.8 }, { k: 0.72, vy: 760, a: 0.5 }, { k: 1.35, vy: 1400, a: 0.9 }],
    snow: [{ k: 1.0, vy: 75, a: 0.95 }, { k: 0.65, vy: 48, a: 0.65 }, { k: 1.6, vy: 120, a: 1.0 }]
  };
  function layerCount(amount) { return amount < 0.6 ? 1 : amount < 1.4 ? 2 : 3; }

  function seedClouds(g) {
    var s = g.S, W = g.screenWidth, H = g.screenHeight;
    g.wx = []; for (var c = 0; c < 7; c++) g.wx.push({ x: Math.random() * W, y: (0.06 + Math.random() * 0.5) * H, z: 0.6 + Math.random() * 0.8 });
    g.wxKey = [s.weather, W, H].join();
  }

  P.step = function (dt) {
    base.step.call(this, dt);
    var s = this.S;
    if (!s || !s.weather || this.isPaused) return;
    var sc = this.scale || 1, W = this.screenWidth, H = this.screenHeight, wind = (s.weatherWind || 0) / 100;
    this.wxT = (this.wxT || 0) + dt;
    if (s.weather === 4) {
      var key = [4, W, H].join();
      if (!this.wx || this.wxKey !== key) seedClouds(this);
      for (var q = 0; q < this.wx.length; q++) { var c = this.wx[q]; c.x += (12 + wind * 30) * sc * c.z * dt; if (c.x > W + 120 * sc) c.x = -120 * sc; }
      return;
    }
    this.wx = this.wx && this.wx.off ? this.wx : { off: [[0, 0], [0, 0], [0, 0]] };
    var rain = s.weather === 1 || s.weather === 3, set = rain ? LAYERS.rain : LAYERS.snow, o = this.wx.off;
    for (var i = 0; i < 3; i++) {
      var L = set[i], ts = 256 * L.k * sc;
      o[i][1] = (o[i][1] + L.vy * sc * dt) % ts;
      var dx = rain ? (wind * 320 + (s.weather === 3 ? -120 : 0)) * sc * L.k * dt : (wind * 120 * sc + Math.sin(this.wxT * 1.1 + i) * 24 * sc) * dt;
      o[i][0] = ((o[i][0] + dx) % ts + ts) % ts;
    }
    if (s.weather === 3 && !s.reduceMotion) {
      this.lightNext = (this.lightNext == null ? 3 + Math.random() * 4 : this.lightNext) - dt;
      if (this.lightNext <= 0) { this.lightT = 0.35; this.lightNext = 4 + Math.random() * 6; }
    }
    if (this.lightT > 0) this.lightT -= dt;
  };

  P.drawScreenEffects = function () {
    base.drawScreenEffects.call(this);
    var s = this.S, ctx = this.ctx;
    if (!s.weather || !this.wx) return;
    var sc = this.scale || 1, W = this.screenWidth, H = this.screenHeight, i, p;
    ctx.save();
    if (s.weather === 4) {
      var arr = this.wx;
      ctx.fillStyle = 'rgba(110,120,135,0.26)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(240,244,250,0.78)';
      for (i = 0; i < arr.length; i++) {
        p = arr[i]; var cw = 90 * sc * p.z, chh = 26 * sc * p.z;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, cw * 0.5, chh * 0.5, 0, 0, 6.3); ctx.ellipse(p.x - cw * 0.3, p.y + chh * 0.15, cw * 0.32, chh * 0.4, 0, 0, 6.3); ctx.ellipse(p.x + cw * 0.28, p.y + chh * 0.1, cw * 0.34, chh * 0.42, 0, 0, 6.3); ctx.fill();
      }
      ctx.restore(); return;
    }
    var o = this.wx.off, u = FB.Assets.u;
    if (!o || !u) { ctx.restore(); return; }
    var rain = s.weather === 1 || s.weather === 3, set = rain ? LAYERS.rain : LAYERS.snow, tex = rain ? u.weatherRain : u.weatherSnow;
    var n = layerCount(s.weatherAmount) + (s.weather === 3 && layerCount(s.weatherAmount) < 3 ? 1 : 0), boost = Math.min(1, 0.5 + s.weatherAmount * 0.5);
    if (rain) { ctx.fillStyle = 'rgba(40,50,80,' + (s.weather === 3 ? 0.28 : 0.12) + ')'; ctx.fillRect(0, 0, W, H); }
    ctx.imageSmoothingEnabled = true;
    for (i = 0; i < Math.min(3, n); i++) {
      var L = set[i], ts = 256 * L.k * sc;
      ctx.globalAlpha = Math.min(1, L.a * boost);
      var tw = Math.max(8, Math.round(ts)), cache = this.wxTiles || (this.wxTiles = {}), ck = (rain ? 'r' : 's') + i + ':' + tw, tile = cache[ck];
      if (!tile) {                                   // pre-scaled once, so every frame is plain 1:1 copies
        for (var kk in cache) if (kk.charAt(0) === ck.charAt(0) && kk.charAt(1) === ck.charAt(1)) delete cache[kk];
        tile = cache[ck] = document.createElement('canvas'); tile.width = tile.height = tw;
        var tc = tile.getContext('2d'); tc.imageSmoothingEnabled = true; tc.drawImage(tex, 0, 0, tw, tw);
      }
      var sx = Math.round(o[i][0]) % tw, sy = Math.round(o[i][1]) % tw;
      for (var y = sy - tw; y < H; y += tw) for (var x = sx - tw; x < W; x += tw) ctx.drawImage(tile, x, y);
    }
    ctx.globalAlpha = 1;
    if (this.lightT > 0) { ctx.globalAlpha = Math.min(1, this.lightT / 0.35) * 0.7; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  };
})(window.FB);
