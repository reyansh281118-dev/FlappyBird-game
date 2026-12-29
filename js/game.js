/*
 * game.js
 * Port of class GameView (MainActivity.java): state machine, layout, physics, pipes,
 * collisions, scoring, game-over panel logic. Method names follow the Java methods so the
 * two code bases can be read side by side. Rendering lives in renderer.js, input in input.js.
 *
 * Mapping (Java -> JavaScript)
 *   GameView.onSizeChanged/applyLayout/rescaleWorld  -> Game.resize/applyLayout/rescaleWorld
 *   GameView.resetGame/applyTuning                   -> Game.resetGame/applyTuning
 *   GameView.spawnPipes/createPipe/randomizePipe     -> same names
 *   GameView.update + update*(...)                   -> same names
 *   GameView.checkCollisions/surviveHit/gameOver     -> same names
 *   GameView.doFrame (Choreographer)                 -> Game.frame (requestAnimationFrame)
 *   Pipe                                             -> pipe.js
 *   SoundPool / MediaPlayer                          -> audio.js
 */
(function (FB) {
  'use strict';

  var C = FB.C;
  var S_HOME = 'HOME', S_TRANSITION = 'TRANSITION_TO_WAITING', S_WAITING = 'WAITING',
    S_PLAYING = 'PLAYING', S_GAME_OVER = 'GAME_OVER', S_PANEL = 'PANEL_SLIDING';

  function newRect() { return { left: 0, top: 0, right: 0, bottom: 0 }; }
  function rectSet(r, l, t, rr, b) { r.left = Math.trunc(l); r.top = Math.trunc(t); r.right = Math.trunc(rr); r.bottom = Math.trunc(b); }
  function rectEmpty(r) { r.left = r.top = r.right = r.bottom = 0; }
  function rectIsEmpty(r) { return r.left >= r.right || r.top >= r.bottom; }
  function rectContains(r, x, y) { return r.left < r.right && r.top < r.bottom && x >= r.left && x < r.right && y >= r.top && y < r.bottom; }
  function rectCenterX(r) { return (r.left + r.right) >> 1; }
  function rectCenterY(r) { return (r.top + r.bottom) >> 1; }

  function Game(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.u = FB.Assets.u;

    this.random = new FB.Random();
    this.fxRandom = new FB.Random();
    this.drawRandom = new FB.Random();
    this.pipeKit = new FB.PipeKit();
    this.seedSource = new FB.Random();

    this.gameState = S_HOME;
    this.hostResumed = true;
    this.isRunning = false;
    this.isReady = false;
    this.lastFrameTime = 0;
    this.clock = 0;

    this.screenWidth = 0; this.screenHeight = 0;
    this.laidOutWidth = 0; this.laidOutHeight = 0;
    this.windowInsetTop = 0; this.windowInsetBottom = 0; this.windowInsetLeft = 0; this.windowInsetRight = 0;
    this.systemBarTop = 0; this.systemBarBottom = 0; this.safeInsetLeft = 0; this.safeInsetRight = 0;
    this.scale = 1; this.fxScale = 1; this.uiScaleCorrection = 1;
    this.uiMargin = 0; this.cornerMargin = 0; this.homeButtonGap = 0; this.uiAvailableWidth = 0;
    this.pressOffsetY = 0;
    this.groundHeight = 0;
    this.bitmapScale = -1; this.bitmapScreenHeight = -1;

    this.bm = {};                       // scaled bitmaps
    this.birdFrame = 0;
    this.currentBirdColor = 0;
    this.birdX = 0; this.birdY = 0; this.birdVelocityY = 0; this.birdRotation = 0;
    this.baseBirdX = 0; this.gameplayBirdX = 0;
    this.lastFlapTime = -1000;
    this.birdRect = newRect();
    this.isScreenPressed = false;

    this.pipes = [];
    this.pipeSpacing = 0; this.pipeGap = 0;
    this.groundX = 0; this.backgroundX = 0;
    this.nightBackground = false;
    this.dayNightCycleProgress = 0;
    this.speedVariation = 1;

    this.baseGravityPerSec = 0; this.baseFlapVelocityPerSec = 0; this.basePipeSpeedPerSec = 0;
    this.baseRotationDelayThresholdPerSec = 0;
    this.gravityPerSec = 0; this.flapVelocityPerSec = 0; this.pipeSpeedPerSec = 0; this.rotationDelayThresholdPerSec = 0;

    this.hasTier1Triggered = false; this.hasTier2Triggered = false;
    this.pipesAreMoving = false; this.pipesAreStopping = false;
    this.pipeAnimationCounter = 0; this.pipeAnimationSpeed = C.PIPE_MOVE_SPEED_TIER_1;
    this.maxPipeMoveRange = 0; this.currentPipeMoveRange = 0; this.pipeMoveStartTime = -1;

    this.score = 0; this.highScore = 0; this.displayedScore = 0;
    this.lastScoreTickTime = -1;
    this.currentMedal = C.MEDAL_NONE;

    this.gameOverElementsY = 0; this.gameOverElementsTargetY = 0;
    this.gameOverTime = 0; this.birdHitGroundTime = -1; this.panelFinishedSlidingTime = -1;
    this.gameOverSettingsAnimProgress = 0; this.isGameOverIconAnimationDone = false;
    this.sparkleTimer = 0; this.sparkleXOffset = 0; this.sparkleYOffset = 0; this.sparkleScaleCurrent = 0;
    this.isSparkleAnimating = false;

    this.playButtonRect = newRect(); this.scoreButtonRect = newRect(); this.settingsButtonRect = newRect();
    this.rateButtonRect = newRect(); this.pauseButtonRect = newRect();
    this.pauseFade = 0;
    this.rateBtnProgress = 0; this.rateBtnTarget = 0;
    this.isNewBest = false; this.previousBest = 0;
    this.pressedButtonRect = null;
    this.playBtnProgress = 0; this.playBtnTarget = 0;
    this.scoreBtnProgress = 0; this.scoreBtnTarget = 0;
    this.settingsBtnProgress = 0; this.settingsBtnTarget = 0;
    this.okBtnProgress = 0; this.okBtnTarget = 0;
    this.gameOverSettingsBtnProgress = 0; this.gameOverSettingsBtnTarget = 0;
    this.settingsScale = 1; this.settingsScaleVelocity = 0; this.settingsSpin = 0; this.settingsSpinTarget = 0;
    this.settingsOpening = false;

    this.transitionAlpha = 0;
    this.isFadingOut = false; this.isRestarting = false; this.returningHome = false; this.returnHoldSec = 0;
    this.flashAlpha = 0; this.flashColor = '#FFFFFF';
    this.flashPeak = 0; this.flashElapsed = 0; this.flashLengthSec = 1; this.flashSharp = false;
    this.birdTiltVelocity = 0;

    this.touchHeld = false; this.flapKeyHeld = false; this.flapAltKeyHeld = false; this.secondaryClickHeld = false;
    this.keyButtonCode = null;
    this.hasMouse = false; this.cursorIdleSec = 0; this.cursorHidden = false;
    this.fpsFrames = 0; this.fpsTimer = 0; this.shownFps = 0;
    this.shakeTimer = 0; this.currentShakeMagnitude = 0;
    this.rainbowHue = 0;

    this.livesLeft = 0; this.invulnerableTimer = 0;
    this.isPaused = false;
    this.difficultyScore = -1;
    this.offScreenSeconds = 0;
    this.roundStartClock = 0; this.roundFlaps = 0; this.roundEndCause = '';

    this.trail = []; // ring of TrailParticle-like objects (birdTrail)
    this.timeDilation = 1.0;
    this.cameraZoom = 1.0;

    this.listeners = {};
    this.dieTimer = null;
    this.onOpenSettings = null;
    this.onOpenScores = null;

    this.loadSettings();
  }

  var P = Game.prototype;
  Game.STATES = { HOME: S_HOME, TRANSITION: S_TRANSITION, WAITING: S_WAITING, PLAYING: S_PLAYING, GAME_OVER: S_GAME_OVER, PANEL: S_PANEL };
  Game.rect = { create: newRect, set: rectSet, empty: rectEmpty, isEmpty: rectIsEmpty, contains: rectContains, centerX: rectCenterX, centerY: rectCenterY };

  /* ---------------------------------------------------------------- settings */
  P.loadSettings = function () {
    var s = this.S = FB.Settings.snapshot();           // GameView.loadSettings(): stored prefs -> setting* fields
    this.settingGodFallSeconds = FB.clamp(s.godFallSeconds, 0.1, 60);
    var storedBest = Math.max(0, FB.Store.getHighScore());
    if (storedBest !== this.highScore) {
      this.highScore = storedBest;
      this.previousBest = storedBest;
      this.isNewBest = false;
    }
    this.fixedHaptics = !!s.hapticFeedback;
  };

  /* ------------------------------------------------------------------ layout */
  P.resize = function (w, h, insetLeft, insetRight) {       // onSizeChanged + insets listener
    this.windowInsetLeft = insetLeft || 0;
    this.windowInsetRight = insetRight || 0;
    this.screenWidth = w;
    this.screenHeight = h;
    this.applyLayout();
  };

  P.getPlayableHeight = function () { return this.screenHeight - this.systemBarTop - this.systemBarBottom; };
  P.groundTopY = function () { return this.screenHeight - this.systemBarBottom - this.groundHeight; };
  P.playAreaCenterY = function () { return this.systemBarTop + (this.getPlayableHeight() - this.groundHeight) / 2; };
  P.referenceWidth = function () { return this.u.bgDay.width * this.scale; };
  P.fitToWidth = function (contentWidth) { return contentWidth > this.uiAvailableWidth ? this.uiAvailableWidth / contentWidth : 1.0; };
  P.classicMenu = function () { return this.S.classicMenu && this.bm.rateButton != null; };

  P.applyLayout = function () {
    var playableHeight = this.screenHeight - this.windowInsetTop - this.windowInsetBottom;
    if (this.screenWidth <= 0 || playableHeight < C.MIN_PLAYABLE_HEIGHT_PX) return;

    var unchanged = this.isReady
      && this.screenWidth === this.laidOutWidth && this.screenHeight === this.laidOutHeight
      && this.windowInsetTop === this.systemBarTop && this.windowInsetBottom === this.systemBarBottom
      && this.windowInsetLeft === this.safeInsetLeft && this.windowInsetRight === this.safeInsetRight;
    if (unchanged) return;

    var previousScale = this.scale;
    var previousTop = this.systemBarTop;
    var previousBirdAnchorX = this.gameplayBirdX;
    var previousBgWidth = this.bm.bgDay ? this.bm.bgDay.width : 0;
    var previousPanelTargetY = this.gameOverElementsTargetY;

    this.laidOutWidth = this.screenWidth;
    this.laidOutHeight = this.screenHeight;
    this.systemBarTop = this.windowInsetTop;
    this.systemBarBottom = this.windowInsetBottom;
    this.safeInsetLeft = this.windowInsetLeft;
    this.safeInsetRight = this.windowInsetRight;

    this.scale = playableHeight / this.u.bgDay.height;
    this.fxScale = this.scale / C.REFERENCE_SCALE;

    var T = C.TARGET_FPS;
    this.baseGravityPerSec = (C.GRAVITY_PER_FRAME * this.scale) * T * T;
    this.baseFlapVelocityPerSec = (C.FLAP_VELOCITY_PER_FRAME * this.scale) * T;
    this.basePipeSpeedPerSec = (C.PIPE_SPEED_PER_FRAME * this.scale) * T;
    this.baseRotationDelayThresholdPerSec = (C.ROTATION_DELAY_VELOCITY_PER_FRAME * this.scale) * T;
    this.pressOffsetY = 4 * this.scale;

    if (this.scale !== this.bitmapScale || this.screenHeight !== this.bitmapScreenHeight) this.scaleAllBitmaps();
    this.groundHeight = this.bm.ground.height;
    this.maxPipeMoveRange = playableHeight * C.PIPE_MOVE_RANGE_PERCENT;
    this.pipeKit.size(this.scale);

    var reference = this.referenceWidth();
    this.uiMargin = Math.min(this.screenWidth, reference) * C.UI_MARGIN_HORIZONTAL_PERCENT;
    this.homeButtonGap = Math.min(this.screenWidth, reference) * C.HOME_BUTTON_GAP_PERCENT;
    this.cornerMargin = Math.min(this.screenWidth, this.screenHeight) * C.UI_MARGIN_HORIZONTAL_PERCENT;
    this.uiAvailableWidth = Math.max(1, this.screenWidth - 2 * Math.max(this.safeInsetLeft, this.safeInsetRight) - 2 * this.uiMargin);
    this.uiScaleCorrection = this.fitToWidth(this.bm.scorePanel.width);

    if (!this.isReady) {
      this.resetGame();
      this.gameState = S_HOME;
      this.isReady = true;
    } else {
      this.rescaleWorld(previousScale, previousTop, previousBirdAnchorX, previousBgWidth, previousPanelTargetY);
    }
  };

  P.scaleAllBitmaps = function () {
    var A = FB.Assets, u = this.u, scale = this.scale, bm = this.bm;
    var bgScale = this.screenHeight / u.bgDay.height;
    var bgWidth = u.bgDay.width * bgScale;
    bm.bgDay = A.scaleTo(u.bgDay, bgWidth, this.screenHeight);
    bm.bgNight = A.scaleTo(u.bgNight, bgWidth, this.screenHeight);
    bm.ground = A.scaleBy(u.land, scale);

    bm.pipeColors = {};                                   // tinted pipes are scaled lazily (pipeBitmapsFor)
    bm.pipeUp = A.scaleBy(u.pipeGreen, scale);
    bm.pipeDown = A.flipVertical(bm.pipeUp);
    bm.pipeColors[0] = { up: bm.pipeUp, down: bm.pipeDown };

    bm.birds = u.birds.map(function (frames) { return frames.map(function (f) { return A.scaleBy(f, scale); }); });
    bm.medals = u.medals.map(function (m) { return A.scaleBy(m, scale); });
    bm.numbers = []; bm.smallNumbers = []; bm.panelNumbers = [];
    for (var i = 0; i < 10; i++) {
      bm.numbers[i] = A.scaleBy(u.numbers[i], scale);
      bm.smallNumbers[i] = A.scaleBy(u.numbers[i], scale * C.SCORE_PANEL_NUMBER_SCALE_MULTIPLIER);
      bm.panelNumbers[i] = u.panelNumbers[i] ? A.scaleBy(u.panelNumbers[i], scale) : null;
    }
    bm.tutorial = A.scaleBy(u.tutorial, scale);
    bm.title = A.scaleBy(u.title, scale);
    bm.copyright = A.scaleBy(u.copyright, scale);
    bm.scoreButton = A.scaleBy(u.buttonScore, scale);
    bm.rateButton = A.scaleBy(u.buttonRate, scale);
    bm.newLabel = A.scaleBy(u.newLabel, scale);
    bm.getReady = A.scaleBy(u.textReady, scale);
    bm.gameOver = A.scaleBy(u.textGameOver, scale);
    bm.scorePanel = A.scaleBy(u.scorePanel, scale);
    bm.playButton = A.scaleBy(u.buttonPlay, scale);
    bm.settingsButton = A.scaleBy(u.settings, scale * C.SETTINGS_BUTTON_SCALE_MULTIPLIER);
    bm.hueCache = {};
    this.bitmapScale = scale;
    this.bitmapScreenHeight = this.screenHeight;
  };

  /* Coloured pipes: GameView paints one shared bitmap through a ColorFilter, here the filter is baked once per colour. */
  P.pipeBitmapsFor = function (colorIndex) {
    var cache = this.bm.pipeColors;
    if (cache[colorIndex]) return cache[colorIndex];
    var A = FB.Assets;
    var tinted = FB.pipeTintCache[colorIndex] || (FB.pipeTintCache[colorIndex] = A.tintPipe(this.u.pipeGreen, colorIndex));
    var up = A.scaleBy(tinted, this.scale);
    return (cache[colorIndex] = { up: up, down: A.flipVertical(up) });
  };
  FB.pipeTintCache = {};

  P.assignBirdBitmaps = function () { this.birdBitmaps = this.bm.birds[this.currentBirdColor]; };

  P.rescaleWorld = function (previousScale, previousTop, previousBirdAnchorX, previousBgWidth, previousPanelTargetY) {
    var ratio = this.scale / previousScale;
    this.cancelButtonPress();
    this.applyTuning();
    this.assignBirdBitmaps();

    var birdAtHome = this.gameState === S_HOME || (this.gameState === S_TRANSITION && this.isFadingOut);
    this.baseBirdX = birdAtHome ? this.screenWidth / 2 : this.gameplayBirdX;
    this.birdX = this.baseBirdX;
    this.birdY = this.systemBarTop + (this.birdY - previousTop) * ratio;
    this.birdVelocityY *= ratio;

    this.groundX *= ratio;
    if (previousBgWidth > 0) this.backgroundX *= this.bm.bgDay.width / previousBgWidth;
    this.currentPipeMoveRange = Math.min(this.currentPipeMoveRange * ratio, this.maxPipeMoveRange);
    this.currentShakeMagnitude *= ratio;
    this.trail.length = 0;

    var pipesOnTheMove = this.gameState === S_PLAYING || this.gameState === S_GAME_OVER || this.gameState === S_PANEL;
    if (pipesOnTheMove) {
      var pipeWidth = this.bm.pipeUp.width, pipeHeight = this.bm.pipeUp.height;
      for (var i = 0; i < this.pipes.length; i++) {
        this.pipes[i].rescale(ratio, previousTop, this.systemBarTop, previousBirdAnchorX, this.gameplayBirdX, pipeWidth, pipeHeight);
      }
      this.extendPipeChain();
    } else {
      this.spawnPipes();
    }

    if (this.gameState === S_PANEL) {
      this.gameOverElementsTargetY = this.computeGameOverPanelTargetY();
      var arrived = this.gameOverElementsY <= previousPanelTargetY;
      this.gameOverElementsY = arrived
        ? this.gameOverElementsTargetY
        : this.gameOverElementsTargetY + (this.gameOverElementsY - previousPanelTargetY) * ratio;
    }
    this.updateBirdRect();
  };

  /* ------------------------------------------------------------------ reset */
  P.resetGame = function () {
    this.loadSettings();
    var s = this.S;

    this.speedVariation = 1.0 + (this.random.nextFloat() - 0.5) * 2 * s.pipeSpeedVariation;
    this.score = 0;
    this.applyTuning();

    this.baseBirdX = this.gameplayBirdX;
    this.isRestarting = false;
    this.isPaused = false;
    this.livesLeft = Math.max(0, Math.min(C.MAX_EXTRA_LIVES, s.extraLives));
    this.invulnerableTimer = 0;
    this.hasTier1Triggered = false;
    this.hasTier2Triggered = false;
    this.pipeMoveStartTime = -1;
    this.pipesAreMoving = false;
    this.pipesAreStopping = false;
    this.pipeAnimationCounter = 0;
    this.currentPipeMoveRange = 0;
    this.birdHitGroundTime = -1;
    this.gameOverSettingsAnimProgress = 0;
    this.isGameOverIconAnimationDone = false;
    this.panelFinishedSlidingTime = -1;
    this.rainbowHue = 0;
    this.dayNightCycleProgress = 0;
    this.shakeTimer = 0;
    this.flashAlpha = 0;
    this.trail.length = 0;
    this.timeDilation = 1.0;
    this.cameraZoom = 1.0;
    this.sparkleTimer = 0;
    this.isSparkleAnimating = false;

    this.playBtnProgress = 0;
    this.scoreBtnProgress = 0;
    this.rateBtnProgress = 0;
    this.isNewBest = false;
    this.settingsBtnProgress = 0;
    this.okBtnProgress = 0;
    this.gameOverSettingsBtnProgress = 0;

    if (!s.dynamicDayNight) {
      if (s.background === 0) this.nightBackground = false;
      else if (s.background === 1) this.nightBackground = true;
      else this.nightBackground = this.random.nextBoolean();
    }

    this.currentBirdColor = (s.birdColor >= 0 && s.birdColor <= 14) ? s.birdColor : this.random.nextInt(3);
    this.assignBirdBitmaps();

    this.birdX = this.baseBirdX;
    this.birdY = this.playAreaCenterY();
    this.birdVelocityY = 0;
    this.birdRotation = 0;
    this.birdTiltVelocity = 0;
    this.birdFrame = 0;

    this.spawnPipes();

    this.score = 0;
    this.displayedScore = 0;
    this.lastScoreTickTime = -1;
    this.currentMedal = C.MEDAL_NONE;
    this.darkenAlpha = 0;
    this.panelFelt = false;
    this.scoreFeltAt = -1;
  };

  P.applyTuning = function () {
    var s = this.S;
    this.gravityPerSec = this.baseGravityPerSec * s.gravity;
    this.flapVelocityPerSec = this.baseFlapVelocityPerSec * s.jumpStrength;
    var tensOfPoints = Math.max(0, this.score) / 10;
    var topSpeed = Math.max(1, s.rampTopSpeed);
    var smallestGap = Math.max(10, Math.min(100, s.rampMinGap)) / 100;
    var speedRamp = Math.min(topSpeed, 1 + Math.max(0, s.speedRamp) / 100 * tensOfPoints);
    var gapSqueeze = Math.max(smallestGap, 1 - Math.max(0, s.gapShrink) / 100 * tensOfPoints);
    this.difficultyScore = this.score;

    this.pipeSpeedPerSec = this.basePipeSpeedPerSec * s.gameSpeed * this.speedVariation * speedRamp;
    this.rotationDelayThresholdPerSec = this.baseRotationDelayThresholdPerSec * s.birdHangDelay;

    this.pipeGap = Math.trunc(C.UNSCALED_BIRD_HEIGHT_FOR_GAP * this.scale * C.PIPE_GAP_BIRD_HEIGHT_MULTIPLIER * s.pipeGap * gapSqueeze);
    this.pipeSpacing = Math.max(1, Math.trunc(this.u.bgDay.width * C.PIPE_SPACING_FACTOR * this.scale * s.pipeSpacing));
    if (s.birdPosition === C.DEFAULT_BIRD_POSITION) {
      this.gameplayBirdX = this.screenWidth / 3;
    } else {
      var share = Math.max(10, Math.min(90, s.birdPosition)) / 100;
      this.gameplayBirdX = this.screenWidth * share;
    }
  };

  /* ------------------------------------------------------------------- pipes */
  P.requiredPipeCount = function () {
    var needed = Math.ceil(this.screenWidth / this.pipeSpacing) + 2;
    return Math.min(C.MAX_PIPE_COUNT, Math.max(C.MIN_PIPE_COUNT, needed));
  };

  P.firstPipeX = function () {
    var edgeDistance = this.screenWidth - this.gameplayBirdX;
    var referenceEdgeDistance = this.referenceWidth() * C.FIRST_PIPE_REFERENCE_DISTANCE;
    var delayDistance = Math.abs(this.pipeSpeedPerSec) * C.PIPE_SPAWN_DELAY_SECONDS;
    var lead = Math.max(edgeDistance, Math.min(edgeDistance, referenceEdgeDistance) + delayDistance);
    return this.gameplayBirdX + lead;
  };

  P.spawnPipes = function (seed) {
    if (seed === undefined) seed = (this.seedSource.nextFloat() * 4294967296) >>> 0;
    this.replaySeed = seed;
    this.pipeKit.random.setSeed(seed);
    this.pipes.length = 0;
    var firstX = this.firstPipeX();
    var count = this.requiredPipeCount();
    for (var i = 0; i < count; i++) this.pipes.push(this.createPipe(firstX + i * this.pipeSpacing));
  };

  P.extendPipeChain = function () {
    if (!this.pipes.length) return;
    var count = this.requiredPipeCount();
    while (this.pipes.length < count) {
      var lastX = this.pipes[0].x;
      for (var i = 1; i < this.pipes.length; i++) {
        var x = this.pipes[i].x;
        if ((x - lastX) > 0) lastX = x;
      }
      this.pipes.push(this.createPipe(lastX + this.pipeSpacing));
    }
  };

  P.createPipe = function (x) {
    var pipe = new FB.Pipe(this.pipeKit, x, this.bm.pipeUp.width, this.bm.pipeUp.height);
    this.randomizePipe(pipe);
    return pipe;
  };

  P.randomizePipe = function (pipe) {
    var s = this.S;
    var playHeight = this.getPlayableHeight() - this.groundHeight;
    if (s.gapPlacement === C.GAP_PLACEMENT_CLASSIC) {
      pipe.resetHeightClassic(this.pipeGap, playHeight, this.systemBarTop, s.pipeVariation, this.scale);
    } else {
      pipe.resetHeight(this.pipeGap, playHeight, this.systemBarTop, s.pipeVariation);
    }
    pipe.isScored = false;

    var color = s.pipeColor;
    if (s.randomPipeColors) {
      this.random.nextInt(C.CLASSIC_PIPE_COLOR_COUNT);
      color = this.fxRandom.nextInt(C.PIPE_COLOR_COUNT);
    }
    pipe.colorIndex = (color >= 0 && color < C.PIPE_COLOR_COUNT) ? color : 0;
  };

  /* ------------------------------------------------------------------ update */
  P.update = function (realDeltaTime) {
    if (this.isPaused) {
      this.pauseFade = Math.min(1, this.pauseFade + realDeltaTime / C.PAUSE_FADE_SEC);
      return;
    }
    this.clock += realDeltaTime;
    var gameDeltaTime = realDeltaTime * this.timeDilation;

    if (this.flashAlpha > 0) {
      this.flashElapsed += realDeltaTime;
      var left = Math.max(0, 1 - this.flashElapsed / this.flashLengthSec);
      this.flashAlpha = this.flashPeak * (this.flashSharp ? left * left * left * left * left : left);
    }
    this.updateButtonAnimations(realDeltaTime);
    this.updateScrolling(gameDeltaTime);
    this.updateWingAnimation();
    this.updateEffects(realDeltaTime, gameDeltaTime);

    switch (this.gameState) {
      case S_PLAYING:
        this.updatePlaying(realDeltaTime, gameDeltaTime);
        break;
      case S_HOME:
        this.baseBirdX = this.screenWidth / 2;
        this.birdX = this.baseBirdX;
        this.birdY = this.homeBirdY();
        this.birdRotation = 0;
        if (this.transitionAlpha > 0) this.transitionAlpha = Math.max(0, this.transitionAlpha - C.TRANSITION_FADE_SPEED_PER_SEC * realDeltaTime);
        break;
      case S_TRANSITION:
        this.updateTransitionToWaiting(gameDeltaTime);
        break;
      case S_WAITING:
        this.birdX = this.baseBirdX;
        this.birdY = this.waitingBirdY();
        this.birdRotation = 0;
        break;
      case S_GAME_OVER:
        this.updateGameOver(gameDeltaTime);
        break;
      case S_PANEL:
        this.updatePanel(realDeltaTime);
        break;
    }

    this.updateBirdRect();

    if (this.gameState === S_PLAYING) {
      this.updatePipes(gameDeltaTime);
      this.checkCollisions();
      if (this.S.noClip) this.checkOffScreen(gameDeltaTime);
    }
  };

  P.updateButtonAnimations = function (dt) {
    var pressSpeed = C.BUTTON_PRESS_SPEED * dt;
    this.playBtnProgress += (this.playBtnTarget - this.playBtnProgress) * pressSpeed;
    this.scoreBtnProgress += (this.scoreBtnTarget - this.scoreBtnProgress) * pressSpeed;
    this.rateBtnProgress += (this.rateBtnTarget - this.rateBtnProgress) * pressSpeed;
    this.okBtnProgress += (this.okBtnTarget - this.okBtnProgress) * pressSpeed;
    var press = 1 - Math.exp(-Math.max(0, dt) * 18);
    this.settingsBtnProgress += (this.settingsBtnTarget - this.settingsBtnProgress) * press;
    this.gameOverSettingsBtnProgress += (this.gameOverSettingsBtnTarget - this.gameOverSettingsBtnProgress) * press;
    var scaleTarget = (this.settingsBtnTarget > 0 || this.gameOverSettingsBtnTarget > 0) ? C.SETTINGS_PRESSED_SCALE : 1;
    var remaining = Math.min(0.1, Math.max(0, dt));
    while (remaining > 0) {
      var h = Math.min(remaining, 1 / 240);
      this.settingsScaleVelocity += ((scaleTarget - this.settingsScale) * 700 - this.settingsScaleVelocity * 30) * h;
      this.settingsScale += this.settingsScaleVelocity * h;
      remaining -= h;
    }
    if (Math.abs(scaleTarget - this.settingsScale) < 0.0005 && Math.abs(this.settingsScaleVelocity) < 0.01) {
      this.settingsScale = scaleTarget;
      this.settingsScaleVelocity = 0;
    }
    this.settingsSpin += (this.settingsSpinTarget - this.settingsSpin) * (1 - Math.exp(-Math.max(0, dt) * 9));
    if (Math.abs(this.settingsSpinTarget - this.settingsSpin) < 0.05) {
      this.settingsSpin = this.settingsSpinTarget % 360;
      this.settingsSpinTarget = this.settingsSpin;
    }
  };

  P.spinBase = function () { return Math.floor(this.settingsSpin / 360) * 360; };

  P.updateScrolling = function (dt) {
    if (this.gameState === S_GAME_OVER || this.gameState === S_PANEL) return;
    this.backgroundX = (this.backgroundX - this.pipeSpeedPerSec * this.S.bgScrollSpeed * dt) % this.bm.bgDay.width;
    this.groundX = (this.groundX - this.pipeSpeedPerSec * this.S.groundScrollSpeed * dt) % this.bm.ground.width;
  };

  P.wingSpeed = function () { return Math.max(0.1, Math.min(10, this.S.wingSpeed)); };

  P.updateWingAnimation = function () {
    var s = this.S, frames = this.birdBitmaps.length;
    if (this.gameState === S_PLAYING) {
      var recentlyFlapped = this.clock - this.lastFlapTime < C.FLAP_ANIMATION_TIMEOUT_SEC;
      var flapping = s.wingAnimation && recentlyFlapped;
      this.birdFrame = flapping ? Math.trunc(this.clock / (C.WING_FRAME_SEC_PLAYING / this.wingSpeed())) % frames : 1;
    } else if (this.gameState === S_HOME || this.gameState === S_TRANSITION || this.gameState === S_WAITING) {
      this.birdFrame = s.wingAnimation ? Math.trunc(this.clock / (C.WING_FRAME_SEC_IDLE / this.wingSpeed())) % frames : 1;
    }
  };

  P.updateEffects = function (realDeltaTime, gameDeltaTime) {
    var s = this.S;
    if (s.rainbowBird) this.rainbowHue = (this.rainbowHue + 150 * gameDeltaTime) % 360;
    if (s.birdTrail && (this.gameState === S_PLAYING || this.gameState === S_GAME_OVER)) this.recordTrail();
    if (this.shakeTimer > 0) this.shakeTimer -= realDeltaTime;
    if (s.dynamicDayNight && (this.gameState === S_PLAYING || this.gameState === S_WAITING)) {
      var cycleSec = Math.max(C.MIN_DAY_NIGHT_SEC, s.dayNightSeconds);
      this.dayNightCycleProgress = (this.dayNightCycleProgress + gameDeltaTime / cycleSec) % 1.0;
    }
  };

  P.recordTrail = function () {
    var hue = this.S.rainbowBird ? this.rainbowHue : (this.S.birdHue !== 0 ? this.S.birdHue : -1);
    this.trail.push({ x: this.birdX, y: this.birdY, rotation: this.birdRotation, colorIndex: this.currentBirdColor, frameIndex: this.birdFrame, hue: hue });
    if (this.trail.length > C.MAX_TRAIL_PARTICLES) this.trail.shift();
  };

  P.idleBirdY = function () { return this.playAreaCenterY() + Math.sin(this.clock * C.BIRD_BOB_SPEED) * C.BIRD_BOB_AMPLITUDE * this.scale; };
  P.homeBirdY = function () {
    var bob = Math.sin(this.clock * C.BIRD_BOB_SPEED) * C.BIRD_BOB_AMPLITUDE * this.scale;
    if (this.classicMenu()) return this.systemBarTop + C.MENU_BIRD_Y * this.scale + bob;
    return this.idleBirdY();
  };
  P.waitingBirdAnchorY = function () {
    if (this.S.startHeight === C.DEFAULT_START_HEIGHT) return this.playAreaCenterY();
    var share = 1 - Math.max(10, Math.min(90, this.S.startHeight)) / 100;
    return this.systemBarTop + (this.getPlayableHeight() - this.groundHeight) * share;
  };
  P.waitingBirdY = function () {
    if (this.S.startHeight === C.DEFAULT_START_HEIGHT) return this.idleBirdY();
    return this.waitingBirdAnchorY() + Math.sin(this.clock * C.BIRD_BOB_SPEED) * C.BIRD_BOB_AMPLITUDE * this.scale;
  };

  P.hitboxHalfHeight = function () {
    var multiplier = Math.max(0, this.S.birdHitbox) * this.S.birdSize / 2;
    if (this.S.hitboxShape === C.HITBOX_SHAPE_SQUARE) return C.SQUARE_HITBOX_SIZE * this.scale * multiplier;
    return this.birdBitmaps[1].height * (1.0 - 2.0 * C.BIRD_HITBOX_PADDING_Y) * multiplier;
  };
  P.canFlapAt = function (y) {
    if (!this.S.flapLimit) return true;
    return y - this.hitboxHalfHeight() >= this.systemBarTop;
  };
  P.kickTilt = function () { this.birdTiltVelocity = C.CLASSIC_TILT_KICK_PER_SEC * Math.max(0.05, this.S.tiltSpeed); };
  P.birdHalfHeight = function (frame) { return (this.birdBitmaps[frame].height * this.S.birdSize) / 2; };

  P.fallLimit = function () { return Math.abs(this.baseFlapVelocityPerSec) * this.S.maxFallSpeed; };
  P.capFall = function (velocity) {
    if (this.S.maxFallSpeed <= 0) return velocity;
    return Math.min(this.fallLimit(), velocity);
  };

  P.updatePlaying = function (realDeltaTime, gameDeltaTime) {
    var s = this.S;
    if (this.invulnerableTimer > 0) this.invulnerableTimer -= gameDeltaTime;

    this.birdVelocityY = this.capFall(this.birdVelocityY + this.gravityPerSec * gameDeltaTime);
    this.birdY = this.birdY + this.birdVelocityY * gameDeltaTime;

    if (!s.noClip && s.ceiling) {
      var halfHeight = this.birdHalfHeight(this.birdFrame);
      var ceiling = this.systemBarTop - halfHeight - halfHeight * C.CEILING_OVERSHOOT;
      if (this.birdY < ceiling) {
        this.birdY = ceiling;
        if (this.birdVelocityY < 0) this.birdVelocityY = 0;
      }
    }
    this.birdX = this.baseBirdX;
    this.updateTilt(gameDeltaTime);
  };

  P.tiltUpLimit = function () { return this.S.birdTilt ? Math.max(0, Math.min(90, this.S.maxTiltUp)) : 0; };
  P.tiltDownLimit = function () { return this.S.birdTilt ? Math.max(0, Math.min(90, this.S.maxTiltDown)) : 0; };

  P.updateTilt = function (dt) {
    var s = this.S;
    if (!s.birdTilt) { this.birdRotation = 0; return; }
    var speed = Math.max(0.05, s.tiltSpeed);
    var up = this.tiltUpLimit(), down = this.tiltDownLimit();
    if (s.tiltStyle === C.TILT_STYLE_CLASSIC) {
      var pull = C.CLASSIC_TILT_PULL_PER_SEC2 * speed * speed;
      var angle = this.birdRotation + this.birdTiltVelocity * dt;
      this.birdTiltVelocity += pull * dt;
      this.birdRotation = Math.max(-up, Math.min(down, angle));
      return;
    }
    if (this.birdVelocityY < 0) {
      this.birdRotation = Math.max(-up, this.birdRotation - C.ROTATION_UP_SPEED_PER_SEC * speed * dt);
    } else if (this.birdVelocityY > this.rotationDelayThresholdPerSec) {
      this.birdRotation = Math.min(down, this.birdRotation + C.ROTATION_DOWN_SPEED_PER_SEC * speed * dt);
    }
  };

  P.startFlash = function (color, alpha, lengthSec, sharp) {
    if (alpha <= 0) return;
    if (this.flashAlpha > 0 && this.flashColor !== color && this.flashAlpha > alpha) return;
    this.flashColor = color;
    this.flashPeak = Math.min(255, alpha);
    this.flashAlpha = this.flashPeak;
    this.flashLengthSec = Math.max(0.01, lengthSec);
    this.flashElapsed = 0;
    this.flashSharp = sharp;
  };

  P.startCrashFlash = function (share) {
    var s = this.S;
    if (!s.crashFlash) return;
    var index = (s.crashFlashColor >= 0 && s.crashFlashColor < C.CRASH_FLASH_COLORS.length) ? s.crashFlashColor : 0;
    var strength = Math.max(0, Math.min(100, s.crashFlashStrength)) / 100;
    this.startFlash(C.CRASH_FLASH_COLORS[index], 255 * strength * share, Math.max(10, s.crashFlashLengthMs) / 1000,
      s.crashFlashFade === C.FLASH_FADE_SHARP);
  };

  P.triggerShake = function (magnitude, duration) {
    if (!this.S.screenShake) return;
    this.currentShakeMagnitude = magnitude * this.scale * this.S.screenShakeStrength;
    this.shakeTimer = duration;
  };

  P.updateTransitionToWaiting = function (dt) {
    if (this.isFadingOut && this.classicMenu()) {
      this.birdY = this.homeBirdY();
    } else {
      this.birdY = this.isFadingOut ? this.idleBirdY() : this.waitingBirdY();
    }
    this.birdRotation = 0;

    if (this.isFadingOut) {
      this.transitionAlpha += C.TRANSITION_FADE_SPEED_PER_SEC * dt;
      if (this.transitionAlpha >= 255) {
        this.transitionAlpha = 255;
        this.isFadingOut = false;
        this.baseBirdX = this.gameplayBirdX;
        this.birdX = this.baseBirdX;
      }
    } else {
      this.transitionAlpha -= C.TRANSITION_FADE_SPEED_PER_SEC * dt;
      if (this.transitionAlpha <= 0) {
        this.transitionAlpha = 0;
        this.gameState = S_WAITING;
      }
    }
  };

  P.updateGameOver = function (dt) {
    var halfHeight = this.birdHalfHeight(1);
    var groundTop = this.groundTopY();
    var isOnGround = this.birdY + halfHeight >= groundTop;
    var gaveUpWaiting = !isOnGround && this.clock - this.gameOverTime > C.GAME_OVER_MAX_FALL_SEC;

    if (!isOnGround && !gaveUpWaiting) {
      var fallGravity = this.gravityPerSec * Math.max(0, this.S.crashGravity);
      this.birdVelocityY = this.capFall(this.birdVelocityY + fallGravity * dt);
      this.birdY = this.birdY + this.birdVelocityY * dt;
      var deathAngle = this.tiltDownLimit();
      if (this.S.tiltStyle === C.TILT_STYLE_CLASSIC) this.updateTilt(dt);
      else this.birdRotation = Math.min(deathAngle, this.birdRotation + C.DEATH_ROTATION_SPEED_PER_SEC * dt);
      this.birdHitGroundTime = -1;
      return;
    }

    if (isOnGround) {
      this.birdY = groundTop - halfHeight;
      this.birdRotation = this.tiltDownLimit();
    }
    this.birdFrame = 1;
    if (this.birdHitGroundTime < 0) {
      this.birdHitGroundTime = this.clock;
      if (isOnGround) {
        this.triggerShake(5.0, 0.4);
        if (this.clock - this.gameOverTime > 0.15) this.feel('land');
      }
    }

    if (this.clock - this.birdHitGroundTime > C.PANEL_SLIDE_DELAY_SEC) {
      this.gameOverElementsTargetY = this.computeGameOverPanelTargetY();
      this.gameOverElementsY = this.screenHeight;
      this.gameState = S_PANEL;
      this.birdHitGroundTime = -1;
    }
  };

  P.computeGameOverPanelTargetY = function () {
    var textHeight = this.bm.gameOver.height * this.uiScaleCorrection;
    var gap = (20 * this.scale) * this.uiScaleCorrection;
    var panelHeight = this.bm.scorePanel.height * this.uiScaleCorrection;
    var totalHeight = textHeight + gap + panelHeight;
    var playAreaCenter = this.systemBarTop + Math.trunc((this.getPlayableHeight() - this.groundHeight) / 2);
    return Math.trunc(playAreaCenter - (totalHeight / 2));
  };

  P.updatePanel = function (realDeltaTime) {
    if (this.gameOverElementsY > this.gameOverElementsTargetY) {
      var deltaMultiplier = C.TARGET_FPS * realDeltaTime;
      var portionToMove = 1.0 - Math.pow(C.PANEL_SLIDE_EASING_BASE, deltaMultiplier);
      this.gameOverElementsY -= (this.gameOverElementsY - this.gameOverElementsTargetY) * portionToMove;
      if (this.gameOverElementsY - this.gameOverElementsTargetY < 1.0) this.gameOverElementsY = this.gameOverElementsTargetY;
    } else {
      this.gameOverElementsY = this.gameOverElementsTargetY;
      if (this.currentMedal !== C.MEDAL_NONE && this.displayedScore === this.score) this.updateMedalSparkle(realDeltaTime);
      this.updateScoreCountUp();

      if (this.panelFinishedSlidingTime < 0) this.panelFinishedSlidingTime = this.clock;
      if (!this.isGameOverIconAnimationDone && this.clock - this.panelFinishedSlidingTime > C.GAMEOVER_ICON_SLIDE_DELAY_SEC) {
        this.gameOverSettingsAnimProgress += 5 * realDeltaTime;
        if (this.gameOverSettingsAnimProgress >= 1.0) {
          this.gameOverSettingsAnimProgress = 1.0;
          this.isGameOverIconAnimationDone = true;
        }
      }
    }

    var maxAlphaFromSettings = Math.trunc(this.S.gameOverOpacity / 100.0 * 255.0);
    if (this.screenHeight > this.gameOverElementsTargetY) {
      var progress = 1.0 - ((this.gameOverElementsY - this.gameOverElementsTargetY) / (this.screenHeight - this.gameOverElementsTargetY));
      progress = Math.max(0, Math.min(1, progress));
      this.darkenAlpha = Math.max(0, Math.min(255, Math.trunc(maxAlphaFromSettings * progress)));
    }

    if (this.isRestarting && this.returningHome && this.returnHoldSec > 0) {
      this.returnHoldSec -= realDeltaTime;
    } else if (this.isRestarting) {
      this.transitionAlpha += C.TRANSITION_FADE_SPEED_PER_SEC * realDeltaTime;
      if (this.transitionAlpha >= 255) {
        this.transitionAlpha = 255;
        if (this.returningHome) {
          this.returningHome = false;
          this.loadSettings();
          this.resetGame();
          this.gameState = S_HOME;
        } else {
          this.resetGame();
          this.gameState = S_TRANSITION;
        }
        this.isFadingOut = false;
      }
    }
  };

  P.updateMedalSparkle = function (dt) {
    this.sparkleTimer += dt;
    if (!this.isSparkleAnimating) {
      if (this.sparkleTimer >= C.SPARKLE_INTERVAL) {
        this.isSparkleAnimating = true;
        this.sparkleTimer = 0;
        this.sparkleXOffset = 0.2 + this.fxRandom.nextFloat() * 0.6;
        this.sparkleYOffset = 0.2 + this.fxRandom.nextFloat() * 0.6;
      }
      return;
    }
    var progress = this.sparkleTimer / C.SPARKLE_DURATION;
    if (progress >= 1.0) {
      this.isSparkleAnimating = false;
      this.sparkleTimer = 0;
      this.sparkleScaleCurrent = 0;
    } else {
      this.sparkleScaleCurrent = Math.sin(progress * Math.PI);
    }
  };

  P.feelPanel = function () {
    if (this.panelFelt) return;
    this.panelFelt = true;
    if (this.isNewBest) this.feel('best');
    else if (this.currentMedal !== C.MEDAL_NONE) this.feel('medal');
  };

  P.updateScoreCountUp = function () {
    if (this.lastScoreTickTime < 0) this.lastScoreTickTime = this.clock;
    if (this.displayedScore >= this.score) {
      if (this.score > 0) this.feelPanel();
      return;
    }
    var remaining = this.score - this.displayedScore;
    var interval, increment;
    if (remaining > 100) { interval = C.SCORE_TICK_SEC_FAST; increment = 11; }
    else if (remaining > 10) { interval = C.SCORE_TICK_SEC_FAST; increment = 3; }
    else { interval = C.SCORE_TICK_SEC_SLOW; increment = 1; }
    if (this.clock - this.lastScoreTickTime > interval) {
      this.displayedScore = Math.min(this.score, this.displayedScore + increment);
      this.lastScoreTickTime = this.clock;
      if (this.displayedScore >= this.score) this.feelPanel();
      else if (this.scoreFeltAt === undefined || this.scoreFeltAt < 0 || this.clock - this.scoreFeltAt >= 0.05) {
        this.scoreFeltAt = this.clock;
        this.feel('tick');
      }
    }
  };

  P.updatePipes = function (dt) {
    var s = this.S;
    if (s.movingPipes) this.updatePipeMotion(dt);

    var stopDecay = Math.pow(C.PIPE_STOP_DECAY_PER_FRAME, dt * C.TARGET_FPS);
    var waveLength = C.PIPE_WAVE_LENGTH * this.fxScale;

    for (var i = 0; i < this.pipes.length; i++) {
      var pipe = this.pipes[i];
      pipe.x -= this.pipeSpeedPerSec * dt;
      if (s.movingPipes) pipe.updateAnimation(this.pipesAreMoving, this.pipeAnimationCounter, this.currentPipeMoveRange,
        this.pipesAreStopping, stopDecay, waveLength);

      var scoreShare = s.scorePoint === C.SCORE_POINT_START ? 0 : s.scorePoint === C.SCORE_POINT_MIDDLE ? 0.5 : 1;
      var passedBird;
      if (s.scorePoint === C.SCORE_POINT_CLASSIC) passedBird = pipe.x <= this.birdRect.left;
      else passedBird = pipe.x + pipe.width * scoreShare < this.birdX;
      if (!pipe.isScored && passedBird) {
        pipe.isScored = true;
        this.score += s.scoreMultiplier;
        this.playSound('point');
        this.feel('score');
      }

      var leftTheScreen = pipe.x + (pipe.width * s.pipeWidth) < 0;
      if (leftTheScreen) {
        pipe.x += this.pipes.length * this.pipeSpacing;
        this.randomizePipe(pipe);
      }
    }

    var difficultyGrows = s.speedRamp > 0 || s.gapShrink > 0;
    if (difficultyGrows && this.score !== this.difficultyScore) this.applyTuning();
  };

  P.updatePipeMotion = function (dt) {
    var s = this.S;
    if (this.score >= s.pipeMoveTier1 && !this.hasTier1Triggered) { this.hasTier1Triggered = true; this.startPipeMotion(C.PIPE_MOVE_SPEED_TIER_1); }
    if (this.score >= s.pipeMoveTier2 && !this.hasTier2Triggered) { this.hasTier2Triggered = true; this.startPipeMotion(C.PIPE_MOVE_SPEED_TIER_2); }
    if (this.pipeMoveStartTime >= 0 && !this.pipesAreStopping && this.clock - this.pipeMoveStartTime > C.PIPE_MOVE_DURATION_SEC) {
      this.pipesAreStopping = true;
      this.pipeMoveStartTime = -1;
    }
    if (this.pipesAreStopping) {
      var allPipesAtRest = true;
      for (var i = 0; i < this.pipes.length; i++) if (!this.pipes[i].isAtRest()) { allPipesAtRest = false; break; }
      if (allPipesAtRest) { this.pipesAreMoving = false; this.pipesAreStopping = false; }
    }
    if (this.pipesAreMoving || this.pipesAreStopping) {
      this.pipeAnimationCounter += (this.pipeAnimationSpeed * C.TARGET_FPS) * dt;
      if (this.currentPipeMoveRange < this.maxPipeMoveRange && !this.pipesAreStopping) {
        var rampSpeed = C.PIPE_MOVE_RAMP_PER_FRAME * this.scale * C.TARGET_FPS;
        this.currentPipeMoveRange = Math.min(this.currentPipeMoveRange + rampSpeed * dt, this.maxPipeMoveRange);
      }
    }
  };

  P.startPipeMotion = function (speed) {
    this.pipesAreMoving = true;
    this.pipesAreStopping = false;
    this.pipeAnimationSpeed = speed;
    this.pipeMoveStartTime = this.clock;
  };

  P.updateBirdRect = function () {
    var s = this.S;
    var current = this.birdBitmaps[this.birdFrame];
    var baseHitboxWidth = current.width * (1.0 - 2.0 * C.BIRD_HITBOX_PADDING_X);
    var baseHitboxHeight = current.height * (1.0 - 2.0 * C.BIRD_HITBOX_PADDING_Y);
    var hitboxMultiplier = Math.max(0, s.birdHitbox);
    if (s.hitboxShape === C.HITBOX_SHAPE_SQUARE) {
      baseHitboxWidth = C.SQUARE_HITBOX_SIZE * this.scale;
      baseHitboxHeight = C.SQUARE_HITBOX_SIZE * this.scale;
    }
    var halfWidth = baseHitboxWidth * hitboxMultiplier * s.birdSize / 2;
    var halfHeight = baseHitboxHeight * hitboxMultiplier * s.birdSize / 2;
    rectSet(this.birdRect, this.birdX - halfWidth, this.birdY - halfHeight, this.birdX + halfWidth, this.birdY + halfHeight);
  };

  P.checkOffScreen = function (deltaTime) {
    if (!this.S.godFall) { this.offScreenSeconds = 0; return; }
    var halfHeight = this.birdHalfHeight(this.birdFrame);
    var gone = this.birdY - halfHeight > this.screenHeight || this.birdY + halfHeight < 0;
    this.offScreenSeconds = gone ? this.offScreenSeconds + deltaTime : 0;
    if (this.offScreenSeconds >= this.settingGodFallSeconds) {
      this.roundEndCause = 'off screen too long in God mode';
      this.gameOver();
    }
  };

  P.checkCollisions = function () {
    var s = this.S;
    if (s.noClip) return;
    var halfHeight = this.birdHalfHeight(this.birdFrame);
    var groundTop = this.groundTopY();

    var hitFloor = this.birdY + halfHeight >= groundTop;
    if (hitFloor) {
      if (!this.surviveHit()) {
        this.roundEndCause = 'hit the ground';
        this.gameOver();
        return;
      }
      var bounce = Math.max(Math.abs(this.flapVelocityPerSec), Math.abs(this.baseFlapVelocityPerSec) * 0.5);
      this.birdY = Math.min(this.birdY, groundTop - halfHeight - 1);
      this.birdVelocityY = -bounce;
      this.kickTilt();
      return;
    }

    if (this.invulnerableTimer > 0) return;
    var pw = s.pipeWidth;
    for (var i = 0; i < this.pipes.length; i++) {
      var pipe = this.pipes[i];
      if (FB.rectsIntersect(this.birdRect, pipe.getTopHeadRect(pw))
        || FB.rectsIntersect(this.birdRect, pipe.getTopBodyRect(pw))
        || FB.rectsIntersect(this.birdRect, pipe.getBottomHeadRect(this.pipeGap, pw))
        || FB.rectsIntersect(this.birdRect, pipe.getBottomBodyRect(this.pipeGap, pw))) {
        if (!this.surviveHit()) {
          this.roundEndCause = 'hit a pipe';
          this.gameOver();
        }
        return;
      }
    }
  };

  P.surviveHit = function () {
    if (this.invulnerableTimer > 0) return true;
    if (this.livesLeft <= 0) return false;
    this.livesLeft--;
    this.invulnerableTimer = C.INVULNERABLE_SEC;
    this.startCrashFlash(150 / 255);
    this.playSound('hit');
    this.feel('life');
    this.triggerShake(5.0, 0.3);
    return true;
  };

  P.gameOver = function () {
    if (this.gameState !== S_PLAYING) return;
    var s = this.S;
    this.gameState = S_GAME_OVER;
    this.gameOverTime = this.clock;
    this.isPaused = false;
    this.invulnerableTimer = 0;
    this.cameraZoom = 1.0;
    this.timeDilation = 1.0;

    this.startCrashFlash(1);
    this.playSound('hit');
    this.feel('crash');
    this.triggerShake(5.0, 0.4);
    var self = this;
    clearTimeout(this.dieTimer);
    this.dieTimer = setTimeout(function () { self.playSound('die'); }, 300);   // postDelayed(playDieSound, 300)

    this.previousBest = this.highScore;
    this.isNewBest = this.score > this.highScore;
    if (this.isNewBest) {
      this.highScore = this.score;
      FB.Store.setHighScore(this.highScore);
    }
    FB.Store.addRound(this.score);

    if (this.score >= s.medalPlatinum) this.currentMedal = C.MEDAL_PLATINUM;
    else if (this.score >= s.medalGold) this.currentMedal = C.MEDAL_GOLD;
    else if (this.score >= s.medalSilver) this.currentMedal = C.MEDAL_SILVER;
    else if (this.score >= s.medalBronze) this.currentMedal = C.MEDAL_BRONZE;
    else this.currentMedal = C.MEDAL_NONE;

    this.displayedScore = 0;
    this.lastScoreTickTime = -1;
    this.panelFelt = false;
    this.scoreFeltAt = -1;
    this.roundSeconds = Math.max(0, this.clock - this.roundStartClock);
    this.emit('gameover', { score: this.score, best: this.highScore, newBest: this.isNewBest, cause: this.roundEndCause });
  };

  /* ------------------------------------------------------- player actions */
  P.flap = function () {
    if (!this.canFlapAt(this.birdY)) return;
    this.birdVelocityY = this.flapVelocityPerSec;
    this.roundFlaps++;
    this.kickTilt();
    this.playSound('wing');
    this.feel('flap');
    this.lastFlapTime = this.clock;
  };

  P.handleGameplayTap = function () {
    if (this.isPaused) return;
    if (this.gameState === S_WAITING) {
      this.gameState = S_PLAYING;
      this.roundStartClock = this.clock;
      this.roundFlaps = 0;
      this.offScreenSeconds = 0;
      this.roundEndCause = '';
      this.flap();
      this.emit('roundstart', {});
    } else if (this.gameState === S_PLAYING) {
      this.flap();
    }
  };

  P.pauseGame = function () {
    if (this.gameState !== S_PLAYING) return;
    this.isPaused = true;
    this.pauseFade = 0;
    this.touchHeld = false; this.flapKeyHeld = false; this.flapAltKeyHeld = false;
    this.refreshHeld();
  };

  P.resumeFromPause = function () { if (this.isPaused) this.isPaused = false; };

  P.togglePause = function () {
    if (this.gameState !== S_PLAYING) return;
    if (this.isPaused) this.resumeFromPause(); else this.pauseGame();
    this.feel('pause');
  };

  P.refreshHeld = function () { this.isScreenPressed = this.touchHeld || this.flapKeyHeld || this.flapAltKeyHeld; };

  P.releaseHeldInput = function () {
    this.touchHeld = false; this.flapKeyHeld = false; this.flapAltKeyHeld = false; this.secondaryClickHeld = false;
    this.refreshHeld();
    if (this.keyButtonCode != null) this.cancelButtonPress();
  };

  P.onFingerDown = function (x, y) {
    this.pressedButtonRect = null;
    this.keyButtonCode = null;

    if (this.gameState === S_HOME) {
      if (rectContains(this.playButtonRect, x, y)) this.pressedButtonRect = this.playButtonRect;
      else if (rectContains(this.scoreButtonRect, x, y)) this.pressedButtonRect = this.scoreButtonRect;
      else if (rectContains(this.rateButtonRect, x, y)) this.pressedButtonRect = this.rateButtonRect;
      else if (rectContains(this.settingsButtonRect, x, y)) this.pressedButtonRect = this.settingsButtonRect;
    } else if (this.gameState === S_PANEL) {
      if (this.gameOverElementsY === this.gameOverElementsTargetY && !this.isRestarting) {
        if (this.displayedScore === this.score && rectContains(this.playButtonRect, x, y)) this.pressedButtonRect = this.playButtonRect;
        else if (this.displayedScore === this.score && this.S.classicMenu && rectContains(this.scoreButtonRect, x, y)) this.pressedButtonRect = this.scoreButtonRect;
        if (this.isGameOverIconAnimationDone && rectContains(this.settingsButtonRect, x, y)) this.pressedButtonRect = this.settingsButtonRect;
      }
    } else if (this.isPaused) {
      this.resumeFromPause();
      this.handleGameplayTap();
    } else if (this.gameState === S_PLAYING && this.S.pauseButton && rectContains(this.pauseButtonRect, x, y)) {
      this.pauseGame();
      this.feel('pause');
    } else {
      this.handleGameplayTap();
    }

    this.applyButtonTargets();
    if (this.pressedButtonRect) this.feel('press');
  };

  P.applyButtonTargets = function () {
    var onHome = this.gameState === S_HOME, onPanel = this.gameState === S_PANEL, p = this.pressedButtonRect;
    this.playBtnTarget = (p === this.playButtonRect && onHome) ? 1 : 0;
    this.scoreBtnTarget = (p === this.scoreButtonRect) ? 1 : 0;
    this.rateBtnTarget = (p === this.rateButtonRect) ? 1 : 0;
    this.settingsBtnTarget = (p === this.settingsButtonRect && onHome) ? 1 : 0;
    this.okBtnTarget = (p === this.playButtonRect && onPanel) ? 1 : 0;
    this.gameOverSettingsBtnTarget = (p === this.settingsButtonRect && onPanel) ? 1 : 0;
    if (p === this.settingsButtonRect && (onHome || onPanel) && !this.settingsOpening && this.settingsSpinTarget % 360 === 0) {
      this.settingsSpinTarget = Math.max(this.settingsSpinTarget, this.settingsSpin) + C.SETTINGS_PRESS_TURN;
    }
  };

  P.onFingerUp = function (x, y) {
    var button = this.pressedButtonRect;
    if (button && rectContains(button, x, y)) {
      if (this.gameState === S_HOME || this.gameState === S_PANEL) this.feel('button');
      if (this.gameState === S_HOME) {
        this.playSound('swooshing');
        if (button === this.playButtonRect) {
          this.gameState = S_TRANSITION;
          this.isFadingOut = true;
        } else if (button === this.scoreButtonRect) {
          this.openBoard();
        } else if (button === this.rateButtonRect) {
          this.openRatePage();
        } else if (button === this.settingsButtonRect) {
          this.openSettingsSoon();
        }
      } else if (this.gameState === S_PANEL) {
        this.playSound('swooshing');
        if (button === this.playButtonRect) this.isRestarting = true;
        else if (button === this.scoreButtonRect) this.openBoard();
        else if (button === this.settingsButtonRect) this.openSettingsSoon();
      }
    }
    this.cancelButtonPress();
  };

  P.cancelButtonPress = function () {
    this.keyButtonCode = null;
    this.playBtnTarget = 0; this.scoreBtnTarget = 0; this.rateBtnTarget = 0; this.settingsBtnTarget = 0;
    this.okBtnTarget = 0; this.gameOverSettingsBtnTarget = 0;
    if (!this.settingsOpening && this.settingsSpinTarget % 360 !== 0) this.settingsSpinTarget = this.spinBase();
    this.pressedButtonRect = null;
  };

  P.openRatePage = function () {
    // Original: ACTION_VIEW on RATE_URL (the project page).
    try { window.open(C.RATE_URL, '_blank', 'noopener'); } catch (e) { /* popup blocked */ }
  };

  P.openBoard = function () { if (this.onOpenScores) this.onOpenScores(); };

  P.openSettingsSoon = function () {
    if (this.settingsOpening) return;
    this.settingsOpening = true;
    this.settingsSpinTarget = this.spinBase() + 360;
    var self = this;
    setTimeout(function () {
      // the gear keeps spinning in the original until the Activity covers it
      if (self.onOpenSettings) self.onOpenSettings();
    }, C.SETTINGS_OPEN_DELAY_MS);
  };

  /* Called when the settings overlay closes (== MainActivity.onResume -> GameView.resume()). */
  P.settingsClosed = function () {
    this.settingsOpening = false;
    this.cancelButtonPress();
    if (this.gameState === S_PANEL) {
      if (!this.returningHome) this.returnHoldSec = this.transitionAlpha > 0 ? 0 : 0.3; // RETURN_HOME_HOLD_SEC
      this.returningHome = true;
      this.isRestarting = true;
    } else {
      this.loadSettings();
      if (this.gameState === S_HOME) {
        this.resetGame();
        this.transitionAlpha = 0;
        this.isFadingOut = false;
      }
    }
  };

  /* ------------------------------------------------------------ audio + feel */
  P.playSound = function (name) {
    var s = this.S;
    if (!s.soundEnabled || !this.hostResumed) return;
    FB.Audio.play(name, Math.max(0, Math.min(100, s.soundVolume)) / 100);
  };

  /* Vibration stand-in for the Feel class (haptics): only where the browser supports it. */
  var VIBRATION = { flap: 15, crash: 60, life: 30, land: 15, best: [30, 50, 30], medal: [20, 40, 20], button: 8, press: 5, pause: 10, tick: 0, score: 10 };
  var HAPTIC_ON = { flap: true, score: false, crash: true, life: true, land: true, best: true, medal: true, button: true, press: true, pause: true, tick: false };
  P.feel = function (kind) {
    if (!this.S.hapticFeedback || !HAPTIC_ON[kind] || !VIBRATION[kind]) return;
    try { if (navigator.vibrate) navigator.vibrate(VIBRATION[kind]); } catch (e) { /* unsupported */ }
  };

  /* --------------------------------------------------------------- events */
  P.on = function (name, fn) { (this.listeners[name] = this.listeners[name] || []).push(fn); };
  P.emit = function (name, data) { (this.listeners[name] || []).forEach(function (fn) { fn(data); }); };

  /* --------------------------------------------------------------- frame loop */
  P.start = function () {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastFrameTime = 0;
    var self = this;
    this._raf = function (t) { self.frame(t); };
    requestAnimationFrame(this._raf);
  };

  P.stop = function () { this.isRunning = false; };

  P.frame = function (t) {
    if (!this.isRunning) return;
    requestAnimationFrame(this._raf);
    if (this.lastFrameTime === 0) { this.lastFrameTime = t; return; }
    var limit = this.S && this.S.frameLimit;
    if (limit > 0 && (t - this.lastFrameTime) < 1000 / limit - 2) return;   // frame-rate limiter
    var deltaTime = (t - this.lastFrameTime) / 1000;
    this.lastFrameTime = t;
    if (deltaTime <= 0) return;
    this.fpsFrames++;
    this.fpsTimer += deltaTime;
    if (this.fpsTimer >= C.FPS_REFRESH_SEC) {
      this.shownFps = Math.min(999, Math.round(this.fpsFrames / this.fpsTimer));
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }
    if (this.hasMouse) { this.cursorIdleSec += deltaTime; this.updateCursor(); }
    if (this.isReady) {
      this.step(Math.min(deltaTime, C.MAX_FRAME_DELTA_SEC));      // default path: variable step, clamped to 1/30 s
      this.draw();
    }
  };

  P.step = function (dt) {
    if (this.S.autopilot && this.gameState === S_PLAYING && !this.isPaused) this.autopilotTick(dt);
    this.update(dt);
  };

  /* Autopilot (Modes): flies through the gap centre of the next pipe. */
  P.autopilotTick = function (dt) {
    this.apCooldown = (this.apCooldown || 0) - dt;
    var target = null;
    for (var i = 0; i < this.pipes.length; i++) {          // pipes are not kept sorted: take the nearest one ahead
      var p = this.pipes[i];
      if (p.x + p.width > this.birdX - this.scale * 4 && (!target || p.x < target.x)) target = p;
    }
    var rise = this.flapVelocityPerSec * this.flapVelocityPerSec / (2 * Math.max(1e-6, this.gravityPerSec));
    var aim = (target ? target.getCurrentTopPipeY() + this.pipeGap / 2 : this.playAreaCenterY()) + rise * 0.3;
    if (this.birdVelocityY >= 0 && this.birdY > aim) this.flap();
  };

  /* Deterministic single step for tests / debugging (does not touch requestAnimationFrame). */
  P.advance = function (seconds, stepSec) {
    stepSec = stepSec || 1 / 120;
    var left = seconds;
    while (left > 1e-9) { var d = Math.min(stepSec, left); this.step(d); left -= d; }
  };

  FB.Game = Game;
})(window.FB);
