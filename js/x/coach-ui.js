/*
 * x/coach-ui.js - Coach panel (Insights / Plan / Share) and a compact block on the Statistics screen.
 * The Plan tab starts Skill Trainer drills, so it uses the same drills and records as the Skill Trainer.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var K = X.Kit;
  var el = K.el;
  var C = X.Coach;

  var TONE = { tip: 'Tip', note: 'Note', good: 'Strength' };

  function notEnough(host, res) {
    host.appendChild(K.card('Not enough rounds yet', [
      K.bar(res.rounds, C.MIN_ROUNDS, res.rounds + ' of ' + C.MIN_ROUNDS + ' rounds'),
      K.p('The coach needs a few normal rounds to see a pattern. Practice rounds and AI rounds are not counted.', 'hx-sub')
    ]));
  }

  function insightsTab(host) {
    var res = C.analyse();
    if (!res.enough) {
      notEnough(host, res);
      return;
    }
    if (!res.insights.length) {
      host.appendChild(K.p('Nothing stands out yet. Keep playing and check again.', 'hx-sub'));
      return;
    }
    res.insights.forEach(function (i) {
      var row = el('div', 'hx-prow');
      var info = el('div', 'hx-pinfo');
      info.appendChild(el('strong', null, i.title));
      info.appendChild(el('span', 'hx-sub', i.text));
      row.appendChild(info);
      row.appendChild(K.badge(TONE[i.tone] || 'Note', i.tone === 'good' ? 'good' : i.tone === 'tip' ? 'warn' : ''));
      host.appendChild(row);
    });
  }

  function planTab(host) {
    var res = C.analyse();
    var drills = [];
    res.insights.forEach(function (i) {
      if (i.drill && drills.indexOf(i.drill) < 0) {
        drills.push(i.drill);
      }
    });
    var fallback = C.suggestedDrill();
    if (drills.indexOf(fallback) < 0) {
      drills.push(fallback);
    }
    host.appendChild(K.p(res.enough
      ? 'Drills picked from your own rounds. Each one is a short Skill Trainer level.'
      : 'Not enough rounds for a personal plan yet, so this is the Skill Trainer\'s own suggestion.', 'hx-sub'));
    host.appendChild(K.card('Suggested drills', drills.map(function (id) {
      var d = X.Trainer.get(id);
      var row = el('div', 'hx-prow');
      var info = el('div', 'hx-pinfo');
      info.appendChild(el('strong', null, d.title));
      info.appendChild(el('span', 'hx-sub', d.desc));
      row.appendChild(info);
      row.appendChild(K.btn('Start', function () {
        X.Hub.close && X.Hub.close();
        X.Trainer.play(id);
      }, { small: true }));
      return row;
    })));
  }

  function shareTab(host) {
    var text = C.report();
    host.appendChild(K.card('Coach report', [
      el('pre', 'hx-code', text),
      K.btn('Download', function () {
        K.download('flappy-coach.txt', text, 'text/plain');
      }, { kind: 'ghost' })
    ]));
  }

  function panel(host) {
    host.appendChild(K.tabs([
      { id: 'insights', label: 'Insights', build: insightsTab },
      { id: 'plan', label: 'Plan', build: planTab },
      { id: 'share', label: 'Share', build: shareTab }
    ], 'insights'));
  }

  function home(host) {
    var res = C.analyse();
    var first = res.insights[0];
    host.appendChild(K.p(res.enough
      ? (first ? first.title + '. ' + first.text : 'Nothing stands out yet.')
      : 'The coach starts after ' + C.MIN_ROUNDS + ' rounds (' + res.rounds + ' so far).', 'hx-sub'));
    host.appendChild(K.row([K.btn('Coach', function () {
      X.Hub.openFeature('coach');
    }, { small: true, kind: 'ghost' })]));
  }

  X.register({
    id: 'coach',
    title: 'Coach',
    cat: 'Progress',
    icon: 'trainer',
    desc: 'Plain advice from your own rounds: how you crash, how you flap, your best settings and a drill plan.',
    keywords: ['coach', 'advice', 'tips', 'analysis', 'improve', 'insights'],
    panel: panel,
    homes: [{ screen: 'Statistics', title: 'Coach', build: home }]
  });
})(window.FB);
