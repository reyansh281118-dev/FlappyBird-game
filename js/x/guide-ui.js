/*
 * x/guide-ui.js - Help Center panel: searchable articles, a tip of the moment and reading progress. The same list is shown on the
 * How to Play screen, so help is available where a new player looks first.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var K = X.Kit;
  var el = K.el;
  var G = X.Guide;

  var query = '';
  var topic = 'All';

  function openArticle(article, refresh) {
    G.markRead(article.id);
    K.push({
      title: article.title,
      build: function (host) {
        article.body.forEach(function (paragraph) {
          host.appendChild(K.p(paragraph));
        });
        var feature = article.feature && X.Registry.get(article.feature);
        if (feature) {
          host.appendChild(K.card('Try it', [
            K.p(feature.title + ': ' + feature.desc, 'hx-sub'),
            K.row([K.btn('Open ' + feature.title, function () {
              X.Hub.openFeature(feature.id);
            }, { icon: 'play' })])
          ]));
        }
        var related = G.byTopic(article.topic).filter(function (a) {
          return a.id !== article.id;
        }).slice(0, 4);
        if (related.length) {
          host.appendChild(K.card('More in ' + article.topic, related.map(function (a) {
            return K.btn(a.title, function () {
              openArticle(a, refresh);
            }, { kind: 'ghost', small: true });
          })));
        }
      },
      onResume: function () {
        if (refresh) {
          refresh();
        }
      }
    });
  }

  function articleRow(article, refresh) {
    var row = el('div', 'hx-prow');
    var info = el('div', 'hx-pinfo');
    info.appendChild(el('strong', null, article.title));
    info.appendChild(el('span', 'hx-sub', article.topic + (G.isRead(article.id) ? ' - read' : '')));
    row.appendChild(info);
    row.appendChild(K.btn('Read', function () {
      openArticle(article, refresh);
    }, { small: true }));
    return row;
  }

  function articlesTab(host, refresh) {
    var list = el('div');
    var field = K.input('Search help', query, function (v) {
      query = v;
      draw();
    }, { placeholder: 'For example: backup, gamepad, rain', max: 40 });
    field.input.addEventListener('input', function () {
      query = field.input.value;
      draw();
    });
    host.appendChild(field);
    host.appendChild(K.chips([['All', 'All']].concat(G.TOPICS.map(function (t) {
      return [t, t];
    })), topic, function (v) {
      topic = v;
      draw();
    }, 'Topic'));
    host.appendChild(list);

    function draw() {
      K.clear(list);
      var items = query.trim() ? G.search(query) : G.articles();
      if (topic !== 'All') {
        items = items.filter(function (a) {
          return a.topic === topic;
        });
      }
      if (!items.length) {
        list.appendChild(K.p('Nothing matches. Try one word, such as "save" or "weather".', 'hx-sub'));
        return;
      }
      items.forEach(function (a) {
        list.appendChild(articleRow(a, refresh));
      });
    }
    draw();
  }

  function tipsTab(host, refresh) {
    var p = G.progress();
    host.appendChild(K.card('Tip', [
      K.p(G.nextTip()),
      K.row([K.btn('Another tip', refresh, { kind: 'ghost', small: true })])
    ]));
    host.appendChild(K.card('Reading progress', [
      K.bar(p.read, p.total, p.read + ' of ' + p.total + ' articles read'),
      K.row([K.btn('Mark all as unread', function () {
        G.resetRead();
        refresh();
      }, { kind: 'ghost', small: true })])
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
        { id: 'articles', label: 'Articles', build: function (h) { articlesTab(h, render); } },
        { id: 'tips', label: 'Tips', build: function (h) { tipsTab(h, render); } }
      ], cur || 'articles');
      body.appendChild(tabs);
    }
    render();
  }

  function home(host) {
    var p = G.progress();
    host.appendChild(K.p('Help Center: ' + p.total + ' short articles. ' + p.read + ' read.', 'hx-sub'));
    host.appendChild(K.row([
      K.btn('Open Help Center', function () {
        X.Hub.openFeature('guide');
      }, { small: true, kind: 'ghost' })
    ]));
  }

  X.register({
    id: 'guide',
    title: 'Help Center',
    cat: 'Play',
    icon: 'guide',
    wide: true,
    desc: 'Short, searchable articles on every feature, plus a tip of the moment and reading progress.',
    keywords: ['help', 'how to', 'tutorial', 'faq', 'tips', 'learn', 'guide'],
    panel: panel,
    homes: [{ screen: 'How to Play', title: 'Help articles', build: home }]
  });
})(window.FB);
