/*
 * x/birds.js - Bird Collection logic over FB.Skins. Nothing is duplicated: unlocking, pricing, abilities and the equipped skin all stay
 * in the base game. This adds favourites, a plain-language reading of each ability (computed from what the skin really changes),
 * a "bird of the day", comparisons, and per-bird results from the round history.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;
  X.Store.define('birds', { version: 1, def: { fav: [], seen: [] } });

  var KEYS = [['gravity', 'Fall speed', -1], ['jumpStrength', 'Flap power', 1], ['gameSpeed', 'Pipe speed', -1], ['birdSize', 'Bird size', 0], ['birdHitbox', 'Hitbox', -1], ['pipeGap', 'Gap size', 1], ['pipeSpacing', 'Pipe spacing', 1]];
  /* the sign says whether a bigger number makes the round easier (1), harder (-1) or is neutral (0) */

  var B = X.Birds = {
    KEYS: KEYS,
    all: function () { return FB.Skins.list.slice(); },
    get: function (id) { return FB.Skins.byId(U.int(id, -1)); },
    unlocked: function (sk) { return !!FB.Skins.unlocked(sk); },
    current: function () { return FB.Skins.byId(U.int(FB.Settings.values.skin, 0)) || FB.Skins.byId(0); },
    equip: function (id) { var sk = B.get(id); if (!sk || !B.unlocked(sk)) return false; FB.Settings.set('skin', sk.id); X.Bus.emit('birds:change'); return true; },
    /* what the skin changes, found by applying it to a plain copy of the defaults (so it always matches the real game) */
    effects: function (sk) {
      if (!sk) return [];
      var base = {}, s = {}; KEYS.forEach(function (k) { base[k[0]] = 1; s[k[0]] = 1; }); base.gapGuide = s.gapGuide = false; base.birdTrail = s.birdTrail = false; base.ghostMode = s.ghostMode = false;
      FB.Skins.apply(s, sk.id, true); var out = [];
      KEYS.forEach(function (k) { var pct = Math.round((s[k[0]] / base[k[0]] - 1) * 100); if (pct) out.push({ key: k[0], label: k[1], pct: pct, easier: k[2] === 0 ? 0 : (pct * k[2] > 0 ? 1 : -1) }); });
      if (s.gapGuide) out.push({ key: 'gapGuide', label: 'Gap guide', pct: 0, easier: 1, flag: true }); if (s.birdTrail && !sk.rainbow) out.push({ key: 'birdTrail', label: 'Trail', pct: 0, easier: 0, flag: true }); if (s.ghostMode) out.push({ key: 'ghostMode', label: 'Ghost look', pct: 0, easier: 0, flag: true });
      return out;
    },
    /* one number for "how forgiving is this bird": 0 means no change; positive is easier. Only used to sort and compare, never to score. */
    ease: function (sk) { return B.effects(sk).reduce(function (a, e) { return a + (e.flag ? (e.key === 'gapGuide' ? 5 : 0) : Math.abs(e.pct) * e.easier); }, 0); },
    /* abilities are ignored in fixed-rule modes; say so rather than let the player think a bird helps there */
    appliesIn: function (S) { return !(S && (S.hardMode || S.worldActive || S.levelActive)); },
    favourites: function () { var d = X.Store.get('birds'); return (Array.isArray(d.fav) ? d.fav : []).map(function (i) { return U.int(i, -1); }).filter(function (i) { return !!B.get(i); }); },
    isFav: function (id) { return B.favourites().indexOf(id) >= 0; },
    toggleFav: function (id) {
      if (!B.get(id)) return false; var f = B.favourites(), i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else if (f.length < 12) f.push(id); else return false;
      var d = X.Store.get('birds'); d.fav = f; X.Store.set('birds', d); X.Bus.emit('birds:change'); return true;
    },
    /* a different unlocked bird each day, the same for every visit that day */
    ofTheDay: function (date) { var pool = B.all().filter(B.unlocked); if (!pool.length) return null; return pool[X.rng('bird-' + U.dateKey(date)).int(0, pool.length - 1)]; },
    /* compare two birds: every key either one changes, with both percentages */
    compare: function (a, b) {
      var ea = B.effects(B.get(a)), eb = B.effects(B.get(b)), keys = {}; ea.concat(eb).forEach(function (e) { keys[e.key] = e.label; });
      return Object.keys(keys).map(function (k) { var x = ea.filter(function (e) { return e.key === k; })[0], y = eb.filter(function (e) { return e.key === k; })[0]; return { key: k, label: keys[k], a: x ? x.pct : 0, b: y ? y.pct : 0, flag: !!((x && x.flag) || (y && y.flag)) }; });
    },
    /* rounds flown with each bird, from the Statistics Center history (only normal, non-practice rounds) */
    results: function (id) { var rows = X.Stats.filter(X.Stats.all(), { practice: false }).filter(function (r) { return r.bird === id; }); return X.Stats.summary(rows); },
    mostUsed: function () { var by = X.Stats.byBird(X.Stats.filter(X.Stats.all(), { practice: false })), best = null; Object.keys(by).forEach(function (k) { if (!best || by[k].length > by[best].length) best = k; }); return best === null ? null : { id: +best, games: by[best].length }; },
    progress: function () { var l = B.all(); return { owned: l.filter(B.unlocked).length, total: l.length, species: l.filter(function (s) { return s.id >= 15; }).length }; },
    /* sort/filter for the grid: kind 'all'|'owned'|'locked'|'fav'|'ability'; order 'id'|'name'|'ease' */
    view: function (kind, order, q) {
      var l = B.all().filter(function (s) { return kind === 'owned' ? B.unlocked(s) : kind === 'locked' ? !B.unlocked(s) : kind === 'fav' ? B.isFav(s.id) : kind === 'ability' ? B.effects(s).length > 0 : true; });
      q = String(q || '').toLowerCase().trim(); if (q) l = l.filter(function (s) { return s.name.toLowerCase().indexOf(q) >= 0 || String(s.note || '').toLowerCase().indexOf(q) >= 0; });
      if (order === 'name') l.sort(function (a, b) { return a.name.localeCompare(b.name); }); else if (order === 'ease') l.sort(function (a, b) { return B.ease(b) - B.ease(a) || a.id - b.id; });
      return l;
    }
  };

  X.Test.suite('birds', function (t) {
    var keep, skin;
    t.test('setup', function () { keep = X.Store.get('birds'); X.Store.set('birds', { fav: [], seen: [] }); skin = FB.Settings.values.skin; });
    t.test('effects come from the real skin data', function (a) {
      var e = B.effects(B.get(15)); a.eq(e.length, 1); a.eq(e[0].key, 'gravity'); a.eq(e[0].pct, -15); a.eq(e[0].easier, 1);
      var eagle = B.effects(B.get(19)); a.eq(eagle.length, 2); a.ok(eagle.some(function (x) { return x.key === 'jumpStrength' && x.pct === 15; })); a.eq(B.effects(B.get(0)).length, 0); a.eq(B.effects(null).length, 0);
    });
    t.test('flags: gap guide, trail and ghost', function (a) { a.ok(B.effects(B.get(17)).some(function (e) { return e.key === 'gapGuide'; })); a.ok(B.effects(B.get(12)).some(function (e) { return e.key === 'birdTrail'; })); a.ok(B.effects(B.get(10)).some(function (e) { return e.key === 'ghostMode'; })); });
    t.test('ease orders birds sensibly', function (a) { a.ok(B.ease(B.get(23)) > 0); a.ok(B.ease(B.get(0)) === 0); a.ok(B.view('all', 'ease')[0].id !== 0); });
    t.test('equip refuses unknown and locked birds', function (a) {
      a.eq(B.equip(999), false); var locked = B.all().filter(function (s) { return !B.unlocked(s); })[0]; if (locked) { var before = FB.Settings.values.skin; a.eq(B.equip(locked.id), false); a.eq(FB.Settings.values.skin, before); }
      a.ok(B.equip(0)); a.eq(B.current().id, 0);
    });
    t.test('favourites toggle, are limited and ignore unknown ids', function (a) {
      a.ok(B.toggleFav(1)); a.ok(B.isFav(1)); a.ok(B.toggleFav(1)); a.eq(B.isFav(1), false); a.eq(B.toggleFav(999), false);
      B.all().slice(0, 14).forEach(function (s) { B.toggleFav(s.id); }); a.eq(B.favourites().length, 12); X.Store.set('birds', { fav: [1, 1000, 'x', 2], seen: [] }); a.eq(B.favourites().join(), '1,2');
    });
    t.test('bird of the day is stable for a date and unlocked', function (a) { var d = new Date(2026, 5, 1), x = B.ofTheDay(d); a.ok(x && B.unlocked(x)); a.eq(B.ofTheDay(d).id, x.id); });
    t.test('compare lists keys from either bird', function (a) { var c = B.compare(19, 15); a.ok(c.some(function (r) { return r.key === 'gravity' && r.a === 10 && r.b === -15; })); a.ok(c.some(function (r) { return r.key === 'jumpStrength' && r.a === 15 && r.b === 0; })); });
    t.test('view filters and searches', function (a) { a.eq(B.view('all').length, FB.Skins.list.length); a.ok(B.view('all', 'id', 'owl').length === 1); a.ok(B.view('ability').every(function (s) { return B.effects(s).length; })); X.Store.set('birds', { fav: [], seen: [] }); a.eq(B.view('fav').length, 0); a.eq(B.view('all', 'name')[0].name, B.all().map(function (s) { return s.name; }).sort(function (x, y) { return x.localeCompare(y); })[0]); });
    t.test('fixed-rule modes ignore abilities', function (a) { a.eq(B.appliesIn({ hardMode: true }), false); a.eq(B.appliesIn({}), true); });
    t.test('teardown', function () { X.Store.set('birds', keep); FB.Settings.set('skin', skin); });
  });
})(window.FB);
