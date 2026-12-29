/*
 * x/diag-ui.js - Developer Tools panel (Tests / Log / System / Performance). Nothing here changes saved data: the test runner restores what
 * each suite touches, the log is in memory, and the report copies diagnostics only.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, D = X.Diag;
  var last = null;

  function copy(text, what) { try { navigator.clipboard.writeText(text).then(function () { K.toast(what + ' copied'); }, function () { K.prompt(what, text, { title: what, max: 4000 }); }); } catch (e) { K.prompt(what, text, { title: what, max: 4000 }); } }

  function testsTab(host, refresh) {
    var names = X.Test.names(), out = el('div');
    function run(filter, btn) {
      if (btn) btn.disabled = true; K.clear(out); out.appendChild(K.p('Running...', 'hx-sub'));
      X.Test.run(filter).then(function (r) { last = r; refresh(); }).catch(function (e) { K.toast('Test run failed: ' + e, 'bad'); if (btn) btn.disabled = false; });
    }
    var runAll = K.btn('Run all tests', function () { run('', runAll); }, { icon: 'play' });
    host.appendChild(K.card('Unit tests', [K.p(names.length + ' suites are registered. A run takes a few seconds and does not change your progress.', 'hx-sub'), K.row([runAll]),
      K.select('Run one suite', [['', 'Choose...']].concat(names.map(function (n) { return [n, n]; })), '', function (v) { if (v) run(v); })]));
    host.appendChild(out);
    if (last) {
      var bad = last.results.filter(function (r) { return !r.ok; }), ms = last.results.reduce(function (a, r) { return a + r.ms; }, 0);
      out.appendChild(K.card(last.passed + ' of ' + last.total + ' passed' + (bad.length ? ' - ' + bad.length + ' failed' : ''), [K.badge(bad.length ? 'Failures' : 'All passing', bad.length ? 'bad' : 'ok'), K.p(Math.round(ms) + ' ms in total.', 'hx-sub')].concat(bad.map(function (r) { return K.p(r.suite + ' / ' + r.name + ': ' + r.error, 'hx-sub'); }))));
      var by = {}; last.results.forEach(function (r) { var s = by[r.suite] = by[r.suite] || { n: 0, ok: 0 }; s.n++; if (r.ok) s.ok++; });
      out.appendChild(K.card('By suite', [K.table([{ key: 's', label: 'Suite' }, { key: 'r', label: 'Passed' }], Object.keys(by).map(function (k) { return { s: k, r: by[k].ok + ' / ' + by[k].n }; }))]));
    }
  }

  function logTab(host, refresh) {
    var level = 'all', list = el('div');
    function draw() {
      K.clear(list); var rows = X.log.all().filter(function (e) { return level === 'all' || X.log.LEVELS[e.level] >= X.log.LEVELS[level]; }).slice(-80).reverse();
      if (!rows.length) { list.appendChild(K.p('Nothing logged at this level.', 'hx-sub')); return; }
      list.appendChild(K.table([{ key: 't', label: 'Time' }, { key: 'l', label: 'Level' }, { key: 'g', label: 'Where' }, { key: 'm', label: 'Message' }], rows.map(function (e) { return { t: U.pad(new Date(e.t).getHours()) + ':' + U.pad(new Date(e.t).getMinutes()) + ':' + U.pad(new Date(e.t).getSeconds()), l: e.level, g: e.tag, m: e.msg }; })));
    }
    host.appendChild(K.card('Log', [K.chips([['all', 'All'], ['warn', 'Warnings'], ['error', 'Errors']], level, function (v) { level = v; draw(); }, 'Show'), K.toggle('Record debug messages', X.log.minLevel === 0, function (v) { X.log.minLevel = v ? 0 : 1; }),
      K.row([K.btn('Copy log', function () { copy(X.log.text(), 'Log'); }, { small: true, kind: 'ghost' }), K.btn('Clear', function () { X.log.clear(); draw(); }, { small: true, kind: 'danger' })])]));
    host.appendChild(list); draw();
  }

  function systemTab(host, refresh) {
    var e = D.env(), s = D.storageReport(), prob = D.selfCheck(), homes = D.homesMap();
    host.appendChild(K.card('This device', [K.table([{ key: 'k', label: 'Item' }, { key: 'v', label: 'Value' }], [['Game extras version', e.version], ['Viewport', e.viewport + ' at ' + e.dpr + 'x'], ['Touch points', e.touch], ['CPU cores', e.cores || 'unknown'], ['Memory', e.memoryGB ? e.memoryGB + ' GB' : 'unknown'], ['Installed as an app', e.standalone ? 'Yes' : 'No'], ['Offline support', e.serviceWorker ? 'Available' : 'Not available'], ['Durable storage', e.indexedDB ? 'IndexedDB' : 'Not available'], ['Web Audio', e.webAudio ? 'Yes' : 'No']].map(function (r) { return { k: r[0], v: String(r[1]) }; }))]));
    host.appendChild(K.card('Storage', [K.p(s.documents + ' documents, ' + (s.bytes < 1048576 ? Math.round(s.bytes / 1024) + ' KB' : U.round(s.bytes / 1048576, 2) + ' MB') + '. ' + (s.damaged.length ? 'Damaged: ' + s.damaged.join(', ') : 'All documents are intact.'), 'hx-sub')]));
    host.appendChild(K.card('Feature self-check', [K.badge(prob.length ? prob.length + ' problems' : 'Healthy', prob.length ? 'bad' : 'ok')].concat(prob.map(function (p) { return K.p(p, 'hx-sub'); }), [K.p(X.Registry.list().length + ' features, ' + X.Registry.categories().length + ' categories.', 'hx-sub')])));
    host.appendChild(K.card('Where features appear', [K.table([{ key: 's', label: 'Game screen' }, { key: 'f', label: 'Features mounted there' }], Object.keys(homes).sort().map(function (k) { return { s: k, f: homes[k].join(', ') }; }))]));
    host.appendChild(K.row([K.btn('Copy diagnostic report', function () { copy(D.report(), 'Report'); }, { icon: 'copy' })]));
  }

  function perfTab(host, refresh) {
    var out = el('div'), btn = K.btn('Measure for 3 seconds', function () {
      btn.disabled = true; K.clear(out); out.appendChild(K.p('Measuring...', 'hx-sub'));
      D.sample(3000).then(function (f) {
        btn.disabled = false; K.clear(out);
        out.appendChild(K.card('Result', [K.table([{ key: 'k', label: 'Measure' }, { key: 'v', label: 'Value' }], [['Frames per second', f.fps], ['Average frame', f.avg + ' ms'], ['Slowest 5% of frames', f.p95 + ' ms'], ['Worst frame', f.worst + ' ms'], ['Frames over 25 ms', f.dropped + ' of ' + f.n]].map(function (r) { return { k: r[0], v: String(r[1]) }; })),
          K.p(f.fps >= 55 ? 'Smooth.' : f.fps >= 40 ? 'Mostly smooth. Heavy weather or a long session may dip.' : 'Slow. Try turning weather detail down in the Weather Laboratory.', 'hx-sub')]));
      });
    }, { icon: 'play' });
    host.appendChild(K.card('Frame timing', [K.p('Measures how smoothly this screen draws. For a real picture, start a round and use the Weather Laboratory frame governor.', 'hx-sub'), K.row([btn])])); host.appendChild(out);
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'tests', label: 'Tests', build: function (h) { testsTab(h, render); } }, { id: 'log', label: 'Log', build: function (h) { logTab(h, render); } }, { id: 'system', label: 'System', build: function (h) { systemTab(h, render); } }, { id: 'perf', label: 'Performance', build: function (h) { perfTab(h, render); } }], cur || 'tests'); body.appendChild(tabs); }
    render();
  }
  X.register({ id: 'devtools', title: 'Developer Tools', cat: 'System', icon: 'dev', wide: true,
    desc: 'Run the built-in tests, read the log, check the features and storage, and measure frame timing.', keywords: ['debug', 'test', 'log', 'performance', 'fps', 'diagnostics', 'report'], panel: panel });
})(window.FB);
