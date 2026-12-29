/*
 * assets.js
 * Port of GameView.extractBitmapsFromAtlas(): decodes atlas.png / pipe-green.png / bird and
 * number sprites from the original project and cuts the atlas sprites out of it at the exact
 * integer offsets the Java code computes with (int)(coordinate * 1024).
 *
 * Also contains the two pixel filters the Android game applies through ColorFilters:
 *   - SettingsActivity.pipeTintMatrix()  (coloured pipes)
 *   - ColorMatrix.setRotate(2, degrees)  (bird hue / rainbow bird)
 */
(function (FB) {
  'use strict';

  var C = FB.C;

  /* ---------------------------------------------------------------- sources */
  var useEmbedded = window.location.protocol === 'file:' && !!FB.EMBEDDED_ASSETS;

  function assetUrl(path) {
    if (useEmbedded && FB.EMBEDDED_ASSETS[path]) return FB.EMBEDDED_ASSETS[path];
    return 'assets/' + path;
  }

  function loadImage(path) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('Missing image: ' + path)); };
      img.src = assetUrl(path);
    });
  }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
    return c;
  }

  function ctx2d(canvas, readback) {
    var ctx = canvas.getContext('2d', readback ? { willReadFrequently: true } : undefined);
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }

  /* Bitmap.createBitmap(source, x, y, w, h) */
  function crop(img, x, y, w, h) {
    var c = makeCanvas(w, h);
    ctx2d(c, true).drawImage(img, x, y, w, h, 0, 0, w, h);
    return c;
  }

  /* extractOptional(): null when the rectangle falls outside the atlas. */
  function cropOptional(img, x, y, w, h) {
    if (x + w > img.width || y + h > img.height) return null;
    return crop(img, x, y, w, h);
  }

  /* Bitmap.createScaledBitmap(source, w, h, filter=false): nearest neighbour, int size >= 1. */
  function scaleTo(src, width, height) {
    if (!src) return null;
    var w = Math.max(1, Math.trunc(width)), h = Math.max(1, Math.trunc(height));
    var c = makeCanvas(w, h);
    var ctx = ctx2d(c, true);
    ctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, w, h);
    return c;
  }
  function scaleBy(src, factor) {
    return src ? scaleTo(src, src.width * factor, src.height * factor) : null;
  }

  function flipVertical(src) {
    var c = makeCanvas(src.width, src.height);
    var ctx = ctx2d(c, true);
    ctx.translate(0, src.height);
    ctx.scale(1, -1);
    ctx.drawImage(src, 0, 0);
    return c;
  }

  /* --------------------------------------------------------- colour filters */
  function mapPixels(src, fn) {
    var c = makeCanvas(src.width, src.height);
    var ctx = ctx2d(c, true);
    ctx.drawImage(src, 0, 0);
    var img = ctx.getImageData(0, 0, c.width, c.height);
    var d = img.data;
    for (var i = 0; i < d.length; i += 4) fn(d, i);
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function clamp255(v) { return v < 0 ? 0 : v > 255 ? 255 : Math.round(v); }

  /* android.graphics.ColorMatrix applied to (unpremultiplied) RGBA, rows = [R', G', B', A']. */
  function applyColorMatrix(src, m) {
    return mapPixels(src, function (d, i) {
      var r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
      d[i] = clamp255(m[0] * r + m[1] * g + m[2] * b + m[3] * a + m[4]);
      d[i + 1] = clamp255(m[5] * r + m[6] * g + m[7] * b + m[8] * a + m[9]);
      d[i + 2] = clamp255(m[10] * r + m[11] * g + m[12] * b + m[13] * a + m[14]);
      d[i + 3] = clamp255(m[15] * r + m[16] * g + m[17] * b + m[18] * a + m[19]);
    });
  }

  function channels(color) { return [(color >> 16) & 0xFF, (color >> 8) & 0xFF, color & 0xFF]; }
  function minus(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function invert3(m) {
    var a = m[0][0], b = m[0][1], c = m[0][2], d = m[1][0], e = m[1][1], f = m[1][2], g = m[2][0], h = m[2][1], i = m[2][2];
    var co0 = e * i - f * h, co1 = f * g - d * i, co2 = d * h - e * g;
    var det = a * co0 + b * co1 + c * co2;
    return [
      [co0 / det, (c * h - b * i) / det, (b * f - c * e) / det],
      [co1 / det, (a * i - c * g) / det, (c * d - a * f) / det],
      [co2 / det, (b * g - a * h) / det, (a * e - b * d) / det]];
  }

  /* SettingsActivity.pipeTintMatrix(light, dark, outline) */
  function pipeTintMatrix(light, dark, outline) {
    var darkFrom = channels(0x558022);
    var along = minus(channels(0xE4FD8B), darkFrom);
    var across = minus(channels(FB.PIPE_OUTLINE), darkFrom);
    var rest = [along[1] * across[2] - along[2] * across[1],
      along[2] * across[0] - along[0] * across[2],
      along[0] * across[1] - along[1] * across[0]];
    var darkTo = channels(dark);
    var alongTo = minus(channels(light), darkTo);
    var acrossTo = minus(channels(outline), darkTo);
    var from = [[along[0], across[0], rest[0]], [along[1], across[1], rest[1]], [along[2], across[2], rest[2]]];
    var inverse = invert3(from);
    var out = new Array(20).fill(0);
    for (var r = 0; r < 3; r++) {
      var to = [alongTo[r], acrossTo[r], 0];
      var offset = darkTo[r];
      for (var c = 0; c < 3; c++) {
        var value = to[0] * inverse[0][c] + to[1] * inverse[1][c] + to[2] * inverse[2][c];
        out[r * 5 + c] = value;
        offset -= value * darkFrom[c];
      }
      out[r * 5 + 4] = offset;
    }
    out[18] = 1;
    return out;
  }

  /* ColorMatrix.setRotate(2, degrees): rotates R/G around the blue axis (GameView.hueFilter). */
  function hueMatrix(degrees) {
    var rad = degrees * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    return [cos, sin, 0, 0, 0, -sin, cos, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
  }

  function tintPipe(pipeGreen, colorIndex) {
    var tint = FB.PIPE_TINTS[colorIndex];
    if (!tint) return pipeGreen;
    return applyColorMatrix(pipeGreen, pipeTintMatrix(tint[0], tint[1], tint[2]));
  }
  function hueRotate(src, degrees) { return applyColorMatrix(src, hueMatrix(degrees)); }

  /* ------------------------------------------------------------------ load */
  var Assets = {
    u: null,           // unscaled bitmaps (canvases)
    ready: false,
    usingEmbedded: useEmbedded,
    url: assetUrl,
    scaleTo: scaleTo, scaleBy: scaleBy, flipVertical: flipVertical, makeCanvas: makeCanvas, ctx2d: ctx2d,
    tintPipe: tintPipe, hueRotate: hueRotate, pipeTintMatrix: pipeTintMatrix,

    load: function () {
      var names = ['atlas.png', 'pipe-green.png', 'settingsbutton.png', 'gears.png', 'weather_rain.png', 'weather_snow.png'];
      var colors = ['yellow', 'blue', 'red'], frames = ['upflap', 'midflap', 'downflap'];
      var species = ['dove', 'duck', 'owl', 'penguin', 'eagle', 'hummingbird', 'parrot', 'crow', 'toucan', 'phoenix', 'flamingo', 'bat'];
      colors = colors.concat(species);                  // web-port addition: extra bird species (indices 3..12)
      colors.forEach(function (c) { frames.forEach(function (f) { names.push(c + 'bird-' + f + '.png'); }); });
      for (var i = 0; i < 10; i++) names.push('number_' + i + '.png');

      var images = {};
      return Promise.all(names.map(function (n) {
        return loadImage('images/' + n).then(function (img) { images[n] = img; });
      })).then(function () {
        var atlas = images['atlas.png'];
        if (atlas.width !== 1024 || atlas.height !== 1024) throw new Error('atlas.png has an unexpected size');
        var loc = function (coord) { return Math.trunc(coord * 1024); }; // GameView.loc()
        var u = {};

        // Exactly the extract(...) calls of GameView.extractBitmapsFromAtlas()
        u.bgDay = crop(atlas, loc(0.0), loc(0.0), 288, 512);
        u.bgNight = crop(atlas, loc(0.28515625), loc(0.0), 288, 512);
        u.land = crop(atlas, loc(0.5703125), loc(0.0), 336, 112);
        u.title = crop(atlas, loc(0.6855469), loc(0.17773438), 178, 48);
        u.copyright = crop(atlas, loc(0.86328125), loc(0.17773438), 126, 14);
        u.buttonScore = crop(atlas, loc(0.8027344), loc(0.22851562), 116, 70);
        u.textReady = crop(atlas, loc(0.5703125), loc(0.11328125), 196, 62);
        u.tutorial = cropOptional(atlas, C.ATLAS_TUTORIAL[0], C.ATLAS_TUTORIAL[1], C.ATLAS_TUTORIAL[2], C.ATLAS_TUTORIAL[3]);
        u.panelNumbers = [];
        var panelDigits = true;
        for (var d = 0; d < 10; d++) {
          var at = C.ATLAS_PANEL_DIGITS[d];
          u.panelNumbers[d] = cropOptional(atlas, at[0], at[1], at[2], at[3]);
          if (!u.panelNumbers[d]) panelDigits = false;
        }
        if (!panelDigits) u.panelNumbers = [];
        u.textGameOver = crop(atlas, loc(0.765625), loc(0.11328125), 204, 54);
        u.scorePanel = crop(atlas, loc(0.0), loc(0.50390625), 238, 126);
        u.buttonPlay = crop(atlas, loc(0.6855469), loc(0.22851562), 116, 70);
        u.medals = [];
        u.medals[C.MEDAL_PLATINUM] = crop(atlas, loc(0.23632812), loc(0.50390625), 48, 48);
        u.medals[C.MEDAL_GOLD] = crop(atlas, loc(0.23632812), loc(0.55078125), 48, 48);
        u.medals[C.MEDAL_SILVER] = crop(atlas, loc(0.21875), loc(0.8847656), 44, 48);
        u.medals[C.MEDAL_BRONZE] = crop(atlas, loc(0.21875), loc(0.9316406), 44, 48);
        u.buttonRate = cropOptional(atlas, C.ATLAS_RATE[0], C.ATLAS_RATE[1], C.ATLAS_RATE[2], C.ATLAS_RATE[3]);
        u.newLabel = cropOptional(atlas, C.ATLAS_NEW[0], C.ATLAS_NEW[1], C.ATLAS_NEW[2], C.ATLAS_NEW[3]);
        u.buttonResume = cropOptional(atlas, C.ATLAS_RESUME[0], C.ATLAS_RESUME[1], C.ATLAS_RESUME[2], C.ATLAS_RESUME[3]);

        function whole(img) { var c = makeCanvas(img.width, img.height); ctx2d(c, true).drawImage(img, 0, 0); return c; }
        u.pipeGreen = whole(images['pipe-green.png']);
        u.birds = colors.map(function (c) { return frames.map(function (f) { return whole(images[c + 'bird-' + f + '.png']); }); });
        u.settings = whole(images['settingsbutton.png']);
        u.numbers = [];
        for (var n = 0; n < 10; n++) u.numbers[n] = whole(images['number_' + n + '.png']);
        u.gears = images['gears.png'];
        u.weatherRain = whole(images['weather_rain.png']); u.weatherSnow = whole(images['weather_snow.png']);

        Assets.u = u;
        Assets.ready = true;
        return Assets;
      });
    }
  };

  FB.Assets = Assets;
})(window.FB);
