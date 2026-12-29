/*
 * x/tournament-ui.js - Tournament Center panel (Setup / Bracket / History) and the compact card on the Worlds screen.
 * Bracket is drawn as one column per round; the league as a table. "Play next match" runs the pairing through the hot-seat engine.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, T = X.Tournament, Pr = X.Profiles;

  function setupTab(host, refresh) {
    var c = T.config(), list = Pr.list();
    host.appendChild(K.card('Format', [K.chips(Object.keys(T.FORMATS).map(function (k) { return [k, T.FORMATS[k]]; }), c.format, function (v) { T.setConfig({ format: v }); refresh(); }, 'Format'),
      K.chips([[1, 'Single round'], [3, 'Best of 3 rounds'], [5, 'Best of 5 rounds']].map(function (o) { return [String(o[0]), o[1]]; }), String(c.bestOf), function (v) { T.setConfig({ bestOf: +v }); }, 'Rounds per match'),
      K.slider('Course difficulty', { min: 0, max: 1, step: 0.05, value: c.difficulty, fmt: function (v) { return Math.round(v * 100) + '%'; }, onChange: function (v) { T.setConfig({ difficulty: v }); } }),
      K.input('Tournament seed', c.seed, function (v) { T.setConfig({ seed: v }); }, { max: 20 }),
      K.p('The first player in the list is the top seed. Tied matches are won by the better seed.', 'hx-sub')]));
    var rows = list.map(function (p) {
      var on = c.players.indexOf(p.id) >= 0, r = el('div', 'hx-prow'); var d = el('span', 'hx-dot'); d.style.background = p.colour; r.appendChild(d); r.appendChild(el('strong', 'hx-pinfo', (on ? (c.players.indexOf(p.id) + 1) + '. ' : '') + p.name));
      r.appendChild(K.btn(on ? 'Remove' : 'Add', function () { var ids = c.players.filter(function (i) { return i !== p.id; }); if (!on) ids.push(p.id); T.setConfig({ players: ids }); refresh(); }, { small: true, kind: on ? 'primary' : 'ghost' })); return r;
    });
    host.appendChild(K.card('Entrants (' + c.players.length + ', need ' + T.MIN + ' to ' + (c.format === 'league' ? 6 : T.MAX) + ')', rows.concat([K.row([K.btn('New player', function () { K.prompt('Player name', 'Player ' + (list.length + 1), { title: 'New player', max: 16 }).then(function (v) { if (v === undefined) return; var p = Pr.create(v, Pr.COLOURS[list.length % Pr.COLOURS.length]); if (p) T.setConfig({ players: c.players.concat([p.id]) }); refresh(); }); }, { kind: 'ghost', small: true, icon: 'plus' })])])));
    var ok = c.players.length >= T.MIN && c.players.length <= (c.format === 'league' ? 6 : T.MAX), cur = T.current();
    host.appendChild(K.row([K.btn('Start tournament', function () { var go = function () { if (!T.start()) K.toast('Check the number of entrants', 'bad'); else { K.toast('Tournament created'); refresh('bracket'); } }; if (cur && !cur.done) K.confirm('Replace the tournament in progress?').then(function (y) { if (y) go(); }); else go(); }, { icon: 'play', disabled: !ok })]));
  }

  function slot(t, id, m, side) {
    var p = id && T.player(t, id), r = el('div', 'hx-slot' + (m.winner && m.winner === id ? ' win' : '') + (!p ? ' empty' : ''));
    if (p) { var d = el('span', 'hx-dot'); d.style.background = p.colour; r.appendChild(d); r.appendChild(el('span', 'hx-slotn', p.name)); if (m.scores) r.appendChild(el('b', null, String(m.scores[side]))); } else r.appendChild(el('span', 'hx-slotn', m.round === 1 ? 'bye' : 'TBD')); return r;
  }
  function bracket(t) {
    var wrap = el('div', 'hx-bracket'), rounds = {}; t.matches.forEach(function (m) { (rounds[m.round] = rounds[m.round] || []).push(m); });
    Object.keys(rounds).forEach(function (r) {
      var col = el('div', 'hx-bcol'); col.appendChild(el('h4', null, T.roundName(t, +r)));
      rounds[r].forEach(function (m) { var box = el('div', 'hx-match' + (T.nextMatch(t) === m ? ' next' : '')); box.appendChild(slot(t, m.a, m, 'a')); box.appendChild(slot(t, m.b, m, 'b')); col.appendChild(box); }); wrap.appendChild(col);
    }); return wrap;
  }
  function leagueTable(t) {
    return K.table([{ key: 'name', label: 'Player', fmt: function (v, r) { var s = el('span'); var d = el('span', 'hx-dot'); d.style.background = r.colour; s.appendChild(d); s.appendChild(document.createTextNode(' ' + v)); return s; } }, { key: 'played', label: 'P' }, { key: 'won', label: 'W' }, { key: 'lost', label: 'L' }, { key: 'pts', label: 'Pts' }, { key: 'for', label: 'Diff', fmt: function (v, r) { return r.for - r.against; } }], T.standings(t));
  }

  function bracketTab(host, refresh) {
    var t = T.current(); if (!t) { host.appendChild(K.card('No tournament', [K.p('Create one on the Setup tab.', 'hx-sub')])); return; }
    var nm = T.nextMatch(t), items = [];
    if (t.done) { var ch = T.player(t, t.champion); items.push(K.p('Champion: ' + (ch ? ch.name : '?') + '!', 'hx-win')); }
    else if (nm) { var A = T.player(t, nm.a), B = T.player(t, nm.b); items.push(K.p('Next: ' + A.name + ' vs ' + B.name + ' (' + T.roundName(t, nm.round) + ')')); items.push(K.row([K.btn('Play next match', function () { K.popAll(); T.playNext(); }, { icon: 'play' })])); }
    items.push(K.row([K.btn('Abandon tournament', function () { K.confirm('Abandon this tournament?').then(function (y) { if (y) { T.abandon(); refresh(); } }); }, { kind: 'ghost', small: true })]));
    host.appendChild(K.card(T.FORMATS[t.format] + (t.bestOf > 1 ? ', best of ' + t.bestOf + ' rounds' : ''), items));
    if (t.format === 'knockout') host.appendChild(K.card('Bracket', [bracket(t)])); else { host.appendChild(K.card('Table', [leagueTable(t)])); host.appendChild(K.card('Fixtures', [bracketList(t)])); }
  }
  function bracketList(t) { return K.table([{ key: 'round', label: 'Day' }, { key: 'a', label: 'Match', fmt: function (v, m) { return T.player(t, m.a).name + ' v ' + T.player(t, m.b).name; } }, { key: 'scores', label: 'Result', fmt: function (v) { return v ? v.a + ' - ' + v.b : '-'; } }], t.matches); }

  function historyTab(host) { host.appendChild(K.card('Past tournaments', [K.table([{ key: 'at', label: 'When', fmt: function (v) { return U.fmtDate(v); } }, { key: 'format', label: 'Format', fmt: function (v) { return T.FORMATS[v]; } }, { key: 'players', label: 'Players' }, { key: 'champion', label: 'Champion' }], T.config().history, { empty: 'Finished tournaments appear here.' })])); }

  function panel(host, ctx) {
    var body = el('div'), tabs; host.appendChild(body);
    function render(tab) { var cur = typeof tab === 'string' ? tab : tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'setup', label: 'Setup', build: function (h) { setupTab(h, render); } }, { id: 'bracket', label: T.current() && T.current().format === 'league' ? 'Table' : 'Bracket', build: function (h) { bracketTab(h, render); } }, { id: 'history', label: 'History', build: historyTab }], cur || (T.current() ? 'bracket' : 'setup')); body.appendChild(tabs); }
    render(ctx && ctx.opts && ctx.opts.tab);
  }

  function home(host) {
    var box = el('div');
    function r() {
      K.clear(box); var t = T.current(), nm = t && T.nextMatch(t);
      box.appendChild(K.p(!t ? 'No tournament running.' : t.done ? 'Finished. Champion: ' + (T.player(t, t.champion) || {}).name : 'Next: ' + T.player(t, nm.a).name + ' vs ' + T.player(t, nm.b).name, 'hx-sub'));
      box.appendChild(K.row([nm ? K.btn('Play next match', function () { T.playNext(); }, { icon: 'play', small: true }) : null, K.btn('Tournament Center', function () { X.Hub.openFeature('tournament'); }, { kind: 'ghost', small: true })].filter(Boolean)));
    }
    r(); host.appendChild(box); var off = X.Bus.on('tournament:change', function () { if (box.isConnected) r(); else off(); });
  }

  X.register({ id: 'tournament', title: 'Tournament Center', cat: 'Play', icon: 'tournament', wide: true,
    desc: 'Knockout brackets and round-robin leagues for 3 to 8 local players, played pass-and-play.',
    keywords: ['bracket', 'knockout', 'league', 'cup', 'champion', 'round robin'], panel: panel, homes: [{ screen: 'Worlds', title: 'Tournament', build: home }],
    actions: [{ id: 'next', label: 'Play the next tournament match', run: function () { if (!T.playNext()) X.Hub.openFeature('tournament'); } }] });
})(window.FB);
