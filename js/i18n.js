/*
 * i18n.js - simple English / Hindi support for menus and help.
 * Add more languages by extending FB.I18n.strings.
 */
(function (FB) {
  'use strict';
  var LANG_KEY = 'flappybird.lang';
  var strings = {
    en: {
      play: 'Play', settings: 'Settings', worlds: 'Worlds', help: 'Help',
      medals: 'Medals', collection: 'Birds', stats: 'Statistics',
      backup: 'Backup Progress', restore: 'Restore Progress',
      tutorialTitle: 'How to Play', tutorialText: 'Tap, click or press Space to flap. Avoid the pipes!',
      tutorialOk: 'Got it',
      vibration: 'Vibration', colorBlind: 'Colour-blind mode', oneHanded: 'One-handed mode', biggerButtons: 'Bigger buttons',
      weekly: 'Weekly Event', customWorld: 'Custom World', newMedal: 'New Medal'
    },
    hi: {
      play: 'खेलें', settings: 'सेटिंग्स', worlds: 'वर्ल्ड्स', help: 'मदद',
      medals: 'मेडल्स', collection: 'पक्षी', stats: 'आँकड़े',
      backup: 'प्रगति बैकअप', restore: 'प्रगति पुनर्स्थापित',
      tutorialTitle: 'कैसे खेलें', tutorialText: 'फ्लैप करने के लिए टैप करें, क्लिक करें या स्पेस दबाएं। पाइपों से बचें!',
      tutorialOk: 'समझ गया',
      vibration: 'वाइब्रेशन', colorBlind: 'कलर-ब्लाइंड मोड', oneHanded: 'वन-हैंडेड मोड', biggerButtons: 'बड़े बटन',
      weekly: 'साप्ताहिक इवेंट', customWorld: 'कस्टम वर्ल्ड', newMedal: 'नया मेडल'
    }
  };
  var lang = 'en';
  try { lang = localStorage.getItem(LANG_KEY) || 'en'; } catch (e) {}
  if (!strings[lang]) lang = 'en';

  FB.I18n = {
    lang: function () { return lang; },
    set: function (l) {
      if (!strings[l]) return;
      lang = l;
      try { localStorage.setItem(LANG_KEY, l); } catch (e) {}
      if (FB.Menu && FB.Menu.refresh) FB.Menu.refresh();
    },
    t: function (k) { return (strings[lang] && strings[lang][k]) || (strings.en[k]) || k; },
    strings: strings
  };
})(window.FB);
