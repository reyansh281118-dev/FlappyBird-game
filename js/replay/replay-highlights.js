/*
 * replay-highlights.js - suggested moments, found from the recorded events, plus the player's own bookmarks.
 * Each highlight: {t: tick, from, to, name, kind}
 */
(function (FB) {
  'use strict';
  var R = FB.Replay;
  function sec(s) { return Math.round(s / R.TICK); }

  function suggest(rec, opts) {
    opts = opts || {};
    var out = [], end = rec.end.tick, ev = rec.events;
    function add(t, name, kind, before, after) { out.push({ t: t, from: Math.max(0, t - sec(before || 3)), to: Math.min(end, t + sec(after || 2)), name: name, kind: kind }); }
    var best = null, combo = null, near = [];
    ev.forEach(function (e) {
      if (e.k === 'pass' && (!best || e.c > best.c)) best = e;
      if (e.k === 'combo' && e.v > 1 && (!combo || e.v > combo.v)) combo = e;
      if (e.k === 'near') near.push(e);
      if (e.k === 'record') add(e.t, 'New personal record (' + e.v + ')', 'record');
      if (e.k === 'life') add(e.t, 'Survived a hit', 'near');
    });
    if (best && best.c > 0) add(best.t, 'Best pipe passage (pipe ' + best.n + ', ' + best.c + '% centred)', 'best', 2, 1);
    if (combo) add(combo.t, 'Highest combo (x' + combo.v + ')', 'combo', 5, 2);
    near.sort(function (a, b) { return a.px - b.px; }).slice(0, 3).forEach(function (e) { add(e.t, 'Near miss (' + e.px + ' px to spare)', 'near', 2, 1); });
    if (opts.longest) add(rec.meta.survival, 'Longest survival in your library (' + R.time(rec.meta.survival) + ')', 'longest', 10, 2);
    if (rec.meta.survival > 0) add(rec.meta.survival, 'Final moments', 'final', 5, 2);
    return out.sort(function (a, b) { return a.t - b.t; });
  }

  R.Highlights = {
    suggest: suggest,
    bookmarks: function (rec) { return rec.marks.map(function (m, i) { return { t: m.t, from: Math.max(0, m.t - sec(3)), to: Math.min(rec.end.tick, m.t + sec(3)), name: m.name, kind: 'mark', index: i }; }); }
  };
})(window.FB);
