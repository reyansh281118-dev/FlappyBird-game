/*
 * x/profiles-ui.js - Profile Center panel (Players / Compare / Manage). The profile data itself lives in X.Profiles, the same store
 * that Local Multiplayer and Tournament Center credit, so a name or colour changed here is changed everywhere.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var K = X.Kit;
  var U = X.util;
  var el = K.el;
  var P = X.Profiles;

  function duration(seconds) {
    return U.fmtTime(seconds);
  }

  function dot(colour) {
    var d = el('span', 'hx-dot-colour');
    d.style.background = colour;
    d.setAttribute('aria-hidden', 'true');
    return d;
  }

  /* Tiny line chart of the last scores, newest on the right. */
  function trend(profile) {
    var values = profile.recent.slice().reverse();
    if (values.length < 3) {
      return K.p('Play a few more rounds to see a trend.', 'hx-sub');
    }
    return K.chart({ label: 'Latest scores for ' + profile.name, series: [{ data: values, color: profile.colour }] });
  }

  function playersTab(host, refresh) {
    var active = P.active();
    P.list().forEach(function (p) {
      var row = el('div', 'hx-prow');
      var info = el('div', 'hx-pinfo');
      var title = el('strong');
      title.appendChild(dot(p.colour));
      title.appendChild(document.createTextNode(' ' + p.name + (p.id === active.id ? ' (playing now)' : '')));
      info.appendChild(title);
      info.appendChild(el('span', 'hx-sub',
        p.games + ' rounds, best ' + p.best + ', average ' + U.round(P.average(p), 1) + ', ' + duration(p.seconds) + ' played.'));
      var acts = el('div', 'hx-row');
      acts.appendChild(K.btn(p.id === active.id ? 'Active' : 'Use', function () {
        P.setActive(p.id);
        K.toast(p.name + ' is playing');
        refresh();
      }, { small: true, disabled: p.id === active.id }));
      acts.appendChild(K.btn('Details', function () {
        detail(p, refresh);
      }, { small: true, kind: 'ghost' }));
      row.appendChild(info);
      row.appendChild(acts);
      host.appendChild(row);
    });
    host.appendChild(K.row([
      K.btn('Add a player', function () {
        addPlayer(refresh);
      }, { icon: 'plus', disabled: P.list().length >= P.MAX })
    ]));
    host.appendChild(K.p('Up to ' + P.MAX + ' players share this device. Ordinary rounds count for the player marked "playing now".', 'hx-sub'));
  }

  function addPlayer(refresh) {
    K.prompt('Name', '', { title: 'New player', max: 16 }).then(function (name) {
      if (name === undefined) {
        return;
      }
      var used = P.list().map(function (p) {
        return p.colour;
      });
      var free = P.COLOURS.filter(function (c) {
        return used.indexOf(c) < 0;
      })[0] || P.COLOURS[0];
      var made = P.create(name, free);
      K.toast(made ? made.name + ' added' : 'No room for more players', made ? '' : 'bad');
      refresh();
    });
  }

  function detail(p, refresh) {
    var body = el('div', 'hx-col');
    body.appendChild(trend(p));
    body.appendChild(K.table([{ key: 'k', label: 'Measure' }, { key: 'v', label: 'Value' }], [
      { k: 'Rounds', v: p.games },
      { k: 'Best score', v: p.best },
      { k: 'Average', v: U.round(P.average(p), 1) },
      { k: 'Recent average', v: U.round(P.recentAverage(p), 1) },
      { k: 'Wins in matches', v: p.wins },
      { k: 'Time played', v: duration(p.seconds) }
    ]));
    var colours = el('div', 'hx-row');
    P.COLOURS.forEach(function (c) {
      var b = el('button', 'hx-sw2' + (c === p.colour ? ' on' : ''), null, { type: 'button', 'aria-label': 'Colour ' + c });
      b.style.background = c;
      b.addEventListener('click', function () {
        P.update(p.id, { colour: c });
        K.alert('Colour changed.', 'Done').then(refresh);
      });
      colours.appendChild(b);
    });
    body.appendChild(K.p('Colour', 'hx-sub'));
    body.appendChild(colours);
    K.modal({
      title: p.name,
      body: body,
      buttons: [
        { label: 'Close', kind: 'ghost', value: 'close' },
        { label: 'Rename', value: 'rename' },
        { label: 'Reset stats', kind: 'danger', value: 'reset' },
        { label: 'Remove', kind: 'danger', value: 'remove' }
      ]
    }).then(function (choice) {
      if (choice === 'rename') {
        K.prompt('Name', p.name, { title: 'Rename player', max: 16 }).then(function (name) {
          if (name !== undefined) {
            P.update(p.id, { name: name });
          }
          refresh();
        });
      } else if (choice === 'reset') {
        K.confirm('Clear the rounds and scores of ' + p.name + '?', { yes: 'Clear', danger: true }).then(function (yes) {
          if (yes) {
            P.reset(p.id);
          }
          refresh();
        });
      } else if (choice === 'remove') {
        K.confirm('Remove ' + p.name + ' for good?', { yes: 'Remove', danger: true }).then(function (yes) {
          if (yes && !P.remove(p.id)) {
            K.toast('You need at least one player.', 'bad');
          }
          refresh();
        });
      } else {
        refresh();
      }
    });
  }

  function compareTab(host) {
    var list = P.list();
    if (list.length < 2) {
      host.appendChild(K.p('Add a second player to compare scores.', 'hx-sub'));
      return;
    }
    var ranking = P.ranking();
    host.appendChild(K.card('Ranking by best score', [
      K.table([
        { key: 'pos', label: '#' },
        { key: 'name', label: 'Player' },
        { key: 'best', label: 'Best' },
        { key: 'avg', label: 'Average' },
        { key: 'wins', label: 'Wins' }
      ], ranking.map(function (p, i) {
        return { pos: i + 1, name: p.name, best: p.best, avg: U.round(P.average(p), 1), wins: p.wins };
      }))
    ]));
    var most = list.slice().sort(function (a, b) {
      return b.games - a.games;
    })[0];
    var longest = list.slice().sort(function (a, b) {
      return b.seconds - a.seconds;
    })[0];
    host.appendChild(K.card('Highlights', [
      K.p('Most rounds: ' + most.name + ' (' + most.games + ').', 'hx-sub'),
      K.p('Longest time played: ' + longest.name + ' (' + duration(longest.seconds) + ').', 'hx-sub')
    ]));
    host.appendChild(K.card('Recent form', list.map(function (p) {
      return K.p(p.name + ': average of the last ' + p.recent.length + ' rounds is ' + U.round(P.recentAverage(p), 1) + '.', 'hx-sub');
    })));
  }

  function manageTab(host, refresh) {
    host.appendChild(K.card('Backup', [
      K.p('Profiles are part of every save slot and backup in the Save Manager.', 'hx-sub'),
      K.row([K.btn('Open Save Manager', function () {
        X.Hub.openFeature('savemgr');
      }, { kind: 'ghost' })])
    ]));
    host.appendChild(K.card('Clear all statistics', [
      K.p('Sets every player back to zero rounds. Names and colours stay.', 'hx-sub'),
      K.row([K.btn('Clear all statistics', function () {
        K.confirm('Clear the statistics of every player?', { yes: 'Clear all', danger: true }).then(function (yes) {
          if (yes) {
            P.list().forEach(function (p) {
              P.reset(p.id);
            });
            refresh();
          }
        });
      }, { kind: 'danger' })])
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
        { id: 'players', label: 'Players', build: function (h) { playersTab(h, render); } },
        { id: 'compare', label: 'Compare', build: compareTab },
        { id: 'manage', label: 'Manage', build: function (h) { manageTab(h, render); } }
      ], cur || 'players');
      body.appendChild(tabs);
    }
    render();
  }

  function home(host) {
    var p = P.active();
    host.appendChild(K.p('Playing as ' + p.name + ' (' + P.list().length + ' players on this device).', 'hx-sub'));
    host.appendChild(K.row([K.btn('Profile Center', function () {
      X.Hub.openFeature('profiles');
    }, { small: true, kind: 'ghost' })]));
  }

  X.register({
    id: 'profiles',
    title: 'Profile Center',
    cat: 'Personalise',
    icon: 'profile',
    wide: true,
    desc: 'Up to eight local players with their own scores, averages and colours. Pick who is playing, compare, rename or reset.',
    keywords: ['player', 'name', 'profile', 'family', 'share', 'compare', 'ranking'],
    panel: panel,
    homes: [{ screen: 'Statistics', title: 'Players', build: home }]
  });
})(window.FB);
