/*
 * progress.js - web-port addition: player progression.
 *   XP and levels (earned from every finished round), coins (earned from points, level-ups, daily challenges and
 *   medal rewards; spent on unlocking birds early), and three daily challenges that change every day.
 * Nothing is awarded for practice mode, autopilot, no-clip and other assist settings. Saved in localStorage.
 */
(function (FB) {
  'use strict';
  var P = FB.Game.prototype, KEY = 'flappybird.progress.v1';
  var baseOver = P.gameOver;
  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }

  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object') return Object.assign({ xp: 0, coins: 0, owned: {}, date: '', daily: [] }, o); } catch (e) { /* fresh */ }
    return { xp: 0, coins: 0, owned: {}, date: '', daily: [] };
  }
  var st = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } }

  function need(level) { return 100 + 50 * (level - 1); }
  function levelInfo(xp) {
    var l = 1, left = xp != null ? xp : st.xp;
    while (left >= need(l)) { left -= need(l); l++; }
    return { level: l, into: left, need: need(l) };
  }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function rng(seed) {                                    // small seeded generator: same day, same challenges
    var h = 1779033703 ^ seed.length;
    for (var i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    var a = h >>> 0;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }
  function makeDaily(date) {
    var r = rng('fb:' + date), score = pick(r, [8, 12, 16, 20]), out = [];
    out.push({ k: 'score', goal: score, coins: score * 4, text: 'Score ' + score + ' in one game' });
    if (r() < 0.5) { var pn = pick(r, [30, 50, 80]); out.push({ k: 'pipes', goal: pn, coins: pn, text: 'Pass ' + pn + ' pipes today' }); }
    else { var g = pick(r, [3, 5, 8]); out.push({ k: 'games', goal: g, coins: g * 12, text: 'Play ' + g + ' games today' }); }
    var worlds = FB.Modes.list.filter(function (m) { return m.id !== 'classic'; }), w = pick(r, worlds);
    out.push({ k: 'world', mode: w.id, goal: 1, coins: 50, text: 'Finish a round in ' + w.name });
    out.forEach(function (q) { q.prog = 0; q.claimed = false; });
    return out;
  }
  function ensureDaily() { var t = today(); if (st.date !== t || !st.daily.length) { st.date = t; st.daily = makeDaily(t); save(); } return st.daily; }

  function cheat(s) {
    var w = s.worldActive;
    return !!(s.practiceMode || s.autopilot || s.noClip || s.scoreMultiplier !== 1 || s.timeScale < 1 || s.bonusEvery > 0 || s.invincibleStart > 0 ||
      (!w && (s.extraLives > 0 || s.roundTimeLimit > 0 || s.scoreGoal > 0)));
  }

  P.gameOver = function () {
    var was = this.gameState === 'PLAYING';
    baseOver.apply(this, arguments);
    if (!was || !isMain(this) || cheat(this.S)) return;
    var s = this.S, score = Math.floor(this.score), pipes = this.roundPipes || 0, mult = (s.hardMode || s.worldActive) ? 1.5 : 1;
    var xp = Math.round((score * 3 + pipes + 5) * mult), coins = Math.round(score * mult), before = levelInfo().level;
    var daily = ensureDaily(), done = [];
    daily.forEach(function (q) {
      if (q.claimed || q.prog >= q.goal) return;
      if (q.k === 'score') q.prog = Math.max(q.prog, score);
      else if (q.k === 'pipes') q.prog = Math.min(q.goal, q.prog + pipes);
      else if (q.k === 'games') q.prog = Math.min(q.goal, q.prog + 1);
      else if (q.k === 'world' && s.modeId === q.mode) q.prog = 1;
      if (q.prog >= q.goal) done.push(q.text);
    });
    st.xp += xp; st.coins += coins;
    var after = levelInfo().level, up = 0;
    for (var l = before + 1; l <= after; l++) { st.coins += 25 * l; coins += 25 * l; up = l; }
    this.lastReward = { xp: xp, coins: coins, levelUp: up, quests: done };
    save();
    if (FB.Menu && FB.Menu.refreshProgress) FB.Menu.refreshProgress();
  };

  FB.Progress = {
    state: function () { return st; },
    levelInfo: levelInfo,
    coins: function () { return st.coins; },
    addCoins: function (n) { st.coins += n; save(); },
    spend: function (n) { if (st.coins < n) return false; st.coins -= n; save(); return true; },
    owns: function (id) { return !!st.owned[id]; },
    buy: function (id, price) { if (st.owned[id]) return true; if (!this.spend(price)) return false; st.owned[id] = 1; save(); return true; },
    daily: ensureDaily,
    claimDaily: function (i) { var q = ensureDaily()[i]; if (!q || q.claimed || q.prog < q.goal) return 0; q.claimed = true; st.coins += q.coins; save(); return q.coins; },
    reset: function () { st = { xp: 0, coins: 0, owned: {}, date: '', daily: [] }; save(); }
  };
})(window.FB);
