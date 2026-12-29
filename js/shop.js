/*
 * shop.js - web-port addition: the coin shop. Cosmetics only, so nothing here changes scoring or difficulty.
 *   Trails (a particle stream behind the bird), Point sparkles (burst when you score), Crash bursts (when you crash).
 * Coins come from FB.Progress (earned from points, level-ups, daily challenges and medals). Ownership is stored
 * there under "shop:<id>"; the equipped item per category is stored in localStorage "flappybird.shop.v1".
 * Effects use the same switches as js/juice.js: off when "Extra effects" is off or "Reduce motion" is on.
 */
(function (FB) {
  'use strict';
  var KEY = 'flappybird.shop.v1';
  var RAINBOW = ['#FF5A5F', '#FF9A1C', '#FFD23F', '#7BE06B', '#4EC0CA', '#B07CFF'];

  var ITEMS = {
    trail: [
      { id: 'none', name: 'No trail', price: 0, colors: [], shape: 'dot', desc: 'Clean and simple.' },
      { id: 'flame', name: 'Flame', price: 100, colors: ['#FF4A1C', '#FF9A1C', '#FFD23F'], shape: 'dot', desc: 'A fiery tail.' },
      { id: 'frost', name: 'Frost', price: 150, colors: ['#BFEFFF', '#7FD6FF', '#FFFFFF'], shape: 'dot', desc: 'Icy sparkle dust.' },
      { id: 'hearts', name: 'Hearts', price: 200, colors: ['#FF5C8A', '#FF9BB8', '#FFFFFF'], shape: 'heart', desc: 'Leaves little hearts.' },
      { id: 'stars', name: 'Stardust', price: 300, colors: ['#FFE066', '#FFFFFF', '#FFC23F'], shape: 'star', desc: 'A trail of twinkling stars.' },
      { id: 'rainbow', name: 'Rainbow', price: 500, colors: RAINBOW, shape: 'dot', desc: 'Every colour at once.' }
    ],
    spark: [
      { id: 'gold', name: 'Gold', price: 0, colors: ['#FFE066'], desc: 'The classic.' },
      { id: 'pink', name: 'Bubblegum', price: 60, colors: ['#FF7EB6', '#FFB3D5'], desc: 'Pink pops.' },
      { id: 'cyan', name: 'Electric', price: 90, colors: ['#6FE7FF', '#FFFFFF'], desc: 'Cool blue zaps.' },
      { id: 'green', name: 'Emerald', price: 120, colors: ['#5CF29A', '#C8FFE0'], desc: 'Green gems.' },
      { id: 'rainbow', name: 'Prism', price: 200, colors: RAINBOW, desc: 'A burst of every colour.' }
    ],
    burst: [
      { id: 'feathers', name: 'Feathers', price: 0, colors: ['#FFD23F', '#F7B500', '#FFFFFF', '#FF8A3D'], desc: 'The classic.' },
      { id: 'confetti', name: 'Confetti', price: 80, colors: ['#FF5A5F', '#FFD23F', '#4EC0CA', '#7BE06B', '#B07CFF'], desc: 'Crash like a party.' },
      { id: 'snow', name: 'Snowpuff', price: 120, colors: ['#FFFFFF', '#CFEFFF', '#9BD8FF'], desc: 'A soft white puff.' },
      { id: 'bubbles', name: 'Bubbles', price: 150, colors: ['#9BE7FF', '#D4F6FF', '#FFFFFF'], desc: 'Pop!' },
      { id: 'fire', name: 'Explosion', price: 180, colors: ['#FF4A1C', '#FF9A1C', '#FFD23F', '#FFFFFF'], desc: 'Go out in flames.' }
    ]
  };
  var CATS = [['trail', 'Trails'], ['spark', 'Sparkles'], ['burst', 'Crash']];

  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object' && o.eq && typeof o.eq === 'object') return o; } catch (e) { /* fresh */ }
    return { eq: {} };
  }
  var st = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } }
  function find(cat, id) { var l = ITEMS[cat] || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function owned(cat, id) { var it = find(cat, id); return !!it && (it.price === 0 || FB.Progress.owns('shop:' + cat + ':' + id)); }
  function equipped(cat) { var it = find(cat, st.eq[cat]); if (it && owned(cat, it.id)) return it; return ITEMS[cat][0]; }

  FB.Shop = {
    items: ITEMS, cats: CATS,
    find: find, owned: owned, equipped: equipped,
    isEquipped: function (cat, id) { return equipped(cat).id === id; },
    buy: function (cat, id) {
      var it = find(cat, id); if (!it) return 'missing';
      if (owned(cat, id)) return 'owned';
      return FB.Progress.buy('shop:' + cat + ':' + id, it.price) ? 'ok' : 'poor';
    },
    equip: function (cat, id) { if (!owned(cat, id)) return false; st.eq[cat] = id; save(); return true; },
    palette: function (cat) { return equipped(cat).colors; }
  };

  /* ---------------------------------------------------------------- trail effect */
  var P = FB.Game.prototype, baseStep = P.step, baseFx = P.drawScreenEffects, baseReset = P.resetGame;
  function isMain(g) { return g.isReplaySim || (g.canvas && g.canvas.id === 'game'); }
  function on(g) { var s = g.S; return isMain(g) && s && s.juice !== false && !s.reduceMotion; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  P.resetGame = function () { baseReset.apply(this, arguments); if (this._trail) { this._trail.p.length = 0; this._trail.acc = 0; } };

  P.step = function (dt) {
    baseStep.call(this, dt);
    var t = this._trail || (this._trail = { p: [], acc: 0, n: 0 });
    var tr = on(this) ? equipped('trail') : null;
    if (tr && tr.colors.length && this.gameState === 'PLAYING') {
      var sc = this.scale || 1; t.acc += dt * 42;
      while (t.acc >= 1 && t.p.length < 120) {
        t.acc -= 1; t.n++;
        t.p.push({ x: this.birdX - 12 * sc + rnd(-3, 3) * sc, y: this.birdY + rnd(-5, 7) * sc, vx: rnd(-70, -30) * sc, vy: rnd(-14, 14) * sc,
          r: rnd(3, 5.5) * sc, life: 0, max: rnd(0.35, 0.6), c: tr.colors[t.n % tr.colors.length], shape: tr.shape, rot: rnd(0, 6) });
      }
    } else t.acc = 0;
    for (var i = t.p.length - 1; i >= 0; i--) {
      var q = t.p[i]; q.life += dt;
      if (q.life >= q.max) { t.p.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt;
    }
  };

  function heart(ctx, x, y, r) {
    ctx.beginPath(); ctx.moveTo(x, y + r * 0.9);
    ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.4);
    ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.5, y - r * 0.1, x, y + r * 0.9); ctx.fill();
  }
  function star(ctx, x, y, r, rot) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) { var a = rot + i * Math.PI / 4, d = i % 2 ? r * 0.4 : r * 1.3; ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    ctx.closePath(); ctx.fill();
  }

  P.drawScreenEffects = function () {
    baseFx.call(this);
    if (!isMain(this) || !this._trail || !this._trail.p.length) return;
    var ctx = this.ctx, p = this._trail.p;
    ctx.save();
    for (var i = 0; i < p.length; i++) {
      var q = p[i], t = q.life / q.max;
      ctx.globalAlpha = 0.85 * (1 - t); ctx.fillStyle = q.c;
      var r = q.r * (1 - t * 0.4);
      if (q.shape === 'heart') heart(ctx, q.x, q.y, r);
      else if (q.shape === 'star') star(ctx, q.x, q.y, r, q.rot + q.life * 4);
      else { ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 6.283); ctx.fill(); }
    }
    ctx.restore();
  };

  /* preview used by the shop screen: draws a few particles of an item on a small canvas */
  FB.Shop.drawPreview = function (cv, cat, item) {
    var ctx = cv.getContext('2d'), W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H);
    var cols = item.colors.length ? item.colors : ['#8892A6'], n = cat === 'trail' ? 9 : 12;
    for (var i = 0; i < n; i++) {
      var f = i / (n - 1), c = cols[i % cols.length];
      ctx.fillStyle = c; ctx.globalAlpha = item.colors.length ? (cat === 'trail' ? 0.25 + 0.75 * f : 0.9) : 0.3;
      var x, y, r;
      if (cat === 'trail') { x = W * (0.1 + 0.75 * f); y = H * 0.5 + Math.sin(f * 6) * H * 0.12; r = H * (0.06 + 0.1 * f); }
      else { var a = f * 6.283 * 1.7, d = H * (0.16 + 0.2 * ((i * 7) % 5) / 4); x = W / 2 + Math.cos(a) * d * 1.4; y = H / 2 + Math.sin(a) * d; r = H * (cat === 'burst' ? 0.07 : 0.05); }
      if (item.shape === 'heart') heart(ctx, x, y, r * 1.2);
      else if (item.shape === 'star') star(ctx, x, y, r * 1.1, 0.4);
      else if (cat === 'trail') { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill(); }
      else ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  };
})(window.FB);
