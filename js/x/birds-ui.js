/*
 * x/birds-ui.js - Bird Collection panel (Collection / Compare / Today) and a compact block on the base Bird Collection screen.
 * Equipping uses the same skin setting as the base picker, so both always show the same bird.
 */
(function (FB) {
  'use strict';
  var X = FB.X, K = X.Kit, U = X.util, el = K.el, B = X.Birds;
  var view = { kind: 'all', order: 'id', q: '' };

  function picture(sk, size) { var h = el('span', 'hx-bird'); try { h.appendChild(FB.Skins.canvas(sk, size || 56)); } catch (e) { h.textContent = sk.name.charAt(0); } return h; }
  function effectLine(e) { return e.flag ? e.label : e.label + ' ' + (e.pct > 0 ? '+' : '') + e.pct + '%'; }
  function effectBadges(sk) { var l = B.effects(sk); return el('div', 'hx-row', l.length ? l.map(function (e) { return K.badge(effectLine(e), e.easier > 0 ? 'ok' : e.easier < 0 ? 'bad' : ''); }) : [K.badge('Looks only')]); }

  function detail(sk, refresh) {
    var own = B.unlocked(sk), r = B.results(sk.id), body = el('div', 'hx-col');
    body.appendChild(K.row([picture(sk, 72), el('div', 'hx-pinfo', [el('strong', null, sk.name), el('span', 'hx-sub', sk.note || sk.ability || 'A classic look')])]));
    body.appendChild(effectBadges(sk)); body.appendChild(K.p(own ? 'Unlocked.' : FB.Skins.requirement(sk) + (FB.Skins.price(sk) ? ' Or buy it in the Shop for ' + FB.Skins.price(sk) + ' coins.' : ''), 'hx-sub'));
    body.appendChild(K.p(r.games ? 'Flown ' + r.games + ' rounds. Best ' + r.best + ', average ' + U.round(r.average, 1) + '.' : 'No rounds recorded with this bird yet.', 'hx-sub'));
    body.appendChild(K.p('Abilities apply in free play and Extras modes. Hard mode, Worlds and custom levels use fixed rules and ignore them.', 'hx-sub'));
    K.modal({ title: sk.name, body: body, buttons: [{ label: 'Close', kind: 'ghost', value: false }].concat(own ? [{ label: B.current().id === sk.id ? 'Equipped' : 'Equip', kind: 'primary', value: 'equip' }] : []) }).then(function (v) { if (v === 'equip') { B.equip(sk.id); K.toast(sk.name + ' equipped'); } refresh(); });
  }

  function collectionTab(host, refresh) {
    var p = B.progress(), cur = B.current(), grid = el('div');
    host.appendChild(K.card('Your birds', [K.bar(p.owned, p.total, p.owned + ' of ' + p.total + ' unlocked'), K.p('Equipped: ' + cur.name + '.', 'hx-sub'),
      K.chips([['all', 'All'], ['owned', 'Unlocked'], ['locked', 'Locked'], ['fav', 'Favourites'], ['ability', 'With ability']], view.kind, function (v) { view.kind = v; draw(); }, 'Show'),
      K.select('Order', [['id', 'Collection order'], ['name', 'Name'], ['ease', 'Most forgiving first']], view.order, function (v) { view.order = v; draw(); }),
      (function () { var f = K.input('Search', view.q, function (v) { view.q = v; draw(); }, { placeholder: 'Name or ability', max: 20 }); f.input.addEventListener('input', function () { view.q = f.input.value; draw(); }); return f; })()]));
    host.appendChild(grid);
    function draw() {
      K.clear(grid); var list = B.view(view.kind, view.order, view.q);
      if (!list.length) { grid.appendChild(K.p(view.kind === 'fav' ? 'No favourites yet. Tap the star on a bird.' : 'No birds match.', 'hx-sub')); return; }
      grid.appendChild(K.grid(list.map(function (sk) {
        var own = B.unlocked(sk), c = el('div', 'hx-bcard' + (own ? '' : ' locked') + (B.current().id === sk.id ? ' on' : ''));
        var open = el('button', 'hx-bopen', null, { type: 'button', 'aria-label': 'Details for ' + sk.name }); open.appendChild(picture(sk)); open.appendChild(el('strong', null, sk.name)); open.appendChild(el('span', 'hx-sub', own ? (B.current().id === sk.id ? 'Equipped' : 'Unlocked') : 'Locked')); open.addEventListener('click', function () { detail(sk, draw); });
        var star = el('button', 'hx-star' + (B.isFav(sk.id) ? ' on' : ''), B.isFav(sk.id) ? '\u2605' : '\u2606', { type: 'button', 'aria-label': (B.isFav(sk.id) ? 'Remove ' : 'Add ') + sk.name + ' favourite', 'aria-pressed': String(B.isFav(sk.id)) });
        star.addEventListener('click', function () { if (!B.toggleFav(sk.id)) K.toast('You can keep 12 favourites', 'bad'); draw(); });
        c.appendChild(open); c.appendChild(star); return c;
      }), 110));
    }
    draw();
  }

  function compareTab(host) {
    var opts = B.all().map(function (s) { return [String(s.id), s.name]; }), a = '19', b = '15', out = el('div');
    function draw() {
      K.clear(out); var rows = B.compare(+a, +b), A = B.get(+a), Bb = B.get(+b);
      out.appendChild(K.card(A.name + ' and ' + Bb.name, [rows.length ? K.table([{ key: 'k', label: 'Change' }, { key: 'a', label: A.name }, { key: 'b', label: Bb.name }], rows.map(function (r) { return { k: r.label, a: r.flag ? 'Yes' : (r.a > 0 ? '+' : '') + r.a + '%', b: r.flag ? 'Yes' : (r.b > 0 ? '+' : '') + r.b + '%' }; })) : K.p('Neither bird changes how a round plays.', 'hx-sub'),
        K.p('Positive numbers are relative to a bird with no ability. Whether higher is better depends on the row: a higher fall speed is harder, a wider gap is easier.', 'hx-sub')]));
    }
    host.appendChild(K.card('Compare two birds', [K.select('First bird', opts, a, function (v) { a = v; draw(); }), K.select('Second bird', opts, b, function (v) { b = v; draw(); })])); host.appendChild(out); draw();
  }

  function todayTab(host, refresh) {
    var bd = B.ofTheDay(), used = B.mostUsed(), cur = B.current();
    if (bd) host.appendChild(K.card('Bird of the day', [K.row([picture(bd, 64), el('div', 'hx-pinfo', [el('strong', null, bd.name), el('span', 'hx-sub', bd.note || 'A classic look')])]), effectBadges(bd), K.row([K.btn(cur.id === bd.id ? 'Equipped' : 'Try it today', function () { B.equip(bd.id); K.toast(bd.name + ' equipped'); refresh(); }, { disabled: cur.id === bd.id })]), K.p('A new unlocked bird each day. It is only a suggestion: your choice is never changed unless you tap.', 'hx-sub')]));
    var u = used && B.get(used.id); host.appendChild(K.card('Your most flown bird', [u ? K.row([picture(u, 48), el('div', 'hx-pinfo', [el('strong', null, u.name), el('span', 'hx-sub', used.games + ' rounds in the detailed history')])]) : K.p('Fly a few rounds and your favourite shows up here.', 'hx-sub')]));
    var fav = B.favourites().map(B.get); host.appendChild(K.card('Favourites', fav.length ? [K.grid(fav.map(function (sk) { var b = el('button', 'hx-bopen', null, { type: 'button', 'aria-label': 'Equip ' + sk.name }); b.appendChild(picture(sk, 44)); b.appendChild(el('strong', null, sk.name)); b.disabled = !B.unlocked(sk); b.addEventListener('click', function () { B.equip(sk.id); K.toast(sk.name + ' equipped'); refresh(); }); return b; }), 96)] : [K.p('Star a bird in the collection to keep it here for quick switching.', 'hx-sub')]));
  }

  function panel(host) {
    var body = el('div'), tabs; host.appendChild(body);
    function render() { var cur = tabs && tabs.current(); K.clear(body); tabs = K.tabs([{ id: 'collection', label: 'Collection', build: function (h) { collectionTab(h, render); } }, { id: 'compare', label: 'Compare', build: compareTab }, { id: 'today', label: 'Today', build: function (h) { todayTab(h, render); } }], cur || 'collection'); body.appendChild(tabs); }
    render();
  }
  function home(host) {
    var bd = B.ofTheDay(), fav = B.favourites().map(B.get).slice(0, 4), box = el('div'), p = B.progress();
    box.appendChild(K.p(p.owned + ' of ' + p.total + ' birds unlocked.' + (bd ? ' Bird of the day: ' + bd.name + '.' : ''), 'hx-sub'));
    if (fav.length) box.appendChild(K.row(fav.map(function (sk) { var b = el('button', 'hx-bopen', null, { type: 'button', 'aria-label': 'Equip ' + sk.name }); b.appendChild(picture(sk, 36)); b.disabled = !B.unlocked(sk); b.addEventListener('click', function () { B.equip(sk.id); K.toast(sk.name + ' equipped'); }); return b; })));
    box.appendChild(K.row([K.btn('Compare and favourites', function () { X.Hub.openFeature('birds'); }, { small: true, kind: 'ghost' })])); host.appendChild(box);
  }
  X.register({ id: 'birds', title: 'Bird Collection', cat: 'Progress', icon: 'birds', wide: true,
    desc: 'Browse every bird, read what its ability really changes, compare two birds, and keep favourites for quick switching.', keywords: ['skins', 'birds', 'ability', 'favourite', 'compare', 'unlock'], panel: panel, homes: [{ screen: 'Bird Collection', title: 'Favourites and compare', build: home }] });
})(window.FB);
