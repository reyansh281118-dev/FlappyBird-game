/*
 * x/a11y-ui.js - Accessibility Center panel (Profiles / Visual / Input / Contrast check) and the compact card for Settings.
 * Input and feedback switches are the base game's own settings; visual assists are applied by X.A11y.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, A = X.A11y;

  function profilesTab(host, refresh) {
    var cur = A.config().profile, os = A.osPrefers();
    host.appendChild(K.card('One-tap profiles', A.PROFILES.map(function (p) {
      var r = el('div', 'hx-prow'), info = el('div', 'hx-pinfo'); info.appendChild(el('strong', null, p.name + (cur === p.id ? '  (applied)' : ''))); info.appendChild(el('span', 'hx-sub', p.desc)); r.appendChild(info);
      r.appendChild(K.btn(cur === p.id ? 'Applied' : 'Apply', function () { A.applyProfile(p.id); K.toast(p.name + ' applied'); X.A11y.announce(p.name + ' applied'); refresh(); }, { small: true, kind: cur === p.id ? 'ghost' : 'primary', disabled: cur === p.id })); return r;
    })));
    host.appendChild(K.card('Your device', [K.p('Reduced motion: ' + (os.reduceMotion ? 'on' : 'off') + '. High contrast: ' + (os.contrast ? 'on' : 'off') + '.', 'hx-sub'), K.toggle('Follow my device settings', A.config().followOs, function (v) { A.set({ followOs: v }); refresh(); }, 'Uses your phone or browser accessibility preferences automatically.'),
      K.row([K.btn('Match device now', function () { var o = A.matchDevice(); K.toast('Matched: motion ' + (o.reduceMotion ? 'reduced' : 'normal') + ', contrast ' + (o.contrast ? 'high' : 'normal')); refresh(); }, { kind: 'ghost', small: true })])]));
  }

  function visualTab(host, refresh) {
    var c = A.config(); function sw(k, label, hint) { return K.toggle(label, c[k], function (v) { A.set((function (o) { o[k] = v; return o; })({})); }, hint); }
    host.appendChild(K.card('Colour vision', [K.chips(Object.keys(A.CVD).map(function (k) { return [k, A.CVD[k].name]; }), c.cvd, function (v) { A.set({ cvd: v }); }, 'Colour filter'), K.p('A filter on the game picture that shifts colours so pipes, sky and bird separate more clearly. It does not change gameplay.', 'hx-sub')]));
    host.appendChild(K.card('Seeing the pipes', [sw('outline', 'Pipe outlines and gap marker', 'Black and bright outlines on every pipe, and dashed lines marking the next gap.'), K.toggle('Show hitboxes', FB.Settings.values.showHitboxes, function (v) { A.setBase('showHitboxes', v); }, 'Draws the bird and pipe collision boxes (base setting).')]));
    host.appendChild(K.card('Menus and text', [sw('contrast', 'High contrast screens', 'Stronger borders and brighter secondary text in Extras.'), sw('largeText', 'Large text', 'Increases text size in Extras screens.'),
      K.toggle('Reduce motion', FB.Settings.values.reduceMotion || c.reduceMotion, function (v) { A.setBase('reduceMotion', v); A.set({ reduceMotion: v }); }, 'No shake, flashes or trails in the game; no animations in menus. Weather Lab removes lightning flashes and particles too.')]));
  }

  function inputTab(host) {
    var V = FB.Settings.values, b = A.setBase;
    host.appendChild(K.card('Flapping', [K.toggle('Hold to flap', V.holdFlap, function (v) { b('holdFlap', v); }, 'Keep touching or holding to flap repeatedly.'), K.slider('Hold flap rate (per second)', { min: 1, max: 12, step: 1, value: V.holdFlapRate, onChange: function (v) { b('holdFlapRate', v); } }),
      K.slider('Flap cooldown', { min: 0, max: 400, step: 20, value: V.flapCooldown, fmt: function (v) { return v ? v + ' ms' : 'Off'; }, hint: 'Ignores extra taps that come too soon, useful with tremor.', onChange: function (v) { b('flapCooldown', v); } })]));
    host.appendChild(K.card('Pace and feedback', [K.slider('Game speed', { min: 0.4, max: 1, step: 0.05, value: V.timeScale, fmt: function (v) { return Math.round(v * 100) + '%'; }, hint: 'Slows everything down evenly.', onChange: function (v) { b('timeScale', v); } }), K.toggle('Pause automatically when the app is hidden', V.autoPause, function (v) { b('autoPause', v); }),
      K.toggle('Speak the score', V.speakScore, function (v) { b('speakScore', v); }, 'Reads each point aloud for screen reader and low-vision play.'), K.slider('Vibration strength', { min: 0, max: 3, step: 0.25, value: V.hapticScale, fmt: function (v) { return v ? v + 'x' : 'Off'; }, onChange: function (v) { b('hapticScale', v); } })]));
  }

  function contrastTab(host) {
    var rows = A.contrastReport(); host.appendChild(K.card('Contrast of Extras screens', [K.table([{ key: 'name', label: 'Pair' }, { key: 'sw', label: '', fmt: function (v, r) { var s = el('span', 'hx-sw2', 'Aa'); s.style.color = r.fg; s.style.background = r.bg; return s; } }, { key: 'ratio', label: 'Ratio', fmt: function (v, r) { return v.toFixed(1) + ' : 1 (min ' + r.min + ')'; } }, { key: 'pass', label: '', fmt: function (v) { return v ? 'Pass' : 'Fail'; } }], rows),
      K.p('Measured with the WCAG 2 formula from the actual colours used. AA needs 4.5 : 1 for normal text.', 'hx-sub')]));
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'profiles', label: 'Profiles', build: function (h) { profilesTab(h, render); } }, { id: 'visual', label: 'Visual', build: function (h) { visualTab(h, render); } }, { id: 'input', label: 'Input', build: inputTab }, { id: 'contrast', label: 'Contrast', build: contrastTab }], cur || 'profiles'); body.appendChild(tabs); }
    render();
  }
  function home(host) {
    var c = A.config(), box = el('div'); box.appendChild(K.toggle('High contrast screens', c.contrast, function (v) { A.set({ contrast: v }); })); box.appendChild(K.toggle('Large text', c.largeText, function (v) { A.set({ largeText: v }); })); box.appendChild(K.toggle('Pipe outlines', c.outline, function (v) { A.set({ outline: v }); }));
    box.appendChild(K.row([K.btn('Accessibility Center', function () { X.Hub.openFeature('access'); }, { small: true, kind: 'ghost' })])); host.appendChild(box);
  }

  X.register({ id: 'access', title: 'Accessibility Center', cat: 'Personalise', icon: 'access', wide: true,
    desc: 'Colour-vision filters, pipe outlines, high contrast, large text, easier input and one-tap profiles.', keywords: ['contrast', 'colour blind', 'color blind', 'large text', 'motion', 'screen reader', 'hold to flap', 'tremor', 'low vision'], panel: panel, homes: [{ screen: 'Settings', title: 'Accessibility', build: home }] });
})(window.FB);
