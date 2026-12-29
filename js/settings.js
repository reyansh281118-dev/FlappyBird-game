/*
 * settings.js
 * Replaces Android SharedPreferences (PREFS_NAME store used by GameView.loadSettings()).
 * Values are kept in localStorage; if storage is unavailable (private mode, blocked
 * cookies) everything still works in memory for the current page view.
 */
(function (FB) {
  'use strict';

  var SETTINGS_KEY = 'flappybird.settings.v1';
  var HIGH_KEY = 'flappybird.highScore';
  var HISTORY_KEY = 'flappybird.history.v1';

  var memory = {};
  function read(key) {
    try { var v = window.localStorage.getItem(key); return v === null ? (memory[key] || null) : v; }
    catch (e) { return memory[key] || null; }
  }
  function write(key, value) {
    memory[key] = value;
    try { window.localStorage.setItem(key, value); } catch (e) { /* in-memory only */ }
  }

  /* intPref / floatPref / flagPref: wrong-typed stored values fall back to the default. */
  function coerce(def, value) {
    if (typeof def === 'boolean') return typeof value === 'boolean' ? value : def;
    if (typeof def === 'number') return (typeof value === 'number' && isFinite(value)) ? value : def;
    if (typeof def === 'string') return typeof value === 'string' ? value : def;
    return def;
  }

  var Settings = {
    values: Object.assign({}, FB.DEFAULTS),

    load: function () {
      var stored = {};
      try { stored = JSON.parse(read(SETTINGS_KEY) || '{}') || {}; } catch (e) { stored = {}; }
      var out = {};
      Object.keys(FB.DEFAULTS).forEach(function (k) { out[k] = coerce(FB.DEFAULTS[k], stored[k]); });
      this.values = out;
      return out;
    },

    save: function () { write(SETTINGS_KEY, JSON.stringify(this.values)); },

    set: function (key, value) {
      if (!(key in FB.DEFAULTS)) return;
      this.values[key] = coerce(FB.DEFAULTS[key], value);
      this.save();
    },

    reset: function () { this.values = Object.assign({}, FB.DEFAULTS); this.save(); },

    snapshot: function () { return Object.assign({}, this.values); }
  };

  var Store = {
    getHighScore: function () {
      var n = parseInt(read(HIGH_KEY), 10);
      return isFinite(n) && n > 0 ? n : 0;
    },
    setHighScore: function (n) { write(HIGH_KEY, String(Math.max(0, n | 0))); },
    resetHighScore: function () { write(HIGH_KEY, '0'); },

    history: function () {
      try { var h = JSON.parse(read(HISTORY_KEY) || '[]'); return Array.isArray(h) ? h : []; }
      catch (e) { return []; }
    },
    addRound: function (score) {
      var h = this.history();
      h.unshift({ score: score, at: Date.now() });
      write(HISTORY_KEY, JSON.stringify(h.slice(0, 50)));
    },
    clearHistory: function () { write(HISTORY_KEY, '[]'); }
  };

  FB.Settings = Settings;
  FB.Store = Store;
  Settings.load();
})(window.FB);
