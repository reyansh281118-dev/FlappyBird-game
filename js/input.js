/*
 * input.js
 * Port of GameView.onTouchEvent / onKeyDown / onKeyUp / onGenericMotionEvent.
 * Pointer events cover mouse, touch and pen. Page scrolling, zooming, text selection and the
 * context menu are suppressed while playing.
 */
(function (FB) {
  'use strict';

  var P = FB.Game.prototype;
  var FLAP_KEYS = { Space: 1, ArrowUp: 1 };

  P.updateCursor = function () {
    var hide = this.S.hideCursor && this.cursorIdleSec > FB.C.CURSOR_HIDE_DELAY_SEC && this.gameState !== 'HOME' && this.gameState !== 'PANEL_SLIDING';
    if (hide !== this.cursorHidden) {
      this.cursorHidden = hide;
      this.canvas.style.cursor = hide ? 'none' : '';
    }
  };

  FB.Input = {
    attach: function (game, canvas, isBlocked) {
      var pointers = {};
      var count = 0;

      function pos(e) {
        var r = canvas.getBoundingClientRect();
        var px = (e.clientX - r.left) * canvas.width / r.width, py = (e.clientY - r.top) * canvas.height / r.height;
        if (canvas.classList.contains('fx-mirror')) px = canvas.width - px;          // the view is flipped: map the touch back
        if (canvas.classList.contains('fx-upside')) py = canvas.height - py;
        return [Math.trunc(px), Math.trunc(py)];
      }
      function gesture() { FB.Audio.unlock(); }

      canvas.addEventListener('pointerdown', function (e) {
        if (isBlocked()) return;
        e.preventDefault();
        gesture();
        if (e.pointerType === 'mouse') {
          game.hasMouse = true; game.cursorIdleSec = 0;
          if (e.button === 2) return;                       // right click handled by contextmenu
          if (e.button !== 0) return;
        }
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        pointers[e.pointerId] = true;
        count++;
        var p = pos(e);
        if (count === 1) { game.touchHeld = true; game.refreshHeld(); game.onFingerDown(p[0], p[1]); }
        else { game.cancelButtonPress(); game.handleGameplayTap(); }   // ACTION_POINTER_DOWN
      }, { passive: false });

      function release(e, cancelled) {
        if (!pointers[e.pointerId]) return;
        delete pointers[e.pointerId];
        count = Math.max(0, count - 1);
        if (count === 0) {
          game.touchHeld = false; game.refreshHeld();
          var p = pos(e);
          if (cancelled) game.cancelButtonPress(); else game.onFingerUp(p[0], p[1]);
        }
      }
      canvas.addEventListener('pointerup', function (e) { e.preventDefault(); release(e, false); }, { passive: false });
      canvas.addEventListener('pointercancel', function (e) { release(e, true); });
      canvas.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'mouse') { game.hasMouse = true; game.cursorIdleSec = 0; }
      });
      canvas.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        if (game.S.rightClickPauses && !isBlocked()) game.togglePause();
      });
      // block scrolling / pinch / double-tap zoom on touch browsers
      ['touchstart', 'touchmove', 'touchend'].forEach(function (n) {
        canvas.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
      });
      document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

      window.addEventListener('keydown', function (e) {
        if (isBlocked() || !game.S.keyboard || e.ctrlKey || e.metaKey || e.altKey) return;
        if (FLAP_KEYS[e.code] || e.code === 'Enter' || e.code === 'NumpadEnter') {
          e.preventDefault();
          gesture();
          if (e.repeat) return;
          game.cursorIdleSec = 0;
          var st = game.gameState;
          if (e.code === 'Enter' || e.code === 'NumpadEnter' || st === 'HOME' || st === 'PANEL_SLIDING') {
            // keyboard presses the main button (Play / OK) and releases it on keyup
            if ((st === 'HOME' || st === 'PANEL_SLIDING') && game.keyButtonCode == null) {
              var r = game.playButtonRect;
              if (r.right > r.left) {
                game.keyButtonCode = e.code;
                game.onFingerDown((r.left + r.right) >> 1, (r.top + r.bottom) >> 1);
              }
            } else if (e.code !== 'Enter') {
              game.handleGameplayTap();
            }
            return;
          }
          if (e.code === 'Space') game.flapKeyHeld = true; else game.flapAltKeyHeld = true;
          game.refreshHeld();
          if (game.isPaused) game.resumeFromPause();
          game.handleGameplayTap();
        } else if (e.code === 'KeyP' || e.code === 'Escape') {
          if (game.gameState === 'PLAYING') { e.preventDefault(); game.togglePause(); }
        }
      });
      window.addEventListener('keyup', function (e) {
        if (FLAP_KEYS[e.code] || e.code === 'Enter' || e.code === 'NumpadEnter') {
          if (e.code === 'Space') game.flapKeyHeld = false; else if (e.code === 'ArrowUp') game.flapAltKeyHeld = false;
          game.refreshHeld();
          if (game.keyButtonCode === e.code) {
            var r = game.playButtonRect;
            game.onFingerUp((r.left + r.right) >> 1, (r.top + r.bottom) >> 1);
          }
        }
      });

      window.addEventListener('blur', function () { game.releaseHeldInput(); count = 0; pointers = {}; if (game.S.autoPause) game.pauseGame(); });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          game.hostResumed = false; FB.Audio.hostResumed = false;
          game.releaseHeldInput();
          if (game.S.autoPause) game.pauseGame();
        } else {
          game.hostResumed = true; FB.Audio.hostResumed = true;
          game.lastFrameTime = 0;
        }
      });
    }
  };
})(window.FB);
