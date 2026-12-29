/*
 * pipe.js
 * Port of class Pipe (MainActivity.java) including Pipe.Kit and the four collision rectangles
 * (head/body, top/bottom). Rectangles are {left, top, right, bottom} integers produced with
 * truncating casts, exactly like android.graphics.Rect.set((int)..).
 */
(function (FB) {
  'use strict';

  var C = FB.C;

  /* Small seedable PRNG standing in for java.util.Random (seeds are random in the original too). */
  function Random(seed) { this.setSeed(seed === undefined ? (Math.random() * 4294967296) >>> 0 : seed); }
  Random.prototype.setSeed = function (seed) { this.s = (seed >>> 0) || 0x9E3779B9; };
  Random.prototype.nextFloat = function () {          // mulberry32
    var t = (this.s += 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Random.prototype.nextInt = function (bound) { return Math.floor(this.nextFloat() * bound); };
  Random.prototype.nextBoolean = function () { return this.nextFloat() < 0.5; };
  FB.Random = Random;

  function Kit() {
    this.random = new Random();
    this.headWidth = 0; this.headHeight = 0; this.bodyWidth = 0; this.bodyOffsetX = 0;
  }
  Kit.prototype.size = function (scale) {
    this.headWidth = C.PIPE_UNSCALED_HEAD_WIDTH * scale;
    this.headHeight = C.PIPE_UNSCALED_HEAD_HEIGHT * scale;
    this.bodyWidth = C.PIPE_UNSCALED_BODY_WIDTH * scale;
    this.bodyOffsetX = (this.headWidth - this.bodyWidth) / 2.0;
  };

  function rect() { return { left: 0, top: 0, right: 0, bottom: 0 }; }
  function setRect(r, l, t, rr, b) { r.left = Math.trunc(l); r.top = Math.trunc(t); r.right = Math.trunc(rr); r.bottom = Math.trunc(b); return r; }

  function Pipe(kit, x, width, height) {
    this.kit = kit;
    this.x = x;
    this.colorIndex = 0;
    this.topPipeY = 0;
    this.isScored = false;
    this.width = width;
    this.height = height;
    this.isGolden = false;
    this.currentYOffset = 0;
    this.topHeadRect = rect(); this.topBodyRect = rect();
    this.bottomHeadRect = rect(); this.bottomBodyRect = rect();
  }

  Pipe.prototype.resetHeight = function (pipeGap, playAreaHeight, topOffset, variationMultiplier) {
    var effectiveVariation = Math.max(0.001, variationMultiplier);
    var marginPercent = Math.max(0.0, Math.min(0.49, C.PIPE_BASE_MARGIN_PERCENT / effectiveVariation));
    var margin = Math.trunc(playAreaHeight * marginPercent);
    var availableRange = playAreaHeight - (2 * margin) - pipeGap;
    if (availableRange <= 0) {
      this.topPipeY = Math.trunc(playAreaHeight / 2) + topOffset - Math.trunc(pipeGap / 2);
    } else {
      this.topPipeY = this.kit.random.nextInt(availableRange) + margin + topOffset;
    }
    this.currentYOffset = 0;
  };

  Pipe.prototype.resetHeightClassic = function (pipeGap, playAreaHeight, topOffset, variationMultiplier, scale) {
    var spread = C.PIPE_CLASSIC_GAP_BOTTOM_SPREAD * Math.max(0, variationMultiplier);
    var bottom = (C.PIPE_CLASSIC_GAP_BOTTOM_CENTER + (this.kit.random.nextFloat() - 0.5) * spread) * scale;
    var lowest = playAreaHeight - pipeGap;
    var top = Math.round(bottom) - pipeGap;
    this.topPipeY = (lowest <= 0 ? Math.trunc(lowest / 2) : Math.max(0, Math.min(lowest, top))) + topOffset;
    this.currentYOffset = 0;
  };

  Pipe.prototype.rescale = function (ratio, previousTop, newTop, previousAnchorX, newAnchorX, newWidth, newHeight) {
    this.x = newAnchorX + (this.x - previousAnchorX) * ratio;
    this.topPipeY = newTop + Math.round((this.topPipeY - previousTop) * ratio);
    this.currentYOffset *= ratio;
    this.width = newWidth;
    this.height = newHeight;
  };

  Pipe.prototype.updateAnimation = function (isMoving, animationCounter, moveRange, isStopping, stopDecay, waveLength) {
    if (isStopping) {
      this.currentYOffset *= stopDecay;
      if (Math.abs(this.currentYOffset) < 0.1) this.currentYOffset = 0;
    } else if (isMoving) {
      var phaseShift = (this.x / waveLength) * Math.PI;
      this.currentYOffset = Math.sin(animationCounter + phaseShift) * moveRange;
    } else {
      this.currentYOffset = 0;
    }
  };

  Pipe.prototype.isAtRest = function () { return this.currentYOffset === 0; };
  Pipe.prototype.getCurrentTopPipeY = function () { return this.topPipeY + this.currentYOffset; };
  Pipe.prototype.getTopPipeY = function () { return this.getCurrentTopPipeY() - this.height; };
  Pipe.prototype.getBottomPipeY = function (pipeGap) { return this.getCurrentTopPipeY() + pipeGap; };

  Pipe.prototype.getTopHeadRect = function (widthMultiplier) {
    var top = this.getCurrentTopPipeY() - this.kit.headHeight;
    var bottom = this.getCurrentTopPipeY();
    var visualWidth = this.width * widthMultiplier;
    var xPos = this.x + (this.width - visualWidth) / 2.0;
    return setRect(this.topHeadRect, xPos, top, xPos + visualWidth, bottom);
  };

  Pipe.prototype.getTopBodyRect = function (widthMultiplier) {
    var bottom = this.getCurrentTopPipeY() - this.kit.headHeight;
    var visualWidth = this.kit.bodyWidth * widthMultiplier;
    var xPos = this.x + this.kit.bodyOffsetX + (this.kit.bodyWidth - visualWidth) / 2.0;
    return setRect(this.topBodyRect, xPos, -C.PIPE_FAR_OFF_SCREEN, xPos + visualWidth, bottom);
  };

  Pipe.prototype.getBottomHeadRect = function (pipeGap, widthMultiplier) {
    var top = this.getBottomPipeY(pipeGap);
    var bottom = top + this.kit.headHeight;
    var visualWidth = this.width * widthMultiplier;
    var xPos = this.x + (this.width - visualWidth) / 2.0;
    return setRect(this.bottomHeadRect, xPos, top, xPos + visualWidth, bottom);
  };

  Pipe.prototype.getBottomBodyRect = function (pipeGap, widthMultiplier) {
    var top = this.getBottomPipeY(pipeGap) + this.kit.headHeight;
    var visualWidth = this.kit.bodyWidth * widthMultiplier;
    var xPos = this.x + this.kit.bodyOffsetX + (this.kit.bodyWidth - visualWidth) / 2.0;
    return setRect(this.bottomBodyRect, xPos, top, xPos + visualWidth, top + C.PIPE_FAR_OFF_SCREEN);
  };

  FB.Pipe = Pipe;
  FB.PipeKit = Kit;

  /* android.graphics.Rect.intersects(a, b) */
  FB.rectsIntersect = function (a, b) {
    return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  };
})(window.FB);
