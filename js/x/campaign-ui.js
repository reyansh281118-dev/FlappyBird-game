/*
 * x/campaign-ui.js - Campaign map (chapters and mission cards), mission briefing, result screen, mission banner, and the card on the Journey screen.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, C = X.Campaign;

  function starRow(n, big) { var r = el('span', 'hx-stars' + (big ? ' big' : ''), null, { 'aria-label': n + ' of 3 stars' }); for (var i = 0; i < 3; i++) { var s = X.icon('star', big ? 26 : 16); s.classList.add(i < n ? 'on' : 'off'); r.appendChild(s); } return r; }
  function rules(m) {
    var out = [], mod = m.mod; if (mod.physics) out.push(X.Physics.get(mod.physics).name + ' physics'); if (mod.weather) out.push(X.Weather.preset(mod.weather).name); if (mod.cycle) out.push('Day and night'); if (mod.moving) out.push('Moving pipes');
    if (mod.speed > 1) out.push('Faster'); if (mod.ramp) out.push('Speeds up'); if (mod.shrink) out.push('Gaps shrink'); if (mod.pickups) out.push('Collect ' + mod.pickups.kind + 's'); return out;
  }

  function briefing(m, refresh) {
    var body = el('div'), p = C.progress()[m.id];
    body.appendChild(K.p((m.boss ? 'BOSS - ' : '') + 'Chapter ' + m.ch + ': ' + C.chapters[m.ch - 1].name, 'hx-sub')); if (m.intro) body.appendChild(K.p(m.intro)); body.appendChild(K.p(C.describe(m)));
    var rl = rules(m); if (rl.length) body.appendChild(K.row(rl.map(function (r) { return K.badge(r, 'rare'); }))); if (p) body.appendChild(K.p('Best ' + p.best + ' after ' + p.attempts + ' tries.', 'hx-sub'));
    body.appendChild(K.p('Reward: ' + C.reward(m) + ' coins on the first clear, 3 more for every extra star.', 'hx-sub'));
    K.modal({ title: m.title, body: body, buttons: [{ label: 'Close', value: 'x', kind: 'ghost' }, { label: 'Play', value: 'go' }] }).then(function (v) { if (v === 'go') C.play(m.id); });
  }

  function panel(host) {
    var body = el('div'); host.appendChild(body);
    function render() {
      K.clear(body); var nx = C.next();
      body.appendChild(K.card('Progress', [K.bar(C.totalStars(), C.maxStars(), C.totalStars() + ' of ' + C.maxStars() + ' stars'), nx ? K.row([K.btn('Continue: ' + nx.title, function () { C.play(nx.id); }, { icon: 'play' })]) : K.p('Campaign complete. Replay any mission for more stars.')]));
      C.chapters.forEach(function (ch) {
        var ms = C.ofChapter(ch.id), open = C.unlocked(ms[0].id), grid = K.grid([], 150);
        ms.forEach(function (m) {
          var ok = C.unlocked(m.id), n = C.stars(m.id), b = el('button', 'hx-mission' + (ok ? '' : ' locked') + (m.boss ? ' boss' : ''), null, { type: 'button', 'aria-label': m.title + (ok ? ', ' + n + ' stars' : ', locked'), disabled: !ok });
          b.appendChild(el('span', 'hx-mnum', (m.boss ? 'BOSS ' : '') + m.id)); b.appendChild(el('strong', null, m.title)); b.appendChild(ok ? starRow(n) : X.icon('lock', 18)); b.addEventListener('click', function () { briefing(m, render); }); grid.appendChild(b);
        });
        body.appendChild(K.card(ch.name + (open ? '  ' + C.chapterStars(ch.id) + '/' + ms.length * 3 : '  (locked)'), [K.p(ch.blurb, 'hx-sub'), grid]));
      });
      body.appendChild(K.row([K.btn('Reset campaign progress', function () { K.confirm('Erase all campaign stars and progress?').then(function (y) { if (y) { C.reset(); render(); } }); }, { kind: 'ghost', small: true })]));
    }
    render();
  }

  X.Bus.on('campaign:result', function (r) {
    setTimeout(function () {
      if (!X.Session.is('campaign')) return; var m = r.mission, body = el('div'), nx = C.ofChapter(m.ch).concat(C.missions.filter(function (x) { return x.ch > m.ch; })).filter(function (x) { return x.id !== m.id && C.missions.indexOf(x) > C.missions.indexOf(m); })[0];
      body.appendChild(el('div', 'hx-center', starRow(r.stars, true))); body.appendChild(K.p(OBJ_TEXT(m, r.value) + (r.best ? '  New best!' : ''))); if (r.stars < 1) body.appendChild(K.p('You need ' + m.stars[0] + ' ' + C.OBJ[m.obj].unit + ' for the first star.', 'hx-sub'));
      if (r.coins) body.appendChild(K.p('+' + r.coins + ' coins', 'hx-win')); if (r.first && m.boss) body.appendChild(K.p('Chapter ' + m.ch + ' cleared!', 'hx-win'));
      var btns = [{ label: 'Map', value: 'map', kind: 'ghost' }, { label: 'Retry', value: 'retry', kind: r.stars ? 'ghost' : 'primary' }]; if (r.stars >= 1 && nx && C.unlocked(nx.id)) btns.push({ label: 'Next mission', value: 'next' });
      K.modal({ title: r.stars ? 'Mission complete' : 'Not yet', body: body, buttons: btns }).then(function (v) { if (v === 'retry') C.play(m.id); else if (v === 'next') C.play(nx.id); else { X.goHome(); X.Hub.openFeature('campaign'); } });
    }, 900);
  });
  function OBJ_TEXT(m, v) { return C.OBJ[m.obj].label + ': ' + v + ' ' + C.OBJ[m.obj].unit + ' (needed ' + m.stars[0] + ')'; }

  /* mission title for the first seconds of a round */
  X.Hooks.on('drawHud', function (g, ctx) {
    if (!X.Session.is('campaign') || g.gameState === 'HOME') return; var m = C.mission(X.Session.cfg.mission); if (!m) return; var sc = g.scale || 1, W = g.screenWidth, show = g.gameState === 'WAITING' || (g.roundSeconds || (g.clock - g.roundStartClock)) < 3;
    ctx.textAlign = 'center'; if (show) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(W / 2 - 150 * sc, 50 * sc, 300 * sc, 46 * sc); ctx.fillStyle = m.boss ? '#ff8a5c' : '#ffd23f'; ctx.font = 'bold ' + Math.round(16 * sc) + 'px sans-serif'; ctx.fillText((m.boss ? 'BOSS: ' : '') + m.title, W / 2, 70 * sc); ctx.fillStyle = '#fff'; ctx.font = Math.round(12 * sc) + 'px sans-serif'; ctx.fillText(C.OBJ[m.obj].label + ' ' + m.stars[0], W / 2, 88 * sc); }
    if (m.obj !== 'score') { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(W - 110 * sc, 6, 104 * sc, 24 * sc); ctx.fillStyle = '#ffd23f'; ctx.textAlign = 'right'; ctx.font = 'bold ' + Math.round(13 * sc) + 'px sans-serif'; ctx.fillText(C.metric(m, g) + ' / ' + m.stars[0], W - 12, 6 + 17 * sc); }
  });

  function home(host) {
    var box = el('div'), nx = C.next();
    box.appendChild(K.bar(C.totalStars(), C.maxStars(), C.totalStars() + ' of ' + C.maxStars() + ' campaign stars'));
    box.appendChild(K.row([nx ? K.btn('Campaign: ' + nx.title, function () { if (FB.Menu && FB.Menu.close) FB.Menu.close(); C.play(nx.id); }, { icon: 'play', small: true }) : null, K.btn('Campaign map', function () { X.Hub.openFeature('campaign'); }, { kind: 'ghost', small: true })].filter(Boolean))); host.appendChild(box);
  }

  X.register({ id: 'campaign', title: 'Campaign Center', cat: 'Play', icon: 'campaign', wide: true,
    desc: 'Nine chapters, 44 missions and a boss gauntlet at the end of each chapter. Earn stars and coins.',
    keywords: ['missions', 'chapters', 'boss', 'stars', 'story', 'levels'], panel: panel, homes: [{ screen: 'Journey', title: 'Campaign', build: home }],
    actions: [{ id: 'continue', label: 'Continue the campaign', run: function () { var n = C.next(); if (n) C.play(n.id); else X.Hub.openFeature('campaign'); } }] });
})(window.FB);
