/*
 * x/duel-ui.js - Duel Arena panel (Play / How it works / History), the result windows between rounds, and a start button on the
 * Worlds screen. The match logic is X.Duel and the in-game part is X.DuelPlay.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var K = X.Kit;
  var U = X.util;
  var el = K.el;
  var D = X.Duel;
  var P = X.DuelPlay;

  var DIFFICULTY = [['1', 'Easy'], ['2', 'Normal'], ['3', 'Hard'], ['4', 'Expert']];

  function playTab(host, refresh) {
    var cfg = D.config();
    var names = [];
    host.appendChild(K.card('Players', [0, 1].map(function (i) {
      var f = K.input('Player ' + (i + 1) + ' name', cfg.names[i], function (v) {
        var n = D.config().names.slice();
        n[i] = U.sanitizeText(v, 16) || 'Player ' + (i + 1);
        D.setConfig({ names: n });
      }, { max: 16 });
      names.push(f);
      return f;
    }).concat([
      K.p('Player 1 uses the left half of the screen, or Space / W / A. Player 2 uses the right half, or the Up arrow / Enter / L.', 'hx-sub')
    ])));
    host.appendChild(K.card('Match', [
      K.chips(D.ROUND_CHOICES.map(function (n) {
        return [String(n), n === 1 ? 'Single round' : 'Best of ' + n];
      }), String(cfg.rounds), function (v) {
        D.setConfig({ rounds: +v });
      }, 'Rounds'),
      K.select('Course difficulty', DIFFICULTY, String(cfg.difficulty), function (v) {
        D.setConfig({ difficulty: +v });
      })
    ]));
    host.appendChild(K.row([
      K.btn('Start duel', function () {
        P.start(D.newMatch(D.config()));
      }, { icon: 'play' })
    ]));
  }

  function howTab(host) {
    host.appendChild(K.card('How a duel works', [
      K.p('Both birds fly through the same pipes at the same time. When a bird crashes it is out, and the other keeps going.'),
      K.p('A round ends when both birds are out. The player who passed more pipes wins the round. Equal scores are a draw for that round.'),
      K.p('A match is the best of 1, 3, 5 or 7 rounds. The first player to win more than half of the rounds wins the match. If wins are level at the end, the total number of pipes passed decides it.'),
      K.p('Every round uses a new course, the same for both players. Duel rounds do not count as solo rounds, so they never change your statistics or records.', 'hx-sub')
    ]));
  }

  function historyTab(host, refresh) {
    var list = D.history();
    if (!list.length) {
      host.appendChild(K.p('Finished matches are listed here.', 'hx-sub'));
      return;
    }
    host.appendChild(K.card('Recent matches', [
      K.table([
        { key: 'when', label: 'When' },
        { key: 'players', label: 'Players' },
        { key: 'score', label: 'Rounds won' },
        { key: 'winner', label: 'Winner' }
      ], list.map(function (h) {
        return {
          when: new Date(h.at).toLocaleDateString([], { month: 'short', day: 'numeric' }),
          players: h.names.join(' vs '),
          score: h.wins.join(' - '),
          winner: h.champion >= 0 ? h.names[h.champion] : 'Draw'
        };
      }))
    ]));
  }

  function panel(host) {
    var body = el('div');
    var tabs;
    host.appendChild(body);
    function render() {
      var cur = tabs && tabs.current();
      K.clear(body);
      tabs = K.tabs([
        { id: 'play', label: 'Play', build: function (h) { playTab(h, render); } },
        { id: 'how', label: 'How it works', build: howTab },
        { id: 'history', label: 'History', build: function (h) { historyTab(h, render); } }
      ], cur || 'play');
      body.appendChild(tabs);
    }
    render();
  }

  function home(host) {
    var cfg = D.config();
    host.appendChild(K.p('Two birds, one screen, at the same time. ' + cfg.names.join(' vs ') + ', best of ' + cfg.rounds + '.', 'hx-sub'));
    host.appendChild(K.row([
      K.btn('Start duel', function () {
        P.start(D.newMatch(D.config()));
      }, { small: true, icon: 'play' }),
      K.btn('Duel Arena', function () {
        X.Hub.openFeature('duel');
      }, { small: true, kind: 'ghost' })
    ]));
  }

  /* ---------- between rounds ---------- */

  function roundText(m, e) {
    var who = e.winner >= 0 ? m.names[e.winner] + ' wins the round.' : 'The round is a draw.';
    return m.names[0] + ' ' + e.scores[0] + '  -  ' + e.scores[1] + ' ' + m.names[1] + '. ' + who;
  }

  X.Bus.on('duel:round', function (e) {
    var m = e.match;
    var wins = D.wins(m);
    setTimeout(function () {
      if (!X.Session.is('duel')) {
        return;
      }
      var body = el('div', 'hx-col');
      body.appendChild(K.p(roundText(m, e)));
      body.appendChild(K.p('Rounds won: ' + m.names[0] + ' ' + wins[0] + ', ' + m.names[1] + ' ' + wins[1] + '.', 'hx-sub'));
      if (!m.done) {
        K.modal({
          title: 'Round ' + m.results.length + ' of ' + m.rounds,
          body: body,
          buttons: [
            { label: 'Quit match', kind: 'ghost', value: 'quit' },
            { label: 'Next round', kind: 'primary', value: 'next' }
          ]
        }).then(function (v) {
          if (v === 'next') {
            P.nextRound();
          } else {
            X.goHome();
          }
        });
        return;
      }
      D.remember(m);
      var champ = D.champion(m);
      body.appendChild(K.p(champ >= 0 ? m.names[champ] + ' wins the match!' : 'The match is a draw.'));
      var totals = D.totals(m);
      body.appendChild(K.p('Pipes passed in total: ' + totals[0] + ' and ' + totals[1] + '.', 'hx-sub'));
      K.modal({
        title: 'Match complete',
        body: body,
        buttons: [
          { label: 'Done', kind: 'ghost', value: 'done' },
          { label: 'Rematch', kind: 'primary', value: 'again' }
        ]
      }).then(function (v) {
        if (v === 'again') {
          P.start(D.newMatch(D.config()));
        } else {
          X.goHome();
        }
      });
    }, 900);
  });

  X.register({
    id: 'duel',
    title: 'Duel Arena',
    cat: 'Play',
    icon: 'duel',
    wide: true,
    desc: 'Two players, one screen, both flying at once. Left half and right half of the screen, best of 1 to 7 rounds.',
    keywords: ['two player', 'split screen', 'versus', 'duel', 'multiplayer', 'simultaneous', 'friends'],
    panel: panel,
    homes: [{ screen: 'Worlds', title: 'Duel Arena', build: home }]
  });
})(window.FB);
