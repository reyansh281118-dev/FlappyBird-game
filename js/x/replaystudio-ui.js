/*
 * x/replaystudio-ui.js - Replay Studio panel (Library / Browse / Breakdown / Cleanup). It reads and writes the base game's replay library
 * (FB.Replay.Storage) directly, and watching a replay opens the base viewer, so nothing is kept twice.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, RS = X.ReplayStudio;
  var rule = { olderThanDays: 0, belowScore: 0, onlyAssisted: false, keepNewest: 10 };

  function size(b) { return b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : U.round(b / 1048576, 1) + ' MB'; }
  function when(t) { return t ? new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '-'; }
  function kpi(label, value) { var c = el('div', 'hx-kpi'); c.appendChild(el('strong', null, String(value))); c.appendChild(el('span', 'hx-sub', label)); return c; }
  function limits() { return FB.Replay.Storage.limits(); }

  function libraryTab(host, list, refresh) {
    var s = RS.summary(list), cap = RS.capacity(list, limits()), l = limits();
    host.appendChild(K.grid([kpi('Replays', s.count), kpi('Space used', size(s.bytes)), kpi('Favourites', s.fav), kpi('Personal bests', s.pb), kpi('Best score', s.best), kpi('Average size', s.avgKB + ' KB')], 110));
    host.appendChild(K.card('Space', [K.bar(Math.round(cap.fraction * 100), 100, Math.round(cap.fraction * 100) + '% of the keep limit'),
      K.p(cap.level === 'ok' ? 'There is plenty of room.' : cap.level === 'near' ? 'Getting full.' : 'Full: saving a new replay removes the oldest one that is not a favourite or a personal best.', 'hx-sub'),
      cap.nextToGo ? K.p('Next to go: ' + RS.title(cap.nextToGo) + ' (' + when(cap.nextToGo.at) + ').', 'hx-sub') : null,
      K.slider('Keep at most', { min: 10, max: 300, step: 10, value: l.count, fmt: function (v) { return v + ' replays'; }, onChange: function (v) { FB.Replay.Storage.setLimits(v, FB.Settings.values.replayMb); } }),
      K.slider('Use at most', { min: 10, max: 300, step: 10, value: l.mb, fmt: function (v) { return v + ' MB'; }, onChange: function (v) { FB.Replay.Storage.setLimits(FB.Settings.values.replayKeep, v); } }),
      K.p('Favourites and personal bests are never removed automatically.', 'hx-sub')].filter(Boolean)));
    host.appendChild(K.row([K.btn('Open the replay library', function () { X.Hub.close && X.Hub.close(); FB.Replay.UI.open(); }, { kind: 'ghost' })]));
  }

  function browseTab(host, list, refresh) {
    if (!list.length) { host.appendChild(K.p('No replays yet. Finish a round and it is saved here automatically.', 'hx-sub')); return; }
    host.appendChild(K.p('Showing the latest ' + Math.min(30, list.length) + ' of ' + list.length + '.', 'hx-sub'));
    list.slice(0, 30).forEach(function (m) {
      var r = el('div', 'hx-prow'), info = el('div', 'hx-pinfo'), acts = el('div', 'hx-row');
      info.appendChild(el('strong', null, (m.fav ? '\u2605 ' : '') + RS.title(m))); info.appendChild(el('span', 'hx-sub', when(m.at) + ' - ' + (m.modeName || '') + ' - ' + (m.skin || 'Default') + ' - ' + size(m.size || 0) + (m.pb ? ' - personal best' : '') + (m.assisted ? ' - assisted' : '')));
      acts.appendChild(K.btn('Watch', function () { X.Hub.close && X.Hub.close(); RS.open(m.id); }, { small: true, icon: 'play' }));
      acts.appendChild(K.btn(m.fav ? 'Unfavourite' : 'Favourite', function () { FB.Replay.Storage.update(m.id, { fav: !m.fav }).then(refresh); }, { small: true, kind: 'ghost' }));
      acts.appendChild(K.btn('Rename', function () { K.prompt('Title', m.title || '', { title: 'Rename replay', max: 40 }).then(function (v) { if (v !== undefined) FB.Replay.Storage.update(m.id, { title: U.sanitizeText(v, 40) }).then(refresh); }); }, { small: true, kind: 'ghost' }));
      acts.appendChild(K.btn('Delete', function () { K.confirm('Delete this replay for good?', { yes: 'Delete', danger: true }).then(function (y) { if (y) RS.removeAll([m.id]).then(refresh); }); }, { small: true, kind: 'danger' }));
      r.appendChild(info); r.appendChild(acts); host.appendChild(r);
    });
  }

  function breakdownTab(host, list) {
    if (!list.length) { host.appendChild(K.p('Nothing to break down yet.', 'hx-sub')); return; }
    [['modeName', 'By world'], ['skin', 'By bird'], ['sky', 'By sky']].forEach(function (d) {
      var g = RS.groupBy(list, d[0]); host.appendChild(K.card(d[1], [K.table([{ key: 'k', label: 'Name' }, { key: 'n', label: 'Replays' }, { key: 'b', label: 'Best' }, { key: 's', label: 'Space' }], g.map(function (x) { return { k: x.key, n: x.count, b: x.best, s: size(x.bytes) }; }))]));
    });
  }

  function cleanupTab(host, list, refresh) {
    var preview = el('div'), go;
    function draw() {
      var ids = RS.plan(list, rule), bytes = list.filter(function (m) { return ids.indexOf(m.id) >= 0; }).reduce(function (a, m) { return a + (m.size || 0); }, 0);
      K.clear(preview); preview.appendChild(K.p(ids.length ? ids.length + ' replays (' + size(bytes) + ') would be removed.' : 'No replays match. Choose at least one rule.', 'hx-sub')); if (go) go.disabled = !ids.length;
    }
    host.appendChild(K.card('Rules', [K.select('Older than', [['0', 'Any age'], ['7', '1 week'], ['30', '1 month'], ['90', '3 months']], String(rule.olderThanDays), function (v) { rule.olderThanDays = +v; draw(); }),
      K.select('Score below', [['0', 'Any score'], ['5', '5'], ['10', '10'], ['20', '20']], String(rule.belowScore), function (v) { rule.belowScore = +v; draw(); }),
      K.toggle('Only assisted or bot rounds', rule.onlyAssisted, function (v) { rule.onlyAssisted = v; draw(); }), K.slider('Always keep the newest', { min: 0, max: 50, step: 5, value: rule.keepNewest, fmt: function (v) { return v + ' replays'; }, onChange: function (v) { rule.keepNewest = v; draw(); } }),
      K.p('A replay must match every rule you set. Favourites and personal bests are never removed.', 'hx-sub')]));
    go = K.btn('Remove matching replays', function () { var ids = RS.plan(list, rule); K.confirm('Remove ' + ids.length + ' replays? This cannot be undone.', { yes: 'Remove', danger: true }).then(function (y) { if (y) RS.removeAll(ids).then(function (n) { K.toast(n + ' removed'); refresh(); }); }); }, { kind: 'danger' });
    host.appendChild(preview); host.appendChild(K.row([go])); draw();
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    if (!RS.ready()) { host.appendChild(K.p('The replay system is not available in this browser.', 'hx-sub')); return; }
    function render() {
      var cur = tabs && tabs.current(); K.clear(body); body.appendChild(K.p('Loading...', 'hx-sub'));
      RS.list().then(function (list) {
        K.clear(body); var defs = [['library', 'Library', libraryTab], ['browse', 'Browse', browseTab], ['breakdown', 'Breakdown', breakdownTab], ['cleanup', 'Cleanup', cleanupTab]];
        tabs = K.tabs(defs.map(function (d) { return { id: d[0], label: d[1], build: function (h) { d[2](h, list, render); } }; }), cur || 'library'); body.appendChild(tabs);
      }, function () { K.clear(body); body.appendChild(K.p('The replay library could not be read.', 'hx-sub')); });
    }
    render();
  }
  X.register({ id: 'replaystudio', title: 'Replay Studio', cat: 'Create', icon: 'replay', wide: true, available: function () { return RS.ready(); },
    desc: 'Library health, breakdowns, favourites, watching, and a safe cleanup planner for your recorded rounds.', keywords: ['replay', 'record', 'watch', 'cleanup', 'storage', 'ghost', 'highlight'], panel: panel });
})(window.FB);
