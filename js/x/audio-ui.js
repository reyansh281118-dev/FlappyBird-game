/*
 * x/audio-ui.js - Audio Studio panel (Profiles / Mixer / Sound check / Quiet hours) and the compact profile picker for Settings.
 * The mixer controls are the base game's own settings, so this and the Settings screen always agree.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, A = X.Audio;

  function S(k) { return FB.Settings.values[k]; }
  function set(k, v) { FB.Settings.set(k, v); X.Bus.emit('audio:change'); }

  function profilesTab(host, refresh) {
    var match = A.matching(), rows = A.profiles().map(function (p) {
      var on = p.id === match, r = el('div', 'hx-prow'), info = el('div', 'hx-pinfo'); info.appendChild(el('strong', null, p.name + (on ? '  (active)' : ''))); info.appendChild(el('span', 'hx-sub', p.desc)); r.appendChild(info);
      var acts = el('div', 'hx-row'); acts.appendChild(K.btn(on ? 'In use' : 'Apply', function () { A.apply(p.id); K.toast(p.name + ' applied'); refresh(); }, { small: true, disabled: on, kind: on ? 'ghost' : 'primary' }));
      if (p.custom) { acts.appendChild(K.btn('Share', function () { var t = A.exportProfile(p.id); try { navigator.clipboard.writeText(t); K.toast('Copied'); } catch (e) { K.prompt('Profile text', t, { title: 'Profile', max: 600 }); } }, { small: true, kind: 'ghost' })); acts.appendChild(K.btn('Delete', function () { A.remove(p.id); refresh(); }, { small: true, kind: 'danger' })); }
      r.appendChild(acts); return r;
    });
    host.appendChild(K.card('Sound profiles', rows.concat([K.p(match ? '' : 'Your current settings do not match a profile.', 'hx-sub')])));
    host.appendChild(K.card('Save or import', [K.row([K.btn('Save current sound as profile', function () { K.prompt('Profile name', 'My sound', { title: 'Save profile', max: 20 }).then(function (v) { if (v === undefined) return; if (!A.saveCurrent(v)) K.toast('Enter a name (12 profiles at most)', 'bad'); refresh(); }); }, { icon: 'plus' }),
      K.btn('Import', function () { K.prompt('Paste a profile', '', { title: 'Import profile', max: 1000 }).then(function (v) { if (v === undefined) return; var ok = A.importProfile(v); K.toast(ok ? 'Imported' : 'That is not a valid profile', ok ? '' : 'bad'); refresh(); }); }, { kind: 'ghost' })])]));
  }

  function mixerTab(host, refresh) {
    var pct = function (v) { return Math.round(v) + '%'; };
    host.appendChild(K.card('Mixer', [K.toggle('Sound effects', S('soundEnabled'), function (v) { set('soundEnabled', v); }), K.slider('Effects volume', { min: 0, max: 100, step: 5, value: S('soundVolume'), fmt: pct, onChange: function (v) { set('soundVolume', v); } }),
      K.toggle('Music', S('musicEnabled'), function (v) { set('musicEnabled', v); }), K.slider('Music volume', { min: 0, max: 100, step: 5, value: S('musicVolume'), fmt: pct, onChange: function (v) { set('musicVolume', v); } }),
      K.slider('Pitch', { min: 0.5, max: 2, step: 0.05, value: S('soundPitch'), fmt: function (v) { return U.round(v, 2) + 'x'; }, onChange: function (v) { set('soundPitch', v); } }), K.slider('Vibration strength', { min: 0, max: 3, step: 0.25, value: S('hapticScale'), fmt: function (v) { return v ? U.round(v, 2) + 'x' : 'Off'; }, onChange: function (v) { set('hapticScale', v); } })]));
    host.appendChild(K.card('Which sounds play', [['sfxWing', 'Flap'], ['sfxPoint', 'Point'], ['sfxHit', 'Hit'], ['sfxDie', 'Fall'], ['sfxSwoosh', 'Swoosh'], ['milestoneSound', 'Milestone swoosh']].map(function (d) { return K.toggle(d[1], S(d[0]), function (v) { set(d[0], v); }); })));
  }

  function checkTab(host, refresh) {
    var st = A.status();
    host.appendChild(K.card('Play each sound', [K.row(A.SFX.map(function (s) { return K.btn(s[1], function () { if (!FB.Audio.unlocked && FB.Audio.unlock) FB.Audio.unlock(); A.test(s[0]); }, { kind: 'ghost', small: true, icon: 'play' }); })), K.p('Plays at your effects volume (and the quiet-hours level, if active).', 'hx-sub')]));
    host.appendChild(K.card('Audio engine', [K.table([{ key: 'k', label: 'Check' }, { key: 'v', label: 'Result' }], [{ k: 'Web Audio available', v: st.available ? 'Yes' : 'No' }, { k: 'Unlocked by a tap', v: st.unlocked ? 'Yes' : 'Not yet (tap anywhere)' }, { k: 'Context state', v: st.state }, { k: 'Sounds loaded', v: st.sounds + ' of ' + A.SFX.length }, { k: 'Failed to load', v: st.failed }, { k: 'Sounds played this session', v: st.played }]),
      K.row([K.btn('Refresh', function () { refresh(); }, { kind: 'ghost', small: true })])]));
  }

  function quietTab(host) {
    var q = A.quiet(), hours = []; for (var i = 0; i < 24; i++) hours.push([String(i), U.pad(i) + ':00']);
    host.appendChild(K.card('Quiet hours', [K.toggle('Lower sound during quiet hours', q.on, function (v) { A.setQuiet({ on: v }); }, 'Applies to new rounds and the music. Your saved settings are not changed.'),
      K.select('From', hours, String(q.from), function (v) { A.setQuiet({ from: +v }); }), K.select('Until', hours, String(q.to), function (v) { A.setQuiet({ to: +v }); }),
      K.slider('Volume during quiet hours', { min: 0, max: 1, step: 0.05, value: q.level, fmt: function (v) { return Math.round(v * 100) + '% of normal'; }, onChange: function (v) { A.setQuiet({ level: v }); } }), K.p(A.quietGain() < 1 ? 'Quiet hours are active right now.' : 'Quiet hours are not active right now.', 'hx-sub')]));
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'profiles', label: 'Profiles', build: function (h) { profilesTab(h, render); } }, { id: 'mixer', label: 'Mixer', build: function (h) { mixerTab(h, render); } }, { id: 'check', label: 'Sound check', build: function (h) { checkTab(h, render); } }, { id: 'quiet', label: 'Quiet hours', build: quietTab }], cur || 'profiles'); body.appendChild(tabs); }
    render();
  }
  function home(host) {
    var box = el('div'); box.appendChild(K.select('Sound profile', [['', 'Custom (current settings)']].concat(A.profiles().map(function (p) { return [p.id, p.name]; })), A.matching() || '', function (v) { if (v) A.apply(v); }));
    box.appendChild(K.row([K.btn('Audio Studio', function () { X.Hub.openFeature('audio'); }, { small: true, kind: 'ghost' })])); host.appendChild(box);
  }

  X.register({ id: 'audio', title: 'Audio Studio', cat: 'Personalise', icon: 'audio', wide: true,
    desc: 'Sound profiles, a mixer, a sound check and quiet hours. Uses the same settings as the Settings screen.', keywords: ['sound', 'music', 'volume', 'pitch', 'vibration', 'quiet', 'mute'], panel: panel, homes: [{ screen: 'Settings', title: 'Sound profile', build: home }] });
})(window.FB);
