/*
 * x/looks.js - Look Studio logic. A "look" is a named bundle of the base game's own appearance settings (pipe colour, backdrop,
 * tint, vignette, saturation...). Applying a look writes those settings through FB.Settings, so nothing is stored twice and the normal
 * Settings screen always shows the current values. Looks never touch gameplay settings: only the keys listed in KEYS are accepted.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var U = X.util;

  var MAX_CUSTOM = 10;
  var NAME_MAX = 24;

  X.Store.define('looks', {
    version: 1,
    def: { custom: [], last: null }
  });

  /* Allowed keys with their kind and limits. Anything else in a look (or a shared look file) is dropped. */
  var KEYS = {
    pipeColor: { type: 'int', min: 0, max: 14 },
    randomPipeColors: { type: 'bool' },
    backdrop: { type: 'int', min: 0, max: 20 },
    backdropStrength: { type: 'num', min: 0, max: 100 },
    envTime: { type: 'int', min: 0, max: 6 },
    brightness: { type: 'num', min: 0.6, max: 1.4 },
    contrast: { type: 'num', min: 0.6, max: 1.4 },
    saturation: { type: 'num', min: 0, max: 2 },
    colorShift: { type: 'num', min: -180, max: 180 },
    tintColor: { type: 'int', min: 0, max: 12 },
    tintStrength: { type: 'num', min: 0, max: 0.6 },
    vignette: { type: 'bool' },
    scanlines: { type: 'bool' },
    birdHue: { type: 'num', min: -180, max: 180 },
    rainbowBird: { type: 'bool' },
    birdTrail: { type: 'bool' },
    hudScale: { type: 'num', min: 0.7, max: 1.5 },
    hudOpacity: { type: 'num', min: 0.3, max: 1 }
  };

  /* Built-in looks. They only list the keys they change; the rest keep whatever the player has. */
  var BUILT_IN = [
    {
      id: 'classic',
      name: 'Classic',
      note: 'The original colours.',
      values: { pipeColor: 0, randomPipeColors: false, tintStrength: 0, vignette: false, scanlines: false, saturation: 1, brightness: 1, contrast: 1, colorShift: 0 }
    },
    {
      id: 'sunset',
      name: 'Sunset',
      note: 'Warm orange pipes with a soft tint.',
      values: { pipeColor: 8, tintColor: 3, tintStrength: 0.2, saturation: 1.15, brightness: 1.05, vignette: true }
    },
    {
      id: 'midnight',
      name: 'Midnight',
      note: 'Navy pipes, cooler colours, gentle vignette.',
      values: { pipeColor: 13, tintColor: 2, tintStrength: 0.18, brightness: 0.92, saturation: 0.9, vignette: true }
    },
    {
      id: 'mint',
      name: 'Mint',
      note: 'Fresh mint pipes and clean colours.',
      values: { pipeColor: 11, tintStrength: 0, saturation: 1.1, brightness: 1.05, vignette: false }
    },
    {
      id: 'retro',
      name: 'Retro screen',
      note: 'Scanlines and a little less colour.',
      values: { pipeColor: 0, scanlines: true, vignette: true, saturation: 0.85, contrast: 1.1 }
    },
    {
      id: 'mono',
      name: 'Monochrome',
      note: 'No colour at all. Easy on the eyes.',
      values: { pipeColor: 4, saturation: 0, contrast: 1.15, tintStrength: 0, vignette: false }
    },
    {
      id: 'candy',
      name: 'Candy',
      note: 'Pink pipes and a rainbow bird.',
      values: { pipeColor: 5, rainbowBird: true, saturation: 1.25, tintStrength: 0, vignette: false }
    },
    {
      id: 'mixed',
      name: 'Surprise colours',
      note: 'A different pipe colour each time.',
      values: { randomPipeColors: true, saturation: 1.05 }
    }
  ];

  function cleanValues(values) {
    var out = {};
    if (!values || typeof values !== 'object') {
      return out;
    }
    Object.keys(KEYS).forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(values, k)) {
        return;
      }
      var spec = KEYS[k];
      var v = values[k];
      if (spec.type === 'bool') {
        out[k] = v === true || v === 1;
      } else if (spec.type === 'int') {
        out[k] = U.clamp(U.int(v, spec.min), spec.min, spec.max);
      } else {
        out[k] = Math.round(U.clamp(U.num(v, spec.min), spec.min, spec.max) * 100) / 100;
      }
    });
    return out;
  }

  function cleanLook(look, index) {
    if (!look || typeof look !== 'object') {
      return null;
    }
    var values = cleanValues(look.values);
    if (!Object.keys(values).length) {
      return null;
    }
    return {
      id: /^c\d{1,4}$/.test(String(look.id)) ? look.id : 'c' + (index + 1),
      name: U.sanitizeText(look.name, NAME_MAX) || 'My look',
      note: U.sanitizeText(look.note, 60),
      values: values
    };
  }

  var Looks = X.Looks = {
    KEYS: KEYS,
    MAX_CUSTOM: MAX_CUSTOM,
    cleanValues: cleanValues,

    builtIn: function () {
      return BUILT_IN.map(function (l) {
        return { id: l.id, name: l.name, note: l.note, values: cleanValues(l.values), builtIn: true };
      });
    },

    custom: function () {
      var raw = X.Store.get('looks').custom;
      var seen = {};
      return (Array.isArray(raw) ? raw : []).slice(0, MAX_CUSTOM).map(cleanLook).filter(function (l) {
        if (!l || seen[l.id]) {
          return false;
        }
        seen[l.id] = true;
        return true;
      });
    },

    all: function () {
      return Looks.builtIn().concat(Looks.custom());
    },

    get: function (id) {
      return Looks.all().filter(function (l) {
        return l.id === id;
      })[0] || null;
    },

    /* What the settings are right now, for the keys a look can carry. */
    current: function () {
      var out = {};
      Object.keys(KEYS).forEach(function (k) {
        out[k] = FB.Settings.values[k];
      });
      return cleanValues(out);
    },

    /* The keys a look would change, with the old and new value. Used for the preview before applying. */
    diff: function (look) {
      var now = Looks.current();
      return Object.keys(look.values).filter(function (k) {
        return now[k] !== look.values[k];
      }).map(function (k) {
        return { key: k, from: now[k], to: look.values[k] };
      });
    },

    apply: function (id) {
      var look = Looks.get(id);
      if (!look) {
        return false;
      }
      Object.keys(look.values).forEach(function (k) {
        FB.Settings.set(k, look.values[k]);
      });
      X.Store.update('looks', function (d) {
        d.last = id;
        return d;
      });
      X.Bus.emit('looks:applied', look);
      return true;
    },

    /* Save the current appearance as a new look. Returns null when the list is full. */
    saveCurrent: function (name) {
      var list = Looks.custom();
      if (list.length >= MAX_CUSTOM) {
        return null;
      }
      var used = list.map(function (l) {
        return +l.id.slice(1);
      });
      var next = (used.length ? Math.max.apply(null, used) : 0) + 1;
      var look = cleanLook({ id: 'c' + next, name: name, values: Looks.current() }, list.length);
      list.push(look);
      X.Store.update('looks', function (d) {
        d.custom = list;
        return d;
      });
      X.Bus.emit('looks:change');
      return look;
    },

    rename: function (id, name) {
      var list = Looks.custom();
      var look = list.filter(function (l) {
        return l.id === id;
      })[0];
      if (!look) {
        return false;
      }
      look.name = U.sanitizeText(name, NAME_MAX) || look.name;
      X.Store.update('looks', function (d) {
        d.custom = list;
        return d;
      });
      X.Bus.emit('looks:change');
      return true;
    },

    remove: function (id) {
      var list = Looks.custom();
      var kept = list.filter(function (l) {
        return l.id !== id;
      });
      if (kept.length === list.length) {
        return false;
      }
      X.Store.update('looks', function (d) {
        d.custom = kept;
        return d;
      });
      X.Bus.emit('looks:change');
      return true;
    },

    exportText: function (id) {
      var look = Looks.get(id);
      if (!look) {
        return '';
      }
      return JSON.stringify({ type: 'fb-look', v: 1, name: look.name, note: look.note, values: look.values });
    },

    /* Import a shared look. Unknown keys are dropped, numbers are clamped, and a file with nothing usable is refused. */
    importText: function (text) {
      if (typeof text !== 'string' || text.length > 4000) {
        return { ok: false, error: 'The file is too large or not text.' };
      }
      var data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        return { ok: false, error: 'This is not valid JSON.' };
      }
      if (!data || data.type !== 'fb-look' || typeof data.values !== 'object') {
        return { ok: false, error: 'This is not a look file.' };
      }
      var look = cleanLook({ id: 'c1', name: data.name, note: data.note, values: data.values }, 0);
      if (!look) {
        return { ok: false, error: 'The file has no appearance settings in it.' };
      }
      var saved = Looks.saveFrom(look);
      return saved ? { ok: true, look: saved } : { ok: false, error: 'You can keep up to ' + MAX_CUSTOM + ' looks.' };
    },

    saveFrom: function (look) {
      var list = Looks.custom();
      if (list.length >= MAX_CUSTOM) {
        return null;
      }
      var used = list.map(function (l) {
        return +l.id.slice(1);
      });
      look.id = 'c' + ((used.length ? Math.max.apply(null, used) : 0) + 1);
      list.push(look);
      X.Store.update('looks', function (d) {
        d.custom = list;
        return d;
      });
      X.Bus.emit('looks:change');
      return look;
    },

    /* A short description of what a look changes, in words. */
    describe: function (look) {
      var parts = [];
      var v = look.values;
      if (v.pipeColor !== undefined) {
        parts.push((FB.PIPE_COLOR_NAMES[v.pipeColor] || 'Green') + ' pipes');
      }
      if (v.randomPipeColors) {
        parts.push('random pipe colours');
      }
      if (v.saturation !== undefined && v.saturation !== 1) {
        parts.push(v.saturation === 0 ? 'no colour' : v.saturation < 1 ? 'softer colour' : 'richer colour');
      }
      if (v.vignette) {
        parts.push('vignette');
      }
      if (v.scanlines) {
        parts.push('scanlines');
      }
      if (v.rainbowBird) {
        parts.push('rainbow bird');
      }
      return parts.join(', ') || 'Small changes';
    }
  };

  X.Test.suite('looks', function (t) {
    var keepStore;
    var keepSettings;

    t.test('setup', function () {
      keepStore = X.Store.get('looks');
      keepSettings = Looks.current();
      X.Store.set('looks', { custom: [], last: null });
    });

    t.test('only appearance keys are accepted, and values are clamped', function (a) {
      var v = Looks.cleanValues({ pipeColor: 99, saturation: 7, gravity: 5, vignette: 'yes', brightness: 'x', __proto__: { evil: 1 } });
      a.eq(v.pipeColor, 14);
      a.eq(v.saturation, 2);
      a.eq(v.gravity, undefined);
      a.eq(v.vignette, false);
      a.eq(v.brightness, 0.6);
      a.eq(Looks.cleanValues(null).pipeColor, undefined);
    });

    t.test('built-in looks only touch appearance settings', function (a) {
      Looks.builtIn().forEach(function (l) {
        Object.keys(l.values).forEach(function (k) {
          a.ok(KEYS[k], l.id + ' changes ' + k);
        });
        a.ok(Object.keys(l.values).length >= 1);
      });
      a.eq(Looks.builtIn().length, 8);
    });

    t.test('applying a look writes the base settings', function (a) {
      a.ok(Looks.apply('mono'));
      a.eq(FB.Settings.values.saturation, 0);
      a.eq(FB.Settings.values.pipeColor, 4);
      a.ok(!Looks.apply('nope'));
      a.eq(X.Store.get('looks').last, 'mono');
    });

    t.test('diff lists only what would change', function (a) {
      Looks.apply('classic');
      var d = Looks.diff(Looks.get('mono'));
      var keys = d.map(function (x) {
        return x.key;
      });
      a.ok(keys.indexOf('saturation') >= 0);
      a.ok(keys.indexOf('pipeColor') >= 0);
      a.eq(Looks.diff(Looks.get('classic')).length, 0);
    });

    t.test('saving, renaming and removing custom looks', function (a) {
      Looks.apply('sunset');
      var made = Looks.saveCurrent('<b>My</b> sunset');
      a.ok(made);
      a.ok(made.name.indexOf('<') < 0);
      a.eq(made.values.pipeColor, 8);
      a.eq(Looks.custom().length, 1);
      a.ok(Looks.rename(made.id, 'Evening'));
      a.eq(Looks.get(made.id).name, 'Evening');
      a.ok(Looks.remove(made.id));
      a.ok(!Looks.remove(made.id));
      a.eq(Looks.custom().length, 0);
    });

    t.test('the custom list is limited and ids stay unique', function (a) {
      for (var i = 0; i < MAX_CUSTOM; i++) {
        a.ok(Looks.saveCurrent('L' + i));
      }
      a.eq(Looks.saveCurrent('one too many'), null);
      var ids = Looks.custom().map(function (l) {
        return l.id;
      });
      a.eq(new Set(ids).size, MAX_CUSTOM);
      Looks.remove(ids[0]);
      var again = Looks.saveCurrent('again');
      a.ok(ids.indexOf(again.id) < 0);
    });

    t.test('export and import round trip', function (a) {
      X.Store.set('looks', { custom: [], last: null });
      var text = Looks.exportText('candy');
      var r = Looks.importText(text);
      a.ok(r.ok);
      a.eq(r.look.values.pipeColor, 5);
      a.eq(r.look.values.rainbowBird, true);
    });

    t.test('hostile imports are refused or cleaned', function (a) {
      a.ok(!Looks.importText('not json').ok);
      a.ok(!Looks.importText('{"type":"other"}').ok);
      a.ok(!Looks.importText(JSON.stringify({ type: 'fb-look', values: { gravity: 9 } })).ok);
      a.ok(!Looks.importText('x'.repeat(5000)).ok);
      a.ok(!Looks.importText(null).ok);
      var r = Looks.importText(JSON.stringify({ type: 'fb-look', name: '<img src=x>', values: { saturation: 50, jumpStrength: 9 } }));
      a.ok(r.ok);
      a.eq(r.look.values.saturation, 2);
      a.eq(r.look.values.jumpStrength, undefined);
      a.ok(r.look.name.indexOf('<') < 0);
    });

    t.test('describe reads naturally', function (a) {
      a.eq(Looks.describe(Looks.get('mono')), 'White pipes, no colour');
      a.ok(Looks.describe(Looks.get('retro')).indexOf('scanlines') >= 0);
    });

    t.test('damaged saved looks are repaired', function (a) {
      X.Store.set('looks', { custom: ['x', { id: 'bad', name: 5, values: { pipeColor: 3 } }, { id: 'c2', values: {} }], last: null });
      var list = Looks.custom();
      a.eq(list.length, 1);
      a.eq(list[0].values.pipeColor, 3);
    });

    t.test('teardown', function () {
      X.Store.set('looks', keepStore);
      Object.keys(keepSettings).forEach(function (k) {
        FB.Settings.set(k, keepSettings[k]);
      });
    });
  });
})(window.FB);
