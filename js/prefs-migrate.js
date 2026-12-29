/* One time: replay preferences used to live in their own localStorage keys; they are now ordinary settings. */
(function () {
  'use strict';
  var FB = window.FB, DONE = 'flappybird.prefs.v2';
  try {
    if (localStorage.getItem(DONE)) return;
    if (localStorage.getItem('flappybird.replay.enabled') === '0') FB.Settings.set('replayRecord', false);
    if (localStorage.getItem('flappybird.replay.crashcam') === '1') FB.Settings.set('replayCrashCam', true);
    var lim = JSON.parse(localStorage.getItem('flappybird.replay.limits') || 'null');
    if (lim && lim.count > 0) FB.Settings.set('replayKeep', lim.count);
    if (lim && lim.mb > 0) FB.Settings.set('replayMb', lim.mb);
    localStorage.setItem(DONE, '1');
  } catch (e) { /* ignore */ }
})();
