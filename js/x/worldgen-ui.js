/*
 * x/worldgen-ui.js - World Generator panel (Create / Layout debugger / Seeds) and the compact "Generated worlds" card for the Worlds screen.
 * Reads and writes the same 'world' store through X.World, so both entry points always show the same seed, biome and difficulty.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, W = X.World;

  function difficultyLabel(d) { return d < 0.2 ? 'Relaxed' : d < 0.45 ? 'Easy' : d < 0.7 ? 'Medium' : d < 0.9 ? 'Hard' : 'Extreme'; }

  function biomeCards(cfg, onPick) {
    var grid = K.grid([], 150);
    W.biomes().forEach(function (b) {
      var on = cfg.biome === b.id, sw = el('span', 'hx-swatch'); sw.style.background = 'linear-gradient(180deg,' + b.sky + ' 0%,' + b.sky + ' 62%,' + b.tint + ' 62%)';
      var btn = el('button', 'hx-biome' + (on ? ' on' : ''), null, { type: 'button', 'aria-pressed': on, 'aria-label': b.name + '. ' + b.desc });
      btn.appendChild(sw); btn.appendChild(el('strong', null, b.name)); btn.appendChild(el('span', 'hx-sub', b.desc));
      btn.addEventListener('click', function () { onPick(b.id); }); grid.appendChild(btn);
    });
    return grid;
  }

  /* canvas plot of the next gaps and the safe step limit */
  function plot(list, cap) {
    var cv = el('canvas', 'hx-chart'), Wd = 520, H = 180; cv.width = Wd; cv.height = H; cv.style.aspectRatio = Wd + '/' + H; var c = cv.getContext('2d');
    c.fillStyle = '#0f1830'; c.fillRect(0, 0, Wd, H); var n = list.length, dx = Wd / Math.max(1, n - 1);
    list.forEach(function (e, i) { if (!i) return; var a = list[i - 1], d = Math.abs(e.frac - a.frac), ok = d <= cap.maxStep + 1e-9; c.strokeStyle = ok ? (d > cap.maxStep * 0.8 ? '#ffd23f' : '#6fe39a') : '#ff6b5e'; c.lineWidth = 3; c.beginPath(); c.moveTo((i - 1) * dx, 10 + a.frac * (H - 20)); c.lineTo(i * dx, 10 + e.frac * (H - 20)); c.stroke(); });
    list.forEach(function (e, i) { c.fillStyle = '#e8eefc'; c.fillRect(i * dx - 2, 10 + e.frac * (H - 20) - 2, 4, 4); });
    cv.setAttribute('aria-label', 'Gap heights of the next ' + n + ' pipes'); return cv;
  }

  function createTab(host, refresh) {
    var cfg = W.config();
    var seed = K.input('Seed (any text)', cfg.seed, function (v) { W.setConfig({ seed: v }); refresh(); }, { max: 24 });
    var row = K.row([K.btn('Randomise', function () { W.setConfig({ seed: W.randomSeed() }); refresh(); }, { kind: 'ghost', icon: 'play' }),
      K.btn('Copy share code', function () { var code = W.shareCode(); try { navigator.clipboard.writeText(code); K.toast('Copied: ' + code); } catch (e) { K.prompt('Share code', code, { title: 'Share code', max: 120 }); } }, { kind: 'ghost' }),
      K.btn('Paste code', function () { K.prompt('Paste a share code (FBW1-...)', '', { title: 'Load a world code', max: 120 }).then(function (v) { if (v === undefined) return; var p = W.parseCode(v); if (!p) K.toast('That is not a valid world code.', 'bad'); else { W.setConfig(p); K.toast('World loaded'); refresh(); } }); }, { kind: 'ghost' })]);
    host.appendChild(K.card('Seed', [seed, row, K.p('The same seed, biome and difficulty always create the same course on every device.', 'hx-sub')]));
    host.appendChild(K.card('Biome', [biomeCards(cfg, function (id) { W.setConfig({ biome: id }); refresh(); })]));
    host.appendChild(K.card('Difficulty and length', [
      K.slider('Difficulty: ' + difficultyLabel(cfg.difficulty), { min: 0, max: 1, step: 0.01, value: cfg.difficulty, fmt: function (v) { return Math.round(v * 100) + '%'; }, onChange: function (v) { W.setConfig({ difficulty: v }); refresh(); } }),
      K.toggle('Endless world', cfg.endless, function (v) { W.setConfig({ endless: v }); refresh(); }, 'Keeps generating forever. Off = a finite course of the chosen length that repeats an easy tail.'),
      cfg.endless ? null : K.slider('Course length (pipes)', { min: 10, max: 200, step: 5, value: cfg.length, onChange: function (v) { W.setConfig({ length: v }); } }),
      K.toggle('Biome colour transitions', cfg.transitions, function (v) { W.setConfig({ transitions: v }); }, 'A soft tint of the next biome fades in every 25 points.')
    ]));
    host.appendChild(K.row([K.btn('Play this world', function () { K.popAll(); W.play(); }, { icon: 'play' })]));
  }

  function debugTab(host) {
    var cfg = W.config(), cap = W.stepCap(cfg.difficulty), list = W.generate({ length: 48 }), an = W.analyse(list, cap);
    host.appendChild(K.card('Next 48 gaps', [plot(list, cap), K.p('Green = easy step, yellow = close to the safe limit, red would be impassable (never produced).', 'hx-sub')]));
    host.appendChild(K.card('Passability proof', [K.table([{ key: 'k', label: 'Measure' }, { key: 'v', label: 'Value' }], [
      { k: 'Time between pipes', v: U.round(cap.T, 2) + ' s' }, { k: 'Travel range of a gap', v: Math.round(cap.range) + ' px' },
      { k: 'Max climb between pipes', v: Math.round(cap.upPx) + ' px' }, { k: 'Max drop between pipes', v: Math.round(cap.downPx) + ' px' }, { k: 'Safety share used', v: Math.round(cap.share * 100) + '%' },
      { k: 'Largest step in the preview', v: U.round(an.maxStep * 100, 1) + '% of range (limit ' + U.round(an.cap * 100, 1) + '%)' }, { k: 'Average step', v: U.round(an.avgStep * 100, 1) + '%' }, { k: 'Smallest margin', v: U.round(an.minMargin * 100, 1) + '%' },
      { k: 'Result', v: an.passable ? 'Passable' : 'NOT passable' }]), K.p('The limit uses the live physics profile, so a heavier or lighter preset changes it.', 'hx-sub')]));
    var kinds = {}; list.forEach(function (e) { kinds[e.kind] = (kinds[e.kind] || 0) + 1; });
    host.appendChild(K.card('Patterns used', [K.row(Object.keys(kinds).map(function (k) { return K.badge(k + ' x' + kinds[k], 'rare'); }))]));
  }

  function seedsTab(host, refresh) {
    var hist = W.config().history;
    host.appendChild(K.card('Recent worlds', [K.table([{ key: 'seed', label: 'Seed' }, { key: 'biome', label: 'Biome' }, { key: 'at', label: 'Played', fmt: function (v) { return U.fmtDate(v); } }, { key: 'go', label: '', fmt: function (v, r) { return K.btn('Load', function () { W.setConfig({ seed: r.seed, biome: r.biome }); refresh(); }, { small: true, kind: 'ghost' }); } }], hist, { empty: 'Worlds you play appear here.' })]));
  }

  function panel(host) {
    var body = el('div'); host.appendChild(body); var tabs;
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'create', label: 'Create', build: function (h) { createTab(h, render); } }, { id: 'debug', label: 'Layout debugger', build: debugTab }, { id: 'seeds', label: 'Seeds', build: function (h) { seedsTab(h, render); } }], cur || 'create'); body.appendChild(tabs); }
    render(); var off = X.Bus.on('world:config', function () { if (!body.isConnected) off(); });
  }

  function home(host) {
    var box = el('div');
    function r() {
      K.clear(box); var cfg = W.config();
      box.appendChild(K.input('Seed', cfg.seed, function (v) { W.setConfig({ seed: v }); }, { max: 24 }));
      box.appendChild(K.select('Biome', W.biomes().map(function (b) { return [b.id, b.name]; }), cfg.biome, function (v) { W.setConfig({ biome: v }); }));
      box.appendChild(K.slider('Difficulty', { min: 0, max: 1, step: 0.01, value: cfg.difficulty, fmt: function (v) { return difficultyLabel(v); }, onChange: function (v) { W.setConfig({ difficulty: v }); } }));
      box.appendChild(K.btn('Play generated world', function () { if (FB.Menu && FB.Menu.close) FB.Menu.close(); K.popAll(); W.play(); }, { icon: 'play' }));
    }
    r(); host.appendChild(box); var off = X.Bus.on('world:config', function () { if (box.isConnected) { if (!box.contains(document.activeElement)) r(); } else off(); });
  }

  X.register({ id: 'worldgen', title: 'World Generator', cat: 'Gameplay', icon: 'world', wide: true,
    desc: 'Endless seeded worlds with nine biomes, decorations, difficulty curve and a passability proof.',
    keywords: ['seed', 'biome', 'procedural', 'endless', 'layout', 'terrain', 'desert', 'arctic', 'volcano'], panel: panel,
    homes: [{ screen: 'Worlds', title: 'Generated worlds', build: home }],
    actions: [{ id: 'random', label: 'Play a random generated world', run: function () { W.setConfig({ seed: W.randomSeed() }); K.popAll(); W.play(); } }] });
})(window.FB);
