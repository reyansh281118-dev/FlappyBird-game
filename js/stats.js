/*
 * stats.js - web-port addition: advanced statistics (totals, personal records, crash causes and the
 * per-round history behind the score graph). Rounds played in practice mode are not counted.
 * Kept in localStorage under flappybird.stats.v1.
 */
(function (FB) {
  'use strict';
  var KEY = 'flappybird.stats.v1', MAX_ROUNDS = 300;
  var P = FB.Game.prototype;
  var baseStep = P.step, baseOver = P.gameOver, baseReset = P.resetGame;

  function fresh() {
    return { games: 0, pipes: 0, flaps: 0, seconds: 0, points: 0, best: 0, bestHard: 0, modes: {}, longest: 0, mostPipes: 0, mostFlaps: 0,
      deaths: { pipe: 0, ground: 0, other: 0 }, rounds: [] };
  }
  function load() {
    try {
      var o = JSON.parse(window.localStorage.getItem(KEY) || 'null'), f = fresh();
      if (!o) return f;
      for (var k in f) if (o[k] !== undefined) f[k] = o[k];
      return f;
    } catch (e) { return fresh(); }
  }
  var st = load();
  function save() { try { window.localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } }
  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }

  P.resetGame = function () { baseReset.apply(this, arguments); this.roundPipes = 0; };

  P.step = function (dt) {
    baseStep.call(this, dt);
    if (this.gameState === 'PLAYING' && isMain(this) && this.pipes) {
      for (var i = 0; i < this.pipes.length; i++) {
        var p = this.pipes[i];
        if (p.isScored && !p._counted) { p._counted = true; this.roundPipes = (this.roundPipes || 0) + 1; if (!this.S.practiceMode) st.pipes++; }
        else if (!p.isScored) p._counted = false;
      }
    }
  };

  P.gameOver = function () {
    var was = this.gameState === 'PLAYING';
    baseOver.apply(this, arguments);
    if (!was || !isMain(this) || this.S.practiceMode) return;
    var secs = Math.max(0, this.clock - this.roundStartClock), cause = this.roundEndCause || '';
    st.games++; st.points += this.score; st.flaps += this.roundFlaps; st.seconds += secs;
    var mid = this.S.worldActive ? this.S.modeId : '';
    if (mid) { st.modes[mid] = Math.max(st.modes[mid] || 0, this.score); }
    else if (this.S.hardMode) { if (this.score > st.bestHard) st.bestHard = this.score; } else if (this.score > st.best) st.best = this.score;
    if (secs > st.longest) st.longest = secs;
    if ((this.roundPipes || 0) > st.mostPipes) st.mostPipes = this.roundPipes;
    if (this.roundFlaps > st.mostFlaps) st.mostFlaps = this.roundFlaps;
    if (/pipe/.test(cause)) st.deaths.pipe++; else if (/ground/.test(cause)) st.deaths.ground++; else st.deaths.other++;
    st.rounds.push({ s: this.score, h: this.S.hardMode ? 1 : 0, m: mid, p: this.roundPipes || 0, f: this.roundFlaps, t: Math.round(secs * 10) / 10, at: Date.now() });
    if (st.rounds.length > MAX_ROUNDS) st.rounds.splice(0, st.rounds.length - MAX_ROUNDS);
    save();
  };

  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });

  FB.Stats = {
    get: function () { return st; },
    average: function () { return st.games ? st.points / st.games : 0; },
    recentAverage: function (n) {
      var r = st.rounds.slice(-n); if (!r.length) return 0;
      return r.reduce(function (a, x) { return a + x.s; }, 0) / r.length;
    },
    reset: function () { st = fresh(); save(); }
  };
})(window.FB);
