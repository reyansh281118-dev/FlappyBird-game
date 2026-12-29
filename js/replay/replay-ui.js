/*
 * replay-ui.js - Replay Library, Viewer (with timeline), Analysis and Export screens.
 * Built as one screen of the main menu (FB.Menu), so game input is blocked and the phone's Back button works.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay, S = R.Storage;
  var kit = null, host = null, stack = [], openRequest = null, job = null, chip = null;
  var CAM_KEY = 'flappybird.replay.crashcam';
  function crashCam() { return !!FB.Settings.values.replayCrashCam; }

  /* ------------------------------------------------------------------ helpers */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function btn(text, fn, cls, label) {
    var b = el('button', 'rp-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; if (label) { b.setAttribute('aria-label', label); b.title = label; }
    b.addEventListener('click', function (e) { e.stopPropagation(); if (!b.disabled) fn(b); });
    return b;
  }
  function select(options, value, fn, label) {
    var s = el('select', 'rp-select'); s.setAttribute('aria-label', label);
    options.forEach(function (o) { var x = el('option', null, o[1]); x.value = o[0]; s.appendChild(x); });
    s.value = value; s.addEventListener('change', function () { fn(s.value); });
    return s;
  }
  function size(bytes) { return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB'; }
  function when(at) { var d = new Date(at); return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  function titleOf(m) { return m.title || (m.level ? m.level : m.modeName) + ' - ' + m.score + (m.score === 1 ? ' point' : ' points'); }
  function num(v, digits, unit) { return v == null || !isFinite(v) ? '—' : v.toFixed(digits) + (unit || ''); }
  function toast(t) { if (kit) kit.toast(t); }
  function ask(title, text, yes, fn) {
    kit.dialog(function (box, end) {
      add(box, el('h3', null, title), el('div', null, text), add(el('div', 'rp-row'), btn('Cancel', end), btn(yes, function () { end(); fn(); }, 'danger')));
    });
  }
  function prompt(title, value, fn) {
    kit.dialog(function (box, end) {
      var input = el('input', 'rp-input'); input.value = value; input.maxLength = 60; input.setAttribute('aria-label', title);
      input.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { end(); fn(input.value.trim()); } });
      add(box, el('h3', null, title), input, add(el('div', 'rp-row'), btn('Cancel', end), btn('Save', function () { end(); fn(input.value.trim()); }, 'gold')));
    });
  }

  /* ------------------------------------------------------------------ view stack */
  function show(view) {
    var top = stack[stack.length - 1];
    if (top) { if (top.leave) top.leave(); top.el.hidden = true; }
    stack.push(view); host.appendChild(view.el);
    if (stack.length > 1 && FB.Nav) FB.Nav.push(navBack);
    if (view.enter) view.enter();
  }
  function navBack() { pop(); }
  function back() { if (stack.length > 1) { if (FB.Nav) FB.Nav.pop(navBack); pop(); } else kit.close(); }
  function pop() {
    var v = stack.pop(); if (!v) return;
    if (v.destroy) v.destroy();
    if (v.el.parentNode) v.el.parentNode.removeChild(v.el);
    var top = stack[stack.length - 1];
    if (top) { top.el.hidden = false; if (top.enter) top.enter(); }
  }
  function page(title, cls) {
    var v = { el: el('div', 'rp-view ' + (cls || '')) }, head = el('div', 'rp-head'), b = btn('‹', back, 'icon', 'Back');
    v.title = el('div', 'rp-title', title);
    v.head = add(head, b, v.title);
    v.body = el('div', 'rp-body');
    add(v.el, head, v.body);
    return v;
  }

  /* ------------------------------------------------------------------ library */
  var filter = { tab: 'recent', q: '', mode: '', sort: 'new' };
  function library() {
    var v = page('Replays'), all = [], persistent = true;
    var tabs = el('div', 'rp-tabs'), tools = el('div', 'rp-tools'), list = el('div', 'rp-list'), usage = el('div', 'rp-card rp-usage'), warn = el('div', 'rp-warn');
    warn.hidden = true;
    [['recent', 'Recent'], ['best', 'Personal bests'], ['fav', 'Favourites'], ['all', 'All']].forEach(function (t) {
      var b = btn(t[1], function () { filter.tab = t[0]; paint(); }, 'tab'); b.dataset.tab = t[0]; tabs.appendChild(b);
    });
    var search = el('input', 'rp-input'); search.type = 'search'; search.placeholder = 'Search title, world, score'; search.value = filter.q; search.setAttribute('aria-label', 'Search replays');
    search.addEventListener('input', function () { filter.q = search.value; paint(); });
    search.addEventListener('keydown', function (e) { e.stopPropagation(); });
    var modeSel = select([['', 'All modes']].concat(FB.Modes.list.map(function (m) { return [m.id, m.name]; })), filter.mode, function (x) { filter.mode = x; paint(); }, 'Filter by game mode');
    var sortSel = select([['new', 'Newest first'], ['old', 'Oldest first'], ['high', 'Highest score'], ['low', 'Lowest score']], filter.sort, function (x) { filter.sort = x; paint(); }, 'Sort');
    var file = el('input'); file.type = 'file'; file.accept = '.fbreplay,.json,application/json,application/gzip'; file.hidden = true;
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; file.value = '';
      if (!f) return;
      if (f.size > 20 * 1048576) return toast('That file is too large for a replay');
      new Promise(function (ok, no) {                  // FileReader: also works in older WebViews
        var reader = new FileReader();
        reader.onload = function () { ok(reader.result); }; reader.onerror = function () { no(new Error('The file could not be read')); };
        reader.readAsArrayBuffer(f);
      }).then(function (buf) { return S.importFile(buf); }).then(function () { toast('Replay imported'); load(); }, function (e) { toast(e.message || 'Import failed'); });
    });
    add(tools, search, modeSel, sortSel, btn('Import file', function () { file.click(); }), file);
    if (FB.X && FB.X.Registry.get('replaystudio')) add(tools, btn('Studio', function () { FB.Menu.close(); FB.X.Hub.openFeature('replaystudio'); }));
    var day = el('div', 'rp-day');
    add(v.body, warn, day, tabs, tools, list, usage);

    function card(m) {
      var c = el('div', 'rp-card rp-item'), main = el('button', 'rp-main'); main.type = 'button';
      var badges = el('div', 'rp-badges');
      if (m.pb) badges.appendChild(el('span', 'rp-badge gold', 'BEST'));
      if (m.bot) badges.appendChild(el('span', 'rp-badge', 'BOT'));
      else if (m.assisted) badges.appendChild(el('span', 'rp-badge', 'ASSISTED'));
      if (m.interrupted) badges.appendChild(el('span', 'rp-badge red', 'INTERRUPTED'));
      add(main, el('div', 'rp-score', String(m.score)), add(el('div', 'rp-info'), el('div', 'rp-name', titleOf(m)),
        el('div', 'rp-sub', m.modeName + ' · ' + m.sky + ' · ' + m.skin + (m.level ? ' · ' + m.level : '')),
        el('div', 'rp-sub', when(m.at) + ' · ' + R.time(m.survival) + ' · ' + size(m.size) + ' · v' + m.gameVersion), badges));
      main.addEventListener('click', function () { openViewer(m.id); });
      var row = el('div', 'rp-row');
      add(row,
        btn(m.fav ? '★' : '☆', function () { S.update(m.id, { fav: !m.fav }).then(load); }, 'icon' + (m.fav ? ' on' : ''), m.fav ? 'Remove from favourites' : 'Add to favourites'),
        btn('Rename', function () { prompt('Rename replay', titleOf(m), function (t) { S.update(m.id, { title: t }).then(load); }); }),
        m.pb ? btn('Share', function () { S.get(m.id).then(quickShare, function (e) { toast(e.message || 'Could not open this replay'); }); }, 'gold', 'Share the final 15 seconds as a video') : null,
        btn('Export', function () { openViewer(m.id, 'export'); }),
        btn('Delete', function () { ask('Delete this replay?', titleOf(m) + (m.fav ? ' is a favourite.' : ' will be removed for good.'), 'Delete', function () { S.remove(m.id).then(load); }); }, 'danger'));
      add(c, main, row);
      return c;
    }

    function paintDay() {
      day.textContent = '';
      var ok = all.filter(function (m) { return !m.interrupted && m.score > 0; }), real = ok.filter(function (m) { return !m.bot && !m.assisted; });
      var pool = (real.length ? real : ok).slice().sort(function (a, b) { return b.score - a.score || b.at - a.at; }).slice(0, 5);
      if (!pool.length) return;
      var n = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5), m = pool[n % pool.length];   // changes at local midnight
      add(day, el('div', 'rp-h', 'Replay of the day'), card(m));
    }
    function paint() {
      paintDay();
      Array.prototype.forEach.call(tabs.children, function (b) { b.classList.toggle('on', b.dataset.tab === filter.tab); });
      var q = filter.q.trim().toLowerCase();
      var out = all.filter(function (m) {
        if (filter.tab === 'best' && !m.pb) return false;
        if (filter.tab === 'fav' && !m.fav) return false;
        if (filter.mode && m.mode !== filter.mode) return false;
        return !q || (titleOf(m) + ' ' + m.modeName + ' ' + m.level + ' ' + m.skin + ' ' + m.score).toLowerCase().indexOf(q) >= 0;
      });
      if (filter.tab === 'recent') out = out.slice(0, 10);
      var by = { new: function (a, b) { return b.at - a.at; }, old: function (a, b) { return a.at - b.at; }, high: function (a, b) { return b.score - a.score || b.at - a.at; }, low: function (a, b) { return a.score - b.score || b.at - a.at; } };
      out.sort(by[filter.sort]);
      list.textContent = '';
      out.forEach(function (m) { list.appendChild(card(m)); });
      if (!out.length) list.appendChild(el('div', 'rp-empty', all.length ? 'Nothing matches.' : 'No replays yet. Play a round and it appears here.'));
    }

    function paintUsage() {
      S.usage().then(function (u) {
        usage.textContent = '';
        var cap = u.limit.mb * 1048576, bar = el('div', 'rp-bar'), fill = el('i');
        fill.style.width = Math.min(100, u.bytes / cap * 100) + '%'; bar.appendChild(fill);
        var rec = el('label', 'rp-check'), box = el('input'); box.type = 'checkbox'; box.checked = R.Recorder.enabled();
        box.addEventListener('change', function () { R.Recorder.setEnabled(box.checked); });
        add(rec, box, el('span', null, 'Record replays'));
        var cam = el('label', 'rp-check'), cb = el('input'); cb.type = 'checkbox'; cb.checked = crashCam();
        cb.addEventListener('change', function () { FB.Settings.set('replayCrashCam', cb.checked); });
        add(cam, cb, el('span', null, 'Slow-motion replay of each crash'));
        var lim = R.Storage.limits();
        function setLim(c, mb) { S.setLimits(c, mb).then(function (gone) { if (gone) toast(gone + ' old replays removed'); load(); }); }
        add(usage, el('div', 'rp-h', 'Storage'), el('div', 'rp-sub', u.count + ' of ' + lim.count + ' replays · ' + size(u.bytes) + ' of ' + lim.mb + ' MB'), bar,
          add(el('div', 'rp-row'),
            select([25, 50, 100, 250].map(function (n) { return [n, 'Keep ' + n]; }), lim.count, function (x) { setLim(+x, S.limits().mb); }, 'Most replays to keep'),
            select([20, 50, 100, 200].map(function (n) { return [n, 'Up to ' + n + ' MB']; }), lim.mb, function (x) { setLim(S.limits().count, +x); }, 'Most space to use'), rec, cam),
          el('div', 'rp-sub', 'When full, the oldest replay that is not a favourite or a personal best is removed.'));
      });
    }

    function load() {
      return Promise.all([S.list(), S.persistent()]).then(function (r) {
        all = r[0]; persistent = r[1];
        warn.hidden = persistent; warn.textContent = 'This browser does not allow permanent storage: replays are lost when the game closes.';
        paint(); paintUsage();
      }, function (e) { list.textContent = ''; list.appendChild(el('div', 'rp-warn', e.message || 'Could not read the library')); });
    }
    v.enter = load;
    return v;
  }

  /* open a replay: viewer, optionally with analysis or export on top */
  function openViewer(id, then, crash) {
    Promise.all([S.get(id), S.list()]).then(function (r) {
      if (!host) return;
      var rec = r[0], longest = r[1].length > 1 && r[1].every(function (m) { return m.id === id || m.survival < rec.meta.survival; });
      show(viewer(rec, longest, crash));
      if (then === 'export') show(exportView(rec));
    }).catch(function (e) { toast(e.message || 'Could not open this replay'); });
  }

  /* ------------------------------------------------------------------ viewer */
  var MARKS = { pass: '#5fd38d', near: '#ff9f43', mile: '#ffd23f', record: '#ffd23f', power: '#b07cff', life: '#b07cff', combo: '#b07cff', crash: '#ff5a5f' };

  function viewer(rec, longest, crash) {
    var v = page(titleOf(rec.meta), 'rp-viewer'), end = rec.end.tick;
    var note = el('div', 'rp-warn'); note.hidden = true;
    var compat = R.Validator.compatibility(rec);
    var stage = el('div', 'rp-stage'), canvas = el('canvas'); canvas.setAttribute('aria-label', 'Replay'); stage.appendChild(canvas);
    var panel = el('div', 'rp-panel');
    add(v.body, add(el('div', 'rp-left'), note, stage), panel);
    var player = null, camera = new R.Camera(), flaps = R.Analytics.flapTicks(rec), lastDrawn = -1;
    v.rec = rec;

    var time = el('div', 'rp-time'), line = el('canvas', 'rp-line'); line.setAttribute('aria-label', 'Timeline. Drag to seek'); line.setAttribute('role', 'slider');
    var legend = el('div', 'rp-legend');
    [['#8fa3c8', 'flap'], ['#5fd38d', 'pipe'], ['#ffd23f', 'milestone'], ['#ff9f43', 'near miss'], ['#b07cff', 'power'], ['#ff5a5f', 'crash'], ['#4ec0ca', 'bookmark']].forEach(function (x) {
      var s = el('span'), i = el('i'); i.style.background = x[0]; add(s, i, document.createTextNode(x[1])); legend.appendChild(s);
    });

    function need() { if (!player) toast('Playback is not available for this replay'); return player; }
    var playBtn = btn('▶', function () { if (need()) player.toggle(); }, 'play', 'Play or pause');
    var transport = add(el('div', 'rp-transport'),
      btn('⏮', function () { if (need()) player.toStart(); }, 'icon', 'Jump to beginning'),
      btn('◀|', function () { if (need()) player.pipe(-1); }, 'icon', 'Previous pipe'),
      btn('−5s', function () { if (need()) player.skip(-5); }, 'icon', 'Back 5 seconds'),
      playBtn,
      btn('+5s', function () { if (need()) player.skip(5); }, 'icon', 'Forward 5 seconds'),
      btn('|▶', function () { if (need()) player.pipe(1); }, 'icon', 'Next pipe'),
      btn('⏭', function () { if (need()) player.toEnd(); }, 'icon', 'Jump to ending'));
    var zoom = el('input', 'rp-zoom'); zoom.type = 'range'; zoom.min = 1; zoom.max = 4; zoom.step = 0.1; zoom.value = 2; zoom.hidden = true; zoom.setAttribute('aria-label', 'Zoom');
    zoom.addEventListener('input', function () { camera.setZoom(+zoom.value); });
    var speedSel = select(R.SPEEDS.map(function (s) { return [s, s + 'x']; }), 1, function (x) { if (player) player.setSpeed(+x); }, 'Playback speed');
    var opts = add(el('div', 'rp-row'),
      speedSel,
      select(R.CAMERA_MODES, 'standard', function (x) { camera.setMode(x); zoom.hidden = !(x === 'zoom' || x === 'free'); zoom.value = camera.zoom; }, 'Camera'),
      btn('■', function () { if (need()) player.stop(); }, 'icon', 'Stop'),
      btn('↻', function () { if (need()) player.restart(); }, 'icon', 'Restart'), zoom);
    var actions = add(el('div', 'rp-row rp-actions'),
      btn('Bookmark', function () {
        var t = player ? player.tick() : 0;
        prompt('Name this bookmark', 'Moment at ' + R.time(t), function (name) { rec.marks.push({ t: t, name: name || 'Bookmark' }); saveMarks(); });
      }),
      btn('Race this replay', race, 'gold'), btn('Highlights', highlights), btn('Analysis', function () { show(analysisView(rec, jump)); }),
      btn('Export', function () { show(exportView(rec, player ? player.tick() : 0)); }, 'gold'), btn('Info', info));
    add(panel, time, line, legend, transport, opts, actions);

    function saveMarks() {
      S.save(rec).then(function () { toast('Saved'); }, function (e) { toast(e.message); });
      lineCache = null; lastDrawn = -1;
    }
    function jump(t) { while (stack[stack.length - 1] !== v && stack.length > 1) back(); if (player) { player.pause(); player.seek(t); } }

    function race() {
      if (player) player.pause();
      var why = R.Race.problem(rec);
      if (why) return toast(why);
      kit.close();
      R.Race.start(rec);
    }
    function highlights() {
      if (player) player.pause();
      kit.dialog(function (box, done) {
        box.classList.add('rp-sheet');
        add(box, el('h3', null, 'Highlights'));
        var marks = R.Highlights.bookmarks(rec), all = marks.concat(R.Highlights.suggest(rec, { longest: longest }));
        if (!all.length) box.appendChild(el('div', 'rp-sub', 'No moments to suggest in this replay.'));
        all.forEach(function (h) {
          var row = el('div', 'rp-hl'), go = btn(R.time(h.t) + '  ' + h.name, function () { done(); if (player) { player.seek(h.from); player.play(); } else jump(h.from); }, 'wide');
          add(row, go, btn('Clip', function () { done(); show(exportView(rec, h.t, h)); }, null, 'Make a clip of this moment'));
          if (h.kind === 'mark') add(row,
            btn('✎', function () { done(); prompt('Rename bookmark', h.name, function (n) { if (n) { rec.marks[h.index].name = n; saveMarks(); } }); }, 'icon', 'Rename bookmark'),
            btn('✕', function () { done(); rec.marks.splice(h.index, 1); saveMarks(); }, 'icon', 'Delete bookmark'));
          box.appendChild(row);
        });
        box.appendChild(btn('Close', done));
      });
    }
    function info() {
      var m = rec.meta;
      kit.dialog(function (box, done) {
        box.classList.add('rp-sheet');
        add(box, el('h3', null, 'Replay information'));
        [['Recorded', when(m.at)], ['Score', String(m.score)], ['Survival', R.time(m.survival)], ['Game mode', m.modeName], ['World / sky', m.sky], ['Bird skin', m.skin],
          ['Level', m.level ? m.level + ' (' + m.levelId + ')' : '—'], ['Screen simulated', rec.setup.w + ' × ' + rec.setup.h], ['Replay format', String(rec.format)], ['Game version', rec.gameVersion],
          ['File size', size(rec.size || 0)], ['Replay ID', rec.id]].forEach(function (x) { box.appendChild(add(el('div', 'rp-kv'), el('span', null, x[0]), el('b', null, x[1]))); });
        add(box, btn('Verify accuracy', function () {
          if (compat) return toast('Cannot verify: made with another version');
          var e = new R.Engine(rec), r = e.verify(); e.destroy();
          toast(r.ok ? 'Verified: identical to the recording (score ' + r.score + ')' : 'Differs from the recording at ' + R.time(r.divergedAt));
        }), btn('Close', done));
      });
    }

    /* ---- timeline ---- */
    var lineCache = null, dragging = false, resume = false;
    function drawLine(t) {
      var d = Math.min(window.devicePixelRatio || 1, 2), W = Math.round(line.clientWidth * d), H = Math.round(line.clientHeight * d);
      if (!W || !H) return;
      if (line.width !== W || line.height !== H) { line.width = W; line.height = H; lineCache = null; }
      var pad = 8 * d, span = W - 2 * pad, x = function (k) { return pad + span * k / end; };
      if (!lineCache) {
        lineCache = document.createElement('canvas'); lineCache.width = W; lineCache.height = H;
        var c = lineCache.getContext('2d');
        c.fillStyle = '#26324d'; c.fillRect(pad, H * 0.42, span, H * 0.16);
        c.fillStyle = '#8fa3c8'; c.globalAlpha = 0.6;
        flaps.forEach(function (k) { c.fillRect(Math.round(x(k)), H * 0.68, Math.max(1, d), H * 0.18); });
        c.globalAlpha = 1;
        rec.events.forEach(function (e) {
          var col = MARKS[e.k]; if (!col) return;
          c.fillStyle = col;
          var cx = x(e.t);
          if (e.k === 'pass') c.fillRect(cx - d, H * 0.24, 2 * d, H * 0.18);
          else if (e.k === 'crash') c.fillRect(cx - 1.5 * d, H * 0.08, 3 * d, H * 0.84);
          else { c.beginPath(); c.arc(cx, H * 0.16, 3.5 * d, 0, 6.3); c.fill(); }
        });
        c.fillStyle = '#4ec0ca';
        rec.marks.forEach(function (m) { var cx = x(m.t); c.fillRect(cx - d / 2, H * 0.04, d, H * 0.5); c.beginPath(); c.moveTo(cx, H * 0.04); c.lineTo(cx + 8 * d, H * 0.12); c.lineTo(cx, H * 0.2); c.fill(); });
      }
      var ctx = line.getContext('2d');
      ctx.clearRect(0, 0, W, H); ctx.drawImage(lineCache, 0, 0);
      ctx.fillStyle = 'rgba(255,210,63,.85)'; ctx.fillRect(pad, H * 0.42, x(t) - pad, H * 0.16);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x(t), H * 0.5, (dragging ? 9 : 7) * d, 0, 6.3); ctx.fill();
    }
    function seekAt(e) { var r = line.getBoundingClientRect(), pad = 8; player.seek((e.clientX - r.left - pad) / Math.max(1, r.width - 2 * pad) * end); }
    line.addEventListener('pointerdown', function (e) { if (!player) return; e.preventDefault(); dragging = true; resume = player.playing; player.pause(); try { line.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } seekAt(e); });
    line.addEventListener('pointermove', function (e) { if (dragging && player) seekAt(e); });
    ['pointerup', 'pointercancel'].forEach(function (n) { line.addEventListener(n, function () { if (!dragging) return; dragging = false; lastDrawn = -1; if (resume && player) player.play(); }); });

    /* ---- camera gestures: drag to pan (free), pinch to zoom (zoom / free) ---- */
    var pts = new Map(), pinch = 0;
    canvas.addEventListener('pointerdown', function (e) { pts.set(e.pointerId, [e.clientX, e.clientY]); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } pinch = 0; });
    canvas.addEventListener('pointermove', function (e) {
      var p = pts.get(e.pointerId); if (!p || !player) return;
      var dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (camera.mode !== 'zoom' && camera.mode !== 'free') return;
      if (pts.size === 2) {
        var a = Array.from(pts.values()), dist = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
        if (pinch) { camera.setZoom(camera.zoom * dist / pinch); zoom.value = camera.zoom; }
        pinch = dist;
      } else if (camera.mode === 'free' && player.rect) {
        var d = canvas.width / Math.max(1, canvas.clientWidth);
        camera.pan(-dx * d / player.rect.w / camera.zoom, -dy * d / player.rect.h / camera.zoom);
      }
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { canvas.addEventListener(n, function (e) { pts.delete(e.pointerId); pinch = 0; }); });

    var shownDiverge = false, lastLabel = '', wasPlaying = null;
    function update(p) {
      var t = p.tick();
      var label = R.time(t) + ' / ' + R.time(end) + '   ·   score ' + p.engine.g.score;
      if (label !== lastLabel) { lastLabel = label; time.textContent = label; line.setAttribute('aria-valuetext', label); }
      if (p.playing !== wasPlaying) { wasPlaying = p.playing; playBtn.textContent = p.playing ? '❚❚' : '▶'; }
      if (t !== lastDrawn || dragging) { lastDrawn = t; drawLine(t); }
      if (p.engine.diverged >= 0 && !shownDiverge) {
        shownDiverge = true; note.hidden = false;
        note.textContent = 'This replay no longer matches the recording from ' + R.time(p.engine.diverged) + ' on. What you see after that point is not accurate.';
      }
    }
    function keys(e) {
      if (stack[stack.length - 1] !== v || !player || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); player.toggle(); }
      else if (e.code === 'ArrowLeft') player.skip(-2);
      else if (e.code === 'ArrowRight') player.skip(2);
    }
    function hidden() { if (document.hidden && player) player.pause(); }

    v.enter = function () {
      if (player) return;
      document.addEventListener('keydown', keys); document.addEventListener('visibilitychange', hidden);
      if (compat) { note.hidden = false; note.textContent = compat; drawLine(0); return; }
      try {
        var engine = new R.Engine(rec, { audible: true });
        player = new R.Player(engine, canvas, camera, update);
        v.player = player;
        if (crash) {                                       // slow-motion look at the final moments; Back skips it
          var c = rec.events.filter(function (e) { return e.k === 'crash'; }).pop(), from = Math.max(0, (c ? c.t : end) - Math.round(2.5 / R.TICK));
          player.setSpeed(0.25); speedSel.value = '0.25'; player.seek(from);
          note.hidden = false; note.className = 'rp-warn rp-slowmo'; note.textContent = 'Slow motion: your final moments. Press Back to skip.';
        }
        player.play();
      } catch (e) { note.hidden = false; note.textContent = 'This replay cannot be played: ' + (e.message || e); }
    };
    v.leave = function () { if (player) player.pause(); };
    v.destroy = function () { document.removeEventListener('keydown', keys); document.removeEventListener('visibilitychange', hidden); if (player) player.destroy(); player = null; };
    return v;
  }

  /* ------------------------------------------------------------------ analysis */
  function chart(title, data, opts) {
    var card = el('div', 'rp-card'); card.appendChild(el('div', 'rp-h', title));
    if (!data || data.length < (opts.bars ? 1 : 2)) { card.appendChild(el('div', 'rp-sub', 'Not enough data in this replay.')); return card; }
    var cv = el('canvas', 'rp-chart'); card.appendChild(cv);
    card.draw = function () {
      var d = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
      cv.width = W * d; cv.height = H * d;
      var c = cv.getContext('2d'); c.scale(d, d);
      var L = 30, B = 18, top = 6, w = W - L - 6, h = H - B - top;
      var xmax = opts.bars ? data.length : data[data.length - 1][0] || 1, ymax = opts.ymax || Math.max.apply(null, data.map(function (p) { return p[1]; })) || 1;
      c.font = '11px system-ui, sans-serif'; c.fillStyle = '#8fa3c8'; c.strokeStyle = '#26324d'; c.lineWidth = 1; c.textBaseline = 'middle'; c.textAlign = 'right';
      [0, 0.5, 1].forEach(function (f) { var y = top + h - f * h; c.beginPath(); c.moveTo(L, y); c.lineTo(W - 6, y); c.stroke(); var val = ymax * f; c.fillText(val >= 10 || val === Math.round(val) ? String(Math.round(val)) : val.toFixed(1), L - 4, y); });
      c.textBaseline = 'bottom'; c.textAlign = 'left'; c.fillText(opts.x0 || '0:00', L, H); c.textAlign = 'right'; c.fillText(opts.x1 || R.time(xmax / R.TICK), W - 6, H);
      c.fillStyle = c.strokeStyle = opts.color;
      if (opts.bars) {
        var bw = w / data.length;
        data.forEach(function (p, i) { var bh = p[1] / ymax * h; c.fillRect(L + i * bw + 1, top + h - bh, Math.max(1, bw - 2), bh); });
      } else {
        c.lineWidth = 2; c.lineJoin = 'round'; c.beginPath();
        data.forEach(function (p, i) {
          var x = L + p[0] / xmax * w, y = top + h - p[1] / ymax * h;
          if (!i) c.moveTo(x, y); else { if (opts.step) c.lineTo(x, top + h - data[i - 1][1] / ymax * h); c.lineTo(x, y); }
        });
        c.stroke();
      }
    };
    return card;
  }

  function analysisView(rec, jump) {
    var v = page('Analysis'), a = R.Analytics.compute(rec), charts = [];
    function stat(k, val) { return add(el('div', 'rp-stat'), el('b', null, val), el('span', null, k)); }
    var gap = a.betweenPasses;
    add(v.body, el('div', 'rp-h', 'Performance'), add(el('div', 'rp-stats'),
      stat('Final score', String(a.score)), stat('Survival time', R.time(rec.meta.survival)), stat('Pipes passed', String(a.passes)), stat('Flaps', String(a.flaps)),
      stat('Average flap interval', num(a.flapInterval, 2, ' s')), stat('Highest milestone', a.milestone || '—'),
      stat('Scroll speed (game px/s)', num(a.scrollSpeed, 0)), stat('Vertical speed (game px/s)', num(a.verticalSpeed, 0)),
      stat('Average gap centring', num(a.centring, 0, '%')), stat('Time between pipes', gap ? num(gap.avg, 2, ' s') : '—')));
    var alt = a.series.altitude, last = R.time(rec.meta.survival / 1);
    [chart('Score over time', a.series.score.length > 1 ? a.series.score : null, { color: '#ffd23f', step: true, x1: last }),
      chart('Bird altitude (% of play area)', alt, { color: '#4ec0ca', ymax: 100, x1: last }),
      chart('Flaps per second', a.series.flapRate, { color: '#8fa3c8', bars: true, x1: last }),
      chart('Pipe passages over time', a.passList.length ? [[0, 0]].concat(a.passList.map(function (p, i) { return [p.t * R.TICK, i + 1]; })) : null, { color: '#5fd38d', step: true }),
      chart('Seconds between passages', gap ? a.passList.slice(1).map(function (p, i) { return [i, (p.t - a.passList[i].t) * R.TICK]; }) : null, { color: '#b07cff', bars: true, x0: 'pipe 2', x1: 'pipe ' + (a.passList.length) })
    ].forEach(function (c) { charts.push(c); v.body.appendChild(c); });

    var c = a.crash, crash = add(el('div', 'rp-card'), el('div', 'rp-h', 'Crash analysis'));
    function kv(k, val) { crash.appendChild(add(el('div', 'rp-kv'), el('span', null, k), el('b', null, val))); }
    kv('Collision', R.Analytics.crashCategory(c));
    if (c) {
      kv('Time', R.time(c.t)); kv('Score', String(c.v)); kv('Height at impact', c.y + '% of play area'); kv('Vertical speed', c.vy + ' game px/s (' + (c.vy > 0 ? 'falling' : 'rising') + ')');
      kv('Pipe speed', c.speed + ' game px/s'); kv('Flaps in round', String(c.flaps));
      var lastFlap = R.Analytics.flapTicks(rec).filter(function (t) { return t <= c.t; }).pop();
      kv('Time since last flap', lastFlap == null ? '—' : ((c.t - lastFlap) * R.TICK).toFixed(2) + ' s');
      crash.appendChild(btn('Watch the final moments', function () { jump(Math.max(0, c.t - 3 / R.TICK)); }, 'wide'));
    }
    v.body.appendChild(crash);

    var hist = add(el('div', 'rp-card'), el('div', 'rp-h', 'Event history (flaps are on the timeline)'));
    var names = { pass: 'Passed pipe', near: 'Near miss', mile: 'Milestone', record: 'New record', power: 'Power-up / stage', life: 'Extra life used', combo: 'Perfect streak', crash: 'Crash' };
    var rows = rec.events.filter(function (e) { return names[e.k]; });
    rows.slice(0, 500).forEach(function (e) {
      var extra = e.k === 'pass' ? ' ' + e.n + ' (' + e.c + '% centred)' : e.k === 'near' ? ' (' + e.px + ' px)' : e.k === 'power' ? ': ' + e.name : e.k === 'life' ? ' (' + e.left + ' left)' : e.k === 'crash' ? ': ' + e.cause : ' ' + e.v;
      hist.appendChild(btn(R.time(e.t) + '  ' + names[e.k] + extra, function () { jump(Math.max(0, e.t - 1 / R.TICK)); }, 'wide row'));
    });
    if (!rows.length) hist.appendChild(el('div', 'rp-sub', 'No events: the round ended before the first pipe.'));
    else if (rows.length > 500) hist.appendChild(el('div', 'rp-sub', 'Showing the first 500 of ' + rows.length + '.'));
    v.body.appendChild(hist);
    function draw() { charts.forEach(function (x) { if (x.draw) x.draw(); }); }
    v.enter = function () { requestAnimationFrame(draw); window.addEventListener('resize', draw); };
    v.destroy = function () { window.removeEventListener('resize', draw); };
    return v;
  }

  /* ------------------------------------------------------------------ export */
  var last = { height: 720, score: true, timestamp: false, watermark: false, stats: false, sound: true };
  function exportView(rec, at, segment) {
    var v = page('Export'), end = rec.end.tick, from = segment ? segment.from : 0, to = segment ? segment.to : end;
    var compat = R.Validator.compatibility(rec), types = R.Exporter.types();
    var seg = add(el('div', 'rp-card'), el('div', 'rp-h', 'Segment')), label = el('div', 'rp-sub');
    function range(name, value, fn) {
      var r = el('input', 'rp-range'); r.type = 'range'; r.min = 0; r.max = end; r.step = 1; r.value = value; r.setAttribute('aria-label', name);
      r.addEventListener('input', function () { fn(+r.value); paint(); });
      return r;
    }
    var a = range('Start time', from, function (x) { from = Math.min(x, to); }), b = range('End time', to, function (x) { to = Math.max(x, from); });
    function paint() { a.value = from; b.value = to; label.textContent = 'From ' + R.time(from) + ' to ' + R.time(to) + '  (' + R.time(to - from) + ')'; }
    add(seg, label, add(el('label', 'rp-slide'), el('span', null, 'Start'), a), add(el('label', 'rp-slide'), el('span', null, 'End'), b),
      add(el('div', 'rp-row'), btn('Full replay', function () { from = 0; to = end; paint(); }),
        at != null ? btn('Start here', function () { from = Math.min(at, to); paint(); }) : null, at != null ? btn('End here', function () { to = Math.max(at, from); paint(); }) : null));

    var video = add(el('div', 'rp-card'), el('div', 'rp-h', 'Video'));
    var type = types[0] || '';
    function check(key, text) {
      var l = el('label', 'rp-check'), i = el('input'); i.type = 'checkbox'; i.checked = last[key];
      i.addEventListener('change', function () { last[key] = i.checked; });
      return add(l, i, el('span', null, text));
    }
    var go = btn('Export video', function () {
      if (job) return toast('A video is already being made');
      runExport(rec, { from: from, to: to, height: last.height, type: type, score: last.score, timestamp: last.timestamp, watermark: last.watermark, stats: last.stats, sound: last.sound });
    }, 'gold wide');
    if (!types.length) { add(video, el('div', 'rp-warn', 'This device cannot record video from the game (MediaRecorder canvas capture is missing). Replay files still work.')); go.disabled = true; }
    else if (compat) { add(video, el('div', 'rp-warn', compat)); go.disabled = true; }
    else add(video, add(el('div', 'rp-row'),
      select([[480, '480p'], [720, '720p'], [960, '960p'], [1280, '1280p']], last.height, function (x) { last.height = +x; }, 'Resolution (height)'),
      select(types.map(function (t) { return [t, R.Exporter.label(t)]; }), type, function (x) { type = x; }, 'Video format')),
      add(el('div', 'rp-row'), check('score', 'Score'), check('timestamp', 'Timestamp'), check('watermark', 'Watermark'), check('stats', 'Statistics')),
      FB.Audio && FB.Audio.available ? add(el('div', 'rp-row'), check('sound', 'Game sounds')) : null,
      el('div', 'rp-sub', 'Made in real time (game sounds, no music): a 30 s segment takes about 30 s. You can leave this screen; it pauses while you play.'));
    video.appendChild(go);
    if (types.length && !compat) video.appendChild(btn('Share last 15 s (small, with watermark)', function () { quickShare(rec); }, 'wide'));

    function file(compact, share) {
      R.Serializer.exportFile(rec, compact).then(function (f) {
        if (share) {
          try {
            var sf = new File([f.blob], f.name, { type: f.blob.type });
            if (navigator.canShare && navigator.canShare({ files: [sf] })) return navigator.share({ files: [sf], text: R.Serializer.describe(rec) }).then(function () {}, function (e) { if (!e || e.name !== 'AbortError') toast('Sharing failed: use Save instead'); });
          } catch (e) { /* not supported */ }
          return toast('Sharing files is not supported here: use Save');
        }
        var url = URL.createObjectURL(f.blob), link = el('a'); link.href = url; link.download = f.name;
        document.body.appendChild(link); link.click(); setTimeout(function () { URL.revokeObjectURL(url); link.remove(); }, 1500);
        toast('Saved ' + f.name);
      }, function (e) { toast(e.message || 'Export failed'); });
    }
    var files = add(el('div', 'rp-card'), el('div', 'rp-h', 'Replay file (whole replay)'),
      add(el('div', 'rp-row'), R.Serializer.canGzip ? btn('Save compact', function () { file(true); }) : null, btn('Save JSON', function () { file(false); }), btn('Share file', function () { file(R.Serializer.canGzip); })),
      el('div', 'rp-sub', R.Serializer.describe(rec)),
      el('div', 'rp-sub', 'Sharing a file does not put it online: your friend imports it in Replays > Import file.'));
    add(v.body, seg, video, files);
    paint();
    return v;
  }

  /* one tap: the last 15 seconds with score and watermark, small enough to send in a chat */
  function quickShare(rec) {
    if (job) return toast('A video is already being made');
    var types = R.Exporter.types();
    if (!types.length) return toast('This device cannot record video from the game');
    var why = R.Validator.compatibility(rec);
    if (why) return toast(why);
    var end = rec.end.tick;
    runExport(rec, { from: Math.max(0, end - Math.round(15 / R.TICK)), to: end, height: 480, type: types[0], score: true, timestamp: false, watermark: true, stats: false, sound: true });
  }

  /* the export runs on its own; a small floating chip shows progress from anywhere */
  function runExport(rec, opts) {
    chip = el('div', 'rp-chip'); var text = el('span', null, 'Video 0%'), x = btn('Cancel', function () { if (job) job.cancel(); if (!job) chip.remove(); });
    add(chip, text, x); document.body.appendChild(chip);
    job = R.Exporter.start(rec, opts, function (p, paused) { text.textContent = 'Video ' + Math.round(Math.max(0, Math.min(1, p)) * 100) + '%' + (paused ? ' (paused)' : ''); });
    var mine = chip;
    job.promise.then(function (clip) {
      job = null;
      text.textContent = 'Video ready (' + size(clip.blob.size) + ')';
      x.textContent = '✕';
      mine.insertBefore(btn('Save / share', function () { FB.Clips.save(clip).then(function (r) { if (r === 'saved') text.textContent = 'Video saved'; }); }, 'gold'), x);
    }, function (e) {
      job = null;
      if (e.message === 'cancelled') return mine.remove();
      text.textContent = e.message; x.textContent = '✕';
    });
  }

  /* ------------------------------------------------------------------ wiring */
  function build(k) {
    kit = k;
    var screen = { el: el('div', 'm-screen rp-screen'), scroll: null, destroy: null };
    host = screen.el; stack = [];
    window.game.replayHidden = true;
    screen.after = function () {
      show(library());
      if (openRequest) { var rq = openRequest; openRequest = null; openViewer(rq.id, null, rq.crash); }
      screen.scroll = stack[0].body;
    };
    screen.destroy = function () {
      while (stack.length) {
        var v = stack.pop(); if (v.destroy) v.destroy();
        if (stack.length && FB.Nav) FB.Nav.pop(navBack);
      }
      host = null; window.game.replayHidden = false; window.game.lastFrameTime = 0;
    };
    return screen;
  }

  R.UI = {
    init: function () {
      FB.Menu.register('replays', build);
      /* the game's Backup / Restore buttons now carry the replay library too */
      FB.Backup.extra = function () {
        return S.list().then(function (all) {
          var out = [];
          return all.reduce(function (p, m) {
            return p.then(function () { return S.get(m.id); }).then(function (rec) { return R.Serializer.pack(rec); }).then(function (bytes) {
              var s = '';
              for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
              out.push(btoa(s));
            }).catch(function () { /* one unreadable replay does not stop the backup */ });
          }, Promise.resolve()).then(function () { return out.length ? { replays: out } : null; });
        });
      };
      FB.Backup.restoreExtra = function (data) {
        var list = Array.isArray(data.replays) ? data.replays.slice(0, 1000) : [], n = 0;
        return list.reduce(function (p, b64) {
          return p.then(function () {
            if (typeof b64 !== 'string') return;
            var bin = atob(b64), bytes = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            return S.importFile(bytes.buffer, { skipExisting: true }).then(function (r) { if (r) n++; });
          }).catch(function () { /* skip damaged entries */ });
        }, Promise.resolve()).then(function () { return n; });
      };
      S.recoverDraft().then(function (m) { if (m) FB.Menu.toast('An interrupted round was saved to Replays'); });
      R.Recorder.on(function (name, data) {
        if (name === 'saved' && crashCam() && data && !data.interrupted && data.score > 0 && /^(GAME_OVER|PANEL_SLIDING)$/.test(window.game.gameState) && !FB.Menu.isBlocked()) {
          setTimeout(function () { if (/^(GAME_OVER|PANEL_SLIDING)$/.test(window.game.gameState) && !FB.Menu.isBlocked()) { openRequest = { id: data.id, crash: true }; FB.Menu.open('replays'); } }, 700);
        }
        if (name === 'error') FB.Menu.toast(data && data.message || 'The replay could not be saved'); });
    },
    open: function () { FB.Menu.open('replays'); },
    /* open the library with one replay already playing (used by the Replay Studio) */
    openReplay: function (id) { openRequest = { id: String(id) }; FB.Menu.open('replays'); },
    /* from the game-over screen */
    watchLast: function () {
      var m = R.Recorder.lastSaved();
      if (!m) { FB.Menu.toast(R.Recorder.status() === 'saving' ? 'Still saving. Try again in a second' : 'This round was not recorded'); return; }
      openRequest = { id: m.id }; FB.Menu.open('replays');
    }
  };
})(window.FB);
