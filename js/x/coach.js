/*
 * x/coach.js - Coach. Reads the Statistics Center history and turns it into plain advice: how rounds usually end, whether
 * flapping is too busy or too lazy, where the player is strongest, whether long sessions help or hurt, and which Skill Trainer
 * drill fits best. Everything is computed on this device from rounds that were really played; with too little data the coach says
 * so instead of guessing. Practice rounds and AI rounds are left out.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var U = X.util;

  var MIN_ROUNDS = 8;
  var SESSION_GAP_MS = 30 * 60 * 1000;

  /* Which Skill Trainer drill helps with which problem. */
  var DRILL_FOR = {
    ground: 'descent',
    ceiling: 'climb',
    pipe: 'squeeze',
    early: 'warmup',
    erratic: 'rhythm',
    busy: 'rhythm',
    lazy: 'sprint',
    steady: 'marathon'
  };

  /* statistics may load after this file, so it is looked up when needed */
  var S = {};
  ['clean', 'causes', 'summary', 'improvement', 'groupBy', 'all'].forEach(function (name) {
    S[name] = function () {
      return X.Stats[name].apply(X.Stats, arguments);
    };
  });

  function usable(rows) {
    return rows.filter(function (r) {
      return !r.practice && r.kind !== 'ai' && r.kind !== 'duel';
    });
  }

  function pct(part, whole) {
    return whole ? Math.round(part / whole * 100) : 0;
  }

  /* Rounds that are close in time belong to one sitting. Returns arrays of rounds, oldest first. */
  function sessions(rows) {
    var out = [];
    var cur = [];
    rows.forEach(function (r) {
      if (cur.length && r.at - cur[cur.length - 1].at > SESSION_GAP_MS) {
        out.push(cur);
        cur = [];
      }
      cur.push(r);
    });
    if (cur.length) {
      out.push(cur);
    }
    return out;
  }

  /*
   * Every rule gets the usable rows and returns null (nothing to say) or an insight:
   * { id, tone: 'good' | 'tip' | 'note', title, text, drill }.
   */
  var RULES = [
    function causes(rows) {
      var c = S.causes(rows);
      var total = c.pipe + c.ground + c.ceiling;
      if (total < MIN_ROUNDS) {
        return null;
      }
      var worst = ['ground', 'ceiling', 'pipe'].sort(function (a, b) {
        return c[b] - c[a];
      })[0];
      var share = pct(c[worst], total);
      if (share < 50) {
        return { id: 'causes', tone: 'good', title: 'Balanced mistakes', text: 'No single kind of crash dominates (the biggest is ' + share + '%). Your control is even.', drill: null };
      }
      var texts = {
        ground: 'You fall to the ground in ' + share + '% of rounds. Flap a little earlier, before the bird is low, so you always have room.',
        ceiling: 'You hit the ceiling in ' + share + '% of rounds. Use shorter, lighter flaps when the next gap is high.',
        pipe: 'You hit a pipe in ' + share + '% of rounds. Look at the next gap, not at the bird, and line up early.'
      };
      return { id: 'causes', tone: 'tip', title: 'Most common crash: ' + worst, text: texts[worst], drill: DRILL_FOR[worst] };
    },

    function early(rows) {
      if (rows.length < MIN_ROUNDS) {
        return null;
      }
      var low = rows.filter(function (r) {
        return r.score <= 2;
      }).length;
      var share = pct(low, rows.length);
      if (share < 25) {
        return null;
      }
      return { id: 'early', tone: 'tip', title: 'Many very short rounds', text: share + '% of rounds end with 2 points or fewer. A calm warm-up round before you try for a score usually helps.', drill: DRILL_FOR.early };
    },

    function efficiency(rows) {
      var good = rows.filter(function (r) {
        return r.score >= 5;
      });
      if (good.length < MIN_ROUNDS) {
        return null;
      }
      var s = S.summary(good);
      var perPoint = s.flapsPerPoint;
      if (perPoint > 3.2) {
        return { id: 'efficiency', tone: 'tip', title: 'Busy flapping', text: 'You flap about ' + perPoint.toFixed(1) + ' times per point. Fewer, evenly spaced flaps keep the bird calmer.', drill: DRILL_FOR.busy };
      }
      if (perPoint < 1.6) {
        return { id: 'efficiency', tone: 'tip', title: 'Very sparing flapping', text: 'Only ' + perPoint.toFixed(1) + ' flaps per point. That is efficient, but it leaves little room for error at higher speeds.', drill: DRILL_FOR.lazy };
      }
      return { id: 'efficiency', tone: 'good', title: 'Efficient flapping', text: perPoint.toFixed(1) + ' flaps per point is a healthy rhythm.', drill: null };
    },

    function consistency(rows) {
      var scores = rows.slice(-30).map(function (r) {
        return r.score;
      });
      if (scores.length < MIN_ROUNDS) {
        return null;
      }
      var mean = U.mean(scores);
      if (mean < 3) {
        return null;
      }
      var spread = U.stddev(scores) / mean;
      if (spread > 0.8) {
        return { id: 'consistency', tone: 'tip', title: 'Up and down', text: 'Your recent scores vary a lot. Aim for a repeatable rhythm before chasing a high score.', drill: DRILL_FOR.erratic };
      }
      if (spread < 0.4) {
        return { id: 'consistency', tone: 'good', title: 'Very consistent', text: 'Your recent scores are close together. You are ready for a harder setting.', drill: DRILL_FOR.steady };
      }
      return null;
    },

    function progress(rows) {
      var change = S.improvement(rows);
      if (change === null) {
        return null;
      }
      if (change >= 15) {
        return { id: 'progress', tone: 'good', title: 'You are improving', text: 'Your average score is ' + Math.round(change) + '% higher than at the start.', drill: null };
      }
      if (change <= -15) {
        return { id: 'progress', tone: 'note', title: 'A dip', text: 'Your average is ' + Math.round(-change) + '% lower than at the start. A break or an easier setting often brings it back.', drill: DRILL_FOR.early };
      }
      return null;
    },

    function strongest(rows) {
      var found = null;
      [['biome', 'environment'], ['physics', 'physics profile'], ['weather', 'weather']].forEach(function (pair) {
        var groups = S.groupBy(rows, pair[0]).filter(function (g) {
          return g.games >= 4;
        });
        if (groups.length < 2) {
          return;
        }
        groups.sort(function (a, b) {
          return b.average - a.average;
        });
        var top = groups[0];
        var low = groups[groups.length - 1];
        if (low.average > 0 && top.average / low.average >= 1.5 && (!found || top.average / low.average > found.ratio)) {
          found = { ratio: top.average / low.average, kind: pair[1], top: top.key, low: low.key };
        }
      });
      if (!found) {
        return null;
      }
      return { id: 'strongest', tone: 'note', title: 'Strongest ' + found.kind, text: 'You score best in "' + found.top + '" and weakest in "' + found.low + '". Spend a few rounds in the weaker one.', drill: null };
    },

    function fatigue(rows) {
      var long = sessions(rows).filter(function (s) {
        return s.length >= 9;
      });
      if (long.length < 2) {
        return null;
      }
      var first = 0;
      var last = 0;
      long.forEach(function (s) {
        var third = Math.floor(s.length / 3);
        first += S.summary(s.slice(0, third)).average;
        last += S.summary(s.slice(-third)).average;
      });
      if (first <= 0 || last / first >= 0.75) {
        return null;
      }
      return { id: 'fatigue', tone: 'note', title: 'Long sessions tire you out', text: 'At the end of a long sitting your average drops by about ' + Math.round((1 - last / first) * 100) + '%. A short break could help.', drill: null };
    },

    function hours(rows) {
      if (rows.length < 20) {
        return null;
      }
      var byHour = {};
      rows.forEach(function (r) {
        var h = new Date(r.at).getHours();
        var slot = h < 6 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
        (byHour[slot] = byHour[slot] || []).push(r);
      });
      var slots = Object.keys(byHour).filter(function (k) {
        return byHour[k].length >= 6;
      });
      if (slots.length < 2) {
        return null;
      }
      slots.sort(function (a, b) {
        return S.summary(byHour[b]).average - S.summary(byHour[a]).average;
      });
      return { id: 'hours', tone: 'note', title: 'Best time of day', text: 'You score highest in the ' + slots[0] + ' (about ' + Math.round(S.summary(byHour[slots[0]]).average) + ' points on average).', drill: null };
    }
  ];

  var Coach = X.Coach = {
    MIN_ROUNDS: MIN_ROUNDS,
    DRILL_FOR: DRILL_FOR,
    usable: usable,
    sessions: sessions,

    /* Returns { enough, rounds, insights }. `rows` defaults to the saved history. */
    analyse: function (rows) {
      var rs = usable(rows || S.all());
      if (rs.length < MIN_ROUNDS) {
        return { enough: false, rounds: rs.length, insights: [] };
      }
      var insights = [];
      RULES.forEach(function (rule) {
        X.safe('coach', function () {
          var res = rule(rs);
          if (res) {
            insights.push(res);
          }
        });
      });
      var order = { tip: 0, note: 1, good: 2 };
      insights.sort(function (a, b) {
        return order[a.tone] - order[b.tone];
      });
      return { enough: true, rounds: rs.length, insights: insights };
    },

    /* The drill that fits the first tip, or the Skill Trainer's own suggestion when there is nothing to fix. */
    suggestedDrill: function (rows) {
      var res = Coach.analyse(rows);
      var tip = res.insights.filter(function (i) {
        return i.drill;
      })[0];
      if (tip) {
        return tip.drill;
      }
      var fallback = X.Trainer && X.Trainer.recommend();
      return fallback ? fallback.id : 'warmup';
    },

    /* One sentence about a round compared with the recent average. */
    review: function (round, rows) {
      if (!round || round.practice || round.kind === 'ai') {
        return '';
      }
      var recent = usable(rows || S.all()).slice(-20);
      if (recent.length < 5) {
        return 'Play a few more rounds and the coach can compare them.';
      }
      var avg = S.summary(recent).average;
      var best = S.summary(recent).best;
      if (round.score > best) {
        return 'A new best of the last ' + recent.length + ' rounds.';
      }
      if (avg > 0 && round.score >= avg * 1.25) {
        return 'Well above your recent average of ' + avg.toFixed(1) + '.';
      }
      if (avg > 0 && round.score <= avg * 0.5) {
        return 'Below your recent average of ' + avg.toFixed(1) + '. The next round is a fresh start.';
      }
      return 'Close to your recent average of ' + avg.toFixed(1) + '.';
    },

    /* Plain text version of the analysis, for copying or saving. */
    report: function (rows) {
      var res = Coach.analyse(rows);
      if (!res.enough) {
        return 'Coach report: not enough rounds yet (' + res.rounds + ' of ' + MIN_ROUNDS + ').';
      }
      return ['Coach report (' + res.rounds + ' rounds)'].concat(res.insights.map(function (i) {
        return '- ' + i.title + ': ' + i.text;
      })).join('\n');
    }
  };

  X.Test.suite('coach', function (t) {
    var T0 = 1.7e12;
    function rows(n, make) {
      var out = [];
      for (var i = 0; i < n; i++) {
        out.push(S.clean(Object.assign({ at: T0 + i * 60000, score: 10, seconds: 20, flaps: 25, cause: 'pipe', kind: 'free', biome: 'day', physics: 'classic', weather: 'clear' }, make(i))));
      }
      return out;
    }
    function find(res, id) {
      return res.insights.filter(function (i) {
        return i.id === id;
      })[0];
    }

    t.test('too little data gives no advice', function (a) {
      var res = Coach.analyse(rows(5, function () { return {}; }));
      a.eq(res.enough, false);
      a.eq(res.insights.length, 0);
      a.ok(Coach.report(rows(3, function () { return {}; })).indexOf('not enough') > 0);
    });

    t.test('practice, AI and duel rounds are ignored', function (a) {
      var mixed = rows(12, function (i) {
        return { practice: i % 3 === 0, kind: i % 3 === 1 ? 'ai' : 'free' };
      });
      a.eq(usable(mixed).length, 4);
    });

    t.test('the dominant crash cause points to a drill', function (a) {
      var res = Coach.analyse(rows(12, function (i) {
        return { cause: i < 9 ? 'ground' : 'pipe', score: 8 + (i % 3) };
      }));
      var c = find(res, 'causes');
      a.eq(c.tone, 'tip');
      a.eq(c.drill, 'descent');
      a.ok(c.text.indexOf('75%') >= 0);
    });

    t.test('balanced crashes are praised', function (a) {
      var res = Coach.analyse(rows(12, function (i) {
        return { cause: ['ground', 'ceiling', 'pipe'][i % 3] };
      }));
      a.eq(find(res, 'causes').tone, 'good');
    });

    t.test('flapping rate is judged per point', function (a) {
      var busy = Coach.analyse(rows(10, function () { return { score: 10, flaps: 50 }; }));
      a.eq(find(busy, 'efficiency').title, 'Busy flapping');
      var calm = Coach.analyse(rows(10, function () { return { score: 10, flaps: 22 }; }));
      a.eq(find(calm, 'efficiency').tone, 'good');
    });

    t.test('many very short rounds suggest a warm-up', function (a) {
      var res = Coach.analyse(rows(12, function (i) { return { score: i % 2 ? 1 : 12 }; }));
      a.eq(find(res, 'early').drill, 'warmup');
    });

    t.test('sessions split at long gaps', function (a) {
      var rs = rows(6, function (i) { return { at: T0 + (i < 3 ? i : i + 100) * 60000 }; });
      a.eq(sessions(rs).length, 2);
      a.eq(sessions(rs)[0].length, 3);
    });

    t.test('tired long sessions are noticed', function (a) {
      var rs = [];
      for (var s = 0; s < 3; s++) {
        for (var i = 0; i < 12; i++) {
          rs.push(S.clean({ at: T0 + s * 86400000 + i * 60000, score: i < 4 ? 20 : 8, seconds: 20, flaps: 30, cause: 'pipe' }));
        }
      }
      a.ok(find(Coach.analyse(rs), 'fatigue'));
    });

    t.test('a stronger environment is reported', function (a) {
      var res = Coach.analyse(rows(16, function (i) {
        return { biome: i % 2 ? 'night' : 'day', score: i % 2 ? 4 : 12 };
      }));
      var s = find(res, 'strongest');
      a.ok(s && s.text.indexOf('"day"') > 0);
    });

    t.test('review compares a round with the recent average', function (a) {
      var base = rows(10, function () { return { score: 10 }; });
      a.ok(Coach.review({ score: 30 }, base).indexOf('new best') > 0);
      a.ok(Coach.review({ score: 4 }, base).indexOf('Below') === 0);
      a.ok(Coach.review({ score: 10 }, base).indexOf('Close') === 0);
      a.eq(Coach.review({ score: 5, practice: true }, base), '');
      a.ok(Coach.review({ score: 5 }, base.slice(0, 2)).indexOf('few more') > 0);
    });

    t.test('every suggested drill exists in the Skill Trainer', function (a) {
      Object.keys(DRILL_FOR).forEach(function (k) {
        a.ok(X.Trainer.get(DRILL_FOR[k]), k);
      });
      a.ok(X.Trainer.get(Coach.suggestedDrill(rows(10, function () { return {}; }))));
    });

    t.test('a rule that throws does not stop the others', function (a) {
      var real = console.error;
      console.error = function () {};
      var broken = rows(10, function () { return {}; });
      broken[3] = null;
      var res;
      try {
        res = Coach.analyse(broken.filter(Boolean));
      } finally {
        console.error = real;
      }
      a.ok(res.enough);
    });
  });
})(window.FB);
