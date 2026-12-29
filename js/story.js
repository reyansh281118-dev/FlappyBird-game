/*
 * story.js - web-port addition: JOURNEY, a story mode with 12 levels.
 * Each level uses one of the existing worlds and asks for a score. Three stars per level (the goal, 1.5x, 2x).
 * Level N+1 opens when level N has at least one star. Rewards: 25 coins for the first clear of a level and 15 coins for
 * every new star. Rounds with practice mode, the bot or other assists never count. Saved in "flappybird.story.v1".
 * While a level is running the game shows the goal on screen; going back to the home screen ends the level and puts
 * back the world you had chosen before.
 */
(function (FB) {
  'use strict';
  var KEY = 'flappybird.story.v1', FIRST = 25, PER_STAR = 15;
  var P = FB.Game.prototype, baseOver = P.gameOver, baseReset = P.resetGame, baseStep = P.step, baseFx = P.drawScreenEffects;
  var LEVELS = [
    { mode: 'classic', goal: 5, name: 'First Flight', tip: 'Learn the flap.' },
    { mode: 'classic', goal: 10, name: 'Getting Steady', tip: 'Stay calm between pipes.' },
    { mode: 'zen', goal: 12, name: 'Golden Hour', tip: 'Wide gaps, slow pipes.' },
    { mode: 'float', goal: 12, name: 'Head in the Clouds', tip: 'Low gravity, aim carefully.' },
    { mode: 'ice', goal: 12, name: 'Cold Snap', tip: 'Snow and a floaty bird.' },
    { mode: 'sea', goal: 14, name: 'Down Deep', tip: 'Slow swimming in the dark.' },
    { mode: 'speed', goal: 15, name: 'Need for Speed', tip: 'Short, quick flaps.' },
    { mode: 'wind', goal: 12, name: 'Canyon Gusts', tip: 'Correct early against the wind.' },
    { mode: 'precision', goal: 10, name: 'Thread the Needle', tip: 'Narrow gaps, heavier bird.' },
    { mode: 'reverse', goal: 10, name: 'Upside Down', tip: 'Gravity flips. Watch the warning.' },
    { mode: 'survival', goal: 20, name: 'Hold On', tip: 'Every stage is harder.' },
    { mode: 'boss', goal: 25, name: 'The Final Boss', tip: 'Moving pipes. Four phases.' }
  ];
  LEVELS.forEach(function (l, i) { l.id = i + 1; l.stars = [l.goal, Math.ceil(l.goal * 1.5), l.goal * 2]; });

  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }
  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object') return { stars: o.stars || {}, best: o.best || {} }; } catch (e) { /* fresh */ }
    return { stars: {}, best: {} };
  }
  var st = load(), run = null, result = null;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } }
  function byId(id) { return LEVELS[id - 1] || null; }
  function starsFor(l, score) { return score >= l.stars[2] ? 3 : score >= l.stars[1] ? 2 : score >= l.stars[0] ? 1 : 0; }

  function end() {
    if (!run) return;
    var prev = run.prev; run = null; result = null;
    if (prev) { FB.Modes.select(prev); if (FB.Menu && FB.Menu.applyToGame) FB.Menu.applyToGame(); }
  }

  P.resetGame = function () { result = null; return baseReset.apply(this, arguments); };
  P.step = function (dt) {
    baseStep.call(this, dt);
    if (!run || !isMain(this)) return;
    if (this.gameState !== 'HOME') run.started = true;
    else if (run.started) end();                                   // back on the home screen: the level is over
  };

  P.gameOver = function () {
    var was = this.gameState === 'PLAYING';
    baseOver.apply(this, arguments);
    if (!was || !run || !isMain(this) || this.S.modeId !== run.level.mode) return;
    var l = run.level, score = Math.floor(this.score), cheat = this.S.practiceMode || (FB.Bot && FB.Bot.on);
    var stars = starsFor(l, score), old = st.stars[l.id] || 0, coins = 0, fresh = Math.max(0, stars - old);
    result = { level: l, score: score, stars: stars, passed: stars > 0, newStars: fresh, coins: 0, cheat: !!cheat };
    if (cheat) return;
    if (score > (st.best[l.id] || 0)) st.best[l.id] = score;
    if (stars > old) {
      st.stars[l.id] = stars;
      if (old === 0) coins += FIRST;
      coins += PER_STAR * fresh;
    }
    if (coins) { FB.Progress.addCoins(coins); result.coins = coins; if (FB.Menu && FB.Menu.refreshProgress) FB.Menu.refreshProgress(); }
    result.unlockedNext = stars > 0 && old === 0 && l.id < LEVELS.length;
    save();
  };

  P.drawScreenEffects = function () {
    baseFx.call(this);
    if (!run || !isMain(this) || this.gameState === 'HOME') return;
    var ctx = this.ctx, W = this.screenWidth, sc = this.scale || 1, y = ((this.systemBarTop || 0) + 4 * sc) + 30 * sc;
    ctx.save(); ctx.font = Math.max(9, Math.round(10 * sc)) + 'px FlappyFont, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    var t = 'LEVEL ' + run.level.id + '  GOAL ' + run.level.stars[0];
    ctx.fillStyle = '#543847'; ctx.fillText(t, W / 2 + 1.5, y + 1.5); ctx.fillStyle = '#ffd23f'; ctx.fillText(t, W / 2, y);
    ctx.restore();
  };

  FB.Story = {
    levels: LEVELS, byId: byId,
    starsOf: function (id) { return st.stars[id] || 0; },
    bestOf: function (id) { return st.best[id] || 0; },
    total: function () { var n = 0; LEVELS.forEach(function (l) { n += st.stars[l.id] || 0; }); return n; },
    max: function () { return LEVELS.length * 3; },
    unlocked: function (id) { return id === 1 || (st.stars[id - 1] || 0) > 0; },
    current: function () { return run ? run.level : null; },
    result: function () { return result; },
    /* choose the level's world; the caller applies it and presses Play */
    begin: function (id) {
      var l = byId(id); if (!l || !FB.Story.unlocked(id)) return false;
      var prev = run ? run.prev : FB.Modes.idOf(FB.Settings.values);
      run = { level: l, prev: prev, started: false }; result = null;
      FB.Modes.select(l.mode);
      return true;
    },
    end: end,
    reset: function () { st = { stars: {}, best: {} }; save(); }
  };
})(window.FB);
