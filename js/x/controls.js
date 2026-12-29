/*
 * x/controls.js - Controls Center logic: extra flap keys and pause keys. The base input layer is left alone (Space, Up arrow, Enter and
 * touch keep working); these are additions that call the game's own handleGameplayTap, so a flap made with any key is the same flap.
 * Gamepad and vibration are NOT re-implemented here: the base game already has them (js/gamepad.js, the Feel haptics), so the Controls
 * Center only shows and changes those existing settings. Everything is validated: only plain key codes are accepted.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;
  var DEF = { flapKeys: ['KeyW'], pauseKeys: [] };
  X.Store.define('controls', { version: 1, def: DEF });

  var BUILTIN_FLAP = ['Space', 'ArrowUp', 'Enter', 'NumpadEnter'], BUILTIN_PAUSE = ['KeyP', 'Escape'];
  var RESERVED = /^(F\d{1,2}|Tab|MetaLeft|MetaRight|ContextMenu|ControlLeft|ControlRight|AltLeft|AltRight|CapsLock|PrintScreen|Pause|ScrollLock|NumLock|Insert|Delete|Home|End|PageUp|PageDown|Backspace|Escape)$/;
  var VALID = /^(Key[A-Z]|Digit\d|Numpad\d|NumpadAdd|NumpadSubtract|NumpadMultiply|NumpadDivide|NumpadDecimal|Arrow(Up|Down|Left|Right)|Space|Enter|NumpadEnter|Shift(Left|Right)|Backquote|Minus|Equal|Bracket(Left|Right)|Semicolon|Quote|Comma|Period|Slash|Backslash)$/;

  var C = X.Controls = {
    BUILTIN_FLAP: BUILTIN_FLAP, BUILTIN_PAUSE: BUILTIN_PAUSE, MAX_KEYS: 4,
    get: function () { return clean(X.Store.get('controls')); },
    set: function (patch) { var c = clean(Object.assign({}, C.get(), patch)); X.Store.set('controls', c); X.Bus.emit('controls:change', c); return c; },
    reset: function () { X.Store.set('controls', clean(DEF)); X.Bus.emit('controls:change', C.get()); },
    /* why a key cannot be used, or '' when it can. `role` is 'flap' or 'pause'. */
    refuse: function (code, role) {
      code = String(code || ''); if (RESERVED.test(code)) return 'That key is reserved by the browser or the game.'; if (!VALID.test(code)) return 'That key cannot be used.';
      var c = C.get(), mine = role === 'pause' ? c.pauseKeys : c.flapKeys, other = role === 'pause' ? c.flapKeys.concat(BUILTIN_FLAP) : c.pauseKeys.concat(BUILTIN_PAUSE);
      if (mine.indexOf(code) >= 0) return 'Already added.'; if (role === 'pause' ? BUILTIN_PAUSE.indexOf(code) >= 0 : BUILTIN_FLAP.indexOf(code) >= 0) return 'The game already uses that key.';
      if (other.indexOf(code) >= 0) return 'That key does another job.'; if (mine.length >= C.MAX_KEYS) return 'Up to ' + C.MAX_KEYS + ' extra keys.'; return '';
    },
    add: function (code, role) { var why = C.refuse(code, role); if (why) return { ok: false, error: why }; var c = C.get(), k = role === 'pause' ? 'pauseKeys' : 'flapKeys', p = {}; p[k] = c[k].concat([code]); C.set(p); return { ok: true }; },
    remove: function (code, role) { var c = C.get(), k = role === 'pause' ? 'pauseKeys' : 'flapKeys', p = {}; p[k] = c[k].filter(function (x) { return x !== code; }); C.set(p); },
    /* "KeyW" -> "W", "ArrowLeft" -> "Left arrow" */
    label: function (code) { code = String(code || ''); if (/^Key[A-Z]$/.test(code)) return code.slice(3); if (/^Digit\d$/.test(code)) return code.slice(5); if (/^Numpad/.test(code)) return 'Numpad ' + code.slice(6); if (/^Arrow/.test(code)) return code.slice(5) + ' arrow'; return code.replace(/(Left|Right)$/, ' $1').replace(/([a-z])([A-Z])/g, '$1 $2'); },
    /* what a key press should do: 'flap', 'pause' or '' */
    action: function (code) { var c = C.get(); return c.flapKeys.indexOf(code) >= 0 ? 'flap' : c.pauseKeys.indexOf(code) >= 0 ? 'pause' : ''; }
  };

  function clean(c) {
    c = c && typeof c === 'object' ? c : {}; var keys = function (a, role) { var seen = {}, out = []; (Array.isArray(a) ? a : []).forEach(function (k) { k = String(k); if (VALID.test(k) && !RESERVED.test(k) && !seen[k] && (role === 'pause' ? BUILTIN_PAUSE : BUILTIN_FLAP).indexOf(k) < 0 && out.length < 4) { seen[k] = 1; out.push(k); } }); return out; };
    var flap = keys(c.flapKeys, 'flap'), pause = keys(c.pauseKeys, 'pause').filter(function (k) { return flap.indexOf(k) < 0; });
    return { flapKeys: flap, pauseKeys: pause };
  }

  /* ---- glue ---- */
  function playing() { var g = window.game; return !!(g && g.gameState === 'PLAYING' && !document.querySelector('.hx-screen.open,.hx-scrim')); }
  function perform(act) { var g = window.game; if (!g || !playing()) return; if (act === 'flap') { if (g.isPaused) g.resumeFromPause(); g.handleGameplayTap(); } else if (act === 'pause') g.togglePause(); }
  window.addEventListener('keydown', function (e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !window.game || !window.game.S.keyboard) return; var a = C.action(e.code); if (!a) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName)) return; if (playing()) { e.preventDefault(); perform(a); }
  }, true);

  X.Test.suite('controls', function (t) {
    var keep; t.test('setup', function () { keep = X.Store.get('controls'); C.reset(); });
    t.test('defaults are valid', function (a) { var c = C.get(); a.eq(c.flapKeys.join(), 'KeyW'); a.eq(c.pauseKeys.length, 0); a.eq(Object.keys(c).length, 2); });
    t.test('refuse reserved, unknown, built-in and duplicate keys', function (a) {
      a.ok(C.refuse('F5', 'flap')); a.ok(C.refuse('Escape', 'flap')); a.ok(C.refuse('Hello', 'flap')); a.ok(C.refuse('', 'flap')); a.ok(C.refuse('Space', 'flap')); a.ok(C.refuse('KeyW', 'flap')); a.ok(C.refuse('KeyP', 'pause')); a.eq(C.refuse('KeyX', 'flap'), '');
    });
    t.test('a key cannot do both jobs', function (a) { a.ok(C.refuse('KeyW', 'pause')); a.ok(C.add('KeyM', 'pause').ok); a.ok(C.refuse('KeyM', 'flap')); a.eq(C.action('KeyM'), 'pause'); a.eq(C.action('KeyW'), 'flap'); a.eq(C.action('KeyQ'), ''); });
    t.test('limit of four extra keys, remove frees a slot', function (a) { ['KeyX', 'KeyZ', 'KeyC'].forEach(function (k) { a.ok(C.add(k, 'flap').ok); }); a.eq(C.get().flapKeys.length, 4); a.eq(C.add('KeyV', 'flap').ok, false); C.remove('KeyX', 'flap'); a.ok(C.add('KeyV', 'flap').ok); });
    t.test('set cleans hostile values', function (a) { var c = C.set({ flapKeys: ['<script>', 'KeyA', 'KeyA', 'F1', 'Space', 'KeyB', 'KeyC', 'KeyD', 'KeyE'] }); a.eq(c.flapKeys.join(), 'KeyA,KeyB,KeyC,KeyD'); a.eq(C.set({ pauseKeys: 'x' }).pauseKeys.length, 0); });
    t.test('labels read well', function (a) { a.eq(C.label('KeyW'), 'W'); a.eq(C.label('Digit4'), '4'); a.eq(C.label('ArrowLeft'), 'Left arrow'); a.eq(C.label('ShiftLeft'), 'Shift Left'); a.eq(C.label('Numpad7'), 'Numpad 7'); });
    t.test('a bound key flaps a live round exactly once', function (a) {
      var g = window.game, n = 0, orig = g.handleGameplayTap; C.set({ flapKeys: ['KeyW'] }); g.loadSettings(); g.resetGame(); g.gameState = 'PLAYING';
      g.handleGameplayTap = function () { n++; return orig.apply(this, arguments); }; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', cancelable: true })); g.handleGameplayTap = orig;
      a.eq(n, 1); g.gameState = 'HOME'; g.resetGame(); g.gameState = 'HOME';
    });
    t.test('a bound key is ignored outside a round', function (a) { var g = window.game, n = 0, orig = g.handleGameplayTap; g.gameState = 'HOME'; g.handleGameplayTap = function () { n++; }; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', cancelable: true })); g.handleGameplayTap = orig; a.eq(n, 0); });
    t.test('teardown', function () { X.Store.set('controls', keep); });
  });
})(window.FB);
