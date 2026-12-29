/*
 * challenge.js - web-port addition: CHALLENGE A FRIEND.
 * The share button on the game-over screen sends a link such as  .../index.html?ch=3k9x2a.23.classic
 * (pipe seed . score . world). Opening it offers the same pipes in the same world; after each round the game-over
 * screen says whether you beat the friend's score. No server: everything is in the link.
 * The pipes are identical because the game builds them from one seed (the same trick Daily Run uses).
 * Winning a challenge for the first time pays 25 coins (not with practice mode, the bot or other assists).
 */
(function (FB) {
  'use strict';
  var P = FB.Game.prototype, baseSpawn = P.spawnPipes, baseOver = P.gameOver, baseReset = P.resetGame;
  var WON_KEY = 'flappybird.challenge.won', REWARD = 25;
  var act = null, pending = null, prevMode = null, last = null;
  function isMain(g) { return g.canvas && g.canvas.id === 'game'; }
  function validMode(id) { return FB.Modes.list.some(function (m) { return m.id === id && !m.hidden; }); }

  function parse(text) {
    var m = /^([0-9a-z]{1,8})\.(\d{1,5})\.([a-z0-9_-]{1,24})$/.exec(String(text || ''));
    if (!m) return null;
    var seed = parseInt(m[1], 36) >>> 0, score = parseInt(m[2], 10), mode = m[3];
    if (!validMode(mode) || !seed || !(score >= 0)) return null;
    return { seed: seed, score: score, mode: mode };
  }
  try {
    var q = /[?&]ch=([^&#]*)/.exec(location.search);
    if (q) {
      pending = parse(decodeURIComponent(q[1]));
      if (history.replaceState) history.replaceState(null, '', location.pathname + location.hash);
    }
  } catch (e) { /* ignore */ }

  function wonSet() { try { return JSON.parse(localStorage.getItem(WON_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function pageUrl() { return /^https?:/.test(location.protocol) ? location.origin + location.pathname : location.href.split(/[?#]/)[0]; }

  /* the same pipes for the challenged world */
  P.spawnPipes = function (seed) {
    if (seed === undefined && act && isMain(this) && this.S && this.S.modeId === act.mode) seed = act.seed;
    return baseSpawn.call(this, seed);
  };
  P.resetGame = function () { last = null; return baseReset.apply(this, arguments); };

  P.gameOver = function () {
    var was = this.gameState === 'PLAYING';
    baseOver.apply(this, arguments);
    if (!was || !act || !isMain(this) || this.S.modeId !== act.mode) return;
    var mine = Math.floor(this.score), cheat = this.S.practiceMode || (FB.Bot && FB.Bot.on);
    last = { mine: mine, theirs: act.score, win: mine > act.score, tie: mine === act.score, coins: 0 };
    if (last.win && !cheat) {
      var won = wonSet(), k = act.seed + '.' + act.score + '.' + act.mode;
      if (!won[k]) {
        won[k] = 1; try { localStorage.setItem(WON_KEY, JSON.stringify(won)); } catch (e) { /* ignore */ }
        FB.Progress.addCoins(REWARD); last.coins = REWARD;
        if (FB.Menu && FB.Menu.refreshProgress) FB.Menu.refreshProgress();
      }
    }
  };

  FB.Challenge = {
    parse: parse,
    pending: function () { return pending; },
    active: function () { return act; },
    result: function () { return last; },
    /* take the challenge: switch to its world (the menu applies it) and remember the player's own world */
    accept: function () {
      if (!pending) return null;
      prevMode = FB.Modes.idOf(FB.Settings.values);
      act = pending; pending = null; last = null;
      FB.Modes.select(act.mode);
      return act;
    },
    decline: function () { pending = null; },
    /* leave the challenge; returns true if the player's own world was put back */
    end: function () {
      if (!act) return false;
      act = null; last = null;
      if (prevMode) { FB.Modes.select(prevMode); prevMode = null; }
      return true;
    },
    link: function (g) {
      var seed = (g.replaySeed >>> 0) || 0, id = (g.S && g.S.modeId) || 'classic';
      return pageUrl() + '?ch=' + seed.toString(36) + '.' + Math.max(0, Math.floor(g.score)) + '.' + id;
    },
    worldName: function (id) { return FB.Modes.byId(id).name; }
  };
})(window.FB);
