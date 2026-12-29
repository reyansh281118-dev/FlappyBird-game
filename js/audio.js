/*
 * audio.js
 * Port of GameView.loadSounds()/playSound() (SoundPool + R.raw.*.ogg).
 * The original .ogg files are decoded with the Web Audio API. A few browsers (older Safari)
 * cannot decode Ogg Vorbis; for those the .mp3 conversion of the same recording is used.
 * Browsers keep audio locked until the first user gesture, so unlock() is called from input.
 */
(function (FB) {
  'use strict';

  var NAMES = ['wing', 'point', 'hit', 'die', 'swooshing'];

  function dataUriToArrayBuffer(uri) {
    var b64 = uri.slice(uri.indexOf(',') + 1);
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function fetchBytes(path) {
    if (FB.Assets.usingEmbedded && FB.EMBEDDED_ASSETS[path]) {
      return Promise.resolve(dataUriToArrayBuffer(FB.EMBEDDED_ASSETS[path]));
    }
    return fetch('assets/' + path).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + path);
      return r.arrayBuffer();
    });
  }

  var Audio = {
    ctx: null,
    buffers: {},
    available: false,
    unlocked: false,
    hostResumed: true,
    failed: [],

    init: function () {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return Promise.resolve();
      try { this.ctx = new AC(); } catch (e) { return Promise.resolve(); }
      this.available = true;
      var self = this;
      return Promise.all(NAMES.map(function (n) { return self._load(n); }));
    },

    _decode: function (bytes) {
      var ctx = this.ctx;
      return new Promise(function (resolve, reject) {
        // callback form works in every browser that has Web Audio; promise form is not universal
        var p = ctx.decodeAudioData(bytes, resolve, reject);
        if (p && typeof p.catch === 'function') p.catch(reject);
      });
    },

    _load: function (name) {
      var self = this;
      return fetchBytes('sounds/' + name + '.ogg')
        .then(function (bytes) { return self._decode(bytes); })
        .catch(function () {
          // Ogg Vorbis not supported by this browser -> same sound as .mp3
          return fetchBytes('sounds/' + name + '.mp3').then(function (bytes) { return self._decode(bytes); });
        })
        .then(function (buffer) { self.buffers[name] = buffer; })
        .catch(function (err) {
          self.failed.push(name);
          if (window.console) console.warn('Sound "' + name + '" could not be loaded:', err && err.message || err);
        });
    },

    /* Must be called from a user gesture (pointerdown/keydown/touchend). */
    unlock: function () {
      if (!this.ctx) return;
      var ctx = this.ctx, self = this;
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        var p = ctx.resume();
        if (p && p.then) p.then(function () { self.unlocked = ctx.state === 'running'; }, function () {});
      } else {
        this.unlocked = true;
      }
      // iOS Safari needs a (silent) buffer started inside the gesture
      try {
        var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
        s.buffer = b; s.connect(ctx.destination); s.start(0);
      } catch (e) { /* ignore */ }
    },

    /* playSound(): SoundPool.play(soundId, volume, volume, 0, 0, 1) */
    play: function (name, volume, to) {          // to: another destination node (the replay video export records through one)
      if (!this.available || !this.hostResumed) return false;
      var buffer = this.buffers[name];
      if (!buffer || volume <= 0) return false;
      var ctx = this.ctx;
      if (ctx.state !== 'running') return false;
      var src = ctx.createBufferSource();
      src.buffer = buffer;
      var rate = FB.Settings && FB.Settings.values.soundPitch;
      if (rate > 0 && src.playbackRate) src.playbackRate.value = Math.max(0.25, Math.min(4, rate));
      var gain = ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1, volume));
      src.connect(gain);
      gain.connect(to || ctx.destination);
      src.start(0);
      this.lastPlayed = name;
      this.playCount = (this.playCount || 0) + 1;
      return true;
    }
  };

  FB.Audio = Audio;
})(window.FB);
