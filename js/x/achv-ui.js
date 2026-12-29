/*
 * x/achv-ui.js - Achievement Center (all 63 extension goals, category filter, progress bars) and the summary on the Achievements screen.
 * A toast announces each unlock (and is read out for screen readers).
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, A = X.Achv;

  function row(a) {
    var un = A.isUnlocked(a.id), p = A.progress(a), r = el('div', 'hx-ach' + (un ? ' got' : ''));
    var ic = el('span', 'hx-achi'); ic.appendChild(X.icon(un ? 'check' : 'achievements', 20)); r.appendChild(ic);
    var body = el('div', 'hx-achb'); body.appendChild(el('strong', null, a.title)); body.appendChild(el('span', 'hx-sub', a.desc));
    if (!un) body.appendChild(K.bar(p.value, p.target, U.fmtNum(p.value) + ' / ' + U.fmtNum(p.target))); else body.appendChild(el('span', 'hx-sub', 'Unlocked ' + U.fmtDate(A.unlockedMap()[a.id]) + ', +' + a.coins + ' coins'));
    r.appendChild(body); return r;
  }

  function panel(host) {
    var body = el('div'), filter = 'All', show = 'all'; host.appendChild(body);
    function render() {
      K.clear(body); var n = A.counts(); body.appendChild(K.card('Progress', [K.bar(n.unlocked, n.total, n.unlocked + ' of ' + n.total + ' unlocked'), K.p(U.fmtNum(n.coins) + ' coins earned from achievements', 'hx-sub')]));
      body.appendChild(K.chips([['All', 'All']].concat(A.cats().map(function (c) { return [c, c]; })), filter, function (v) { filter = v; render(); }, 'Category'));
      body.appendChild(K.chips([['all', 'All'], ['open', 'In progress'], ['done', 'Unlocked']], show, function (v) { show = v; render(); }, 'Show'));
      var items = A.list().filter(function (a) { return (filter === 'All' || a.cat === filter) && (show === 'all' || (show === 'done') === A.isUnlocked(a.id)); });
      if (show !== 'done') items.sort(function (a, b) { return A.isUnlocked(a.id) - A.isUnlocked(b.id) || A.progress(b).frac - A.progress(a).frac; });
      body.appendChild(K.card(items.length + ' achievements', items.length ? items.map(row) : [K.p('Nothing here.', 'hx-sub')]));
      body.appendChild(K.row([K.btn('Reset extension achievements', function () { K.confirm('Reset progress and unlocks of these achievements?').then(function (y) { if (y) { A.reset(); render(); } }); }, { kind: 'ghost', small: true })]));
    }
    render(); var off = X.Bus.on('achv:unlock', function () { if (body.isConnected) render(); else off(); });
  }

  X.Bus.on('achv:unlock', function (a) { K.toast('Achievement: ' + a.title + ' (+' + a.coins + ' coins)'); if (X.A11y && X.A11y.announce) X.A11y.announce('Achievement unlocked: ' + a.title); });

  function home(host) {
    var n = A.counts(), box = el('div'); box.appendChild(K.bar(n.unlocked, n.total, n.unlocked + ' of ' + n.total + ' extra achievements'));
    var near = A.list().filter(function (a) { return !A.isUnlocked(a.id); }).sort(function (a, b) { return A.progress(b).frac - A.progress(a).frac; }).slice(0, 3); near.forEach(function (a) { box.appendChild(row(a)); });
    box.appendChild(K.row([K.btn('All achievements', function () { X.Hub.openFeature('achievements'); }, { kind: 'ghost', small: true })])); host.appendChild(box);
  }

  X.register({ id: 'achievements', title: 'Achievement Center', cat: 'Progress', icon: 'achievements', wide: true,
    desc: '63 extra achievements across skill, campaign, worlds, labs and social play, with coin rewards.',
    keywords: ['medals', 'trophies', 'unlock', 'goals', 'progress'], panel: panel, homes: [{ screen: 'Achievements', title: 'Extra achievements', build: home }] });
})(window.FB);
