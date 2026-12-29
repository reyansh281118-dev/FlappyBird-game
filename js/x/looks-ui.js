/*
 * x/looks-ui.js - Look Studio panel (Looks / Mine) and a compact block on the World & Environment screen.
 * Applying a look changes the same settings the normal Settings screen shows.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var K = X.Kit;
  var el = K.el;
  var L = X.Looks;

  function swatch(look) {
    var s = el('span', 'hx-swatch');
    var v = look.values;
    var names = ['#4caf50', '#e53935', '#1e88e5', '#fdd835', '#f5f5f5', '#f06292', '#212121', '#8e24aa', '#fb8c00', '#00897b', '#4fc3f7', '#80cbc4', '#6d4c41', '#1a237e', '#880e4f'];
    s.style.background = v.randomPipeColors
      ? 'linear-gradient(90deg,#e53935,#fdd835,#1e88e5)'
      : names[v.pipeColor === undefined ? FB.Settings.values.pipeColor : v.pipeColor] || '#4caf50';
    if (v.saturation === 0) {
      s.style.filter = 'grayscale(1)';
    }
    s.setAttribute('aria-hidden', 'true');
    return s;
  }

  function lookRow(look, refresh) {
    var row = el('div', 'hx-prow');
    var info = el('div', 'hx-pinfo');
    var title = el('strong');
    title.appendChild(swatch(look));
    title.appendChild(document.createTextNode(' ' + look.name));
    info.appendChild(title);
    info.appendChild(el('span', 'hx-sub', look.note || L.describe(look)));
    var changes = L.diff(look).length;
    info.appendChild(el('span', 'hx-sub', changes ? changes + ' settings would change.' : 'Already in use.'));
    var acts = el('div', 'hx-row');
    acts.appendChild(K.btn('Apply', function () {
      L.apply(look.id);
      K.toast(look.name + ' applied');
      refresh();
    }, { small: true, disabled: !changes }));
    if (!look.builtIn) {
      acts.appendChild(K.btn('More', function () {
        manage(look, refresh);
      }, { small: true, kind: 'ghost' }));
    }
    row.appendChild(info);
    row.appendChild(acts);
    return row;
  }

  function manage(look, refresh) {
    K.modal({
      title: look.name,
      body: L.describe(look) + '.',
      buttons: [
        { label: 'Close', kind: 'ghost', value: 'close' },
        { label: 'Share file', value: 'share' },
        { label: 'Rename', value: 'rename' },
        { label: 'Delete', kind: 'danger', value: 'delete' }
      ]
    }).then(function (choice) {
      if (choice === 'share') {
        K.download('look-' + look.id + '.json', L.exportText(look.id), 'application/json');
      } else if (choice === 'rename') {
        K.prompt('Name', look.name, { title: 'Rename look', max: 24 }).then(function (name) {
          if (name !== undefined) {
            L.rename(look.id, name);
          }
          refresh();
        });
        return;
      } else if (choice === 'delete') {
        K.confirm('Delete "' + look.name + '"?', { yes: 'Delete', danger: true }).then(function (yes) {
          if (yes) {
            L.remove(look.id);
          }
          refresh();
        });
        return;
      }
      refresh();
    });
  }

  function looksTab(host, refresh) {
    host.appendChild(K.card('Built-in looks', L.builtIn().map(function (l) {
      return lookRow(l, refresh);
    })));
    host.appendChild(K.p('A look only changes colours and the screen finish. Gameplay settings are never touched.', 'hx-sub'));
  }

  function mineTab(host, refresh) {
    var mine = L.custom();
    host.appendChild(K.card('Save what you have now', [
      K.p('Stores your current colours and screen finish as a look you can come back to.', 'hx-sub'),
      K.row([K.btn('Save current look', function () {
        K.prompt('Name', 'My look', { title: 'Name this look', max: 24 }).then(function (name) {
          if (name === undefined) {
            return;
          }
          K.toast(L.saveCurrent(name) ? 'Look saved' : 'You can keep up to ' + L.MAX_CUSTOM + ' looks', L.custom().length >= L.MAX_CUSTOM ? 'bad' : '');
          refresh();
        });
      }, { icon: 'plus', disabled: mine.length >= L.MAX_CUSTOM })])
    ]));
    host.appendChild(K.card('My looks (' + mine.length + ')', mine.length
      ? mine.map(function (l) {
        return lookRow(l, refresh);
      })
      : [K.p('Nothing saved yet.', 'hx-sub')]));
    host.appendChild(K.card('Import', [
      K.p('Choose a look file shared by a friend. Anything unknown in it is ignored.', 'hx-sub'),
      K.row([K.btn('Choose file', function () {
        K.pickFile('.json,application/json', true).then(function (text) {
          if (text == null) {
            return;
          }
          var r = L.importText(String(text));
          K.toast(r.ok ? 'Imported ' + r.look.name : r.error, r.ok ? '' : 'bad');
          refresh();
        });
      }, { kind: 'ghost' })])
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
        { id: 'looks', label: 'Looks', build: function (h) { looksTab(h, render); } },
        { id: 'mine', label: 'Mine', build: function (h) { mineTab(h, render); } }
      ], cur || 'looks');
      body.appendChild(tabs);
    }
    render();
  }

  function home(host) {
    var last = X.Store.get('looks').last;
    var look = last && L.get(last);
    host.appendChild(K.p(look ? 'Last look: ' + look.name + '.' : 'Pick a ready-made look for colours and screen finish.', 'hx-sub'));
    host.appendChild(K.row(['classic', 'sunset', 'midnight'].map(function (id) {
      var l = L.get(id);
      return K.btn(l.name, function () {
        L.apply(id);
        K.toast(l.name + ' applied');
      }, { small: true, kind: 'ghost' });
    }).concat([K.btn('Look Studio', function () {
      X.Hub.openFeature('looks');
    }, { small: true })])));
  }

  X.register({
    id: 'looks',
    title: 'Look Studio',
    cat: 'Personalise',
    icon: 'theme',
    wide: true,
    desc: 'Ready-made colour and screen-finish looks, plus your own saved and shareable ones.',
    keywords: ['theme', 'colour', 'color', 'pipes', 'tint', 'style', 'appearance', 'skin'],
    panel: panel,
    homes: [{ screen: 'World & Environment', title: 'Looks', build: home }]
  });
})(window.FB);
