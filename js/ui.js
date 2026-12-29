/*
 * ui.js
 * Port of SettingsActivity (the real settings screen of the Android app) plus a local score board.
 *
 * Same structure as the Android screen: header with back + search buttons, a LIVE preview card,
 * a row of category tabs, grouped rows (switch / slider with value pill / choice chips / colour
 * swatches / info / action rows), the Classic feel page, saved setups, share/import/export and an
 * About page. Titles, summaries, slider ranges, step sizes, hard limits, units and which rows appear
 * depending on other settings are taken from SettingsActivity.buildPages()/createSettings()/
 * refreshDependencies(). Colours and sizes come from SettingsActivity's COLOR_* constants and
 * res/layout/settings.xml (see css/settings.css).
 *
 * Not ported because the web engine has no such feature (see README): weather and lightning,
 * golden pipes, motion blur, drunk/jetpack/upside-down/reverse modes, fixed-step timing,
 * replays and videos, the online leaderboard + Flight Coins (needs a server), key re-binding,
 * vibration sub-options and the activity log.
 */
(function (FB) {
  'use strict';

  var S = FB.Settings;
  var D = FB.DEFAULTS;
  var BIG = 100000;                         // MAX_SCORE_VALUE
  var VERSION = '1.5.6';
  var MADE_BY = 'Breathe';
  var PROJECT_URL = 'https://github.com/FlappyRecreator/FlappyB64bitAndroid';
  var SLOTS_KEY = 'flappybird.slots.v1';
  var ID_KEY = 'flappybird.installId';

  var PIPE_COLORS = [0x73BF2E, 0xCF5B55, 0x638ED4, 0xDCC357, 0xE6E9EA, 0xDD84C7, 0x484B51, 0x9566CA,
    0xDD8D4C, 0x58B9AC, 0x8AC7EA, 0x83D2AC, 0xAC815B, 0x4F5E9E, 0xA14A62];
  var SKY = '#63D2E0', PRIMARY = '#FFD23F', VIOLET = '#9C8CFF', LIME = '#9BE15D', CORAL = '#FC7858';

  /* -------------------------------------------------------------- tiny helpers */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function hex(n) { var s = n.toString(16); while (s.length < 6) s = '0' + s; return '#' + s; }
  function round2(v) { return Math.round(v * 100) / 100; }
  function searchable(t) { return String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' '); }
  function store(key, value) {
    try { if (value === undefined) return window.localStorage.getItem(key); window.localStorage.setItem(key, value); } catch (e) { /* ignore */ }
    return null;
  }
  function plain(n, integer) {
    if (integer) return String(Math.round(n));
    var t = (Math.round(n * 100) / 100).toFixed(2);
    if (/00$/.test(t)) return t.slice(0, -3);
    if (/0$/.test(t)) return t.slice(0, -1);
    return t;
  }

  /* -------------------------------------------------------------- row specs */
  function T(key, title, sum) { return { type: 'toggle', key: key, title: title, sum: sum }; }
  /* times(): float slider step 0.05 / whole(): integer slider */
  function X(key, title, sum, lo, hi, min, max, zero) {
    return { type: 'slider', key: key, title: title, sum: sum, lo: lo, hi: hi, step: 0.05, min: min, max: max, unit: 'x', int: false, zero: zero };
  }
  function W(key, title, sum, lo, hi, step, min, max, unit) {
    return { type: 'slider', key: key, title: title, sum: sum, lo: lo, hi: hi, step: step, min: min, max: max, unit: unit, int: true };
  }
  function C(key, title, sum, opts) { return { type: 'choice', key: key, title: title, sum: sum, opts: opts }; }
  function ACH(a) { return { type: 'ach', ach: a, title: a.title, sum: a.desc }; }
  function STATROW(id, title, fn) { return { type: 'info', id: id, title: title, sum: fn }; }
  function Z(spec, zero) { spec.zero = zero; return spec; }
  function PAIR(key, title, a, b) { return C(key, title, null, [[0, a, SKY], [1, b, PRIMARY]]); }
  function V(title, sum, pill) { return { type: 'info', title: title, sum: sum, pill: pill }; }
  function A(id, title, sum, tone, run) { return { type: 'action', id: id, title: title, sum: sum, tone: tone, run: run }; }

  var NOTES = {
    startHeight: 'applies in the game', dayNightSeconds: 'the preview runs it faster',
    pipeMoveTier1: 'sample shown', pipeMoveTier2: 'sample shown',
    speedRamp: 'builds up as the score climbs', gapShrink: 'builds up as the score climbs',
    flapLimit: 'applies in the game', crashGravity: 'applies in the game', noClip: 'applies in the game',
    godFall: 'applies in the game', frameLimit: 'used in the game', godFallSeconds: 'applies in the game',
    medalBronze: 'applies in the game', medalSilver: 'applies in the game', medalGold: 'applies in the game', medalPlatinum: 'applies in the game',
    soundEnabled: 'heard in the game', soundVolume: 'heard in the game', hapticFeedback: 'felt in the game',
    autoPause: 'applies in the game', classicMenu: 'shown on the home and score screens', showFps: 'shown in the game',
    keyboard: 'used in the game', rightClickPauses: 'used in the game', hideCursor: 'used in the game'
  };

  /* keys that "Randomize" leaves alone (setting.randomizable = false in SettingsActivity) */
  var PERSONAL = {
    soundEnabled: 1, soundVolume: 1, hapticFeedback: 1, hideSettingsIcon: 1, pauseButton: 1, showTapGuide: 1, showGetReady: 1,
    juice: 1, clips: 1, ghost: 1, rival: 1, abilityButton: 1, gamepad: 1, botLevel: 1, botVision: 1, botAutoRestart: 1, showScore: 1, showStats: 1, hardMode: 1, hardScoreStyle: 1, skin: 1, envTime: 1, weather: 1, weatherAmount: 1, weatherWind: 1, backdrop: 1, backdropStrength: 1, autoPause: 1, showFps: 1, showHitboxes: 1, classicMenu: 1, keyboard: 1, rightClickPauses: 1, hideCursor: 1,
    frameLimit: 1, renderQuality: 1, displayFilter: 1, brightness: 1, contrast: 1, saturation: 1, colorShift: 1, scanlines: 1, vignette: 1, hudScale: 1, hudOpacity: 1,
    showProgress: 1, scorePopups: 1, showFlaps: 1, showTimer: 1, gapGuide: 1, autoRestart: 1, autoRestartDelay: 1, practiceMode: 1, milestoneFlash: 1,
    milestoneEvery: 1, fullscreenOnStart: 1, blur: 1, tintColor: 1, tintStrength: 1, fog: 1, spotlight: 1, spotlightRadius: 1, flashOnScore: 1, showBest: 1, showSessionBest: 1, showSessionRounds: 1, showFlapRate: 1, showClock: 1, showAltitude: 1, showVelocity: 1, scoreOffset: 1, readoutColor: 1, readoutSize: 1, hudAlign: 1, gapGuideColor: 1, gapGuideStyle: 1, progressColor: 1, progressWidth: 1, popupColor: 1, milestoneColor: 1, milestoneSound: 1, roundTimeLimit: 1, scoreGoal: 1, invincibleStart: 1, bonusEvery: 1, bonusPoints: 1, deathSlowMo: 1, timeScale: 1, tempoWobble: 1, flapCooldown: 1, holdFlap: 1, holdFlapRate: 1, hapticScale: 1, hapticOnScore: 1, soundPitch: 1, sfxWing: 1, sfxPoint: 1, sfxHit: 1, sfxDie: 1, sfxSwoosh: 1, tabTitleScore: 1, confirmLeave: 1, keepAwake: 1, speakScore: 1, settingsZoom: 1, reduceMotion: 1, medalBronze: 1, medalSilver: 1, medalGold: 1, medalPlatinum: 1,
    followbot: 1, followbotSmooth: 1, followbotRange: 1, followbotHud: 1, mirror: 1, upsideDown: 1, pipeFade: 1, pipeFadeDistance: 1, replayRecord: 1, replayCrashCam: 1, replaySpeed: 1, replayKeep: 1, replayMb: 1
  };

  /* refreshDependencies(): which rows are visible */
  var SHOW_IF = {
    wingSpeed: function (v) { return v.wingAnimation; },
    dayNightSeconds: function (v) { return v.dynamicDayNight; },
    pipeMoveTier1: function (v) { return v.movingPipes; },
    pipeMoveTier2: function (v) { return v.movingPipes; },
    screenShakeStrength: function (v) { return v.screenShake; },
    crashFlashColor: function (v) { return v.crashFlash; },
    crashFlashStrength: function (v) { return v.crashFlash; },
    crashFlashLengthMs: function (v) { return v.crashFlash; },
    crashFlashFade: function (v) { return v.crashFlash; },
    tiltStyle: function (v) { return v.birdTilt; },
    maxTiltUp: function (v) { return v.birdTilt; },
    maxTiltDown: function (v) { return v.birdTilt; },
    tiltSpeed: function (v) { return v.birdTilt; },
    rampTopSpeed: function (v) { return v.speedRamp > 0; },
    rampMinGap: function (v) { return v.gapShrink > 0; },
    soundVolume: function (v) { return v.soundEnabled; },
    godFall: function (v) { return v.noClip; },
    hardScoreStyle: function (v) { return v.hardMode; },
    weatherAmount: function (v) { return v.weather > 0; },
    weatherWind: function (v) { return v.weather > 0; },
    backdropStrength: function (v) { return v.backdrop > 0; },
    tintStrength: function (v) { return v.tintColor > 0; },
    spotlightRadius: function (v) { return v.spotlight; },
    bonusPoints: function (v) { return v.bonusEvery > 0; },
    holdFlapRate: function (v) { return v.holdFlap; },
    autoRestartDelay: function (v) { return v.autoRestart; },
    milestoneEvery: function (v) { return v.milestoneFlash || v.speakScore; },
    milestoneColor: function (v) { return v.milestoneFlash; },
    milestoneSound: function (v) { return v.milestoneFlash; },
    popupColor: function (v) { return v.scorePopups; },
    gapGuideColor: function (v) { return v.gapGuide; },
    gapGuideStyle: function (v) { return v.gapGuide; },
    progressColor: function (v) { return v.showProgress; },
    progressWidth: function (v) { return v.showProgress; },
    godFallSeconds: function (v) { return v.noClip && v.godFall; }
  };
  /* rows that stay visible but are greyed out */
  var DISABLED_IF = {
    background: function (v) { return v.dynamicDayNight; },
    pipeColor: function (v) { return v.randomPipeColors; }
  };

  /* SettingsActivity.CLASSIC_VALUES (entries the web engine implements) */
  var CLASSIC = [
    ['Flight', 'gravity', 0.75], ['Flight', 'jumpStrength', 0.78], ['Flight', 'maxFallSpeed', 1.25], ['Flight', 'ceiling', false],
    ['Flight', 'flapLimit', true], ['Flight', 'crashGravity', 1],
    ['Pipes', 'gameSpeed', 0.91], ['Pipes', 'pipeGap', 0.91], ['Pipes', 'pipeSpacing', 0.8], ['Pipes', 'gapPlacement', 1],
    ['Pipes', 'movingPipes', false],
    ['Bird', 'hitboxShape', 1], ['Bird', 'birdPosition', 31], ['Bird', 'startHeight', 36], ['Bird', 'wingSpeed', 1.7],
    ['Bird', 'tiltStyle', 1], ['Bird', 'maxTiltUp', 20], ['Bird', 'maxTiltDown', 90],
    ['Look', 'bgScrollSpeed', 0], ['Look', 'gameOverOpacity', 0], ['Look', 'screenShake', false], ['Look', 'crashFlash', true],
    ['Look', 'crashFlashLengthMs', 1000], ['Look', 'crashFlashFade', 1],
    ['Scoring', 'scorePoint', 3]
  ];
  var CLASSIC_SUMMARY = 'Matches the flight, pipes and scoring of the 2013 Android game';
  var PERSONAL_RESET_EXEMPT = PERSONAL;     // isPersonal(): Classic feel does not touch these

  /* -------------------------------------------------------------- pages (buildPages) */
  function deathText(k) {
    var st = FB.Stats.get(), n = st.deaths[k] | 0, tot = (st.deaths.pipe | 0) + (st.deaths.ground | 0) + (st.deaths.other | 0);
    return n + (tot ? '  (' + Math.round(n / tot * 100) + '%)' : '');
  }
  function pageDefs(ui) {
    return [
      { id: 'all', name: 'All', groups: [
        ['Start here', [
          T('hardMode', 'Hard mode', 'Fixed rules for everyone: tighter pipes, a little faster, and two pipes for one point. Your own gameplay settings are ignored while it is on. It keeps its own high score'),
          A('reset_quick', 'Reset to defaults', 'Puts every setting back to normal. Your high score and saved setups are kept', 'primary', function () { ui.confirmReset(); })]]] },
      { id: 'classic', name: 'Classic', intro: 'One tap to play like the 2013 original, and a check of every setting it changes', groups: [
        ['Classic feel', [
          A('classic_on', 'Use classic feel', CLASSIC_SUMMARY, 'primary', function () { ui.applyClassic(); }),
          A('classic_off', 'Back to standard feel', 'Puts every setting below back to its default', '', function () { ui.applyStandard(); }),
          { type: 'info', id: 'classic_status', title: 'Matching Classic feel', sum: 'Each setting below shows its Classic value', pill: '0/0' }]]] },
      { id: 'bird', name: 'Bird', intro: 'How the bird looks, how big it is, where it flies and how it tilts', groups: [
        ['Look', [
          C('birdColor', 'Color', null, [[0, 'Yellow', '#FAD337'], [1, 'Blue', '#5AA9F8'], [2, 'Red', '#F26B5E'], [-1, 'Random', PRIMARY]]),
          W('birdHue', 'Tint', 'Shifts the bird around the color wheel', 0, 350, 10, 0, 359, 'deg'),
          T('rainbowBird', 'Rainbow bird', 'Cycles through every color in flight'),
          T('birdTrail', 'Trail', 'Leaves fading copies behind the bird'),
          T('wingAnimation', 'Wing animation', 'Flaps the wings after each tap'),
          X('wingSpeed', 'Wing speed', 'How quickly the wings beat', 0.25, 4, 0.1, 10),
          T('ghostMode', 'Ghost bird', 'Makes the bird see-through')]],
        ['Size', [
          X('birdSize', 'Bird size', null, 0.25, 3, 0.1, 10),
          X('birdHitbox', 'Hitbox', 'How much of the bird can be hit', 0, 2, 0, 5),
          PAIR('hitboxShape', 'Hitbox shape', 'Bird', 'Square')]],
        ['Position', [
          W('birdPosition', 'Distance across', 'How far across the screen the bird flies', 10, 50, 1, 10, 90, '%'),
          W('startHeight', 'Starting height', 'Where the bird waits for the first tap', 20, 80, 2, 10, 90, '%')]],
        ['Tilt', [
          T('birdTilt', 'Bird tilts', 'Noses up on a flap and dives when falling'),
          PAIR('tiltStyle', 'Tilt style', 'Smooth', 'Classic'),
          W('maxTiltUp', 'Nose-up angle', null, 0, 90, 5, 0, 90, 'deg'),
          W('maxTiltDown', 'Dive angle', null, 0, 90, 5, 0, 90, 'deg'),
          X('tiltSpeed', 'Tilt speed', null, 0.25, 3, 0.1, 10)]]] },
      { id: 'world', name: 'World', intro: 'The sky behind the game', groups: [
        ['Sky', [
          T('dynamicDayNight', 'Day and night cycle', 'Slowly fades from day to night and back'),
          W('dayNightSeconds', 'Cycle length', 'Time for one full day and night', 15, 600, 15, 5, 3600, 's'),
          C('background', 'Background', null, [[0, 'Day', SKY], [1, 'Night', VIOLET], [-1, 'Random', PRIMARY]]),
          X('bgScrollSpeed', 'Sky speed', 'How fast the background drifts', 0, 3, 0, 10),
          X('groundScrollSpeed', 'Ground speed', null, 0, 3, 0, 10)]]] },
      { id: 'pipes', name: 'Pipes', intro: 'How pipes look, how far apart they are and how they move', groups: [
        ['Look', [
          { type: 'swatch', key: 'pipeColor', title: 'Color' },
          T('randomPipeColors', 'Random colors', 'Every pipe picks its own color'),
          X('pipeWidth', 'Width', null, 0.25, 3, 0.1, 10)]],
        ['Layout', [
          X('pipeGap', 'Gap', 'Opening between the top and bottom pipe', 0.5, 3, 0.1, 10),
          X('pipeSpacing', 'Spacing', 'Distance from one pipe to the next', 0.5, 3, 0.1, 10),
          X('pipeVariation', 'Height variation', 'How far the gaps wander up and down', 0, 3, 0, 10),
          PAIR('gapPlacement', 'Gap heights', 'Even', 'Classic')]],
        ['Moving pipes', [
          T('movingPipes', 'Moving pipes', 'Pipes drift up and down at high scores'),
          W('pipeMoveTier1', 'Start moving at', 'Score where the pipes begin to drift', 0, 5000, 50, 0, BIG, 'score'),
          W('pipeMoveTier2', 'Move faster at', 'Score where they speed up', 0, 5000, 50, 0, BIG, 'score')]]] },
      { id: 'physics', name: 'Physics', intro: 'How the bird flies and falls, how fast the game runs and how it gets harder', groups: [
        ['Flight', [
          X('gravity', 'Gravity', null, 0, 3, 0, 10),
          X('jumpStrength', 'Flap strength', null, 0, 3, 0, 10),
          X('birdHangDelay', 'Hang time', 'Pause before the bird tips into a dive', 0, 3, 0, 10)]],
        ['Falling', [
          X('maxFallSpeed', 'Max fall speed', 'Caps how fast the bird drops, compared to a flap', 0, 4, 0, 10, 'Off'),
          T('ceiling', 'Ceiling', 'Keeps the bird from flying far above the screen'),
          T('flapLimit', 'No flapping off screen', 'Taps do nothing while the bird is above the top edge'),
          X('crashGravity', 'Crash fall', 'How hard the bird drops after a crash', 0.5, 3, 0, 10)]],
        ['Speed', [
          X('gameSpeed', 'Game speed', null, 0.25, 3, 0.1, 10),
          X('pipeSpeedVariation', 'Speed surprise', 'Random speed change every round', 0, 1, 0, 1)]],
        ['Wind', [
          X('wind', 'Wind', 'A gusty push that nudges the bird up and down', 0, 2, 0, 5, 'Off'),
          X('windSpeed', 'Gust speed', null, 0.25, 3, 0.1, 10)]],
        ['Difficulty', [
          W('speedRamp', 'Speeds up', 'Faster for every 10 points you score', 0, 25, 1, 0, 100, '%'),
          X('rampTopSpeed', 'Top speed', 'Where the speeding up stops', 1, 5, 1, 10),
          W('gapShrink', 'Gap shrinks', 'Tighter for every 10 points you score', 0, 25, 1, 0, 100, '%'),
          W('rampMinGap', 'Smallest gap', 'Where the shrinking stops', 30, 100, 5, 10, 100, '%')]]] },
      { id: 'scoring', name: 'Scoring', intro: 'How points are counted and what each medal takes', groups: [
        ['Points', [
          W('scoreMultiplier', 'Points per pipe', null, 1, 10, 1, 0, 1000, 'score'),
          C('scorePoint', "Point is scored at the pipe's", null, [[2, 'Start', SKY], [1, 'Middle', VIOLET], [0, 'End', PRIMARY], [3, 'Classic', LIME]])]],
        ['Medals', [
          W('medalBronze', 'Bronze', 'Score needed for each medal', 0, 200, 5, 0, BIG, 'score'),
          W('medalSilver', 'Silver', null, 0, 200, 5, 0, BIG, 'score'),
          W('medalGold', 'Gold', null, 0, 200, 5, 0, BIG, 'score'),
          W('medalPlatinum', 'Platinum', null, 0, 200, 5, 0, BIG, 'score')]]] },
      { id: 'modes', name: 'Modes', intro: 'Cheats for fun rounds', groups: [
        ['Hard mode', [
          T('hardMode', 'Hard mode', 'Fixed rules for everyone: tighter pipes, a little faster, and two pipes for one point. Your own gameplay settings are ignored while it is on. It keeps its own high score'),
          PAIR('hardScoreStyle', 'Hard mode score display', 'Half points', 'Whole points')]],
        ['Cheats', [
          T('noClip', 'God mode', 'Nothing can kill the bird'),
          T('godFall', 'Fall out to end the run', 'Leaving the screen for too long ends the round, so the score still counts'),
          { type: 'slider', key: 'godFallSeconds', title: 'Time off screen', sum: 'How long the bird can stay off screen in God mode', lo: 0.5, hi: 10, step: 0.5, min: 0.1, max: 60, unit: 's', int: false },
          T('autopilot', 'Autopilot', 'The bird flies itself after you tap to start'),
          W('extraLives', 'Extra lives', 'Hits you can survive in each round', 0, 5, 1, 0, 9, 'score')]],
        ['Bot', [
          C('botLevel', 'Bot level', 'The Bot button on the home screen flies the game for you. Rookie reacts slowly and makes mistakes, Pro reacts like a good player, Perfect plans every frame', [[1, 'Rookie', SKY], [2, 'Pro', PRIMARY], [3, 'Perfect', LIME]]),
          T('botVision', 'Show bot plan', 'Dots show the path the bot has planned'),
          T('botAutoRestart', 'Bot restarts itself', 'After a crash the bot starts the next round on its own'),
          A('botForget', 'Forget what the bot learned', 'The bot learns from every crash and gets steadier with practice. This clears that memory', '', function () { FB.Bot.forget(); ui.announce('The bot forgot everything it learned'); })]],
        ['Racing', [
          T('ghost', 'Ghost of your best round', 'A see-through bird flies your best round of this world beside you'),
          T('rival', 'Race the bot', 'A bot bird (using the Bot level above) flies the same pipes beside you and keeps its own score')]]] },
      { id: 'screen', name: 'Screen', intro: 'Effects and what shows on screen during a round', groups: [
        ['Effects', [
          T('juice', 'Extra effects', 'Puffs when you flap, sparkles for each point, a feather burst on a crash and confetti for a new best'),
          T('clips', 'Replay clips', 'Records every round so you can save it as a video from the game-over screen. Uses a little extra battery'),
          T('screenShake', 'Screen shake', 'Rattles the screen on crashes'),
          X('screenShakeStrength', 'Shake strength', null, 0, 3, 0, 10)]],
        ['Crash flash', [
          T('crashFlash', 'Crash flash', 'Flashes the screen when the bird hits something'),
          C('crashFlashColor', 'Flash color', null, [[0, 'White', '#F2F2F2'], [1, 'Red', '#FF6B60'], [2, 'Yellow', PRIMARY], [3, 'Black', '#8791A8']]),
          W('crashFlashStrength', 'Brightness', null, 0, 100, 5, 0, 100, '%'),
          W('crashFlashLengthMs', 'Length', 'How long the flash takes to fade', 50, 1500, 10, 10, 5000, 'ms'),
          PAIR('crashFlashFade', 'Fade', 'Even', 'Sharp')]],
        ['Game over', [
          W('gameOverOpacity', 'Screen dimming', 'How dark it gets behind the score panel', 0, 100, 1, 0, 100, '%')]],
        ['On screen', [
          T('hideSettingsIcon', 'Hide settings button', 'The top right corner still opens settings'),
          T('classicMenu', 'Original menu buttons', 'Rate button on the home screen and a score button after a crash'),
          T('showGetReady', 'Get Ready sign', 'Shown before each round starts'),
          T('showTapGuide', 'Tap guide', 'The tap hint under the bird before each round'),
          T('showStats', 'Round stats', 'After a crash, shows how you died, your flaps and the round time above the score panel'),
          T('showScore', 'Score while playing', 'Turn off to play without watching the count. Your score still shows after the round')]],
        ['Performance', [
          C('renderQuality', 'Picture quality', 'Lower quality draws fewer pixels so the game runs smoother on slower phones. Balanced suits most phones. Try Fast if it still lags, or Sharp on a fast phone', [[0, 'Balanced', PRIMARY], [3, 'Fast', LIME], [2, 'Good', SKY], [1, 'Sharp', VIOLET]]),
          C('frameLimit', 'Frame rate limit', 'Lower limits save battery. Unlimited follows your screen', [[0, 'Unlimited', PRIMARY], [30, '30', '#FC7858'], [60, '60', SKY], [90, '90', VIOLET], [120, '120', LIME]])]],
        ['Debug', [
          T('showFps', 'FPS counter', 'Shows frames per second in the top left corner'),
          T('showHitboxes', 'Show hitboxes', 'Outlines everything that can collide')]]] },
      { id: 'display', name: 'Display', intro: 'Filters and screen effects for the whole game', groups: [
        ['Filter', [
          C('displayFilter', 'Color filter', null, [[0, 'None', PRIMARY], [1, 'Gray', '#B8BFCC'], [2, 'Sepia', '#C9A27A'], [3, 'Invert', VIOLET], [4, 'Alien', LIME]]),
          X('brightness', 'Brightness', null, 0.5, 1.5, 0.2, 2),
          X('contrast', 'Contrast', null, 0.5, 1.5, 0.2, 2),
          X('saturation', 'Color strength', 'Below 1x fades the colors, above 1x boosts them', 0, 2, 0, 4, 'Gray'),
          W('colorShift', 'Color shift', 'Turns every color around the color wheel', 0, 350, 10, 0, 359, 'deg')]],
        ['Overlays', [
          Z(W('blur', 'Blur', 'Softens the whole picture', 0, 6, 1, 0, 20, 'px'), 'Off'),
          C('tintColor', 'Tint', null, [[0, 'None', PRIMARY], [1, 'Red', '#FF6B60'], [2, 'Blue', '#5AA9F8'], [3, 'Green', LIME], [4, 'Gold', '#E8B93A'], [5, 'Purple', VIOLET]]),
          X('tintStrength', 'Tint strength', null, 0.05, 0.6, 0, 1),
          X('fog', 'Fog', 'Mist that thickens towards the ground', 0, 1, 0, 1, 'Off'),
          T('spotlight', 'Spotlight', 'Everything is dark except a circle around the bird'),
          X('spotlightRadius', 'Spotlight size', null, 0.5, 3, 0.2, 6),
          T('flashOnScore', 'Flash on score', 'A faint white blink for every point')]],
        ['Retro look', [
          T('scanlines', 'Scanlines', 'Thin dark lines like an old TV'),
          T('vignette', 'Vignette', 'Darkens the corners of the screen')]]] },
      { id: 'hud', name: 'HUD', intro: 'What the game shows you while you play', groups: [
        ['Score', [
          X('hudScale', 'Score size', null, 0.5, 2, 0.25, 3),
          X('hudOpacity', 'Score opacity', null, 0.1, 1, 0.1, 1),
          T('scorePopups', 'Score popups', 'A +1 floats up from the bird for every point'),
          T('showProgress', 'Medal progress', 'A bar under the score showing the next medal')]],
        ['Layout and style', [
          W('scoreOffset', 'Score position', 'Moves the score up or down', -10, 30, 1, -15, 60, '%'),
          C('hudAlign', 'Readouts side', null, [[0, 'Left', SKY], [1, 'Right', PRIMARY]]),
          C('readoutColor', 'Readout color', null, [[0, 'White', '#F2F2F2'], [1, 'Yellow', PRIMARY], [2, 'Cyan', SKY], [3, 'Green', LIME], [4, 'Pink', '#FF8FC7']]),
          X('readoutSize', 'Readout size', null, 0.7, 2, 0.5, 3),
          C('gapGuideColor', 'Gap guide color', null, [[0, 'White', '#F2F2F2'], [1, 'Yellow', PRIMARY], [2, 'Cyan', SKY], [3, 'Green', LIME], [4, 'Pink', '#FF8FC7']]),
          PAIR('gapGuideStyle', 'Gap guide line', 'Dotted', 'Solid'),
          C('progressColor', 'Progress bar color', null, [[0, 'White', '#F2F2F2'], [1, 'Yellow', PRIMARY], [2, 'Cyan', SKY], [3, 'Green', LIME], [4, 'Pink', '#FF8FC7']]),
          X('progressWidth', 'Progress bar width', null, 0.5, 2, 0.3, 3)]],
        ['More readouts', [
          T('showBest', 'Best score', 'Your high score while you play'),
          T('showSessionBest', 'Session best', 'Best score since you opened the game'),
          T('showSessionRounds', 'Round number', 'Which round of this session you are on'),
          T('showFlapRate', 'Flap rate', 'Flaps per second this round'),
          T('showClock', 'Clock', 'The time of day'),
          T('showAltitude', 'Height', 'How high the bird is, from 0 to 100 percent'),
          T('showVelocity', 'Bird speed', 'Up/down speed of the bird')]],
        ['Readouts', [
          T('showFlaps', 'Flap counter', 'Counts your flaps in the current round'),
          T('showTimer', 'Round timer', 'Seconds since the round started'),
          T('gapGuide', 'Gap guide', 'A dotted line from the bird to the middle of the next gap')]]] },
      { id: 'rounds', name: 'Rounds', intro: 'How rounds start, end and are remembered', groups: [
        ['Restarting', [
          T('autoRestart', 'Auto restart', 'Starts a new round by itself after a crash'),
          W('autoRestartDelay', 'Restart delay', 'Extra time to read the score panel first', 0, 10, 1, 0, 60, 's')]],
        ['Goals and limits', [
          Z(W('roundTimeLimit', 'Round time limit', 'The round ends when time runs out', 0, 120, 5, 0, 3600, 's'), 'Off'),
          Z(W('scoreGoal', 'Score goal', 'The round ends when you reach it', 0, 100, 5, 0, BIG, 'score'), 'Off'),
          Z(X('invincibleStart', 'Safe start', 'Seconds nothing can hurt you after the first tap', 0, 5, 0, 30, 'Off'), 'Off'),
          Z(W('bonusEvery', 'Bonus pipe', 'Every Nth pipe gives bonus points', 0, 20, 1, 0, 1000, 'score'), 'Off'),
          W('bonusPoints', 'Bonus points', null, 1, 20, 1, 0, 1000, 'pts'),
          T('deathSlowMo', 'Death slow motion', 'Slows time for a moment after a crash')]],
        ['Practice', [
          T('practiceMode', 'Practice mode', 'Rounds are not saved: no high score and no score list')]],
        ['Milestones', [
          T('milestoneFlash', 'Milestone flash', 'A golden flash and swoosh every few points'),
          W('milestoneEvery', 'Every', null, 5, 100, 5, 1, 1000, 'score'),
          C('milestoneColor', 'Flash color', null, [[0, 'White', '#F2F2F2'], [1, 'Yellow', PRIMARY], [2, 'Cyan', SKY], [3, 'Green', LIME], [4, 'Pink', '#FF8FC7']]),
          T('milestoneSound', 'Milestone sound', 'A swoosh with the flash')]],
        ['Popups', [C('popupColor', 'Popup color', null, [[0, 'White', '#F2F2F2'], [1, 'Yellow', PRIMARY], [2, 'Cyan', SKY], [3, 'Green', LIME], [4, 'Pink', '#FF8FC7']])]]] },
      { id: 'assist', name: 'Assist', intro: 'Helpers that play or guide for you. Rounds that use them do not count', groups: [
        ['Pipe followbot', [
          T('followbot', 'Pipe followbot', 'The gap of the next pipe is kept level with the bird, so it cannot hit a pipe. No score, stats or replay is saved'),
          X('followbotSmooth', 'Followbot speed', 'How fast the gap follows the bird. 1x jumps there at once, lower glides', 0.1, 1, 0.1, 1),
          W('followbotRange', 'Pipes it moves', 'How many pipes ahead follow the bird', 1, 3, 1, 1, 3, 'pipes'),
          T('followbotHud', 'Show the tag', 'A PIPE FOLLOWBOT label while you play')]]] },
      { id: 'twist', name: 'Twists', intro: 'Ways to make a round look and feel different. The game itself plays the same', groups: [
        ['Flip the screen', [
          T('mirror', 'Mirror', 'Flips the picture left to right while you play. Taps still work'),
          T('upsideDown', 'Upside down', 'Turns the picture upside down while you play')]],
        ['Hidden pipes', [
          T('pipeFade', 'Pipe fade', 'Pipes only show up when they are close'),
          W('pipeFadeDistance', 'Fade distance', 'How far ahead pipes become visible, as a share of the screen width', 20, 100, 5, 10, 100, '%')]]] },
      { id: 'replays', name: 'Replays', intro: 'Recording and watching your rounds', groups: [
        ['Recording', [
          T('replayRecord', 'Record replays', 'Saves every round so you can watch it again from the Replays screen'),
          T('replayCrashCam', 'Crash slow motion', 'Plays the last seconds of a round in slow motion after a crash')]],
        ['Watching', [
          C('replaySpeed', 'Starting speed', 'The speed a replay opens at', [[0.25, '0.25x', SKY], [0.5, '0.5x', SKY], [1, '1x', PRIMARY], [2, '2x', SKY], [4, '4x', SKY]])]],
        ['Storage', [
          W('replayKeep', 'Replays to keep', 'Older ones are removed, but never your favourites', 10, 200, 10, 5, 1000, 'replays'),
          W('replayMb', 'Storage limit', 'Replays are small, about 6 KB a minute', 10, 200, 10, 5, 2000, 'MB')]]] },
      { id: 'tools', name: 'Tools', intro: 'Fullscreen and screenshots', groups: [
        ['Tools', [
          A('fullscreen', 'Fullscreen', 'Switches the game to fullscreen and back', '', function () { var r = FB.Extras.fullscreen(); ui.announce(r === 'unsupported' ? 'Fullscreen is not available here' : r === 'on' ? 'Fullscreen on' : 'Fullscreen off'); }),
          T('fullscreenOnStart', 'Fullscreen on first tap', 'Goes fullscreen the first time you tap the game'),
          A('screenshot', 'Save screenshot', 'Saves the current game picture as a .png', '', function () { ui.announce(FB.Extras.screenshot() ? 'Screenshot saved' : 'Could not take a screenshot'); })]]] },
      { id: 'feel', name: 'Feel', intro: 'Timing and input', groups: [
        ['Time', [
          X('timeScale', 'Slow motion', 'Below 1x slows the whole game, above 1x speeds it up', 0.25, 2, 0.1, 4),
          X('tempoWobble', 'Tempo wobble', 'The speed swells and fades as you play', 0, 0.5, 0, 0.9, 'Off')]],
        ['Flapping', [
          W('flapCooldown', 'Flap cooldown', 'Shortest time between two flaps', 0, 400, 10, 0, 2000, 'ms'),
          T('holdFlap', 'Hold to flap', 'Keep a finger, mouse button or Space held to flap again and again'),
          X('holdFlapRate', 'Hold flap rate', 'Flaps per second while held', 1, 10, 0.5, 30)]]] },
      { id: 'system', name: 'System', intro: 'Browser and device behaviour', groups: [
        ['Browser', [
          T('tabTitleScore', 'Score in tab title', 'Shows your score in the browser tab'),
          T('confirmLeave', 'Ask before leaving', 'Asks to confirm if you close the page during a run'),
          T('keepAwake', 'Keep screen awake', 'Stops the screen from sleeping during a run'),
          T('speakScore', 'Speak the score', 'Says the score out loud at every milestone'),
          X('settingsZoom', 'Settings size', 'Makes this screen bigger or smaller (applies next time it opens)', 0.8, 1.4, 0.5, 2)]],
        ['Comfort', [
          T('reduceMotion', 'Reduce motion', 'Turns off shake, flashes, trail and popups')]],
        ['Session', [
          A('reset_session', 'Reset session stats', 'Clears the session best and round counter', '', function () { FB.Extras.resetSession(); ui.announce('Session stats reset'); })]]] },
      { id: 'sound', name: 'Sound', intro: 'Sound effects and vibration', groups: [
        ['Sound', [
          T('soundEnabled', 'Sound effects', 'Flaps, points and crashes'),
          W('soundVolume', 'Effects volume', null, 0, 100, 5, 0, 100, '%'),
          T('musicEnabled', 'Music', 'A short looping tune made by the game'),
          W('musicVolume', 'Music volume', null, 0, 100, 5, 0, 100, '%')]],
        ['Mixer', [
          X('soundPitch', 'Pitch', 'Plays every sound higher or lower', 0.5, 2, 0.25, 4),
          T('sfxWing', 'Flap sound', null), T('sfxPoint', 'Point sound', null), T('sfxHit', 'Hit sound', null),
          T('sfxDie', 'Fall sound', null), T('sfxSwoosh', 'Swoosh sound', null)]],
        ['Vibration', [
          X('hapticScale', 'Vibration strength', null, 0.25, 3, 0, 5, 'Off'),
          T('hapticOnScore', 'Vibrate on points', 'A small buzz for every point'),
          T('hapticFeedback', 'Vibration', 'Feel flaps, crashes and buttons. Browsers and devices without a vibration motor skip it')]]] },
      { id: 'controls', name: 'Controls', intro: 'Keyboard, mouse and pausing', groups: [
        ['Keyboard and mouse', [
          T('keyboard', 'Keyboard controls', 'Play with a keyboard. Space or Arrow Up flaps, Enter presses the buttons, P or Esc pauses'),
          V('Flap', 'Also presses Play on the menus', 'Space'),
          V('Flap, second key', null, 'Arrow Up'),
          V('Pause and resume', 'Esc also pauses during a run', 'P'),
          V('Play and restart', null, 'Enter'),
          T('rightClickPauses', 'Right click pauses', 'Right mouse button pauses and resumes a run'),
          T('hideCursor', 'Hide the mouse pointer', 'Hidden during a run until you move the mouse')]],
        ['Pausing', [
          T('pauseButton', 'Pause button', 'Shows a pause button while you play'),
          T('autoPause', 'Pause when you leave', 'Freezes the round until you tap again')]]] },
      { id: 'presets', name: 'Presets', intro: 'Save, share and reset your setup', groups: [
        ['Saved setups', [{ type: 'slot', slot: 1 }, { type: 'slot', slot: 2 }, { type: 'slot', slot: 3 }]],
        ['Quick actions', [
          A('randomize', 'Randomize', 'Shuffles looks, physics and modes', '', function () { ui.randomize(); }),
          A('reset_all', 'Reset to defaults', 'Saved setups and your high score are kept', '', function () { ui.confirmReset(); }),
          A('reset_high', 'Reset high score', function () { return 'Current high score: ' + FB.Store.getHighScore(); }, '', function () { ui.confirmResetHigh(); }),
          A('reset_slots', 'Delete saved setups', 'Clears all three slots', 'error', function () { ui.confirmDeleteSlots(); })]],
        ['Share and back up', [
          A('export', 'Export to file', 'Saves every setting as a .json file', '', function () { ui.exportFile(); }),
          A('import', 'Import from file', 'Loads a settings file, and can be undone', '', function () { ui.importFile(); }),
          A('share', 'Share settings', 'Sends your setup to a friend as text', '', function () { ui.shareText(); }),
          A('paste', 'Paste settings', 'Imports a setup someone sent you as text', '', function () { ui.pasteDialog(); }),
          A('edit_text', 'Edit as text', 'See and change every setting at once, past the slider limits', '', function () { ui.editText(); })]]] },
      { id: 'about', name: 'About', groups: [
        ['About', [{ type: 'about' }]],
        ['With respect to the original', [{ type: 'info', title: 'Flappy Bird',
          sum: 'Flappy Bird was created by Dong Nguyen and released by .GEARS Studios in 2013. All credit for the original idea, design, characters, artwork and sounds belongs to its creator. Flappy Bird is a trademark of its owner, used here only to describe the game this app recreates.\n\n' +
            'This recreation was made out of deep respect and admiration for the original game. It is a free, non-commercial fan project and is not affiliated with, endorsed by or connected to the original creator or the owner of the Flappy Bird name.\n\n' +
            'If the creator or the owner of the name or assets has any concern, the project will be taken down, or handed over in full if they ask.' }]],
        ['This app', [
          A('about_version', 'Version', function () { return VERSION + '  ·  tap to copy app info'; }, '', function () { ui.copyInfo(); }),
          { type: 'info', id: 'about_build', title: 'Build', sum: function () { return 'HTML5 web port, ' + (FB.Assets.usingEmbedded ? 'opened from a file' : 'served over ' + location.protocol.replace(':', '')); } },
          { type: 'info', id: 'about_device', title: 'Your device', sum: function () { return deviceText(); } },
          { type: 'info', id: 'about_id', title: 'Install ID', sum: function () { return installId() + '  ·  random, stays on this browser'; } },
          { type: 'info', id: 'about_high', title: 'High score', sum: function () { return String(FB.Store.getHighScore()); } },
          { type: 'info', id: 'about_setup', title: 'Your setup', sum: function () { return ui.setupText(); } },
          A('about_copy', 'Copy app info', 'Version, device and setup details to paste into a bug report', '', function () { ui.copyInfo(); })]],
        ['Links', [
          A('about_github', 'GitHub page', 'Source code of the Android app, updates and the license', '', function () { window.open(PROJECT_URL, '_blank', 'noopener'); }),
          A('about_report', 'Report a bug', 'Opens the issues page', '', function () { window.open(PROJECT_URL + '/issues', '_blank', 'noopener'); })]]] }
    ];
  }

  function installId() {
    var id = store(ID_KEY);
    if (!id) {
      id = '';
      for (var i = 0; i < 8; i++) id += Math.floor(Math.random() * 16).toString(16);
      store(ID_KEY, id);
    }
    return id;
  }
  function deviceText() {
    var ua = navigator.userAgent || '';
    var m = ua.match(/\(([^)]*)\)/);
    return (m ? m[1] : ua).slice(0, 80) + ', ' + screen.width + ' x ' + screen.height + ' px';
  }

  /* -------------------------------------------------------------- UI object */
  var UI = {
    open: null,
    rows: [],            // every row object with a key (incl. Classic twins)
    searching: false,
    page: 'all',
    undoValues: null,

    init: function (game, root) {
      this.game = game; this.host = root;
      game.onOpenSettings = function () { UI.openSettings(); };
      game.onOpenScores = function () { UI.openScores(); };
    },

    isBlocked: function () { return !!this.open; },

    close: function () {
      if (!this.open) return;
      if (FB.Preview) FB.Preview.detach();
      if (this.ro) { this.ro.disconnect(); this.ro = null; }
      clearTimeout(this.captionTimer); clearTimeout(this.snackTimer);
      this.host.innerHTML = '';
      this.open = null;
      this.rows = [];
      this.game.settingsClosed();
    },

    /* ---------------------------------------------------------------- shell (header) */
    shell: function (title, withSearch) {
      var root = el('div'); root.id = 'st-root'; root.tabIndex = -1;
      this.root = root;
      var panes = el('div', 'st-panes');
      var previewPane = el('div', 'st-pane-preview');
      var header = el('div', 'st-header');
      var back = el('button', 'st-round');
      back.type = 'button'; back.setAttribute('aria-label', 'Back');
      back.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8"/></svg>';
      back.addEventListener('click', function () { if (UI.searching) UI.closeSearch(); else UI.close(); });
      var h = el('h1', 'st-title', title);
      header.appendChild(back); header.appendChild(h);
      if (withSearch) {
        var field = el('input', 'st-search');
        field.type = 'text'; field.placeholder = 'Search settings'; field.maxLength = 60; field.setAttribute('aria-label', 'Search settings');
        field.setAttribute('autocomplete', 'off'); field.spellcheck = false;
        field.addEventListener('input', function () { if (UI.searching) UI.applySearch(field.value, true); });
        field.addEventListener('keydown', function (e) { if (e.key === 'Enter') field.blur(); });
        var sb = el('button', 'st-round');
        sb.type = 'button'; sb.setAttribute('aria-label', 'Search settings');
        sb.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';
        sb.addEventListener('click', function () { if (UI.searching) UI.closeSearch(); else UI.openSearch(); });
        header.appendChild(field); header.appendChild(sb);
        this.searchField = field;
      }
      previewPane.appendChild(header);
      panes.appendChild(previewPane);
      var settingsPane = el('div', 'st-pane-settings');
      panes.appendChild(settingsPane);
      root.appendChild(panes);
      this.panes = panes; this.previewPane = previewPane; this.settingsPane = settingsPane; this.header = header;

      root.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        e.stopPropagation(); e.preventDefault();
        if (UI.dialogOpen) UI.closeDialog();
        else if (UI.searching) UI.closeSearch();
        else UI.close();
      });
      this.host.innerHTML = '';
      this.host.appendChild(root);
      return root;
    },

    layoutPanes: function () {
      var r = this.root.getBoundingClientRect();
      var w = r.width, h = r.height;
      var side = w > h && w >= 520;
      this.panes.classList.toggle('side', side);
      if (this.card) this.card.style.height = side ? '' : Math.max(120, Math.min(Math.round(h * 0.30), 300)) + 'px';
    },

    /* ---------------------------------------------------------------- settings screen */
    openSettings: function () {
      this.open = 'settings';
      this.shell('SETTINGS', true);
      this.rows = []; this.pages = []; this.groups = []; this.tabs = {};
      this.searching = false;

      // live preview card
      var card = el('div', 'st-card'); this.card = card;
      var host = el('div', 'st-preview-host'); card.appendChild(host);
      card.appendChild(el('div', 'st-badge', 'LIVE'));
      this.caption = el('div', 'st-caption'); card.appendChild(this.caption);
      this.previewPane.appendChild(card);

      // tabs + scroll
      var tabs = el('div', 'st-tabs'); this.tabBar = tabs;
      var scroll = el('div', 'st-scroll'); this.scroll = scroll;
      this.settingsPane.appendChild(tabs);
      this.settingsPane.appendChild(scroll);

      var defs = pageDefs(this);
      defs.forEach(function (def) { UI.buildPage(def); });
      this.noResults = el('div', 'st-none'); this.noResults.hidden = true; scroll.appendChild(this.noResults);
      this.buildClassic();
      this.buildTabs(defs);

      this.snack = el('div', 'st-snack'); this.root.appendChild(this.snack);

      this.ro = window.ResizeObserver ? new ResizeObserver(function () { UI.layoutPanes(); }) : null;
      if (this.ro) this.ro.observe(this.root); else window.addEventListener('resize', function () { UI.layoutPanes(); });
      this.layoutPanes();

      this.selectPage(this.page === 'about' || this.page === 'classic' ? this.page : this.page, false);
      this.refreshAll(true);
      this.root.style.zoom = S.values.settingsZoom !== 1 ? S.values.settingsZoom : '';
      this.root.focus();
      if (FB.Preview) FB.Preview.attach(host);
    },

    buildPage: function (def) {
      var page = el('div', 'st-page'); page.dataset.page = def.id;
      var pg = { id: def.id, name: def.name, el: page, intro: null, groups: [] };
      if (def.intro) { pg.intro = el('div', 'st-intro', def.intro); page.appendChild(pg.intro); }
      def.groups.forEach(function (g, gi) {
        var label = el('div', 'st-label' + (gi === 0 && !def.intro ? ' first' : gi === 0 ? ' after-intro' : ''));
        label.textContent = g[0].toUpperCase();
        var box = el('div', 'st-group');
        var group = { title: g[0], page: pg, label: label, el: box, rows: [] };
        g[1].forEach(function (spec) {
          var row = UI.makeRow(spec, group);
          if (row) { box.appendChild(row.el); group.rows.push(row); }
        });
        page.appendChild(label); page.appendChild(box);
        pg.groups.push(group); UI.groups.push(group);
      });
      this.pages.push(pg);
      this.scroll.appendChild(page);
      return pg;
    },

    pageById: function (id) { for (var i = 0; i < this.pages.length; i++) if (this.pages[i].id === id) return this.pages[i]; return null; },

    /* Classic feel page: every setting Classic changes, with its Classic value in the summary */
    buildClassic: function () {
      var pg = this.pageById('classic');
      var gset = null, section = null;
      CLASSIC.forEach(function (entry) {
        var spec = UI.findSpec(entry[1]);
        if (!spec) return;
        if (entry[0] !== section) {
          section = entry[0];
          var label = el('div', 'st-label'); label.textContent = section.toUpperCase();
          var box = el('div', 'st-group');
          gset = { title: section, page: pg, label: label, el: box, rows: [] };
          pg.el.appendChild(label); pg.el.appendChild(box);
          pg.groups.push(gset); UI.groups.push(gset);
        }
        var copy = {}; for (var k in spec) copy[k] = spec[k];
        copy.sum = 'Classic: ' + UI.describeValue(spec, entry[2]); copy.twin = true; copy.classicValue = entry[2];
        var row = UI.makeRow(copy, gset);
        gset.el.appendChild(row.el); gset.rows.push(row);
      });
    },

    findSpec: function (key) {
      for (var i = 0; i < this.rows.length; i++) if (this.rows[i].spec.key === key && !this.rows[i].spec.twin) return this.rows[i].spec;
      return null;
    },

    buildTabs: function (defs) {
      var order = ['all', 'classic', 'bird', 'world', 'pipes', 'physics', 'scoring', 'modes', 'screen', 'display', 'hud', 'rounds', 'feel', 'sound', 'controls', 'system', 'assist', 'twist', 'replays', 'tools', 'presets', 'about'];
      var names = {}; defs.forEach(function (d) { names[d.id] = d.name; });
      order.forEach(function (id) {
        var b = el('button', 'st-tab', names[id]);
        b.type = 'button'; b.setAttribute('aria-label', names[id] + ' settings');
        b.addEventListener('click', function () { if (UI.searching) UI.closeSearch(); UI.selectPage(id, true); });
        UI.tabs[id] = b; UI.tabBar.appendChild(b);
      });
    },

    selectPage: function (id, animate) {
      this.page = id;
      var all = id === 'all';
      this.pages.forEach(function (pg) {
        var shown = (all && pg.id !== 'about' && pg.id !== 'classic') || pg.id === id;
        if (!UI.searching) pg.el.classList.toggle('hidden', !shown);
        pg.el.classList.toggle('all-mode', all && pg.id !== 'all');
        if (pg.intro) pg.intro.classList.toggle('hidden', all || UI.searching);
      });
      this.groups.forEach(function (g) {
        g.label.textContent = (all && g.page.id !== 'all' ? g.page.name + '  /  ' + g.title : g.title).toUpperCase();
      });
      Object.keys(this.tabs).forEach(function (k) { UI.tabs[k].classList.toggle('sel', k === id); });
      if (id === 'about' || id === 'tools' || id === 'stats') this.refreshInfo();
      if (id === 'skins') this.refreshAch();
      this.scroll.scrollTop = 0;
      var tab = this.tabs[id];
      if (tab && tab.scrollIntoView) {
        try { this.tabBar.scrollTo({ left: Math.max(0, tab.offsetLeft - 32), behavior: 'smooth' }); } catch (e) { this.tabBar.scrollLeft = Math.max(0, tab.offsetLeft - 32); }
      }
      if (animate) { var p = this.pageById(id).el; p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter'); }
      this.refreshLayout();
    },

    /* ---------------------------------------------------------------- search */
    openSearch: function () {
      this.searching = true;
      this.root.classList.add('searching');
      this.searchField.value = '';
      this.searchField.focus();
      this.applySearch('', true);
    },
    closeSearch: function () {
      this.searching = false;
      this.root.classList.remove('searching');
      this.searchField.value = '';
      this.searchField.blur();
      this.root.focus();
      this.noResults.hidden = true;
      this.pages.forEach(function (pg) { pg.el.style.opacity = ''; });
      this.groups.forEach(function (g) { g.el.classList.remove('hidden'); g.label.classList.remove('hidden'); });
      this.rows.forEach(function (r) { r.el.classList.remove('hidden'); });
      this.selectPage(this.page, false);
      this.refreshLayout();
    },
    applySearch: function (query, top) {
      var words = searchable(query).trim().split(/\s+/);
      var found = 0;
      this.pages.forEach(function (pg) {
        var pageShown = false;
        pg.groups.forEach(function (g) {
          var shown = 0;
          g.rows.forEach(function (r) {
            var visible = r.depVisible && !r.spec.twin && UI.rowMatches(r, pg, g, words);
            r.el.classList.toggle('hidden', !visible);
            if (visible) shown++;
          });
          g.el.classList.toggle('hidden', shown === 0);
          g.label.classList.toggle('hidden', shown === 0);
          g.label.textContent = (pg.id !== 'all' ? pg.name + '  /  ' + g.title : g.title).toUpperCase();
          found += shown; pageShown = pageShown || shown > 0;
        });
        pg.el.classList.toggle('hidden', !pageShown);
        pg.el.classList.remove('all-mode');
        if (pg.intro) pg.intro.classList.add('hidden');
      });
      this.noResults.textContent = 'No settings match "' + query.trim() + '"';
      this.noResults.hidden = found !== 0;
      this.refreshLayout();
      if (top) this.scroll.scrollTop = 0;
    },
    rowMatches: function (r, pg, g, words) {
      var s = r.spec;
      var text = [pg.name, g.title, s.title, typeof s.sum === 'function' ? s.sum() : s.sum, s.key, s.pill];
      if (s.opts) s.opts.forEach(function (o) { text.push(o[1]); });
      if (s.type === 'swatch') FB.PIPE_COLOR_NAMES.forEach(function (n) { text.push(n); });
      var hay = searchable(text.join(' '));
      for (var i = 0; i < words.length; i++) if (words[i] && hay.indexOf(words[i]) < 0) return false;
      return true;
    },

    /* ---------------------------------------------------------------- row factory */
    makeRow: function (spec, group) {
      var row = { spec: spec, group: group, depVisible: true, upd: null };
      var box = el('div', 'st-row'); row.el = box;
      var self = this;
      var type = spec.type;
      var v = function () { return S.values; };

      function texts(parent, titleCls) {
        var t = el('div', 'st-texts');
        var n = el('div', 'st-name' + (titleCls ? ' ' + titleCls : ''), spec.title); t.appendChild(n);
        var sum = null;
        if (spec.sum != null) { sum = el('div', 'st-sum'); sum.textContent = typeof spec.sum === 'function' ? spec.sum() : spec.sum; t.appendChild(sum); }
        parent.appendChild(t);
        row.sumEl = sum; row.nameEl = t.firstChild;
        return t;
      }

      if (type === 'toggle') {
        box.classList.add('click');
        var line = el('div', 'st-line min64'); texts(line);
        var sw = el('div', 'st-switch'); line.appendChild(sw); box.appendChild(line);
        box.tabIndex = 0; box.setAttribute('role', 'switch');
        var flip = function () { self.change(spec, !v()[spec.key]); };
        box.addEventListener('click', flip);
        box.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); flip(); } });
        row.upd = function () { var on = !!v()[spec.key]; sw.classList.toggle('on', on); box.setAttribute('aria-checked', on ? 'true' : 'false'); };
      } else if (type === 'slider') {
        box.classList.add('slider');
        var head = el('div', 'st-line'); texts(head);
        var pill = el('button', 'st-pill'); pill.type = 'button'; pill.title = 'Tap to type a value'; head.appendChild(pill);
        box.appendChild(head);
        var rng = el('input', 'st-range'); rng.type = 'range';
        rng.min = spec.lo; rng.max = spec.hi; rng.step = spec.step; rng.setAttribute('aria-label', spec.title);
        box.appendChild(rng);
        // quick picks (0.5x, 1x, 1.5x ...) so exact values are one tap away
        var picks = [];
        if (spec.unit === 'x') [0.5, 1, 1.5, 2, 3].forEach(function (c) { if (c >= spec.lo && c <= spec.hi) picks.push(c); });
        else { picks.push(spec.lo, spec.hi, self.snap(spec, (spec.lo + spec.hi) / 2)); }
        if (D[spec.key] >= spec.lo && D[spec.key] <= spec.hi) picks.push(D[spec.key]);
        if (spec.unit === 'x' && spec.lo > 0.5 && picks.indexOf(spec.lo) < 0) picks.push(spec.lo);
        picks = picks.filter(function (v, i) { return picks.indexOf(v) === i; }).sort(function (x, y) { return x - y; });
        var chips = el('div', 'st-chips'), chipEls = [];
        picks.forEach(function (c) {
          var b = el('button', 'st-chip', self.describeValue(spec, c)); b.type = 'button';
          b.addEventListener('click', function () { self.change(spec, c); });
          chips.appendChild(b); chipEls.push([b, c]);
        });
        box.appendChild(chips);
        rng.addEventListener('input', function () {
          var snapped = self.snap(spec, parseFloat(rng.value));
          if (snapped === v()[spec.key]) return;
          self.change(spec, snapped, true);
        });
        pill.addEventListener('click', function () { self.numberDialog(spec); });
        row.upd = function () {
          var val = v()[spec.key];
          pill.textContent = self.describeValue(spec, val);
          pill.classList.toggle('mod', val !== D[spec.key]);
          var cl = Math.max(spec.lo, Math.min(spec.hi, val));
          rng.value = cl;
          chipEls.forEach(function (pair) { pair[0].classList.toggle('sel', Math.abs(pair[1] - val) < 1e-6); });
          rng.style.setProperty('--pct', ((cl - spec.lo) / (spec.hi - spec.lo) * 100) + '%');
        };
      } else if (type === 'choice') {
        box.classList.add('choice');
        texts(box);
        var opts = el('div', 'st-opts'); var btns = [];
        spec.opts.forEach(function (o) {
          var b = el('button', 'st-opt', o[1]); b.type = 'button'; b.setAttribute('aria-label', o[1]);
          b.addEventListener('click', function () { self.change(spec, o[0]); });
          opts.appendChild(b); btns.push(b);
        });
        box.appendChild(opts);
        row.upd = function () {
          spec.opts.forEach(function (o, i) {
            var on = v()[spec.key] === o[0];
            btns[i].classList.toggle('sel', on);
            btns[i].style.background = on ? o[2] : '';
          });
        };
      } else if (type === 'swatch') {
        box.classList.add('swatch');
        var hd = el('div', 'st-line'); texts(hd);
        var nm = el('div', 'st-pill'); hd.appendChild(nm); box.appendChild(hd);
        var sws = [];
        for (var start = 0; start < PIPE_COLORS.length; start += 5) {
          var line2 = el('div', 'st-swrow');
          for (var i = 0; i < 5; i++) {
            var idx = start + i, b = el('button', 'st-sw');
            b.type = 'button';
            if (idx < PIPE_COLORS.length) {
              b.style.background = hex(PIPE_COLORS[idx]); b.setAttribute('aria-label', FB.PIPE_COLOR_NAMES[idx]); b.title = FB.PIPE_COLOR_NAMES[idx];
              (function (n) { b.addEventListener('click', function () { self.change(spec, n); }); })(idx);
              sws[idx] = b;
            } else b.classList.add('ghost');
            line2.appendChild(b);
          }
          box.appendChild(line2);
        }
        row.upd = function () {
          var cur = v()[spec.key];
          nm.textContent = FB.PIPE_COLOR_NAMES[cur] || 'Green';
          nm.classList.toggle('mod', cur !== D[spec.key]);
          sws.forEach(function (b, i) { b.classList.toggle('sel', i === cur); });
        };
      } else if (type === 'info' || type === 'action') {
        var ln = el('div', 'st-line min64');
        texts(ln, type === 'action' ? (spec.tone || '') : '');
        if (spec.pill != null) { var pl = el('div', 'st-pill', spec.pill); ln.appendChild(pl); row.pillEl = pl; }
        box.appendChild(ln);
        if (type === 'action') {
          box.classList.add('click'); box.tabIndex = 0; box.setAttribute('role', 'button');
          var run = function () { spec.run(); };
          box.addEventListener('click', run);
          box.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); run(); } });
        }
        row.upd = function () { if (typeof spec.sum === 'function' && row.sumEl) row.sumEl.textContent = spec.sum(); };
        if (spec.id) this.byId = this.byId || {}, this.byId[spec.id] = row;
      } else if (type === 'slot') {
        box.classList.add('choice');
        var tx = el('div', 'st-texts');
        tx.appendChild(el('div', 'st-name', 'Slot ' + spec.slot));
        var sm = el('div', 'st-sum', 'Empty'); tx.appendChild(sm); box.appendChild(tx);
        var acts = el('div', 'st-btns');
        var clear = el('button', 'st-btn clear', 'Clear'), load = el('button', 'st-btn', 'Load'), save = el('button', 'st-btn save', 'Save');
        [clear, load, save].forEach(function (b) { b.type = 'button'; acts.appendChild(b); });
        box.appendChild(acts);
        save.addEventListener('click', function () { self.saveSlot(spec.slot); });
        load.addEventListener('click', function () { self.loadSlot(spec.slot); });
        clear.addEventListener('click', function () { self.clearSlot(spec.slot); });
        row.upd = function () {
          var slot = self.readSlots()[spec.slot - 1];
          sm.textContent = slot ? 'Saved ' + new Date(slot.at).toLocaleString() : 'Empty';
          load.disabled = clear.disabled = !slot;
        };
      } else if (type === 'ach') {
        var made = this.achRow(spec.ach); box.className = 'st-row'; box.appendChild(made.el); row.upd = made.upd;
      } else if (type === 'skins') {
        box.className = 'st-row st-skinbox';
        var grid = el('div', 'st-skins'), cards = [], viewing = S.values.skin;
        var info = el('div', 'st-skin-info'), iname = el('div', 'st-name'), ireq = el('div', 'st-sum'), use = el('button', 'st-btn save', 'Use skin');
        use.type = 'button';
        var itx = el('div', 'st-texts'); itx.appendChild(iname); itx.appendChild(ireq); info.appendChild(itx); info.appendChild(use);
        FB.Skins.list.slice().sort(function (x, y) { var gx = x.id >= 15 ? 0 : x.id ? 1 : -1, gy = y.id >= 15 ? 0 : y.id ? 1 : -1; return gx - gy || x.id - y.id; }).forEach(function (sk) {
          var c = el('button', 'st-skin'); c.type = 'button'; c.setAttribute('aria-label', sk.name);
          c.appendChild(FB.Skins.canvas(sk, 56)); c.appendChild(el('span', null, sk.name)); c.appendChild(el('i', 'lock', '\u{1F512}'));
          c.addEventListener('click', function () { viewing = sk.id; if (FB.Preview) { FB.Preview.setSkin(sk.id); } row.upd(); });
          grid.appendChild(c); cards.push([c, sk]);
        });
        use.addEventListener('click', function () { var sk = FB.Skins.byId(viewing); if (sk && FB.Skins.unlocked(sk)) { S.set('skin', sk.id); self.afterChange(null, false); self.announce(sk.name + ' skin selected'); row.upd(); } });
        box.appendChild(grid); box.appendChild(info);
        row.upd = function () {
          var cur = S.values.skin;
          cards.forEach(function (p) { var ok = FB.Skins.unlocked(p[1]); p[0].classList.toggle('locked', !ok); p[0].classList.toggle('sel', p[1].id === viewing); p[0].classList.toggle('cur', p[1].id === cur); });
          var sk = FB.Skins.byId(viewing), ok = FB.Skins.unlocked(sk);
          iname.textContent = sk.name + (sk.id === cur ? '  \u00B7  in use' : '');
          ireq.textContent = (sk.note ? sk.note + '  \u00B7  ' : '') + (ok ? 'Unlocked' : FB.Skins.requirement(sk));
          use.disabled = !ok || sk.id === cur; use.textContent = sk.id === cur ? 'In use' : 'Use skin';
        };
      } else if (type === 'graph') {
        box.className = 'st-row st-graphbox';
        var gh = el('div', 'st-line'); texts(gh); box.appendChild(gh);
        var gchips = el('div', 'st-chips'), range = 30, gbtn = [];
        [[10, 'Last 10'], [30, 'Last 30'], [0, 'All']].forEach(function (r) {
          var b = el('button', 'st-chip', r[1]); b.type = 'button';
          b.addEventListener('click', function () { range = r[0]; row.upd(); }); gchips.appendChild(b); gbtn.push([b, r[0]]);
        });
        box.appendChild(gchips);
        var cv = el('canvas', 'st-graph'); box.appendChild(cv);
        row.upd = function () {
          gbtn.forEach(function (p) { p[0].classList.toggle('sel', p[1] === range); });
          var all = FB.Stats.get().rounds, data = range ? all.slice(-range) : all;
          var dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(120, cv.clientWidth || 300), h = 150;
          cv.width = w * dpr; cv.height = h * dpr;
          var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
          c.font = '11px sans-serif'; c.textBaseline = 'middle';
          if (data.length < 2) { c.fillStyle = '#8892A6'; c.textAlign = 'center'; c.fillText(data.length ? 'Play one more round to see a graph' : 'No rounds yet', w / 2, h / 2); return; }
          var max = 1, sum = 0; data.forEach(function (d) { if (d.s > max) max = d.s; sum += d.s; });
          var L = 30, R = 8, T0 = 10, B = 20, pw = w - L - R, ph = h - T0 - B, avg = sum / data.length;
          function X0(i) { return L + pw * i / (data.length - 1); } function Y0(v) { return T0 + ph * (1 - v / max); }
          c.strokeStyle = 'rgba(255,255,255,.12)'; c.fillStyle = '#8892A6'; c.textAlign = 'right'; c.lineWidth = 1;
          [0, 0.5, 1].forEach(function (f) { var y = Y0(max * f); c.beginPath(); c.moveTo(L, y); c.lineTo(w - R, y); c.stroke(); c.fillText(plain(max * f, false), L - 4, y); });
          c.setLineDash([4, 4]); c.strokeStyle = '#63D2E0'; c.beginPath(); c.moveTo(L, Y0(avg)); c.lineTo(w - R, Y0(avg)); c.stroke(); c.setLineDash([]);
          c.strokeStyle = '#FFD23F'; c.lineWidth = 2; c.beginPath();
          data.forEach(function (d, i) { if (i) c.lineTo(X0(i), Y0(d.s)); else c.moveTo(X0(i), Y0(d.s)); }); c.stroke();
          var bi = 0; data.forEach(function (d, i) { if (d.s >= data[bi].s) bi = i; });
          c.fillStyle = '#FFD23F'; c.beginPath(); c.arc(X0(bi), Y0(data[bi].s), 4, 0, 6.3); c.fill();
          c.fillStyle = '#8892A6'; c.textAlign = 'left'; c.fillText('avg ' + plain(avg, false) + '   best ' + plain(data[bi].s, false) + '   ' + data.length + ' rounds', L, h - 6);
        };
      } else if (type === 'about') {
        var hh = el('div', 'st-about-head');
        var img = el('img'); img.alt = ''; img.src = FB.Assets.url('images/icon.png'); hh.appendChild(img);
        var tt = el('div');
        tt.appendChild(el('div', 'st-about-title', 'Flappy Bird Recreation'));
        tt.appendChild(el('div', 'st-about-by', 'Made by ' + MADE_BY));
        tt.appendChild(el('div', 'st-about-ver', 'Version ' + VERSION + ' · web port'));
        hh.appendChild(tt); box.appendChild(hh);
      } else {
        return null;
      }
      if (spec.key) { this.rows.push(row); } else { this.rows.push(row); }
      return row;
    },

    achRow: function (a) {
      var wrap = el('div', 'st-ach');
      var icon = FB.Achievements.medalCanvas(a.medal, 48); wrap.appendChild(icon);
      var t = el('div', 'st-texts'); wrap.appendChild(t);
      var name = el('div', 'st-name', a.title), sum = el('div', 'st-sum'), bar = el('div', 'st-bar'), fill = el('i'); bar.appendChild(fill);
      t.appendChild(name); t.appendChild(sum); t.appendChild(bar);
      var pill = el('div', 'st-pill'); wrap.appendChild(pill);
      return { el: wrap, upd: function () {
        var at = FB.Achievements.isUnlocked(a.id), goal = a.score || a.streak, now = FB.Achievements.progress(a);
        wrap.classList.toggle('locked', !at);
        sum.textContent = a.desc + (at ? '  \u00B7  unlocked ' + new Date(at).toLocaleDateString() : '');
        fill.style.width = (at ? 100 : Math.round(now / goal * 100)) + '%';
        pill.textContent = at ? 'DONE' : now + '/' + goal; pill.classList.toggle('mod', !!at);
      } };
    },
    refreshAch: function () {
      if (!this.rows) return;
      this.rows.forEach(function (r) { if (r.spec.type === 'ach' || r.spec.type === 'skins' || r.spec.id === 'ach_count') r.upd(); });
    },

    /* ---------------------------------------------------------------- values */
    snap: function (spec, position) {
      var snapped = round2(Math.round(position / spec.step) * spec.step);
      snapped = Math.max(spec.lo, Math.min(spec.hi, snapped));
      var dense = (spec.hi - spec.lo) / spec.step >= 50;
      var def = D[spec.key];
      if (dense && def >= spec.lo && def <= spec.hi && Math.abs(snapped - def) <= spec.step * 1.01) snapped = def;
      return spec.int ? Math.round(snapped) : snapped;
    },
    sanitize: function (spec, raw) {
      if (!isFinite(raw)) return D[spec.key];
      var c = Math.max(spec.min, Math.min(spec.max, raw));
      return spec.int ? Math.round(c) : round2(c);
    },
    describeValue: function (spec, value) {
      if (spec.type === 'toggle') return value ? 'On' : 'Off';
      if (spec.type === 'choice') { for (var i = 0; i < spec.opts.length; i++) if (spec.opts[i][0] === value) return spec.opts[i][1]; return String(value); }
      if (spec.type === 'swatch') return FB.PIPE_COLOR_NAMES[value] || 'Green';
      if (spec.zero && value === 0) return spec.zero;
      var n = plain(value, spec.int);
      switch (spec.unit) {
        case 'x': return n + 'x';
        case '%': return n + '%';
        case 'pts': return '+' + n;
        case 'deg': return n + ' deg';
        case 'ms': return n + ' ms';
        case 's': return n + ' s';
        default: return n;
      }
    },
    withUnit: function (spec, n) { return this.describeValue({ type: 'slider', unit: spec.unit, int: spec.int }, n); },

    /* onUserChange() */
    change: function (spec, value, fromSlider) {
      S.set(spec.key, value);
      this.afterChange(spec, true);
      if (!fromSlider) this.refreshAll(false); else this.refreshAll(false);
    },
    afterChange: function (spec, caption) {
      if (FB.Extras) FB.Extras.applyDisplay();
      if (FB.Preview) FB.Preview.refresh();
      if (caption && spec) {
        var note = NOTES[spec.key];
        this.showCaption(spec.title + ': ' + this.describeValue(spec, S.values[spec.key]) + (note ? ' (' + note + ')' : ''));
      }
    },
    showCaption: function (text) {
      if (!this.caption) return;
      this.caption.textContent = text;
      this.caption.classList.add('on');
      clearTimeout(this.captionTimer);
      this.captionTimer = setTimeout(function () { if (UI.caption) UI.caption.classList.remove('on'); }, 2200);
    },
    announce: function (message, actionLabel, action) {
      var s = this.snack; if (!s) return;
      s.innerHTML = '';
      s.appendChild(el('span', null, message));
      if (actionLabel) {
        var b = el('button', null, actionLabel); b.type = 'button';
        b.addEventListener('click', function () { s.classList.remove('on'); action(); });
        s.appendChild(b);
      }
      s.classList.add('on');
      clearTimeout(this.snackTimer);
      this.snackTimer = setTimeout(function () { s.classList.remove('on'); }, actionLabel ? 6000 : 2800);
    },

    /* ---------------------------------------------------------------- refresh */
    refreshAll: function () {
      var vals = S.values;
      this.rows.forEach(function (r) {
        var sp = r.spec;
        if (r.upd) r.upd();
        if (sp.key) {
          var dep = SHOW_IF[sp.key];
          r.depVisible = !dep || !!dep(vals);
          var dis = DISABLED_IF[sp.key];
          r.el.classList.toggle('off', !!((dis && dis(vals)) || (vals.hardMode && sp.key !== 'hardMode' && FB.HARD_LOCKED.indexOf(sp.key) >= 0)));
        }
      });
      this.refreshClassicStatus();
      if (this.searching) this.applySearch(this.searchField.value, false); else this.refreshLayout();
    },
    refreshInfo: function () {
      this.rows.forEach(function (r) { if (r.spec.type === 'info' || r.spec.type === 'action' || r.spec.type === 'graph') { if (r.upd) r.upd(); } });
    },
    refreshLayout: function () {
      this.groups.forEach(function (g) {
        var vis = [];
        g.rows.forEach(function (r) {
          var hidden = !r.depVisible || (UI.searching && r.el.classList.contains('hidden'));
          if (!UI.searching) r.el.classList.toggle('hidden', !r.depVisible);
          if (!hidden) vis.push(r);
          r.el.classList.remove('first', 'last');
        });
        if (vis.length) { vis[0].el.classList.add('first'); vis[vis.length - 1].el.classList.add('last'); }
      });
    },
    matchesClassic: function () {
      var ok = 0;
      CLASSIC.forEach(function (e) { if (S.values[e[1]] === e[2]) ok++; });
      return ok;
    },
    refreshClassicStatus: function () {
      var row = this.byId && this.byId.classic_status;
      if (!row) return;
      var total = 0;
      CLASSIC.forEach(function (e) { if (UI.findSpec(e[1])) total++; });
      var ok = this.matchesClassic();
      row.pillEl.textContent = ok + '/' + total;
      var on = this.byId.classic_on;
      if (on && on.sumEl) on.sumEl.textContent = (ok === total ? 'Active. ' : '') + CLASSIC_SUMMARY;
    },

    /* ---------------------------------------------------------------- dialogs */
    dialog: function (title, message, build, buttons) {
      this.closeDialog();
      var scrim = el('div', 'st-scrim'); this.scrim = scrim;
      var d = el('div', 'st-dialog'); d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
      d.appendChild(el('h2', null, title));
      if (message) d.appendChild(el('p', null, message));
      var focus = build ? build(d) : null;
      var acts = el('div', 'st-actions');
      buttons.forEach(function (b) {
        var btn = el('button', null, b.label); btn.type = 'button';
        btn.addEventListener('click', function () { if (b.run && b.run() === false) return; UI.closeDialog(); });
        acts.appendChild(btn);
      });
      d.appendChild(acts);
      scrim.appendChild(d);
      scrim.addEventListener('mousedown', function (e) { if (e.target === scrim) UI.closeDialog(); });
      this.root.appendChild(scrim);
      this.dialogOpen = true;
      (focus || d).focus && (focus || d).focus();
    },
    closeDialog: function () {
      if (this.scrim && this.scrim.parentNode) this.scrim.parentNode.removeChild(this.scrim);
      this.scrim = null; this.dialogOpen = false;
      if (this.root) this.root.focus();
    },
    confirm: function (title, message, positive, run) {
      this.dialog(title, message, null, [{ label: 'Cancel' }, { label: positive, run: function () { run(); } }]);
    },
    numberDialog: function (spec) {
      var input;
      var range = spec.lo === spec.min && spec.hi === spec.max
        ? this.withUnit(spec, spec.min) + ' to ' + this.withUnit(spec, spec.max)
        : 'slider ' + this.withUnit(spec, spec.lo) + ' to ' + this.withUnit(spec, spec.hi) + ', allowed ' + this.withUnit(spec, spec.min) + ' to ' + this.withUnit(spec, spec.max);
      var hint = range + (spec.zero ? ', 0 means ' + spec.zero : '') + ', default ' + this.withUnit(spec, D[spec.key]);
      var apply = function () {
        var t = input.value.trim();
        var parsed;
        if (spec.zero && t.toLowerCase() === spec.zero.toLowerCase()) parsed = 0;
        else { var m = t.replace(',', '.').match(/^-?\d*\.?\d+/); parsed = m ? parseFloat(m[0]) : NaN; }
        if (!isFinite(parsed)) { UI.announce('That is not a number'); return false; }
        var next = UI.sanitize(spec, parsed);
        UI.change(spec, next);
        if (parsed > spec.max) UI.announce("Can't go above " + UI.withUnit(spec, spec.max) + ', so it was set to ' + UI.withUnit(spec, spec.max));
        else if (parsed < spec.min) UI.announce("Can't go below " + UI.withUnit(spec, spec.min) + ', so it was set to ' + UI.withUnit(spec, spec.min));
        return true;
      };
      this.dialog(spec.title, null, function (d) {
        input = el('input'); input.type = 'text'; input.inputMode = 'decimal';
        input.value = S.values[spec.key] === 0 && spec.zero ? spec.zero : plain(S.values[spec.key], spec.int);
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (apply() !== false) UI.closeDialog(); } });
        d.appendChild(input); d.appendChild(el('p', 'st-hint', hint));
        setTimeout(function () { input.select(); }, 0);
        return input;
      }, [{ label: 'Cancel' }, { label: 'Set', run: apply }]);
    },

    /* ---------------------------------------------------------------- bulk changes + undo */
    bulk: function (fn, message) {
      var before = S.snapshot();
      fn();
      S.save();
      this.refreshAll(false);
      if (FB.Extras) FB.Extras.applyDisplay();
      if (FB.Preview) FB.Preview.refresh();
      this.announce(message, 'Undo', function () {
        S.values = before; S.save(); UI.refreshAll(false); if (FB.Extras) FB.Extras.applyDisplay();
        if (FB.Preview) FB.Preview.refresh();
        UI.showCaption('Change undone');
      });
      this.showCaption(message);
    },
    confirmReset: function () {
      this.confirm('Reset to defaults', 'Every setting goes back to its default. Saved setups and your high score are kept.', 'Reset',
        function () { UI.bulk(function () { S.values = Object.assign({}, D); }, 'Settings reset to defaults'); });
    },
    applyClassic: function () {
      this.bulk(function () {
        Object.keys(D).forEach(function (k) { if (!PERSONAL_RESET_EXEMPT[k]) S.values[k] = D[k]; });
        CLASSIC.forEach(function (e) { S.values[e[1]] = e[2]; });
      }, 'Classic feel on');
    },
    applyStandard: function () {
      this.bulk(function () { CLASSIC.forEach(function (e) { S.values[e[1]] = D[e[1]]; }); }, 'Back to standard feel');
    },
    randomize: function () {
      this.bulk(function () {
        UI.rows.forEach(function (r) {
          var sp = r.spec;
          if (!sp.key || sp.twin || PERSONAL[sp.key]) return;
          if (sp.type === 'toggle') S.values[sp.key] = Math.random() < 0.5;
          else if (sp.type === 'slider') S.values[sp.key] = UI.snap(sp, sp.lo + Math.random() * (sp.hi - sp.lo));
          else if (sp.type === 'choice') S.values[sp.key] = sp.opts[Math.floor(Math.random() * sp.opts.length)][0];
          else if (sp.type === 'swatch') S.values[sp.key] = Math.floor(Math.random() * PIPE_COLORS.length);
        });
      }, 'Settings shuffled');
    },
    confirmResetHigh: function () {
      this.confirm('Reset high score', 'Your best score on this browser goes back to 0.', 'Reset', function () {
        FB.Store.resetHighScore(); UI.game.highScore = 0; UI.game.previousBest = 0; UI.refreshInfo(); UI.announce('High score reset');
      });
    },

    /* ---------------------------------------------------------------- saved setups */
    readSlots: function () {
      try { var a = JSON.parse(store(SLOTS_KEY) || '[]'); return Array.isArray(a) ? [a[0] || null, a[1] || null, a[2] || null] : [null, null, null]; }
      catch (e) { return [null, null, null]; }
    },
    writeSlots: function (a) { store(SLOTS_KEY, JSON.stringify(a)); },
    saveSlot: function (n) {
      var a = this.readSlots(); a[n - 1] = { at: Date.now(), values: S.snapshot() }; this.writeSlots(a);
      this.refreshInfo(); this.refreshAll(false); this.announce('Saved to slot ' + n);
    },
    loadSlot: function (n) {
      var slot = this.readSlots()[n - 1]; if (!slot) return;
      this.bulk(function () { UI.applyValues(slot.values); }, 'Loaded slot ' + n);
    },
    clearSlot: function (n) {
      var a = this.readSlots(); a[n - 1] = null; this.writeSlots(a); this.refreshAll(false); this.announce('Slot ' + n + ' cleared');
    },
    confirmDeleteSlots: function () {
      this.confirm('Delete saved setups', 'All three saved setups will be deleted. Your current settings are kept.', 'Delete', function () {
        UI.writeSlots([null, null, null]); UI.refreshAll(false); UI.announce('Saved setups deleted');
      });
    },

    /* ---------------------------------------------------------------- import / export */
    applyValues: function (obj) {
      var n = 0;
      Object.keys(D).forEach(function (k) {
        if (!(k in obj)) return;
        var spec = UI.findSpec(k), val = obj[k];
        if (typeof D[k] === 'boolean') { if (typeof val === 'boolean') { S.values[k] = val; n++; } return; }
        if (typeof val !== 'number' || !isFinite(val)) return;
        if (spec && spec.type === 'choice') { for (var i = 0; i < spec.opts.length; i++) if (spec.opts[i][0] === val) { S.values[k] = val; n++; } return; }
        if (spec && spec.type === 'swatch') { if (val >= 0 && val < PIPE_COLORS.length && val % 1 === 0) { S.values[k] = val; n++; } return; }
        if (spec && spec.type === 'slider') { S.values[k] = UI.sanitize(spec, val); n++; return; }
        S.values[k] = val; n++;
      });
      return n;
    },
    importText: function (text) {
      var obj;
      try { obj = JSON.parse(text); } catch (e) { this.announce('That is not a settings file'); return; }
      if (obj && obj.settings && typeof obj.settings === 'object') obj = obj.settings;
      if (!obj || typeof obj !== 'object') { this.announce('That is not a settings file'); return; }
      var count = 0;
      this.bulk(function () { count = UI.applyValues(obj); }, 'Settings imported');
      if (!count) this.announce('No settings found in that text');
    },
    settingsJson: function () { return JSON.stringify({ app: 'Flappy Bird Recreation (web)', version: VERSION, settings: S.snapshot() }, null, 2); },
    exportFile: function () {
      try {
        var blob = new Blob([this.settingsJson()], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'flappy-bird-settings.json';
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
        this.announce('Settings exported');
      } catch (e) { this.announce('Could not save the file'); }
    },
    importFile: function () {
      var input = document.createElement('input'); input.type = 'file'; input.accept = '.json,application/json,text/plain';
      input.addEventListener('change', function () {
        var f = input.files && input.files[0]; if (!f) return;
        var r = new FileReader();
        r.onload = function () { UI.importText(String(r.result)); };
        r.onerror = function () { UI.announce('Could not read that file'); };
        r.readAsText(f);
      });
      input.click();
    },
    copyText: function (text, done) {
      var ok = function () { UI.announce(done); };
      var fallback = function () {
        var t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select();
        var good = false; try { good = document.execCommand('copy'); } catch (e) { /* ignore */ }
        t.remove(); if (good) ok(); else UI.announce('Could not reach the clipboard');
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
    },
    shareText: function () {
      var text = this.settingsJson();
      if (navigator.share) navigator.share({ title: 'Flappy Bird settings', text: text }).catch(function () {});
      else this.copyText(text, 'Settings copied. Send them to a friend');
    },
    pasteDialog: function () {
      var area;
      this.dialog('Paste settings', 'Paste a setup someone sent you. It can be undone.', function (d) {
        area = el('textarea'); area.placeholder = '{ "settings": { ... } }'; d.appendChild(area); return area;
      }, [{ label: 'Cancel' }, { label: 'Import', run: function () { var t = area.value; setTimeout(function () { UI.importText(t); }, 0); } }]);
    },
    editText: function () {
      var area;
      this.dialog('Edit as text', 'Every setting at once. Values are clamped to their allowed limits, not the slider limits.', function (d) {
        area = el('textarea'); area.value = JSON.stringify(S.snapshot(), null, 2); d.appendChild(area); return area;
      }, [{ label: 'Cancel' }, { label: 'Apply', run: function () { var t = area.value; setTimeout(function () { UI.importText(t); }, 0); } }]);
    },

    /* ---------------------------------------------------------------- about */
    setupText: function () {
      var seen = {}, total = 0, changed = 0;
      this.rows.forEach(function (r) {
        var k = r.spec.key; if (!k || seen[k]) return; seen[k] = 1; total++;
        if (S.values[k] !== D[k]) changed++;
      });
      return changed === 0 ? 'All ' + total + ' settings at their defaults' : changed + ' of ' + total + ' settings changed from the defaults';
    },
    copyInfo: function () {
      var text = 'Flappy Bird Recreation by ' + MADE_BY + '\nVersion: ' + VERSION + ' (web port)\nDevice: ' + deviceText() +
        '\nInstall ID: ' + installId() + '\nHigh score: ' + FB.Store.getHighScore() + '\nSetup: ' + this.setupText() + '\n';
      this.copyText(text, 'App info copied');
    },

    /* ---------------------------------------------------------------- local score board */
    openScores: function () {
      this.open = 'scores';
      this.shell('SCORES', false);
      var scroll = el('div', 'st-scroll'); scroll.style.paddingTop = '8px';
      this.settingsPane.appendChild(scroll);
      this.panes.classList.remove('side');

      var page = el('div', 'st-page');
      var best = FB.Store.getHighScore();
      var label = el('div', 'st-label first', 'BEST SCORE'); page.appendChild(label);
      var box = el('div', 'st-group'); page.appendChild(box);
      var r = el('div', 'st-row first last');
      r.appendChild(el('div', 'st-bignum', String(best)));
      r.appendChild(el('div', 'st-sum', 'Saved on this browser only. The original online leaderboard needs a server, so it is not part of this offline version.'));
      box.appendChild(r);

      var hist = FB.Store.history();
      page.appendChild(el('div', 'st-label', 'RECENT ROUNDS'));
      var hb = el('div', 'st-group'); page.appendChild(hb);
      if (!hist.length) {
        var e = el('div', 'st-row first last'); e.appendChild(el('div', 'st-sum', 'No rounds played yet.')); hb.appendChild(e);
      } else {
        hist.slice(0, 20).forEach(function (h, i, arr) {
          var row = el('div', 'st-row' + (i === 0 ? ' first' : '') + (i === arr.length - 1 ? ' last' : ''));
          var line = el('div', 'st-line'); var t = el('div', 'st-texts');
          t.appendChild(el('div', 'st-name', 'Score ' + h.score));
          t.appendChild(el('div', 'st-sum', new Date(h.at).toLocaleString()));
          line.appendChild(t);
          if (h.score === best && best > 0) line.appendChild(el('div', 'st-pill mod', 'BEST'));
          row.appendChild(line); hb.appendChild(row);
        });
      }
      page.appendChild(el('div', 'st-label', 'ACHIEVEMENTS'));
      var ab = el('div', 'st-group'); page.appendChild(ab);
      FB.Achievements.list.forEach(function (a, i, arr) {
        var row = el('div', 'st-row' + (i === 0 ? ' first' : '') + (i === arr.length - 1 ? ' last' : ''));
        var made = UI.achRow(a); made.upd(); row.appendChild(made.el); ab.appendChild(row);
      });
      page.appendChild(el('div', 'st-label', 'DATA'));
      var db = el('div', 'st-group'); page.appendChild(db);
      var clear = el('div', 'st-row first last click'); clear.tabIndex = 0;
      var cl = el('div', 'st-line'); var ct = el('div', 'st-texts');
      ct.appendChild(el('div', 'st-name error', 'Clear scores'));
      ct.appendChild(el('div', 'st-sum', 'Deletes the best score and the round list on this browser'));
      cl.appendChild(ct); clear.appendChild(cl); db.appendChild(clear);
      clear.addEventListener('click', function () {
        UI.confirm('Clear scores', 'The best score and the list of recent rounds will be deleted.', 'Clear', function () {
          FB.Store.resetHighScore(); FB.Store.clearHistory(); UI.game.highScore = 0; UI.game.previousBest = 0; UI.openScores();
        });
      });
      scroll.appendChild(page);
      this.snack = el('div', 'st-snack'); this.root.appendChild(this.snack);
      this.root.focus();
    }
  };

  FB.UI = UI;
})(window.FB);
