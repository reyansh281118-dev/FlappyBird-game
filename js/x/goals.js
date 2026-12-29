/*
 * x/goals.js - Personal Goals. The player sets a target ("reach 25 points in one round", "collect 40 coins this week") and every
 * finished round moves the matching goals forward. A goal can last for ever, for the current day or for the current week; a timed
 * goal that is not reached before its period ends is marked as missed instead of silently disappearing. Finished goals pay a small
 * coin reward through X.Rewards (never anything that changes how the game plays). Practice rounds and AI rounds do not count.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var U = X.util;

  var MAX_ACTIVE = 12;
  var MAX_ARCHIVE = 40;
  var MAX_TARGET = 100000;

  X.Store.define('goals', {
    version: 1,
    def: { active: [], archive: [], completed: 0 }
  });

  /*
   * Each metric says how a round changes a goal. `mode` 'max' keeps the best single round, 'sum' adds the rounds up.
   * `unit` is only used for labels. `typical` is a sensible first target used by the templates.
   */
  var METRICS = {
    score: {
      label: 'Score in one round',
      unit: 'points',
      mode: 'max',
      typical: 20,
      read: function (r) {
        return r.score;
      }
    },
    time: {
      label: 'Time in one round',
      unit: 'seconds',
      mode: 'max',
      typical: 60,
      read: function (r) {
        return Math.round(r.seconds);
      }
    },
    rounds: {
      label: 'Rounds played',
      unit: 'rounds',
      mode: 'sum',
      typical: 10,
      read: function () {
        return 1;
      }
    },
    total: {
      label: 'Total score',
      unit: 'points',
      mode: 'sum',
      typical: 100,
      read: function (r) {
        return r.score;
      }
    },
    pickups: {
      label: 'Collectibles taken',
      unit: 'items',
      mode: 'sum',
      typical: 25,
      read: function (r) {
        return r.pickups;
      }
    },
    flapless: {
      label: 'Rounds of 10 points or more',
      unit: 'rounds',
      mode: 'sum',
      typical: 5,
      read: function (r) {
        return r.score >= 10 ? 1 : 0;
      }
    }
  };

  var PERIODS = {
    always: 'No time limit',
    today: 'Today',
    week: 'This week'
  };

  var TEMPLATES = [
    { title: 'First steps', metric: 'score', target: 10, period: 'always' },
    { title: 'Double digits, daily', metric: 'flapless', target: 3, period: 'today' },
    { title: 'Warm-up session', metric: 'rounds', target: 10, period: 'today' },
    { title: 'Weekly collector', metric: 'pickups', target: 40, period: 'week' },
    { title: 'Endurance', metric: 'time', target: 60, period: 'always' },
    { title: 'Point harvest', metric: 'total', target: 300, period: 'week' }
  ];

  function periodKey(period, when) {
    var d = new Date(when);
    if (period === 'today') {
      return U.dateKey(d);
    }
    if (period === 'week') {
      return U.weekKey(d);
    }
    return 'all';
  }

  /* Reward grows slowly with the size of the goal and is capped, so large goals never turn into a coin farm. */
  function rewardFor(goal) {
    var m = METRICS[goal.metric];
    var base = m.mode === 'max' ? goal.target : goal.target / 2;
    var scale = goal.period === 'always' ? 1 : 0.7;
    return U.clamp(Math.round(base * scale), 2, 60);
  }

  function clean(raw, now) {
    if (!U.isObj(raw) || !METRICS[raw.metric]) {
      return null;
    }
    var target = U.clamp(U.int(raw.target, 0), 1, MAX_TARGET);
    var period = PERIODS[raw.period] ? raw.period : 'always';
    var created = U.num(raw.created, now);
    return {
      id: U.sanitizeText(raw.id || U.uid('g'), 24),
      title: U.sanitizeText(raw.title, 40) || METRICS[raw.metric].label,
      metric: raw.metric,
      target: target,
      period: period,
      key: U.sanitizeText(raw.key || periodKey(period, created), 12),
      created: created,
      value: Math.max(0, U.num(raw.value, 0)),
      state: ['active', 'done', 'missed'].indexOf(raw.state) >= 0 ? raw.state : 'active',
      at: U.num(raw.at, 0),
      reward: Math.max(0, U.int(raw.reward, 0))
    };
  }

  function read() {
    var d = X.Store.get('goals');
    var now = Date.now();
    return {
      active: (Array.isArray(d.active) ? d.active : []).map(function (g) {
        return clean(g, now);
      }).filter(Boolean).slice(0, MAX_ACTIVE),
      archive: (Array.isArray(d.archive) ? d.archive : []).map(function (g) {
        return clean(g, now);
      }).filter(Boolean).slice(0, MAX_ARCHIVE),
      completed: Math.max(0, U.int(d.completed, 0))
    };
  }

  function write(d) {
    d.archive = d.archive.slice(0, MAX_ARCHIVE);
    X.Store.set('goals', d);
    X.Bus.emit('goals:change');
  }

  /* Pure: how a round changes a goal's value. Returns the new value. */
  function advance(goal, round) {
    var m = METRICS[goal.metric];
    var gain = Math.max(0, U.num(m.read(round), 0));
    return m.mode === 'max' ? Math.max(goal.value, gain) : goal.value + gain;
  }

  function countable(round) {
    return !!round && !round.practice && round.kind !== 'ai' && U.num(round.score, 0) >= 0 && round.kind !== 'duel';
  }

  var Goals = X.Goals = {
    MAX_ACTIVE: MAX_ACTIVE,
    metrics: function () {
      return Object.keys(METRICS).map(function (id) {
        return { id: id, label: METRICS[id].label, unit: METRICS[id].unit, typical: METRICS[id].typical, mode: METRICS[id].mode };
      });
    },
    periods: function () {
      return Object.keys(PERIODS).map(function (id) {
        return { id: id, label: PERIODS[id] };
      });
    },
    templates: function () {
      return U.clone(TEMPLATES);
    },
    clean: clean,
    advance: advance,
    reward: rewardFor,
    list: function () {
      return read().active;
    },
    archive: function () {
      return read().archive;
    },
    completed: function () {
      return read().completed;
    },

    create: function (def) {
      var d = read();
      if (d.active.length >= MAX_ACTIVE) {
        return null;
      }
      var g = clean(Object.assign({}, def, { id: null, value: 0, state: 'active', created: Date.now(), key: null }), Date.now());
      if (!g) {
        return null;
      }
      d.active.push(g);
      write(d);
      return g;
    },

    remove: function (id) {
      var d = read();
      var before = d.active.length;
      d.active = d.active.filter(function (g) {
        return g.id !== id;
      });
      if (d.active.length !== before) {
        write(d);
      }
      return d.active.length !== before;
    },

    /* 0..1 */
    progress: function (goal) {
      return U.clamp(goal.value / goal.target, 0, 1);
    },

    describe: function (goal) {
      var m = METRICS[goal.metric];
      var when = goal.period === 'always' ? '' : ' (' + PERIODS[goal.period].toLowerCase() + ')';
      return m.label + ': ' + U.fmtNum(goal.value) + ' of ' + U.fmtNum(goal.target) + ' ' + m.unit + when;
    },

    /* Moves timed goals whose day or week has ended into the archive as missed. Returns how many were missed. */
    expire: function (now) {
      now = now === undefined ? Date.now() : now;
      var d = read();
      var missed = 0;
      var keep = [];
      d.active.forEach(function (g) {
        if (g.period !== 'always' && g.key !== periodKey(g.period, now)) {
          g.state = 'missed';
          g.at = now;
          d.archive.unshift(g);
          missed++;
        } else {
          keep.push(g);
        }
      });
      if (missed) {
        d.active = keep;
        write(d);
      }
      return missed;
    },

    /* Applies one finished round. Returns the goals that were completed by it. */
    check: function (round, now) {
      if (!countable(round)) {
        return [];
      }
      now = now === undefined ? Date.now() : now;
      Goals.expire(now);
      var d = read();
      var finished = [];
      var keep = [];
      d.active.forEach(function (g) {
        g.value = advance(g, round);
        if (g.value >= g.target) {
          g.state = 'done';
          g.at = now;
          g.reward = rewardFor(g);
          finished.push(g);
          d.archive.unshift(g);
          d.completed++;
        } else {
          keep.push(g);
        }
      });
      d.active = keep;
      write(d);
      finished.forEach(function (g) {
        X.Rewards.grant({ coins: g.reward, source: 'Goal: ' + g.title });
        X.Bus.emit('goals:done', g);
      });
      return finished;
    },

    clearArchive: function () {
      var d = read();
      d.archive = [];
      write(d);
    },

    clear: function () {
      write({ active: [], archive: [], completed: 0 });
    }
  };

  X.Bus.on('round:end', function (round) {
    X.safe('goals', function () {
      Goals.check(round);
    });
  });

  X.Test.suite('goals', function (t) {
    var keep;
    var realGrant;
    t.test('setup', function () {
      keep = X.Store.get('goals');
      realGrant = X.Rewards.grant;
      X.Rewards.grant = function () {
        return { coins: 0, xp: 0 };
      };
      Goals.clear();
    });

    t.test('a goal is validated and limited', function (a) {
      a.eq(Goals.create({ metric: 'nonsense', target: 5 }), null);
      var g = Goals.create({ metric: 'score', target: -5, title: '<b>Big</b>', period: 'weird' });
      a.eq(g.target, 1);
      a.eq(g.period, 'always');
      a.ok(g.title.indexOf('<') < 0);
      Goals.clear();
      for (var i = 0; i < MAX_ACTIVE + 3; i++) {
        Goals.create({ metric: 'rounds', target: 3 });
      }
      a.eq(Goals.list().length, MAX_ACTIVE);
      Goals.clear();
    });

    t.test('max goals keep the best round, sum goals add up', function (a) {
      var best = { metric: 'score', value: 5 };
      var sum = { metric: 'total', value: 5 };
      a.eq(advance(best, { score: 3 }), 5);
      a.eq(advance(best, { score: 9 }), 9);
      a.eq(advance(sum, { score: 3 }), 8);
      a.eq(advance({ metric: 'rounds', value: 2 }, { score: 0 }), 3);
      a.eq(advance({ metric: 'flapless', value: 0 }, { score: 9 }), 0);
      a.eq(advance({ metric: 'flapless', value: 0 }, { score: 10 }), 1);
    });

    t.test('finishing a goal archives it and pays a capped reward', function (a) {
      Goals.clear();
      Goals.create({ metric: 'score', target: 12, title: 'Twelve' });
      a.eq(Goals.check({ score: 7, seconds: 10, pickups: 0 }).length, 0);
      var done = Goals.check({ score: 12, seconds: 10, pickups: 0 });
      a.eq(done.length, 1);
      a.eq(Goals.list().length, 0);
      a.eq(Goals.archive()[0].state, 'done');
      a.eq(Goals.completed(), 1);
      a.eq(rewardFor({ metric: 'score', target: 5000, period: 'always' }), 60);
      a.eq(rewardFor({ metric: 'rounds', target: 1, period: 'today' }), 2);
    });

    t.test('practice, AI and duel rounds do not count', function (a) {
      Goals.clear();
      Goals.create({ metric: 'rounds', target: 5 });
      Goals.check({ score: 4, practice: true });
      Goals.check({ score: 4, kind: 'ai' });
      Goals.check({ score: 4, kind: 'duel' });
      a.eq(Goals.list()[0].value, 0);
      Goals.check({ score: 4, kind: 'free' });
      a.eq(Goals.list()[0].value, 1);
    });

    t.test('timed goals are missed when their period ends', function (a) {
      Goals.clear();
      Goals.create({ metric: 'rounds', target: 5, period: 'today' });
      Goals.create({ metric: 'rounds', target: 5, period: 'always' });
      a.eq(Goals.expire(Date.now()), 0);
      a.eq(Goals.expire(Date.now() + 3 * 86400000), 1);
      a.eq(Goals.list().length, 1);
      a.eq(Goals.archive()[0].state, 'missed');
    });

    t.test('damaged saved goals are repaired or dropped', function (a) {
      X.Store.set('goals', {
        active: [{ metric: 'score', target: 'abc' }, { metric: 'bad', target: 3 }, null, { metric: 'time', target: 30, value: -4 }],
        archive: 'junk',
        completed: -2
      });
      var list = Goals.list();
      a.eq(list.length, 2);
      a.eq(list[1].value, 0);
      a.eq(Goals.archive().length, 0);
      a.eq(Goals.completed(), 0);
    });

    t.test('progress is a fraction between 0 and 1', function (a) {
      a.near(Goals.progress({ value: 5, target: 20 }), 0.25, 1e-9);
      a.eq(Goals.progress({ value: 50, target: 20 }), 1);
      a.ok(Goals.describe({ metric: 'pickups', value: 3, target: 9, period: 'week' }).indexOf('this week') > 0);
    });

    t.test('teardown', function () {
      X.Rewards.grant = realGrant;
      X.Store.set('goals', keep);
    });
  });
})(window.FB);
