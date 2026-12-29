/*
 * replay-snapshots.js - capture and restore of everything the simulation reads or writes.
 * The field list is explicit on purpose: an imported file can only ever set these names.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay;
  var FIELDS = ('gameState clock speedVariation score highScore previousBest isNewBest birdFrame currentBirdColor birdX birdY birdVelocityY birdRotation ' +
    'birdTiltVelocity baseBirdX gameplayBirdX lastFlapTime pipeSpacing pipeGap groundX backgroundX nightBackground dayNightCycleProgress gravityPerSec ' +
    'flapVelocityPerSec pipeSpeedPerSec rotationDelayThresholdPerSec hasTier1Triggered hasTier2Triggered pipesAreMoving pipesAreStopping ' +
    'pipeAnimationCounter pipeAnimationSpeed currentPipeMoveRange pipeMoveStartTime displayedScore lastScoreTickTime currentMedal gameOverTime ' +
    'birdHitGroundTime livesLeft invulnerableTimer difficultyScore offScreenSeconds roundStartClock roundFlaps roundEndCause timeDilation cameraZoom ' +
    'rainbowHue shakeTimer currentShakeMagnitude flashAlpha flashColor flashPeak flashElapsed flashLengthSec flashSharp transitionAlpha isFadingOut ' +
    'isRestarting apCooldown prevScoreX passes hardPasses windT milestoneT scoreFlashT overAt roundPipes _lvIndex sunsetFixed sunriseFixed settingGodFallSeconds').split(' ');

  function sDelta(S, base) {
    var d = {}, k;
    for (k in S) if (S[k] !== base[k]) d[k] = S[k];
    return d;
  }

  R.Snapshots = {
    FIELDS: FIELDS,
    capture: function (g, baseS) {
      var v = {}, i, k;
      for (i = 0; i < FIELDS.length; i++) { k = FIELDS[i]; if (g[k] !== undefined && g[k] !== null) v[k] = g[k]; }
      return {
        v: v,
        p: g.pipes.map(function (p) { return [p.x, p.topPipeY, p.currentYOffset, p.isScored ? 1 : 0, p.colorIndex, p.width, p.height, p.levelIndex == null ? -2 : p.levelIndex]; }),
        r: [g.random.s, g.pipeKit.random.s, g.fxRandom.s, g.seedSource.s],
        m: g.mode ? R.clone(g.mode) : null,
        a: g._ab ? R.clone(g._ab) : null,
        S: baseS ? sDelta(g.S, baseS) : {},
        br: [g.birdRect.left, g.birdRect.top, g.birdRect.right, g.birdRect.bottom],
        w: g.replayLevel ? !!g.replayLevel.won : !!(FB.Levels && FB.Levels.active() && FB.Levels.active().won)
      };
    },
    restore: function (g, snap, baseS) {
      var i, k, S = Object.assign({}, baseS, snap.S);
      S.autoRestart = false; S.autopilot = false; S.holdFlap = false;        // inputs come from the recording only
      g.S = S;
      for (i = 0; i < FIELDS.length; i++) { k = FIELDS[i]; g[k] = snap.v[k]; }
      g.isPaused = false; g.pauseFade = 0;
      g.pipes.length = 0;
      snap.p.forEach(function (a) {
        var p = new FB.Pipe(g.pipeKit, a[0], a[5], a[6]);
        p.topPipeY = a[1]; p.currentYOffset = a[2]; p.isScored = !!a[3]; p.colorIndex = a[4];
        if (a[7] !== -2) p.levelIndex = a[7];
        g.pipes.push(p);
      });
      g.random.s = snap.r[0]; g.pipeKit.random.s = snap.r[1]; g.fxRandom.s = snap.r[2]; g.seedSource.s = snap.r[3];
      g.mode = snap.m ? R.clone(snap.m) : g.mode;
      g._ab = snap.a ? R.clone(snap.a) : null;
      g.birdRect.left = snap.br[0]; g.birdRect.top = snap.br[1]; g.birdRect.right = snap.br[2]; g.birdRect.bottom = snap.br[3];
      if (g.replayLevel) g.replayLevel.won = snap.w;
      g.assignBirdBitmaps();
      /* cosmetic state is not recorded: clear it */
      g.trail.length = 0; g.popups = []; g._juice = null; g._trail = null; g.wx = null; g.darkenAlpha = 0;
    },
    /* checksum of the state that matters, rounded to a millionth of a pixel */
    checksum: function (g) {
      function n(x) { return Math.round((x || 0) * 1e6); }
      var s = [g.gameState, n(g.birdY), n(g.birdVelocityY), n(g.birdRotation), n(g.score)];
      for (var i = 0; i < g.pipes.length; i++) s.push(n(g.pipes[i].x), n(g.pipes[i].topPipeY), n(g.pipes[i].currentYOffset));
      return R.hash(s.join(','));
    }
  };
})(window.FB);
