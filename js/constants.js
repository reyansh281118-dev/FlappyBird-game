/*
 * constants.js
 * Every constant below is copied from the Android source:
 *   - GameView (MainActivity.java)            -> FB.C
 *   - SettingsActivity.DEFAULT_*              -> FB.DEFAULTS
 *   - SettingsActivity PIPE_TINTS/PIPE_COLORS -> FB.PIPE_TINTS
 * Units are those of the original: "per frame" values are for a 120 fps frame,
 * and everything that is a length is multiplied by `scale` (screen height / 512).
 */
window.FB = window.FB || {};

(function (FB) {
  'use strict';

  FB.C = {
    TARGET_FPS: 120.0,
    MAX_FRAME_DELTA_SEC: 1.0 / 30.0,

    GRAVITY_PER_FRAME: 0.10,
    FLAP_VELOCITY_PER_FRAME: -3.2,
    PIPE_SPEED_PER_FRAME: 1.1,
    ROTATION_DELAY_VELOCITY_PER_FRAME: 2.7,
    JETPACK_THRUST_FACTOR: 1.3,
    ROTATION_UP_SPEED_PER_SEC: 6.0 * 120.0,
    ROTATION_DOWN_SPEED_PER_SEC: 2.5 * 120.0,
    DEATH_ROTATION_SPEED_PER_SEC: 2.8 * 120.0,
    BIRD_HITBOX_PADDING_X: 0.10,
    BIRD_HITBOX_PADDING_Y: 0.10,
    BIRD_BOB_AMPLITUDE: 6,
    BIRD_BOB_SPEED: 5.0,
    CEILING_OVERSHOOT: 0.8,

    PIPE_GAP_BIRD_HEIGHT_MULTIPLIER: 2.2,
    UNSCALED_BIRD_HEIGHT_FOR_GAP: 48,
    PIPE_SPACING_FACTOR: 0.68,
    PIPE_SPAWN_DELAY_SECONDS: 1.5,
    FIRST_PIPE_REFERENCE_DISTANCE: 2 / 3,
    MIN_PIPE_COUNT: 5,
    MAX_PIPE_COUNT: 64,
    PIPE_MOVE_RANGE_PERCENT: 0.08,
    PIPE_MOVE_SPEED_TIER_1: 0.03,
    PIPE_MOVE_SPEED_TIER_2: 0.06,
    PIPE_MOVE_RAMP_PER_FRAME: 0.15,
    PIPE_MOVE_DURATION_SEC: 30,
    PIPE_STOP_DECAY_PER_FRAME: 0.9,
    PIPE_WAVE_LENGTH: 500,

    UI_MARGIN_HORIZONTAL_PERCENT: 0.025,
    HOME_BUTTON_GAP_PERCENT: 0.05,
    SETTINGS_BUTTON_SCALE_MULTIPLIER: 0.75,
    SCORE_PANEL_NUMBER_SCALE_MULTIPLIER: 0.6,
    SCORE_DIGIT_OVERLAP: 4,
    PANEL_DIGIT_GAP: 2,
    ATLAS_PANEL_DIGITS: [
      [274, 612, 14, 20], [278, 954, 10, 20], [274, 978, 14, 20], [262, 1002, 14, 20], [1004, 0, 14, 20],
      [1004, 24, 14, 20], [1010, 52, 14, 20], [1010, 84, 14, 20], [586, 484, 14, 20], [622, 412, 14, 20]],
    ATLAS_TUTORIAL: [584, 182, 114, 98],
    TUTORIAL_ABOVE_BIRD: 22,
    READY_FADE_SEC: 0.25,
    READY_SPACE_ABOVE: 0.58,
    SCORE_PANEL_CURRENT_SCORE_Y_OFFSET: 55,
    SCORE_PANEL_HIGH_SCORE_Y_OFFSET: 98,
    SCORE_PANEL_MEDAL_X_OFFSET: 32,
    SCORE_PANEL_MEDAL_Y_OFFSET: 43,
    SCORE_PANEL_NEW_X_OFFSET: 142,
    SCORE_PANEL_NEW_Y_OFFSET: 60,
    MENU_TITLE_Y: 150,
    MENU_BIRD_Y: 228,
    MENU_RATE_Y: 270,
    MENU_BUTTONS_Y: 340,
    ATLAS_RATE: [924, 0, 74, 48],
    ATLAS_RESUME: [668, 284, 26, 28],
    RESUME_BUTTON_SHARE: 0.13,
    PAUSE_FADE_SEC: 0.16,
    PAUSE_DIM_ALPHA: 120,
    ATLAS_NEW: [224, 1002, 32, 14],
    RATE_URL: 'https://github.com/FlappyRecreator/FlappyB64bitAndroid',
    FPS_COLOR_GOOD: '#5BE35B',
    FPS_COLOR_OK: '#FFD23F',
    FPS_COLOR_BAD: '#FF5A4F',
    FPS_GOOD_SHARE: 0.9,
    FPS_OK_SHARE: 0.6,
    CURSOR_HIDE_DELAY_SEC: 1.2,
    PLATINUM_OFFSET_X: -1.0,
    PLATINUM_OFFSET_Y: 1.0,
    GOLD_OFFSET_X: -1.0,
    GOLD_OFFSET_Y: 1.0,
    MIN_PLAYABLE_HEIGHT_PX: 48,

    BUTTON_PRESS_SPEED: 25,
    SETTINGS_PRESSED_SCALE: 0.86,
    SETTINGS_PRESS_TURN: 60,
    SETTINGS_OPEN_DELAY_MS: 140,
    TRANSITION_FADE_SPEED_PER_SEC: 800.0,
    FLASH_DECAY_PER_SEC: 1500,
    CRASH_FLASH_COLORS: ['#FFFFFF', '#FF3B30', '#FFD23F', '#000000'],
    SQUARE_HITBOX_SIZE: 20,
    FPS_REFRESH_SEC: 0.5,
    FPS_DIGIT_SCALE: 0.8,
    MIN_DAY_NIGHT_SEC: 5,
    FLAP_ANIMATION_TIMEOUT_SEC: 0.480,
    WING_FRAME_SEC_PLAYING: 0.075,
    WING_FRAME_SEC_IDLE: 0.150,
    PANEL_SLIDE_DELAY_SEC: 0.100,
    GAME_OVER_MAX_FALL_SEC: 4.0,
    PANEL_SLIDE_EASING_BASE: 0.95,
    GAMEOVER_ICON_SLIDE_DELAY_SEC: 0.025,
    SCORE_TICK_SEC_FAST: 0.008,
    SCORE_TICK_SEC_SLOW: 0.045,
    SPARKLE_DURATION: 0.6,
    SPARKLE_INTERVAL: 2.0,

    CLASSIC_TILT_KICK_PER_SEC: -600,
    CLASSIC_TILT_PULL_PER_SEC2: 1440,

    REFERENCE_SCALE: 4.5,
    MAX_TRAIL_PARTICLES: 15,
    HUE_FILTER_STEPS: 120,
    MAX_EXTRA_LIVES: 9,
    INVULNERABLE_SEC: 2.0,
    LIFE_ICON_SCALE: 0.6,
    PAUSE_BUTTON_SIZE: 22,

    MEDAL_NONE: -1, MEDAL_PLATINUM: 0, MEDAL_GOLD: 1, MEDAL_SILVER: 2, MEDAL_BRONZE: 3,

    // SettingsActivity enums
    SCORE_POINT_END: 0, SCORE_POINT_MIDDLE: 1, SCORE_POINT_START: 2, SCORE_POINT_CLASSIC: 3,
    TILT_STYLE_SMOOTH: 0, TILT_STYLE_CLASSIC: 1,
    HITBOX_SHAPE_BIRD: 0, HITBOX_SHAPE_SQUARE: 1,
    GAP_PLACEMENT_EVEN: 0, GAP_PLACEMENT_CLASSIC: 1,
    FLASH_FADE_EVEN: 0, FLASH_FADE_SHARP: 1,
    PIPE_COLOR_COUNT: 15,
    CLASSIC_PIPE_COLOR_COUNT: 9,
    DEFAULT_BIRD_POSITION: 33,
    DEFAULT_START_HEIGHT: 50,

    // Pipe.java
    PIPE_UNSCALED_HEAD_WIDTH: 52,
    PIPE_UNSCALED_HEAD_HEIGHT: 24,
    PIPE_UNSCALED_BODY_WIDTH: 48,
    PIPE_CLASSIC_GAP_BOTTOM_CENTER: 270,
    PIPE_CLASSIC_GAP_BOTTOM_SPREAD: 180,
    PIPE_BASE_MARGIN_PERCENT: 0.08,
    PIPE_FAR_OFF_SCREEN: 20000,

    GEARS_SPLASH_MS: 1000 // GearslogoActivity postDelayed(..., 1000)
  };

  /* SettingsActivity.DEFAULT_* (only the settings the port implements; see README). */
  FB.DEFAULTS = {
    birdColor: -1,            // DEFAULT_BIRD_COLOR  (-1 = random each round)
    background: -1,           // DEFAULT_BACKGROUND  (-1 = random day/night)
    soundEnabled: true, juice: true, clips: true, ghost: true, rival: false, abilityButton: true, gamepad: true, botLevel: 2, botVision: true, botAutoRestart: true, musicEnabled: true, musicVolume: 40,
    wingAnimation: true,
    pipeColor: 0,
    hideSettingsIcon: false,
    showTapGuide: true,
    showGetReady: true,
    showScore: true,
    classicMenu: true,
    gameOverOpacity: 5,
    gameSpeed: 1.0,
    gravity: 1.0,
    jumpStrength: 1.0,
    birdHangDelay: 1.0,
    pipeGap: 1.0,
    pipeSpacing: 1.0,
    birdHitbox: 1.0,
    pipeVariation: 1.0,
    scoreMultiplier: 1,
    movingPipes: true,
    pipeMoveTier1: 2000,
    pipeMoveTier2: 3000,
    noClip: false,
    godFall: true,
    godFallSeconds: 2.0,
    hapticFeedback: true,
    birdTrail: false,
    ghostMode: false,
    pipeSpeedVariation: 0.0,
    birdSize: 1.0,
    pipeWidth: 1.0,
    bgScrollSpeed: 0.5,
    groundScrollSpeed: 1.0,
    randomPipeColors: false,
    dynamicDayNight: false,
    dayNightSeconds: 120,
    screenShake: false,
    screenShakeStrength: 1.0,
    rainbowBird: false,
    extraLives: 0,
    pauseButton: true,       // web port: on by default (Android default is off)
    autopilot: false,
    // --- web port extras (js/extras.js) ---
    displayFilter: 0, brightness: 1, contrast: 1, saturation: 1, colorShift: 0, scanlines: false, vignette: false,
    hudScale: 1, hudOpacity: 1, showProgress: false, scorePopups: false, showFlaps: false, showTimer: false, gapGuide: false,
    autoRestart: false, autoRestartDelay: 1, practiceMode: false, milestoneFlash: false, milestoneEvery: 10,
    hardMode: false, worldMode: 'classic', hardScoreStyle: 0,
    skin: 0, envTime: 0, weather: 0, weatherAmount: 1, weatherWind: 0, backdrop: 0, backdropStrength: 50,
    wind: 0, windSpeed: 1, fullscreenOnStart: false,
    // --- web port extras, batch 2 ---
    blur: 0, tintColor: 0, tintStrength: 0.25, fog: 0, spotlight: false, spotlightRadius: 1.5, flashOnScore: false,
    showBest: false, showSessionBest: false, showSessionRounds: false, showFlapRate: false, showClock: false, showAltitude: false, showVelocity: false,
    scoreOffset: 0, readoutColor: 0, readoutSize: 1, hudAlign: 0, gapGuideColor: 0, gapGuideStyle: 0, progressColor: 0, progressWidth: 1,
    popupColor: 0, milestoneColor: 0, milestoneSound: true,
    roundTimeLimit: 0, scoreGoal: 0, invincibleStart: 0, bonusEvery: 0, bonusPoints: 5, deathSlowMo: false,
    timeScale: 1, tempoWobble: 0, flapCooldown: 0, holdFlap: false, holdFlapRate: 4, hapticScale: 1, hapticOnScore: false,
    soundPitch: 1, sfxWing: true, sfxPoint: true, sfxHit: true, sfxDie: true, sfxSwoosh: true,
    tabTitleScore: false, confirmLeave: false, keepAwake: false, speakScore: false, settingsZoom: 1, reduceMotion: false,
    renderQuality: 0,        // 0 Balanced (1.5x, default), 1 Sharp (3x), 2 Good (2x), 3 Fast (1x)
    frameLimit: 0,           // 0 = unlimited (follows the screen)
    showStats: true,         // web port: round summary when you die
    autoPause: true,
    speedRamp: 0,
    gapShrink: 0,
    birdHue: 0,
    medalBronze: 10,
    medalSilver: 20,
    medalGold: 30,
    medalPlatinum: 40,
    crashFlash: true,
    crashFlashColor: 0,
    crashFlashStrength: 100,
    crashFlashLengthMs: 170,
    maxFallSpeed: 0.0,
    ceiling: true,
    birdTilt: true,
    maxTiltUp: 25,
    maxTiltDown: 90,
    tiltSpeed: 1.0,
    scorePoint: 0,
    tiltStyle: 0,
    flapLimit: false,
    hitboxShape: 0,
    gapPlacement: 0,
    crashFlashFade: 0,
    crashGravity: 1.5,
    birdPosition: 33,
    startHeight: 50,
    wingSpeed: 1.0,
    soundVolume: 100,
    showHitboxes: false,
    showFps: false,
    rampTopSpeed: 3.0,
    rampMinGap: 55,
    keyboard: true,
    rightClickPauses: true,
    hideCursor: true,
    followbot: false, followbotSmooth: 1, followbotHud: true, followbotRange: 1,
    mirror: false, upsideDown: false, pipeFade: false, pipeFadeDistance: 45,
    replayRecord: true, replayCrashCam: false, replayKeep: 100, replayMb: 50, replaySpeed: 1
  };

  FB.PIPE_COLOR_NAMES = ['Green', 'Red', 'Blue', 'Yellow', 'White', 'Pink', 'Black', 'Purple', 'Orange',
    'Teal', 'Sky', 'Mint', 'Brown', 'Navy', 'Wine'];

  var OUT = 0x543847;
  /* [light, dark, outline] - null for the untinted green pipe. */
  FB.PIPE_TINTS = [
    null,
    [0xFF9C8A, 0xA8262A, OUT], [0xA8D4FF, 0x2A55B0, OUT], [0xFFF6A0, 0xC09A1C, OUT],
    [0xF4F6F2, 0xA4ACB4, OUT], [0xFFC4F0, 0xC24FA6, OUT], [0x7A7E86, 0x1F2126, 0x101114],
    [0xD9B0FF, 0x5E2A9E, OUT], [0xFFD08A, 0xC2561A, OUT], [0x9FF2E2, 0x1E8A80, OUT],
    [0xD2F2FF, 0x4FA3D9, OUT], [0xD8FFE8, 0x3DAE7A, OUT], [0xE8C59A, 0x7A4A28, 0x3A2418],
    [0x8FA4E8, 0x1B2462, 0x121530], [0xE48A9E, 0x6B1530, 0x3A0E1C]
  ];
  FB.PIPE_OUTLINE = OUT;

  /* Java uses 32-bit float arithmetic and truncating int casts. */
  FB.itrunc = function (v) { return Math.trunc(v); };
  FB.clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
})(window.FB);
