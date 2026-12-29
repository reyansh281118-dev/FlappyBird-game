/*
 * x/stats-ui.js - Statistics Center panel (Overview / Breakdown / History / Export) and a compact "Detailed history" block
 * mounted in the base Statistics screen. Both read the same X.Stats history.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, T = X.Stats;
  var filt = { kind: '', biome: '', physics: '', weather: '', practice: false };

  function fmtTime(s) { s = Math.round(s); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? h + ' h ' + m + ' min' : m ? m + ' min ' + (s % 60) + ' s' : s + ' s'; }
  function kpi(label, value) { var c = el('div', 'hx-kpi'); c.appendChild(el('strong', null, String(value))); c.appendChild(el('span', 'hx-sub', label)); return c; }
  function rows() { return T.filter(T.all(), filt); }

  function filters(refresh, all) {
    var out = [];
    [['kind', 'Mode'], ['biome', 'Environment'], ['physics', 'Physics'], ['weather', 'Weather']].forEach(function (d) {
      var vals = T.values(all, d[0]); if (vals.length < 2 && !filt[d[0]]) return;
      out.push(K.select(d[1], [['', 'All']].concat(vals.map(function (v) { return [v, v]; })), filt[d[0]], function (v) { filt[d[0]] = v; refresh(); }));
    });
    out.push(K.toggle('Leave out practice rounds', filt.practice === false, function (v) { filt.practice = v ? false : undefined; refresh(); }));
    return K.card('Filters', out);
  }

  function overview(host, refresh) {
    var all = T.all(); if (!all.length) { host.appendChild(K.card('No rounds yet', [K.p('Finish a round and its result appears here. Rounds played before this screen existed are not in the detailed history.', 'hx-sub')])); return; }
    host.appendChild(filters(refresh, all)); var r = rows(), s = T.summary(r);
    if (!r.length) { host.appendChild(K.p('No rounds match these filters.', 'hx-sub')); return; }
    host.appendChild(K.grid([kpi('Rounds', s.games), kpi('Best', s.best), kpi('Average', U.round(s.average, 1)), kpi('Median', s.median), kpi('Time played', fmtTime(s.seconds)), kpi('Points per minute', U.round(s.perMinute, 1)), kpi('Flaps per point', U.round(s.flapsPerPoint, 1)), kpi('Collectibles', s.pickups)], 120));
    var imp = T.improvement(r), st = T.streak(r, Math.max(1, Math.round(s.average)));
    host.appendChild(K.card('Trend', [K.chart({ label: 'Score trend', series: [{ data: r.map(function (x) { return x.score; }), color: '#46557a' }, { data: T.trend(r, 5), color: '#ffd23f' }] }),
      K.p(imp === null ? 'Play at least nine rounds in this view to see how you are improving.' : (imp >= 0 ? 'Your latest rounds average ' + Math.round(imp) + '% above your first ones.' : 'Your latest rounds average ' + Math.round(-imp) + '% below your first ones.'), 'hx-sub'),
      K.p('Best streak of rounds at or above your average (' + Math.round(s.average) + '): ' + st.best + '. Current: ' + st.current + '.', 'hx-sub')]));
    var h = T.histogram(r, Math.max(1, Math.ceil(s.best / 10)), 10), w = Math.max(1, Math.ceil(s.best / 10));
    host.appendChild(K.card('Score spread', [K.chart({ label: 'Rounds per score range', series: [{ data: h, color: '#5cc8ff' }] }), K.p('Each bar is a range of ' + w + ' points; the last bar also holds anything higher.', 'hx-sub')]));
  }

  function breakdown(host, refresh) {
    var all = T.all(); if (!all.length) { host.appendChild(K.p('Nothing to break down yet.', 'hx-sub')); return; }
    host.appendChild(filters(refresh, all)); var r = rows(), c = T.causes(r), n = Math.max(1, r.length);
    host.appendChild(K.card('How rounds ended', [['pipe', 'Hit a pipe'], ['ground', 'Hit the ground'], ['ceiling', 'Hit the ceiling'], ['other', 'Something else']].map(function (d) { var b = K.bar(c[d[0]], n, d[1] + ': ' + c[d[0]] + ' (' + Math.round(c[d[0]] / n * 100) + '%)'); return b; })));
    [['kind', 'By mode'], ['biome', 'By environment'], ['physics', 'By physics'], ['weather', 'By weather']].forEach(function (d) {
      var g = T.groupBy(r, d[0]); if (g.length < 2) return;
      host.appendChild(K.card(d[1], [K.table([{ key: 'key', label: 'Name' }, { key: 'games', label: 'Rounds' }, { key: 'best', label: 'Best' }, { key: 'avg', label: 'Average' }], g.map(function (x) { return { key: x.key, games: x.games, best: x.best, avg: U.round(x.average, 1) }; }))]));
    });
  }

  function history(host, refresh) {
    var r = rows().slice().reverse().slice(0, 40); if (!r.length) { host.appendChild(K.p('No rounds to list.', 'hx-sub')); return; }
    host.appendChild(K.card('Latest rounds', [K.table([{ key: 'when', label: 'When' }, { key: 'score', label: 'Score' }, { key: 'time', label: 'Time' }, { key: 'kind', label: 'Mode' }, { key: 'cause', label: 'Ended' }], r.map(function (x) { return { when: new Date(x.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }), score: x.score, time: fmtTime(x.seconds), kind: x.kind + (x.practice ? ' (practice)' : ''), cause: x.cause }; }))]));
  }

  function exportTab(host, refresh) {
    var n = T.all().length, life = T.lifetime();
    host.appendChild(K.card('Lifetime totals', [K.p('The base game has counted ' + life.games + ' rounds in total. The detailed history keeps the latest ' + n + ' (up to ' + T.MAX + ').', 'hx-sub')]));
    host.appendChild(K.card('Export and clear', [K.row([K.btn('Download CSV', function () { K.download('flappy-rounds.csv', T.toCsv(T.all()), 'text/csv'); }, { icon: 'download', disabled: !n }),
      K.btn('Clear detailed history', function () { K.confirm('Clear the detailed history? Your lifetime statistics, best scores and achievements stay as they are.', { yes: 'Clear', danger: true }).then(function (y) { if (y) { T.clear(); refresh(); } }); }, { kind: 'danger', disabled: !n })])]));
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'overview', label: 'Overview', build: function (h) { overview(h, render); } }, { id: 'breakdown', label: 'Breakdown', build: function (h) { breakdown(h, render); } }, { id: 'history', label: 'History', build: function (h) { history(h, render); } }, { id: 'export', label: 'Export', build: function (h) { exportTab(h, render); } }], cur || 'overview'); body.appendChild(tabs); }
    render();
  }
  function home(host) {
    var s = T.summary(T.filter(T.all(), { practice: false })), box = el('div');
    box.appendChild(K.p(s.games ? 'Detailed history: ' + s.games + ' rounds, average ' + U.round(s.average, 1) + ', ' + fmtTime(s.seconds) + ' played.' : 'Detailed history starts with your next round.', 'hx-sub'));
    box.appendChild(K.row([K.btn('Open Statistics Center', function () { X.Hub.openFeature('stats'); }, { small: true, kind: 'ghost' })])); host.appendChild(box);
  }
  X.register({ id: 'stats', title: 'Statistics Center', cat: 'Progress', icon: 'stats', wide: true,
    desc: 'Trends, score spread and breakdowns by mode, environment, physics and weather, with CSV export.', keywords: ['statistics', 'average', 'history', 'trend', 'csv', 'streak'], panel: panel, homes: [{ screen: 'Statistics', title: 'Detailed history', build: home }] });
})(window.FB);
