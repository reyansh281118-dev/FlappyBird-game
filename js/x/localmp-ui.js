/*
 * x/localmp-ui.js - Local Multiplayer panel (Players / Match / History), the hand-over screens between turns, and the compact card on the Worlds screen.
 * Profiles are managed here and shown wherever a player list is needed, so there is one source of truth (X.Profiles).
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, MP = X.LocalMP, Pr = X.Profiles;

  function dot(c) { var d = el('span', 'hx-dot'); d.style.background = c; return d; }

  function playersTab(host, refresh) {
    var cfg = MP.config(), list = Pr.list(), act = Pr.active().id;
    var rows = list.map(function (p) {
      var on = cfg.players.indexOf(p.id) >= 0, r = el('div', 'hx-prow');
      r.appendChild(dot(p.colour)); var info = el('div', 'hx-pinfo'); info.appendChild(el('strong', null, p.name + (p.id === act ? '  (you)' : ''))); info.appendChild(el('span', 'hx-sub', p.games + ' rounds, best ' + p.best + ', ' + p.wins + ' wins')); r.appendChild(info);
      var acts = el('div', 'hx-row');
      acts.appendChild(K.btn(on ? 'In match' : 'Add', function () { var ids = cfg.players.filter(function (i) { return i !== p.id; }); if (!on) ids.push(p.id); if (!on && cfg.players.length >= MP.MAX) return K.toast('A match has at most ' + MP.MAX + ' players', 'bad'); MP.setConfig({ players: ids }); refresh(); }, { small: true, kind: on ? 'primary' : 'ghost' }));
      acts.appendChild(K.btn('Edit', function () { editProfile(p, refresh); }, { small: true, kind: 'ghost' })); r.appendChild(acts); return r;
    });
    host.appendChild(K.card('Players (' + cfg.players.length + ' of ' + MP.MAX + ' in the match)', rows));
    host.appendChild(K.row([K.btn('New player', function () { K.prompt('Player name', 'Player ' + (list.length + 1), { title: 'New player', max: 16 }).then(function (v) { if (v === undefined) return; var p = Pr.create(v, Pr.COLOURS[list.length % Pr.COLOURS.length]); if (!p) K.toast('Up to ' + Pr.MAX + ' players', 'bad'); refresh(); }); }, { icon: 'plus' })]));
  }

  function editProfile(p, refresh) {
    var name = K.input('Name', p.name, null, { max: 16 }), col = K.chips(Pr.COLOURS.map(function (c) { return [c, c]; }), p.colour, null, 'Colour');
    col.querySelectorAll('.hx-chip').forEach(function (b) { b.style.background = b.textContent; b.style.color = 'transparent'; b.style.minWidth = '40px'; b.setAttribute('aria-label', 'Colour ' + b.textContent); });
    var body = el('div'); body.appendChild(name); body.appendChild(col);
    K.modal({ title: 'Edit player', body: body, buttons: [{ label: 'Delete', value: 'del', kind: 'danger' }, { label: 'Reset stats', value: 'reset', kind: 'ghost' }, { label: 'Save', value: 'ok' }] }).then(function (v) {
      if (v === 'ok') Pr.update(p.id, { name: name.value(), colour: col.value() });
      else if (v === 'reset') K.confirm('Reset all statistics of ' + p.name + '?').then(function (y) { if (y) { Pr.reset(p.id); refresh(); } });
      else if (v === 'del') { if (!Pr.remove(p.id)) K.toast('You need at least one player', 'bad'); }
      refresh();
    });
  }

  function matchTab(host, refresh) {
    var cfg = MP.config(), names = cfg.players.map(function (id) { return (Pr.get(id) || {}).name; }).filter(Boolean);
    host.appendChild(K.card('Rules', [
      K.slider('Rounds per player', { min: 1, max: 9, step: 1, value: cfg.rounds, onChange: function (v) { MP.setConfig({ rounds: v }); } }),
      K.select('Winner is decided by', Object.keys(MP.SCORING).map(function (k) { return [k, MP.SCORING[k]]; }), cfg.scoring, function (v) { MP.setConfig({ scoring: v }); }),
      K.slider('Course difficulty', { min: 0, max: 1, step: 0.05, value: cfg.difficulty, fmt: function (v) { return Math.round(v * 100) + '%'; }, onChange: function (v) { MP.setConfig({ difficulty: v }); } }),
      K.input('Course seed', cfg.seed, function (v) { MP.setConfig({ seed: v }); }, { max: 20 }),
      K.p('Everyone flies the same generated course each round, and the starting player rotates.', 'hx-sub')]));
    host.appendChild(K.card('Ready', [K.p(names.length >= MP.MIN ? names.join(', ') : 'Add at least ' + MP.MIN + ' players on the Players tab.', names.length >= MP.MIN ? '' : 'hx-sub'), K.row([K.btn('Start match', function () { if (!MP.start()) return K.toast('Pick 2 to ' + MP.MAX + ' players first', 'bad'); }, { icon: 'play', disabled: names.length < MP.MIN })])]));
  }

  function historyTab(host) {
    var h = MP.config().history;
    host.appendChild(K.card('Recent matches', [K.table([{ key: 'at', label: 'When', fmt: function (v) { return U.fmtDate(v); } }, { key: 'rows', label: 'Result', fmt: function (rows) { return rows.map(function (r) { return r.rank + '. ' + r.name + ' ' + r.total; }).join(' | '); } }], h, { empty: 'Finished matches appear here.' })]));
    host.appendChild(K.card('All-time', [K.table([{ key: 'name', label: 'Player' }, { key: 'wins', label: 'Wins' }, { key: 'best', label: 'Best' }, { key: 'games', label: 'Rounds' }], Pr.ranking())]));
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'players', label: 'Players', build: function (h) { playersTab(h, render); } }, { id: 'match', label: 'Match', build: function (h) { matchTab(h, render); } }, { id: 'history', label: 'History', build: historyTab }], cur || 'match'); body.appendChild(tabs); }
    render();
  }

  /* hand-over: after each turn show the scoreboard and who is next; at the end show the winner */
  function scoreboard(m) {
    var st = MP.standings(m), cols = [{ key: 'rank', label: '#' }, { key: 'name', label: 'Player', fmt: function (v, r) { var s = el('span'); s.appendChild(dot(r.colour)); s.appendChild(document.createTextNode(' ' + v)); return s; } }];
    for (var i = 0; i < m.rounds; i++) (function (i) { cols.push({ key: 'scores', label: 'R' + (i + 1), fmt: function (v) { return v[i] == null ? '-' : v[i]; } }); })(i);
    cols.push({ key: 'total', label: 'Total' }); return K.table(cols, st);
  }
  X.Bus.on('mp:turn', function (e) {
    setTimeout(function () {
      var m = e.match; if (MP.match !== m || !X.Session.is('mp')) return;
      if (m.done) {
        var win = MP.winners(m), body = el('div'); body.appendChild(K.p((win.length > 1 ? 'Tie: ' : 'Winner: ') + win.map(function (w) { return w.name; }).join(' and ') + '!', 'hx-win')); body.appendChild(scoreboard(m));
        MP.finish();
        if (m.tag && X.Tournament) { X.Tournament.afterMatch(m); body.insertBefore(K.p('Tournament match finished. Ties go to the better seed.', 'hx-sub'), body.firstChild); K.modal({ title: 'Match complete', body: body, buttons: [{ label: 'Continue', value: 'go' }] }).then(function () { X.goHome(); X.Hub.openFeature('tournament'); }); return; }
        K.modal({ title: 'Match complete', body: body, buttons: [{ label: 'Rematch', value: 'again' }, { label: 'Done', value: 'done', kind: 'ghost' }] }).then(function (v) { if (v === 'again') MP.start(); else X.goHome(); });
        return;
      }
      var nxt = MP.current(m), body2 = el('div'); body2.appendChild(K.p(e.player.name + ' scored ' + e.score + '.')); body2.appendChild(scoreboard(m)); body2.appendChild(K.p('Pass the device to ' + nxt.name + '. Round ' + (m.round + 1) + ' of ' + m.rounds + '.', 'hx-sub'));
      K.modal({ title: 'Next: ' + nxt.name, body: body2, buttons: [{ label: 'Quit match', value: 'quit', kind: 'ghost' }, { label: 'Ready', value: 'go' }] }).then(function (v) { if (v === 'quit') { MP.abandon(); X.goHome(); } else MP.playTurn(); });
    }, 900);
  });
  /* a banner over the game that says whose turn it is */
  X.Hooks.on('drawHud', function (g, ctx) {
    if (!X.Session.is('mp') || !MP.match || g.gameState === 'HOME') return; var c = X.Session.cfg; if (!c || !c.name) return;
    ctx.font = 'bold ' + Math.round(13 * (g.scale || 1)) + 'px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(0,0,0,.45)'; var w = ctx.measureText(c.name).width + 70 * (g.scale || 1); ctx.fillRect(6, 6, w, 24 * (g.scale || 1));
    ctx.fillStyle = '#ffd23f'; ctx.fillText(c.name + '  R' + c.round + '/' + c.rounds, 12, 6 + 17 * (g.scale || 1));
  });

  function home(host) {
    var box = el('div');
    function r() {
      K.clear(box); var cfg = MP.config(), names = cfg.players.map(function (id) { return (Pr.get(id) || {}).name; }).filter(Boolean);
      box.appendChild(K.p(names.length ? 'Players: ' + names.join(', ') : 'No players selected.', 'hx-sub'));
      box.appendChild(K.row([K.btn('Start hot-seat match', function () { if (!MP.start()) { X.Hub.openFeature('multiplayer'); K.toast('Pick 2 to ' + MP.MAX + ' players first'); } }, { icon: 'play', small: true }), K.btn('Players and rules', function () { X.Hub.openFeature('multiplayer'); }, { kind: 'ghost', small: true })]));
    }
    r(); host.appendChild(box); var off = X.Bus.on('mp:config', function () { if (box.isConnected) r(); else off(); });
  }

  X.register({ id: 'multiplayer', title: 'Local Multiplayer', cat: 'Play', icon: 'multiplayer', wide: true,
    desc: 'Pass-and-play matches for 2 to 4 players on one device, on identical courses. Works fully offline.',
    keywords: ['hot seat', 'pass and play', 'party', 'players', 'versus', 'profiles'], panel: panel, homes: [{ screen: 'Worlds', title: 'Local multiplayer', build: home }],
    actions: [{ id: 'start', label: 'Start a hot-seat match', run: function () { MP.start(); } }] });
})(window.FB);
