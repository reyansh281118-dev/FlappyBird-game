/*
 * x/challenges-ui.js - Challenges Center (Daily / Weekly / Seasonal tabs with claim buttons and countdowns) and the card on the Achievements screen.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, Ch = X.Challenges;

  function left(sec) { var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60); return d ? d + ' d ' + h + ' h' : h ? h + ' h ' + m + ' min' : m + ' min'; }

  function list(period, refresh, compact) {
    var set = Ch.current()[period], rw = Ch.reward(period), rows = set.items.map(function (c, i) {
      var done = Ch.complete(c), r = el('div', 'hx-chal' + (c.claimed ? ' claimed' : done ? ' ready' : ''));
      r.appendChild(el('strong', null, Ch.describe(c))); r.appendChild(K.bar(Math.min(c.prog, c.target), c.target, U.fmtNum(Math.min(c.prog, c.target)) + ' / ' + U.fmtNum(c.target)));
      r.appendChild(c.claimed ? K.badge('Claimed', 'good') : K.btn(done ? 'Claim ' + rw.coins + ' coins' : rw.coins + ' coins', function () { var g = Ch.claim(period, i); if (g) K.toast('+' + g.coins + ' coins'); refresh(); }, { small: true, disabled: !done, kind: done ? 'primary' : 'ghost' })); return r;
    });
    return rows.concat(compact ? [] : [K.p('Resets in ' + left(Ch.timeLeft(period)) + '. Bot and practice rounds do not count.', 'hx-sub')]);
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() {
      var cur = tabs && tabs.current(); K.clear(body);
      body.appendChild(K.p(Ch.claimable() + ' ready to claim, ' + Ch.completed() + ' completed overall.', 'hx-sub'));
      tabs = K.tabs(Object.keys(Ch.PERIODS).map(function (p) { return { id: p, label: Ch.PERIODS[p].label, build: function (h) { h.appendChild(K.card(Ch.PERIODS[p].label + ' challenges', list(p, render))); } }; }), cur || 'daily'); body.appendChild(tabs);
    }
    render(); var off = X.Bus.on('challenges:change', function () { if (body.isConnected) { if (!body.contains(document.activeElement)) render(); } else off(); });
  }

  function home(host) {
    var box = el('div'); function r() { K.clear(box); list('daily', r, true).forEach(function (n) { box.appendChild(n); }); box.appendChild(K.row([K.btn('All challenges', function () { X.Hub.openFeature('challenges'); }, { kind: 'ghost', small: true })])); }
    r(); host.appendChild(box); var off = X.Bus.on('challenges:change', function () { if (box.isConnected) r(); else off(); });
  }

  /* toast when a challenge is completed during play */
  X.Bus.on('challenges:change', function (ch) { ch.forEach(function (c) { if (c.done) K.toast('Challenge complete: ' + c.text); }); });

  X.register({ id: 'challenges', title: 'Challenges Center', cat: 'Play', icon: 'challenges', wide: true,
    desc: 'Daily, weekly and seasonal goals that refresh by themselves and pay coins. No internet needed.',
    keywords: ['daily', 'weekly', 'season', 'quests', 'goals', 'rewards'], panel: panel, homes: [{ screen: 'Achievements', title: 'Daily challenges', build: home }],
    available: function () { return { ok: true, note: Ch.claimable() ? Ch.claimable() + ' to claim' : '' }; } });
})(window.FB);
