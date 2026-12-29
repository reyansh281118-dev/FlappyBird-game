/*
 * android.js - web-port addition: phone/Android niceties.
 *   FB.Nav     - makes the phone's Back button close screens/Settings or pause the game instead of leaving the page.
 *   FB.Android - share a score, "install app" prompt, portrait lock, service worker registration.
 */
(function (FB) {
  'use strict';
  var stack = [], ignore = 0, ready = false;

  function init() {
    if (ready) return; ready = true;
    try { history.replaceState({ fb: 0 }, ''); history.pushState({ fb: 1 }, ''); } catch (e) { return; }
    window.addEventListener('popstate', function () {
      if (ignore > 0) { ignore--; return; }
      var fn = stack.pop();
      if (fn) { try { fn(); } catch (e) { /* ignore */ } try { history.pushState({ fb: 1 }, ''); } catch (e2) { /* ignore */ } }
      else if (FB.Nav.onEmpty) { var keep = FB.Nav.onEmpty(); if (keep) { try { history.pushState({ fb: 1 }, ''); } catch (e3) { /* ignore */ } } else { ignore++; history.back(); } }
    });
  }
  FB.Nav = {
    onEmpty: null,                                  // return true to swallow Back (e.g. pause), false to allow leaving
    init: init,
    push: function (fn) { init(); stack.push(fn); },
    pop: function (fn) { var i = stack.lastIndexOf(fn); if (i >= 0) stack.splice(i, 1); },
    depth: function () { return stack.length; },
    back: function () { try { history.back(); } catch (e) { /* ignore */ } }
  };

  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; if (FB.Menu && FB.Menu.refreshHelp) FB.Menu.refreshHelp(); });
  window.addEventListener('appinstalled', function () { deferred = null; if (FB.Menu && FB.Menu.refreshHelp) FB.Menu.refreshHelp(); });

  function standalone() {
    return (window.matchMedia && matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  FB.Android = {
    standalone: standalone,
    canInstall: function () { return !!deferred && !standalone(); },
    install: function () {
      if (!deferred) return Promise.resolve(false);
      var d = deferred; deferred = null; d.prompt();
      return d.userChoice.then(function (c) { return c && c.outcome === 'accepted'; }).catch(function () { return false; });
    },
    share: function (text, link) {
      var url = link || (/^https?:/.test(location.protocol) ? location.href : undefined);
      if (navigator.share) return navigator.share({ title: 'Flappy Bird', text: text, url: url }).then(function () { return 'shared'; }, function () { return 'cancelled'; });
      var full = url ? text + ' ' + url : text;
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(full).then(function () { return 'copied'; }, function () { return 'failed'; });
      return Promise.resolve('failed');
    },
    lockPortrait: function () {
      try { if (screen.orientation && screen.orientation.lock && standalone()) screen.orientation.lock('portrait').catch(function () {}); } catch (e) { /* ignore */ }
    },
    registerWorker: function () {
      if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  };
  FB.Android.lockPortrait(); FB.Android.registerWorker();
})(window.FB);
