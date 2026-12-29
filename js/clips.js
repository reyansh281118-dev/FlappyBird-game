/*
 * clips.js - web-port addition: REPLAY CLIPS.
 * Every round of the main game is recorded from the canvas (MediaRecorder, no sound) and kept in memory. After a crash
 * the game-over screen can save the clip as a video file, or open the phone's share sheet with it.
 * The buttons and menus are page elements, so they are not in the video: only the game is.
 * Kept: the clip of the round you just played, and the highest-scoring clip of this visit (lost when you close the page).
 * Needs a browser with MediaRecorder + canvas.captureStream (Chrome, Edge, Firefox, Android, Safari 14.5+).
 * Off with Settings > Screen > Replay clips. A round longer than 90 s keeps only its last part.
 */
(function (FB) {
  'use strict';
  var P = FB.Game.prototype, baseStep = P.step, baseOver = P.gameOver, baseReset = P.resetGame;
  var TAIL_MS = 700, MAX_MS = 90000, TYPES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  var cur = null, lastClip = null, bestClip = null, pickedType;
  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }
  function mime() {
    if (pickedType !== undefined) return pickedType;
    pickedType = '';
    try {
      if (window.MediaRecorder && HTMLCanvasElement.prototype.captureStream) {
        for (var i = 0; i < TYPES.length; i++) if (MediaRecorder.isTypeSupported(TYPES[i])) { pickedType = TYPES[i]; break; }
      }
    } catch (e) { pickedType = ''; }
    return pickedType;
  }
  function enabled() { return !!mime() && FB.Settings.values.clips !== false; }

  function start(g) {
    var type = mime();
    try {
      var stream = g.canvas.captureStream(30), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2500000 }), chunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      cur = { rec: rec, chunks: chunks, type: type, t0: Date.now(), stream: stream, discard: false, onDone: null };
      rec.onstop = function () {
        var c = cur_for(rec); stream.getTracks().forEach(function (t) { t.stop(); });
        if (c && !c.discard && chunks.length) c.onDone && c.onDone(new Blob(chunks, { type: type.split(';')[0] }));
      };
      rec.start(500);
    } catch (e) { cur = null; }
  }
  var all = [];
  function cur_for(rec) { for (var i = 0; i < all.length; i++) if (all[i].rec === rec) return all[i]; return null; }
  function begin(g) { lastClip = null; start(g); if (cur) all.push(cur); }
  function stopCur(discard, onDone) {
    var c = cur; cur = null; if (!c) return;
    c.discard = !!discard; c.onDone = onDone || null;
    try { if (c.rec.state !== 'inactive') c.rec.stop(); } catch (e) { /* ignore */ }
    setTimeout(function () { var i = all.indexOf(c); if (i >= 0) all.splice(i, 1); }, 4000);
  }

  P.resetGame = function () { if (cur) stopCur(true); return baseReset.apply(this, arguments); };
  P.step = function (dt) {
    baseStep.call(this, dt);
    if (!isMain(this) || !this.S) return;
    if (this.gameState === 'PLAYING') {
      if (!cur && enabled() && !(FB.Bot && FB.Bot.on)) begin(this);
      else if (cur && Date.now() - cur.t0 > MAX_MS) { stopCur(true); if (enabled()) begin(this); }   // keep only the last part of very long rounds
    }
  };
  P.gameOver = function () {
    var was = this.gameState === 'PLAYING', self = this;
    baseOver.apply(this, arguments);
    if (!was || !isMain(this) || !cur) return;
    var score = Math.floor(this.score), c = cur;
    setTimeout(function () {                                       // let the crash play out for a moment
      if (cur !== c) return;
      stopCur(false, function (blob) {
        var clip = { blob: blob, score: score, type: c.type, at: Date.now() };
        lastClip = clip; if (!bestClip || score >= bestClip.score) bestClip = clip;
      });
    }, TAIL_MS);
  };

  function ext(type) { return /mp4/.test(type) ? 'mp4' : 'webm'; }
  FB.Clips = {
    types: TYPES,                                     // also used by the replay video export
    supported: function () { return !!mime(); },
    enabled: enabled,
    ready: function () { return !!lastClip; },
    last: function () { return lastClip; },
    best: function () { return bestClip; },
    /* share sheet with the file when the browser can, otherwise download it */
    save: function (clip) {
      clip = clip || lastClip; if (!clip) return Promise.resolve('none');
      var name = clip.name || 'flappy-clip-' + clip.score + '.' + ext(clip.type);
      try {
        var f = new File([clip.blob], name, { type: clip.blob.type });
        if (navigator.canShare && navigator.canShare({ files: [f] }) && navigator.share) {
          return navigator.share({ files: [f], text: clip.text || 'My Flappy Bird run: ' + clip.score }).then(function () { return 'shared'; }, function (e) { return e && e.name === 'AbortError' ? 'cancelled' : download(clip.blob, name); });
        }
      } catch (e) { /* fall through to download */ }
      return Promise.resolve(download(clip.blob, name));
    }
  };
  function download(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return 'saved';
  }
})(window.FB);
