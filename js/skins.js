/*
 * skins.js - web-port addition: 15 bird skins. A skin is a preset of the bird settings the game already
 * has (base colour 0..2, hue rotation, rainbow, trail, ghost). Four are free, eleven are unlocked by
 * achievements. "Default" leaves the Bird tab settings untouched.
 */
(function (FB) {
  'use strict';
  var LIST = [
    { id: 0, name: 'Default', base: 0, hue: 0, note: 'Uses your Bird tab settings' },
    { id: 1, name: 'Sky', base: 1, hue: 0 },
    { id: 2, name: 'Ruby', base: 2, hue: 0 },
    { id: 3, name: 'Lime', base: 0, hue: 330 },
    { id: 4, name: 'Flamingo', base: 0, hue: 30, unlock: 'first10' },
    { id: 5, name: 'Lavender', base: 1, hue: 30, unlock: 'score25' },
    { id: 6, name: 'Emerald', base: 0, hue: 270, unlock: 'score50' },
    { id: 7, name: 'Rainbow', base: 0, hue: 0, rainbow: true, unlock: 'score100' },
    { id: 8, name: 'Ocean', base: 1, hue: 270, unlock: 'steady10' },
    { id: 9, name: 'Orchid', base: 0, hue: 60, unlock: 'games25' },
    { id: 10, name: 'Ghost', base: 0, hue: 0, ghost: true, unlock: 'games100' },
    { id: 11, name: 'Aqua', base: 1, hue: 330, unlock: 'pipes250' },
    { id: 12, name: 'Fire', base: 2, hue: 0, trail: true, unlock: 'pipes1000' },
    { id: 13, name: 'Shadow', base: 0, hue: 90, unlock: 'hard10' },
    { id: 14, name: 'Neon', base: 2, hue: 270, unlock: 'weather10' },
    /* real species with their own sprites (assets/images/<name>bird-*.png) and an ability.
       Abilities are small changes to gravity / flap / speed / size / gap and are ignored in Hard mode. */
    { id: 15, name: 'Dove', base: 3, ability: 'Soft wings', note: 'Soft wings: falls 15% slower', mul: { gravity: 0.85 } },
    { id: 16, name: 'Duck', base: 4, ability: 'Paddle', note: 'Paddle: floaty, gentle flaps', mul: { gravity: 0.8, jumpStrength: 0.92 } },
    { id: 17, name: 'Owl', base: 5, unlock: 'score25', note: 'Night eyes: shows the gap guide', set: { gapGuide: true } },
    { id: 18, name: 'Penguin', base: 6, unlock: 'first10', note: 'Slider: pipes come 10% slower', mul: { gameSpeed: 0.9 } },
    { id: 19, name: 'Eagle', base: 7, unlock: 'score50', note: 'Power flap: 15% stronger flaps, a bit heavier', mul: { jumpStrength: 1.15, gravity: 1.1 } },
    { id: 20, name: 'Hummingbird', base: 8, unlock: 'games25', note: 'Tiny: smaller bird and hitbox', mul: { birdSize: 0.8, birdHitbox: 0.8 } },
    { id: 21, name: 'Parrot', base: 9, unlock: 'steady10', note: 'Lucky: gaps are 8% wider', mul: { pipeGap: 1.08 } },
    { id: 22, name: 'Crow', base: 10, unlock: 'games100', note: 'Steady: pipes are 10% further apart', mul: { pipeSpacing: 1.1 } },
    { id: 23, name: 'Toucan', base: 11, unlock: 'pipes1000', note: 'Big beak: bigger bird, 15% wider gaps', mul: { birdSize: 1.15, pipeGap: 1.15 } },
    { id: 24, name: 'Phoenix', base: 12, unlock: 'score100', note: 'Rebirth: light and strong, leaves a fire trail', mul: { gravity: 0.9, jumpStrength: 1.05 }, trail: true },
    { id: 25, name: 'Spoonbill', base: 13, unlock: 'games25', note: 'Long legs: 10% wider gaps, a little floaty', mul: { pipeGap: 1.1, gravity: 0.92 } },
    { id: 26, name: 'Bat', base: 14, unlock: 'steady10', note: 'Echo: shows the gap guide, slightly smaller', set: { gapGuide: true }, mul: { birdSize: 0.92 } }
  ];
  function byId(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i]; return null; }

  var Skins = {
    list: LIST,
    byId: byId,
    unlocked: function (sk) { return !sk.unlock || !!FB.Achievements.isUnlocked(sk.unlock) || !!(FB.Progress && FB.Progress.owns(sk.id)); },
    /* coin price to unlock early (0 = free or not for sale) */
    price: function (sk) {
      if (!sk.unlock) return 0; var a = FB.Achievements.byId(sk.unlock);
      return a ? { bronze: 150, silver: 300, gold: 600, platinum: 1200 }[a.medal] || 300 : 300;
    },
    requirement: function (sk) {
      if (!sk.unlock) return 'Free';
      var a = FB.Achievements.byId(sk.unlock);
      return a ? 'Unlock: ' + a.title + ' - ' + a.desc : 'Locked';
    },
    count: function () { return LIST.filter(Skins.unlocked).length; },
    /* writes the skin into a settings snapshot (force = preview of a locked skin) */
    apply: function (S, id, force) {
      var sk = byId(id);
      if (!sk || sk.id === 0 || (!force && !Skins.unlocked(sk))) return;
      S.birdColor = sk.base; S.birdHue = sk.hue || 0; S.rainbowBird = !!sk.rainbow;
      if (sk.ghost) S.ghostMode = true;
      if (sk.trail) S.birdTrail = true;
      if (!S.hardMode && !S.worldActive) {
        var k;
        if (sk.mul) for (k in sk.mul) S[k] = S[k] * sk.mul[k];
        if (sk.set) for (k in sk.set) S[k] = sk.set[k];
      }
    },
    /* small picture of the skin for the picker */
    canvas: function (sk, size) {
      var u = FB.Assets.u, src = u.birds[sk.base][1];
      var hue = sk.rainbow ? 300 : sk.hue;
      if (hue) src = FB.Assets.hueRotate(src, hue);
      var c = document.createElement('canvas'); c.width = c.height = size;
      var x = c.getContext('2d'); x.imageSmoothingEnabled = false;
      var k = Math.min(size / src.width, size / src.height);
      if (sk.ghost) x.globalAlpha = 0.5;
      x.drawImage(src, (size - src.width * k) / 2, (size - src.height * k) / 2, src.width * k, src.height * k);
      return c;
    }
  };
  FB.Skins = Skins;
})(window.FB);
