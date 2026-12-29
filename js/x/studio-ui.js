/*
 * x/studio-ui.js - Level Studio panel (Library / Editor / Generate / Files) and the cards on the My Levels and Level Editor screens.
 * The editor works on FB.Levels.draft(), the same draft the base editor uses, so a level started in either place continues in the other.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, S = X.Studio, L = FB.Levels, STEPS = L.STEPS;

  function ratingBadge(an) { return K.badge(an.rating + ' - ' + an.count + ' pipes, about ' + Math.round(an.seconds) + ' s', an.ok ? 'good' : 'bad'); }

  /* touch-friendly bar editor: drag across the columns to set gap heights */
  function barEditor(lv, onChange) {
    var W = 520, H = 220, n = lv.pipes.length, cv = el('canvas', 'hx-chart hx-lvl'), c = cv.getContext('2d'); cv.width = W; cv.height = H; cv.style.aspectRatio = W + '/' + H; cv.style.touchAction = 'none'; cv.tabIndex = 0;
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Level editor: drag to set the gap height of each pipe. Arrow keys move the selected pipe.');
    var sel = 0, an = S.analyse(lv);
    function draw() {
      an = S.analyse(lv); c.fillStyle = '#0f1830'; c.fillRect(0, 0, W, H); var cw = W / n, gapH = Math.max(14, H * 0.2 * lv.gap);
      lv.pipes.forEach(function (v, i) { var y = 10 + v / STEPS * (H - 20 - gapH), steep = an.steep.indexOf(i + 1) >= 0; c.fillStyle = '#2f9e5a'; c.fillRect(i * cw + cw * 0.15, 0, cw * 0.7, y); c.fillRect(i * cw + cw * 0.15, y + gapH, cw * 0.7, H - y - gapH); if (steep) { c.fillStyle = 'rgba(255,107,94,.5)'; c.fillRect(i * cw, y, cw, gapH); } if (i === sel) { c.strokeStyle = '#ffd23f'; c.lineWidth = 2; c.strokeRect(i * cw + 1, 1, cw - 2, H - 2); } });
    }
    function setAt(ev) { var r = cv.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height, i = U.clamp(Math.floor(x * n), 0, n - 1), gapH = Math.max(14, H * 0.2 * lv.gap), v = U.clamp(Math.round(((y * H) - 10 - gapH / 2) / (H - 20 - gapH) * STEPS), 0, STEPS); sel = i; if (lv.pipes[i] !== v) { lv.pipes[i] = v; onChange(false); } draw(); }
    var down = false; cv.addEventListener('pointerdown', function (e) { down = true; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } setAt(e); });
    cv.addEventListener('pointermove', function (e) { if (down) setAt(e); }); ['pointerup', 'pointercancel'].forEach(function (ev) { cv.addEventListener(ev, function () { if (down) { down = false; onChange(true); } }); });
    cv.addEventListener('keydown', function (e) { var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); sel = U.clamp(sel + d[0], 0, n - 1); lv.pipes[sel] = U.clamp(lv.pipes[sel] + d[1], 0, STEPS); onChange(true); draw(); });
    draw(); return cv;
  }

  function editorTab(host, refresh) {
    var lv = L.draft(), hist = S.history(lv), info = el('div'), box = el('div');
    function commit(final) { L.saveDraft(lv); if (final) { hist.push(lv); showInfo(); } }
    function showInfo() { K.clear(info); info.appendChild(ratingBadge(S.analyse(lv))); var an = S.analyse(lv); if (an.steep.length) info.appendChild(K.p('Too steep at pipe ' + an.steep.join(', ') + '. Use "Fix steep spots".', 'hx-sub')); }
    function build() {
      K.clear(box); box.appendChild(barEditor(lv, commit)); box.appendChild(info); showInfo();
      box.appendChild(K.row([K.btn('Undo', function () { if (hist.canUndo()) { lv = Object.assign(L.sanitize(hist.undo()), { id: lv.id }); commit(false); build(); } }, { kind: 'ghost', small: true }), K.btn('Redo', function () { if (hist.canRedo()) { lv = Object.assign(L.sanitize(hist.redo()), { id: lv.id }); commit(false); build(); } }, { kind: 'ghost', small: true }),
        K.btn('Fix steep spots', function () { lv.pipes = S.limitSteps(lv.pipes, S.maxClimb(lv)); commit(true); build(); }, { kind: 'ghost', small: true })]));
      box.appendChild(K.row(['reverse', 'mirror', 'smooth', 'jitter'].map(function (op) { return K.btn(op[0].toUpperCase() + op.slice(1), function () { lv = Object.assign(S.transform(lv, op, Date.now()), { id: lv.id }); commit(true); build(); }, { kind: 'ghost', small: true }); })));
      box.appendChild(K.input('Name', lv.name, function (v) { lv.name = L.cleanName(v) || lv.name; commit(true); }, { max: 20 }));
      [['gap', 'Gap size', 'gap'], ['speed', 'Speed', 'speed'], ['spacing', 'Distance between pipes', 'spacing']].forEach(function (d) { box.appendChild(K.slider(d[1], { min: L.RANGE[d[0]][0], max: L.RANGE[d[0]][1], step: 0.05, value: lv[d[0]], fmt: function (v) { return U.round(v, 2) + 'x'; }, onChange: function (v) { lv[d[0]] = v; commit(true); build(); } })); });
      box.appendChild(K.row([K.btn('Test play', function () { S.play(lv, { test: true }); }, { icon: 'play' }), K.btn('Save to My Levels', function () { var sv = L.save(lv); if (!sv) return K.toast('You can keep up to ' + L.MAX_SAVED + ' levels', 'bad'); lv.id = sv.id; L.saveDraft(lv); K.toast('Saved'); X.Bus.emit('studio:change'); }, { kind: 'ghost' }),
        K.btn('New blank level', function () { lv = L.blank(); hist = S.history(lv); commit(true); build(); }, { kind: 'ghost', small: true })]));
    }
    host.appendChild(K.card('Draw your level', [box])); build();
  }

  function libraryTab(host, refresh) {
    var items = L.list(); host.appendChild(K.p(items.length + ' of ' + L.MAX_SAVED + ' levels saved.', 'hx-sub'));
    host.appendChild(K.card('My Levels', items.length ? items.map(function (lv) {
      var r = el('div', 'hx-prow'), info = el('div', 'hx-pinfo'); info.appendChild(el('strong', null, lv.name)); info.appendChild(el('span', 'hx-sub', lv.pipes.length + ' pipes' + (lv.res && lv.res.done ? ', cleared in ' + lv.res.time + ' s' : lv.res ? ', best ' + lv.res.best : ''))); r.appendChild(info);
      var a = el('div', 'hx-row'); a.appendChild(K.btn('Play', function () { S.play(lv); }, { small: true })); a.appendChild(K.btn('Edit', function () { L.saveDraft(lv); X.Kit.toast('Opened in the editor'); refresh('editor'); }, { small: true, kind: 'ghost' }));
      a.appendChild(K.btn('Copy', function () { if (!S.duplicate(lv.id)) K.toast('Library is full', 'bad'); refresh(); }, { small: true, kind: 'ghost' })); a.appendChild(K.btn('Link', function () { var u = L.link(lv); try { navigator.clipboard.writeText(u); K.toast('Link copied'); } catch (e) { K.prompt('Share link', u, { title: 'Share link', max: 600 }); } }, { small: true, kind: 'ghost' }));
      a.appendChild(K.btn('Rename', function () { K.prompt('New name', lv.name, { title: 'Rename', max: 20 }).then(function (v) { if (v !== undefined) { S.rename(lv.id, v); refresh(); } }); }, { small: true, kind: 'ghost' }));
      a.appendChild(K.btn('Delete', function () { K.confirm('Delete "' + lv.name + '"?').then(function (y) { if (y) { S.remove(lv.id); refresh(); } }); }, { small: true, kind: 'danger' })); r.appendChild(a); return r;
    }) : [K.p('No saved levels yet. Make one in the editor or generate one.', 'hx-sub')]));
  }

  function generateTab(host, refresh) {
    var st = { kind: 'wave', n: 24, seed: 'studio', biome: 'meadow', d: 0.4 };
    host.appendChild(K.card('Generate a level', [K.chips(S.PATTERNS.map(function (k) { return [k, k[0].toUpperCase() + k.slice(1)]; }), st.kind, function (v) { st.kind = v; }, 'Pattern'), K.slider('Pipes', { min: 5, max: L.MAX_PIPES, step: 1, value: st.n, onChange: function (v) { st.n = v; } }), K.input('Seed', st.seed, function (v) { st.seed = v; }, { max: 20 }),
      K.select('World biome (World pattern)', X.World.biomes().map(function (b) { return [b.id, b.name]; }), st.biome, function (v) { st.biome = v; }), K.slider('World difficulty', { min: 0, max: 1, step: 0.05, value: st.d, fmt: function (v) { return Math.round(v * 100) + '%'; }, onChange: function (v) { st.d = v; } }),
      K.row([K.btn('Create level', function () { var lv = Object.assign(L.blank(), { name: L.cleanName(st.kind + ' ' + st.seed) || 'Generated', pipes: S.generate(st.kind, st.n, st.seed, { biome: st.biome, difficulty: st.d }) }); L.saveDraft(lv); K.toast('Created. Opening the editor'); refresh('editor'); }, { icon: 'plus' })]), K.p('Every pattern is limited to climbs the bird can make. The result opens in the editor.', 'hx-sub')]));
  }

  function filesTab(host, refresh) {
    var area = K.textarea('Level data (paste here)', '', 5);
    function take(text) { var r = S.importText(text); if (!r.ok) return K.toast(r.error, 'bad'); var n = S.saveImported(r.levels); K.toast(n + ' level' + (n === 1 ? '' : 's') + ' imported' + (n < r.levels.length ? ' (library full)' : '')); refresh('library'); }
    host.appendChild(K.card('Import', [area, K.row([K.btn('Import pasted text', function () { take(area.value()); }), K.btn('Choose file', function () { K.pickFile('.json,application/json', true).then(function (t) { if (t != null) take(t); }); }, { kind: 'ghost' })])]));
    host.appendChild(K.card('Export', [K.row([K.btn('Export draft', function () { K.download((L.draft().name || 'level') + '.json', S.exportText(L.draft()), 'application/json'); }, { kind: 'ghost' }), K.btn('Export all levels', function () { K.download('flappy-levels.json', S.exportAll(), 'application/json'); }, { kind: 'ghost' })]), K.p('Files contain only numbers and a name, never code.', 'hx-sub')]));
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render(tab) { var cur = typeof tab === 'string' ? tab : tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'library', label: 'Library', build: function (h) { libraryTab(h, render); } }, { id: 'editor', label: 'Editor', build: function (h) { editorTab(h, render); } }, { id: 'generate', label: 'Generate', build: function (h) { generateTab(h, render); } }, { id: 'files', label: 'Files', build: function (h) { filesTab(h, render); } }], cur || 'library'); body.appendChild(tabs); }
    render();
  }

  function homeLibrary(host) { var box = el('div'); box.appendChild(K.p(L.list().length + ' levels. Generate, repair, import and export in Level Studio.', 'hx-sub')); box.appendChild(K.row([K.btn('Open Level Studio', function () { X.Hub.openFeature('editor'); }, { small: true }), K.btn('Export all', function () { K.download('flappy-levels.json', S.exportAll(), 'application/json'); }, { small: true, kind: 'ghost' })])); host.appendChild(box); }
  function homeEditor(host) { var an = S.analyse(L.draft()), box = el('div'); box.appendChild(ratingBadge(an)); if (an.steep.length) box.appendChild(K.p('Too steep at pipe ' + an.steep.join(', ') + '.', 'hx-sub')); box.appendChild(K.row([K.btn('Open Level Studio', function () { X.Hub.openFeature('editor', {}); }, { small: true, kind: 'ghost' })])); host.appendChild(box); }

  X.register({ id: 'editor', title: 'Level Editor', cat: 'Create', icon: 'editor', wide: true,
    desc: 'Draw levels, generate them, check they can be flown, and import or export files.', keywords: ['level', 'editor', 'create', 'import', 'export', 'generate', 'draw'], panel: panel,
    homes: [{ screen: 'My Levels', title: 'Level library', build: homeLibrary }, { screen: 'Level Editor', title: 'Level check', build: homeEditor }] });
})(window.FB);
