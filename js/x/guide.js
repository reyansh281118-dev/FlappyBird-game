/*
 * x/guide.js - Help Center content and search. Articles are plain data (title, topic, paragraphs, related features) so they can be
 * searched, linked from other screens and checked by tests: every related feature must exist and every article must be findable.
 */
(function (FB) {
  'use strict';

  var X = FB.X;
  var U = X.util;

  X.Store.define('guide', {
    version: 1,
    def: { read: [], tipIndex: 0 }
  });

  var TOPICS = ['Getting started', 'Playing', 'Extras', 'Your data', 'Comfort'];

  /* Every article: id, topic, title, body (paragraphs), feature (an Extras feature id that the article explains) and keywords. */
  var ARTICLES = [
    {
      id: 'controls-basics',
      topic: 'Getting started',
      title: 'How to flap',
      keywords: ['tap', 'click', 'space', 'keyboard', 'touch'],
      body: [
        'Tap the screen, click, or press Space or the Up arrow to flap. Each flap lifts the bird a little, and gravity pulls it down in between.',
        'Press P or Esc to pause. Any tap resumes. On a computer, right-click also pauses unless you turned that off in Settings.'
      ],
      feature: 'controls'
    },
    {
      id: 'first-round',
      topic: 'Getting started',
      title: 'Your first round',
      keywords: ['start', 'beginner', 'learn', 'tips'],
      body: [
        'Aim for the middle of each gap. Small, regular flaps work better than big ones.',
        'The Skill Trainer has short drills that teach rhythm, climbing and tight gaps one at a time.'
      ],
      feature: 'trainer'
    },
    {
      id: 'extras-dashboard',
      topic: 'Getting started',
      title: 'What is Extras?',
      keywords: ['dashboard', 'menu', 'features', 'search', 'favourites'],
      body: [
        'Extras is a dashboard of advanced features. Search it, filter by category, star the ones you use and find the latest ones under Recently used.',
        'Every feature is also on its own normal screen, and both places show the same data.'
      ],
      feature: null
    },
    {
      id: 'scoring',
      topic: 'Playing',
      title: 'Scoring and records',
      keywords: ['score', 'points', 'best', 'record', 'high score'],
      body: [
        'You score one point for every pipe pair you pass. Your best score is kept for each mode.',
        'The Hall of Fame keeps your best score, your longest round and the best score in each setting. Practice rounds and rounds flown by the AI never count.'
      ],
      feature: 'records'
    },
    {
      id: 'physics',
      topic: 'Playing',
      title: 'Changing how the bird moves',
      keywords: ['gravity', 'flap', 'physics', 'moon', 'heavy', 'floaty'],
      body: [
        'The Physics Lab holds profiles that change gravity, flap strength and fall speed. Classic is the original feel.',
        'The Lab also has tests that check a profile is playable before you use it.'
      ],
      feature: 'physics'
    },
    {
      id: 'weather',
      topic: 'Playing',
      title: 'Weather and fairness',
      keywords: ['rain', 'fog', 'wind', 'storm', 'snow', 'lightning'],
      body: [
        'Weather changes how a round looks and feels. Wind gusts push the bird, fog hides pipes far away and lightning flashes briefly.',
        'Weather is always fair: gusts stay small, fog never hides the next gap and lightning never strikes two times in quick succession.'
      ],
      feature: 'weather'
    },
    {
      id: 'worlds',
      topic: 'Playing',
      title: 'Generated worlds',
      keywords: ['seed', 'biome', 'world', 'layout', 'random'],
      body: [
        'The World Generator builds pipe layouts from a seed. The same seed always gives the same layout, so you can share a seed with a friend.',
        'Each biome has its own look and difficulty curve. The layout debugger shows how steep every climb is.'
      ],
      feature: 'worldgen'
    },
    {
      id: 'campaign',
      topic: 'Playing',
      title: 'The Campaign',
      keywords: ['missions', 'chapters', 'boss', 'stars', 'story'],
      body: [
        'The Campaign has six chapters. Each mission sets a goal: score points, collect items or survive for a time.',
        'Earn up to three stars per mission. Clear a mission to unlock the next, and finish a chapter by beating its boss.'
      ],
      feature: 'campaign'
    },
    {
      id: 'multiplayer',
      topic: 'Playing',
      title: 'Playing with friends on one device',
      keywords: ['hot seat', 'multiplayer', 'pass', 'friends', 'turns'],
      body: [
        'Local Multiplayer is hot-seat: two to four players take turns on the same layout, then the scores are compared.',
        'The player who starts rotates each round, so nobody always goes first. Everything stays on this device.'
      ],
      feature: 'multiplayer'
    },
    {
      id: 'tournaments',
      topic: 'Playing',
      title: 'Tournaments',
      keywords: ['bracket', 'knockout', 'league', 'round robin'],
      body: [
        'A tournament is a set of multiplayer matches. Knockout brackets use byes when the number of players is not a power of two.',
        'Leagues play everyone against everyone. Ties go to the better seed.'
      ],
      feature: 'tournament'
    },
    {
      id: 'training',
      topic: 'Playing',
      title: 'Medals in the Skill Trainer',
      keywords: ['drill', 'medal', 'bronze', 'silver', 'gold', 'practice'],
      body: [
        'Pass 40% of a drill for bronze, 75% for silver and finish it for gold. A medal never goes down.',
        'The trainer suggests the drill that will help most, and picks a different drill of the day.'
      ],
      feature: 'trainer'
    },
    {
      id: 'ai',
      topic: 'Extras',
      title: 'The AI Laboratory',
      keywords: ['bot', 'autopilot', 'benchmark', 'learning'],
      body: [
        'The AI Laboratory runs the bot on hidden rounds and reports its average score. It does not change your best scores.',
        'Use it to check whether a physics profile or a weather preset is too hard before you try it yourself.'
      ],
      feature: 'ai'
    },
    {
      id: 'editor',
      topic: 'Extras',
      title: 'Making your own levels',
      keywords: ['level', 'editor', 'draw', 'generate', 'share', 'import'],
      body: [
        'The Level Editor lets you drag pipe heights, generate patterns, and test play. The checker marks any climb that is too steep to make.',
        'Levels can be exported as small files and imported on another device. Imports are checked before they are saved.'
      ],
      feature: 'editor'
    },
    {
      id: 'replays',
      topic: 'Extras',
      title: 'Replays',
      keywords: ['watch', 'record', 'ghost', 'highlights'],
      body: [
        'Every round is recorded and can be watched again. Favourite a replay to keep it.',
        'The Replay Studio shows how full the library is, and its cleanup never removes favourites or personal bests.'
      ],
      feature: 'replaystudio'
    },
    {
      id: 'mods',
      topic: 'Extras',
      title: 'Mods are data, not code',
      keywords: ['mod', 'modding', 'install', 'safe', 'json'],
      body: [
        'A mod is a small data file that adds biomes, weather, physics profiles, levels or translated text.',
        'Mods cannot run code, cannot replace built-in content and are size-limited, so a bad mod cannot harm your game.'
      ],
      feature: 'mods'
    },
    {
      id: 'challenges',
      topic: 'Extras',
      title: 'Daily and weekly challenges',
      keywords: ['daily', 'weekly', 'seasonal', 'reward', 'coins'],
      body: [
        'New challenges appear every day, week and season. They are generated from the date, so they work offline.',
        'Claim the reward when a challenge is complete. Rewards are coins and XP, never anything that makes the game easier.'
      ],
      feature: 'challenges'
    },
    {
      id: 'birds',
      topic: 'Extras',
      title: 'Birds and abilities',
      keywords: ['skins', 'bird', 'ability', 'unlock', 'favourite'],
      body: [
        'Some birds change how a round plays, for example a lighter fall or a wider flap. The Bird Collection shows exactly what each one changes.',
        'Abilities are ignored in Hard mode, Worlds and custom levels, where the rules are fixed for fairness.'
      ],
      feature: 'birds'
    },
    {
      id: 'saves',
      topic: 'Your data',
      title: 'Saves and backups',
      keywords: ['save', 'backup', 'restore', 'export', 'import', 'slot'],
      body: [
        'Your progress lives on this device. The Save Manager has three slots, automatic backups and a file export you can keep elsewhere.',
        'Restoring always makes a safety backup of your current state first, so a wrong choice can be undone.'
      ],
      feature: 'savemgr'
    },
    {
      id: 'privacy',
      topic: 'Your data',
      title: 'Privacy',
      keywords: ['offline', 'privacy', 'online', 'account', 'network'],
      body: [
        'There are no accounts and no servers. The game works offline and nothing leaves your device unless you export a file yourself.',
        'Statistics, profiles and replays are stored locally and are included in your backups.'
      ],
      feature: 'savemgr'
    },
    {
      id: 'stats',
      topic: 'Your data',
      title: 'Reading your statistics',
      keywords: ['statistics', 'trend', 'average', 'median', 'csv'],
      body: [
        'The Statistics Center shows your average, median and score spread, and whether your latest rounds are above or below your first ones.',
        'The detailed history keeps the latest 400 rounds. You can download it as a CSV file.'
      ],
      feature: 'stats'
    },
    {
      id: 'colour-vision',
      topic: 'Comfort',
      title: 'Colour vision and contrast',
      keywords: ['colour blind', 'color', 'deuteranopia', 'protanopia', 'tritanopia', 'contrast'],
      body: [
        'The Accessibility Center has colour-vision filters, outlines for pipes and a marker for the gap. High contrast and large text are also there.',
        'Every colour pair used by Extras is checked against the WCAG contrast rules.'
      ],
      feature: 'access'
    },
    {
      id: 'audio',
      topic: 'Comfort',
      title: 'Sound and quiet hours',
      keywords: ['sound', 'volume', 'quiet', 'mute', 'music'],
      body: [
        'The Audio Studio has sound profiles and a mixer. Quiet hours lower the effects volume at the times you choose, for example at night.',
        'A sound check plays each effect so you can set the levels before a round.'
      ],
      feature: 'audio'
    },
    {
      id: 'language',
      topic: 'Comfort',
      title: 'Languages',
      keywords: ['hindi', 'english', 'translate', 'language'],
      body: [
        'The Language Center switches between English and Hindi. Text that is not translated yet appears in English.',
        'You can import a translation file to add more phrases, and a test language shows whether long text still fits.'
      ],
      feature: 'language'
    },
    {
      id: 'controls-more',
      topic: 'Comfort',
      title: 'Keys, gamepad and vibration',
      keywords: ['gamepad', 'controller', 'vibrate', 'haptics', 'remap', 'bind'],
      body: [
        'Add up to four extra flap keys and pause keys. A gamepad works too: button A or d-pad up flaps, Start pauses.',
        'Vibration can be set separately for flaps, points and crashes on phones that support it.'
      ],
      feature: 'controls'
    }
  ];

  /* One-line tips shown one at a time, in order. */
  var TIPS = [
    'Small, regular flaps are easier to control than big ones.',
    'Look at the next pipe, not the one you are passing.',
    'The Skill Trainer starts with a warm-up on wide gaps.',
    'You can star Extras features to keep them at the top of the dashboard.',
    'Your replays are kept automatically. Favourite the good ones.',
    'The same seed always makes the same world, so you can share a seed.',
    'Back up your game in the Save Manager before you clear your browser data.',
    'Quiet hours lower the sound at night without changing your volume setting.',
    'The AI Laboratory can tell you whether a physics profile is fair.',
    'Colour-vision filters never change the shape of the pipes.'
  ];

  var G = X.Guide = {
    TOPICS: TOPICS,

    articles: function () {
      return ARTICLES.slice();
    },

    get: function (id) {
      for (var i = 0; i < ARTICLES.length; i++) {
        if (ARTICLES[i].id === id) {
          return ARTICLES[i];
        }
      }
      return null;
    },

    byTopic: function (topic) {
      return ARTICLES.filter(function (a) {
        return a.topic === topic;
      });
    },

    /* Score an article for a query: title matches count most, then keywords, then the text. Every word must match somewhere. */
    score: function (article, query) {
      var words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
      if (!words.length) {
        return 0;
      }
      var title = article.title.toLowerCase();
      var keys = article.keywords.join(' ').toLowerCase();
      var body = article.body.join(' ').toLowerCase();
      var total = 0;
      for (var i = 0; i < words.length; i++) {
        var w = words[i];
        var s = 0;
        if (title.indexOf(w) >= 0) {
          s += 10;
        }
        if (keys.indexOf(w) >= 0) {
          s += 5;
        }
        if (body.indexOf(w) >= 0) {
          s += 2;
        }
        if (!s) {
          return 0;
        }
        total += s;
      }
      return total;
    },

    search: function (query) {
      return ARTICLES
        .map(function (a) {
          return { article: a, score: G.score(a, query) };
        })
        .filter(function (r) {
          return r.score > 0;
        })
        .sort(function (a, b) {
          return b.score - a.score || a.article.title.localeCompare(b.article.title);
        })
        .map(function (r) {
          return r.article;
        });
    },

    isRead: function (id) {
      return X.Store.get('guide').read.indexOf(id) >= 0;
    },

    markRead: function (id) {
      if (!G.get(id) || G.isRead(id)) {
        return false;
      }
      X.Store.update('guide', function (d) {
        d.read.push(id);
        return d;
      });
      return true;
    },

    progress: function () {
      var read = ARTICLES.filter(function (a) {
        return G.isRead(a.id);
      }).length;
      return { read: read, total: ARTICLES.length };
    },

    tips: function () {
      return TIPS.slice();
    },

    /* The next tip, remembering where we were so a tip is not repeated until all have been shown. */
    nextTip: function () {
      var d = X.Store.get('guide');
      var i = U.clamp(U.int(d.tipIndex, 0), 0, TIPS.length - 1);
      X.Store.update('guide', function (s) {
        s.tipIndex = (i + 1) % TIPS.length;
        return s;
      });
      return TIPS[i];
    },

    resetRead: function () {
      X.Store.update('guide', function (d) {
        d.read = [];
        return d;
      });
    }
  };

  X.Test.suite('guide', function (t) {
    var keep;

    t.test('setup', function () {
      keep = X.Store.get('guide');
      G.resetRead();
    });

    t.test('every article is complete and has a unique id', function (a) {
      var seen = {};
      G.articles().forEach(function (art) {
        a.ok(!seen[art.id], 'duplicate ' + art.id);
        seen[art.id] = true;
        a.ok(art.title.length > 3);
        a.ok(art.body.length >= 1);
        a.ok(art.keywords.length >= 2, art.id + ' needs keywords');
        a.ok(TOPICS.indexOf(art.topic) >= 0, art.id + ' has an unknown topic');
      });
    });

    t.test('every topic has articles', function (a) {
      TOPICS.forEach(function (topic) {
        a.ok(G.byTopic(topic).length >= 1, topic);
      });
    });

    t.test('related features exist in the registry', function (a) {
      G.articles().forEach(function (art) {
        if (art.feature) {
          a.ok(X.Registry.get(art.feature), art.id + ' points at a missing feature: ' + art.feature);
        }
      });
    });

    t.test('every article can be found by its own title', function (a) {
      G.articles().forEach(function (art) {
        var found = G.search(art.title).map(function (x) {
          return x.id;
        });
        a.ok(found.indexOf(art.id) >= 0, art.id);
      });
    });

    t.test('search ranks title matches first and needs every word', function (a) {
      var hits = G.search('weather');
      a.eq(hits[0].id, 'weather');
      a.eq(G.search('weather zzzzzz').length, 0);
      a.eq(G.search('').length, 0);
      a.ok(G.search('GAMEPAD').length >= 1);
    });

    t.test('reading progress', function (a) {
      a.eq(G.progress().read, 0);
      a.ok(G.markRead('weather'));
      a.ok(!G.markRead('weather'));
      a.ok(!G.markRead('nope'));
      a.eq(G.progress().read, 1);
      a.ok(G.isRead('weather'));
    });

    t.test('tips cycle without repeating until all are shown', function (a) {
      X.Store.set('guide', { read: [], tipIndex: 0 });
      var seen = {};
      for (var i = 0; i < G.tips().length; i++) {
        seen[G.nextTip()] = true;
      }
      a.eq(Object.keys(seen).length, G.tips().length);
      a.eq(G.nextTip(), G.tips()[0]);
    });

    t.test('a damaged tip index is repaired', function (a) {
      X.Store.set('guide', { read: [], tipIndex: 'x' });
      a.eq(G.nextTip(), G.tips()[0]);
      X.Store.set('guide', { read: [], tipIndex: 999 });
      a.eq(G.nextTip(), G.tips()[G.tips().length - 1]);
    });

    t.test('teardown', function () {
      X.Store.set('guide', keep);
    });
  });
})(window.FB);
