/*
 * x/goals-ui.js - Goals panel (Active / New goal / History), a compact block on the Journey screen and a toast when a goal is reached.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var K = X.Kit;
  var U = X.util;
  var el = K.el;
  var G = X.Goals;

  function metricLabel(id) {
    var m = G.metrics().filter(function (x) {
      return x.id === id;
    })[0];
    return m ? m.label : id;
  }

  function goalCard(goal, refresh) {
    var row = el('div', 'hx-prow');
    var info = el('div', 'hx-pinfo');
    info.appendChild(el('strong', null, goal.title));
    info.appendChild(el('span', 'hx-sub', G.describe(goal)));
    info.appendChild(K.bar(goal.value, goal.target, Math.round(G.progress(goal) * 100) + '%'));
    row.appendChild(info);
    row.appendChild(K.btn('Remove', function () {
      K.confirm('Remove the goal "' + goal.title + '"?', { yes: 'Remove', danger: true }).then(function (yes) {
        if (yes) {
          G.remove(goal.id);
          refresh();
        }
      });
    }, { small: true, kind: 'ghost' }));
    return row;
  }

  function activeTab(host, refresh, toNew) {
    G.expire();
    var list = G.list();
    if (!list.length) {
      host.appendChild(K.card('No active goals', [
        K.p('A goal gives a round a purpose. Pick one from the templates or make your own.', 'hx-sub'),
        K.btn('Create a goal', toNew)
      ]));
      return;
    }
    host.appendChild(K.card(list.length + ' of ' + G.MAX_ACTIVE + ' goals', list.map(function (g) {
      return goalCard(g, refresh);
    })));
    host.appendChild(K.p(G.completed() + ' goals completed so far.', 'hx-sub'));
  }

  function newTab(host, refresh, toActive) {
    var templates = G.templates();
    host.appendChild(K.card('Templates', templates.map(function (tpl) {
      var row = el('div', 'hx-prow');
      var info = el('div', 'hx-pinfo');
      info.appendChild(el('strong', null, tpl.title));
      info.appendChild(el('span', 'hx-sub', metricLabel(tpl.metric) + ': ' + tpl.target));
      row.appendChild(info);
      row.appendChild(K.btn('Add', function () {
        if (G.create(tpl)) {
          K.toast('Goal added');
          toActive();
        } else {
          K.toast('You already have ' + G.MAX_ACTIVE + ' goals', 'bad');
        }
      }, { small: true }));
      return row;
    })));

    var form = { title: '', metric: 'score', target: 20, period: 'always' };
    var target = K.input('Target', form.target, function (v) {
      form.target = U.int(v, 1);
    }, { type: 'number', max: 6 });
    host.appendChild(K.card('Your own goal', [
      K.input('Name (optional)', '', function (v) {
        form.title = v;
      }, { max: 40, placeholder: 'My goal' }),
      K.select('What to measure', G.metrics().map(function (m) {
        return [m.id, m.label];
      }), form.metric, function (v) {
        form.metric = v;
        var m = G.metrics().filter(function (x) {
          return x.id === v;
        })[0];
        target.set(m.typical);
        form.target = m.typical;
      }),
      target,
      K.select('Time limit', G.periods().map(function (p) {
        return [p.id, p.label];
      }), form.period, function (v) {
        form.period = v;
      }),
      K.btn('Add goal', function () {
        form.target = U.int(target.value(), form.target);
        if (G.create(form)) {
          K.toast('Goal added');
          toActive();
        } else {
          K.toast('Goal could not be added (limit is ' + G.MAX_ACTIVE + ')', 'bad');
        }
      })
    ]));
  }

  function historyTab(host, refresh) {
    var list = G.archive();
    if (!list.length) {
      host.appendChild(K.p('Finished and missed goals are listed here.', 'hx-sub'));
      return;
    }
    host.appendChild(K.card('History', list.map(function (g) {
      var row = el('div', 'hx-prow');
      var info = el('div', 'hx-pinfo');
      info.appendChild(el('strong', null, g.title));
      info.appendChild(el('span', 'hx-sub',
        (g.state === 'done' ? 'Reached on ' : 'Missed on ') + U.fmtDate(g.at) + (g.reward ? '. +' + g.reward + ' coins.' : '.')));
      row.appendChild(info);
      row.appendChild(K.badge(g.state === 'done' ? 'Done' : 'Missed', g.state === 'done' ? 'good' : 'bad'));
      return row;
    }).concat([
      K.btn('Clear history', function () {
        G.clearArchive();
        refresh();
      }, { kind: 'ghost' })
    ])));
  }

  function panel(host) {
    var body = el('div');
    var tabs;
    host.appendChild(body);
    function render(tab) {
      var cur = tab || (tabs && tabs.current());
      K.clear(body);
      tabs = K.tabs([
        { id: 'active', label: 'Active', build: function (h) { activeTab(h, render, function () { render('new'); }); } },
        { id: 'new', label: 'New goal', build: function (h) { newTab(h, render, function () { render('active'); }); } },
        { id: 'history', label: 'History', build: function (h) { historyTab(h, render); } }
      ], cur || 'active');
      body.appendChild(tabs);
    }
    render();
  }

  function home(host) {
    var list = G.list();
    if (!list.length) {
      host.appendChild(K.p('No goals yet. A goal gives each round a purpose.', 'hx-sub'));
    } else {
      list.slice(0, 2).forEach(function (g) {
        host.appendChild(el('div', 'hx-sub', g.title + ' - ' + Math.round(G.progress(g) * 100) + '%'));
        host.appendChild(K.bar(g.value, g.target, ''));
      });
    }
    host.appendChild(K.row([K.btn('Goals', function () {
      X.Hub.openFeature('goals');
    }, { small: true, kind: 'ghost' })]));
  }

  X.Bus.on('goals:done', function (goal) {
    K.toast('Goal reached: ' + goal.title + (goal.reward ? ' (+' + goal.reward + ' coins)' : ''));
  });

  X.register({
    id: 'goals',
    title: 'Goals',
    cat: 'Progress',
    icon: 'trophy',
    desc: 'Set your own targets for a round, a day or a week. Every finished round moves them forward.',
    keywords: ['goals', 'targets', 'plan', 'daily', 'weekly', 'tasks'],
    panel: panel,
    homes: [{ screen: 'Journey', title: 'Goals', build: home }]
  });
})(window.FB);
