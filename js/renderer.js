/*
 * renderer.js
 * Port of GameView.onDraw()/drawFrame() and every draw*() method used by the default game:
 * background, pipes, ground, bird (+trail, ghost, hue), HUD score, get-ready, home menu,
 * game-over panel (count-up, medals, NEW label, sparkle), pause overlay, lives, FPS, hitboxes.
 *
 * Canvas notes: Paint.setFilterBitmap(false)/setAntiAlias(false) == imageSmoothingEnabled = false.
 * Axis-aligned bitmaps are drawn on whole pixels (a GPU nearest-neighbour fill rule gives the
 * same result as rounding the edges).
 */
(function (FB) {
  'use strict';

  var C = FB.C;
  var P = FB.Game.prototype;
  var R = FB.Game.rect;
  var S_HOME = 'HOME', S_TRANSITION = 'TRANSITION_TO_WAITING', S_WAITING = 'WAITING',
    S_PLAYING = 'PLAYING', S_GAME_OVER = 'GAME_OVER', S_PANEL = 'PANEL_SLIDING';

  /* ------------------------------------------------------------- primitives */
  /* canvas.drawBitmap(bitmap, null/src, destRect, paint) with whole-pixel edges */
  P.blit = function (bm, l, t, r, b, sx, sy, sw, sh) {
    var x0 = Math.round(l), y0 = Math.round(t), x1 = Math.round(r), y1 = Math.round(b);
    if (x1 <= x0 || y1 <= y0) return;
    if (sx === undefined) this.ctx.drawImage(bm, x0, y0, x1 - x0, y1 - y0);
    else this.ctx.drawImage(bm, sx, sy, sw, sh, x0, y0, x1 - x0, y1 - y0);
  };
  /* canvas.drawBitmap(bitmap, left, top, paint) */
  P.blitAt = function (bm, x, y) { this.ctx.drawImage(bm, Math.round(x), Math.round(y)); };

  /* ------------------------------------------------------------------- frame */
  P.draw = function () {
    var ctx = this.ctx, W = this.screenWidth, H = this.screenHeight;
    if (!this.isReady) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);

    var shaking = this.shakeTimer > 0;
    ctx.save();
    if (shaking) {
      var magnitude = this.currentShakeMagnitude * (this.shakeTimer / 0.5);
      ctx.translate((Math.random() - 0.5) * 2 * magnitude, (Math.random() - 0.5) * 2 * magnitude);
    }
    this.drawWorld(shaking);
    ctx.restore();

    this.drawHud();
    if (this.S.showFps) this.drawFps();
    if (this.isPaused) this.drawPauseOverlay();

    if (this.transitionAlpha > 0) {
      ctx.globalAlpha = Math.min(1, Math.trunc(this.transitionAlpha) / 255);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    if (this.flashAlpha > 0) {
      ctx.globalAlpha = Math.max(0, Math.min(255, Math.trunc(this.flashAlpha))) / 255;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  };

  P.drawWorld = function (shaking) {
    this.drawBackground();
    var pipesHidden = this.gameState === S_HOME || (this.gameState === S_TRANSITION && this.isFadingOut);
    if (!pipesHidden) this.drawPipes(shaking);
    this.drawGround();
    this.drawBirdTrail();
    this.drawBird();
    if (this.S.showHitboxes) this.drawHitboxes(!pipesHidden);
  };

  /* ------------------------------------------------------------- background */
  P.drawBackground = function () {
    var ctx = this.ctx, bm = this.bm;
    if (!this.S.dynamicDayNight) {
      this.drawBackgroundTiles(this.nightBackground ? bm.bgNight : bm.bgDay);
      return;
    }
    var nightAmount = (1 - Math.cos(this.dayNightCycleProgress * 2 * Math.PI)) / 2;
    var nightAlpha = Math.max(0, Math.min(255, Math.trunc(nightAmount * 255)));
    if (nightAlpha < 255) this.drawBackgroundTiles(bm.bgDay);
    if (nightAlpha === 255) {
      this.drawBackgroundTiles(bm.bgNight);
    } else if (nightAlpha > 0) {
      ctx.globalAlpha = nightAlpha / 255;
      this.drawBackgroundTiles(bm.bgNight);
      ctx.globalAlpha = 1;
    }
  };

  P.drawBackgroundTiles = function (bitmap) {
    var tileWidth = bitmap.width;
    var startX = this.backgroundX % tileWidth;
    if (startX > 0) startX -= tileWidth;
    for (var x = startX - tileWidth; x < this.screenWidth + tileWidth; x += tileWidth) this.blitAt(bitmap, x, 0);
  };

  /* ------------------------------------------------------------------ pipes */
  P.drawPipes = function (shaking) {
    var margin = shaking ? Math.abs(this.currentShakeMagnitude) * 3 : 0;
    var worldTop = -margin - 1;
    var groundTop = this.groundTopY();
    for (var i = 0; i < this.pipes.length; i++) {
      var pipe = this.pipes[i];
      var visualWidth = pipe.width * this.S.pipeWidth;
      var left = pipe.x - (visualWidth - pipe.width) / 2;
      var right = left + visualWidth;
      if (right < -margin || left > this.screenWidth + margin) continue;
      var topY = pipe.getTopPipeY();
      var bottomY = pipe.getBottomPipeY(this.pipeGap);
      var set = this.pipeBitmapsFor(pipe.colorIndex);
      this.drawPipePair(set, left, right, topY, bottomY, pipe.height, worldTop, groundTop);
    }
  };

  P.drawPipePair = function (set, left, right, topY, bottomY, height, worldTop, groundTop) {
    var bw = set.up.width, bh = set.up.height;
    this.blit(set.down, left, topY, right, topY + height);
    if (topY > worldTop) this.blit(set.down, left, worldTop, right, topY, 0, 0, bw, 1);                   // extend upwards
    this.blit(set.up, left, bottomY, right, bottomY + height);
    if (bottomY + height < groundTop) this.blit(set.up, left, bottomY + height, right, groundTop + 1, 0, bh - 1, bw, 1); // extend downwards
  };

  P.drawGround = function () {
    var gw = this.bm.ground.width, groundTop = this.groundTopY();
    var start = this.groundX % gw;
    if (start > 0) start -= gw;
    for (var x = start - gw; x < this.screenWidth + gw; x += gw) {
      this.blit(this.bm.ground, x, groundTop, x + gw, this.screenHeight);
    }
  };

  /* ------------------------------------------------------------------- bird */
  P.hueStepIndex = function (hue) {
    var index = Math.trunc(hue / 360 * C.HUE_FILTER_STEPS) % C.HUE_FILTER_STEPS;
    return index < 0 ? index + C.HUE_FILTER_STEPS : index;
  };

  /* Bird sprite for (color, frame) with the optional hue ColorFilter baked in (cached). */
  P.birdSprite = function (color, frame, hue) {
    var base = this.bm.birds[color][frame];
    if (hue === -1 || hue === undefined) return base;
    var index = this.hueStepIndex(hue);
    var key = index + ':' + color + ':' + frame;
    var hit = this.bm.hueCache[key];
    if (!hit) hit = this.bm.hueCache[key] = FB.Assets.hueRotate(base, index * (360 / C.HUE_FILTER_STEPS));
    return hit;
  };

  P.currentBirdHue = function () {
    if (this.S.rainbowBird) return this.rainbowHue;
    if (this.S.birdHue !== 0) return this.S.birdHue;
    return -1;
  };

  P.drawBirdBitmap = function (bitmap, x, y, rotation, alpha) {
    var ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(this.S.birdSize, this.S.birdSize);
    ctx.rotate(rotation * Math.PI / 180);
    ctx.translate(-bitmap.width / 2, -bitmap.height / 2);
    ctx.drawImage(bitmap, 0, 0);
    ctx.restore();
  };

  P.drawBird = function () {
    var alpha = this.S.ghostMode ? 128 : 255;
    if (this.invulnerableTimer > 0 && (Math.trunc(this.clock * 10)) % 2 === 0) alpha = Math.trunc(alpha * 2 / 5);
    var sprite = this.birdSprite(this.currentBirdColor, this.birdFrame, this.currentBirdHue());
    this.drawBirdBitmap(sprite, this.birdX, this.birdY, this.birdRotation, alpha / 255);
  };

  P.drawBirdTrail = function () {
    var count = this.trail.length;
    if (!this.S.birdTrail || count === 0) return;
    for (var i = 0; i < count; i++) {
      var p = this.trail[i];
      var progress = i / count;
      var sprite = this.birdSprite(p.colorIndex, p.frameIndex, p.hue);
      this.drawBirdBitmap(sprite, p.x, p.y, p.rotation, Math.trunc(progress * 100) / 255);
    }
  };

  P.drawHitboxes = function (withPipes) {
    var ctx = this.ctx, b = this.birdRect;
    ctx.strokeStyle = '#FF3B30';
    ctx.lineWidth = Math.max(2, this.scale * 0.5);
    ctx.strokeRect(b.left, b.top, b.right - b.left, b.bottom - b.top);
    if (!withPipes) return;
    var groundTop = this.groundTopY(), pw = this.S.pipeWidth;
    for (var i = 0; i < this.pipes.length; i++) {
      var pipe = this.pipes[i];
      var reach = pipe.width * Math.max(1, pw);
      if (pipe.x + reach < 0 || pipe.x - reach > this.screenWidth) continue;
      var rects = [pipe.getTopHeadRect(pw), pipe.getTopBodyRect(pw), pipe.getBottomHeadRect(this.pipeGap, pw), pipe.getBottomBodyRect(this.pipeGap, pw)];
      for (var k = 0; k < rects.length; k++) {
        var r = rects[k];
        var top = Math.max(r.top, -this.screenHeight), bottom = Math.min(r.bottom, groundTop);
        if (bottom > top) ctx.strokeRect(r.left, top, r.right - r.left, bottom - top);
      }
    }
  };

  /* -------------------------------------------------------------------- HUD */
  P.drawHud = function () {
    var ctx = this.ctx;
    switch (this.gameState) {
      case S_HOME:
        this.drawHomeScreen();
        break;
      case S_TRANSITION:
        if (this.isFadingOut) this.drawHomeScreen(); else this.drawGetReady(255);
        break;
      case S_WAITING:
        this.drawGetReady(255);
        break;
      case S_PLAYING:
        var scoreCenterY = this.systemBarTop + Math.trunc(this.getPlayableHeight() * 0.15);
        var readyLeft = 1 - (this.clock - this.roundStartClock) / C.READY_FADE_SEC;
        if (readyLeft > 0) this.drawGetReady(Math.round(255 * Math.min(1, readyLeft)));
        if (this.S.showScore) this.drawScoreWithImages(this.score, Math.trunc(this.screenWidth / 2), scoreCenterY, 1);
        this.drawLives(scoreCenterY + this.bm.numbers[0].height / 2 + 6 * this.scale);
        if (this.S.pauseButton && !this.isPaused) this.drawPauseButton();
        break;
      case S_GAME_OVER:
      case S_PANEL:
        if (this.darkenAlpha > 0) {
          ctx.globalAlpha = this.darkenAlpha / 255;
          ctx.fillStyle = '#000';
          ctx.fillRect(0, 0, this.screenWidth, this.screenHeight);
          ctx.globalAlpha = 1;
        }
        if (this.gameState === S_PANEL) this.drawGameOverScreen();
        break;
    }
  };

  P.drawLives = function (top) {
    if (this.livesLeft <= 0) return;
    var icon = this.bm.birds[this.currentBirdColor][1];
    var iw = icon.width * C.LIFE_ICON_SCALE, ih = icon.height * C.LIFE_ICON_SCALE;
    var gap = iw * 0.25;
    var x = (this.screenWidth - (this.livesLeft * iw + (this.livesLeft - 1) * gap)) / 2;
    for (var i = 0; i < this.livesLeft; i++) {
      this.blit(icon, x, top, x + iw, top + ih);
      x += iw + gap;
    }
  };

  P.drawPauseButton = function () {
    var ctx = this.ctx;
    var size = Math.max(1, Math.round(C.PAUSE_BUTTON_SIZE * this.scale));
    var right = Math.trunc(this.screenWidth - this.safeInsetRight - this.cornerMargin);
    var top = Math.trunc(this.systemBarTop + this.cornerMargin);
    R.set(this.pauseButtonRect, right - size, top, right, top + size);
    var r = this.pauseButtonRect;
    ctx.globalAlpha = 90 / 255;
    ctx.fillStyle = '#000';
    ctx.fillRect(r.left, r.top, size, size);
    var bar = size * 0.18, inset = size * 0.26;
    ctx.globalAlpha = 235 / 255;
    ctx.fillStyle = '#fff';
    ctx.fillRect(r.left + inset, top + inset, bar, size - 2 * inset);
    ctx.fillRect(r.right - inset - bar, top + inset, bar, size - 2 * inset);
    ctx.globalAlpha = 1;
  };

  P.drawPauseOverlay = function () {
    var ctx = this.ctx;
    var fade = 1 - (1 - this.pauseFade) * (1 - this.pauseFade);
    ctx.globalAlpha = Math.round(C.PAUSE_DIM_ALPHA * fade) / 255;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.screenWidth, this.screenHeight);

    var height = Math.min(this.screenWidth, this.screenHeight) * C.RESUME_BUTTON_SHARE * (0.85 + 0.15 * fade);
    var width = height * C.ATLAS_RESUME[2] / C.ATLAS_RESUME[3];
    var cx = this.screenWidth / 2, cy = this.playAreaCenterY();
    ctx.globalAlpha = Math.round(255 * fade) / 255;
    this.blit(this.u.buttonResume, cx - width / 2, cy - height / 2, cx + width / 2, cy + height / 2);
    ctx.globalAlpha = 1;
  };

  /* drawButton(): a pressed button slides down by `offset` while its bottom is clipped */
  P.drawButton = function (bitmap, l, t, r, b, offset) {
    if (offset > 0.5) {
      var scaleCorr = (b - t) / bitmap.height;
      var clipBottom = Math.trunc(offset / scaleCorr);
      if (clipBottom >= bitmap.height) clipBottom = bitmap.height - 1;
      if (clipBottom < 0) clipBottom = 0;
      this.blit(bitmap, l, t + offset, r, b, 0, 0, bitmap.width, bitmap.height - clipBottom);
    } else {
      this.blit(bitmap, l, t, r, b);
    }
  };

  P.layoutSettingsButton = function () {
    var bmp = this.bm.settingsButton;
    var x = this.screenWidth - this.safeInsetRight - bmp.width - this.cornerMargin;
    var y = this.systemBarTop + this.cornerMargin;
    R.set(this.settingsButtonRect, x, y, x + bmp.width, y + bmp.height);
  };

  P.drawFitted = function (bitmap, top) {
    var fit = this.fitToWidth(bitmap.width);
    var width = bitmap.width * fit;
    var left = (this.screenWidth - width) / 2;
    this.blit(bitmap, left, top, left + width, top + bitmap.height * fit);
  };

  P.drawSettingsGear = function (alpha, extraScale) {
    var ctx = this.ctx, r = this.settingsButtonRect, bmp = this.bm.settingsButton;
    var drawScale = this.settingsScale * extraScale;
    var turning = this.settingsSpin !== 0;
    var cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
    ctx.save();
    ctx.imageSmoothingEnabled = turning;
    ctx.globalAlpha = alpha / 255;
    ctx.translate(cx, cy);
    ctx.scale(drawScale, drawScale);
    if (turning) ctx.rotate(this.settingsSpin * Math.PI / 180);
    ctx.translate(-cx, -cy);
    ctx.drawImage(bmp, r.left, r.top);
    ctx.restore();
  };

  P.drawHomeScreen = function () {
    var bm = this.bm, scale = this.scale, W = this.screenWidth;
    var classic = this.classicMenu();
    var titleY = classic ? this.systemBarTop + C.MENU_TITLE_Y * scale : this.getPlayableHeight() * 0.22 + this.systemBarTop;
    this.drawFitted(bm.title, titleY);

    this.layoutSettingsButton();
    if (!this.S.hideSettingsIcon) this.drawSettingsGear(255, 1);

    var playW = bm.playButton.width, scoreW = bm.scoreButton.width;
    var scaleCorrection = this.fitToWidth(playW + scoreW + this.homeButtonGap);
    var newPlayWidth = playW * scaleCorrection, newPlayHeight = bm.playButton.height * scaleCorrection;
    var newScoreWidth = scoreW * scaleCorrection, newScoreHeight = bm.scoreButton.height * scaleCorrection;
    var newGap = this.homeButtonGap * scaleCorrection;
    var totalNewWidth = newPlayWidth + newScoreWidth + newGap;
    var playBtnX = (W - totalNewWidth) / 2;
    var scoreBtnX = playBtnX + newPlayWidth + newGap;
    var buttonsY = classic
      ? this.systemBarTop + C.MENU_BUTTONS_Y * scale
      : titleY + bm.title.height + this.getPlayableHeight() * 0.18;

    R.set(this.playButtonRect, playBtnX, buttonsY, playBtnX + newPlayWidth, buttonsY + newPlayHeight);
    R.set(this.scoreButtonRect, scoreBtnX, buttonsY, scoreBtnX + newScoreWidth, buttonsY + newScoreHeight);
    var pr = this.playButtonRect, sr = this.scoreButtonRect;
    var scaledPressOffsetY = this.pressOffsetY * scaleCorrection;
    this.drawButton(bm.playButton, pr.left, pr.top, pr.right, pr.bottom, this.playBtnProgress * scaledPressOffsetY);
    this.drawButton(bm.scoreButton, sr.left, sr.top, sr.right, sr.bottom, this.scoreBtnProgress * scaledPressOffsetY);

    if (classic) {
      var rateWidth = bm.rateButton.width * scaleCorrection, rateHeight = bm.rateButton.height * scaleCorrection;
      var rateX = (W - rateWidth) / 2, rateY = this.systemBarTop + C.MENU_RATE_Y * scale;
      R.set(this.rateButtonRect, rateX, rateY, rateX + rateWidth, rateY + rateHeight);
      var rr = this.rateButtonRect;
      this.drawButton(bm.rateButton, rr.left, rr.top, rr.right, rr.bottom, this.rateBtnProgress * scaledPressOffsetY);
    } else {
      R.empty(this.rateButtonRect);
    }

    var copyrightHeight = bm.copyright.height * this.fitToWidth(bm.copyright.width);
    this.drawFitted(bm.copyright, this.groundTopY() + (this.groundHeight - copyrightHeight) / 2);
  };

  /* ------------------------------------------------------------ game over */
  P.drawGameOverScreen = function () {
    var ctx = this.ctx, bm = this.bm, scale = this.scale, W = this.screenWidth;
    var sc = this.uiScaleCorrection;

    var goW = bm.gameOver.width * sc, goH = bm.gameOver.height * sc;
    var goX = (W - goW) / 2, goY = this.gameOverElementsY;
    this.blit(bm.gameOver, goX, goY, goX + goW, goY + goH);

    if (this.S.showStats && this.roundEndCause) {
      var cause = this.roundEndCause.toUpperCase();
      var line = cause + '  -  ' + this.roundFlaps + (this.roundFlaps === 1 ? ' FLAP' : ' FLAPS') + '  -  ' + (this.roundSeconds || 0).toFixed(1) + ' S';
      var fs = Math.max(8, Math.round(11 * scale * sc));
      ctx.save();
      ctx.font = fs + 'px FlappyFont, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      var ty = Math.max(fs + 2, goY - 8 * scale);
      ctx.fillStyle = '#543847'; ctx.fillText(line, W / 2 + 1, ty + 1);
      ctx.fillStyle = '#fff'; ctx.fillText(line, W / 2, ty);
      ctx.restore();
    }

    var panelW = bm.scorePanel.width * sc, panelH = bm.scorePanel.height * sc;
    var gap = (20 * scale) * sc;
    var panelX = (W - panelW) / 2, panelY = goY + goH + gap;
    this.blit(bm.scorePanel, panelX, panelY, panelX + panelW, panelY + panelH);

    var panelRightEdge = panelX + panelW - (22 * scale * sc);
    var scoreY = panelY + (C.SCORE_PANEL_CURRENT_SCORE_Y_OFFSET * scale * sc);
    var highScoreY = panelY + (C.SCORE_PANEL_HIGH_SCORE_Y_OFFSET * scale * sc);
    this.drawPanelDigits(this.displayedScore, panelRightEdge, scoreY, sc);
    var countUpFinished = this.displayedScore === this.score;
    var shownBest = this.isNewBest && !countUpFinished ? this.previousBest : this.highScore;
    this.drawPanelDigits(shownBest, panelRightEdge, highScoreY, sc);

    if (this.isNewBest && countUpFinished && bm.newLabel) {
      var labelX = panelX + C.SCORE_PANEL_NEW_X_OFFSET * scale * sc;
      var labelY = panelY + C.SCORE_PANEL_NEW_Y_OFFSET * scale * sc;
      this.blit(bm.newLabel, labelX, labelY, labelX + bm.newLabel.width * sc, labelY + bm.newLabel.height * sc);
    }

    if (this.currentMedal !== C.MEDAL_NONE && countUpFinished) {
      var medal = bm.medals[this.currentMedal];
      var mW = medal.width * sc, mH = medal.height * sc;
      var mX = panelX + (C.SCORE_PANEL_MEDAL_X_OFFSET * scale * sc);
      var mY = panelY + (C.SCORE_PANEL_MEDAL_Y_OFFSET * scale * sc);
      if (this.currentMedal === C.MEDAL_PLATINUM) { mX += C.PLATINUM_OFFSET_X * scale * sc; mY += C.PLATINUM_OFFSET_Y * scale * sc; }
      else if (this.currentMedal === C.MEDAL_GOLD) { mX += C.GOLD_OFFSET_X * scale * sc; mY += C.GOLD_OFFSET_Y * scale * sc; }
      this.blit(medal, mX, mY, mX + mW, mY + mH);

      if (this.isSparkleAnimating) {
        var shineSize = 30 * scale * sc * this.sparkleScaleCurrent;
        var cx = mX + (mW * this.sparkleXOffset), cy = mY + (mH * this.sparkleYOffset);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.translate(cx, cy);
        ctx.rotate(this.sparkleTimer * 100 * Math.PI / 180);
        ctx.translate(-cx, -cy);
        ctx.drawImage(this.sparkleBitmap(), cx - shineSize / 2, cy - shineSize / 2, shineSize, shineSize);
        ctx.restore();
      }
    }

    if (countUpFinished) {
      var pbW = bm.playButton.width * sc, pbH = bm.playButton.height * sc;
      var btnX = (W - pbW) / 2;
      var btnY = panelY + panelH + (15 * scale * sc);
      if (this.S.classicMenu) {
        var sbW = bm.scoreButton.width * sc, sbH = bm.scoreButton.height * sc;
        var buttonGap = Math.min(this.homeButtonGap * sc, Math.max(0, this.uiAvailableWidth - pbW - sbW));
        btnX = (W - pbW - sbW - buttonGap) / 2;
        var scoreX = btnX + pbW + buttonGap;
        R.set(this.scoreButtonRect, scoreX, btnY, scoreX + sbW, btnY + sbH);
        var s = this.scoreButtonRect;
        this.drawButton(bm.scoreButton, s.left, s.top, s.right, s.bottom, this.scoreBtnProgress * (this.pressOffsetY * sc));
      } else {
        R.empty(this.scoreButtonRect);
      }
      R.set(this.playButtonRect, btnX, btnY, btnX + pbW, btnY + pbH);
      var p = this.playButtonRect;
      this.drawButton(bm.playButton, p.left, p.top, p.right, p.bottom, this.okBtnProgress * (this.pressOffsetY * sc));
    }

    if (this.gameOverSettingsAnimProgress > 0) {
      this.layoutSettingsButton();
      if (!this.S.hideSettingsIcon) {
        var popScale = Math.sin(this.gameOverSettingsAnimProgress * Math.PI / 2);
        this.drawSettingsGear(Math.trunc(255 * this.gameOverSettingsAnimProgress), popScale);
      }
    }
  };

  P.splitDigits = function (number) {
    var remaining = Math.max(0, number), count = 0, buf = this._digits || (this._digits = new Array(12));
    do { buf[count++] = remaining % 10; remaining = Math.trunc(remaining / 10); } while (remaining > 0);
    return count;
  };

  P.drawScoreWithImages = function (number, x, y, alpha) {
    var ctx = this.ctx, nums = this.bm.numbers;
    var count = this.splitDigits(number), buf = this._digits;
    var overlap = Math.round(C.SCORE_DIGIT_OVERLAP * this.scale);
    var totalWidth = 0;
    for (var i = 0; i < count; i++) totalWidth += nums[buf[i]].width;
    totalWidth -= overlap * (count - 1);
    var currentX = Math.round(x - (totalWidth / 2));
    ctx.globalAlpha = alpha;
    for (var j = count - 1; j >= 0; j--) {
      var d = nums[buf[j]];
      this.blitAt(d, currentX, y - d.height / 2);
      currentX += d.width - overlap;
    }
    ctx.globalAlpha = 1;
  };

  P.drawPanelDigits = function (number, rightX, bottomY, sc) {
    var set = this.bm.panelNumbers;
    if (!set[0]) { this.drawDigitsRightAligned(number, rightX, bottomY, this.bm.smallNumbers, sc, null); return; }
    var count = this.splitDigits(number), buf = this._digits;
    var gap = C.PANEL_DIGIT_GAP * this.scale * sc;
    var currentX = rightX;
    for (var i = 0; i < count; i++) {
      var d = set[buf[i]];
      var dw = d.width * sc, dh = d.height * sc;
      currentX -= dw;
      this.blit(d, currentX, bottomY - dh, currentX + dw, bottomY);
      currentX -= gap;
    }
  };

  P.drawDigitsRightAligned = function (number, rightX, y, numberSet, sc, tint) {
    var count = this.splitDigits(number), buf = this._digits;
    var currentX = rightX;
    for (var i = 0; i < count; i++) {
      var d = tint ? this.tintedDigit(numberSet, buf[i], tint) : numberSet[buf[i]];
      var dw = d.width * sc, dh = d.height * sc;
      currentX -= dw;
      this.blit(d, currentX, y - dh, currentX + dw, y);
    }
  };

  P.tintedDigit = function (set, digit, color) {
    var key = 'fps:' + color + ':' + digit + ':' + set[digit].width;
    var cache = this.bm.hueCache;
    if (cache[key]) return cache[key];
    var src = set[digit], c = FB.Assets.makeCanvas(src.width, src.height), x = c.getContext('2d');
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    return (cache[key] = c);
  };

  P.drawFps = function () {
    var small = this.bm.smallNumbers;
    var digitHeight = small[0].height * C.FPS_DIGIT_SCALE, digitWidth = small[0].width * C.FPS_DIGIT_SCALE;
    var right = this.safeInsetLeft + this.cornerMargin + digitWidth * 3;
    var bottom = this.systemBarTop + this.cornerMargin + digitHeight;
    var target = 60;
    var color = this.shownFps >= target * C.FPS_GOOD_SHARE ? C.FPS_COLOR_GOOD : this.shownFps >= target * C.FPS_OK_SHARE ? C.FPS_COLOR_OK : C.FPS_COLOR_BAD;
    this.drawDigitsRightAligned(this.shownFps, right, bottom, small, C.FPS_DIGIT_SCALE, color);
  };

  /* --------------------------------------------------------------- get ready */
  P.drawGetReady = function (alpha) {
    if (alpha <= 0) return;
    var ctx = this.ctx, bm = this.bm, s = this.S;
    var a = alpha / 255;
    var scoreCenterY = this.systemBarTop + Math.trunc(this.getPlayableHeight() * 0.15);
    var scoreBottom = scoreCenterY + bm.numbers[0].height / 2;
    var sc = this.fitToWidth(bm.getReady.width);
    var width = bm.getReady.width * sc, height = bm.getReady.height * sc;
    var left = (this.screenWidth - width) / 2;
    var top = (this.systemBarTop + (this.groundTopY() - this.systemBarTop) / 2) - height / 2 - Math.trunc(this.getPlayableHeight() * 0.15) * sc;
    var guide = false;
    var tutorialLeft = 0, tutorialTop = 0, tutorialWidth = 0, tutorialHeight = 0;
    if (bm.tutorial) {
      var fit = this.fitToWidth(bm.tutorial.width);
      tutorialWidth = bm.tutorial.width * fit;
      tutorialHeight = bm.tutorial.height * fit;
      tutorialLeft = Math.round((this.screenWidth - tutorialWidth) / 2);
      tutorialTop = Math.round(this.waitingBirdAnchorY() - C.TUTORIAL_ABOVE_BIRD * this.scale * fit);
      guide = tutorialTop >= scoreBottom && tutorialTop + tutorialHeight <= this.groundTopY();
    }
    if (guide) {
      var room = tutorialTop - scoreBottom - height;
      top = room >= 0 ? scoreBottom + room * C.READY_SPACE_ABOVE : tutorialTop - height;
      top = Math.max(top, scoreBottom);
    } else {
      top = Math.max(top, scoreBottom);
    }
    top = Math.round(top);
    ctx.globalAlpha = a;
    if (s.showGetReady) this.blit(bm.getReady, left, top, left + width, top + height);
    if (guide && s.showTapGuide) this.blit(bm.tutorial, tutorialLeft, tutorialTop, tutorialLeft + tutorialWidth, tutorialTop + tutorialHeight);
    ctx.globalAlpha = 1;
    if (this.gameState !== S_PLAYING && s.showScore) this.drawScoreWithImages(0, Math.trunc(this.screenWidth / 2), scoreCenterY, a);
  };

  /* ------------------------------------------------------- sparkle bitmap */
  /* createSparkleBitmap(): 64x64 white soft dot + cross (BlurMaskFilter approximated with a radial gradient). */
  P.sparkleBitmap = function () {
    if (this._sparkle) return this._sparkle;
    var size = 64, c = FB.Assets.makeCanvas(size, size), x = c.getContext('2d');
    var g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 6 + size / 4);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(size / 2, size / 2, size / 6 + size / 4, 0, Math.PI * 2); x.fill();
    var half = size / 2.5, thick = size / 12;
    x.fillStyle = '#fff';
    x.fillRect(size / 2 - half, size / 2 - thick / 2, half * 2, thick);
    x.fillRect(size / 2 - thick / 2, size / 2 - half, thick, half * 2);
    return (this._sparkle = c);
  };
})(window.FB);
