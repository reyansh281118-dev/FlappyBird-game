/*
 * x/integrate.js - the glue between the base game and the FB.X features.
 *   Standard events on X.Bus:  round:start {kind}    round:end {score, seconds, flaps, cause, kind, pickups, coins, weather, physics, biome, practice}
 *   X.Rewards.grant({coins, xp, source}) is the one place that pays out (coins through FB.Progress), with a short audit log.
 * Challenges, achievements and statistics only listen to these events, so none of them needs to know about the others.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;

  X.Store.define('rewards', { version: 1, def: { log: [], coins: 0, xp: 0 } });

  X.Rewards = {
    /* pays coins (and xp when the base progress system has it); returns what was actually granted */
    grant: function (r) {
      var coins = Math.max(0, Math.min(5000, U.int(r && r.coins, 0))), xp = Math.max(0, Math.min(5000, U.int(r && r.xp, 0))), src = U.sanitizeText(r && r.source, 40) || 'reward';
      if (!coins && !xp) return { coins: 0, xp: 0 };
      if (coins && FB.Progress) FB.Progress.addCoins(coins);
      if (xp && FB.Progress && FB.Progress.state) { var st = FB.Progress.state(); st.xp = (st.xp || 0) + xp; if (FB.Progress.addCoins) FB.Progress.addCoins(0); }
      X.Store.update('rewards', function (s) { s.log = [{ at: Date.now(), coins: coins, xp: xp, source: src }].concat(s.log).slice(0, 40); s.coins += coins; s.xp += xp; return s; });
      X.Bus.emit('reward', { coins: coins, xp: xp, source: src }); return { coins: coins, xp: xp };
    },
    log: function () { return X.Store.get('rewards').log; },
    totals: function () { var s = X.Store.get('rewards'); return { coins: s.coins, xp: s.xp }; }
  };

  X.Hooks.on('reset', function (g) { if (g.gameState !== 'HOME' || X.Session.active()) X.Bus.emit('round:start', { kind: X.Session.kind }); });
  X.Hooks.on('gameover', function (g, info) {
    if (X.Session.is('duel')) return; /* duel rounds are scored per player by the Duel Arena, not as solo rounds */
    var S = g.S, tk = X.Pickups.taken(g), px = S.x && S.x.physics, w = S.x && S.x.world;
    X.Bus.emit('round:end', { score: Math.max(0, U.int(info.score, 0)), seconds: Math.max(0, U.num(info.seconds, 0)), flaps: Math.max(0, U.int(g.roundFlaps, 0)), cause: info.cause || '', kind: X.Session.kind,
      pickups: tk.n, coins: tk.byKind.coin || 0, byKind: tk.byKind, weather: S.weather || 0, bad: !!(S.weather && S.weather !== 4) || !!(S.x && S.x.weather && S.x.weather.wx.fog + S.x.weather.wx.sand + S.x.weather.wx.storm > 0),
      physics: px ? px.id : 'classic', biome: w ? w.biome : '', practice: !!S.practiceMode, skin: U.int(S.skin, 0), at: Date.now() });
  });

  /* Settings "Labs" page: the base Settings screen is built page by page, so one more page is added after it opens. It holds the compact
     form of every feature that registered a home on the screen "Settings", using the same state as that feature's Extras panel. */
  (function () {
    var UI = FB.UI, K = X.Kit, el = K.el; if (!UI || !UI.openSettings || !UI.selectPage) return;
    var openOrig = UI.openSettings, selectOrig = UI.selectPage;
    UI.openSettings = function () {
      openOrig.apply(this, arguments);
      X.safe('settings-labs', function () {
        var homes = [], page = el('div', 'st-page hidden'), pg = { id: 'labs', name: 'Labs', el: page, intro: null, groups: [] };
        X.Registry.list().forEach(function (f) { (f.homes || []).forEach(function (h) { if (h.screen === 'Settings') homes.push([f, h]); }); });
        if (!homes.length) return;
        page.dataset.page = 'labs'; page.appendChild(el('div', 'st-intro', 'Extras that live in Settings. Each one is the same feature you find in the Extras dashboard.'));
        homes.forEach(function (d) {
          var box = el('section', 'hx-home'), head = el('div', 'hx-home-h'), body = el('div', 'hx-home-b');
          head.appendChild(X.icon(d[0].icon || 'extras', 18)); head.appendChild(el('h3', null, d[1].title || d[0].title)); head.appendChild(K.btn('Open in Extras', function () { X.Hub.openFeature(d[0].id); }, { kind: 'ghost', small: true }));
          box.appendChild(head); box.appendChild(body); page.style.display = ''; page.appendChild(box); X.safe('home:' + d[0].id, function () { d[1].build(body, {}); });
        });
        UI.pages.push(pg); UI.scroll.insertBefore(page, UI.noResults);
        var b = el('button', 'st-tab', 'Labs', { type: 'button', 'aria-label': 'Labs settings' }); b.addEventListener('click', function () { if (UI.searching) UI.closeSearch(); UI.selectPage('labs', true); });
        UI.tabs.labs = b; UI.tabBar.appendChild(b);
      });
    };
    /* the "All" view lists every page; Labs is not part of it */
    UI.selectPage = function (id) { var r = selectOrig.apply(this, arguments), pg = this.pageById && this.pageById('labs'); if (pg && !this.searching) pg.el.classList.toggle('hidden', id !== 'labs'); return r; };
  })();

  X.Test.suite('integrate', function (t) {
    t.test('rewards are clamped, logged and emitted', function (a) {
      var before = X.Rewards.totals(), seen = null, off = X.Bus.on('reward', function (e) { seen = e; }), coins = FB.Progress.coins();
      a.eq(X.Rewards.grant({ coins: -5, xp: 0 }).coins, 0); a.eq(X.Rewards.grant({ coins: 99999, source: '<b>x</b>' }).coins, 5000); a.eq(FB.Progress.coins(), coins + 5000); a.ok(seen && seen.source.indexOf('<') < 0); a.eq(X.Rewards.totals().coins, before.coins + 5000);
      off(); FB.Progress.spend(5000); X.Store.update('rewards', function (s) { s.coins = before.coins; s.xp = before.xp; s.log.shift(); return s; });
    });
    t.test('a round produces one round:end event with sane fields', function (a) {
      var ev = null, off = X.Bus.on('round:end', function (e) { ev = e; }), g = window.game, S = g.S;
      X.Hooks.emit('gameover', g, { score: 7, seconds: 3.5, cause: 'pipe' }); off(); a.ok(ev); a.eq(ev.score, 7); a.eq(ev.seconds, 3.5); a.eq(typeof ev.bad, 'boolean'); a.eq(ev.physics, (S.x && S.x.physics && S.x.physics.id) || 'classic');
    });
  });
})(window.FB);
