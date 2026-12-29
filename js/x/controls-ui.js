/*
 * x/controls-ui.js - Controls Center panel (Keys / Gamepad / Haptics / Test). Settings-style feature, mounted in Settings > Labs.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, el = K.el, C = X.Controls;

  /* ask for one key press; resolves the key code, or undefined when cancelled */
  function capture(title) {
    return new Promise(function (resolve) {
      var done = false; function finish(v) { if (done) return; done = true; window.removeEventListener('keydown', on, true); resolve(v); }
      function on(e) { if (e.code === 'Escape') { finish(undefined); return; } e.preventDefault(); e.stopPropagation(); finish(e.code); var s = document.querySelectorAll('.hx-scrim'); if (s.length) { var b = s[s.length - 1].querySelector('button'); if (b) b.click(); } }
      window.addEventListener('keydown', on, true);
      K.modal({ title: title, body: 'Press the key you want to use. Esc cancels.', buttons: [{ label: 'Cancel', kind: 'ghost', value: undefined }] }).then(function () { finish(undefined); });
    });
  }

  function keyList(role, refresh) {
    var c = C.get(), list = role === 'pause' ? c.pauseKeys : c.flapKeys, builtin = role === 'pause' ? C.BUILTIN_PAUSE : C.BUILTIN_FLAP, box = el('div', 'hx-col');
    box.appendChild(K.row(builtin.map(function (k) { return K.badge(C.label(k) + ' (built in)'); }).concat(list.map(function (k) { return K.btn(C.label(k) + '  \u00d7', function () { C.remove(k, role); refresh(); }, { small: true, kind: 'ghost', label: 'Remove ' + C.label(k) }); }))));
    box.appendChild(K.row([K.btn('Add a key', function () { capture(role === 'pause' ? 'Add a pause key' : 'Add a flap key').then(function (code) { if (!code) return; var r = C.add(code, role); if (!r.ok) K.toast(r.error, 'bad'); else K.toast(C.label(code) + ' added'); refresh(); }); }, { small: true, disabled: list.length >= C.MAX_KEYS })]));
    return box;
  }

  function keysTab(host, refresh) {
    host.appendChild(K.card('Flap keys', [K.p('Space, Up arrow, Enter and tapping always work. Add up to four more.', 'hx-sub'), keyList('flap', refresh)]));
    host.appendChild(K.card('Pause keys', [K.p('P and Esc always pause. Add more if you like.', 'hx-sub'), keyList('pause', refresh)]));
    host.appendChild(K.row([K.btn('Reset controls', function () { K.confirm('Put every control back to its default?', { yes: 'Reset' }).then(function (y) { if (y) { C.reset(); refresh(); } }); }, { kind: 'ghost' })]));
  }
  /* Gamepad and vibration are settings of the base game; this panel reads and writes those same settings. */
  function padTab(host) {
    var set = FB.Settings.values;
    var connected = FB.Gamepad && FB.Gamepad.connected();
    host.appendChild(K.card('Gamepad', [
      K.toggle('Use a gamepad', !!set.gamepad, function (v) {
        FB.Settings.set('gamepad', v);
      }, 'Button A flaps and starts rounds, Start pauses, Select restarts, X uses the bird ability and B goes back.'),
      K.p(connected ? 'A controller is connected.' : 'No controller detected. Connect one and press any button.', 'hx-sub')
    ]));
  }

  function hapticTab(host) {
    var set = FB.Settings.values;
    var can = !!navigator.vibrate;
    host.appendChild(K.card('Vibration', [
      K.p(can ? 'Short vibrations on phones that support them.' : 'This device or browser does not support vibration.', 'hx-sub'),
      K.toggle('Vibrate', !!set.hapticFeedback, function (v) {
        FB.Settings.set('hapticFeedback', v);
      }),
      K.slider('Strength', {
        min: 0.25, max: 3, step: 0.25, value: set.hapticScale,
        fmt: function (v) { return Math.round(v * 100) + '%'; },
        onChange: function (v) { FB.Settings.set('hapticScale', v); }
      }),
      K.toggle('Vibrate on points', !!set.hapticOnScore, function (v) {
        FB.Settings.set('hapticOnScore', v);
      }),
      K.row([K.btn('Try it', function () {
        if (can) {
          navigator.vibrate(60);
        } else {
          K.toast('Not supported here', 'bad');
        }
      }, { small: true, kind: 'ghost' })])
    ]));
  }

  function testTab(host) {
    var out = el('div', 'hx-kpi'), strong = el('strong', null, '-'), note = el('span', 'hx-sub', 'Press any key or gamepad button.'); out.appendChild(strong); out.appendChild(note); host.appendChild(K.card('Input test', [out, K.p('Shows what the game receives. Keys you have bound are marked.', 'hx-sub')]));
    function on(e) { e.preventDefault(); strong.textContent = C.label(e.code); var a = C.action(e.code), b = C.BUILTIN_FLAP.indexOf(e.code) >= 0 ? 'flap' : C.BUILTIN_PAUSE.indexOf(e.code) >= 0 ? 'pause' : ''; note.textContent = a ? 'Bound to ' + a : b ? 'Built in: ' + b : 'Not used by the game'; }
    window.addEventListener('keydown', on); var obs = new MutationObserver(function () { if (!document.body.contains(out)) { window.removeEventListener('keydown', on); obs.disconnect(); } }); obs.observe(document.body, { childList: true, subtree: true });
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'keys', label: 'Keys', build: function (h) { keysTab(h, render); } }, { id: 'pad', label: 'Gamepad', build: padTab }, { id: 'haptic', label: 'Haptics', build: hapticTab }, { id: 'test', label: 'Test', build: testTab }], cur || 'keys'); body.appendChild(tabs); }
    render();
  }
  function home(host) { var c = C.get(); host.appendChild(K.p('Extra flap keys: ' + (c.flapKeys.map(C.label).join(', ') || 'none') + '. Gamepad ' + (FB.Settings.values.gamepad ? 'on' : 'off') + '.', 'hx-sub')); host.appendChild(K.row([K.btn('Open Controls Center', function () { X.Hub.openFeature('controls'); }, { small: true, kind: 'ghost' })])); }
  X.register({ id: 'controls', title: 'Controls Center', cat: 'Personalise', icon: 'controls', wide: true,
    desc: 'Extra flap and pause keys, plus the gamepad and vibration settings in one place.', keywords: ['keyboard', 'keys', 'gamepad', 'controller', 'haptics', 'vibration', 'bind'], panel: panel, homes: [{ screen: 'Settings', title: 'Controls', build: home }] });
})(window.FB);
