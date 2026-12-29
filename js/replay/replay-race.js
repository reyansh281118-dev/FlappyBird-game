/*
 * replay-race.js - race a saved replay. A round starts on the replay's own course (same pipes, same start state)
 * with the replay's bird flying beside you as a see-through ghost, and the replay's score counted next to yours.
 * Opened from the replay viewer only. Nothing is saved from a race (the game's practice mode).
 */
(function (FB) {
  'use strict';
  var R = FB.Replay, P = FB.Game.prototype;
  var base = { reset: P.resetGame, step: P.step, fx: P.drawScreenEffects, over: P.gameOver };
  var race = null;                                        // {rec, t, y: [], scores: [[sec, score]], total, end}
  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }

  function prepare(rec) {
    var T = R.TICK, scores = [[0, 0]];
    rec.events.forEach(function (e) { if (e.k === 'score') scores.push([e.t * T, e.v]); });
    return { rec: rec, t: 0, y: rec.track, step: R.TRACK_TICKS * T, scores: scores, total: rec.meta.score, end: rec.meta.survival * T, name: rec.meta.title || ('replay ' + rec.meta.score) };
  }
  function scoreAt(r, t) {
    var v = 0;
    for (var i = 0; i < r.scores.length; i++) { if (r.scores[i][0] <= t) v = r.scores[i][1]; else break; }
    return t >= r.end ? r.total : v;
  }

  P.resetGame = function () {
    var out = base.reset.apply(this, arguments);
    if (race && isMain(this)) {                           // every round of a race starts on the replay's course
      var rec = race.rec, same = this.screenWidth === rec.setup.w && this.screenHeight === rec.setup.h;
      if (same) R.Snapshots.restore(this, R.clone(rec.setup.start), rec.setup.S);
      else {                                              // another screen: same pipe sequence, laid out for this screen
        this.S = Object.assign({}, rec.setup.S, { autoRestart: false, autopilot: false, holdFlap: false });
        this.mode = rec.setup.start.m ? R.clone(rec.setup.start.m) : this.mode;
        this.applyTuning(); this.spawnPipes(rec.setup.seed);
      }
      this.S.practiceMode = true;
      if (this._gh) this._gh.ghost = null;                 // the replay is the only ghost in a race
      race.t = 0; race.done = false;
    }
    return out;
  };
  P.step = function (dt) {
    base.step.call(this, dt);
    if (race && isMain(this) && this.gameState === 'PLAYING' && !this.isPaused) race.t += dt;
  };
  P.gameOver = function () {
    var was = this.gameState === 'PLAYING';
    base.over.apply(this, arguments);
    if (race && was && isMain(this)) {
      var me = Math.floor(this.score), them = race.total, rs = race.t >= race.end ? them : scoreAt(race, race.t);
      race.done = true;
      race.result = me > them ? 'YOU WIN' : me === them ? 'TIE' : (race.t < race.end ? 'REPLAY AHEAD' : 'REPLAY WINS');
      FB.Menu.toast(race.result + ': you ' + me + ', replay ' + (race.t < race.end ? rs + ' at this point, ' + them + ' in total' : them));
    }
  };
  P.drawScreenEffects = function () {
    base.fx.call(this);
    if (!race || !isMain(this)) return;
    if (this.gameState === 'HOME') { race = null; return; }          // leaving to the main menu ends the race
    var ctx = this.ctx, sc = this.scale || 1, size = Math.max(8, Math.round(9 * sc)), top = (this.systemBarTop || 0) + 44 * sc + 2 * (size + 4);
    var bm = this.birdBitmaps && this.birdBitmaps[this.birdFrame], playing = this.gameState === 'PLAYING';
    ctx.save();
    if (bm && (playing || this.gameState === 'WAITING') && race.t < race.end) {
      var idx = race.t / race.step, i = Math.floor(idx), y = race.y;
      var v = i + 1 < y.length ? y[i] + (y[i + 1] - y[i]) * (idx - i) : y[y.length - 1];
      var top0 = this.systemBarTop || 0, py = top0 + (v == null ? 500 : v) / 1000 * (this.groundTopY() - top0);
      ctx.globalAlpha = 0.5;
      try { ctx.filter = 'hue-rotate(200deg) saturate(1.5)'; } catch (e) { /* ignore */ }
      ctx.drawImage(bm, this.birdX - bm.width / 2, (playing ? py : this.birdY) - bm.height / 2, bm.width, bm.height);
      try { ctx.filter = 'none'; } catch (e2) { /* ignore */ }
    }
    ctx.globalAlpha = 1; ctx.font = size + 'px FlappyFont, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    var out = race.t >= race.end && race.end > 0, txt = 'REPLAY ' + scoreAt(race, race.t) + (out ? ' FINAL' : '') + '  YOU ' + Math.floor(this.score) + (race.result ? '  ' + race.result : '');
    ctx.fillStyle = '#543847'; ctx.fillText(txt, 8 * sc + 1.5, top + 1.5); ctx.fillStyle = '#b9a6ff'; ctx.fillText(txt, 8 * sc, top);
    ctx.restore();
  };

  R.Race = {
    active: function () { return !!race; },
    problem: function (rec) {
      var m = window.game, c = R.Validator.compatibility(rec);
      if (c) return c;
      if (rec.setup.level) return 'Racing is not available for custom level replays';
      if (!rec.setup.start || !rec.track || rec.track.length < 2) return 'This replay has no flight path to race';
      if ((m.screenWidth !== rec.setup.w || m.screenHeight !== rec.setup.h) && rec.setup.seed == null) return 'This older replay can only be raced on the screen size it was recorded on';
      return '';
    },
    start: function (rec) {
      var g = window.game;
      if (FB.Achievements.abandon) FB.Achievements.abandon();
      race = prepare(rec);
      g.isPaused = false; g.loadSettings(); g.resetGame();          // resetGame puts the replay's course in place
      g.gameState = 'WAITING'; g.transitionAlpha = 0; g.isFadingOut = false; g.isRestarting = false; g.returningHome = false;
      FB.Menu.toast('Race: tap to start. Nothing is saved');
    },
    stop: function () { race = null; }
  };
})(window.FB);
