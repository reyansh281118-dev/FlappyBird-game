/*
 * x/mods-ui.js - Modding Center panel (Installed / Install / Format guide) and the compact list for Settings.
 * Mods are data-only; the Install tab previews what a file contains (and what was ignored) before anything is added.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, M = X.Mods;

  function countText(mod) { var c = M.counts(mod), out = []; Object.keys(c).forEach(function (k) { if (c[k]) out.push(c[k] + ' ' + k); }); return out.join(', ') || 'empty'; }

  function installedTab(host, refresh) {
    var mods = M.list();
    if (!mods.length) { host.appendChild(K.card('No mods yet', [K.p('Install one from the Install tab. Three small example mods are included.', 'hx-sub')])); return; }
    mods.forEach(function (m, i) {
      var items = [K.p(m.desc || '', 'hx-sub'), K.p(countText(m) + '  |  v' + m.version + (m.author ? '  |  by ' + m.author : ''), 'hx-sub'),
        K.toggle('Enabled', m.enabled, function (v) { M.setEnabled(m.id, v); refresh(); }),
        K.row([K.btn('Up', function () { M.move(m.id, -1); refresh(); }, { small: true, kind: 'ghost', disabled: i === 0 }), K.btn('Down', function () { M.move(m.id, 1); refresh(); }, { small: true, kind: 'ghost', disabled: i === mods.length - 1 }),
          m.content.levels.length ? K.btn('Add levels to My Levels', function () { var n = M.addLevels(m.id); K.toast(n + ' levels added'); }, { small: true, kind: 'ghost' }) : null,
          K.btn('Export', function () { K.download(m.id + '.json', M.exportText(m.id), 'application/json'); }, { small: true, kind: 'ghost' }),
          K.btn('Remove', function () { K.confirm('Remove "' + m.name + '"? Anything it added disappears.').then(function (y) { if (y) M.uninstall(m.id).then(refresh); }); }, { small: true, kind: 'danger' })].filter(Boolean))];
      host.appendChild(K.card(m.name + (m.enabled ? '' : '  (off)'), items));
    });
  }

  function preview(text, host, refresh) {
    var r = M.parse(text); K.clear(host);
    if (!r.ok) { host.appendChild(K.card('Cannot install', [K.p(r.error, 'hx-bad')])); return; }
    var body = [K.p(r.mod.desc || 'No description.', 'hx-sub'), K.p('Adds: ' + countText(r.mod)), K.p('Mods can only add data. They cannot run code.', 'hx-sub')];
    if (M.get(r.mod.id)) body.push(K.badge('Updates the installed version', 'rare')); r.notes.slice(0, 8).forEach(function (n) { body.push(K.p(n, 'hx-sub')); });
    body.push(K.row([K.btn('Install', function () { M.install(text).then(function (res) { if (!res.ok) return K.toast(res.error, 'bad'); K.toast(res.mod.name + ' installed' + (res.conflicts.length ? ' (skipped ' + res.conflicts.length + ' conflicts)' : '')); refresh('installed'); }); }, { icon: 'plus' })]));
    host.appendChild(K.card(r.mod.name, body));
  }
  function installTab(host, refresh) {
    var area = K.textarea('Mod file contents', '', 5), out = el('div');
    host.appendChild(K.card('Install a mod', [area, K.row([K.btn('Preview', function () { preview(area.value(), out, refresh); }), K.btn('Choose file', function () { K.pickFile('.json,application/json', true).then(function (t) { if (t != null) { area.set(t); preview(t, out, refresh); } }); }, { kind: 'ghost' })])])); host.appendChild(out);
    host.appendChild(K.card('Examples', M.examples.map(function (txt) { var p = M.parse(txt).mod; return el('div', 'hx-prow', [el('div', 'hx-pinfo', [el('strong', null, p.name), el('span', 'hx-sub', p.desc + ' (' + countText(p) + ')')]), K.btn(M.get(p.id) ? 'Reinstall' : 'Install', function () { M.install(txt).then(function (r) { K.toast(r.ok ? p.name + ' installed' : r.error, r.ok ? '' : 'bad'); refresh('installed'); }); }, { small: true })]); })));
  }

  function guideTab(host) {
    host.appendChild(K.card('What a mod can add', [K.table([{ key: 'k', label: 'Content' }, { key: 'v', label: 'Fields' }], [
      { k: 'biomes', v: 'id, name, desc, envTime 0-5, weather 0-4, backdrop 0-5, pipeColor 0-3, deco (' + X.World.decorations().join(', ') + '), tint, sky (#rrggbb), speed, moving' },
      { k: 'weather', v: 'id, name, desc, base 0-4, amount, fog, sand, clouds, storm, wind, dark (0-1), season' }, { k: 'physics', v: 'id, name, gravityScale, flapScale, gravityMode, drag and gust fields (see Physics Lab)' },
      { k: 'levels', v: 'name, gap, speed, spacing, pipes (3 to 60 numbers, 0-35)' }, { k: 'strings', v: 'language code: { "mod.key": "text" }' }])]));
    host.appendChild(K.card('Rules', [K.p('Files are JSON with "type": "fb-mod" and an id of 3 to 32 lowercase letters, digits or dashes. Maximum ' + Math.round(M.LIMITS.bytes / 1000) + ' KB and ' + M.LIMITS.perKind + ' items per kind.', 'hx-sub'), K.p('A mod never replaces built-in items: a clashing id is skipped. Text keys must start with "mod." Everything is checked and cleaned on install and again at every start.', 'hx-sub'), K.p('Nothing in a mod is executed.', 'hx-sub')]));
    var ex = JSON.stringify(JSON.parse(M.examples[0]), null, 1); var pre = el('pre', 'hx-code'); pre.textContent = ex; host.appendChild(K.card('Example file', [pre, K.row([K.btn('Copy example', function () { try { navigator.clipboard.writeText(ex); K.toast('Copied'); } catch (e) { K.toast('Select and copy manually', 'bad'); } }, { kind: 'ghost', small: true })])]));
  }

  function panel(host, ctx) {
    var body = el('div'), tabs; host.appendChild(body);
    function render(tab) { var cur = typeof tab === 'string' ? tab : tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'installed', label: 'Installed (' + M.list().length + ')', build: function (h) { installedTab(h, render); } }, { id: 'install', label: 'Install', build: function (h) { installTab(h, render); } }, { id: 'guide', label: 'Format guide', build: guideTab }], cur || 'installed'); body.appendChild(tabs); }
    render();
  }
  function home(host) { var box = el('div'), n = M.list(); box.appendChild(K.p(n.length ? n.map(function (m) { return m.name + (m.enabled ? '' : ' (off)'); }).join(', ') : 'No mods installed.', 'hx-sub')); box.appendChild(K.row([K.btn('Modding Center', function () { X.Hub.openFeature('mods'); }, { small: true, kind: 'ghost' })])); host.appendChild(box); }

  X.register({ id: 'mods', title: 'Modding Center', cat: 'Create', icon: 'mods', wide: true,
    desc: 'Install data-only mods: biomes, weather presets, physics profiles, levels and texts. No code is ever run.', keywords: ['mod', 'plugin', 'addon', 'import', 'pack', 'json'], panel: panel, homes: [{ screen: 'Settings', title: 'Mods', build: home }] });
})(window.FB);
