/*
 * replay-analytics.js - statistics computed only from what is in the recording. A value that cannot be computed
 * from it is null (shown as a dash), never estimated.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay, IN = R.IN;

  function flapTicks(rec) {
    return rec.inputs.filter(function (e) { return e[1] === IN.FLAP || e[1] === IN.FLAP_IN_STEP || e[1] === IN.START; }).map(function (e) { return e[0]; });
  }

  function compute(rec) {
    var T = R.TICK, m = rec.meta, ev = rec.events, survival = m.survival * T;
    var crash = ev.filter(function (e) { return e.k === 'crash'; })[0] || null;
    var passes = ev.filter(function (e) { return e.k === 'pass'; });
    var flaps = flapTicks(rec).filter(function (t) { return t <= m.survival; });
    var gaps = []; for (var i = 1; i < passes.length; i++) gaps.push((passes[i].t - passes[i - 1].t) * T);
    var miles = ev.filter(function (e) { return e.k === 'mile'; });
    var medal = null, S = rec.setup.S;
    [['Bronze', S.medalBronze], ['Silver', S.medalSilver], ['Gold', S.medalGold], ['Platinum', S.medalPlatinum]].forEach(function (x) { if (m.score >= x[1]) medal = x[0] + ' (' + x[1] + ')'; });
    var score = [[0, 0]];
    ev.forEach(function (e) { if (e.k === 'score') score.push([e.t * T, e.v]); });
    score.push([survival, m.score]);
    var alt = rec.track.slice(0, Math.floor(m.survival / R.TRACK_TICKS)).map(function (y, k) { return [(k + 1) * R.TRACK_TICKS * T, Math.max(0, Math.min(100, 100 - y / 10))]; });
    var bins = Math.max(1, Math.min(60, Math.ceil(survival / 2))), w = survival / bins, freq = [];
    for (i = 0; i < bins; i++) freq.push([i * w, 0]);
    flaps.forEach(function (t) { var b = Math.min(bins - 1, Math.floor(t * T / Math.max(w, 1e-9))); freq[b][1] += 1 / Math.max(w, 1e-9); });
    return {
      score: m.score, survival: survival, passes: passes.length, flaps: flaps.length,
      flapInterval: flaps.length > 1 ? (flaps[flaps.length - 1] - flaps[0]) * T / (flaps.length - 1) : null,
      milestone: medal || (miles.length ? miles[miles.length - 1].v + ' points' : null),
      scrollSpeed: survival > 0 && rec.stats.dist > 0 ? rec.stats.dist / survival : null,
      verticalSpeed: survival > 0 && rec.stats.vert > 0 ? rec.stats.vert / survival : null,
      betweenPasses: gaps.length ? { avg: gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length, min: Math.min.apply(null, gaps), max: Math.max.apply(null, gaps) } : null,
      centring: passes.length ? passes.reduce(function (a, p) { return a + (p.c || 0); }, 0) / passes.length : null,
      powers: ev.filter(function (e) { return e.k === 'power' || e.k === 'life' || e.k === 'combo'; }),
      passList: passes, nearMisses: ev.filter(function (e) { return e.k === 'near'; }), crash: crash,
      series: { score: score, altitude: alt, flapRate: flaps.length ? freq : [] }
    };
  }

  function category(c) {
    if (!c) return 'No collision recorded (round was interrupted)';
    if (/pipe/.test(c.cause)) return 'Pipe, ' + (c.side || '') + ' edge of the gap';
    if (/ground/.test(c.cause)) return 'Ground';
    return c.cause.charAt(0).toUpperCase() + c.cause.slice(1);
  }

  R.Analytics = { compute: compute, flapTicks: flapTicks, crashCategory: category };
})(window.FB);
