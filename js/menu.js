/*
 * menu.js - web-port addition: the main menu and its screens, built from the PNG buttons in assets/ui/.
 *   Home (best score, sound, settings shortcut, Play, bottom navigation), Bird Collection, World & Environment,
 *   Statistics, Achievements, the pause menu, and the game-over buttons (Restart, Menu, Statistics).
 * The game itself is still the canvas engine; the home screen keeps its title and bird, but the old canvas
 * buttons are replaced by these (game over keeps the original panel artwork).
 */
(function (FB) {
  'use strict';
  var P = FB.Game.prototype, R = FB.Game.rect, C = FB.C, S = FB.Settings;
  var A = 'assets/ui/';
  var game, root, canvas, cur = null, busy = false;
  var $ = {};                                         // layer elements

  /* ------------------------------------------------------------------ helpers */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function plain(n) { n = Math.round(n * 100) / 100; return String(n); }
  function img(path, alt) { var i = el('img'); i.src = A + path + '.png'; i.alt = alt || ''; i.draggable = false; return i; }
  function act(fn) {                                  // one action at a time: no double taps
    if (busy) return; busy = true; setTimeout(function () { busy = false; }, 280);
    try { if (FB.Audio && FB.Audio.unlock) FB.Audio.unlock(); } catch (e) { /* ignore */ }
    fn();
    if (document.activeElement && document.activeElement.blur && document.activeElement !== document.body) document.activeElement.blur();
    if (!cur && canvas) { try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  /* B('buttons/navigation/play_button', 'play', 'Play', fn) */
  function B(file, kind, label, fn, cls) {
    var b = el('button', 'mb mb-' + kind + (cls ? ' ' + cls : '')); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label;
    b.appendChild(img(file, '')); b.addEventListener('click', function (e) { e.stopPropagation(); if (!b.disabled) act(fn); });
    b._file = file; return b;
  }
  function setFile(b, file) { if (b._file !== file) { b._file = file; b.firstChild.src = A + file + '.png'; } }
  function toast(msg) {
    var host = cur ? cur.el : root, t = el('div', 'm-toast', msg); host.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('on'); });
    setTimeout(function () { t.classList.remove('on'); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300); }, 1800);
  }
  function applyToGame() {
    game.loadSettings();
    if (game.gameState === 'HOME') { game.resetGame(); game.transitionAlpha = 0; game.isFadingOut = false; }
  }
  function ico(name, size) { var i = img('icons/' + name + '_icon', ''); if (size) { i.style.width = size + 'px'; i.style.height = size + 'px'; } return i; }
  function fmtTime(sec) { sec = Math.round(sec); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return h ? h + ' h ' + m + ' min' : m ? m + ' min ' + (sec % 60) + ' s' : sec + ' s'; }
  function dateText(at) { if (!at) return ''; var d = new Date(at); return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }

  /* ------------------------------------------------------------------ canvas side: hide the old canvas buttons */
  function dprOf() { return canvas.width / Math.max(1, canvas.clientWidth || window.innerWidth); }
  function uScale() { return clamp(window.innerHeight / 760, 0.6, 1); }
  function homeGeom(g) {
    var dpr = dprOf(), u = uScale(), w = 280 * u, h = w * 168 / 560, classic = g.classicMenu();
    var topPx = classic ? g.systemBarTop + C.MENU_RATE_Y * g.scale : g.systemBarTop + g.getPlayableHeight() * 0.5;
    return { w: w, h: h, top: topPx / dpr, dpr: dpr };
  }
  P.drawHomeScreen = function () {
    var bm = this.bm, classic = this.classicMenu();
    var titleY = classic ? this.systemBarTop + C.MENU_TITLE_Y * this.scale : this.getPlayableHeight() * 0.22 + this.systemBarTop;
    this.drawFitted(bm.title, titleY);
    var g = homeGeom(this), W = this.screenWidth, l = (W - g.w * g.dpr) / 2, t = g.top * g.dpr;
    R.set(this.playButtonRect, l, t, l + g.w * g.dpr, t + g.h * g.dpr);            // keeps Enter / Space working
    R.empty(this.scoreButtonRect); R.empty(this.rateButtonRect); R.empty(this.settingsButtonRect);
  };
  var baseOver = P.drawGameOverScreen;
  P.drawGameOverScreen = function () {
    var self = this, bm = this.bm, drawBtn = this.drawButton, hide = this.S.hideSettingsIcon;
    this.drawButton = function (bitmap) { if (bitmap === bm.playButton || bitmap === bm.scoreButton) return; return drawBtn.apply(self, arguments); };
    this.S.hideSettingsIcon = true;
    try { baseOver.apply(this, arguments); } finally { this.drawButton = drawBtn; this.S.hideSettingsIcon = hide; }
    R.empty(this.settingsButtonRect);
  };
  P.drawPauseButton = function () { R.empty(this.pauseButtonRect); };
  P.drawPauseOverlay = function () {                  // dim only; the buttons are in the page
    var ctx = this.ctx, fade = 1 - (1 - this.pauseFade) * (1 - this.pauseFade);
    ctx.globalAlpha = Math.round(C.PAUSE_DIM_ALPHA * fade) / 255; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, this.screenWidth, this.screenHeight); ctx.globalAlpha = 1;
  };

  /* ------------------------------------------------------------------ game actions */
  function startGame() {
    if (game.gameState !== 'HOME') return;
    game.feel('button'); game.playSound('swooshing'); game.gameState = 'TRANSITION_TO_WAITING'; game.isFadingOut = true;
  }
  function restartRound() {                           // from the pause menu
    if (FB.Achievements.abandon) FB.Achievements.abandon();
    game.isPaused = false; game.loadSettings(); game.resetGame(); game.gameState = 'WAITING'; game.transitionAlpha = 0;
  }
  function goHome() {                                 // from the pause menu
    if (FB.Achievements.abandon) FB.Achievements.abandon();
    game.isPaused = false; game.loadSettings(); game.resetGame();
    game.gameState = 'HOME'; game.transitionAlpha = 0; game.isFadingOut = false; game.isRestarting = false; game.returningHome = false;
  }
  function gameOverRestart() { if (!game.isRestarting) { game.feel('button'); game.playSound('swooshing'); game.isRestarting = true; } }
  function gameOverHome() {
    if (game.isRestarting) return;
    game.playSound('swooshing'); game.returnHoldSec = game.transitionAlpha > 0 ? 0 : 0.3; game.returningHome = true; game.isRestarting = true;
  }
  function openSettings() { if (cur) return; game.settingsOpening = true; game.onOpenSettings(); }

  /* ------------------------------------------------------------------ screens */
  function makeScreen(title, extraClass) {
    var s = el('div', 'm-screen ' + (extraClass || '')), head = el('div', 'm-head');
    head.appendChild(B('buttons/navigation/back_button', 'sq', 'Back', close));
    var t = el('div', 'm-title', title); head.appendChild(t); head.appendChild(el('div'));
    var body = el('div', 'm-body'), wrap = el('div', 'm-wrap'); body.appendChild(wrap);
    s.appendChild(head); s.appendChild(body);
    return { el: s, body: wrap, scroll: body, destroy: null, refresh: null };
  }
  function open(name) {
    if (cur || !SCREENS[name]) return;
    cur = SCREENS[name](); cur.name = name; root.appendChild(cur.el);
    if (FB.Nav) FB.Nav.push(navClose);
    if (cur.after) cur.after();
  }
  function navClose() { var dlg = root.querySelector('.m-scrim'); if (dlg) dlg.parentNode.removeChild(dlg); else closeRaw(); }
  function close() { if (FB.Nav) FB.Nav.pop(navClose); closeRaw(); }
  function closeRaw() {
    if (!cur) return;
    var c = cur; cur = null;
    if (c.destroy) c.destroy();
    if (c.el.parentNode) c.el.parentNode.removeChild(c.el);
    if (game.settingsOpening) game.settingsOpening = false;
    try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function dialog(build) {                            // returns {close}
    var scrim = el('div', 'm-scrim'), box = el('div', 'm-dialog'); scrim.appendChild(box);
    function end() { if (FB.Nav) FB.Nav.pop(navClose); if (scrim.parentNode) scrim.parentNode.removeChild(scrim); }
    scrim.addEventListener('click', function (e) { if (e.target === scrim) end(); });
    build(box, end); (cur ? cur.el : root).appendChild(scrim); if (FB.Nav) FB.Nav.push(navClose);
    return { close: end, el: scrim };
  }

  /* ---- Bird Collection ---- */
  function skinOrder() {
    return FB.Skins.list.slice().sort(function (x, y) { var gx = x.id >= 15 ? 0 : x.id ? 1 : -1, gy = y.id >= 15 ? 0 : y.id ? 1 : -1; return gx - gy || x.id - y.id; });
  }
  var RARITY = { bronze: ['Uncommon', 'r-uncommon'], silver: ['Rare', 'r-rare'], gold: ['Epic', 'r-epic'], platinum: ['Legendary', 'r-legendary'] };
  function rarityOf(sk) {
    if (!sk.unlock) return ['Common', 'r-common'];
    var a = FB.Achievements.byId(sk.unlock); return (a && RARITY[a.medal]) || ['Common', 'r-common'];
  }
  function buildCollection() {
    var sc = makeScreen('Bird Collection'), order = skinOrder(), viewing = FB.Skins.byId(S.values.skin) ? S.values.skin : 0;
    var stage = el('div', 'm-stage'), pw = el('div', 'm-prevwrap'), host = el('div', 'm-preview');
    host.appendChild(B('buttons/collection/close_preview_button', 'small', 'Close preview', function () { host.classList.remove('big'); }));
    var prev = B('buttons/collection/previous_bird_button', 'sq', 'Previous bird', function () { step(-1); }, 'm-arrow l');
    var next = B('buttons/collection/next_bird_button', 'sq', 'Next bird', function () { step(1); }, 'm-arrow r');
    pw.appendChild(host); pw.appendChild(prev); pw.appendChild(next);
    host.addEventListener('click', function (e) { if (!host.classList.contains('big') && !e.target.closest('.mb')) host.classList.add('big'); });
    var info = el('div', 'm-info'), name = el('div', 'm-name'), chips = el('div'), rar = el('span', 'm-chip'), ab = el('div', 'm-muted'), req = el('div', 'm-muted');
    chips.appendChild(rar);
    var equip = B('buttons/collection/equip_button', 'pill', 'Equip', function () {
      var sk = FB.Skins.byId(viewing); if (!sk || !FB.Skins.unlocked(sk) || S.values.skin === sk.id) return;
      S.set('skin', sk.id); applyToGame(); toast(sk.name + ' equipped'); refresh();
    });
    var buy = B('buttons/collection/unlock_button', 'pill', 'Unlock with coins', function () {
      var sk = FB.Skins.byId(viewing), pr = FB.Skins.price(sk); if (FB.Skins.unlocked(sk)) return;
      dialog(function (box, end) {
        box.appendChild(el('h3', null, 'Unlock ' + sk.name + '?')); box.appendChild(el('div', null, 'This costs ' + pr + ' coins. You have ' + FB.Progress.coins() + '.'));
        var a = el('div', 'acts');
        a.appendChild(B('buttons/collection/unlock_button', 'pill', 'Confirm unlock', function () {
          if (FB.Progress.buy(sk.id, pr)) { end(); toast(sk.name + ' unlocked'); paintProgress(); refresh(); } else { end(); toast('Not enough coins'); }
        }));
        a.appendChild(B('buttons/settings/close_button', 'sq', 'Cancel', end)); box.appendChild(a);
      });
    });
    var price = el('div', 'm-muted');
    info.appendChild(name); info.appendChild(chips); info.appendChild(ab); info.appendChild(req); info.appendChild(price); info.appendChild(buy); info.appendChild(equip);
    stage.appendChild(pw); stage.appendChild(info); sc.body.appendChild(stage);
    sc.body.appendChild(el('div', 'm-h', 'ALL BIRDS'));
    var grid = el('div', 'm-grid'), cards = [];
    order.forEach(function (sk) {
      var c = el('button', 'm-skin'); c.type = 'button'; c.setAttribute('aria-label', sk.name);
      c.appendChild(FB.Skins.canvas(sk, 56)); c.appendChild(el('span', null, sk.name));
      var lk = img('indicators/locked_badge'); lk.className = 'badge lk'; var eq = img('indicators/equipped_badge'); eq.className = 'badge eq'; c.appendChild(lk); c.appendChild(eq);
      c.addEventListener('click', function () { select(sk.id); });
      grid.appendChild(c); cards.push([c, sk]);
    });
    sc.body.appendChild(grid);
    function select(id) { viewing = id; if (FB.Preview && FB.Preview.game) FB.Preview.setSkin(id); refresh(); }
    function step(d) { var i = order.map(function (s) { return s.id; }).indexOf(viewing); select(order[(i + d + order.length) % order.length].id); }
    function refresh() {
      var sk = FB.Skins.byId(viewing), ok = FB.Skins.unlocked(sk), eqNow = S.values.skin === sk.id, r = rarityOf(sk);
      name.textContent = sk.name; rar.textContent = r[0]; rar.className = 'm-chip ' + r[1];
      ab.textContent = (sk.note || 'Uses the colours from your Bird settings') + (S.values.hardMode && sk.mul ? '  (abilities are off in Hard mode)' : '');
      req.textContent = ok ? (sk.unlock ? 'Unlocked: ' + FB.Skins.requirement(sk).replace(/^Unlock: /, '') : 'Free bird') : FB.Skins.requirement(sk) + (sk.unlock ? '  (' + FB.Achievements.progress(FB.Achievements.byId(sk.unlock)) + '/' + (function (a) { return a.score || a.streak || a.games || a.pipes || a.hardScore || a.weatherScore; })(FB.Achievements.byId(sk.unlock)) + ')' : '');
      var pr = ok ? 0 : FB.Skins.price(sk); buy.hidden = !pr; price.textContent = pr ? 'Or unlock now for ' + pr + ' coins (you have ' + FB.Progress.coins() + ')' : ''; buy.disabled = pr > FB.Progress.coins();
      equip.hidden = !!pr;
      equip.disabled = !ok || eqNow;
      setFile(equip, !ok ? 'buttons/collection/locked_button' : eqNow ? 'buttons/collection/equipped_button' : 'buttons/collection/equip_button');
      cards.forEach(function (p) { var u = FB.Skins.unlocked(p[1]); p[0].classList.toggle('locked', !u); p[0].classList.toggle('sel', p[1].id === viewing); p[0].classList.toggle('eq', S.values.skin === p[1].id); });
    }
    sc.refresh = refresh; refresh();
    sc.after = function () { FB.Preview.attach(host); if (viewing) FB.Preview.setSkin(viewing); };
    sc.destroy = function () { FB.Preview.detach(); };
    return sc;
  }

  /* ---- World & Environment ---- */
  var TIMES = [[1, 'day', 'Day'], [2, 'sunset', 'Sunset'], [3, 'night', 'Night'], [5, 'sunrise', 'Sunrise'], [4, 'cycle', 'Cycle']];
  var WEATHERS = [[0, 'clear', 'Clear'], [1, 'rain', 'Rain'], [2, 'snow', 'Snow'], [3, 'storm', 'Storm'], [4, 'cloudy', 'Cloudy']];
  function buildEnvironment() {
    var sc = makeScreen('World & Environment'), pend = { time: S.values.envTime, weather: S.values.weather }, last = null;
    var prevBox = el('div', 'm-envprev'); sc.body.appendChild(prevBox);
    var nav = el('div', 'm-row'), caption = el('div', 'm-muted'); caption.style.textAlign = 'center';
    var tiles = {};
    function tileRow(title, list, key) {
      sc.body.appendChild(el('div', 'm-h', title)); var row = el('div', 'm-tiles');
      list.forEach(function (it) {
        var b = B('buttons/environment/' + it[1] + '_button', 'tile', it[2], function () { pend[key] = it[0]; last = [key, it[0]]; changed(); });
        tiles[key + it[0]] = b; row.appendChild(b);
      });
      sc.body.appendChild(row);
    }
    var prev = B('buttons/collection/previous_bird_button', 'sq', 'Previous', function () { cycle(-1); });
    var next = B('buttons/collection/next_bird_button', 'sq', 'Next', function () { cycle(1); });
    var apply = B('buttons/environment/apply_environment_button', 'pill', 'Apply environment', function () {
      S.set('envTime', pend.time); S.set('weather', pend.weather); applyToGame();
      try { canvas.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 650, easing: 'ease-out' }); } catch (e) { /* ignore */ }
      toast('Environment applied'); changed();
    });
    nav.appendChild(prev); nav.appendChild(apply); nav.appendChild(next);
    sc.body.appendChild(nav); sc.body.appendChild(caption);
    tileRow('TIME OF DAY', TIMES, 'time'); tileRow('WEATHER', WEATHERS, 'weather');
    function all() { var a = []; TIMES.forEach(function (t) { a.push(['time', t[0]]); }); WEATHERS.forEach(function (w) { a.push(['weather', w[0]]); }); return a; }
    function cycle(d) {
      var a = all(), i = last ? a.findIndex(function (x) { return x[0] === last[0] && x[1] === last[1]; }) : -1;
      var n = a[(i + d + a.length) % a.length]; pend[n[0]] = n[1]; last = n; changed();
    }
    function nameOf(list, v) { for (var i = 0; i < list.length; i++) if (list[i][0] === v) return list[i][2]; return null; }
    function changed() {
      Object.keys(tiles).forEach(function (k) { var key = k.indexOf('time') === 0 ? 'time' : 'weather', v = parseInt(k.slice(key.length), 10); tiles[k].classList.toggle('sel', pend[key] === v); });
      var t = nameOf(TIMES, pend.time) || 'Your sky setting', w = nameOf(WEATHERS, pend.weather) || 'Clear';
      caption.textContent = t + '  ·  ' + w;
      var same = pend.time === S.values.envTime && pend.weather === S.values.weather;
      apply.disabled = same;
      if (FB.Preview && FB.Preview.game) { prevBox.style.opacity = '.4'; FB.Preview.setEnv(pend.time, pend.weather); setTimeout(function () { prevBox.style.opacity = ''; }, 260); }
    }
    sc.after = function () { FB.Preview.attach(prevBox); changed(); };
    sc.destroy = function () { FB.Preview.detach(); };
    return sc;
  }

  /* ---- Statistics ---- */
  function chart(cv, kind, rounds) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(160, cv.clientWidth || 300), h = 150;
    cv.width = w * dpr; cv.height = h * dpr;
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c.font = '11px system-ui, sans-serif'; c.textBaseline = 'middle';
    var data = rounds.map(function (r) { return r.s; });
    if (data.length < 2) { c.fillStyle = '#9aa7c2'; c.textAlign = 'center'; c.fillText(data.length ? 'Play one more round to draw this graph' : 'No games yet', w / 2, h / 2); return; }
    var max = 1; data.forEach(function (v) { if (v > max) max = v; });
    var L = 30, Rr = 8, T = 12, Bm = 20, pw = w - L - Rr, ph = h - T - Bm;
    function X(i, n) { return n < 2 ? L : L + pw * i / (n - 1); } function Y(v) { return T + ph * (1 - v / max); }
    c.strokeStyle = 'rgba(255,255,255,.12)'; c.fillStyle = '#9aa7c2'; c.textAlign = 'right'; c.lineWidth = 1;
    [0, 0.5, 1].forEach(function (f) { var y = Y(max * f); c.beginPath(); c.moveTo(L, y); c.lineTo(w - Rr, y); c.stroke(); c.fillText(plain(max * f), L - 4, y); });
    if (kind === 'bars') {
      var n = data.length, bw = pw / n * 0.7;
      data.forEach(function (v, i) { var x = L + pw * (i + 0.5) / n; c.fillStyle = v === max ? '#FFD23F' : '#F59A2B'; c.fillRect(x - bw / 2, Y(v), bw, Y(0) - Y(v)); c.fillStyle = '#fff'; c.textAlign = 'center'; if (n <= 12) c.fillText(plain(v), x, Y(v) - 7); });
      return;
    }
    var avg = data.reduce(function (a, b) { return a + b; }, 0) / data.length;
    if (kind === 'line') {
      c.setLineDash([4, 4]); c.strokeStyle = '#63D2E0'; c.beginPath(); c.moveTo(L, Y(avg)); c.lineTo(w - Rr, Y(avg)); c.stroke(); c.setLineDash([]);
      c.strokeStyle = '#FFD23F'; c.lineWidth = 2; c.beginPath(); data.forEach(function (v, i) { if (i) c.lineTo(X(i, data.length), Y(v)); else c.moveTo(X(i, data.length), Y(v)); }); c.stroke();
      var bi = 0; data.forEach(function (v, i) { if (v >= data[bi]) bi = i; }); c.fillStyle = '#FFD23F'; c.beginPath(); c.arc(X(bi, data.length), Y(data[bi]), 4, 0, 6.3); c.fill();
      c.fillStyle = '#9aa7c2'; c.textAlign = 'left'; c.fillText('average ' + plain(avg) + '   best ' + plain(data[bi]) + '   ' + data.length + ' games', L, h - 6);
    } else {                                            // progression: running best + running average
      var best = 0, sum = 0, bs = [], as = [];
      data.forEach(function (v, i) { best = Math.max(best, v); sum += v; bs.push(best); as.push(sum / (i + 1)); });
      [[bs, '#FFD23F'], [as, '#63D2E0']].forEach(function (p) { c.strokeStyle = p[1]; c.lineWidth = 2; c.beginPath(); p[0].forEach(function (v, i) { if (i) c.lineTo(X(i, data.length), Y(v)); else c.moveTo(X(i, data.length), Y(v)); }); c.stroke(); });
      c.fillStyle = '#FFD23F'; c.textAlign = 'left'; c.fillText('best so far', L, h - 6); c.fillStyle = '#63D2E0'; c.fillText('running average', L + 80, h - 6);
    }
  }
  function buildStats() {
    var sc = makeScreen('Statistics'), mode = 'graphs', page = 0, PER = 8, st;
    var cards = el('div', 'm-cards'); sc.body.appendChild(cards);
    var tabs = el('div', 'm-row'), content = el('div'), foot = el('div', 'm-row');
    var tb = {
      history: B('buttons/statistics/game_history_button', 'pill', 'Game history', function () { mode = 'history'; render(); }),
      graphs: B('buttons/statistics/score_history_button', 'pill', 'Score history', function () { mode = 'graphs'; render(); }),
      records: B('buttons/statistics/personal_records_button', 'pill', 'Personal records', function () { mode = 'records'; render(); })
    };
    tabs.appendChild(tb.history); tabs.appendChild(tb.graphs); tabs.appendChild(tb.records);
    sc.body.appendChild(tabs); sc.body.appendChild(content);
    var reset = B('buttons/statistics/reset_statistics_button', 'pill', 'Reset statistics', function () {
      dialog(function (box, end) {
        box.appendChild(el('h3', null, 'Reset statistics?'));
        box.appendChild(el('div', 'm-muted', 'All totals, records, the game history and the graphs are deleted. Medals and your high score are kept. This cannot be undone.'));
        var a = el('div', 'acts');
        a.appendChild(B('buttons/settings/close_button', 'sq', 'Cancel', end));
        a.appendChild(B('buttons/statistics/reset_statistics_button', 'pill', 'Confirm reset', function () { FB.Stats.reset(); end(); page = 0; render(); toast('Statistics reset'); }));
        box.appendChild(a);
      });
    });
    foot.appendChild(reset); sc.body.appendChild(foot);
    function card(icon, key, value, onClick) {
      var d = el('div', 'm-stat'); d.appendChild(ico(icon)); var t = el('div'); t.style.minWidth = 0;
      t.appendChild(el('div', 'v', value)); t.appendChild(el('div', 'k', key)); d.appendChild(t);
      if (onClick) { d.style.cursor = 'pointer'; d.addEventListener('click', onClick); } return d;
    }
    function render() {
      st = FB.Stats.get(); cards.innerHTML = ''; content.innerHTML = '';
      var hi = Math.max(FB.Store.getHighScore(), st.best);
      cards.appendChild(card('gameplay', 'Games played', String(st.games)));
      cards.appendChild(card('progress', 'Pipes passed', String(st.pipes)));
      cards.appendChild(card('trophy', 'Highest score', String(hi)));
      cards.appendChild(card('score', 'Average score', plain(FB.Stats.average())));
      cards.appendChild(card('controls', 'Total flaps', String(st.flaps)));
      cards.appendChild(card('clock', 'Gameplay time', fmtTime(st.seconds)));
      cards.appendChild(card('medal', 'Best this session', String(FB.Extras.session.best)));
      cards.appendChild(card('record', 'Personal records', plain(st.bestHard) + ' in Hard', function () { mode = 'records'; render(); }));
      Object.keys(tb).forEach(function (k) { tb[k].classList.toggle('sel', k === mode); });
      var rounds = st.rounds;
      if (mode === 'graphs') {
        [['Score history (last 30 games)', 'line', rounds.slice(-30)], ['Recent game performance (last 10)', 'bars', rounds.slice(-10)], ['Score progression (all games)', 'prog', rounds]].forEach(function (g) {
          var cd = el('div', 'm-card'); cd.appendChild(el('div', 'm-h', g[0].toUpperCase())); var cv = el('canvas', 'm-graph'); cd.appendChild(cv); content.appendChild(cd);
          requestAnimationFrame(function () { chart(cv, g[1], g[2]); });
        });
      } else if (mode === 'history') {
        var cd = el('div', 'm-card'), list = rounds.slice().reverse(), pages = Math.max(1, Math.ceil(list.length / PER));
        page = clamp(page, 0, pages - 1);
        cd.appendChild(el('div', 'm-h', 'GAME HISTORY'));
        if (!list.length) cd.appendChild(el('div', 'm-muted', 'No games yet. Play a round and it will show up here.'));
        list.slice(page * PER, page * PER + PER).forEach(function (r, i) {
          var row = el('div', 'm-histrow'); row.appendChild(el('div', 'sc', plain(r.s)));
          var mid = el('div'); mid.appendChild(el('div', null, 'Game #' + (list.length - page * PER - i) + (r.m ? '  ·  ' + FB.Modes.byId(r.m).name : r.h ? '  ·  Hard mode' : '')));
          mid.appendChild(el('div', 'm-muted', r.p + ' pipes  ·  ' + r.f + ' flaps  ·  ' + fmtTime(r.t))); row.appendChild(mid); row.appendChild(el('div', 'd', dateText(r.at))); cd.appendChild(row);
        });
        content.appendChild(cd);
        var pg = el('div', 'm-pager');
        var pv = B('buttons/statistics/previous_page_button', 'sq', 'Previous page', function () { page--; render(); }), nx = B('buttons/statistics/next_page_button', 'sq', 'Next page', function () { page++; render(); });
        pv.disabled = page <= 0; nx.disabled = page >= pages - 1;
        pg.appendChild(pv); pg.appendChild(el('div', null, 'Page ' + (page + 1) + ' / ' + pages)); pg.appendChild(nx); content.appendChild(pg);
      } else {
        var rc = el('div', 'm-card'); rc.appendChild(el('div', 'm-h', 'PERSONAL RECORDS'));
        [['Best score', hi], ['Best Hard mode score', plain(st.bestHard)], ['Longest game', fmtTime(st.longest)], ['Most pipes in one game', st.mostPipes], ['Most flaps in one game', st.mostFlaps],
          ['Best this session', FB.Extras.session.best]].concat(FB.Modes.list.filter(function (m) { return m.apply; }).map(function (m) { return ['Best ' + m.name, st.modes && st.modes[m.id] || 0]; })).concat([['Average of the last 10 games', plain(FB.Stats.recentAverage(10))], ['Games ended on a pipe / ground / other', st.deaths.pipe + ' / ' + st.deaths.ground + ' / ' + st.deaths.other]]).forEach(function (r) {
          var row = el('div', 'm-recrow'); row.appendChild(el('span', null, r[0])); row.appendChild(el('b', null, String(r[1]))); rc.appendChild(row);
        });
        content.appendChild(rc);
      }
    }
    sc.refresh = render; render();
    return sc;
  }

  /* ---- Achievements ---- */
  var CK = 'flappybird.claims.v1';
  function claims() { try { return JSON.parse(localStorage.getItem(CK) || '{}') || {}; } catch (e) { return {}; } }
  var COIN_REWARD = { bronze: 50, silver: 100, gold: 200, platinum: 400 };
  function claim(a) {
    var c = claims(); c[a.id] = Date.now(); try { localStorage.setItem(CK, JSON.stringify(c)); } catch (e) { /* ignore */ }
    var sk = FB.Skins.list.filter(function (s) { return s.unlock === a.id && FB.Skins.unlocked(s); })[0], coins = COIN_REWARD[a.medal] || 50;
    FB.Progress.addCoins(coins); paintProgress();
    if (sk) { S.set('skin', sk.id); applyToGame(); toast(sk.name + ' equipped, +' + coins + ' coins'); } else toast('+' + coins + ' coins');
  }
  function goal(a) { return a.score || a.streak || a.games || a.pipes || a.hardScore || a.weatherScore; }
  function rewardsOf(a) { return FB.Skins.list.filter(function (s) { return s.unlock === a.id; }); }
  function buildAchievements() {
    var sc = makeScreen('Achievements'), top = el('div', 'm-card'), list = el('div', 'm-achlist');
    var line = el('div'), bar = el('div', 'm-bar'), fill = el('i'); bar.appendChild(fill); top.appendChild(line); top.appendChild(bar); top.style.display = 'flex'; top.style.flexDirection = 'column'; top.style.gap = '8px';
    var prof = el('div', 'm-card m-prof'), dly = el('div', 'm-card m-daily');
    sc.body.appendChild(prof); sc.body.appendChild(dly); sc.body.appendChild(el('div', 'm-h', 'MEDALS'));
    sc.body.appendChild(top); sc.body.appendChild(list);
    function renderProf() {
      var li = FB.Progress.levelInfo(); prof.innerHTML = '';
      prof.appendChild(el('div', 'nm', 'Level ' + li.level + '   ·   ' + FB.Progress.coins() + ' coins'));
      var pb = el('div', 'm-bar'), pf = el('i'); pf.style.width = Math.round(li.into / li.need * 100) + '%'; pb.appendChild(pf); prof.appendChild(pb);
      prof.appendChild(el('div', 'm-muted', li.into + ' / ' + li.need + ' XP to level ' + (li.level + 1) + '. Finish rounds to earn XP and coins. Practice and assist settings do not count.'));
      dly.innerHTML = ''; dly.appendChild(el('div', 'nm', 'Daily challenges'));
      FB.Progress.daily().forEach(function (q, i) {
        var row = el('div', 'm-dq'), tx = el('div'); tx.style.cssText = 'flex:1;min-width:0';
        tx.appendChild(el('div', null, q.text)); var b2 = el('div', 'm-bar'), f2 = el('i'); f2.style.width = Math.round(q.prog / q.goal * 100) + '%'; b2.appendChild(f2); tx.appendChild(b2);
        tx.appendChild(el('div', 'm-muted', Math.min(q.prog, q.goal) + ' / ' + q.goal + '  ·  ' + q.coins + ' coins')); row.appendChild(tx);
        if (q.claimed) row.appendChild(el('span', 'm-muted', 'Claimed'));
        else if (q.prog >= q.goal) row.appendChild(B('buttons/achievements/claim_reward_button', 'pill', 'Claim ' + q.coins + ' coins', function () { var n = FB.Progress.claimDaily(i); toast('+' + n + ' coins'); paintProgress(); renderProf(); }));
        dly.appendChild(row);
      });
    }
    function details(a) {
      dialog(function (box, end) {
        var at = FB.Achievements.isUnlocked(a.id), now = FB.Achievements.progress(a), done = !!at;
        var hd = el('div'); hd.style.cssText = 'display:flex;gap:12px;align-items:center'; var mc = FB.Achievements.medalCanvas(a.medal, 56); if (!done) mc.style.cssText = 'opacity:.35;filter:grayscale(1)'; hd.appendChild(mc);
        var tt = el('div'); tt.appendChild(el('h3', null, a.title)); tt.appendChild(el('div', 'm-muted', done ? 'Unlocked ' + dateText(at) : 'Locked')); hd.appendChild(tt); box.appendChild(hd);
        box.appendChild(el('div', null, a.desc));
        var pb = el('div', 'm-bar'), pf = el('i'); pf.style.width = (done ? 100 : Math.round(now / goal(a) * 100)) + '%'; pb.appendChild(pf); box.appendChild(pb);
        box.appendChild(el('div', 'm-muted', 'Progress: ' + (done ? goal(a) : now) + ' / ' + goal(a) + '  ·  ' + a.medal + ' medal'));
        box.appendChild(el('div', 'm-h', 'REWARD'));
        rewardsOf(a).forEach(function (sk) { var r = el('div', 'rw'); r.style.cssText = 'display:flex;gap:8px;align-items:center'; r.appendChild(FB.Skins.canvas(sk, 36)); r.appendChild(el('span', null, sk.name + ' bird' + (sk.note ? ' - ' + sk.note : ''))); box.appendChild(r); });
        var acts = el('div', 'acts');
        if (done && !claims()[a.id]) acts.appendChild(B('buttons/achievements/claim_reward_button', 'pill', 'Claim reward', function () { claim(a); end(); render(); }));
        acts.appendChild(B('buttons/settings/close_button', 'sq', 'Close', end)); box.appendChild(acts);
      });
    }
    function render() {
      list.innerHTML = ''; var n = FB.Achievements.count(), tot = FB.Achievements.list.length;
      line.textContent = n + ' of ' + tot + ' achievements unlocked'; fill.style.width = Math.round(n / tot * 100) + '%';
      FB.Achievements.list.forEach(function (a) {
        var at = FB.Achievements.isUnlocked(a.id), now = FB.Achievements.progress(a), cl = claims()[a.id];
        var cd = el('div', 'm-card m-ach' + (at ? '' : ' locked')), tp = el('div', 'top');
        tp.appendChild(FB.Achievements.medalCanvas(a.medal, 48));
        var tx = el('div'); tx.style.cssText = 'flex:1;min-width:0'; tx.appendChild(el('div', 'nm', a.title)); tx.appendChild(el('div', 'm-muted', a.desc)); tp.appendChild(tx);
        var st = img(at ? 'indicators/unlocked_badge' : 'indicators/locked_badge', at ? 'Unlocked' : 'Locked'); st.style.width = '34px'; st.style.height = '34px'; tp.appendChild(st);
        cd.appendChild(tp);
        var pb = el('div', 'm-bar'), pf = el('i'); pf.style.width = (at ? 100 : Math.round(now / goal(a) * 100)) + '%'; pb.appendChild(pf); cd.appendChild(pb);
        var rw = el('div', 'rw'); rw.appendChild(el('span', null, 'Reward: ' + (COIN_REWARD[a.medal] || 50) + ' coins')); rewardsOf(a).forEach(function (sk) { rw.appendChild(FB.Skins.canvas(sk, 30)); rw.appendChild(el('span', null, sk.name)); });
        var acts = el('div', 'acts'); acts.appendChild(rw);
        var btns = el('div'); btns.style.cssText = 'display:flex;gap:8px;align-items:center';
        if (at && !cl) btns.appendChild(B('buttons/achievements/claim_reward_button', 'pill', 'Claim reward', function () { claim(a); render(); }));
        else if (cl) { var ok = img('indicators/equipped_badge', 'Claimed'); ok.style.width = '30px'; btns.appendChild(ok); btns.appendChild(el('span', 'm-muted', 'Claimed')); }
        btns.appendChild(B('buttons/achievements/view_achievement_button', 'pill', 'View ' + a.title, function () { details(a); }));
        acts.appendChild(btns); cd.appendChild(acts); list.appendChild(cd);
      });
    }
    sc.refresh = function () { render(); renderProf(); }; render(); renderProf();
    return sc;
  }
  /* ---- Help ---- */
  function buildHelp() {
    var sc = makeScreen('How to Play');
    function card(t, lines) { var c = el('div', 'm-card'); c.appendChild(el('div', 'nm', t)); lines.forEach(function (l) { c.appendChild(el('div', 'm-muted', l)); }); sc.body.appendChild(c); }
    card('The goal', ['Fly between the pipes without touching them or the ground. Every pipe you pass is one point.']);
    card('Controls', ['Tap the screen, click, or press Space / Up to flap.', 'P or Escape pauses. On a phone, the Back button pauses the game or closes a screen.']);
    card('Worlds', ['Pick a world from the Worlds screen: Nightmare, Survival, Time Attack, Reverse Gravity, Precision and Boss each change the rules and keep their own best score.', 'Hard mode makes the gaps tighter and two pipes count as one point.']);
    card('Progress', ['Every finished round gives XP and coins. Levels give bonus coins.', 'Three daily challenges change every day. Medals pay coins when you claim them.', 'Spend coins in the Bird Collection to unlock a bird early. Practice and assist settings earn nothing.']);
    var inst = el('div', 'm-card'), ib = B('buttons/settings/install_button', 'pill', 'Install the game', function () { FB.Android.install().then(function (ok) { toast(ok ? 'Installed' : 'Install cancelled'); sc.refresh(); }); });
    var note = el('div', 'm-muted'); inst.appendChild(el('div', 'nm', 'Install on your phone')); inst.appendChild(note); inst.appendChild(ib); sc.body.appendChild(inst);
    sc.refresh = function () {
      var can = FB.Android.canInstall(); ib.hidden = !can;
      note.textContent = FB.Android.standalone() ? 'You are playing the installed app.' : can ? 'Add the game to your home screen to play full screen and offline.' : 'Use your browser menu and choose "Add to Home screen" or "Install app". It then works offline.';
    };
    sc.refresh();

    /* Extensions: language, backup, accessibility, custom/weekly */
    var ext = el('div', 'm-card');
    ext.appendChild(el('div', 'nm', 'More Features'));
    function addBtn(label, fn) {
      var b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'display:block;width:100%;margin:6px 0;padding:10px;font-size:16px;border:none;border-radius:8px;background:#f7d354;cursor:pointer;';
      b.onclick = fn;
      ext.appendChild(b);
    }
    addBtn(FB.I18n ? FB.I18n.t('backup') : 'Backup Progress', function () { FB.Backup && FB.Backup.export(); });
    var fileIn = document.createElement('input'); fileIn.type = 'file'; fileIn.accept = '.json'; fileIn.style.display = 'none';
    fileIn.onchange = function () { if (fileIn.files[0]) FB.Backup && FB.Backup.import(fileIn.files[0]); };
    addBtn(FB.I18n ? FB.I18n.t('restore') : 'Restore Progress', function () { fileIn.click(); });
    ext.appendChild(fileIn);
    addBtn('Language: ' + (FB.I18n && FB.I18n.lang() === 'hi' ? 'हिंदी' : 'English'), function () { FB.Extensions && FB.Extensions.showLanguageMenu(); });
    addBtn('Colour-blind mode', function () { var a = FB.Accessibility.get(); FB.Accessibility.set('colorBlind', !a.colorBlind); alert('Colour-blind: ' + (!a.colorBlind ? 'ON' : 'OFF')); });
    addBtn('One-handed mode', function () { var a = FB.Accessibility.get(); FB.Accessibility.set('oneHanded', !a.oneHanded); alert('One-handed: ' + (!a.oneHanded ? 'ON' : 'OFF')); });
    addBtn('Bigger buttons', function () { var a = FB.Accessibility.get(); FB.Accessibility.set('biggerButtons', !a.biggerButtons); alert('Bigger buttons: ' + (!a.biggerButtons ? 'ON' : 'OFF')); });
    addBtn('Weekly Event', function () { var w = FB.Weekly && FB.Weekly.current(); alert(w ? (w.name + '\n' + w.desc + '\nGap×' + w.gap.toFixed(2) + ' Speed×' + w.speed.toFixed(2)) : 'Weekly ready'); });
    addBtn('Save Custom World', function () {
      var name = prompt('Name for this world (uses current Settings gap/speed/gravity/weather):', 'My World');
      if (!name) return;
      var s = FB.Settings.values;
      FB.CustomWorlds.save({ name: name, gap: s.pipeGap || 1, speed: s.gameSpeed || 1, gravity: s.gravity || 1, weather: s.weather || 0 });
      alert('Saved "' + name + '"');
    });
    sc.body.appendChild(ext);

    return sc;
  }
  var WORLD_TEXT = {
    classic: ['The sunny city where every flight begins. Nothing is fixed here, so the sky is exactly what you set up in Settings.', 'Tip: try the Bird, Pipes and Physics pages in Settings to build your own difficulty.'],
    hard: ['A tougher version of the same city. The gaps are tighter, and two pipes together count as one point, so every point is earned.', 'Tip: stay calm and make small flaps. Big flaps send you into the top pipe.'],
    nightmare: ['Night, rain and thunder. You can only see a small circle of light around the bird, and the pipes start to slide up and down early.', 'Tip: watch the pipe edges at the rim of the light and flap a little early.'],
    survival: ['There is no finish line. Every 5 points you enter a new stage where the pipes come faster and the gaps shrink, up to stage 12.', 'Tip: the early stages are for building a rhythm. Keep the same flap spacing as the speed goes up.'],
    timeattack: ['You have 60 seconds and two extra lives. Dying costs a life, not the round, so the clock is your real enemy.', 'Tip: a steady path through the middle of the gaps beats risky shortcuts.'],
    reverse: ['Gravity turns upside down every few seconds. A warning appears just before it flips, so the bird falls up and down in turns.', 'Tip: get close to the middle of the gap when the warning shows, so either direction still clears the pipe.'],
    precision: ['A training ground. The gaps are narrow and the bird feels heavier. Flying through the middle of a gap gives a PERFECT and builds a streak.', 'Tip: aim for the centre every time. One sloppy pass ends the streak.'],
    zen: ['No hurry here. The sky stays a warm sunset, the pipes drift by slowly and the gaps are wide. A good world to learn the controls or just to unwind.', 'Tip: use it to practise a steady flap rhythm, then take it back to Classic.'],
    ice: ['Snow falls on a cold sunrise. The bird feels light and floaty, which helps in the air but makes it harder to drop through a gap, and the gaps are a little tighter.', 'Tip: flap less often than you would in Classic. The bird keeps rising for longer.'],
    speed: ['The whole world runs at high speed. The gaps are wide to make up for it, but you get very little time to see the next pipe.', 'Tip: look at the next pipe, not at the bird, and use short, quick flaps.'],
    float: ['Soft clouds and low gravity. The bird sinks slowly, so there is time to line up each gap, but it also takes longer to fix a mistake.', 'Tip: a small flap is enough. Big flaps can carry you into the top pipe.'],
    daily: ['Everybody who plays today gets exactly the same pipes, so scores are fair to compare. Tomorrow the pipes change and the Daily best starts again from zero.', 'Tip: play it a few times in a row. You will learn where the awkward gaps are.'],
    sea: ['Down in the dark water everything moves slowly. The bird floats, the gaps are a little wider, and a light rain drifts past like marine snow.', 'Tip: use short flaps and let the bird sink. Floaty birds can overshoot the gap.'],
    wind: ['Gusts of wind push the bird up and down as it flies through the canyon. The pipes also come a little faster than in Classic.', 'Tip: correct early and gently. Waiting until you are close to a pipe leaves no room for the next gust.'],
    boss: ['Four phases, each tougher than the last: the Gatekeeper, the Warden, the Titan and the Final Form. The pipes move in every phase.', 'Tip: each phase changes the gap and speed, so expect a new rhythm every ten points.']
  };
  /* ---- Worlds (game modes) ---- */
  function buildWorlds() {
    var sc = makeScreen('Worlds'), list = el('div', 'm-achlist'), rows = [];
    sc.body.appendChild(el('div', 'm-muted', 'Pick a world, then press Play. Classic uses your own settings. The other worlds use fixed rules and keep their own best score.'));
    sc.body.appendChild(el('div', 'm-muted', 'Worlds that change the rules turn off bird abilities and the assist settings, so scores can be compared fairly. Worlds also earn 1.5 times the XP and coins of Classic.'));
    /* Weekly + Custom */
    if (FB.Weekly) {
      var w = FB.Weekly.current();
      var wc = el('div', 'm-card');
      wc.appendChild(el('div', 'nm', w.name + ' (' + w.week + ')'));
      wc.appendChild(el('div', 'm-muted', w.desc));
      var wb = document.createElement('button'); wb.textContent = 'Play Weekly'; wb.style.cssText = 'margin-top:8px;padding:8px 16px;border:none;border-radius:8px;background:#4EC0CA;color:#fff;cursor:pointer;';
      wb.onclick = function () { alert('Weekly params applied for next Classic run (gap/speed/gravity). Full world integration coming.'); };
      wc.appendChild(wb); sc.body.appendChild(wc);
    }
    if (FB.CustomWorlds) {
      var customs = FB.CustomWorlds.list();
      if (customs.length) {
        var cc = el('div', 'm-card');
        cc.appendChild(el('div', 'nm', 'Your Custom Worlds'));
        customs.forEach(function (cw) {
          var b = document.createElement('button');
          b.textContent = cw.name;
          b.style.cssText = 'display:block;margin:4px 0;padding:8px;border:none;border-radius:6px;background:#f7d354;cursor:pointer;';
          b.onclick = function () { alert('Custom world "' + cw.name + '" saved. Apply its settings from the maker.'); };
          cc.appendChild(b);
        });
        sc.body.appendChild(cc);
      }
    }
    sc.body.appendChild(list);
    FB.Modes.list.forEach(function (m) {
      if (m.hidden) return;
      var cd = el('div', 'm-card m-world'), top = el('div', 'top');
      top.appendChild(img('buttons/worlds/' + m.id + '_world_button', m.name));
      var tx = el('div'); tx.style.cssText = 'flex:1;min-width:0'; tx.appendChild(el('div', 'nm', m.name)); tx.appendChild(el('div', 'm-muted', m.desc)); top.appendChild(tx); cd.appendChild(top);
      var wt = WORLD_TEXT[m.id]; if (wt) { var st = el('div', null, wt[0]); st.style.cssText = 'font-size:14px;line-height:1.4;color:#dfe6f5'; cd.appendChild(st); cd.appendChild(el('div', 'm-muted', wt[1])); }
      var chips = el('div'); chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
      m.rules.forEach(function (r) { var c = el('span', 'm-chip r-common', r); chips.appendChild(c); }); cd.appendChild(chips);
      var acts = el('div', 'acts'), best = el('div', 'm-muted'); acts.appendChild(best);
      var sel = B('buttons/worlds/select_world_button', 'pill', 'Select ' + m.name, function () {
        if (FB.Modes.idOf(S.values) === m.id) return; FB.Modes.select(m.id); applyToGame(); toast(m.name + ' selected'); refresh();
      });
      acts.appendChild(sel); cd.appendChild(acts); list.appendChild(cd); rows.push([m, cd, sel, best]);
    });
    function refresh() {
      var cur = FB.Modes.idOf(S.values);
      rows.forEach(function (r) {
        var on = r[0].id === cur; r[1].classList.toggle('cur', on); r[2].disabled = on; setFile(r[2], on ? 'buttons/worlds/selected_world_button' : 'buttons/worlds/select_world_button');
        r[3].textContent = 'Best: ' + FB.Modes.best(r[0].id) + (r[0].id === 'precision' ? '   Perfect streak: ' + FB.Modes.perfectBest() : '');
      });
    }
    sc.refresh = refresh; refresh();
    return sc;
  }
  /* ---- Coin shop (cosmetics only; items in js/shop.js) ---- */
  function buildShop() {
    var sc = makeScreen('Shop'), cat = FB.Shop.cats[0][0];
    var bal = el('div', 'm-card m-shopbal'); var balTxt = el('span', 'm-coins', ''); bal.appendChild(el('span', null, 'Your coins')); bal.appendChild(balTxt);
    sc.body.appendChild(bal);
    sc.body.appendChild(el('div', 'm-muted', 'Cosmetics only: they never change scoring or difficulty. Earn coins by scoring, levelling up and finishing daily challenges.'));
    var tabs = el('div', 'm-row m-shoptabs'), grid = el('div', 'm-shopgrid'), tabEls = {};
    FB.Shop.cats.forEach(function (c) {
      var t = el('button', 'm-best m-botchip m-shoptab', c[1]); t.type = 'button';
      t.addEventListener('click', function () { act(function () { cat = c[0]; render(); }); });
      tabs.appendChild(t); tabEls[c[0]] = t;
    });
    sc.body.appendChild(tabs); sc.body.appendChild(grid);
    function render() {
      balTxt.textContent = FB.Progress.coins();
      Object.keys(tabEls).forEach(function (k) { tabEls[k].classList.toggle('on', k === cat); });
      grid.innerHTML = '';
      FB.Shop.items[cat].forEach(function (it) {
        var own = FB.Shop.owned(cat, it.id), eq = FB.Shop.isEquipped(cat, it.id);
        var card = el('div', 'm-card m-shopitem' + (eq ? ' eq' : '') + (own ? '' : ' locked'));
        var cv = el('canvas'); cv.width = 160; cv.height = 80; FB.Shop.drawPreview(cv, cat, it); card.appendChild(cv);
        card.appendChild(el('div', 'nm', it.name)); card.appendChild(el('div', 'm-muted', it.desc));
        if (!own) card.appendChild(el('div', 'm-coins m-price', String(it.price)));
        var btn;
        if (eq) { btn = B('buttons/collection/equipped_button', 'pill', 'Equipped', function () {}); btn.disabled = true; }
        else if (own) btn = B('buttons/collection/equip_button', 'pill', 'Equip ' + it.name, function () { FB.Shop.equip(cat, it.id); toast(it.name + ' equipped'); render(); });
        else {
          btn = B('buttons/collection/unlock_button', 'pill', 'Buy ' + it.name, function () {
            if (FB.Progress.coins() < it.price) { toast('Not enough coins: ' + it.price + ' needed'); return; }
            dialog(function (box, end) {
              box.appendChild(el('h3', null, 'Buy ' + it.name + '?'));
              box.appendChild(el('div', null, 'This costs ' + it.price + ' coins. You have ' + FB.Progress.coins() + '.'));
              var a = el('div', 'acts');
              a.appendChild(B('buttons/settings/close_button', 'sq', 'Cancel', end));
              a.appendChild(B('buttons/collection/unlock_button', 'pill', 'Confirm buy', function () {
                var r = FB.Shop.buy(cat, it.id); end();
                if (r === 'ok') { FB.Shop.equip(cat, it.id); toast(it.name + ' bought and equipped'); paintProgress(); } else toast('Not enough coins');
                render();
              }));
              box.appendChild(a);
            });
          });
          if (FB.Progress.coins() < it.price) btn.classList.add('poor');
        }
        card.appendChild(btn); grid.appendChild(card);
      });
    }
    sc.refresh = render; render();
    return sc;
  }
  /* ---- Journey (story mode; levels in js/story.js) ---- */
  function buildJourney() {
    var sc = makeScreen('Journey');
    var head = el('div', 'm-card m-shopbal'), tot = el('span', 'm-stars'); head.appendChild(el('span', null, 'Stars')); head.appendChild(tot); sc.body.appendChild(head);
    sc.body.appendChild(el('div', 'm-muted', 'Pick a level and reach its goal score in that world. Earn up to 3 stars per level: the goal, 1.5x and 2x. A star or more opens the next level. 25 coins for a first clear and 15 for each new star.'));
    var list = el('div', 'm-lvlist'); sc.body.appendChild(list);
    function starsText(n) { return '\u2605'.repeat(n) + '\u2606'.repeat(3 - n); }
    function render() {
      tot.textContent = '\u2605 ' + FB.Story.total() + ' / ' + FB.Story.max(); list.innerHTML = '';
      FB.Story.levels.forEach(function (l) {
        var ok = FB.Story.unlocked(l.id), n = FB.Story.starsOf(l.id), card = el('div', 'm-card m-lv' + (ok ? '' : ' locked') + (n === 3 ? ' gold' : ''));
        var top = el('div', 'top'); top.appendChild(el('div', 'm-lvnum', String(l.id)));
        var tx = el('div'); tx.style.cssText = 'flex:1;min-width:0';
        tx.appendChild(el('div', 'nm', l.name)); tx.appendChild(el('div', 'm-muted', FB.Modes.byId(l.mode).name + ' \u00b7 ' + l.tip)); top.appendChild(tx);
        top.appendChild(el('div', 'm-lvstars' + (n ? ' on' : ''), starsText(n))); card.appendChild(top);
        card.appendChild(el('div', 'm-muted', 'Goal ' + l.stars[0] + ' / ' + l.stars[1] + ' / ' + l.stars[2] + ' points' + (FB.Story.bestOf(l.id) ? '   \u00b7   Best ' + FB.Story.bestOf(l.id) : '')));
        var btn;
        if (ok) btn = B('buttons/navigation/play_button', 'play', 'Play level ' + l.id, function () {
          if (!FB.Story.begin(l.id)) return; close(); applyToGame(); startGame();
        });
        else { btn = B('buttons/collection/locked_button', 'pill', 'Level ' + l.id + ' locked', function () {}); btn.disabled = true; }
        card.appendChild(btn); list.appendChild(card);
      });
    }
    sc.refresh = render; render();
    return sc;
  }
  /* ---- Level Editor and My Levels (engine in js/levels.js) ---- */
  function levelResultText(lv) {
    var r = lv.res; if (!r || (!r.best && !r.done)) return 'Not played yet';
    return r.done ? 'Finished in ' + r.time.toFixed(1) + ' s' : 'Best ' + r.best + ' of ' + lv.pipes.length + ' pipes';
  }
  function shareLevel(lv, res) {
    var text = 'Try my Flappy Bird level "' + lv.name + '"!' + (res ? ' I ' + (res.done ? 'finished it in ' + res.time.toFixed(1) + ' s' : 'got ' + res.passed + ' of ' + res.n + ' pipes') + '. Can you beat that?' : '');
    return FB.Android.share(text, FB.Levels.link(lv, res ? { passed: res.passed, done: res.done, time: res.time } : null)).then(function (r) {
      if (r === 'copied') toast('Level link copied'); else if (r === 'failed') toast('Sharing is not available here');
    });
  }
  function playLevel(lv, opts) { FB.Levels.begin(lv, opts); if (cur) close(); applyToGame(); startGame(); }

  function buildEditor() {
    var L = FB.Levels, sc = makeScreen('Level Editor'), lv = L.draft(), sel = 0, COLW = 56, H = 240, drag = -1;
    function persist() { L.saveDraft(lv); }
    var nameCard = el('div', 'm-card'), nameIn = el('input', 'm-input'); nameIn.type = 'text'; nameIn.maxLength = 20; nameIn.value = lv.name; nameIn.setAttribute('aria-label', 'Level name');
    nameIn.addEventListener('input', function () { lv.name = nameIn.value; persist(); });
    nameCard.appendChild(el('div', 'm-muted', 'Level name')); nameCard.appendChild(nameIn); sc.body.appendChild(nameCard);

    var setCard = el('div', 'm-card m-edset'), rangeVals = {};
    [['gap', 'Gap size'], ['speed', 'Pipe speed'], ['spacing', 'Distance between pipes']].forEach(function (k) {
      var row = el('div', 'm-rrow'), top = el('div', 'm-rlab'), val = el('span'), inp = el('input'); top.appendChild(el('span', null, k[1])); top.appendChild(val);
      inp.type = 'range'; inp.min = Math.round(L.RANGE[k[0]][0] * 100); inp.max = Math.round(L.RANGE[k[0]][1] * 100); inp.step = 5; inp.setAttribute('aria-label', k[1]);
      inp.addEventListener('input', function () { lv[k[0]] = inp.value / 100; val.textContent = inp.value + '%'; persist(); draw(); });
      rangeVals[k[0]] = [inp, val]; row.appendChild(top); row.appendChild(inp); setCard.appendChild(row);
    });
    sc.body.appendChild(setCard);
    function syncRanges() { Object.keys(rangeVals).forEach(function (k) { var v = Math.round(lv[k] * 100); rangeVals[k][0].value = v; rangeVals[k][1].textContent = v + '%'; }); }

    sc.body.appendChild(el('div', 'm-muted', 'Tap or drag a pipe to move its gap up or down. Swipe sideways to scroll. The dotted line joins the gap centres.'));
    var strip = el('div', 'm-strip'), cv = el('canvas'); cv.setAttribute('aria-label', 'Pipe layout'); strip.appendChild(cv); sc.body.appendChild(strip);
    var info = el('div', 'm-muted m-edinfo'); sc.body.appendChild(info);

    function draw() {
      var geo = L.geometry(game, lv), n = lv.pipes.length, W = n * COLW + 16, dpr = 2, ctx = cv.getContext('2d'), k = H / geo.playH, gap = geo.gapPx * k;
      cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#4EC0CA'; ctx.fillRect(0, 0, W, H);
      var st = L.steep(game, lv).list, bad = {}; st.forEach(function (i) { bad[i] = 1; });
      ctx.lineWidth = 2; ctx.strokeStyle = '#543847';
      function pipe(x, y, w, h, head, headTop) {
        ctx.fillStyle = bad[this.i] ? '#D6453D' : '#73BF2E'; ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
        var hy = headTop ? y + h - 14 : y; ctx.fillRect(x - 3, hy, w + 6, 14); ctx.strokeRect(x - 3, hy, w + 6, 14);
      }
      var pts = [];
      for (var i = 0; i < n; i++) {
        var x = 8 + i * COLW + (COLW - 40) / 2, top = L.topFor(geo, lv.pipes[i]) * k, ctxO = { i: i };
        pipe.call(ctxO, x, -2, 40, top + 2, true, true); pipe.call(ctxO, x, top + gap, 40, H - top - gap + 2, true, false);
        pts.push([x + 20, top + gap / 2]);
        if (i === sel) { ctx.save(); ctx.strokeStyle = '#FFD23F'; ctx.lineWidth = 3; ctx.setLineDash([5, 4]); ctx.strokeRect(x - 7, 3, 54, H - 6); ctx.restore(); }
        ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), x + 20, H - 5);
      }
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.setLineDash([3, 5]); ctx.beginPath();
      pts.forEach(function (p, j) { if (j) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke(); ctx.restore();
      var secs = n * geo.secPerPipe;
      info.textContent = n + ' pipes, about ' + secs.toFixed(0) + ' s to fly. ' + (st.length ? 'Pipes ' + st.join(', ') + ' (red) may be too steep to climb.' : 'No impossible climbs found (a rough check).');
      info.classList.toggle('warn', st.length > 0);
    }
    function setY(i, clientY) {
      var geo = L.geometry(game, lv), r = cv.getBoundingClientRect(), k = H / geo.playH, centre = clamp((clientY - r.top) / r.height * H, 0, H) / k;
      var top = centre - geo.gapPx / 2, f = geo.avail > 0 ? (top - geo.margin) / geo.avail : 0.5;
      lv.pipes[i] = Math.round(clamp(f, 0, 1) * L.STEPS); persist(); draw();
    }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    cv.addEventListener('pointerdown', function (e) {
      var r = cv.getBoundingClientRect(), i = Math.floor((e.clientX - r.left - 8) / COLW);
      if (i < 0 || i >= lv.pipes.length) return;
      sel = i; drag = i; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } setY(i, e.clientY);
    });
    cv.addEventListener('pointermove', function (e) { if (drag >= 0) setY(drag, e.clientY); });
    ['pointerup', 'pointercancel'].forEach(function (t) { cv.addEventListener(t, function () { drag = -1; }); });

    function tools(list) {
      var row = el('div', 'm-tools');
      list.forEach(function (t) { var b = tbtn(t[0], t[1], t[2], true); b.setAttribute('aria-label', t[3] || t[0]); row.appendChild(b); });
      sc.body.appendChild(row);
    }
    function nudge(d) { lv.pipes[sel] = clamp(lv.pipes[sel] + d, 0, L.STEPS); persist(); draw(); }
    tools([
      ['◀', 'gray', function () { sel = (sel + lv.pipes.length - 1) % lv.pipes.length; draw(); scrollToSel(); }, 'Previous pipe'],
      ['▲ UP', 'gray', function () { nudge(-1); }, 'Move gap up'],
      ['▼ DOWN', 'gray', function () { nudge(1); }, 'Move gap down'],
      ['▶', 'gray', function () { sel = (sel + 1) % lv.pipes.length; draw(); scrollToSel(); }, 'Next pipe']]);
    tools([
      ['ADD PIPE', 'green', function () { if (lv.pipes.length >= L.MAX_PIPES) { toast('Up to ' + L.MAX_PIPES + ' pipes'); return; } lv.pipes.push(lv.pipes[lv.pipes.length - 1]); sel = lv.pipes.length - 1; persist(); draw(); scrollToSel(); }, 'Add a pipe at the end'],
      ['INSERT', 'green', function () { if (lv.pipes.length >= L.MAX_PIPES) { toast('Up to ' + L.MAX_PIPES + ' pipes'); return; } lv.pipes.splice(sel + 1, 0, lv.pipes[sel]); sel++; persist(); draw(); scrollToSel(); }, 'Insert a pipe after the selected one'],
      ['REMOVE', 'red', function () { if (lv.pipes.length <= L.MIN_PIPES) { toast('A level needs at least ' + L.MIN_PIPES + ' pipes'); return; } lv.pipes.splice(sel, 1); sel = Math.min(sel, lv.pipes.length - 1); persist(); draw(); }, 'Remove the selected pipe']]);
    tools([
      ['RANDOM', 'purple', function () {
        var geo = L.geometry(game, lv), per = geo.avail > 0 ? geo.avail / L.STEPS : 1, ms = Math.max(1, Math.floor(geo.maxRise * 0.8 / per)), y = 17;
        lv.pipes = lv.pipes.map(function () { y = clamp(y + Math.round((Math.random() * 2 - 1) * ms), 2, L.STEPS - 2); return y; }); persist(); draw();
      }, 'Fill with a random but flyable course'],
      ['WAVE', 'purple', function () { lv.pipes = lv.pipes.map(function (v, i) { return Math.round(17 + 11 * Math.sin(i * 0.9)); }); persist(); draw(); }, 'Fill with a gentle wave'],
      ['CENTER', 'purple', function () { lv.pipes = lv.pipes.map(function () { return 17; }); persist(); draw(); }, 'Put every gap in the middle'],
      ['FIX STEEP', 'orange', function () { L.fixSteep(game, lv); persist(); draw(); toast('Steep climbs lowered'); }, 'Lower climbs that are too steep']]);

    function scrollToSel() { strip.scrollLeft = Math.max(0, sel * COLW - strip.clientWidth / 2 + COLW / 2); }

    var acts = el('div', 'm-card m-edacts');
    function actRow(list) { var row = el('div', 'm-tools'); list.forEach(function (t) { var b = tbtn(t[0], t[1], t[2]); row.appendChild(b); }); acts.appendChild(row); }
    actRow([
      ['TEST PLAY', 'green', function () { persist(); playLevel(lv, { test: true }); }],
      ['SAVE', 'blue', function () {
        var saved = L.save(lv); if (!saved) { toast('You can keep up to ' + L.MAX_SAVED + ' levels. Delete one first'); return; }
        lv.id = saved.id; persist(); toast('Level saved');
      }],
      ['SAVE AS NEW', 'blue', function () { var saved = L.save(lv, true); if (!saved) { toast('You can keep up to ' + L.MAX_SAVED + ' levels. Delete one first'); return; } lv.id = saved.id; persist(); toast('Saved as a new level'); }]]);
    actRow([
      ['SHARE LEVEL', 'purple', function () { shareLevel(lv); }],
      ['MY LEVELS', 'gray', function () { close(); open('levels'); }],
      ['NEW', 'red', function () { lv = L.blank(); sel = 0; persist(); nameIn.value = lv.name; syncRanges(); draw(); toast('Started a new level'); }]]);
    sc.body.appendChild(acts);
    sc.body.appendChild(el('div', 'm-muted', 'Rules are the same for everyone so results are fair: pipes do not move, your own physics tweaks are ignored, and level rounds earn no coins or XP.'));
    sc.after = function () { syncRanges(); draw(); };
    return sc;
  }

  function buildLevels() {
    var L = FB.Levels, sc = makeScreen('My Levels'), list = el('div', 'm-lvlist');
    var top = el('div', 'm-card'), r1 = el('div', 'm-tools');
    r1.appendChild(tbtn('NEW LEVEL', 'green', function () { L.saveDraft(L.blank()); close(); open('editor'); }));
    r1.appendChild(tbtn('OPEN EDITOR', 'blue', function () { close(); open('editor'); }));
    top.appendChild(r1); top.appendChild(el('div', 'm-muted', 'Design your own course pipe by pipe, set the gap and speed, save it and share it with a link.'));
    sc.body.appendChild(top);
    var imp = el('div', 'm-card'), inp = el('input', 'm-input'); inp.type = 'text'; inp.placeholder = 'Paste a level link here'; inp.setAttribute('aria-label', 'Level link');
    imp.appendChild(el('div', 'm-muted', 'Got a level link from a friend?')); imp.appendChild(inp);
    var ir = el('div', 'm-tools'); ir.appendChild(tbtn('IMPORT', 'purple', function () {
      var p = L.parseLink(inp.value); if (!p) { toast('That is not a level link'); return; }
      var saved = L.save(p.level, true); if (!saved) { toast('You can keep up to ' + L.MAX_SAVED + ' levels. Delete one first'); return; }
      inp.value = ''; toast('Imported "' + saved.name + '"'); render();
    })); imp.appendChild(ir); sc.body.appendChild(imp);
    sc.body.appendChild(list);
    function card(lv, mine) {
      var cd = el('div', 'm-card m-lv'), t = el('div', 'top'), tx = el('div'); tx.style.cssText = 'flex:1;min-width:0';
      tx.appendChild(el('div', 'nm', lv.name));
      tx.appendChild(el('div', 'm-muted', lv.pipes.length + ' pipes · gap ' + Math.round(lv.gap * 100) + '% · speed ' + Math.round(lv.speed * 100) + '%'));
      t.appendChild(tx); cd.appendChild(t); cd.appendChild(el('div', 'm-muted', mine ? levelResultText(lv) : 'Example level'));
      var row = el('div', 'm-tools');
      row.appendChild(tbtn('PLAY', 'green', function () { playLevel(lv); }));
      if (mine) {
        row.appendChild(tbtn('EDIT', 'blue', function () { L.saveDraft(lv); close(); open('editor'); }));
        row.appendChild(tbtn('SHARE', 'purple', function () { shareLevel(lv, lv.res && (lv.res.done || lv.res.best) ? { passed: lv.res.best, done: lv.res.done, time: lv.res.time, n: lv.pipes.length } : null); }));
        var del = tbtn('DELETE', 'red', function () {
          if (del.dataset.arm) { L.remove(lv.id); toast('Level deleted'); render(); return; }
          del.dataset.arm = '1'; del.textContent = 'SURE?'; setTimeout(function () { if (del.isConnected) { delete del.dataset.arm; del.textContent = 'DELETE'; } }, 3000);
        }); row.appendChild(del);
      } else {
        row.appendChild(tbtn('COPY TO MY LEVELS', 'blue', function () { var sv = L.save(lv, true); toast(sv ? 'Copied to My Levels' : 'You can keep up to ' + L.MAX_SAVED + ' levels'); render(); }));
      }
      cd.appendChild(row); return cd;
    }
    function render() {
      list.innerHTML = ''; var mine = L.list();
      list.appendChild(el('div', 'm-sect', 'My levels (' + mine.length + ' of ' + L.MAX_SAVED + ')'));
      if (!mine.length) list.appendChild(el('div', 'm-muted', 'Nothing saved yet. Make a level or copy an example below.'));
      mine.forEach(function (lv) { list.appendChild(card(lv, true)); });
      list.appendChild(el('div', 'm-sect', 'Examples'));
      L.examples().forEach(function (lv) { list.appendChild(card(lv, false)); });
    }
    sc.refresh = render; render();
    return sc;
  }
  var SCREENS = { editor: buildEditor, levels: buildLevels, journey: buildJourney, shop: buildShop, worlds: buildWorlds, collection: buildCollection, environment: buildEnvironment, stats: buildStats, achievements: buildAchievements, help: buildHelp };

  /* ------------------------------------------------------------------ home / gameplay layers */
  function build() {
    // home
    $.home = el('div', 'm-layer'); $.home.hidden = true;
    var top = el('div', 'm-top'), best = el('div', 'm-best'); best.appendChild(ico('trophy')); $.best = el('span', null, 'BEST 0'); best.appendChild($.best);
    var left = el('div', 'm-left'); left.appendChild(best);
    $.lvl = el('button', 'm-best m-lvl'); $.lvl.type = 'button'; $.lvl.setAttribute('aria-label', 'Level, coins and daily challenges');
    $.lvlTxt = el('span', null, 'LV 1'); $.lvlBar = el('span', 'm-minibar'); $.lvlFill = el('i'); $.lvlBar.appendChild($.lvlFill); $.coinTxt = el('span', 'm-coins', '0');
    $.lvl.appendChild($.lvlTxt); $.lvl.appendChild($.lvlBar); $.lvl.appendChild($.coinTxt);
    $.lvl.addEventListener('click', function () { act(function () { open('achievements'); }); });
    left.appendChild($.lvl);
    var chips = el('div', 'm-chiprow');
    $.shopBtn = el('button', 'm-best m-shopchip', 'SHOP'); $.shopBtn.type = 'button'; $.shopBtn.setAttribute('aria-label', 'Coin shop');
    $.shopBtn.addEventListener('click', function () { act(function () { open('shop'); }); });
    $.storyBtn = el('button', 'm-best m-shopchip m-storychip', 'JOURNEY'); $.storyBtn.type = 'button'; $.storyBtn.setAttribute('aria-label', 'Journey story mode');
    $.storyBtn.addEventListener('click', function () { act(function () { open('journey'); }); });
    $.levelsBtn = el('button', 'm-best m-shopchip m-lvchip', 'LEVEL EDITOR'); $.levelsBtn.type = 'button'; $.levelsBtn.setAttribute('aria-label', 'Level editor and my levels');
    $.levelsBtn.addEventListener('click', function () { act(function () { open('levels'); }); });
    chips.appendChild($.shopBtn); chips.appendChild($.storyBtn); chips.appendChild($.levelsBtn); left.appendChild(chips);
    var grp = el('div', 'grp');
    $.sound = B('buttons/navigation/sound_button', 'small', 'Sound on or off', function () {
      var on = !S.values.soundEnabled; S.set('soundEnabled', on); game.S.soundEnabled = on; if (on) game.playSound('swooshing'); paintSound();
    });
    $.music = B('buttons/navigation/music_button', 'small', 'Music on or off', function () { S.set('musicEnabled', !S.values.musicEnabled); paintSound(); });
    grp.appendChild($.music); grp.appendChild($.sound);
    grp.appendChild(B('buttons/navigation/help_button', 'small', 'How to play', function () { open('help'); }));
    grp.appendChild(B('buttons/navigation/settings_shortcut_button', 'small', 'Settings', openSettings));
    top.appendChild(left); top.appendChild(grp); $.home.appendChild(top);
    $.play = B('buttons/navigation/play_button', 'play', 'Play', startGame); $.play.id = 'm-play'; $.home.appendChild($.play);
    $.mode = el('button', 'm-best m-modechip'); $.mode.type = 'button'; $.mode.setAttribute('aria-label', 'Choose world'); $.mode.addEventListener('click', function () { act(function () { open('worlds'); }); });
    $.home.appendChild($.mode);
    $.chalHome = el('button', 'm-best m-chalchip'); $.chalHome.type = 'button'; $.chalHome.hidden = true; $.chalHome.setAttribute('aria-label', 'End the friend challenge');
    $.chalHome.addEventListener('click', function () { act(function () { FB.Challenge.end(); applyToGame(); toast('Challenge ended'); last = ''; }); });
    $.home.appendChild($.chalHome);
    $.botRow = el('div', 'm-botrow');
    $.botBtn = B('buttons/navigation/bot_button', 'small', 'Bot on or off', function () { FB.Bot.toggle(game); paintBot(); toast(FB.Bot.on ? 'Bot on. Press Play and watch it fly' : 'Bot off'); });
    $.botLvl = el('button', 'm-best m-botchip'); $.botLvl.type = 'button'; $.botLvl.setAttribute('aria-label', 'Bot level');
    $.botLvl.addEventListener('click', function () { act(function () { FB.Bot.cycleLevel(); paintBot(); }); });
    $.rival = el('button', 'm-best m-botchip'); $.rival.type = 'button'; $.rival.setAttribute('aria-label', 'Race the bot');
    $.rival.addEventListener('click', function () { act(function () { S.set('rival', !S.values.rival); paintBot(); toast(S.values.rival ? 'A bot bird will race you' : 'Racing off'); }); });
    $.botRow.appendChild($.botBtn); $.botRow.appendChild($.botLvl); $.botRow.appendChild($.rival); $.home.appendChild($.botRow);
    $.followRow = el('div', 'm-botrow');
    $.followBtn = B('buttons/navigation/followbot_button', 'small', 'Pipe followbot on or off', function () { FB.Follow.toggle(game); paintBot(); toast(FB.Follow.on ? 'Pipe followbot on. Pipes follow the bird. Rounds do not count' : 'Pipe followbot off'); });
    $.followLbl = el('button', 'm-best m-botchip'); $.followLbl.type = 'button'; $.followLbl.setAttribute('aria-label', 'Pipe followbot');
    $.followLbl.addEventListener('click', function () { act(function () { FB.Follow.toggle(game); paintBot(); toast(FB.Follow.on ? 'Pipe followbot on. Pipes follow the bird. Rounds do not count' : 'Pipe followbot off'); }); });
    $.followRow.appendChild($.followBtn); $.followRow.appendChild($.followLbl); $.home.appendChild($.followRow);
    $.abil = el('div', 'm-abil'); $.abilTxt = el('div', 'm-abiltxt');
    $.abilBtn = B('buttons/gameplay/ability_button', 'small', 'Use bird ability', function () { FB.Ability.use(game); });
    $.abil.appendChild($.abilBtn); $.abil.appendChild($.abilTxt); root.appendChild($.abil);
    var nav = el('div', 'm-nav');
    nav.appendChild(B('buttons/navigation/collection_button', 'tile', 'Bird Collection', function () { open('collection'); }));
    nav.appendChild(B('buttons/navigation/environment_button', 'tile', 'World and Environment', function () { open('environment'); }));
    nav.appendChild(B('buttons/navigation/worlds_button', 'tile', 'Worlds', function () { open('worlds'); }));
    nav.appendChild(B('buttons/navigation/statistics_button', 'tile', 'Statistics', function () { open('stats'); }));
    nav.appendChild(B('buttons/navigation/replays_button', 'tile', 'Replays', function () { open('replays'); }));
    nav.appendChild(B('buttons/navigation/achievements_button', 'tile', 'Achievements', function () { open('achievements'); }));
    nav.appendChild(B('buttons/navigation/settings_button', 'tile', 'Settings', openSettings));
    $.home.appendChild(nav);
    // pause button
    $.pauseBtn = el('div', 'm-layer'); $.pauseBtn.hidden = true;
    var pb = B('buttons/gameplay/pause_button', 'sq', 'Pause', function () { game.pauseGame(); game.feel('pause'); }); pb.id = 'm-pausebtn'; $.pauseBtn.appendChild(pb);
    // pause menu
    $.pauseMenu = el('div', 'm-pausemenu'); $.pauseMenu.hidden = true;
    var pt = el('div', 'm-title', 'Paused'); $.pauseMenu.appendChild(pt);
    $.pauseMenu.appendChild(B('buttons/gameplay/resume_button', 'pill', 'Resume', function () { game.resumeFromPause(); }));
    $.botPause = B('buttons/gameplay/bot_pause_button', 'pill', 'Bot', function () { FB.Bot.toggle(game); paintBot(); game.resumeFromPause(); });
    $.pauseMenu.appendChild($.botPause);
    $.ghostPause = B('buttons/gameplay/ghost_off_button', 'pill', 'Ghost off', function () { S.set('ghost', !S.values.ghost); FB.Ghost.refresh(game); paintBot(); toast(S.values.ghost ? 'Ghost on' : 'Ghost off'); });
    $.pauseMenu.appendChild($.ghostPause);
    $.pauseMenu.appendChild(B('buttons/gameplay/restart_button', 'pill', 'Restart', restartRound));
    $.pauseMenu.appendChild(B('buttons/gameplay/exit_to_menu_button', 'pill', 'Home', goHome));
    // game over
    $.over = el('div', 'm-layer'); $.over.hidden = true;
    var go = el('div', 'm-gameover'), r2 = el('div', 'row2');
    $.reward = el('div', 'm-reward'); go.appendChild($.reward);
    $.goNote = el('div', 'm-gonote'); go.appendChild($.goNote);
    go.appendChild(B('buttons/gameplay/restart_button', 'pill', 'Restart', gameOverRestart));
    r2.appendChild(B('buttons/gameplay/exit_to_menu_button', 'pill', 'Home', gameOverHome));
    r2.appendChild(B('buttons/gameplay/stats_shortcut_button', 'pill', 'Statistics', function () { open('stats'); }));
    r2.appendChild(B('buttons/gameplay/share_button', 'sq', 'Share score and challenge link', shareRound));
    r2.appendChild(B('buttons/gameplay/card_button', 'sq', 'Save score card', function () { FB.Card.save(game).then(function () { toast('Score card saved'); }); }));
    go.appendChild(r2);
    var r3 = el('div', 'row3');
    $.nextBtn = tbtn('NEXT LEVEL', 'green', function () {
      var res = FB.Story.result(), nx = res && FB.Story.byId(res.level.id + 1); if (!nx || !FB.Story.begin(nx.id)) return; gameOverRestart();
    });
    $.clipBtn = tbtn('SAVE CLIP', 'purple', function () {
      if (!FB.Clips.ready()) { toast('The clip is still saving. Try again in a second'); return; }
      FB.Clips.save().then(function (r) { if (r === 'saved') toast('Clip saved'); else if (r === 'shared') toast('Clip shared'); });
    });
    $.chalBtn = tbtn('CHALLENGE A FRIEND', 'blue', shareRound);
    $.editBtn = tbtn('EDIT LEVEL', 'orange', function () {
      var a = FB.Levels.active(); if (!a) return; FB.Levels.saveDraft(a.level); FB.Levels.wantEditor = true; gameOverHome();
    });
    $.watchBtn = tbtn('WATCH REPLAY', 'green', function () { FB.Replay.UI.watchLast(); });
    r3.appendChild($.nextBtn); r3.appendChild($.editBtn); r3.appendChild($.watchBtn); r3.appendChild($.clipBtn); r3.appendChild($.chalBtn); go.appendChild(r3);
    $.over.appendChild(go); $.goBox = go;
    [$.home, $.pauseBtn, $.pauseMenu, $.over].forEach(function (e) { root.appendChild(e); });
  }
  function tbtn(text, color, fn, fast) {               // small text button in the game's font (no PNG art needed); fast = no double-tap guard
    var b = el('button', 'm-tbtn ' + color, text); b.type = 'button';
    b.addEventListener('click', function (e) { e.stopPropagation(); if (fast) fn(); else act(fn); }); return b;
  }
  function shareRound() {
    var la = FB.Levels.active(), lr = FB.Levels.result();
    if (la && lr) { var lv = la.level; shareLevel(lv, { passed: lr.passed, done: lr.done, time: lr.time, n: lr.n }); return; }
    var m = FB.Modes.byId(FB.Modes.idOf(S.values)).name, sc = Math.floor(game.score), link = FB.Challenge.link(game);
    FB.Card.share(game, 'I scored ' + sc + ' in Flappy Bird (' + m + ')! Play the same pipes and beat me:', link).then(function (r) {
      if (r === 'copied') toast('Score and challenge link copied'); else if (r === 'failed') toast('Sharing is not available here');
    });
  }
  function note(cls, text) { var d = el('div', 'm-note ' + cls, text); $.goNote.appendChild(d); }
  function paintGameOverNotes() {
    $.goNote.innerHTML = '';
    var ch = FB.Challenge.result(), sr = FB.Story.result(), stars = ['\u2606\u2606\u2606', '\u2605\u2606\u2606', '\u2605\u2605\u2606', '\u2605\u2605\u2605'];
    if (sr) {
      if (sr.cheat) note('', 'LEVEL ' + sr.level.id + ': practice and bot rounds do not count');
      else if (sr.passed) {
        note('win', 'LEVEL ' + sr.level.id + ' ' + (sr.newStars || sr.coins ? 'CLEARED ' : 'DONE ') + stars[sr.stars] + (sr.coins ? '  +' + sr.coins + ' coins' : ''));
        if (sr.unlockedNext) note('win', 'LEVEL ' + (sr.level.id + 1) + ' UNLOCKED');
      } else note('lose', 'LEVEL ' + sr.level.id + ': REACH ' + sr.level.stars[0] + ' (YOU GOT ' + sr.score + ')');
    }
    var lr = FB.Levels && FB.Levels.result();
    if (lr) {
      if (lr.done) note('win', 'LEVEL COMPLETE IN ' + lr.time.toFixed(1) + ' S' + (lr.newBest && !lr.test ? '  NEW BEST' : ''));
      else note('lose', lr.passed + ' OF ' + lr.n + ' PIPES' + (lr.newBest && !lr.test ? '  NEW BEST' : ''));
      if (lr.test) note('', 'TEST RUN: NOT SAVED');
      if (lr.cmp) note(lr.cmp.win ? 'win' : lr.cmp.tie ? '' : 'lose', lr.cmp.text);
    }
    if (ch) {
      if (ch.win) note('win', 'YOU BEAT YOUR FRIEND! ' + ch.mine + ' TO ' + ch.theirs + (ch.coins ? '  +' + ch.coins + ' coins' : ''));
      else if (ch.tie) note('', 'TIED AT ' + ch.mine + '. ONE MORE TRY!');
      else note('lose', (ch.theirs - ch.mine) + ' SHORT OF YOUR FRIEND\'S ' + ch.theirs);
    }
    $.goNote.hidden = !$.goNote.firstChild;
    $.nextBtn.hidden = !(sr && sr.passed && !sr.cheat && FB.Story.byId(sr.level.id + 1));
    $.clipBtn.hidden = !(FB.Clips && FB.Clips.supported() && FB.Clips.enabled());
    $.editBtn.hidden = !FB.Levels.active();
    $.watchBtn.hidden = !(FB.Replay && FB.Replay.Recorder.enabled());
  }
  function paintSound() {
    var on = !!S.values.soundEnabled; setFile($.sound, on ? 'buttons/navigation/sound_button' : 'buttons/navigation/sound_off_button');
    $.sound.setAttribute('aria-pressed', on ? 'true' : 'false');
    var mu = !!S.values.musicEnabled; setFile($.music, mu ? 'buttons/navigation/music_button' : 'buttons/navigation/music_off_button'); $.music.setAttribute('aria-pressed', mu ? 'true' : 'false');
  }
  function paintBot() {
    if (!$.botBtn) return;
    var on = FB.Bot.on; $.botBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); $.botBtn.classList.toggle('sel', on);
    $.botLvl.textContent = (on ? 'BOT ON  ' : 'BOT  ') + FB.Bot.levelName() + '  BEST ' + FB.Bot.best() + (FB.Bot.learned() ? '  ROUNDS ' + FB.Bot.learned() : '');
    $.botLvl.classList.toggle('on', on);
    var fo = FB.Follow.on; $.followBtn.setAttribute('aria-pressed', fo ? 'true' : 'false'); $.followBtn.classList.toggle('sel', fo);
    $.followLbl.textContent = 'PIPE FOLLOWBOT  ' + (fo ? 'ON' : 'OFF'); $.followLbl.classList.toggle('on', fo);
    $.rival.textContent = S.values.rival ? 'RACE ON' : 'RACE'; $.rival.classList.toggle('on', !!S.values.rival);
    var gh = !!S.values.ghost; setFile($.ghostPause, gh ? 'buttons/gameplay/ghost_off_button' : 'buttons/gameplay/ghost_on_button'); $.ghostPause.setAttribute('aria-label', gh ? 'Ghost off' : 'Ghost on');
    setFile($.botPause, on ? 'buttons/gameplay/bot_stop_button' : 'buttons/gameplay/bot_pause_button');
    $.botPause.setAttribute('aria-label', on ? 'Stop bot' : 'Bot');
  }


  function promptLevel() {
    var p = FB.Levels && FB.Levels.pending(); if (!p) return;
    dialog(function (box, end) {
      var by = p.by, n = p.level.pipes.length;
      box.appendChild(el('h3', null, 'A friend made a level'));
      box.appendChild(el('div', null, '"' + p.level.name + '" has ' + n + ' pipes.' + (by ? ' They ' + (by.passed >= n ? 'finished it in ' + by.time.toFixed(1) + ' s' : 'reached ' + by.passed + ' of ' + n + ' pipes') + '. Can you beat that?' : ' Want to try it?')));
      box.appendChild(el('div', 'm-muted', 'A copy is kept in My Levels. Level rounds earn no coins or XP.'));
      var a = el('div', 'acts');
      a.appendChild(B('buttons/settings/close_button', 'sq', 'Not now', function () { FB.Levels.decline(); end(); }));
      a.appendChild(B('buttons/navigation/play_button', 'play', 'Play this level', function () {
        var r = FB.Levels.accept(); end(); if (!r) return;
        if (game.gameState !== 'HOME') return;
        playLevel(r.level, { target: r.by ? { passed: r.by.passed, time: r.by.time } : null });
      }));
      box.appendChild(a);
    });
  }

  function promptChallenge() {
    var p = FB.Challenge && FB.Challenge.pending(); if (!p) return;
    dialog(function (box, end) {
      box.appendChild(el('h3', null, 'Challenge from a friend'));
      box.appendChild(el('div', null, 'Your friend scored ' + p.score + ' in ' + FB.Challenge.worldName(p.mode) + '. You get the exact same pipes. Can you beat them?'));
      box.appendChild(el('div', 'm-muted', 'Winning for the first time pays 25 coins. You can leave the challenge from the home screen.'));
      var a = el('div', 'acts');
      a.appendChild(B('buttons/settings/close_button', 'sq', 'Not now', function () { FB.Challenge.decline(); end(); }));
      a.appendChild(B('buttons/navigation/play_button', 'play', 'Accept challenge', function () {
        var c = FB.Challenge.accept(); end(); applyToGame(); if (c) toast('Challenge accepted: beat ' + c.score); last = '';
      }));
      box.appendChild(a);
    });
  }
  function paintProgress() {
    var li = FB.Progress.levelInfo(); $.lvlTxt.textContent = 'LV ' + li.level; $.lvlFill.style.width = Math.round(li.into / li.need * 100) + '%'; $.coinTxt.textContent = FB.Progress.coins();
  }

  var last = '', lastUi = false;
  function uiBack() { if (FB.UI && FB.UI.open) FB.UI.close(); }
  function tick() {
    requestAnimationFrame(tick);
    var splash = document.getElementById('splash'), g = game, gs = g.gameState;
    var uiOpen = FB.UI && FB.UI.isBlocked && FB.UI.isBlocked();
    var ready = !(splash && !splash.hidden) && !uiOpen && !cur && !g.settingsOpening;
    var vHome = ready && gs === 'HOME';
    if (vHome && FB.Levels.wantEditor) { FB.Levels.wantEditor = false; open('editor'); }
    var vPauseBtn = ready && gs === 'PLAYING' && !!g.S.pauseButton && !g.isPaused;
    var vPause = !uiOpen && !cur && g.isPaused && gs === 'PLAYING';
    var vOver = ready && gs === 'PANEL_SLIDING' && !g.isRestarting && g.gameOverElementsY === g.gameOverElementsTargetY && g.displayedScore === g.score && g.playButtonRect.bottom > 0;
    if (FB.Music) {
      var duck = g.isPaused || uiOpen || !!cur || gs === 'HOME' ? 0.45 : 1;
      FB.Music.sync(!!(S.values.soundEnabled && S.values.musicEnabled), (S.values.musicVolume / 100) * duck, FB.Music.tuneFor(g.S && g.S.modeId, gs === 'HOME'));
    }
    if ($.abil) {
      var showA = FB.Ability.visible(g) && !g.isPaused && !cur && !uiOpen;
      $.abil.hidden = !showA;
      if (showA) { var inf = FB.Ability.info(g), act2 = FB.Ability.active(g), rdy = FB.Ability.ready(g);
        $.abilTxt.textContent = act2 ? inf.name + ' ON' : rdy ? inf.name + ' (E)' : inf.name + ' ' + FB.Ability.cooldown(g);
        $.abilBtn.disabled = !rdy; $.abil.classList.toggle('ready', rdy); }
    }
    if (uiOpen !== lastUi) { lastUi = uiOpen; if (uiOpen) FB.Nav.push(uiBack); else FB.Nav.pop(uiBack); paintBot(); }
    var u = uScale(), chA = FB.Challenge && FB.Challenge.active(), key = [vHome, vPauseBtn, vPause, vOver, u.toFixed(2), canvas.width, canvas.height, chA ? chA.seed : 0].join();
    if (key !== last) {
      last = key; root.style.setProperty('--u', u);
      $.home.hidden = !vHome; $.pauseBtn.hidden = !vPauseBtn; $.pauseMenu.hidden = !vPause; $.over.hidden = !vOver;
      if (vOver) {
        var rw = game.lastReward;
        $.reward.textContent = rw ? '+' + rw.xp + ' XP   +' + rw.coins + ' coins' + (rw.levelUp ? '   LEVEL ' + rw.levelUp + '!' : '') : '';
        $.reward.hidden = !rw; paintGameOverNotes();
        if (rw && !rw.shown) { rw.shown = true; if (rw.levelUp) toast('Level ' + rw.levelUp + ' reached!'); else if (rw.quests.length) toast('Daily challenge complete!'); }
      }
      if (vHome) { $.chalHome.hidden = !chA; if (chA) $.chalHome.textContent = 'CHALLENGE: BEAT ' + chA.score + '  \u2715'; paintProgress(); $.mode.textContent = 'WORLD: ' + FB.Modes.byId(FB.Modes.idOf(S.values)).name.toUpperCase(); $.best.textContent = 'BEST ' + Math.max(FB.Store.getHighScore(), 0); paintSound(); }
    }
    if (vHome) { var gm = homeGeom(g); $.play.style.top = gm.top + 'px'; $.mode.style.top = (gm.top + gm.h + 10) + 'px'; $.botRow.style.top = (gm.top + gm.h + 10 + 40 * u) + 'px'; $.followRow.style.top = (gm.top + gm.h + 10 + 98 * u) + 'px'; $.chalHome.style.top = (gm.top - 32 * u) + 'px'; }
    if (vOver) { var d = dprOf(), top0 = g.playButtonRect.top / d; $.goBox.style.top = top0 + 'px'; var hh = $.goBox.offsetHeight, room = window.innerHeight - hh - 8 - 6; if (room < top0) $.goBox.style.top = Math.max(room, 0) + 'px'; }
  }

  FB.Menu = {
    /* other modules can add a screen: build(kit) returns {el, scroll, after, destroy} */
    register: function (name, build) { SCREENS[name] = function () { return build({ dialog: dialog, toast: toast, close: close }); }; },
    init: function (g, canv) {
      game = g; canvas = canv; root = el('div'); root.id = 'menu-root'; document.body.appendChild(root);
      build(); paintSound(); paintProgress(); paintBot();
      document.addEventListener('keydown', function (e) {
        if ((e.key === 'b' || e.key === 'B') && !e.ctrlKey && !e.metaKey && !e.altKey && !cur && !(FB.UI && FB.UI.isBlocked && FB.UI.isBlocked()) && !/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) { FB.Bot.toggle(game); paintBot(); toast(FB.Bot.on ? 'Bot on' : 'Bot off'); }
      });
      FB.Nav.init();
      setTimeout(promptChallenge, 1800); setTimeout(promptLevel, 1900);
      FB.Nav.onEmpty = function () {
        var gs = game.gameState;
        if (gs === 'HOME') return false;
        if (gs === 'PLAYING') { if (game.isPaused) game.resumeFromPause(); else game.pauseGame(); return true; }
        if (gs === 'WAITING') { goHome(); return true; }
        if (gs === 'PANEL_SLIDING') { gameOverHome(); return true; }
        return true;
      }; requestAnimationFrame(tick);
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape' || !cur) return;
        var dlg = root.querySelector('.m-scrim'); if (dlg) dlg.parentNode.removeChild(dlg); else close();
        e.stopPropagation();
      }, true);
      window.addEventListener('pagehide', function () { if (cur) close(); });
    },
    open: open, close: close, applyToGame: function () { applyToGame(); },
    isBlocked: function () { return !!cur; },
    refreshBot: paintBot,
    play: function () { startGame(); },
    restartRound: function () { restartRound(); },
    toast: function (t) { toast(t); },
    hasScreen: function () { return !!cur; },
    scrollScreen: function (dy) { if (cur && cur.scroll) cur.scroll.scrollTop += dy; },
    restartFromGameOver: function () { gameOverRestart(); },
    refreshProgress: function () { if (cur && cur.refresh && (cur.name === 'achievements' || cur.name === 'collection')) cur.refresh(); },
    refreshHelp: function () { if (cur && cur.name === 'help' && cur.refresh) cur.refresh(); },
    refreshAch: function () { if (cur && cur.name === 'achievements' && cur.refresh) cur.refresh(); }
  };
})(window.FB);
