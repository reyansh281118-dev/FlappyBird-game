/*
 * achievements.js - web-port addition: achievements with unlockable medals.
 * Score achievements unlock the moment the score is reached during a round; "10 games without quitting"
 * counts rounds played to the end in a row (leaving the page or hiding the tab mid-round breaks the streak).
 * Nothing unlocks while cheats/practice/autopilot or changed scoring are on. Progress is kept in localStorage.
 */
(function (FB) {
  'use strict';
  var KEY = 'flappybird.achievements.v1';
  var P = FB.Game.prototype;
  var baseStep = P.step, baseOver = P.gameOver;

  var LIST = [
    { id: 'first10', title: 'First 10', desc: 'Score 10 points in one round', medal: 'bronze', score: 10 },
    { id: 'score25', title: 'Quarter Century', desc: 'Score 25 points in one round', medal: 'silver', score: 25 },
    { id: 'score50', title: 'Half Century', desc: 'Score 50 points in one round', medal: 'gold', score: 50 },
    { id: 'score100', title: 'Centurion', desc: 'Score 100 points in one round', medal: 'platinum', score: 100 },
    { id: 'steady10', title: 'No Quitter', desc: 'Play 10 games in a row without quitting', medal: 'silver', streak: 10 },
    { id: 'games25', title: 'Regular', desc: 'Play 25 games in total', medal: 'bronze', games: 25 },
    { id: 'games100', title: 'Dedicated', desc: 'Play 100 games in total', medal: 'gold', games: 100 },
    { id: 'pipes250', title: 'Pipe Dreamer', desc: 'Pass 250 pipes in total', medal: 'silver', pipes: 250 },
    { id: 'pipes1000', title: 'Plumber', desc: 'Pass 1000 pipes in total', medal: 'platinum', pipes: 1000 },
    { id: 'hard10', title: 'Hard Landing', desc: 'Score 10 points in Hard mode', medal: 'gold', hardScore: 10 },
    { id: 'weather10', title: 'Weatherproof', desc: 'Score 10 points in rain, snow or a storm', medal: 'bronze', weatherScore: 10 }
  ,
    { id: 'streak7', title: '7-Day Streak', desc: 'Play a daily challenge 7 days in a row.', medal: 'gold', streak: 7 },
    { id: 'beatbot', title: 'Beat the Bot', desc: 'Score higher than the bot on the same world.', medal: 'silver', score: 15 },
    { id: 'custommaker', title: 'World Builder', desc: 'Save a custom world.', medal: 'bronze' },
    { id: 'weeklywin', title: 'Weekly Champion', desc: 'Complete the weekly event.', medal: 'gold' }];
  function byId(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i]; return null; }

  function load() {
    try { var o = JSON.parse(window.localStorage.getItem(KEY) || '{}'); return { unlocked: o.unlocked || {}, streak: o.streak | 0, wb: o.wb | 0 }; }
    catch (e) { return { unlocked: {}, streak: 0 }; }
  }
  var state = load();
  function save() { try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }

  function cheating(s) {
    return !!(s.practiceMode || s.autopilot || s.noClip || s.scoreMultiplier !== 1 || s.timeScale < 1 || s.bonusEvery > 0 ||
      s.extraLives > 0 || s.invincibleStart > 0 || s.roundTimeLimit > 0 || s.scoreGoal > 0);
  }
  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }

  /* medal sprite (the game's own medal bitmaps) as a canvas copy */
  function medalCanvas(name, size) {
    var u = FB.Assets.u, idx = { bronze: FB.C.MEDAL_BRONZE, silver: FB.C.MEDAL_SILVER, gold: FB.C.MEDAL_GOLD, platinum: FB.C.MEDAL_PLATINUM }[name];
    var src = u && u.medals && u.medals[idx];
    var c = document.createElement('canvas'); c.width = c.height = size;
    if (src) { var x = c.getContext('2d'); x.imageSmoothingEnabled = false; var k = Math.min(size / src.width, size / src.height); x.drawImage(src, (size - src.width * k) / 2, (size - src.height * k) / 2, src.width * k, src.height * k); }
    return c;
  }

  /* toast */
  var queue = [], showing = false, toast = null;
  function nextToast() {
    if (showing || !queue.length) return;
    showing = true;
    var a = queue.shift();
    if (!toast) { toast = document.createElement('div'); toast.className = 'ach-toast'; document.body.appendChild(toast); }
    toast.innerHTML = '';
    toast.appendChild(medalCanvas(a.medal, 44));
    var t = document.createElement('div');
    var h = document.createElement('div'); h.className = 'ach-head'; h.textContent = 'ACHIEVEMENT UNLOCKED';
    var n = document.createElement('div'); n.className = 'ach-name'; n.textContent = a.title;
    var d = document.createElement('div'); d.className = 'ach-desc'; d.textContent = a.desc;
    t.appendChild(h); t.appendChild(n); t.appendChild(d); toast.appendChild(t);
    toast.classList.add('on');
    setTimeout(function () { toast.classList.remove('on'); setTimeout(function () { showing = false; nextToast(); }, 400); }, 3200);
  }

  function unlock(a, game) {
    if (state.unlocked[a.id]) return;
    state.unlocked[a.id] = Date.now(); save();
    queue.push(a); nextToast();
    if (game && game.playSound) game.playSound('swooshing');
    if (game && game.feel) game.feel('medal');
    FB.Achievements.changed();
  }

  P.step = function (dt) {
    baseStep.call(this, dt);
    if (isMain(this) && this.gameState === 'PLAYING' && !cheating(this.S)) {
      for (var i = 0; i < LIST.length; i++) {
        var a = LIST[i];
        if (a.score && !this.S.hardMode && this.score >= a.score) unlock(a, this);
        if (a.hardScore && this.S.hardMode && this.score >= a.hardScore) unlock(a, this);
        if (a.weatherScore && this.S.weather > 0 && this.S.weather < 4 && this.score >= a.weatherScore) unlock(a, this);
        if (a.weatherScore && this.S.weather > 0 && this.S.weather < 4 && this.score > (state.wb || 0)) state.wb = this.score;
      }
    }
  };

  P.gameOver = function () {
    var wasPlaying = this.gameState === 'PLAYING', game = this;
    baseOver.apply(this, arguments);
    if (wasPlaying && isMain(this)) {
      if (!cheating(this.S)) {
        state.streak++; save();
        if (state.streak >= 10) unlock(byId('steady10'), this);
      }
      var tot = FB.Stats.get();
      LIST.forEach(function (a) {
        if ((a.games && tot.games >= a.games) || (a.pipes && tot.pipes >= a.pipes)) unlock(a, game);
      });
      FB.Achievements.changed();
    }
  };

  function abandoned() {
    var g = window.game;
    if (g && g.gameState === 'PLAYING' && state.streak) { state.streak = 0; save(); }
  }
  window.addEventListener('pagehide', abandoned);
  document.addEventListener('visibilitychange', function () { if (document.hidden) abandoned(); });

  FB.Achievements = {
    list: LIST,
    isUnlocked: function (id) { return state.unlocked[id] || 0; },
    streak: function () { return Math.min(10, state.streak); },
    count: function () { return Object.keys(state.unlocked).length; },
    best: function () { return FB.Store.getHighScore(); },
    byId: byId,
    progress: function (a) {
      var t = FB.Stats.get();
      if (a.games) return Math.min(a.games, t.games);
      if (a.pipes) return Math.min(a.pipes, t.pipes);
      if (a.hardScore) return Math.min(a.hardScore, t.bestHard);
      if (a.weatherScore) return Math.min(a.weatherScore, state.wb || 0);
      if (a.score) return Math.min(a.score, Math.max(FB.Store.getHighScore(), FB.Store.history().reduce(function (m, r) { return Math.max(m, r.score); }, 0)));
      return Math.min(a.streak, state.streak);
    },
    medalCanvas: medalCanvas,
    abandon: abandoned,
    reset: function () { state = { unlocked: {}, streak: 0, wb: 0 }; save(); this.changed(); },
    changed: function () { if (FB.UI && FB.UI.refreshAch) FB.UI.refreshAch(); if (FB.Menu && FB.Menu.refreshAch) FB.Menu.refreshAch(); }
  };
})(window.FB);
