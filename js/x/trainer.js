/*
 * x/trainer.js - Skill Trainer. A set of short, focused drills built from the base level system: each drill makes a level with
 * a specific shape (steady rhythm, big climbs, tight gaps...) and plays it in test mode, so nothing is added to My Levels and the
 * rules stay fixed and fair. Results (best pipes passed, completion, attempts, medal) are kept per drill in the 'trainer' store.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var U = X.util;
  var L = FB.Levels;

  X.Store.define('trainer', {
    version: 1,
    def: { drills: {}, last: null }
  });

  var MEDALS = ['none', 'bronze', 'silver', 'gold'];

  /* Every drill returns the same level fields the editor uses. `seed` makes a drill repeatable, `n` is its length. */
  var DRILLS = [
    {
      id: 'warmup',
      title: 'Warm-up',
      group: 'Basics',
      desc: 'Wide gaps and a gentle pace. Find your rhythm.',
      length: 12,
      make: function (seed, n) {
        return level('Warm-up', 1.5, 0.8, 1.3, X.Studio.generate('wave', n, seed));
      }
    },
    {
      id: 'rhythm',
      title: 'Steady rhythm',
      group: 'Basics',
      desc: 'Pipes at the same height. One flap pattern, repeated.',
      length: 20,
      make: function (seed, n) {
        return level('Steady rhythm', 1.1, 1, 1, X.Studio.generate('tunnel', n, seed));
      }
    },
    {
      id: 'climb',
      title: 'Climbing stairs',
      group: 'Control',
      desc: 'Each pipe sits a little higher. Learn how far one flap lifts you.',
      length: 14,
      make: function (seed, n) {
        var pipes = [];
        for (var i = 0; i < n; i++) {
          pipes.push(U.clamp(30 - i * 2, 4, 30));
        }
        return level('Climbing stairs', 1.1, 1, 1.1, pipes);
      }
    },
    {
      id: 'descent',
      title: 'Controlled descent',
      group: 'Control',
      desc: 'Each pipe sits lower. Let gravity work without overshooting.',
      length: 14,
      make: function (seed, n) {
        var pipes = [];
        for (var i = 0; i < n; i++) {
          pipes.push(U.clamp(5 + i * 2, 5, 31));
        }
        return level('Controlled descent', 1.1, 1, 1, pipes);
      }
    },
    {
      id: 'zigzag',
      title: 'Zig-zag',
      group: 'Control',
      desc: 'High, low, high, low. Quick changes in direction.',
      length: 16,
      make: function (seed, n) {
        return level('Zig-zag', 1.15, 1, 1.15, X.Studio.generate('zigzag', n, seed));
      }
    },
    {
      id: 'squeeze',
      title: 'The squeeze',
      group: 'Precision',
      desc: 'Narrow gaps, steady heights. Small, exact flaps.',
      length: 16,
      make: function (seed, n) {
        return level('The squeeze', 0.7, 1, 1.1, X.Studio.generate('tunnel', n, seed));
      }
    },
    {
      id: 'needle',
      title: 'Threading the needle',
      group: 'Precision',
      desc: 'Narrow gaps that wander up and down.',
      length: 16,
      make: function (seed, n) {
        return level('Threading the needle', 0.75, 0.95, 1.15, X.Studio.generate('wave', n, seed));
      }
    },
    {
      id: 'sprint',
      title: 'Sprint',
      group: 'Speed',
      desc: 'Fast pipes with generous gaps. Quick reactions.',
      length: 18,
      make: function (seed, n) {
        return level('Sprint', 1.4, 1.5, 1.2, X.Studio.generate('wave', n, seed));
      }
    },
    {
      id: 'chaos',
      title: 'Surprise mix',
      group: 'Speed',
      desc: 'Random heights, every time you start. No pattern to learn.',
      length: 20,
      make: function (seed, n) {
        var pipes = X.Studio.generate('random', n, seed);
        return level('Surprise mix', 1.2, 1.1, 1.2, X.Studio.limitSteps(pipes, 12));
      }
    },
    {
      id: 'marathon',
      title: 'Marathon',
      group: 'Endurance',
      desc: 'A long, forgiving run. Stay calm for sixty pipes.',
      length: 60,
      make: function (seed, n) {
        return level('Marathon', 1.35, 0.9, 1.3, X.Studio.generate('wave', n, seed));
      }
    }
  ];

  function level(name, gap, speed, spacing, pipes) {
    var lv = L.sanitize({ name: name, gap: gap, speed: speed, spacing: spacing, pipes: pipes });
    lv.pipes = X.Studio.limitSteps(lv.pipes, X.Studio.maxClimb(lv));
    return lv;
  }

  var T = X.Trainer = {
    MEDALS: MEDALS,

    drills: function () {
      return DRILLS.slice();
    },

    get: function (id) {
      for (var i = 0; i < DRILLS.length; i++) {
        if (DRILLS[i].id === id) {
          return DRILLS[i];
        }
      }
      return null;
    },

    groups: function () {
      var seen = {};
      var out = [];
      DRILLS.forEach(function (d) {
        if (!seen[d.group]) {
          seen[d.group] = true;
          out.push(d.group);
        }
      });
      return out;
    },

    /* A drill's level. Fixed drills use a fixed seed so you can practise the same one; "Surprise mix" uses a new seed per attempt. */
    levelFor: function (drill, seed) {
      var s = seed || (drill.id === 'chaos' ? 'chaos-' + Date.now() : 'drill-' + drill.id);
      return drill.make(s, drill.length);
    },

    /* Bronze at 40% of the pipes, silver at 75%, gold for finishing. Rounded up, so a short drill never needs 0 pipes. */
    thresholds: function (n) {
      return { bronze: Math.ceil(n * 0.4), silver: Math.ceil(n * 0.75), gold: n };
    },

    medalFor: function (passed, n, done) {
      var t = T.thresholds(n);
      if (done || passed >= t.gold) {
        return 'gold';
      }
      if (passed >= t.silver) {
        return 'silver';
      }
      if (passed >= t.bronze) {
        return 'bronze';
      }
      return 'none';
    },

    progress: function (id) {
      var all = X.Store.get('trainer').drills;
      var p = all && all[id];
      if (!p || typeof p !== 'object') {
        return { best: 0, done: false, attempts: 0, medal: 'none', time: 0 };
      }
      return {
        best: Math.max(0, U.int(p.best, 0)),
        done: !!p.done,
        attempts: Math.max(0, U.int(p.attempts, 0)),
        medal: MEDALS.indexOf(p.medal) >= 0 ? p.medal : 'none',
        time: p.time > 0 ? +p.time : 0
      };
    },

    /* Store one attempt and say what changed. A medal never goes down. */
    record: function (id, passed, done, seconds, live) {
      var d = T.get(id);
      if (!d) {
        return null;
      }
      var before = T.progress(id);
      var medal = T.medalFor(passed, d.length, done);
      var res = {
        drill: d,
        passed: passed,
        done: !!done,
        medal: medal,
        newMedal: MEDALS.indexOf(medal) > MEDALS.indexOf(before.medal),
        newBest: passed > before.best,
        newTime: !!done && (!before.done || seconds < before.time),
        live: !!live
      };
      X.Store.update('trainer', function (s) {
        var p = s.drills[id] = Object.assign({ best: 0, done: false, attempts: 0, medal: 'none', time: 0 }, s.drills[id]);
        p.attempts++;
        p.best = Math.max(p.best, passed);
        if (done) {
          if (!p.done || seconds < p.time) {
            p.time = Math.round(seconds * 10) / 10;
          }
          p.done = true;
        }
        if (MEDALS.indexOf(medal) > MEDALS.indexOf(p.medal)) {
          p.medal = medal;
        }
        return s;
      });
      X.Bus.emit('trainer:result', res);
      return res;
    },

    summary: function () {
      var counts = { none: 0, bronze: 0, silver: 0, gold: 0 };
      var attempts = 0;
      DRILLS.forEach(function (d) {
        var p = T.progress(d.id);
        counts[p.medal]++;
        attempts += p.attempts;
      });
      return {
        total: DRILLS.length,
        counts: counts,
        attempts: attempts,
        points: counts.bronze + counts.silver * 2 + counts.gold * 3,
        maxPoints: DRILLS.length * 3
      };
    },

    /* The drill that would help most: the lowest medal first, then the fewest attempts. */
    recommend: function () {
      var best = null;
      var bestKey = null;
      DRILLS.forEach(function (d, i) {
        var p = T.progress(d.id);
        var key = MEDALS.indexOf(p.medal) * 1000 + p.attempts * 10 + i;
        if (bestKey === null || key < bestKey) {
          best = d;
          bestKey = key;
        }
      });
      return best;
    },

    /* A different drill each day, the same for everyone that day. */
    ofTheDay: function (date) {
      var rng = X.rng('drill-' + U.dateKey(date));
      return DRILLS[rng.int(0, DRILLS.length - 1)];
    },

    reset: function () {
      X.Store.set('trainer', { drills: {}, last: null });
      X.Bus.emit('trainer:reset');
    },

    /* Start a drill from anywhere. Test mode keeps the level out of My Levels and out of the level records. */
    play: function (id) {
      var d = T.get(id);
      if (!d) {
        return false;
      }
      var lv = T.levelFor(d);
      X.Store.update('trainer', function (s) {
        s.last = id;
        return s;
      });
      T.current = { id: id, length: lv.pipes.length };
      X.Studio.play(lv, { test: true });
      return true;
    }
  };

  /* After a round that was started by a drill: work out what was achieved from the game's own level state. */
  X.Hooks.on('gameover', function (g) {
    var cur = T.current;
    var run = L.active();
    if (!cur || !run || !run.test || !g || g.S.modeId !== 'level') {
      return;
    }
    T.current = null;
    var passed = Math.min(cur.length, Math.floor(g.score));
    var seconds = Math.round((g.clock - g.roundStartClock) * 10) / 10;
    X.safe('trainer', function () {
      T.record(cur.id, passed, !!run.won, seconds, true);
    });
  });

  X.Test.suite('trainer', function (t) {
    var keep;

    t.test('setup', function () {
      keep = X.Store.get('trainer');
      T.reset();
    });

    t.test('every drill makes a valid, climbable level of its stated length', function (a) {
      T.drills().forEach(function (d) {
        var lv = T.levelFor(d, 'test');
        a.eq(lv.pipes.length, d.length, d.id + ' length');
        a.ok(X.Studio.analyse(lv).ok, d.id + ' has no impossible climbs');
      });
    });

    t.test('drill ids and titles are unique', function (a) {
      var ids = {};
      T.drills().forEach(function (d) {
        a.ok(!ids[d.id], 'duplicate ' + d.id);
        ids[d.id] = true;
        a.ok(d.title && d.desc && d.group);
      });
    });

    t.test('fixed drills repeat exactly, the surprise mix does not', function (a) {
      var fixed = T.get('climb');
      a.eq(JSON.stringify(T.levelFor(fixed)), JSON.stringify(T.levelFor(fixed)));
      var chaos = T.get('chaos');
      a.eq(JSON.stringify(T.levelFor(chaos, 'a')), JSON.stringify(T.levelFor(chaos, 'a')));
      a.ok(JSON.stringify(T.levelFor(chaos, 'a')) !== JSON.stringify(T.levelFor(chaos, 'b')));
    });

    t.test('medal thresholds', function (a) {
      var th = T.thresholds(20);
      a.eq(th.bronze, 8);
      a.eq(th.silver, 15);
      a.eq(th.gold, 20);
      a.eq(T.medalFor(7, 20, false), 'none');
      a.eq(T.medalFor(8, 20, false), 'bronze');
      a.eq(T.medalFor(15, 20, false), 'silver');
      a.eq(T.medalFor(3, 20, true), 'gold');
      a.eq(T.thresholds(1).bronze, 1);
    });

    t.test('recording keeps bests and never lowers a medal', function (a) {
      var first = T.record('rhythm', 16, false, 0);
      a.eq(first.medal, 'silver');
      a.ok(first.newMedal);
      a.ok(first.newBest);
      var worse = T.record('rhythm', 5, false, 0);
      a.eq(worse.medal, 'none');
      a.ok(!worse.newMedal);
      var p = T.progress('rhythm');
      a.eq(p.medal, 'silver');
      a.eq(p.best, 16);
      a.eq(p.attempts, 2);
      var done = T.record('rhythm', 20, true, 31.24);
      a.eq(done.medal, 'gold');
      a.ok(done.newTime);
      a.eq(T.progress('rhythm').time, 31.2);
      var faster = T.record('rhythm', 20, true, 28);
      a.ok(faster.newTime);
      a.ok(!faster.newMedal);
      a.eq(T.record('nope', 1, false, 0), null);
    });

    t.test('summary and recommendation follow progress', function (a) {
      var s = T.summary();
      a.eq(s.total, 10);
      a.eq(s.counts.gold, 1);
      a.eq(s.points, 3);
      var r = T.recommend();
      a.ok(T.progress(r.id).medal === 'none');
      a.ok(r.id !== 'rhythm');
    });

    t.test('damaged saved data reads as an empty record', function (a) {
      X.Store.set('trainer', { drills: { warmup: 'junk', climb: { best: -4, medal: 'platinum', attempts: 'x' } }, last: null });
      a.eq(T.progress('warmup').medal, 'none');
      var p = T.progress('climb');
      a.eq(p.best, 0);
      a.eq(p.medal, 'none');
      a.eq(p.attempts, 0);
    });

    t.test('drill of the day is stable for a date', function (a) {
      var d = new Date(2026, 3, 2);
      a.eq(T.ofTheDay(d).id, T.ofTheDay(d).id);
      a.ok(T.get(T.ofTheDay(d).id));
    });

    t.test('groups list each group once', function (a) {
      a.eq(T.groups().join(), 'Basics,Control,Precision,Speed,Endurance');
    });

    t.test('teardown', function () {
      X.Store.set('trainer', keep);
    });
  });
})(window.FB);
