/*
 * x/records-ui.js - Hall of Fame panel (Records / Timeline / Share) and a compact block on the Statistics screen.
 * A toast announces a new record at the end of a round, using the same X.Records data.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var K = X.Kit;
  var U = X.util;
  var el = K.el;
  var R = X.Records;

  function date(t) {
    return t ? new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '-';
  }

  function recordsTab(host) {
    var rows = R.table();
    if (!rows.length) {
      host.appendChild(K.card('No records yet', [
        K.p('Finish a normal round and your first records are set. Practice rounds and AI rounds never count.', 'hx-sub')
      ]));
      return;
    }
    ['Overall', 'By setting'].forEach(function (group) {
      var part = rows.filter(function (r) {
        return r.group === group;
      });
      if (!part.length) {
        return;
      }
      host.appendChild(K.card(group, [
        K.table([
          { key: 'label', label: 'Record' },
          { key: 'value', label: 'Value' },
          { key: 'at', label: 'Set on' }
        ], part.map(function (r) {
          return { label: r.label, value: R.format(r.key, r.value), at: date(r.at) };
        }))
      ]));
    });
  }

  function timelineTab(host) {
    var log = R.log().slice().reverse();
    if (!log.length) {
      host.appendChild(K.p('Records you break will be listed here, newest first.', 'hx-sub'));
      return;
    }
    host.appendChild(K.card('Records you broke', log.slice(0, 40).map(function (e) {
      var row = el('div', 'hx-prow');
      var info = el('div', 'hx-pinfo');
      info.appendChild(el('strong', null, R.label(e.key)));
      info.appendChild(el('span', 'hx-sub',
        R.format(e.key, e.prev) + ' became ' + R.format(e.key, e.value) + ' on ' + date(e.at) + '.'));
      row.appendChild(info);
      return row;
    })));
  }

  function shareTab(host, refresh) {
    var text = R.summaryText();
    host.appendChild(K.card('Your record card', [
      el('pre', 'hx-code', text),
      K.row([
        K.btn('Copy', function () {
          try {
            navigator.clipboard.writeText(text).then(function () {
              K.toast('Copied');
            });
          } catch (e) {
            K.toast('Copy is not available here', 'bad');
          }
        }, { icon: 'copy' }),
        K.btn('Download', function () {
          K.download('flappy-records.txt', text, 'text/plain');
        }, { kind: 'ghost' })
      ])
    ]));
    host.appendChild(K.card('Maintenance', [
      K.p('Rebuild reads your Statistics Center history again. Clear removes every record.', 'hx-sub'),
      K.row([
        K.btn('Rebuild from history', function () {
          var n = R.rebuild();
          K.toast(n + ' rounds set records');
          refresh();
        }, { kind: 'ghost' }),
        K.btn('Clear records', function () {
          K.confirm('Remove every record?', { yes: 'Clear', danger: true }).then(function (yes) {
            if (yes) {
              R.clear();
              refresh();
            }
          });
        }, { kind: 'danger' })
      ])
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
        { id: 'records', label: 'Records', build: recordsTab },
        { id: 'timeline', label: 'Timeline', build: timelineTab },
        { id: 'share', label: 'Share', build: function (h) { shareTab(h, render); } }
      ], cur || 'records');
      body.appendChild(tabs);
    }
    render();
  }

  function home(host) {
    var top = R.table().slice(0, 3);
    host.appendChild(K.p(top.length
      ? top.map(function (r) { return r.label + ': ' + R.format(r.key, r.value); }).join('. ') + '.'
      : 'Records appear after your first round.', 'hx-sub'));
    host.appendChild(K.row([K.btn('Hall of Fame', function () {
      X.Hub.openFeature('records');
    }, { small: true, kind: 'ghost' })]));
  }

  X.Bus.on('records:broken', function (broken) {
    var real = broken.filter(function (b) {
      return !b.first;
    });
    if (!real.length) {
      return;
    }
    var top = real.filter(function (b) {
      return b.key === 'score';
    })[0] || real[0];
    K.toast('New record: ' + R.label(top.key) + ' ' + R.format(top.key, top.value));
  });

  X.register({
    id: 'records',
    title: 'Hall of Fame',
    cat: 'Progress',
    icon: 'trophy',
    wide: true,
    desc: 'Your personal records: best score, longest round, steadiest flapping, and the best score in every setting.',
    keywords: ['records', 'best', 'personal best', 'trophy', 'fame', 'highscore'],
    panel: panel,
    homes: [{ screen: 'Statistics', title: 'Records', build: home }]
  });
})(window.FB);
