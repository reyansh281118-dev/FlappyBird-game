/*
 * x/hub.js - the EXTRAS dashboard (centralised shortcut hub) and the integration of feature panels into the existing screens.
 * The hub never owns feature logic: every card opens the feature's own panel(host, ctx) - the very same function that is also mounted
 * into the feature's home screen (feature.homes), so both entry points share one implementation and one set of saved data.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el;
  X.Store.define('hub', { def: { favorites: [], recents: [], filter: 'All' } });

  var Hub = X.Hub = {
    state: function () { return X.Store.get('hub'); },
    toggleFavorite: function (id) {
      X.Store.update('hub', function (s) { var i = s.favorites.indexOf(id); if (i >= 0) s.favorites.splice(i, 1); else s.favorites.push(id); return s; });
      return Hub.state().favorites.indexOf(id) >= 0;
    },
    touch: function (id) { X.Store.update('hub', function (s) { s.recents = [id].concat(s.recents.filter(function (r) { return r !== id; })).slice(0, 6); return s; }); },

    /* open one feature's full panel (from Extras or from anywhere else) */
    openFeature: function (id, opts) {
      var f = X.Registry.get(id); if (!f) { K.toast('That feature is not installed.', 'bad'); return null; }
      if (!X.Registry.isAvailable(f)) { K.toast(f.title + ' is not available on this device.', 'bad'); return null; }
      Hub.touch(id);
      return K.push({ title: f.title, wide: !!f.wide, build: function (host, scr) { var ctx = { screen: scr, open: Hub.openFeature, opts: opts || {} }; host.appendChild(el('p', 'hx-intro', f.desc)); f.panel(host, ctx); } });
    },

    /* the dashboard */
    open: function () {
      return K.push({ title: 'Extras', wide: true, build: buildDashboard, onResume: function (s) { if (s.rebuild) s.rebuild(); } });
    }
  };

  function matches(f, q) {
    if (!q) return true; q = q.toLowerCase();
    var hay = [f.title, f.desc, f.cat].concat(f.keywords || []).concat((f.actions || []).map(function (a) { return a.label; })).join(' ').toLowerCase();
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }

  function featureCard(f, state) {
    var ok = X.Registry.isAvailable(f), fav = state.favorites.indexOf(f.id) >= 0;
    var card = el('div', 'hx-fcard' + (ok ? '' : ' off'));
    var open = el('button', 'hx-fopen', null, { type: 'button', 'aria-label': 'Open ' + f.title });
    var ic = el('span', 'hx-ficon'); ic.appendChild(X.icon(f.icon || 'extras', 26)); open.appendChild(ic);
    var txt = el('span', 'hx-ftxt'); txt.appendChild(el('strong', null, f.title)); txt.appendChild(el('span', 'hx-fdesc', f.desc));
    var meta = el('span', 'hx-fmeta'); meta.appendChild(el('span', 'hx-dot ' + (ok ? 'ok' : 'no'))); meta.appendChild(el('span', null, ok ? 'Ready' : 'Unavailable')); meta.appendChild(el('span', 'hx-cat', f.cat));
    txt.appendChild(meta); open.appendChild(txt);
    open.addEventListener('click', function () { Hub.openFeature(f.id); });
    var star = el('button', 'hx-star' + (fav ? ' on' : ''), null, { type: 'button', 'aria-label': (fav ? 'Remove ' : 'Add ') + f.title + (fav ? ' from favourites' : ' to favourites'), 'aria-pressed': fav });
    star.appendChild(X.icon('star', 18));
    star.addEventListener('click', function (e) { e.stopPropagation(); var on = Hub.toggleFavorite(f.id); star.classList.toggle('on', on); star.setAttribute('aria-pressed', on); K.toast(on ? 'Added to favourites' : 'Removed from favourites'); });
    card.appendChild(open); card.appendChild(star); return card;
  }

  function buildDashboard(host, scr) {
    var st = Hub.state(), feats = X.Registry.list(), cats = ['All'].concat(X.Registry.categories());
    var q = '', cat = cats.indexOf(st.filter) >= 0 ? st.filter : 'All';
    var searchBox = el('div', 'hx-search'); searchBox.appendChild(X.icon('search', 18));
    var inp = el('input', 'hx-search-in', null, { type: 'search', placeholder: 'Search features, e.g. gravity, bracket, backup...', 'aria-label': 'Search features' });
    searchBox.appendChild(inp);
    var chips = K.chips(cats.map(function (c) { return [c, c]; }), cat, function (v) { cat = v; X.Store.update('hub', function (s) { s.filter = v; return s; }); render(); }, 'Category');
    var out = el('div', 'hx-results');
    host.appendChild(el('p', 'hx-intro', 'Every advanced system in one place. Each one is also available from its own screen - both use the same data.'));
    host.appendChild(searchBox); host.appendChild(chips); host.appendChild(out);
    inp.addEventListener('input', function () { q = inp.value.trim(); render(); });

    function section(title, list, state) {
      if (!list.length) return;
      var s = el('section', 'hx-section'); s.appendChild(el('h3', 'hx-sh', title));
      var g = el('div', 'hx-fgrid'); list.forEach(function (f) { g.appendChild(featureCard(f, state)); }); s.appendChild(g); out.appendChild(s);
    }
    function render() {
      K.clear(out); var state = Hub.state();
      var pool = feats.filter(function (f) { return (cat === 'All' || f.cat === cat) && matches(f, q); });
      if (!pool.length) { out.appendChild(el('p', 'hx-empty', 'No feature matches "' + q + '".')); return; }
      if (!q && cat === 'All') {
        section('Recently used', state.recents.map(X.Registry.get).filter(Boolean), state);
        section('Favourites', state.favorites.map(X.Registry.get).filter(Boolean), state);
        var seen = {}; var groups = [];
        pool.forEach(function (f) { if (!seen[f.cat]) { seen[f.cat] = []; groups.push(f.cat); } seen[f.cat].push(f); });
        groups.forEach(function (c) { section(c, seen[c], state); });
      } else section(q ? 'Results (' + pool.length + ')' : cat, pool, state);
      /* matching quick actions */
      if (q) {
        var acts = []; feats.forEach(function (f) { (f.actions || []).forEach(function (a) { if (matches({ title: a.label, desc: '', cat: '', keywords: [f.title] }, q)) acts.push([f, a]); }); });
        if (acts.length) {
          var s = el('section', 'hx-section'); s.appendChild(el('h3', 'hx-sh', 'Quick actions'));
          acts.slice(0, 8).forEach(function (fa) { var b = K.btn(fa[1].label + '  \u2022  ' + fa[0].title, function () { X.safe('action', fa[1].run); }, { kind: 'ghost' }); b.classList.add('hx-qa'); s.appendChild(b); });
          out.appendChild(s);
        }
      }
    }
    render();
  }

  /* ----------------------------------------------- integration in base screens */
  /* map of base-screen title -> feature homes. A home is {screen, title, build(host)} declared by the feature. */
  var mounted = new WeakSet();
  function mountHomes(screenEl) {
    var t = screenEl.querySelector('.m-title'); if (!t || mounted.has(screenEl)) return; mounted.add(screenEl);
    var title = t.textContent.trim(), wrap = screenEl.querySelector('.m-wrap'); if (!wrap) return;
    X.Registry.list().forEach(function (f) {
      (f.homes || []).forEach(function (h) {
        if (h.screen !== title) return;
        var box = el('section', 'hx-home'), head = el('div', 'hx-home-h');
        head.appendChild(X.icon(f.icon || 'extras', 18)); head.appendChild(el('h3', null, h.title || f.title));
        head.appendChild(K.btn('Open in Extras', function () { Hub.openFeature(f.id); }, { kind: 'ghost', small: true }));
        box.appendChild(head); var body = el('div', 'hx-home-b'); box.appendChild(body); wrap.appendChild(box);
        X.safe('home:' + f.id, function () { h.build(body, { open: Hub.openFeature, screenEl: screenEl }); });
      });
    });
  }
  function watchMenu() {
    var root = document.getElementById('menu-root'); if (!root) return;
    new MutationObserver(function (muts) {
      muts.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1 && n.classList.contains('m-screen')) setTimeout(function () { mountHomes(n); }, 0); }); });
    }).observe(root, { childList: true });
  }

  /* ----------------------------------------------------------- home button */
  function addHomeButton() {
    var row = document.querySelector('#menu-root .m-chiprow'); if (!row || row.querySelector('.hx-extras-chip')) return;
    var b = el('button', 'm-best m-shopchip hx-extras-chip', 'EXTRAS', { type: 'button', 'aria-label': 'Extras dashboard' });
    b.addEventListener('click', function (e) { e.stopPropagation(); if (!FB.Menu.hasScreen()) Hub.open(); });
    row.insertBefore(b, row.firstChild);
    var nav = document.querySelector('#menu-root .m-nav');
    if (nav && !nav.querySelector('.hx-extras-tile')) {
      var t = el('button', 'hx-extras-tile', null, { type: 'button', 'aria-label': 'Extras' }); t.appendChild(X.icon('extras', 30)); t.appendChild(el('span', null, 'Extras'));
      t.addEventListener('click', function (e) { e.stopPropagation(); if (!FB.Menu.hasScreen()) Hub.open(); }); nav.appendChild(t);
    }
  }

  X.Hub.init = function () {
    addHomeButton(); watchMenu();
    document.addEventListener('keydown', function (e) {
      if ((e.key === 'x' || e.key === 'X') && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '') && window.game && window.game.gameState === 'HOME' && !K.isOpen() && !(FB.Menu && FB.Menu.hasScreen()) && !(FB.UI && FB.UI.isBlocked && FB.UI.isBlocked())) Hub.open();
    });
    X.Bus.emit('hub:ready');
  };
  FB.Hub = X.Hub;
  /* the base game's input layer must not flap while an FB.X screen is open */
  var oldBlocked = null;
  X.Hub.installBlock = function () {
    if (!FB.Menu || oldBlocked) return; oldBlocked = FB.Menu.isBlocked;
    FB.Menu.isBlocked = function () { return oldBlocked.call(FB.Menu) || K.isOpen(); };
  };
})(window.FB);
