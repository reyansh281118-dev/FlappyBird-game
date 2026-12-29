/*
 * x/records.js - Hall of Fame. Keeps one personal record per measure (best score, longest round, most collectibles, steadiest flapping)
 * and one per setting (best score in each environment, physics profile, weather and mode). A short timeline remembers when a record
 * was broken. Practice rounds and rounds flown by the AI Laboratory never count, so every record is one the player really earned.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var U = X.util;

  var LOG_MAX = 60;
  var MIN_SCORE_FOR_EFFICIENCY = 10;

  X.Store.define('records', {
    version: 1,
    def: { best: {}, log: [] }
  });

  /* Overall measures. `better` says whether a bigger or a smaller number wins; `read` pulls the number from a finished round. */
  var MEASURES = [
    {
      key: 'score',
      label: 'Best score',
      unit: 'points',
      better: 'high',
      read: function (r) {
        return r.score;
      }
    },
    {
      key: 'time',
      label: 'Longest round',
      unit: 'seconds',
      better: 'high',
      read: function (r) {
        return Math.round(r.seconds);
      }
    },
    {
      key: 'pickups',
      label: 'Most collectibles in a round',
      unit: 'items',
      better: 'high',
      read: function (r) {
        return r.pickups;
      }
    },
    {
      key: 'efficiency',
      label: 'Fewest flaps per point',
      unit: 'flaps',
      better: 'low',
      read: function (r) {
        if (r.score < MIN_SCORE_FOR_EFFICIENCY || !r.flaps) {
          return null;
        }
        return Math.round((r.flaps / r.score) * 100) / 100;
      }
    },
    {
      key: 'pace',
      label: 'Fastest scoring pace',
      unit: 'points per minute',
      better: 'high',
      read: function (r) {
        if (r.score < MIN_SCORE_FOR_EFFICIENCY || r.seconds < 10) {
          return null;
        }
        return Math.round((r.score / (r.seconds / 60)) * 10) / 10;
      }
    }
  ];

  /* Per-setting records: best score in each value of these round fields. */
  var DIMENSIONS = [
    { field: 'biome', label: 'Environment' },
    { field: 'physics', label: 'Physics' },
    { field: 'weather', label: 'Weather' },
    { field: 'kind', label: 'Mode' }
  ];

  var IGNORED_KINDS = ['ai', 'practice'];

  function measure(key) {
    for (var i = 0; i < MEASURES.length; i++) {
      if (MEASURES[i].key === key) {
        return MEASURES[i];
      }
    }
    return null;
  }

  function better(m, a, b) {
    return m.better === 'low' ? a < b : a > b;
  }

  function cleanEntry(e) {
    if (!e || typeof e !== 'object' || !isFinite(e.value)) {
      return null;
    }
    return { value: +e.value, at: U.num(e.at, 0) };
  }

  var R = X.Records = {
    MEASURES: MEASURES,
    DIMENSIONS: DIMENSIONS,

    /* Whether a round may set records at all. */
    counts: function (round) {
      return !!round && !round.practice && IGNORED_KINDS.indexOf(round.kind) < 0 && round.score > 0;
    },

    best: function () {
      var raw = X.Store.get('records').best;
      var out = {};
      Object.keys(raw && typeof raw === 'object' ? raw : {}).slice(0, 200).forEach(function (k) {
        var e = cleanEntry(raw[k]);
        if (e && /^[a-z]+(:[a-z]+:[\w-]{1,20})?$/.test(k)) {
          out[k] = e;
        }
      });
      return out;
    },

    log: function () {
      var raw = X.Store.get('records').log;
      return (Array.isArray(raw) ? raw : []).slice(-LOG_MAX).filter(function (e) {
        return e && typeof e.key === 'string' && isFinite(e.value);
      });
    },

    /* Names every record a round would set (the keys), without saving anything. */
    candidates: function (round) {
      var out = [];
      MEASURES.forEach(function (m) {
        var v = m.read(round);
        if (v !== null && v !== undefined && isFinite(v)) {
          out.push({ key: m.key, value: v });
        }
      });
      DIMENSIONS.forEach(function (d) {
        var v = round[d.field];
        if (v !== undefined && v !== null && String(v) !== '') {
          out.push({ key: 'score:' + d.field + ':' + U.sanitizeText(String(v), 20).toLowerCase().replace(/[^\w-]/g, '-'), value: round.score });
        }
      });
      return out;
    },

    /* Compare a finished round with the stored records, save any that were beaten, and return what was broken. */
    check: function (round) {
      if (!R.counts(round)) {
        return [];
      }
      var stored = R.best();
      var broken = [];
      var now = U.num(round.at, Date.now());
      R.candidates(round).forEach(function (c) {
        var prev = stored[c.key];
        var m = measure(c.key) || { better: 'high' };
        if (!prev || better(m, c.value, prev.value)) {
          broken.push({ key: c.key, value: c.value, prev: prev ? prev.value : null, first: !prev });
          stored[c.key] = { value: c.value, at: now };
        }
      });
      if (broken.length) {
        X.Store.update('records', function (d) {
          d.best = stored;
          d.log = R.log().concat(broken.filter(function (b) {
            return !b.first;
          }).map(function (b) {
            return { key: b.key, value: b.value, prev: b.prev, at: now };
          })).slice(-LOG_MAX);
          return d;
        });
        X.Bus.emit('records:broken', broken);
      }
      return broken;
    },

    /* Human text for a key such as "time" or "score:biome:night". */
    label: function (key) {
      var m = measure(key);
      if (m) {
        return m.label;
      }
      var parts = String(key).split(':');
      if (parts[0] === 'score' && parts.length === 3) {
        var d = DIMENSIONS.filter(function (x) {
          return x.field === parts[1];
        })[0];
        return 'Best score, ' + (d ? d.label.toLowerCase() : parts[1]) + ' ' + parts[2].replace(/-/g, ' ');
      }
      return key;
    },

    format: function (key, value) {
      var m = measure(key);
      if (!m) {
        return String(value);
      }
      if (key === 'time') {
        return U.fmtTime(value);
      }
      return value + ' ' + m.unit;
    },

    /* The overall records first, then every setting record by score. */
    table: function () {
      var best = R.best();
      var rows = [];
      MEASURES.forEach(function (m) {
        if (best[m.key]) {
          rows.push({ key: m.key, label: m.label, value: best[m.key].value, at: best[m.key].at, group: 'Overall' });
        }
      });
      Object.keys(best).filter(function (k) {
        return k.indexOf('score:') === 0;
      }).sort(function (a, b) {
        return best[b].value - best[a].value;
      }).forEach(function (k) {
        rows.push({ key: k, label: R.label(k), value: best[k].value, at: best[k].at, group: 'By setting' });
      });
      return rows;
    },

    /* A text card the player can copy or share. */
    summaryText: function () {
      var lines = ['Flappy Bird Ultimate - my records'];
      R.table().forEach(function (r) {
        lines.push(r.label + ': ' + R.format(r.key, r.value));
      });
      return lines.join('\n');
    },

    clear: function () {
      X.Store.set('records', { best: {}, log: [] });
      X.Bus.emit('records:reset');
    },

    /* Rebuild the records from the Statistics Center history (for players who had history before records existed). */
    rebuild: function () {
      var rounds = X.Stats ? X.Stats.all() : [];
      R.clear();
      var n = 0;
      rounds.forEach(function (r) {
        n += R.check(r).length ? 1 : 0;
      });
      X.Store.update('records', function (d) {
        d.log = [];
        return d;
      });
      return n;
    }
  };

  X.Bus.on('round:end', function (round) {
    X.safe('records', function () {
      R.check(round);
    });
  });

  X.Test.suite('records', function (t) {
    var keep;
    var round = function (o) {
      return Object.assign({
        score: 10, seconds: 30, flaps: 40, kind: 'free', biome: 'day', physics: 'classic', weather: 'clear', pickups: 2, practice: false, at: 1e12
      }, o || {});
    };

    t.test('setup', function () {
      keep = X.Store.get('records');
      R.clear();
    });

    t.test('only real, scoring rounds count', function (a) {
      a.ok(R.counts(round()));
      a.ok(!R.counts(round({ practice: true })));
      a.ok(!R.counts(round({ kind: 'ai' })));
      a.ok(R.counts(round({ bad: true })));
      a.ok(!R.counts(round({ score: 0 })));
      a.ok(!R.counts(null));
    });

    t.test('first round sets every record without a timeline entry', function (a) {
      var broken = R.check(round());
      a.ok(broken.length >= 8);
      a.ok(broken.every(function (b) {
        return b.first;
      }));
      a.eq(R.log().length, 0);
      a.eq(R.best().score.value, 10);
      a.eq(R.best()['score:biome:day'].value, 10);
    });

    t.test('a better round breaks records and is logged', function (a) {
      var broken = R.check(round({ score: 25, seconds: 50, flaps: 60, at: 2e12 }));
      var keys = broken.map(function (b) {
        return b.key;
      });
      a.ok(keys.indexOf('score') >= 0);
      a.ok(keys.indexOf('time') >= 0);
      a.ok(keys.indexOf('score:biome:day') >= 0);
      a.eq(broken.filter(function (b) {
        return b.key === 'score';
      })[0].prev, 10);
      a.ok(R.log().length >= 3);
      a.eq(R.best().score.value, 25);
    });

    t.test('a worse round changes nothing', function (a) {
      var before = JSON.stringify(R.best());
      a.eq(R.check(round({ score: 5, seconds: 5, flaps: 50 })).length, 0);
      a.eq(JSON.stringify(R.best()), before);
    });

    t.test('low-is-better records keep the smaller number', function (a) {
      a.eq(R.best().efficiency.value, 2.4);
      R.check(round({ score: 30, flaps: 50, seconds: 20 }));
      a.eq(R.best().efficiency.value, 1.67);
      R.check(round({ score: 30, flaps: 120, seconds: 20 }));
      a.eq(R.best().efficiency.value, 1.67);
    });

    t.test('short or tiny rounds do not set efficiency or pace', function (a) {
      R.clear();
      var keys = R.check(round({ score: 4, seconds: 5, flaps: 8 })).map(function (b) {
        return b.key;
      });
      a.ok(keys.indexOf('efficiency') < 0);
      a.ok(keys.indexOf('pace') < 0);
      a.ok(keys.indexOf('score') >= 0);
    });

    t.test('setting records are kept per value', function (a) {
      R.clear();
      R.check(round({ biome: 'night', score: 12 }));
      R.check(round({ biome: 'day', score: 20 }));
      a.eq(R.best()['score:biome:night'].value, 12);
      a.eq(R.best()['score:biome:day'].value, 20);
      a.eq(R.label('score:biome:night'), 'Best score, environment night');
      a.eq(R.label('time'), 'Longest round');
    });

    t.test('table lists overall records before setting records', function (a) {
      var rows = R.table();
      a.eq(rows[0].group, 'Overall');
      a.ok(rows.some(function (r) {
        return r.group === 'By setting';
      }));
      a.eq(R.format('time', 75), '1m 15s');
      a.eq(R.format('score', 7), '7 points');
      a.ok(R.summaryText().indexOf('Best score') > 0);
    });

    t.test('damaged saved records are ignored', function (a) {
      X.Store.set('records', {
        best: { score: { value: 'x', at: 1 }, 'evil key': { value: 5, at: 1 }, time: { value: 9, at: 2 }, 'score:biome:ok': 7 },
        log: ['junk', { key: 'score', value: 3 }, null]
      });
      var best = R.best();
      a.eq(Object.keys(best).join(), 'time');
      a.eq(R.log().length, 1);
    });

    t.test('events from finished rounds are recorded', function (a) {
      R.clear();
      X.Bus.emit('round:end', round({ score: 14 }));
      a.eq(R.best().score.value, 14);
    });

    t.test('rebuild uses the statistics history', function (a) {
      var keepStats = X.Store.get('stats2');
      X.Stats.clear();
      X.Stats.record(round({ score: 9, at: 1e12 }));
      X.Stats.record(round({ score: 21, at: 2e12 }));
      R.rebuild();
      a.eq(R.best().score.value, 21);
      a.eq(R.log().length, 0);
      X.Store.set('stats2', keepStats);
    });

    t.test('teardown', function () {
      X.Store.set('records', keep);
    });
  });
})(window.FB);
