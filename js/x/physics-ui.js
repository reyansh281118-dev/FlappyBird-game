/*
 * x/physics-ui.js - Physics Lab panel (Presets / Gravity / Forces / Debugger / Regression) and the compact preset picker used in Settings.
 * Both views read and write the same 'physics' store through X.Physics, so a change made in either place shows up in the other.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, P = X.Physics;

  function presetCards(host, onChange) {
    var st = P.state(), grid = K.grid([], 220);
    P.profiles().forEach(function (p) {
      var on = st.active === p.id;
      var c = K.card(p.name, [K.p(p.desc, 'hx-sub')], { right: on ? K.badge('Active', 'good') : (p.custom ? K.badge('Custom', 'rare') : null) });
      var row = K.row([K.btn(on ? 'Selected' : 'Use', function () { P.setActive(p.id); K.toast(p.name + ' physics on'); onChange(); }, { small: true, disabled: on }),
        K.btn('Edit copy', function () { var d = P.duplicate(p.id); K.toast('Copy created: ' + d.name); P.setActive(d.id); onChange(d.id); }, { small: true, kind: 'ghost' })]);
      if (p.custom) row.appendChild(K.btn('Delete', function () { K.confirm('Delete "' + p.name + '"?', { danger: true, yes: 'Delete' }).then(function (ok) { if (ok) { P.removeCustom(p.id); onChange(); } }); }, { small: true, kind: 'danger' }));
      c.appendChild(row); grid.appendChild(c);
    });
    host.appendChild(grid);
  }

  /* working copy of the active profile that sliders edit; built-ins are copied to a custom profile on the first edit */
  function editable(host, keys, refresh) {
    var cur = P.get(P.state().active);
    if (!cur.custom) { host.appendChild(K.p('"' + cur.name + '" is a built-in preset. Move any slider to edit a personal copy.', 'hx-sub')); }
    keys.forEach(function (k) {
      var f = P.fields[k];
      host.appendChild(K.slider(f.label, { min: f.min, max: f.max, step: (f.max - f.min) / 100, value: cur[k], fmt: function (v) { return f.fmt === '%' ? Math.round(v * 100) + '%' : f.fmt === 'x' ? 'x' + U.round(v, 2) : String(U.round(v, 2)); },
        onChange: function (v) {
          var p = P.get(P.state().active);
          if (!p.custom) { p = P.duplicate(p.id); P.setActive(p.id); }
          p[k] = v; P.saveCustom(p); refresh();
        } }));
    });
  }

  function trajectory(profiles) {
    var cv = el('canvas', 'hx-chart'), W = 520, H = 220, dpr = 1; cv.width = W; cv.height = H; cv.style.aspectRatio = W + '/' + H;
    var c = cv.getContext('2d'); c.fillStyle = '#0f1830'; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#26324d'; for (var i = 1; i < 4; i++) { c.beginPath(); c.moveTo(0, i * H / 4); c.lineTo(W, i * H / 4); c.stroke(); }
    var cols = ['#ffd23f', '#63d2e0', '#ff7a6b'], flaps = [0, 0.55, 1.1, 1.7, 2.3];
    profiles.forEach(function (p, i) {
      var s = P.simulate(p, { flaps: flaps, y0: 320, seconds: 3, floor: 9999, ceiling: -9999, seed: 11, base: { g: 1500, v: 450 } });
      c.strokeStyle = cols[i % 3]; c.lineWidth = 2; c.beginPath();
      s.t.forEach(function (t, j) { var x = t / 3 * W, y = H - 20 - (320 - s.y[j]) * 0.4 - 60; if (j) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke();
      c.fillStyle = cols[i % 3]; c.font = '12px system-ui'; c.fillText(p.name, 8, 16 + i * 15);
    });
    flaps.forEach(function (t) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(t / 3 * W - 1, H - 10, 2, 10); });
    cv.setAttribute('aria-label', 'Trajectory with flaps at the white ticks'); return cv;
  }

  function debuggerTab(host) {
    var all = P.profiles(), sel = [P.state().active, 'classic'], out = el('div', 'hx-tabbody');
    function draw() {
      K.clear(out); var ps = sel.map(P.get); out.appendChild(trajectory(ps));
      var g = window.game, spacing = g && g.pipeSpacing, speed = g && g.pipeSpeedPerSec;
      out.appendChild(K.table([{ key: 'name', label: 'Profile' }, { key: 'rise', label: 'Flap rise (px)' }, { key: 'fall', label: 'Fall 400px (s)' }, { key: 'apex', label: 'Apex at (s)' }],
        ps.map(function (p) { var m = P.metrics(p, spacing, speed); return { name: p.name, rise: Math.round(m.rise), fall: isNaN(m.fallTime400) ? '-' : U.round(m.fallTime400, 2), apex: U.round(m.apexTime, 2) }; })));
      out.appendChild(K.p('Gust, thermal and turbulence forces never exceed ' + Math.round(P.forceCap * 100) + '% of gravity, so no profile can make the game impossible.', 'hx-sub'));
    }
    var opts = all.map(function (p) { return [p.id, p.name]; });
    host.appendChild(K.row([K.select('Compare A', opts, sel[0], function (v) { sel[0] = v; draw(); }), K.select('with B', opts, sel[1], function (v) { sel[1] = v; draw(); })]));
    host.appendChild(K.toggle('Show collision & physics overlay in game', P.state().debug, function (v) { P.setDebug(v); K.toast(v ? 'Overlay on: hitboxes, velocity, force, trajectory' : 'Overlay off'); }, 'Green = bird hitbox, red = nearest pipe rectangles, yellow = velocity, blue = force, dotted = predicted path.'));
    host.appendChild(out); draw();
  }

  function regressionTab(host) {
    var out = el('div', 'hx-tabbody'), btn = K.btn('Run physics regression tests', function () {
      btn.disabled = true; K.clear(out); out.appendChild(K.p('Running...'));
      X.Test.run('physics').then(function (r) {
        K.clear(out); out.appendChild(K.badge(r.passed + ' / ' + r.total + ' passed', r.passed === r.total ? 'good' : 'bad'));
        out.appendChild(K.table([{ key: 'name', label: 'Test' }, { key: 'ok', label: 'Result', fmt: function (v) { return v ? 'pass' : 'FAIL'; } }, { key: 'error', label: 'Details' }], r.results)); btn.disabled = false;
      });
    });
    host.appendChild(K.p('Checks determinism, frame-rate independence, the analytic flap apex, bounded forces, hostile-import rejection and a live round under four presets.', 'hx-sub'));
    host.appendChild(btn); host.appendChild(out);
  }

  function panel(host) {
    var body = el('div');
    function render() {
      K.clear(body);
      body.appendChild(K.tabs([
        { id: 'presets', label: 'Presets', build: function (h) {
          var st = P.state();
          h.appendChild(K.chips([['any', 'Normal'], ['easy', 'Easy'], ['normal', 'Medium'], ['hard', 'Hard'], ['expert', 'Expert']], st.difficulty, function (v) { P.setDifficulty(v); }, 'Difficulty scaling of the forces'));
          h.appendChild(K.p('Difficulty scales gusts, drag and gravity changes of the selected preset. Classic and fixed-rule modes (Hard, Worlds, levels) are never changed.', 'hx-sub'));
          presetCards(h, render);
          h.appendChild(K.row([K.btn('Import profile', function () { K.pickFile('.json,application/json', true).then(function (f) { if (!f) return; var r = P.importText(f.text); K.toast(r.ok ? 'Imported ' + r.profile.name : r.error, r.ok ? 'good' : 'bad'); render(); }); }, { kind: 'ghost' }),
            K.btn('Export active', function () { K.download('physics-' + P.state().active + '.json', P.exportText(P.state().active)); }, { kind: 'ghost' })]));
        } },
        { id: 'gravity', label: 'Gravity', build: function (h) {
          h.appendChild(K.select('Gravity mode', P.modes.map(function (m) { return [m, m]; }), P.get(P.state().active).gravityMode, function (v) {
            var p = P.get(P.state().active); if (!p.custom) { p = P.duplicate(p.id); P.setActive(p.id); } p.gravityMode = v; P.saveCustom(p); render();
          }));
          h.appendChild(K.p('constant: plain gravity - pulse: gravity throbs - altitude: lighter near the top - flip: a weightless window every period.', 'hx-sub'));
          editable(h, ['gravityScale', 'flapScale', 'modeAmp', 'modePeriod', 'hitboxScale'], function () { });
        } },
        { id: 'forces', label: 'Forces', build: function (h) { editable(h, ['airDragLinear', 'airDragQuadratic', 'windHead', 'gustStrength', 'gustPeriod', 'turbulence', 'thermals'], function () { }); } },
        { id: 'debug', label: 'Debugger', build: debuggerTab },
        { id: 'reg', label: 'Regression', build: regressionTab }
      ], 'presets'));
    }
    render(); host.appendChild(body);
    var off = X.Bus.on('physics:active', function () { /* other entry point changed the profile */ if (body.isConnected) render(); else off(); });
  }

  function home(host) {
    var chips = el('div'), st = P.state();
    function r() { K.clear(chips); chips.appendChild(K.select('Physics preset', P.profiles().map(function (p) { return [p.id, p.name]; }), P.state().active, function (v) { P.setActive(v); K.toast('Physics: ' + P.get(v).name); }));
      chips.appendChild(K.p(P.get(P.state().active).desc + (P.state().difficulty !== 'any' ? ' (' + P.state().difficulty + ' scaling)' : ''), 'hx-sub')); }
    r(); host.appendChild(chips); void st;
    var off = X.Bus.on('physics:active', function () { if (chips.isConnected) r(); else off(); });
  }

  X.register({ id: 'physics', title: 'Physics Lab', cat: 'Gameplay', icon: 'physics', wide: true,
    desc: 'Gravity profiles, air resistance, wind, simulator, collision debugger and regression tests.',
    keywords: ['gravity', 'drag', 'wind', 'flap', 'moon', 'debug', 'hitbox', 'simulation'], panel: panel,
    homes: [{ screen: 'Settings', title: 'Physics presets', build: home }],
    actions: [{ id: 'moon', label: 'Apply Moon gravity', run: function () { P.setActive('moon'); K.toast('Moon physics on'); } }, { id: 'classic', label: 'Reset physics to Classic', run: function () { P.setActive('classic'); K.toast('Classic physics'); } }] });
})(window.FB);
