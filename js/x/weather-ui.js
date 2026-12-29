/*
 * x/weather-ui.js - Weather Laboratory panel (Presets / Tune / Fairness) and the compact card on the World & Environment screen.
 * Both read and write X.Weather.config(), so they always agree. "Try" starts a practice round with a preset without saving it.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, Wx = X.Weather;

  /* small static preview of an effective setting: sky, clouds, fog gradient, sand streaks, season dots */
  function preview(wx, t) {
    var cv = el('canvas', 'hx-chart'), W = 260, H = 110, c; cv.width = W; cv.height = H; cv.style.aspectRatio = W + '/' + H; c = cv.getContext('2d');
    var P = Wx.params(wx, t == null ? 30 : t, { reduceMotion: false }), sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, wx.base === 4 || wx.storm > 0 ? '#6d7b92' : '#78bff0'); sky.addColorStop(1, wx.base === 4 || wx.storm > 0 ? '#9aa6b8' : '#cdeaf9'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,' + (0.35 + P.clouds * 0.45).toFixed(2) + ')'; for (var i = 0; i < 2 + Math.round(P.clouds * 5); i++) { var x = (i * 71 + 20) % W, y = 14 + (i % 3) * 18; c.beginPath(); c.arc(x, y, 11, 0, 6.3); c.arc(x + 16, y - 5, 14, 0, 6.3); c.arc(x + 32, y, 11, 0, 6.3); c.fill(); }
    c.fillStyle = '#6bbf59'; c.fillRect(0, H - 16, W, 16); c.fillStyle = '#4caf50'; c.fillRect(150, 0, 22, 40); c.fillRect(150, 66, 22, H - 82);
    if (wx.base === 1 || wx.base === 3) { c.strokeStyle = 'rgba(210,225,255,.75)'; c.beginPath(); for (var r = 0; r < 26 * wx.amount; r++) { var rx = (r * 37) % W, ry = (r * 53) % (H - 16); c.moveTo(rx, ry); c.lineTo(rx - 3, ry + 9); } c.stroke(); }
    if (wx.base === 2) { c.fillStyle = '#fff'; for (var s = 0; s < 22 * wx.amount; s++) c.fillRect((s * 41) % W, (s * 29) % (H - 16), 2, 2); }
    if (P.fog > 0) { var g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(228,234,240,' + (P.fog * 0.12) + ')'); g.addColorStop(0.45, 'rgba(228,234,240,' + (P.fog * 0.2) + ')'); g.addColorStop(1, 'rgba(228,234,240,' + P.fog + ')'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    if (P.sand > 0) { var g2 = c.createLinearGradient(0, 0, W, 0); g2.addColorStop(0, 'rgba(214,168,96,' + (P.sand * 0.12) + ')'); g2.addColorStop(1, 'rgba(214,168,96,' + P.sand + ')'); c.fillStyle = g2; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(236,200,130,.6)'; c.beginPath(); for (var k = 0; k < 20; k++) { var sx = (k * 47) % W, sy = (k * 31) % (H - 16); c.moveTo(sx, sy); c.lineTo(sx + 22, sy + 1); } c.stroke(); }
    if (P.season !== 'none') { c.fillStyle = { spring: '#ffaacd', summer: '#fff09a', autumn: '#d66a20', winter: '#fff' }[P.season] || '#fff'; for (var d = 0; d < 14; d++) c.fillRect((d * 53) % W, (d * 37) % (H - 16), 4, 3); }
    if (wx.storm > 0) { c.strokeStyle = '#fffbd0'; c.lineWidth = 2; c.beginPath(); c.moveTo(60, 0); c.lineTo(52, 30); c.lineTo(64, 44); c.lineTo(54, 78); c.stroke(); }
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Preview of ' + wx.id); return cv;
  }

  function presetsTab(host, refresh) {
    var cfg = Wx.config(), fav = cfg.favourites, grid = K.grid([], 220);
    Wx.presets().forEach(function (p) {
      var on = cfg.enabled && cfg.preset === p.id, card = el('div', 'hx-wxcard' + (on ? ' on' : ''));
      card.appendChild(preview(Wx.effective({ preset: p.id, fog: -1, sand: -1, clouds: -1, storm: -1, wind: -1, season: 'none', cycle: false, cycleSeconds: 120, fronts: false, transitions: false, quality: 'auto', seed: 'x' })));
      var head = el('div', 'hx-row hx-between'); head.appendChild(el('strong', null, p.name)); var st = el('button', 'hx-star' + (fav.indexOf(p.id) >= 0 ? ' on' : ''), null, { type: 'button', 'aria-label': (fav.indexOf(p.id) >= 0 ? 'Remove ' : 'Add ') + p.name + ' favourites', 'aria-pressed': fav.indexOf(p.id) >= 0 });
      st.appendChild(X.icon('star', 18)); st.addEventListener('click', function () { Wx.toggleFavourite(p.id); refresh(); }); head.appendChild(st); card.appendChild(head);
      card.appendChild(el('span', 'hx-sub', p.desc));
      card.appendChild(K.row([K.btn(on ? 'In use' : 'Use', function () { Wx.setConfig({ enabled: true, preset: p.id }); K.toast(p.name + ' is now your weather'); refresh(); }, { small: true, kind: on ? 'ghost' : 'primary', disabled: on }), K.btn('Try', function () { K.popAll(); Wx.tryPreset(p.id); }, { small: true, kind: 'ghost', icon: 'play' })]));
      grid.appendChild(card);
    });
    host.appendChild(K.card('Status', [K.toggle('Use Weather Lab', cfg.enabled, function (v) { Wx.setConfig({ enabled: v }); refresh(); }, 'Off = the sky and weather chosen in Settings apply as before.'), K.p('Now: ' + Wx.summary(cfg), 'hx-sub')]));
    host.appendChild(K.card('Presets', [grid]));
  }

  function tuneTab(host, refresh) {
    var cfg = Wx.config(), wx = Wx.effective(cfg), pv = el('div');
    function redraw() { K.clear(pv); pv.appendChild(preview(Wx.effective(Wx.config()))); }
    function sl(label, key, hint) { return K.slider(label, { min: 0, max: 1, step: 0.05, value: wx[key], hint: hint, fmt: function (v) { return Math.round(v * 100) + '%'; }, onChange: function (v) { Wx.setConfig({ enabled: true, [key]: v }); redraw(); } }); }
    redraw(); host.appendChild(K.card('Preview', [pv]));
    host.appendChild(K.card('Effects (' + wx.id + ')', [sl('Fog', 'fog', 'Far pipes fade; the area near the bird stays clear.'), sl('Sandstorm', 'sand', 'Warm haze with sand streaks.'), sl('Clouds', 'clouds'), sl('Thunderstorm', 'storm', 'Lightning at most once every 2.6 seconds.'), sl('Wind gusts', 'wind', 'Gentle vertical gusts, capped at 20% of gravity.'),
      K.row([K.btn('Reset sliders to preset', function () { Wx.setConfig({ fog: -1, sand: -1, clouds: -1, storm: -1, wind: -1 }); refresh(); }, { kind: 'ghost', small: true })])]));
    host.appendChild(K.card('Season and time', [K.chips(Object.keys(Wx.SEASONS).map(function (k) { return [k, Wx.SEASONS[k]]; }), cfg.season, function (v) { Wx.setConfig({ enabled: true, season: v }); redraw(); }, 'Season'),
      K.toggle('Day and night cycle', cfg.cycle, function (v) { Wx.setConfig({ cycle: v }); }, 'Sun, moon and sky light change during a round.'),
      K.slider('Cycle length', { min: 30, max: 600, step: 10, value: cfg.cycleSeconds, fmt: function (v) { return v + ' s'; }, onChange: function (v) { Wx.setConfig({ cycleSeconds: v }); } }),
      K.toggle('Weather fronts', cfg.fronts, function (v) { Wx.setConfig({ fronts: v }); }, 'Intensity slowly swells and fades.'),
      K.toggle('Fade in at round start', cfg.transitions, function (v) { Wx.setConfig({ transitions: v }); })]));
    host.appendChild(K.card('Quality', [K.chips([['auto', 'Auto'], ['low', 'Low'], ['high', 'High']], cfg.quality, function (v) { Wx.setConfig({ quality: v }); }, 'Quality'), K.input('Weather seed (lightning and gust pattern)', cfg.seed, function (v) { Wx.setConfig({ seed: v }); }, { max: 20 }),
      K.p('Auto lowers particle counts when the frame rate drops. Reduce motion (Settings or Accessibility) removes particles and lightning flashes.', 'hx-sub')]));
  }

  function fairnessTab(host) {
    var wx = Wx.effective(Wx.config()), mx = 0, i; for (i = 0; i < 3000; i++) mx = Math.max(mx, Math.abs(Wx.gust(wx, i / 20)));
    host.appendChild(K.card('Fairness guarantees', [K.table([{ key: 'k', label: 'Rule' }, { key: 'v', label: 'Value' }], [
      { k: 'Largest gust in your current setup', v: U.round(mx * 100, 1) + '% of gravity (hard cap ' + Wx.MAX_GUST * 100 + '%)' },
      { k: 'Highest fog / sand opacity', v: Math.round(Wx.MAX_OBSCURE * 100) + '% (far side only)' },
      { k: 'Clear area around the bird', v: 'About 28% of the screen width ahead' },
      { k: 'Lightning', v: 'At most one flash per ' + Wx.MIN_STRIKE_GAP + ' s, opacity up to ' + Math.round(Wx.MAX_FLASH * 100) + '%' },
      { k: 'Fixed-rule modes', v: 'Hard Mode, challenge worlds and levels ignore Weather Lab gameplay effects' },
      { k: 'Replays', v: 'Weather is a function of the round clock, so a replay looks the same' }]),
    K.p('Gusts are the only effect that touches the bird. Everything else is visual.', 'hx-sub')]));
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'presets', label: 'Presets', build: function (h) { presetsTab(h, render); } }, { id: 'tune', label: 'Tune', build: function (h) { tuneTab(h, render); } }, { id: 'fair', label: 'Fairness', build: fairnessTab }], cur || 'presets'); body.appendChild(tabs); }
    render();
  }

  function home(host) {
    var box = el('div');
    function r() {
      K.clear(box); var cfg = Wx.config();
      box.appendChild(K.toggle('Use Weather Lab', cfg.enabled, function (v) { Wx.setConfig({ enabled: v }); }, 'Fog, sandstorms, thunder, seasons and a day-night cycle.'));
      box.appendChild(K.select('Weather Lab preset', Wx.presets().map(function (p) { return [p.id, p.name]; }), cfg.preset, function (v) { Wx.setConfig({ enabled: true, preset: v }); }));
      box.appendChild(K.row([K.btn('Try it', function () { if (FB.Menu && FB.Menu.close) FB.Menu.close(); K.popAll(); Wx.tryPreset(Wx.config().preset); }, { icon: 'play', small: true }), K.btn('Open Weather Lab', function () { X.Hub.openFeature('weather'); }, { kind: 'ghost', small: true })]));
    }
    r(); host.appendChild(box); var off = X.Bus.on('weather:config', function () { if (box.isConnected) { if (!box.contains(document.activeElement)) r(); } else off(); });
  }

  X.register({ id: 'weather', title: 'Weather Laboratory', cat: 'Environment', icon: 'weather', wide: true,
    desc: 'Fog, sandstorms, thunder, clouds, seasons and a day-night cycle with fairness limits.',
    keywords: ['rain', 'snow', 'fog', 'storm', 'lightning', 'sand', 'season', 'wind', 'night', 'sky'], panel: panel,
    homes: [{ screen: 'World & Environment', title: 'Weather Lab', build: home }],
    actions: [{ id: 'thunder', label: 'Try a thunderstorm', run: function () { K.popAll(); Wx.tryPreset('thunder'); } }, { id: 'fog', label: 'Try dense fog', run: function () { K.popAll(); Wx.tryPreset('fog'); } }] });
})(window.FB);
