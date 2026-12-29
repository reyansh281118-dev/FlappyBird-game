/*
 * x/l10n-ui.js - Language Center (Language / Translate / Files). The language chosen here is the base game's own language (FB.I18n).
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, L = X.L10n;

  function languageTab(host, refresh) {
    var cur = FB.I18n.lang(), langs = Object.keys(FB.I18n.strings);
    host.appendChild(K.card('Language', [K.chips(langs.map(function (l) { return [l, L.names[l] || l.toUpperCase()]; }), cur, function (v) { FB.I18n.set(v); K.toast(L.names[v] || v); refresh(); }, 'Language'),
      K.p('Menus of the original game are translated in English and Hindi. The Extras screens are translated phrase by phrase; whatever has no translation stays in English.', 'hx-sub')]));
    var c = L.coverage(cur); host.appendChild(K.card('Coverage of what you have seen', [K.bar(c.have, Math.max(1, c.total), c.have + ' of ' + c.total + ' phrases translated (' + Math.round(c.frac * 100) + '%)'), K.p('Open more screens to discover more phrases.', 'hx-sub')]));
    host.appendChild(K.card('Layout test', [K.toggle('Pseudo-language (accented, longer text)', L.current() === 'pseudo', function (v) { L.setPseudo(v); refresh(); }, 'Shows whether buttons and tables still fit when translations are 35% longer. Turn it off again afterwards.')]));
  }

  function translateTab(host, refresh) {
    var lang = FB.I18n.lang(); if (lang === 'en') { host.appendChild(K.card('Translate', [K.p('Choose another language on the Language tab to translate into it, or import a language file.', 'hx-sub')])); return; }
    var miss = L.missing(lang), page = 0, per = 10, box = el('div'), inputs = {};
    function draw() {
      K.clear(box); inputs = {}; var part = miss.slice(page * per, page * per + per);
      box.appendChild(K.p(miss.length + ' phrases still need a translation into ' + (L.names[lang] || lang) + '.', 'hx-sub'));
      part.forEach(function (ph) { var i = K.input(ph, '', null, { max: 200 }); inputs[ph] = i; box.appendChild(i); });
      box.appendChild(K.row([K.btn('Save these', function () { var d = {}; Object.keys(inputs).forEach(function (k) { var v = inputs[k].value().trim(); if (v) d[k] = v; }); var n = L.saveCustom(lang, d); K.toast(n + ' saved'); refresh(); }, { disabled: !part.length }), K.btn('Previous', function () { page = Math.max(0, page - 1); draw(); }, { kind: 'ghost', small: true, disabled: page === 0 }), K.btn('More', function () { page++; draw(); }, { kind: 'ghost', small: true, disabled: (page + 1) * per >= miss.length })]));
    }
    host.appendChild(K.card('Translate into ' + (L.names[lang] || lang), [box])); draw();
  }

  function filesTab(host, refresh) {
    var lang = FB.I18n.lang();
    host.appendChild(K.card('Export', [K.row([K.btn('Everything translated', function () { K.download('phrases-' + lang + '.json', L.exportFile(lang, false), 'application/json'); }, { kind: 'ghost' }), K.btn('Only missing phrases (a template)', function () { K.download('missing-' + lang + '.json', L.exportFile(lang, true), 'application/json'); }, { kind: 'ghost' })]), K.p('Fill in the empty values of the template and import it back, or share it.', 'hx-sub')]));
    host.appendChild(K.card('Import', [K.row([K.btn('Choose language file', function () { K.pickFile('.json,application/json', true).then(function (t) { if (t == null) return; var r = L.importFile(t); K.toast(r.ok ? r.count + ' phrases imported for ' + r.lang : r.error, r.ok ? '' : 'bad'); refresh(); }); })]), K.p('Language files are plain text pairs. Nothing in them is run.', 'hx-sub')]));
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'lang', label: 'Language', build: function (h) { languageTab(h, render); } }, { id: 'tr', label: 'Translate', build: function (h) { translateTab(h, render); } }, { id: 'files', label: 'Files', build: function (h) { filesTab(h, render); } }], cur || 'lang'); body.appendChild(tabs); }
    render();
  }
  X.register({ id: 'language', title: 'Language Center', cat: 'Personalise', icon: 'access', wide: true,
    desc: 'Pick the language, see how much is translated, add translations and test layouts with a pseudo-language.', keywords: ['language', 'hindi', 'translate', 'translation', 'locale', 'hi'], panel: panel,
    homes: [{ screen: 'Settings', title: 'Language', build: function (host) { host.appendChild(K.chips(Object.keys(FB.I18n.strings).map(function (l) { return [l, L.names[l] || l]; }), FB.I18n.lang(), function (v) { FB.I18n.set(v); }, 'Language')); host.appendChild(K.row([K.btn('Language Center', function () { X.Hub.openFeature('language'); }, { small: true, kind: 'ghost' })])); } }] });
})(window.FB);
