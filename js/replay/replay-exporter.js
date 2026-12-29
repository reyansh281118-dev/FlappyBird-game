/*
 * replay-exporter.js - video export. A second engine replays the chosen segment in real time onto its own canvas,
 * which MediaRecorder records (the same browser features clips.js uses; saving and sharing go through FB.Clips).
 * The clips are silent, like clips.js. Recording pauses while the app is hidden or a round is being played.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay;

  function supportedTypes() {
    if (!window.MediaRecorder || !window.HTMLCanvasElement || !HTMLCanvasElement.prototype.captureStream) return [];
    var list = FB.Clips.types.concat(['video/mp4;codecs=avc1']);
    return list.filter(function (t) { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } });
  }
  function label(t) {
    var box = /mp4/.test(t) ? 'MP4' : 'WebM', c = /codecs=([a-z0-9.]+)/i.exec(t);
    return box + (c ? ' (' + c[1].toUpperCase() + ')' : '');
  }

  function outline(ctx, text, x, y, size, color, align) {
    ctx.font = size + 'px FlappyFont, sans-serif'; ctx.textAlign = align; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, size / 5); ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
  }

  function overlays(ctx, W, H, engine, rec, o, stats) {
    var s = Math.max(10, Math.round(H * 0.022)), pad = s * 0.6, t = engine.tick;
    if (o.timestamp) outline(ctx, R.time(t), pad, H - s - pad, s, '#fff', 'left');
    if (o.watermark) outline(ctx, o.watermarkText || 'FLAPPY BIRD REPLAY', W - pad, H - s - pad, s, '#ffd23f', 'right');
    if (o.stats) {
      var passed = 0, flaps = 0, i;
      for (i = 0; i < stats.passes.length; i++) if (stats.passes[i] <= t) passed++;
      for (i = 0; i < stats.flaps.length; i++) if (stats.flaps[i] <= t) flaps++;
      [rec.meta.modeName.toUpperCase(), 'PIPES ' + passed, 'FLAPS ' + flaps].forEach(function (line, k) { outline(ctx, line, pad, pad + k * (s + 4), s, '#fff', 'left'); });
    }
  }

  /* opts: {from, to, height, type, score, timestamp, watermark, stats}. Returns {promise, cancel, state} */
  function start(rec, opts, onProgress) {
    var job = { cancelled: false, paused: false };
    var fail = null;
    job.cancel = function () { job.cancelled = true; };
    job.promise = new Promise(function (resolve, reject) {
      var types = supportedTypes();
      if (!types.length) return reject(new Error('This browser or WebView cannot record video (no MediaRecorder canvas capture). You can still export the replay file.'));
      var type = opts.type || types[0];
      if (types.indexOf(type) < 0) return reject(new Error(label(type) + ' is not supported on this device. Choose ' + types.map(label).join(' or ') + '.'));
      var from = Math.max(0, Math.min(rec.end.tick, Math.round(opts.from || 0))), to = Math.max(0, Math.min(rec.end.tick, Math.round(opts.to == null ? rec.end.tick : opts.to)));
      if (to - from < 30) return reject(new Error('Choose at least half a second'));
      var engine, recorder, stream, chunks = [], raf = 0, timer = 0, tap = null;
      function cleanup() {
        cancelAnimationFrame(raf); clearInterval(timer);
        if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
        if (engine) engine.destroy();
        engine = null;
      }
      fail = function (e) { try { if (recorder && recorder.state !== 'inactive') { recorder.onstop = null; recorder.stop(); } } catch (x) { /* ignore */ } cleanup(); reject(e); };
      try {
        engine = new R.Engine(rec, { overrides: { showScore: !!opts.score, showFps: false, showHitboxes: false } });
        engine.seek(from);
        var A = FB.Audio, soundOn = !!(opts.sound && A && A.available && A.ctx && A.ctx.createMediaStreamDestination);
        if (soundOn) {                                    // game sounds go into the video only, not out of the speaker
          try {
            tap = A.ctx.createMediaStreamDestination();
            var vol = (FB.Settings.values.soundVolume || 80) / 100;
            engine.g.playSound = function (name) { if (!engine.quiet) A.play(name, vol, tap); };
            if (A.ctx.state === 'suspended') A.ctx.resume();
          } catch (e) { tap = null; }
        }
        var src = engine.canvas, H = Math.round((opts.height || 720) / 2) * 2, W = Math.round(H * src.width / src.height / 2) * 2;
        var out = document.createElement('canvas'); out.width = W; out.height = H;
        var ctx = out.getContext('2d', { alpha: false });
        var stats = { passes: rec.events.filter(function (e) { return e.k === 'pass'; }).map(function (e) { return e.t; }), flaps: R.Analytics.flapTicks(rec) };
        var paint = function () {
          engine.draw(); ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
          ctx.drawImage(engine.canvas, 0, 0, W, H); overlays(ctx, W, H, engine, rec, opts, stats);
        };
        paint();
        stream = out.captureStream(30);
        if (tap) tap.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
        recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.min(6e6, Math.round(W * H * 30 * 0.12)) });
        recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        recorder.onerror = function (e) { fail(new Error('Video encoding failed: ' + (e.error && e.error.name || 'unknown error'))); };
        recorder.onstop = function () {
          cleanup();
          if (job.cancelled) return reject(new Error('cancelled'));
          var blob = new Blob(chunks, { type: type.split(';')[0] });
          if (!blob.size) return reject(new Error('The device produced an empty video'));
          resolve({ blob: blob, type: type, sound: !!tap, score: rec.meta.score, width: W, height: H, name: 'flappy-replay-' + rec.meta.score + '-' + rec.id.slice(-4) + (/mp4/.test(type) ? '.mp4' : '.webm') });
        };
        recorder.start(1000);
        var last = 0, acc = 0, tail = 0;
        var frame = function (t) {
          if (!engine) return;
          if (job.cancelled) { if (recorder.state !== 'inactive') recorder.stop(); return; }
          var g = window.game, busy = document.hidden || !!(g && g.gameState === 'PLAYING' && !g.isPaused && !g.replayHidden);
          if (busy !== job.paused) {
            job.paused = busy;
            try { if (busy) recorder.pause(); else recorder.resume(); } catch (e) { /* not supported: keeps recording */ }
            last = 0;
            if (onProgress) onProgress((engine.tick - from) / (to - from), busy);
          }
          raf = requestAnimationFrame(frame);
          if (busy) return;
          var dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t; acc += dt;
          while (acc >= R.TICK && engine.tick < to) { engine.step(); acc -= R.TICK; }
          paint();
          if (onProgress) onProgress((engine.tick - from) / (to - from), false);
          if (engine.tick >= to && (tail += dt) > 0.25 && recorder.state !== 'inactive') recorder.stop();
        };
        raf = requestAnimationFrame(frame);
        /* rAF stops in a hidden app: pause the recorder from a timer as well */
        timer = setInterval(function () { if (document.hidden && recorder.state === 'recording') { try { recorder.pause(); job.paused = true; } catch (e) { /* ignore */ } } }, 500);
      } catch (e) { fail(new Error('Could not start video export: ' + (e && e.message || e))); }
    });
    return job;
  }

  R.Exporter = { types: supportedTypes, label: label, start: start };
})(window.FB);
