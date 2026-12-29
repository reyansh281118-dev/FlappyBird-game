/*
 * x/boot.js - runs once after the base game finished starting (called from main.js).
 * Order: block base input while FB.X screens are open, install Extras button + screen integration, start autosave, tell features.
 */
(function (FB) {
  'use strict';
  var X = FB.X;
  X.booted = false;
  X.boot = function (game) {
    if (X.booted) return; X.booted = true; X.game = game;
    X.safe('boot:hub', function () { X.Hub.installBlock(); X.Hub.init(); });
    X.safe('boot:autosave', function () { X.Store.startAutosave(); });
    X.safe('boot:mods', function () { X.Mods.ready = X.Mods.load().then(function (n) { X.log.info('boot', n + ' mods loaded'); }, function (e) { X.log.error('mods:load', e); }); });
    X.Bus.emit('boot', game);
    X.log.info('boot', 'FB.X ' + X.version + ' ready with ' + X.Registry.list().length + ' features');
  };
})(window.FB);
