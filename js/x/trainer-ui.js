/*
 * x/trainer-ui.js - Skill Trainer panel (Drills / Progress) and the same drill list on the How to Play screen.
 * Starting a drill, the medals and the result window all use X.Trainer, so both places always agree.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var K = X.Kit;
  var el = K.el;
  var T = X.Trainer;

  var MEDAL_LABEL = { none: 'No medal yet', bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };
  var MEDAL_KIND = { none: '', bronze: 'warn', silver: '', gold: 'ok' };

  function medalBadge(medal) {
    return K.badge(MEDAL_LABEL[medal], MEDAL_KIND[medal]);
  }

  function drillRow(drill) {
    var p = T.progress(drill.id);
    var row = el('div', 'hx-prow');
    var info = el('div', 'hx-pinfo');
    info.appendChild(el('strong', null, drill.title));
    info.appendChild(el('span', 'hx-sub', drill.desc));
    var detail = p.attempts
      ? 'Best ' + p.best + ' of ' + drill.length + ' pipes' + (p.done ? ', finished in ' + p.time + ' s' : '') + '. Tries: ' + p.attempts + '.'
      : drill.length + ' pipes. Not tried yet.';
    info.appendChild(el('span', 'hx-sub', detail));
    var side = el('div', 'hx-row');
    side.appendChild(medalBadge(p.medal));
    side.appendChild(K.btn(p.attempts ? 'Again' : 'Start', function () {
      T.play(drill.id);
    }, { small: true, icon: 'play' }));
    row.appendChild(info);
    row.appendChild(side);
    return row;
  }

  function drillsTab(host) {
    var rec = T.recommend();
    var today = T.ofTheDay();
    host.appendChild(K.card('Suggested for you', [
      K.p(rec.title + ': ' + rec.desc, 'hx-sub'),
      K.row([
        K.btn('Start ' + rec.title, function () {
          T.play(rec.id);
        }, { icon: 'play' }),
        K.btn('Drill of the day: ' + today.title, function () {
          T.play(today.id);
        }, { kind: 'ghost' })
      ])
    ]));
    T.groups().forEach(function (group) {
      var rows = T.drills()
        .filter(function (d) {
          return d.group === group;
        })
        .map(drillRow);
      host.appendChild(K.card(group, rows));
    });
    host.appendChild(K.p('Drills use fixed, fair rules and are played in test mode, so they never change your levels or your best scores.', 'hx-sub'));
  }

  function progressTab(host, refresh) {
    var s = T.summary();
    host.appendChild(K.card('Your medals', [
      K.bar(s.points, s.maxPoints, s.points + ' of ' + s.maxPoints + ' points'),
      K.grid([
        kpi('Gold', s.counts.gold),
        kpi('Silver', s.counts.silver),
        kpi('Bronze', s.counts.bronze),
        kpi('Not yet', s.counts.none),
        kpi('Attempts', s.attempts)
      ], 90)
    ]));
    var rows = T.drills().map(function (d) {
      var p = T.progress(d.id);
      return { name: d.title, medal: MEDAL_LABEL[p.medal], best: p.best + ' / ' + d.length, tries: p.attempts };
    });
    host.appendChild(K.card('Every drill', [
      K.table([
        { key: 'name', label: 'Drill' },
        { key: 'medal', label: 'Medal' },
        { key: 'best', label: 'Best' },
        { key: 'tries', label: 'Tries' }
      ], rows)
    ]));
    host.appendChild(K.row([
      K.btn('Reset trainer progress', function () {
        K.confirm('Clear every drill result and medal?', { yes: 'Clear', danger: true }).then(function (yes) {
          if (yes) {
            T.reset();
            refresh();
          }
        });
      }, { kind: 'danger', small: true })
    ]));
  }

  function kpi(label, value) {
    var c = el('div', 'hx-kpi');
    c.appendChild(el('strong', null, String(value)));
    c.appendChild(el('span', 'hx-sub', label));
    return c;
  }

  function panel(host) {
    var body = el('div');
    var tabs;
    host.appendChild(body);
    function render() {
      var cur = tabs && tabs.current();
      K.clear(body);
      tabs = K.tabs([
        { id: 'drills', label: 'Drills', build: drillsTab },
        { id: 'progress', label: 'Progress', build: function (h) { progressTab(h, render); } }
      ], cur || 'drills');
      body.appendChild(tabs);
    }
    render();
  }

  function home(host) {
    var s = T.summary();
    var rec = T.recommend();
    host.appendChild(K.p('Short drills for rhythm, climbs and tight gaps. Medals: ' + s.points + ' of ' + s.maxPoints + '.', 'hx-sub'));
    host.appendChild(K.row([
      K.btn('Try ' + rec.title, function () {
        T.play(rec.id);
      }, { small: true, icon: 'play' }),
      K.btn('All drills', function () {
        X.Hub.openFeature('trainer');
      }, { small: true, kind: 'ghost' })
    ]));
  }

  /* After a drill ends, show the result and offer the next step. */
  X.Bus.on('trainer:result', function (res) {
    if (!res.live) {
      return;
    }
    var lines = [
      res.passed + ' of ' + res.drill.length + ' pipes' + (res.done ? ', finished' : '') + '.',
      res.newMedal ? 'New medal: ' + MEDAL_LABEL[res.medal] + '!' : 'Medal: ' + MEDAL_LABEL[T.progress(res.drill.id).medal] + '.'
    ];
    if (res.newBest) {
      lines.push('New personal best.');
    }
    var body = el('div', 'hx-col');
    lines.forEach(function (l) {
      body.appendChild(K.p(l));
    });
    setTimeout(function () {
      K.modal({
        title: res.drill.title,
        body: body,
        buttons: [
          { label: 'Done', kind: 'ghost', value: 'done' },
          { label: 'Again', kind: 'primary', value: 'again' }
        ]
      }).then(function (v) {
        if (v === 'again') {
          T.play(res.drill.id);
        } else {
          X.goHome();
        }
      });
    }, 900);
  });

  X.register({
    id: 'trainer',
    title: 'Skill Trainer',
    cat: 'Play',
    icon: 'trainer',
    wide: true,
    desc: 'Ten short drills for rhythm, climbs, tight gaps and speed, with bronze, silver and gold medals.',
    keywords: ['practice', 'drill', 'training', 'tutorial', 'medal', 'learn'],
    panel: panel,
    homes: [{ screen: 'How to Play', title: 'Practice drills', build: home }]
  });
})(window.FB);
