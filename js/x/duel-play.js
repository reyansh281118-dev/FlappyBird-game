/*
 * x/duel-play.js - connects the Duel Arena simulation (x/duel.js) to the running game: the session settings, the per-frame step, the
 * input from each half of the screen, drawing the two birds and the score banner, and reporting each finished round.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var D = X.Duel;
  var C = FB.C;

  /* Keys for each player. The game's own bird is hidden during a duel, so these never double up with it. */
  var KEYS = [['Space', 'KeyW', 'KeyA'], ['ArrowUp', 'Enter', 'KeyL']];
  var BIRD_GAP_FRACTION = 0.32;
  var run = null;

  function active() {
    return !!(run && X.Session.is('duel'));
  }

  /* The size and position facts both birds share, taken from the game's own values each frame. */
  function geometry(g) {
    var bmp = g.birdBitmaps[g.birdFrame];
    var size = (g.S.x && g.S.x.duelBirdSize) || 1;
    var hit = Math.max(0, g.S.birdHitbox);
    var halfW = bmp.width * (1 - 2 * C.BIRD_HITBOX_PADDING_X) * hit * size / 2;
    var halfH = bmp.height * (1 - 2 * C.BIRD_HITBOX_PADDING_Y) * hit * size / 2;
    var drawH = bmp.height * size / 2;
    var offset = bmp.width * size * BIRD_GAP_FRACTION;
    return { bmp: bmp, halfW: halfW, halfH: halfH, drawH: drawH, offset: offset, size: size };
  }

  function birdX(g, geo, index) {
    return g.baseBirdX + (index === 0 ? -geo.offset : geo.offset);
  }

  function envFor(g, geo, index) {
    var pw = g.S.pipeWidth;
    var x = birdX(g, geo, index);
    var rect = { left: x - geo.halfW, top: 0, right: x + geo.halfW, bottom: 0 };
    var ceiling = null;
    if (g.S.ceiling) {
      ceiling = g.systemBarTop - geo.drawH - geo.drawH * C.CEILING_OVERSHOOT;
    }
    return {
      gravity: g.gravityPerSec,
      capFall: function (v) {
        return g.capFall(v);
      },
      floorY: g.groundTopY(),
      ceilingY: ceiling,
      halfH: geo.halfH,
      now: g.clock,
      hits: function (y) {
        rect.top = y - geo.halfH;
        rect.bottom = y + geo.halfH;
        for (var i = 0; i < g.pipes.length; i++) {
          var pipe = g.pipes[i];
          if (FB.rectsIntersect(rect, pipe.getTopHeadRect(pw)) || FB.rectsIntersect(rect, pipe.getTopBodyRect(pw)) ||
            FB.rectsIntersect(rect, pipe.getBottomHeadRect(g.pipeGap, pw)) || FB.rectsIntersect(rect, pipe.getBottomBodyRect(g.pipeGap, pw))) {
            return true;
          }
        }
        return false;
      }
    };
  }

  function playing(g) {
    return g.gameState === 'PLAYING' && !g.isPaused;
  }

  var Play = X.DuelPlay = {
    KEYS: KEYS,

    active: active,

    run: function () {
      return run;
    },

    /* Begin a new match, or the next round of the match that is running. */
    start: function (match) {
      var m = match || D.newMatch();
      run = { match: m, birds: null, marks: {}, queue: [], over: false };
      Play.nextRound();
      return m;
    },

    nextRound: function () {
      var m = run.match;
      run.over = false;
      X.Session.play('duel', {
        seed: D.roundSeed(m),
        difficulty: m.difficulty,
        round: m.results.length + 1,
        rounds: m.rounds
      }, { match: m });
    },

    /* A flap request from a player. It is applied on the next step, once the round is running. */
    request: function (index) {
      if (!active() || run.over) {
        return false;
      }
      var g = window.game;
      if (g.gameState !== 'WAITING' && g.gameState !== 'PLAYING') {
        return false;
      }
      run.queue.push(index);
      return true;
    },

    /* Which player a screen x position belongs to: the left half is the first player. */
    sideOf: function (clientX, rect) {
      return clientX < rect.left + rect.width / 2 ? 0 : 1;
    }
  };

  X.Hooks.contribute('duel', function (S, game, session) {
    if (!session || session.kind !== 'duel') {
      return;
    }
    var c = session.cfg;
    S.x.layout = 'world';
    S.x.layoutCfg = { seed: c.seed, biome: 'meadow', difficulty: c.difficulty, endless: true, length: 40 };
    S.x.world = null;
    S.x.duelBirdSize = S.birdSize;
    S.noClip = true;
    S.birdSize = 0.05;
    S.gameSpeed = 1;
    S.pipeGap = 1.1;
    S.movingPipes = false;
    S.autopilot = false;
    S.extraLives = 0;
    S.ghost = false;
    S.rival = false;
    S.showScore = false;
    S.abilityButton = false;
  }, 40);

  X.Hooks.on('reset', function (g) {
    if (!X.Session.is('duel') || !run) {
      return;
    }
    var y = g.playAreaCenterY();
    run.birds = [D.newBird(y), D.newBird(y)];
    run.marks = {};
    run.queue = [];
    run.over = false;
  });

  /* The game's own bird stays pinned in the middle so the game never ends the round on its own. */
  X.Hooks.on('preStep', function (g) {
    if (!active() || !run.birds || !playing(g)) {
      return;
    }
    g.birdY = g.playAreaCenterY();
    g.birdVelocityY = 0;
  });

  X.Hooks.on('postStep', function (g, dt) {
    if (!active() || !run.birds || run.over) {
      return;
    }
    if (g.gameState === 'WAITING') {
      run.birds.forEach(function (b) {
        b.y = g.birdY;
      });
      return;
    }
    if (!playing(g)) {
      return;
    }
    var geo = geometry(g);
    var flapV = g.flapVelocityPerSec;
    run.queue.splice(0).forEach(function (i) {
      D.flap(run.birds[i], flapV);
    });
    run.birds.forEach(function (b, i) {
      D.stepBird(b, dt * g.timeDilation, envFor(g, geo, i));
    });
    D.countPasses(run.birds, g.pipes, g.baseBirdX, run.marks);
    if (D.allDead(run.birds)) {
      run.over = true;
      g.roundEndCause = 'duel';
      g.gameOver();
    }
  });

  function onTap(index) {
    Play.request(index);
  }

  window.addEventListener('pointerdown', function (e) {
    if (!active() || e.target.id !== 'game') {
      return;
    }
    onTap(Play.sideOf(e.clientX, e.target.getBoundingClientRect()));
  }, true);

  window.addEventListener('keydown', function (e) {
    if (!active() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }
    for (var i = 0; i < 2; i++) {
      if (KEYS[i].indexOf(e.code) >= 0) {
        onTap(i);
        return;
      }
    }
  }, true);

  X.Hooks.on('gameover', function () {
    if (!active() || !run.birds) {
      return;
    }
    var m = run.match;
    var scores = [run.birds[0].score, run.birds[1].score];
    D.submit(m, scores);
    X.Bus.emit('duel:round', { match: m, scores: scores, winner: D.roundWinner(run.birds) });
  });

  X.Bus.on('session:end', function (e) {
    if (e.kind === 'duel') {
      run = null;
    }
  });

  /* ---------- drawing ---------- */

  X.Hooks.on('drawWorld', function (g, ctx) {
    if (!active() || !run.birds || g.gameState === 'HOME') {
      return;
    }
    var geo = geometry(g);
    run.birds.forEach(function (b, i) {
      var x = birdX(g, geo, i);
      var w = geo.bmp.width * geo.size;
      var h = geo.bmp.height * geo.size;
      var tilt = Math.max(-0.5, Math.min(0.9, b.vy / (Math.abs(g.flapVelocityPerSec) * 1.6 || 1)));
      ctx.save();
      ctx.translate(x, b.y);
      ctx.rotate(tilt);
      ctx.globalAlpha = b.alive ? 1 : 0.4;
      if (i === 1) {
        ctx.filter = 'hue-rotate(150deg)';
      }
      ctx.drawImage(geo.bmp, -w / 2, -h / 2, w, h);
      ctx.restore();
      ctx.save();
      ctx.font = 'bold ' + Math.round(11 * (g.scale || 1)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = D.COLOURS[i];
      ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.lineWidth = 3;
      var label = b.alive ? 'P' + (i + 1) : 'P' + (i + 1) + ' out';
      ctx.strokeText(label, x, b.y - h / 2 - 6 * (g.scale || 1));
      ctx.fillText(label, x, b.y - h / 2 - 6 * (g.scale || 1));
      ctx.restore();
    });
  });

  X.Hooks.on('drawHud', function (g, ctx) {
    if (!active() || !run.birds || g.gameState === 'HOME') {
      return;
    }
    var m = run.match;
    var wins = D.wins(m);
    var s = g.scale || 1;
    var w = g.screenWidth;
    ctx.save();
    ctx.font = 'bold ' + Math.round(15 * s) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.fillRect(w / 2 - 110 * s, 6, 220 * s, 28 * s);
    ctx.fillStyle = D.COLOURS[0];
    ctx.fillText(run.birds[0].score, w / 2 - 80 * s, 6 + 20 * s);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold ' + Math.round(11 * s) + 'px sans-serif';
    ctx.fillText('R' + (m.results.length + 1) + '/' + m.rounds + '   ' + wins[0] + '-' + wins[1], w / 2, 6 + 19 * s);
    ctx.font = 'bold ' + Math.round(15 * s) + 'px sans-serif';
    ctx.fillStyle = D.COLOURS[1];
    ctx.fillText(run.birds[1].score, w / 2 + 80 * s, 6 + 20 * s);
    if (g.gameState === 'WAITING') {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.font = Math.round(12 * s) + 'px sans-serif';
      ctx.fillText('Left side: ' + m.names[0] + '    Right side: ' + m.names[1], w / 2, 6 + 52 * s);
    }
    ctx.restore();
  });
})(window.FB);
