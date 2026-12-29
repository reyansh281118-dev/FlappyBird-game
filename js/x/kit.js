/*
 * x/kit.js - shared DOM UI kit and full-screen screen host for every FB.X panel.
 * One design system (css/hub.css): dark navy cards, one accent colour, large touch targets, keyboard + screen-reader friendly.
 *   K.el / K.btn / K.card / K.tabs / K.slider / K.toggle / K.select / K.chips / K.field / K.table / K.bar / K.badge
 *   K.modal / K.confirm / K.prompt / K.toast / K.chart (line + bar on a canvas) / K.download / K.pickFile
 *   K.push(screen) / K.pop() / K.screen({title, build}) - stacked screens with working Back (button, Esc, Android Back).
 */
(function (FB) {
  'use strict';
  var X = FB.X, U = X.util;
  var K = X.Kit = {};

  /* every visible string goes through X.tr (phrase translation, defined in l10n.js); identity until it loads */
  function tr(s) { return X.tr ? X.tr(s) : s; }
  var TRANSLATED_ATTRS = { 'aria-label': 1, placeholder: 1, title: 1 };
  K.el = function (tag, cls, content, attrs) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (content !== undefined && content !== null) {
      if (Array.isArray(content)) content.forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(tr(c)) : c); });
      else if (content instanceof Node) e.appendChild(content);
      else e.textContent = tr(String(content));
    }
    if (attrs) Object.keys(attrs).forEach(function (k) { if (k === 'style') e.style.cssText = attrs[k]; else if (attrs[k] === true) e.setAttribute(k, ''); else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, TRANSLATED_ATTRS[k] && typeof attrs[k] === 'string' ? tr(attrs[k]) : attrs[k]); });
    return e;
  };
  var el = K.el;
  K.clear = function (node) { while (node.firstChild) node.removeChild(node.firstChild); return node; };

  K.btn = function (label, onClick, opts) {
    opts = opts || {};
    var b = el('button', 'hx-btn ' + (opts.kind || 'primary') + (opts.small ? ' small' : ''), null, { type: 'button' });
    if (opts.icon) b.appendChild(X.icon(opts.icon, opts.small ? 16 : 18));
    b.appendChild(el('span', null, label));
    if (opts.title || opts.aria) b.setAttribute('aria-label', opts.aria || opts.title);
    if (opts.disabled) b.disabled = true;
    var busy = false;
    b.addEventListener('click', function (e) { e.stopPropagation(); if (b.disabled || busy) return; busy = true; setTimeout(function () { busy = false; }, 220); X.safe('btn:' + label, function () { return onClick && onClick(e, b); }); });
    return b;
  };
  K.card = function (title, body, opts) {
    opts = opts || {};
    var c = el('section', 'hx-card' + (opts.cls ? ' ' + opts.cls : ''));
    if (title) { var h = el('div', 'hx-card-h'); h.appendChild(el('h3', null, title)); if (opts.right) h.appendChild(opts.right); c.appendChild(h); }
    if (opts.sub) c.appendChild(el('p', 'hx-sub', opts.sub));
    if (body) (Array.isArray(body) ? body : [body]).forEach(function (n) { if (n) c.appendChild(typeof n === 'string' ? el('p', 'hx-p', n) : n); });
    return c;
  };
  K.row = function (children, cls) { return el('div', 'hx-row' + (cls ? ' ' + cls : ''), children); };
  K.grid = function (children, min) { var g = el('div', 'hx-grid', children); if (min) g.style.setProperty('--min', min + 'px'); return g; };
  K.p = function (text, cls) { return el('p', 'hx-p' + (cls ? ' ' + cls : ''), text); };
  K.badge = function (text, kind) { return el('span', 'hx-badge ' + (kind || ''), text); };
  K.field = function (label, input, hint) {
    var id = U.uid('f'), w = el('label', 'hx-field'); input.id = input.id || id;
    w.appendChild(el('span', 'hx-lab', label)); w.appendChild(input); if (hint) w.appendChild(el('span', 'hx-hint', hint)); return w;
  };
  /* progress bar with a visible caption (the label, or "v of max" when none is given); .set(v, max, label) updates both */
  K.bar = function (value, max, label, kind) {
    var root = el('div', 'hx-barbox'), w = el('div', 'hx-bar ' + (kind || '')), f = el('i'), cap = el('span', 'hx-barcap'); w.appendChild(f); root.appendChild(w); root.appendChild(cap);
    w.setAttribute('role', 'progressbar'); w.setAttribute('aria-valuemin', 0); w.setAttribute('aria-valuemax', max);
    function set(v, m, l) { m = m || max; f.style.width = (m > 0 ? U.clamp(v / m * 100, 0, 100) : 0) + '%'; var txt = l || (Math.round(v) + ' of ' + Math.round(m)); w.setAttribute('aria-valuenow', v); w.setAttribute('aria-valuetext', txt); cap.textContent = txt; }
    set(value, max, label); root.set = set; return root;
  };

  /* controls return the root element; .value() reads the current value; .set(v) changes it without firing onChange */
  K.slider = function (label, o) {
    var w = el('div', 'hx-ctl'), top = el('div', 'hx-ctl-top'), out = el('span', 'hx-val');
    var inp = el('input', 'hx-range', null, { type: 'range', min: o.min, max: o.max, step: o.step || 1, 'aria-label': label });
    var fmt = o.fmt || function (v) { return String(U.round(v, 3)); };
    inp.value = o.value; out.textContent = fmt(+inp.value);
    top.appendChild(el('span', 'hx-lab', label)); top.appendChild(out); w.appendChild(top); w.appendChild(inp);
    if (o.hint) w.appendChild(el('span', 'hx-hint', o.hint));
    inp.addEventListener('input', function () { out.textContent = fmt(+inp.value); if (o.onInput) o.onInput(+inp.value); });
    inp.addEventListener('change', function () { if (o.onChange) o.onChange(+inp.value); });
    w.value = function () { return +inp.value; }; w.set = function (v) { inp.value = v; out.textContent = fmt(+inp.value); };
    return w;
  };
  K.toggle = function (label, value, onChange, hint) {
    var w = el('label', 'hx-ctl hx-toggle'), cb = el('input', null, null, { type: 'checkbox', role: 'switch' }), sw = el('span', 'hx-sw');
    cb.checked = !!value; w.appendChild(el('span', 'hx-lab', label)); w.appendChild(cb); w.appendChild(sw);
    if (hint) w.appendChild(el('span', 'hx-hint', hint));
    cb.addEventListener('change', function () { if (onChange) onChange(cb.checked); });
    w.value = function () { return cb.checked; }; w.set = function (v) { cb.checked = !!v; };
    return w;
  };
  K.select = function (label, options, value, onChange) {
    var w = el('div', 'hx-ctl'), s = el('select', 'hx-select', null, { 'aria-label': label });
    options.forEach(function (o) { var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; var op = el('option', null, t); op.value = v; s.appendChild(op); });
    s.value = value; w.appendChild(el('span', 'hx-lab', label)); w.appendChild(s);
    s.addEventListener('change', function () { if (onChange) onChange(s.value); });
    w.value = function () { return s.value; }; w.set = function (v) { s.value = v; };
    return w;
  };
  K.input = function (label, value, onChange, opts) {
    opts = opts || {};
    var w = el('div', 'hx-ctl'), i = el('input', 'hx-input', null, { type: opts.type || 'text', maxlength: opts.max || 40, 'aria-label': label, placeholder: opts.placeholder || '' });
    i.value = value == null ? '' : value; w.appendChild(el('span', 'hx-lab', label)); w.appendChild(i);
    i.addEventListener('change', function () { if (onChange) onChange(i.value); });
    w.value = function () { return i.value; }; w.set = function (v) { i.value = v; }; w.input = i;
    return w;
  };
  K.textarea = function (label, value, rows) {
    var w = el('div', 'hx-ctl'), t = el('textarea', 'hx-input', null, { rows: rows || 6, 'aria-label': label, spellcheck: false });
    t.value = value || ''; w.appendChild(el('span', 'hx-lab', label)); w.appendChild(t); w.value = function () { return t.value; }; w.set = function (v) { t.value = v; }; w.area = t; return w;
  };
  /* single-choice chip row; options: [[value,label],...] */
  K.chips = function (options, value, onChange, label) {
    var w = el('div', 'hx-chips', null, { role: 'radiogroup', 'aria-label': label || 'choice' }), cur = value, btns = [];
    options.forEach(function (o) {
      var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o;
      var b = el('button', 'hx-chip' + (v === cur ? ' on' : ''), t, { type: 'button', role: 'radio', 'aria-checked': v === cur });
      b.addEventListener('click', function () { cur = v; btns.forEach(function (x) { var on = x[0] === cur; x[1].classList.toggle('on', on); x[1].setAttribute('aria-checked', on); }); if (onChange) onChange(v); });
      btns.push([v, b]); w.appendChild(b);
    });
    w.value = function () { return cur; };
    w.set = function (v) { cur = v; btns.forEach(function (x) { var on = x[0] === cur; x[1].classList.toggle('on', on); x[1].setAttribute('aria-checked', on); }); };
    return w;
  };
  K.tabs = function (defs, initial) {
    var w = el('div', 'hx-tabs-wrap'), bar = el('div', 'hx-tabs', null, { role: 'tablist' }), body = el('div', 'hx-tabbody'), cur = null, btns = {};
    function show(id) {
      cur = id; Object.keys(btns).forEach(function (k) { btns[k].classList.toggle('on', k === id); btns[k].setAttribute('aria-selected', k === id); });
      K.clear(body); var d = defs.filter(function (x) { return x.id === id; })[0]; if (d) X.safe('tab:' + id, function () { d.build(body); });
      X.Bus.emit('kit:tab', id);
    }
    defs.forEach(function (d) { var b = el('button', 'hx-tab', d.label, { type: 'button', role: 'tab' }); b.addEventListener('click', function () { show(d.id); }); btns[d.id] = b; bar.appendChild(b); });
    w.appendChild(bar); w.appendChild(body); w.show = show; w.current = function () { return cur; };
    show(initial || (defs[0] && defs[0].id)); return w;
  };
  /* cols: [{key,label,fmt}] rows: array of objects */
  K.table = function (cols, rows, opts) {
    opts = opts || {};
    var wrap = el('div', 'hx-tablewrap'), t = el('table', 'hx-table'), th = el('tr');
    cols.forEach(function (c) { th.appendChild(el('th', c.cls, c.label)); }); var head = el('thead'); head.appendChild(th); t.appendChild(head);
    var tb = el('tbody');
    if (!rows.length) { var er = el('tr'); er.appendChild(el('td', 'hx-empty', opts.empty || 'Nothing here yet.', { colspan: cols.length })); tb.appendChild(er); }
    rows.forEach(function (r, i) {
      var tr = el('tr'); cols.forEach(function (c) { var v = c.fmt ? c.fmt(r[c.key], r, i) : r[c.key]; tr.appendChild(el('td', c.cls, v instanceof Node ? v : (v == null ? '' : String(v)))); });
      if (opts.onRow) { tr.className = 'click'; tr.tabIndex = 0; tr.addEventListener('click', function () { opts.onRow(r, i); }); }
      tb.appendChild(tr);
    });
    t.appendChild(tb); wrap.appendChild(t); return wrap;
  };

  /* ------------------------------------------------------------- toasts */
  var toastHost = null;
  K.toast = function (msg, kind) {
    if (!toastHost) { toastHost = el('div', 'hx-toasts', null, { 'aria-live': 'polite', role: 'status' }); document.body.appendChild(toastHost); }
    var t = el('div', 'hx-toast ' + (kind || ''), msg); toastHost.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('on'); });
    setTimeout(function () { t.classList.remove('on'); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300); }, 2600);
    if (X.A11y && X.A11y.announce) X.A11y.announce(msg);
  };

  /* ------------------------------------------------------------- screens */
  var stack = [], root = null;
  function ensureRoot() { if (root) return root; root = el('div', 'hx-root'); root.id = 'hx-root'; document.body.appendChild(root); return root; }
  function topNav() { return topNav.fn; }
  K.depth = function () { return stack.length; };
  K.isOpen = function () { return stack.length > 0; };
  K.top = function () { return stack[stack.length - 1] || null; };

  /* screen({title, build(host, scr), onClose, wide}) -> pushes and returns the screen object {el, host, title, close()} */
  K.push = function (spec) {
    ensureRoot();
    var s = { spec: spec, title: spec.title }, node = el('div', 'hx-screen' + (spec.wide ? ' wide' : ''), null, { role: 'dialog', 'aria-label': spec.title });
    var head = el('header', 'hx-head'), back = el('button', 'hx-back', null, { type: 'button', 'aria-label': 'Back' });
    back.appendChild(X.icon('back', 24)); back.addEventListener('click', function () { K.pop(); });
    var title = el('h2', 'hx-title', spec.title); head.appendChild(back); head.appendChild(title);
    var actions = el('div', 'hx-head-actions'); head.appendChild(actions);
    var body = el('main', 'hx-body'), wrap = el('div', 'hx-wrap'); body.appendChild(wrap);
    node.appendChild(head); node.appendChild(body); s.el = node; s.host = wrap; s.scroll = body; s.actions = actions; s.titleEl = title;
    s.setTitle = function (t) { title.textContent = t; node.setAttribute('aria-label', t); };
    s.close = function () { if (stack.indexOf(s) >= 0) K.popTo(s); };
    s.rebuild = function () { K.clear(wrap); X.safe('screen:' + spec.title, function () { spec.build(wrap, s); }); };
    node.setAttribute('tabindex', '-1');
    root.appendChild(node); stack.push(s);
    if (FB.Nav) { s._nav = function () { K.pop(true); }; FB.Nav.push(s._nav); }
    root.classList.add('open'); document.documentElement.classList.add('hx-open');
    s.rebuild(); try { node.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    X.Bus.emit('kit:push', s); return s;
  };
  K.pop = function (fromNav) {
    var s = stack.pop(); if (!s) return;
    if (FB.Nav && s._nav && !fromNav) FB.Nav.pop(s._nav);
    X.safe('screen-close', function () { if (s.spec.onClose) s.spec.onClose(s); });
    if (s.el.parentNode) s.el.parentNode.removeChild(s.el);
    if (!stack.length) { root.classList.remove('open'); document.documentElement.classList.remove('hx-open'); var c = document.getElementById('game'); try { c && c.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    else { var t = stack[stack.length - 1]; try { t.el.focus({ preventScroll: true }); } catch (e2) { /* ignore */ } if (t.spec.onResume) X.safe('resume', function () { t.spec.onResume(t); }); }
    X.Bus.emit('kit:pop', s);
  };
  K.popTo = function (s) { while (stack.length && stack.indexOf(s) >= 0) K.pop(); };
  K.popAll = function () { while (stack.length) K.pop(); };
  K.screen = K.push;
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !stack.length) return;
    var dlg = document.querySelector('.hx-scrim:last-of-type'); if (dlg) { dlg.dispatchEvent(new Event('hx-dismiss')); } else K.pop();
    e.stopPropagation(); e.preventDefault();
  }, true);

  /* ------------------------------------------------------------- dialogs */
  /* modal({title, body:Node|string, buttons:[{label, kind, value}]}) -> Promise(value of the clicked button or undefined) */
  K.modal = function (o) {
    ensureRoot();
    return new Promise(function (resolve) {
      var scrim = el('div', 'hx-scrim'), box = el('div', 'hx-modal', null, { role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title || 'Dialog' });
      if (o.title) box.appendChild(el('h3', null, o.title));
      var content = typeof o.body === 'string' ? el('p', 'hx-p', o.body) : o.body; if (content) box.appendChild(content);
      var row = el('div', 'hx-modal-btns');
      function done(v) { document.removeEventListener('keydown', onKey, true); if (scrim.parentNode) scrim.parentNode.removeChild(scrim); if (FB.Nav) FB.Nav.pop(navFn); resolve(v); }
      function navFn() { done(undefined); }
      function onKey(e) { if (e.key === 'Enter' && o.enter !== false && e.target.tagName !== 'TEXTAREA' && o.defaultValue !== undefined) { done(typeof o.defaultValue === 'function' ? o.defaultValue() : o.defaultValue); e.preventDefault(); } }
      (o.buttons || [{ label: 'OK', value: true }]).forEach(function (b) { row.appendChild(K.btn(b.label, function () { done(typeof b.value === 'function' ? b.value() : b.value); }, { kind: b.kind || 'primary' })); });
      box.appendChild(row); scrim.appendChild(box); (root.classList.contains('open') ? root : document.body).appendChild(scrim);
      scrim.addEventListener('click', function (e) { if (e.target === scrim) done(undefined); });
      scrim.addEventListener('hx-dismiss', function () { done(undefined); });
      document.addEventListener('keydown', onKey, true); if (FB.Nav) FB.Nav.push(navFn);
      var first = box.querySelector('input,textarea,select,button.primary,button'); if (first) setTimeout(function () { try { first.focus(); } catch (e) { /* ignore */ } }, 30);
    });
  };
  K.confirm = function (message, opts) {
    opts = opts || {};
    return K.modal({ title: opts.title || 'Please confirm', body: message, buttons: [{ label: opts.no || 'Cancel', kind: 'ghost', value: false }, { label: opts.yes || 'Confirm', kind: opts.danger ? 'danger' : 'primary', value: true }] }).then(function (v) { return v === true; });
  };
  K.alert = function (message, title) { return K.modal({ title: title || 'Notice', body: message, buttons: [{ label: 'OK', value: true }] }); };
  K.prompt = function (message, value, opts) {
    opts = opts || {}; var inp = K.input(message, value || '', null, { max: opts.max || 24, placeholder: opts.placeholder });
    return K.modal({ title: opts.title || 'Enter a value', body: inp, defaultValue: function () { return inp.value(); }, buttons: [{ label: 'Cancel', kind: 'ghost', value: undefined }, { label: opts.ok || 'OK', value: function () { return inp.value(); } }] });
  };

  /* ------------------------------------------------------------- files */
  K.download = function (name, data, mime) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/json' });
    var url = URL.createObjectURL(blob), a = el('a', null, null, { href: url, download: name }); document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 500);
  };
  K.pickFile = function (accept, asText) {
    return new Promise(function (resolve) {
      var inp = el('input', null, null, { type: 'file', accept: accept || '', style: 'position:fixed;left:-999px' }); document.body.appendChild(inp);
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0]; if (inp.parentNode) inp.parentNode.removeChild(inp);
        if (!f) return resolve(null);
        if (f.size > 8e6) { K.toast('That file is too large (8 MB max).', 'bad'); return resolve(null); }
        if (!asText) return resolve(f);
        var r = new FileReader(); r.onload = function () { resolve({ name: f.name, text: String(r.result) }); }; r.onerror = function () { resolve(null); }; r.readAsText(f);
      });
      inp.click();
    });
  };

  /* ------------------------------------------------------------- charts */
  /* K.chart(canvas-size {w,h}, {type:'line'|'bar', series:[{name,color,data:[n..]}], labels:[..], yMax}) -> canvas */
  K.chart = function (o) {
    var cv = el('canvas', 'hx-chart'), w = o.w || 520, h = o.h || 180, dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = h * dpr; cv.style.width = '100%'; cv.style.maxWidth = w + 'px'; cv.style.aspectRatio = w + '/' + h;
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', o.label || 'chart');
    var c = cv.getContext('2d'); c.scale(dpr, dpr);
    var L = 34, R = 8, T = 10, B = 20, pw = w - L - R, ph = h - T - B, max = o.yMax || 1, n = 0;
    o.series.forEach(function (s) { n = Math.max(n, s.data.length); s.data.forEach(function (v) { if (v > max) max = v; }); });
    max = max > 4 ? Math.ceil(max / 5) * 5 : Math.max(1, Math.ceil(max * 10) / 10);
    c.font = '11px system-ui, sans-serif'; c.fillStyle = '#8aa0c8'; c.strokeStyle = '#26324d'; c.lineWidth = 1; c.textAlign = 'right';
    [0, 0.5, 1].forEach(function (f) { var y = T + ph * (1 - f); c.beginPath(); c.moveTo(L, y); c.lineTo(w - R, y); c.stroke(); c.fillText(String(U.round(max * f, 1)), L - 4, y + 4); });
    function X_(i) { return n < 2 ? L + pw / 2 : L + pw * i / (n - 1); } function Y_(v) { return T + ph * (1 - v / max); }
    o.series.forEach(function (s, si) {
      var col = s.color || ['#ffd23f', '#63d2e0', '#ff7a6b', '#9be37a'][si % 4];
      if (o.type === 'bar') {
        var bw = Math.max(2, pw / Math.max(1, n) / o.series.length * 0.8);
        s.data.forEach(function (v, i) { var x = L + pw * (i + 0.5) / n + (si - (o.series.length - 1) / 2) * bw; c.fillStyle = col; c.fillRect(x - bw / 2, Y_(v), bw, Y_(0) - Y_(v)); });
      } else {
        c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); s.data.forEach(function (v, i) { if (i) c.lineTo(X_(i), Y_(v)); else c.moveTo(X_(i), Y_(v)); }); c.stroke();
        c.fillStyle = col; s.data.forEach(function (v, i) { if (n < 40) { c.beginPath(); c.arc(X_(i), Y_(v), 2.5, 0, 6.3); c.fill(); } });
      }
    });
    if (o.labels) { c.fillStyle = '#8aa0c8'; c.textAlign = 'center'; var step = Math.ceil(o.labels.length / 8); o.labels.forEach(function (t, i) { if (i % step === 0) c.fillText(String(t), o.type === 'bar' ? L + pw * (i + 0.5) / n : X_(i), h - 5); }); }
    return cv;
  };

  /* announce text to screen readers through one polite live region */
  X.A11y = X.A11y || {};
  var live = null;
  X.A11y.announce = function (text) {
    if (!live) { live = el('div', 'hx-sr', null, { 'aria-live': 'polite', role: 'status' }); document.body.appendChild(live); }
    live.textContent = ''; setTimeout(function () { live.textContent = String(text); }, 30);
  };
})(window.FB);
