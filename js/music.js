/*
 * music.js - web-port addition: a short looping tune generated with Web Audio (no audio file).
 * Square-wave lead + triangle bass in C major pentatonic, 8 bars at 112 bpm. Plays when sound and music are on,
 * quieter while paused or in Settings, silent when the page is hidden.
 */
(function (FB) {
  'use strict';
  // 0 = rest, numbers are semitones above C4
  var LEAD = [
    [7, 0, 9, 0, 12, 0, 9, 7], [4, 0, 7, 0, 9, 7, 4, 0], [7, 0, 9, 0, 12, 0, 14, 12], [9, 0, 7, 0, 4, 0, 0, 0],
    [12, 0, 14, 0, 16, 0, 14, 12], [9, 0, 12, 0, 14, 12, 9, 0], [7, 0, 9, 7, 4, 0, 2, 4], [0, 0, 4, 0, 7, 0, 0, 0]
  ];
  var BASS_BAR = [[-12, -5], [-8, -1], [-12, -5], [-10, -3], [-5, 2], [-3, 4], [-7, 0], [-12, -5]];
  /* four tunes: the world decides which one plays */
  var TUNES = {
    classic: { bpm: 112, lead: LEAD, bass: BASS_BAR, wave: 'square' },
    fast: { bpm: 144, lead: LEAD, bass: BASS_BAR, wave: 'square' },
    calm: { bpm: 84, wave: 'triangle', bass: BASS_BAR,
      lead: [[12, 0, 0, 0, 9, 0, 0, 0], [7, 0, 0, 0, 9, 0, 0, 0], [12, 0, 0, 0, 14, 0, 12, 0], [9, 0, 0, 0, 7, 0, 0, 0],
             [4, 0, 0, 0, 7, 0, 0, 0], [9, 0, 0, 0, 12, 0, 0, 0], [7, 0, 9, 0, 7, 0, 4, 0], [2, 0, 0, 0, 0, 0, 0, 0]] },
    dark: { bpm: 108, wave: 'sawtooth', bass: [[-15, -8], [-19, -12], [-15, -8], [-20, -13], [-15, -8], [-19, -12], [-17, -10], [-20, -13]],
      lead: [[9, 0, 12, 0, 9, 0, 7, 0], [5, 0, 9, 0, 12, 0, 9, 0], [9, 0, 12, 0, 14, 12, 9, 0], [4, 0, 7, 0, 4, 0, 0, 0],
             [9, 0, 12, 0, 16, 0, 14, 12], [12, 0, 9, 0, 7, 0, 4, 0], [5, 0, 7, 9, 7, 0, 5, 0], [4, 0, 0, 0, 9, 0, 0, 0]] }
  };

  function hz(semi) { return 261.63 * Math.pow(2, semi / 12); }
  var M = { master: null, timer: null, next: 0, step: 0, playing: false, vol: 0, tune: 'classic', want: 'classic' };

  function note(ctx, when, freq, dur, type, vol, dest) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(vol, when + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(dest); o.start(when); o.stop(when + dur + 0.02);
  }
  function schedule() {
    var ctx = FB.Audio.ctx; if (!ctx || !M.playing) return;
    while (M.next < ctx.currentTime + 0.35) {
      var T = TUNES[M.tune], STEP = 60 / T.bpm / 2, bar = Math.floor(M.step / 8) % 8, i = M.step % 8, n = T.lead[bar][i];
      if (n) note(ctx, M.next, hz(n), STEP * 1.6, T.wave, T.wave === 'sawtooth' ? 0.22 : 0.35, M.master);
      if (i % 4 === 0) note(ctx, M.next, hz(T.bass[bar][i / 4]), STEP * 3.4, 'triangle', 0.7, M.master);
      if (i % 2 === 1) note(ctx, M.next, 9000, 0.03, 'square', 0.03, M.master);
      M.next += STEP; M.step = (M.step + 1) % 64;
    }
  }
  function start() {
    var ctx = FB.Audio.ctx; if (!ctx || M.playing) return;
    M.master = ctx.createGain(); M.master.gain.value = 0; M.master.connect(ctx.destination);
    M.vol = -1; M.tune = M.want; M.playing = true; M.next = ctx.currentTime + 0.05; M.step = 0; schedule(); M.timer = setInterval(schedule, 120);
  }
  function stop() {
    if (!M.playing) return;
    M.playing = false; clearInterval(M.timer);
    var m = M.master, ctx = FB.Audio.ctx;
    try { m.gain.setTargetAtTime(0, ctx.currentTime, 0.05); } catch (e) { /* ignore */ }
    setTimeout(function () { try { m.disconnect(); } catch (e) { /* ignore */ } }, 400);
  }
  FB.Music = {
    /* called every frame by the menu: want = {on, volume 0..1} */
    sync: function (on, volume, tune) {
      if (tune && TUNES[tune]) { M.want = tune; if (M.playing && M.tune !== tune) { stop(); M.playing = false; on = false; } }
      var ctx = FB.Audio && FB.Audio.ctx;
      if (!ctx || !FB.Audio.unlocked || document.hidden) on = false;
      if (on && !M.playing) start(); else if (!on && M.playing) stop();
      if (M.playing && Math.abs(volume - M.vol) > 0.005) { M.vol = volume; M.master.gain.setTargetAtTime(volume * 0.22, ctx.currentTime, 0.08); }
    },
    isPlaying: function () { return M.playing; },
    tune: function () { return M.tune; },
    tuneFor: function (mode, home) {
      if (home) return 'calm';
      if (/^(nightmare|boss|reverse)$/.test(mode)) return 'dark';
      if (/^(speed|survival|timeattack|precision|hard)$/.test(mode)) return 'fast';
      if (/^(sea|ice|float|zen)$/.test(mode)) return 'calm';
      return 'classic';
    }
  };
})(window.FB);
