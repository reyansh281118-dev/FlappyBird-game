/*
 * x/duel.js - Duel Arena: two players fly at the same time through the same pipes on one screen. The left half of the screen (and the
 * Space / W keys) flaps the first bird, the right half (and the Up arrow / Enter keys) flaps the second. A round ends when both birds
 * have crashed; the player who passed more pipes wins the round, and a match is best of 1, 3, 5 or 7.
 *
 * How it works: the game's own bird is pinned in mid-air and hidden for the round, so the game keeps scrolling pipes, handling pause
 * and game over as usual. The two duel birds are simulated here with the game's own gravity, flap strength, floor, ceiling and pipe
 * rectangles, so a duel bird behaves like a normal bird. The layout for each round comes from a seed, so both players always get the
 * same course. The simulation functions are pure (no game needed) so they can be tested on their own.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var U = X.util;

  var ROUND_CHOICES = [1, 3, 5, 7];
  var COLOURS = ['#ffd23f', '#5cc8ff'];

  X.Store.define('duel', {
    version: 1,
    def: { names: ['Player 1', 'Player 2'], rounds: 3, difficulty: 2, history: [] }
  });

  var D = X.Duel = {
    ROUND_CHOICES: ROUND_CHOICES,
    COLOURS: COLOURS,

    /* ---------- settings ---------- */

    config: function () {
      var c = X.Store.get('duel');
      var names = Array.isArray(c.names) ? c.names : [];
      return {
        names: [0, 1].map(function (i) {
          return U.sanitizeText(names[i], 16) || 'Player ' + (i + 1);
        }),
        rounds: ROUND_CHOICES.indexOf(c.rounds) >= 0 ? c.rounds : 3,
        difficulty: U.clamp(U.int(c.difficulty, 2), 1, 4)
      };
    },

    setConfig: function (patch) {
      var now = D.config();
      var next = Object.assign({}, now, patch);
      X.Store.update('duel', function (c) {
        c.names = next.names;
        c.rounds = next.rounds;
        c.difficulty = next.difficulty;
        return c;
      });
      return D.config();
    },

    /* ---------- one bird ---------- */

    newBird: function (y) {
      return { y: y, vy: 0, alive: true, score: 0, cause: '', diedAt: 0 };
    },

    /* env: { gravity, capFall(v), floorY, ceilingY (or null), halfH, hits(y) -> bool, now } */
    stepBird: function (bird, dt, env) {
      if (!bird.alive) {
        return bird;
      }
      bird.vy = env.capFall(bird.vy + env.gravity * dt);
      bird.y += bird.vy * dt;
      if (env.ceilingY !== null && bird.y < env.ceilingY) {
        bird.y = env.ceilingY;
        if (bird.vy < 0) {
          bird.vy = 0;
        }
      }
      if (bird.y + env.halfH >= env.floorY) {
        D.kill(bird, 'ground', env.now);
      } else if (env.hits(bird.y)) {
        D.kill(bird, 'pipe', env.now);
      }
      return bird;
    },

    kill: function (bird, cause, now) {
      if (bird.alive) {
        bird.alive = false;
        bird.cause = cause;
        bird.diedAt = now || 0;
        bird.vy = 0;
      }
    },

    flap: function (bird, flapVelocity) {
      if (!bird.alive) {
        return false;
      }
      bird.vy = flapVelocity;
      return true;
    },

    /* A pipe counts for a bird once its middle has passed the bird. `marks` remembers which pipes were counted for which bird. */
    countPasses: function (birds, pipes, birdX, marks) {
      pipes.forEach(function (pipe, i) {
        var id = pipe.id !== undefined ? pipe.id : i;
        if (pipe.x + pipe.width / 2 >= birdX) {
          return;
        }
        birds.forEach(function (bird, b) {
          var key = b + ':' + id;
          if (bird.alive && !marks[key]) {
            marks[key] = true;
            bird.score++;
          }
        });
      });
      return birds;
    },

    allDead: function (birds) {
      return birds.every(function (b) {
        return !b.alive;
      });
    },

    /* Who won a round: 0, 1, or -1 for a draw. A bird that crashed earlier cannot win by score alone, but equal scores are a draw. */
    roundWinner: function (birds) {
      if (birds[0].score > birds[1].score) {
        return 0;
      }
      if (birds[1].score > birds[0].score) {
        return 1;
      }
      return -1;
    },

    /* ---------- a match ---------- */

    newMatch: function (cfg) {
      cfg = cfg || D.config();
      return {
        names: cfg.names.slice(0, 2),
        rounds: ROUND_CHOICES.indexOf(cfg.rounds) >= 0 ? cfg.rounds : 3,
        difficulty: U.clamp(U.int(cfg.difficulty, 2), 1, 4),
        seed: 'duel-' + Date.now().toString(36),
        results: [],
        done: false
      };
    },

    wins: function (m) {
      var w = [0, 0];
      m.results.forEach(function (r) {
        if (r.winner >= 0) {
          w[r.winner]++;
        }
      });
      return w;
    },

    totals: function (m) {
      return [0, 1].map(function (i) {
        return m.results.reduce(function (a, r) {
          return a + r.scores[i];
        }, 0);
      });
    },

    /* First to win more than half the rounds ends the match early. */
    needed: function (m) {
      return Math.floor(m.rounds / 2) + 1;
    },

    submit: function (m, scores) {
      if (m.done) {
        return m;
      }
      var s = [U.int(scores[0], 0), U.int(scores[1], 0)];
      var winner = s[0] > s[1] ? 0 : s[1] > s[0] ? 1 : -1;
      m.results.push({ scores: s, winner: winner });
      var w = D.wins(m);
      if (w[0] >= D.needed(m) || w[1] >= D.needed(m) || m.results.length >= m.rounds) {
        m.done = true;
      }
      return m;
    },

    /* 0, 1, or -1 for a tied match. Equal wins are settled by total pipes passed, then called a draw. */
    champion: function (m) {
      var w = D.wins(m);
      if (w[0] !== w[1]) {
        return w[0] > w[1] ? 0 : 1;
      }
      var t = D.totals(m);
      return t[0] === t[1] ? -1 : t[0] > t[1] ? 0 : 1;
    },

    roundSeed: function (m) {
      return m.seed + '-' + (m.results.length + 1);
    },

    history: function () {
      var h = X.Store.get('duel').history;
      return (Array.isArray(h) ? h : []).slice(0, 10);
    },

    remember: function (m) {
      var w = D.wins(m);
      var champ = D.champion(m);
      X.Store.update('duel', function (c) {
        c.history = [{
          at: Date.now(),
          names: m.names,
          wins: w,
          totals: D.totals(m),
          champion: champ,
          rounds: m.results.length
        }].concat(Array.isArray(c.history) ? c.history : []).slice(0, 10);
        return c;
      });
    }
  };

  X.Test.suite('duel', function (t) {
    var keep;
    var env = function (o) {
      return Object.assign({
        gravity: 1000, capFall: function (v) { return v; }, floorY: 500, ceilingY: 0, halfH: 10, hits: function () { return false; }, now: 5
      }, o || {});
    };

    t.test('setup', function () {
      keep = X.Store.get('duel');
      X.Store.set('duel', { names: ['Player 1', 'Player 2'], rounds: 3, difficulty: 2, history: [] });
    });

    t.test('a bird falls under gravity and a flap sets its speed', function (a) {
      var b = D.newBird(200);
      D.stepBird(b, 0.1, env());
      a.near(b.vy, 100, 1e-9);
      a.ok(b.y > 200);
      a.ok(D.flap(b, -300));
      a.eq(b.vy, -300);
    });

    t.test('the floor kills, the ceiling only stops', function (a) {
      var low = D.newBird(495);
      D.stepBird(low, 0.1, env());
      a.ok(!low.alive);
      a.eq(low.cause, 'ground');
      a.eq(low.diedAt, 5);
      var high = D.newBird(2);
      high.vy = -500;
      D.stepBird(high, 0.1, env());
      a.ok(high.alive);
      a.eq(high.y, 0);
      a.eq(high.vy, 0);
    });

    t.test('a pipe hit kills, and a dead bird stays dead', function (a) {
      var b = D.newBird(100);
      D.stepBird(b, 0.01, env({ hits: function () { return true; } }));
      a.ok(!b.alive);
      a.eq(b.cause, 'pipe');
      var y = b.y;
      D.stepBird(b, 1, env());
      a.eq(b.y, y);
      a.ok(!D.flap(b, -100));
      D.kill(b, 'ground', 99);
      a.eq(b.cause, 'pipe');
    });

    t.test('the fall speed limit applies', function (a) {
      var b = D.newBird(100);
      D.stepBird(b, 1, env({ capFall: function (v) { return Math.min(v, 250); }, floorY: 99999 }));
      a.eq(b.vy, 250);
    });

    t.test('each bird scores each pipe once, only while alive', function (a) {
      var birds = [D.newBird(100), D.newBird(100)];
      var pipes = [{ id: 1, x: 40, width: 40 }, { id: 2, x: 200, width: 40 }];
      var marks = {};
      D.countPasses(birds, pipes, 100, marks);
      a.eq(birds[0].score, 1);
      a.eq(birds[1].score, 1);
      D.countPasses(birds, pipes, 100, marks);
      a.eq(birds[0].score, 1);
      D.kill(birds[1], 'pipe', 1);
      pipes[1].x = 0;
      D.countPasses(birds, pipes, 100, marks);
      a.eq(birds[0].score, 2);
      a.eq(birds[1].score, 1);
    });

    t.test('round winner and both-dead detection', function (a) {
      var b = [D.newBird(1), D.newBird(1)];
      a.ok(!D.allDead(b));
      D.kill(b[0], 'pipe', 1);
      a.ok(!D.allDead(b));
      D.kill(b[1], 'pipe', 1);
      a.ok(D.allDead(b));
      b[0].score = 4;
      b[1].score = 7;
      a.eq(D.roundWinner(b), 1);
      b[0].score = 7;
      a.eq(D.roundWinner(b), -1);
      b[0].score = 8;
      a.eq(D.roundWinner(b), 0);
    });

    t.test('a best-of-3 match ends as soon as someone has two wins', function (a) {
      var m = D.newMatch({ names: ['A', 'B'], rounds: 3, difficulty: 2 });
      D.submit(m, [5, 2]);
      a.ok(!m.done);
      D.submit(m, [3, 9]);
      a.ok(!m.done);
      D.submit(m, [6, 1]);
      a.ok(m.done);
      a.eq(D.wins(m).join(), '2,1');
      a.eq(D.champion(m), 0);
      a.eq(m.results.length, 3);
      D.submit(m, [9, 9]);
      a.eq(m.results.length, 3);
    });

    t.test('two quick wins finish a best-of-5 early', function (a) {
      var m = D.newMatch({ names: ['A', 'B'], rounds: 5, difficulty: 2 });
      a.eq(D.needed(m), 3);
      [[1, 0], [2, 0], [3, 0]].forEach(function (s) {
        D.submit(m, s);
      });
      a.ok(m.done);
      a.eq(m.results.length, 3);
    });

    t.test('ties: totals decide equal wins, then a draw', function (a) {
      var m = D.newMatch({ names: ['A', 'B'], rounds: 3, difficulty: 2 });
      D.submit(m, [6, 4]);
      D.submit(m, [2, 3]);
      D.submit(m, [4, 4]);
      a.ok(m.done);
      a.eq(D.wins(m).join(), '1,1');
      a.eq(D.champion(m), 0);
      var d = D.newMatch({ names: ['A', 'B'], rounds: 1, difficulty: 2 });
      D.submit(d, [3, 3]);
      a.ok(d.done);
      a.eq(D.champion(d), -1);
    });

    t.test('each round has its own seed', function (a) {
      var m = D.newMatch({ names: ['A', 'B'], rounds: 5, difficulty: 2 });
      var first = D.roundSeed(m);
      D.submit(m, [1, 0]);
      a.ok(D.roundSeed(m) !== first);
    });

    t.test('config is repaired and limited', function (a) {
      X.Store.set('duel', { names: ['<b>X</b>', 5], rounds: 4, difficulty: 99, history: 'junk' });
      var c = D.config();
      a.ok(c.names[0].indexOf('<') < 0);
      a.eq(c.names[1], '5');
      a.eq(c.rounds, 3);
      a.eq(c.difficulty, 4);
      a.eq(D.history().length, 0);
      a.eq(D.setConfig({ rounds: 5 }).rounds, 5);
    });

    t.test('finished matches are remembered, newest first, at most ten', function (a) {
      var m = D.newMatch({ names: ['A', 'B'], rounds: 1, difficulty: 2 });
      D.submit(m, [4, 1]);
      for (var i = 0; i < 12; i++) {
        D.remember(m);
      }
      a.eq(D.history().length, 10);
      a.eq(D.history()[0].champion, 0);
    });

    t.test('teardown', function () {
      X.Store.set('duel', keep);
    });
  });
})(window.FB);
