/*
 * x/l10n.js - localization for the Extras screens. Phrase based: every visible string passes through X.tr(), which looks the English text up
 * in the dictionary of the current language (the same language the base game uses). Numbers inside a phrase are normalised ("3 of 87 stars" is
 * looked up as "# of # stars"). Strings seen on screen but missing from the dictionary are collected so a translator can fill them in
 * (Localization Center) and export or import a language file. A pseudo-language (accented, 35% longer) tests layouts.
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;
  X.Store.define('l10n', { version: 1, def: { custom: {}, pseudo: false } });

  var phrases = X.phrases = { hi: {} }, seen = {}, seenCount = 0, MAX_SEEN = 3000, MAX_ENTRIES = 4000;
  var cacheKey = '';
  function hasLetters(s) { return /[A-Za-z]{2}/.test(s); }
  function norm(s) { var nums = []; var k = s.replace(/\d+(?:[.,]\d+)?/g, function (m) { nums.push(m); return '#'; }); return { key: k, nums: nums }; }
  function fill(t, nums) { var i = 0; return t.indexOf('#') < 0 ? t : t.replace(/#/g, function () { return i < nums.length ? nums[i++] : '#'; }); }
  function pseudo(s) {
    var map = { a: 'á', e: 'é', i: 'í', o: 'ö', u: 'ü', c: 'ç', n: 'ñ', y: 'ý', A: 'Å', E: 'É', I: 'Î', O: 'Ø', U: 'Û', S: 'Š' }, out = s.replace(/[aeioucnyAEIOUS]/g, function (c) { return map[c]; });
    var pad = Math.ceil(out.length * 0.35); return '[' + out + ' ' + new Array(pad + 1).join('~') + ']';
  }

  var L = X.L10n = {
    MAX_ENTRIES: MAX_ENTRIES,
    languages: function () { var l = Object.keys((FB.I18n && FB.I18n.strings) || { en: 1 }); return l.concat(X.Store.get('l10n').pseudo ? ['pseudo'] : []); },
    names: { en: 'English', hi: 'हिन्दी', pseudo: 'Pseudo (layout test)' },
    current: function () { return X.Store.get('l10n').pseudo && window.__fbxPseudo ? 'pseudo' : X.lang(); },
    setPseudo: function (on) { window.__fbxPseudo = !!on; X.Store.update('l10n', function (s) { s.pseudo = !!on || s.pseudo; return s; }); X.Bus.emit('l10n:change'); },
    dict: function (lang) { return phrases[lang] || (phrases[lang] = {}); },
    /* add phrases (from a language file or a mod); returns how many were accepted */
    add: function (lang, dict) {
      if (!/^[a-z]{2,3}$/.test(lang) || !U.isObj(dict)) return 0; var d = L.dict(lang), n = 0;
      Object.keys(dict).forEach(function (k) { var v = dict[k]; if (typeof v !== 'string' || !v.trim() || k.length > 160 || v.length > 240 || !hasLetters(k)) return; if (!d[k] && Object.keys(d).length >= MAX_ENTRIES) return; d[U.sanitizeText(k, 160) === k ? k : U.sanitizeText(k, 160)] = U.sanitizeText(v, 240); n++; });
      return n;
    },
    tr: function (text) {
      if (typeof text !== 'string' || text.length < 2 || text.length > 160 || !hasLetters(text)) return text;
      if (!seen[text] && seenCount < MAX_SEEN) { seen[text] = 1; seenCount++; }             // every phrase shown is remembered, translated or not
      var lang = L.current(); if (lang === 'pseudo') return pseudo(text); var d = phrases[lang]; if (lang === 'en' || !d) return text;
      var hit = d[text]; if (hit) return hit; var n = norm(text); hit = n.nums.length ? d[n.key] : null; return hit ? fill(hit, n.nums) : text;
    },
    seen: function () { return Object.keys(seen); },
    /* strings seen on screen that the language does not have yet (dynamic numbers collapsed to #) */
    missing: function (lang) { var d = L.dict(lang), out = {}; Object.keys(seen).forEach(function (s) { var n = norm(s).key; if (!d[s] && !d[n]) out[n] = 1; }); return Object.keys(out).sort(); },
    coverage: function (lang) { var all = {}, d = L.dict(lang); Object.keys(seen).forEach(function (s) { all[norm(s).key] = 1; }); var total = Object.keys(all).length, have = Object.keys(all).filter(function (k) { return d[k]; }).length; return { total: total, have: have, frac: total ? have / total : 1 }; },
    /* a translator's custom entries are stored and re-applied at start-up */
    saveCustom: function (lang, dict) { var n = L.add(lang, dict); if (!n) return 0; X.Store.update('l10n', function (s) { var c = s.custom[lang] = s.custom[lang] || {}; Object.keys(dict).forEach(function (k) { if (typeof dict[k] === 'string' && dict[k].trim() && k.length <= 160 && Object.keys(c).length < MAX_ENTRIES) c[k] = U.sanitizeText(dict[k], 240); }); return s; }); X.Bus.emit('l10n:change'); return n; },
    exportFile: function (lang, onlyMissing) { var d = L.dict(lang), out = {}; if (onlyMissing) L.missing(lang).forEach(function (k) { out[k] = ''; }); else Object.keys(d).forEach(function (k) { out[k] = d[k]; }); return JSON.stringify({ type: 'fb-l10n', v: 1, lang: lang, phrases: out }, null, 1); },
    importFile: function (text) {
      if (typeof text !== 'string' || text.length > 200000) return { ok: false, error: 'File too large.' }; var o; try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'Not valid JSON.' }; }
      if (!U.isObj(o) || o.type !== 'fb-l10n' || !/^[a-z]{2,3}$/.test(String(o.lang)) || !U.isObj(o.phrases)) return { ok: false, error: 'Not a language file.' }; var n = L.saveCustom(o.lang, o.phrases); return n ? { ok: true, lang: o.lang, count: n } : { ok: false, error: 'No usable phrases.' };
    },
    format: function (n) { var lang = X.lang(); try { return new Intl.NumberFormat(lang === 'hi' ? 'en-IN' : undefined).format(n); } catch (e) { return String(n); } },
    reset: function () { seen = {}; seenCount = 0; }
  };
  X.tr = L.tr;

  /* ------------------------------------------------------ built-in Hindi */
  L.add('hi', {
    'Back': 'वापस', 'Close': 'बंद करें', 'Cancel': 'रद्द करें', 'OK': 'ठीक है', 'Save': 'सहेजें', 'Delete': 'हटाएं', 'Remove': 'हटाएं', 'Edit': 'संपादित करें', 'Rename': 'नाम बदलें', 'Copy': 'कॉपी करें', 'Reset': 'रीसेट', 'Apply': 'लागू करें', 'Applied': 'लागू', 'In use': 'उपयोग में',
    'Play': 'खेलें', 'Try': 'आज़माएं', 'Use': 'उपयोग करें', 'Retry': 'फिर कोशिश करें', 'Continue': 'जारी रखें', 'Start': 'शुरू करें', 'Next': 'अगला', 'Next mission': 'अगला मिशन', 'Map': 'मानचित्र', 'Done': 'हो गया', 'Ready': 'तैयार', 'Import': 'आयात करें', 'Export': 'निर्यात करें', 'Install': 'इंस्टॉल करें',
    'Enabled': 'चालू', 'Search': 'खोजें', 'All': 'सभी', 'Favourites': 'पसंदीदा', 'Recently used': 'हाल में उपयोग किया गया', 'Extras': 'एक्स्ट्रा', 'Unavailable': 'उपलब्ध नहीं', 'Status': 'स्थिति', 'Progress': 'प्रगति', 'Rules': 'नियम', 'Format': 'प्रारूप', 'Quality': 'गुणवत्ता', 'Seed': 'सीड', 'Biome': 'बायोम', 'Pass': 'सफल', 'Fail': 'असफल',
    'Physics Lab': 'भौतिकी प्रयोगशाला', 'World Generator': 'वर्ल्ड जनरेटर', 'Weather Laboratory': 'मौसम प्रयोगशाला', 'Local Multiplayer': 'लोकल मल्टीप्लेयर', 'Tournament Center': 'टूर्नामेंट केंद्र', 'AI Laboratory': 'एआई प्रयोगशाला', 'Level Editor': 'लेवल एडिटर', 'Level library': 'लेवल लाइब्रेरी', 'Modding Center': 'मॉड केंद्र', 'Audio Studio': 'ऑडियो स्टूडियो',
    'Accessibility Center': 'सुगम्यता केंद्र', 'Campaign Center': 'अभियान केंद्र', 'Challenges Center': 'चुनौती केंद्र', 'Achievement Center': 'उपलब्धि केंद्र',
    'Presets': 'प्रीसेट', 'Tune': 'ट्यून', 'Fairness': 'निष्पक्षता', 'Players': 'खिलाड़ी', 'Match': 'मैच', 'History': 'इतिहास', 'Setup': 'सेटअप', 'Bracket': 'ब्रैकेट', 'Bot': 'बॉट', 'Benchmark': 'बेंचमार्क', 'Library': 'लाइब्रेरी', 'Editor': 'संपादक', 'Generate': 'बनाएं', 'Files': 'फ़ाइलें',
    'Profiles': 'प्रोफ़ाइल', 'Mixer': 'मिक्सर', 'Sound check': 'ध्वनि जाँच', 'Quiet hours': 'शांत घंटे', 'Visual': 'दृश्य', 'Input': 'इनपुट', 'Contrast': 'कंट्रास्ट', 'Daily': 'दैनिक', 'Weekly': 'साप्ताहिक', 'Seasonal': 'मौसमी', 'Create': 'बनाएं', 'Create level': 'लेवल बनाएं',
    'Clear sky': 'साफ़ आसमान', 'Light breeze': 'हल्की हवा', 'Overcast': 'बादल छाए', 'Morning mist': 'सुबह की धुंध', 'Dense fog': 'घना कोहरा', 'Drizzle': 'फुहार', 'Rain': 'बारिश', 'Thunderstorm': 'आँधी-तूफ़ान', 'Snowfall': 'बर्फ़बारी', 'Blizzard': 'बर्फ़ीला तूफ़ान', 'Sandstorm': 'रेतीला तूफ़ान', 'Autumn winds': 'पतझड़ की हवाएँ', 'Spring showers': 'वसंत की बौछारें', 'Summer haze': 'गर्मी की धुंध',
    'Meadow': 'घास का मैदान', 'Desert': 'रेगिस्तान', 'Arctic': 'आर्कटिक', 'Forest': 'जंगल', 'Candy Hills': 'कैंडी पहाड़ियाँ', 'Volcano': 'ज्वालामुखी', 'Deep Sea': 'गहरा समुद्र', 'Cloud Realm': 'बादलों का लोक', 'Night Swamp': 'रात का दलदल',
    'Difficulty': 'कठिनाई', 'Fog': 'कोहरा', 'Clouds': 'बादल', 'Wind gusts': 'हवा के झोंके', 'Season and time': 'मौसम और समय', 'Day and night cycle': 'दिन-रात का चक्र', 'Use Weather Lab': 'मौसम प्रयोगशाला का उपयोग करें', 'Presets and effects': 'प्रीसेट और प्रभाव',
    'Rounds per player': 'प्रति खिलाड़ी राउंड', 'Start match': 'मैच शुरू करें', 'New player': 'नया खिलाड़ी', 'Match complete': 'मैच पूरा', 'Rematch': 'दोबारा खेलें', 'Start tournament': 'टूर्नामेंट शुरू करें', 'Play next match': 'अगला मैच खेलें', 'Champion': 'विजेता',
    'Watch the bot fly': 'बॉट को उड़ते देखें', 'Run benchmark': 'बेंचमार्क चलाएं', 'Forget learning': 'सीखा हुआ भूलें', 'Average score': 'औसत स्कोर', 'Cancel ': 'रद्द करें',
    'Campaign map': 'अभियान मानचित्र', 'Reset campaign progress': 'अभियान की प्रगति रीसेट करें', 'Mission complete': 'मिशन पूरा', 'Not yet': 'अभी नहीं', 'Daily challenges': 'दैनिक चुनौतियाँ', 'Claimed': 'प्राप्त', '# of # stars': '# में से # सितारे', '# of # unlocked': '# में से # अनलॉक', '# of # rounds': '# में से # राउंड',
    'Sound profiles': 'ध्वनि प्रोफ़ाइल', 'Which sounds play': 'कौन सी आवाज़ें बजें', 'Sound effects': 'ध्वनि प्रभाव', 'Music': 'संगीत', 'Effects volume': 'प्रभाव की आवाज़', 'Music volume': 'संगीत की आवाज़', 'Pitch': 'पिच', 'Vibration strength': 'कंपन की ताकत', 'Silent': 'शांत', 'Balanced': 'संतुलित', 'Night': 'रात',
    'High contrast screens': 'उच्च कंट्रास्ट स्क्रीन', 'Large text': 'बड़ा टेक्स्ट', 'Reduce motion': 'गति कम करें', 'Hold to flap': 'पकड़कर फ्लैप करें', 'Game speed': 'खेल की गति', 'Colour vision': 'रंग दृष्टि', 'One-tap profiles': 'एक-टैप प्रोफ़ाइल', 'Low vision': 'कम दृष्टि', 'Calm visuals': 'शांत दृश्य', 'Defaults': 'डिफ़ॉल्ट',
    'Installed': 'इंस्टॉल किए गए', 'Install a mod': 'मॉड इंस्टॉल करें', 'Examples': 'उदाहरण', 'Format guide': 'प्रारूप गाइड', 'My Levels': 'मेरे लेवल', 'Draw your level': 'अपना लेवल बनाएं', 'Test play': 'टेस्ट प्ले', 'Save to My Levels': 'मेरे लेवल में सहेजें', 'Undo': 'पूर्ववत', 'Redo': 'फिर से करें',
    'Language': 'भाषा', 'Translate': 'अनुवाद करें', 'Coverage': 'कवरेज'
  });

  /* re-apply a translator's saved entries */
  Object.keys(X.Store.get('l10n').custom || {}).forEach(function (lang) { L.add(lang, X.Store.get('l10n').custom[lang]); });
  FB.I18n && (L.baseKeys = function () { return Object.keys(FB.I18n.strings.en); });

  X.Test.suite('l10n', function (t) {
    t.test('English passes through; digits-only and tiny strings are untouched', function (a) { a.eq(X.tr('Back'), 'Back'); a.eq(X.tr('12'), '12'); a.eq(X.tr('x'), 'x'); a.eq(X.tr(5), 5); });
    t.test('Hindi lookup, number normalisation and Hindi in buttons', function (a) {
      var keep = FB.I18n.lang(); FB.I18n.set('hi'); a.eq(X.tr('Back'), 'वापस'); a.eq(X.tr('3 of 87 stars'), '3 में से 87 सितारे'); a.eq(X.tr('Unknown phrase xyz'), 'Unknown phrase xyz'); var b = X.Kit.btn('Play', function () {}); a.eq(b.textContent, 'खेलें'); a.eq(X.Kit.el('p', null, 'Seed').textContent, 'सीड'); FB.I18n.set(keep);
    });
    t.test('untranslated strings are collected and counted as missing', function (a) {
      var keep = FB.I18n.lang(); L.reset(); FB.I18n.set('hi'); X.tr('Totally new phrase 7'); X.tr('Back'); a.ok(L.missing('hi').indexOf('Totally new phrase #') >= 0); a.eq(L.missing('hi').indexOf('Back'), -1); var c = L.coverage('hi'); a.ok(c.total >= 2 && c.have >= 1 && c.frac < 1); FB.I18n.set(keep);
    });
    t.test('pseudo-language is longer and marks every string', function (a) { var keep = window.__fbxPseudo; window.__fbxPseudo = true; X.Store.update('l10n', function (s) { s.pseudo = true; return s; }); var p = X.tr('Settings'); a.ok(p.length > 'Settings'.length * 1.3 && p.charAt(0) === '['); window.__fbxPseudo = keep; X.Store.update('l10n', function (s) { s.pseudo = false; return s; }); a.eq(X.tr('Settings'), 'Settings'); });
    t.test('language files: export, import, validation and limits', function (a) {
      var keepS = X.Store.get('l10n'), txt = JSON.stringify({ type: 'fb-l10n', lang: 'xx', phrases: { 'Hello world': 'Salut <b>monde</b>', 'ab': '', '12': 'x', 'Long': 'y'.repeat(500) } }); var r = L.importFile(txt); a.ok(r.ok); a.eq(r.count, 1); a.ok(L.dict('xx')['Hello world'].indexOf('<') < 0); a.eq(L.importFile('{"type":"x"}').ok, false); a.eq(L.importFile('x').ok, false); a.eq(L.importFile(JSON.stringify({ type: 'fb-l10n', lang: 'Bad!', phrases: {} })).ok, false);
      var ex = JSON.parse(L.exportFile('xx')); a.eq(ex.lang, 'xx'); a.ok(ex.phrases['Hello world']); delete phrases.xx; X.Store.set('l10n', keepS);
    });
    t.test('dictionary growth is capped', function (a) { var big = {}; for (var i = 0; i < MAX_ENTRIES + 50; i++) big['Phrase number ' + i] = 'v' + i; var n = L.add('yy', big); a.ok(Object.keys(L.dict('yy')).length <= MAX_ENTRIES); delete phrases.yy; });
  });
})(window.FB);
