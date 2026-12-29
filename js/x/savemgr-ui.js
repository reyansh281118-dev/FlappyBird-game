/*
 * x/savemgr-ui.js - Save Manager panel (Slots / Backups / Files / Health). Everything here is a thin layer over X.Store: three save slots,
 * rolling autosaves, named backups, whole-save export and import, and an integrity scan. Restoring always takes a safety backup first.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, St = X.Store;

  function size(b) { return b < 1024 ? b + ' B' : b < 1048576 ? U.round(b / 1024, 1) + ' KB' : U.round(b / 1048576, 2) + ' MB'; }
  function when(t) { return t ? new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-'; }
  function done(res, what) {
    if (res && res.ok) { K.alert(what + ' Reloading to apply it.', 'Done').then(function () { location.reload(); }); }
    else K.toast((res && res.error) || 'That did not work.', 'bad');
  }
  /* restore only after a safety backup, so a wrong choice can be undone */
  function safeRestore(run, what) {
    return K.confirm('This replaces your current progress, settings and levels with the saved copy. A backup of the current state is made first.', { title: 'Restore ' + what + '?', yes: 'Restore', danger: true }).then(function (y) {
      if (!y) return; return St.backups.create('Before restore').then(run).then(function (r) { done(r, 'Restored.'); }).catch(function () { K.toast('Restore failed.', 'bad'); });
    });
  }

  function slotsTab(host, refresh) {
    host.appendChild(K.p('Slots keep a full copy of your game: progress, settings, levels, mods and statistics.', 'hx-sub'));
    St.slots.list().forEach(function (s) {
      var info = el('div', 'hx-pinfo'), r = el('div', 'hx-prow'), acts = el('div', 'hx-row');
      info.appendChild(el('strong', null, s.empty ? 'Slot ' + s.slot + ' (empty)' : s.name)); info.appendChild(el('span', 'hx-sub', s.empty ? 'Nothing saved here yet.' : when(s.at) + ' - ' + size(s.size)));
      acts.appendChild(K.btn('Save here', function () {
        var go = function (name) { St.slots.save(s.slot, name).then(function () { K.toast('Saved to slot ' + s.slot); refresh(); }).catch(function () { K.toast('Could not save.', 'bad'); }); };
        (s.empty ? Promise.resolve(true) : K.confirm('Replace the save in slot ' + s.slot + '?', { yes: 'Replace' })).then(function (y) { if (y) K.prompt('Name', s.empty ? 'Slot ' + s.slot : s.name, { title: 'Name this save', max: 24 }).then(function (v) { if (v !== undefined) go(v); }); });
      }, { small: true }));
      acts.appendChild(K.btn('Load', function () { safeRestore(function () { return St.slots.load(s.slot); }, 'slot ' + s.slot); }, { small: true, kind: 'ghost', disabled: s.empty }));
      acts.appendChild(K.btn('Clear', function () { K.confirm('Empty slot ' + s.slot + '?', { yes: 'Empty it', danger: true }).then(function (y) { if (y) St.slots.clear(s.slot).then(refresh); }); }, { small: true, kind: 'danger', disabled: s.empty }));
      r.appendChild(info); r.appendChild(acts); host.appendChild(r);
    });
  }

  function backupsTab(host, refresh) {
    var prefs = St.get('saveprefs', { auto: true }), list = St.backups.list();
    host.appendChild(K.card('Automatic backups', [K.toggle('Back up automatically', prefs.auto !== false, function (v) { St.set('saveprefs', { auto: v }); }, 'A copy is kept every two minutes while the game is open, and when you leave it. The newest three are kept.'),
      K.row([K.btn('Back up now', function () { St.backups.create('Manual backup').then(function () { K.toast('Backup created'); refresh(); }); }, { icon: 'plus' })])]));
    host.appendChild(K.card('Your backups (' + list.length + ')', list.length ? list.map(function (b) {
      var info = el('div', 'hx-pinfo'), r = el('div', 'hx-prow'), acts = el('div', 'hx-row');
      info.appendChild(el('strong', null, b.label)); info.appendChild(el('span', 'hx-sub', when(b.at) + ' - ' + size(b.size)));
      acts.appendChild(K.btn('Restore', function () { safeRestore(function () { return St.backups.restore(b.key); }, 'this backup'); }, { small: true }));
      if (!b.auto) acts.appendChild(K.btn('Delete', function () { St.backups.remove(b.key).then(refresh); }, { small: true, kind: 'danger' }));
      r.appendChild(info); r.appendChild(acts); return r;
    }) : [K.p('No backups yet.', 'hx-sub')]));
  }

  function filesTab(host, refresh) {
    host.appendChild(K.card('Export', [K.p('Download your whole game as one file. Keep it somewhere safe, or move it to another device.', 'hx-sub'),
      K.row([K.btn('Download save file', function () { St.backups.exportText().then(function (t) { K.download('flappy-ultimate-save.json', t, 'application/json'); K.toast('Save file ready'); }); }, { icon: 'download' })])]));
    host.appendChild(K.card('Import', [K.p('Choose a save file made by this game. Anything else is refused, and a backup of your current state is made first.', 'hx-sub'),
      K.row([K.btn('Choose file', function () { K.pickFile('.json,application/json', true).then(function (t) { if (t == null) return; if (String(t).length > 8e6) { K.toast('That file is too large.', 'bad'); return; } safeRestore(function () { return St.backups.importText(String(t)); }, 'this file'); }); }, { kind: 'ghost' })])]));
  }

  function healthTab(host, refresh) {
    var u = St.usage(), rep = St.verify(), bad = rep.filter(function (r) { return !r.ok; });
    host.appendChild(K.card('Storage', [K.table([{ key: 'k', label: 'Item' }, { key: 'v', label: 'Value' }], [{ k: 'Documents and settings', v: u.keys + ' (' + size(u.bytes) + ')' }, { k: 'Documents checked', v: rep.length }, { k: 'Damaged documents', v: bad.length }, { k: 'Durable storage', v: St.db && St.db.persistent === false ? 'Memory only' : 'IndexedDB' }])]));
    if (bad.length) host.appendChild(K.card('Needs attention', bad.map(function (b) { return K.p(b.ns + ': ' + (b.reason || 'unreadable') + (b.mirror ? ' (a spare copy is intact and will be used)' : ''), 'hx-sub'); })));
    else host.appendChild(K.p('Every stored document passed its integrity check.', 'hx-sub'));
    host.appendChild(K.card('Request protection', [K.p('Browsers can clear site data when space is low. Asking for persistent storage makes that much less likely.', 'hx-sub'), K.row([K.btn('Request persistent storage', function () {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function (g) { K.toast(g ? 'Storage is protected' : 'The browser declined', g ? '' : 'bad'); }); else K.toast('Not supported here.', 'bad');
    }, { kind: 'ghost' })])]));
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'slots', label: 'Slots', build: function (h) { slotsTab(h, render); } }, { id: 'backups', label: 'Backups', build: function (h) { backupsTab(h, render); } }, { id: 'files', label: 'Files', build: function (h) { filesTab(h, render); } }, { id: 'health', label: 'Health', build: function (h) { healthTab(h, render); } }], cur || 'slots'); body.appendChild(tabs); }
    render();
  }
  function home(host) {
    var box = el('div'), n = St.slots.list().filter(function (s) { return !s.empty; }).length;
    box.appendChild(K.p(n + ' of ' + St.slots.count + ' save slots in use.', 'hx-sub')); box.appendChild(K.row([K.btn('Back up now', function () { St.backups.create('Manual backup').then(function () { K.toast('Backup created'); }); }, { small: true }), K.btn('Save Manager', function () { X.Hub.openFeature('savemgr'); }, { small: true, kind: 'ghost' })])); host.appendChild(box);
  }
  X.register({ id: 'savemgr', title: 'Save Manager', cat: 'System', icon: 'save', wide: true,
    desc: 'Three save slots, automatic and manual backups, save-file export and import, and a storage health check.', keywords: ['save', 'backup', 'export', 'import', 'restore', 'slot', 'storage'], panel: panel, homes: [{ screen: 'Settings', title: 'Saves and backups', build: home }] });
})(window.FB);
