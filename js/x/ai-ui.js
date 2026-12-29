/*
 * x/ai-ui.js - AI Laboratory panel (Bot / Benchmark / History) and the compact bot card for Settings.
 * Bot level, plan display and auto-restart are the base game's own settings (FB.Settings), so changing them here or in Settings is the same thing.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, AI = X.AI;

  function physicsOptions() { return X.Physics.profiles().map(function (p) { return [p.id, p.name]; }); }

  function botControls() {
    var lv = AI.botSetting('botLevel');
    return [K.chips(Object.keys(AI.LEVELS).map(function (k) { return [k, AI.LEVELS[k]]; }), String(lv), function (v) { AI.botSetting('botLevel', +v); AI.setConfig({ level: +v }); }, 'Bot level'),
      K.toggle('Show the bot plan', AI.botSetting('botVision'), function (v) { AI.botSetting('botVision', v); }, 'Dots show the path it has planned.'),
      K.toggle('Bot restarts itself', AI.botSetting('botAutoRestart'), function (v) { AI.botSetting('botAutoRestart', v); })];
  }

  function botTab(host, refresh) {
    host.appendChild(K.card('Bot', botControls().concat([K.row([K.btn('Watch the bot fly', function () { K.popAll(); AI.watch(); }, { icon: 'play' })]), K.p('Bot rounds are practice: they never count for scores, coins or medals.', 'hx-sub')])));
    host.appendChild(K.card('What it has learned', [K.table([{ key: 'name', label: 'Level' }, { key: 'rounds', label: 'Rounds' }, { key: 'skill', label: 'Skill', fmt: function (v) { return K.bar(v, 1, Math.round(v * 100) + '%'); } }, { key: 'best', label: 'Best' }], AI.learned()),
      K.p('Rookie and Pro improve slowly with practice; Perfect plans every frame and does not need to learn.', 'hx-sub'), K.row([K.btn('Forget learning', function () { K.confirm('Reset what the bot has learned?').then(function (y) { if (y) { AI.forget(); refresh(); } }); }, { kind: 'ghost', small: true })])]));
  }

  function distribution(res) {
    var h = AI.histogram(res.scores, Math.min(10, Math.max(4, res.scores.length)));
    return K.chart({ type: 'bar', series: [{ data: h.counts }], labels: h.counts.map(function (_, i) { return i * h.width; }), yMax: 4, label: 'Score distribution' });
  }
  function resultTable(res, prev) {
    var s = res.summary, p = prev && prev.summary, d = function (a, b, f) { if (!p) return ''; var x = a - b; return (x >= 0 ? ' (+' : ' (') + U.round(x, f || 1) + ')'; };
    return K.table([{ key: 'k', label: 'Measure' }, { key: 'v', label: 'Result' }], [
      { k: 'Rounds', v: s.n + ' of up to ' + res.seconds + ' s' }, { k: 'Average score', v: U.round(s.mean, 1) + (p ? d(s.mean, p.mean) : '') }, { k: 'Median', v: U.round(s.median, 1) }, { k: 'Best / worst', v: s.best + ' / ' + s.worst },
      { k: 'Spread (std dev)', v: U.round(s.std, 1) }, { k: 'Middle half of rounds', v: U.round(s.p25, 1) + ' to ' + U.round(s.p75, 1) }, { k: 'Survived the time limit', v: Math.round(s.survived * 100) + '%' + (p ? d(s.survived * 100, p.survived * 100, 0) : '') }, { k: 'Average flight time', v: U.round(s.seconds, 1) + ' s' }]);
  }

  function benchTab(host, refresh) {
    var c = AI.config(), out = el('div'), prog = el('div'), running = false;
    host.appendChild(K.card('Benchmark setup', [
      K.chips(Object.keys(AI.LEVELS).map(function (k) { return [k, AI.LEVELS[k]]; }), String(c.level), function (v) { AI.setConfig({ level: +v }); }, 'Bot level'),
      K.select('Physics preset', physicsOptions(), c.physics, function (v) { AI.setConfig({ physics: v }); }),
      K.slider('Course difficulty', { min: 0, max: 1, step: 0.05, value: c.difficulty, fmt: function (v) { return Math.round(v * 100) + '%'; }, onChange: function (v) { AI.setConfig({ difficulty: v }); } }),
      K.slider('Rounds', { min: 1, max: AI.MAX_ROUNDS, step: 1, value: c.rounds, onChange: function (v) { AI.setConfig({ rounds: v }); } }),
      K.slider('Longest round', { min: 10, max: AI.MAX_SECONDS, step: 5, value: c.seconds, fmt: function (v) { return v + ' s'; }, onChange: function (v) { AI.setConfig({ seconds: v }); } }),
      K.input('Seed', c.seed, function (v) { AI.setConfig({ seed: v }); }, { max: 20 }), K.p('Same settings and seed always fly the same courses, so two results are directly comparable.', 'hx-sub')]));
    var run = K.btn('Run benchmark', function () {
      if (running) return; running = true; run.disabled = true; K.clear(out); K.clear(prog); var bar = K.bar(0, 1, 'Starting...'); prog.appendChild(bar);
      var prev = AI.config().history[0];
      AI.bench(null, function (done, total) { K.clear(prog); prog.appendChild(K.bar(done / total, 1, done + ' of ' + total + ' rounds')); X.A11y && X.A11y.announce && done === total && X.A11y.announce('Benchmark finished'); }).then(function (res) {
        K.clear(prog); K.clear(out); out.appendChild(K.card('Result: ' + AI.LEVELS[res.level] + ' on ' + X.Physics.get(res.physics).name, [resultTable(res, prev && prev.level === res.level && prev.physics === res.physics ? prev : null), distribution(res)]));
      }, function (e) { K.clear(prog); K.toast(e.message === 'cancelled' ? 'Benchmark cancelled' : 'Benchmark failed: ' + e.message, 'bad'); }).then(function () { running = false; run.disabled = false; });
    }, { icon: 'play' });
    var cancel = K.btn('Cancel', function () { if (running) AI.cancel(); }, { kind: 'ghost' });
    host.appendChild(K.row([run, cancel])); host.appendChild(prog); host.appendChild(out);
    var last = c.history[0]; if (last) { out.appendChild(K.card('Last result (' + AI.LEVELS[last.level] + ', ' + U.fmtDate(last.at) + ')', [resultTable(last), distribution(last)])); }
  }

  function historyTab(host) {
    var h = AI.config().history;
    host.appendChild(K.card('Past benchmarks', [K.table([{ key: 'at', label: 'When', fmt: function (v) { return U.fmtDate(v); } }, { key: 'level', label: 'Bot', fmt: function (v) { return AI.LEVELS[v]; } }, { key: 'physics', label: 'Physics' }, { key: 'summary', label: 'Avg', fmt: function (v) { return U.round(v.mean, 1); } }, { key: 'summary', label: 'Best', fmt: function (v) { return v.best; } }], h, { empty: 'Run a benchmark to see results here.' })]));
    if (h.length >= 2) host.appendChild(K.card('Average over time', [K.chart({ series: [{ data: h.slice().reverse().map(function (r) { return U.round(r.summary.mean, 1); }) }], label: 'Average score per benchmark' })]));
    host.appendChild(K.row([K.btn('Clear history', function () { K.confirm('Delete all benchmark results?').then(function (y) { if (y) { X.Store.update('ai', function (c) { c.history = []; return c; }); X.Bus.emit('ai:config'); } }); }, { kind: 'ghost', small: true })]));
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'bot', label: 'Bot', build: function (h) { botTab(h, render); } }, { id: 'bench', label: 'Benchmark', build: function (h) { benchTab(h, render); } }, { id: 'history', label: 'History', build: historyTab }], cur || 'bot'); body.appendChild(tabs); }
    render();
  }
  function home(host) { var box = el('div'); botControls().forEach(function (n) { box.appendChild(n); }); box.appendChild(K.row([K.btn('Watch the bot', function () { if (FB.Menu && FB.Menu.close) FB.Menu.close(); AI.watch(); }, { icon: 'play', small: true }), K.btn('AI Laboratory', function () { X.Hub.openFeature('ai'); }, { kind: 'ghost', small: true })])); host.appendChild(box); }

  X.register({ id: 'ai', title: 'AI Laboratory', cat: 'Play', icon: 'ai', wide: true,
    desc: 'Watch the bot fly, tune it, and benchmark it on generated courses and physics presets.',
    keywords: ['bot', 'autopilot', 'benchmark', 'machine', 'rookie', 'pro', 'perfect', 'test'], panel: panel, homes: [{ screen: 'Settings', title: 'Bot', build: home }],
    actions: [{ id: 'watch', label: 'Watch the bot fly', run: function () { AI.watch(); } }, { id: 'bench', label: 'Run a bot benchmark', run: function () { X.Hub.openFeature('ai'); } }] });
})(window.FB);
