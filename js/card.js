/*
 * card.js - web-port addition: a score card picture (PNG) you can share or save from the game-over screen.
 * Drawn on a canvas from your real score, world, best and level. Nothing is uploaded anywhere.
 */
(function (FB) {
  'use strict';
  var W = 480, H = 640;
  function make(g) {
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H; var c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    var sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#4EC0CA'); sky.addColorStop(1, '#9BE3EA'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.fillStyle = '#DED895'; c.fillRect(0, H - 90, W, 90); c.fillStyle = '#73BF2E'; c.fillRect(0, H - 100, W, 14);
    c.fillStyle = '#73BF2E'; c.fillRect(34, 0, 70, 120); c.fillRect(24, 100, 90, 24); c.fillRect(W - 110, H - 330, 70, 240); c.fillRect(W - 120, H - 340, 90, 24);
    function txt(t, x, y, size, col, align) { c.font = size + 'px FlappyFont, sans-serif'; c.textAlign = align || 'center'; c.textBaseline = 'middle'; c.fillStyle = '#543847'; c.fillText(t, x + 3, y + 3); c.fillStyle = col; c.fillText(t, x, y); }
    var mode = FB.Modes.byId(g.S.modeId || 'classic').name, sc = Math.floor(g.score), best = Math.max(sc, Math.floor(g.highScore || 0));
    txt('FLAPPY BIRD', W / 2, 54, 34, '#FFFFFF');
    txt(mode.toUpperCase(), W / 2, 100, 18, '#FFD23F');
    var bm = g.birdBitmaps && g.birdBitmaps[1];
    if (bm) { var sc4 = 4.2; c.drawImage(bm, W / 2 - bm.width * sc4 / 2, 150, bm.width * sc4, bm.height * sc4); }
    txt(String(sc), W / 2, 330, 96, '#FFFFFF');
    txt('SCORE', W / 2, 392, 20, '#FFFFFF');
    txt('BEST ' + best + (g.isNewBest ? '  NEW!' : ''), W / 2, 440, 26, g.isNewBest ? '#FFD23F' : '#FFFFFF');
    try { txt('LEVEL ' + FB.Progress.levelInfo().level, W / 2, 486, 20, '#FFFFFF'); } catch (e) { /* ignore */ }
    var d = new Date(); txt(d.toDateString().toUpperCase(), W / 2, H - 40, 14, '#543847');
    return cv;
  }
  function blob(g) { return new Promise(function (res) { make(g).toBlob(function (b) { res(b); }, 'image/png'); }); }
  FB.Card = {
    make: make,
    save: function (g) {
      return blob(g).then(function (b) {
        var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'flappy-score-' + Math.floor(g.score) + '.png';
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); return 'saved';
      });
    },
    share: function (g, text, link) {
      return blob(g).then(function (b) {
        try {
          var f = new File([b], 'flappy-score.png', { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [f] }) && navigator.share) return navigator.share({ files: [f], text: link ? text + ' ' + link : text }).then(function () { return 'shared'; }, function () { return 'cancelled'; });
        } catch (e) { /* fall through */ }
        return FB.Android.share(text, link);
      });
    }
  };
})(window.FB);
