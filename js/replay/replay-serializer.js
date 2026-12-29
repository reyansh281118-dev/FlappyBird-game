/*
 * replay-serializer.js - the replay file format.
 *   .fbreplay       gzip-compressed JSON (compact)
 *   .fbreplay.json  the same JSON, readable
 * The "crc" field is a checksum over everything else: it catches damaged files, it does not prove who made them.
 */
(function (FB) {
  'use strict';
  var R = FB.Replay;
  var MAX_FILE = 20 * 1024 * 1024, MAX_TEXT = 60 * 1024 * 1024;

  function toText(rec) {
    var body = Object.assign({}, rec); delete body.crc;
    var text = JSON.stringify(body);
    return text.slice(0, -1) + ',"crc":"' + R.hash(text) + '"}';
  }
  var canGzip = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

  function pipeThrough(bytes, stream, limit) {
    var reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = [], size = 0;
    function read() {
      return reader.read().then(function (r) {
        if (r.done) return new Blob(parts).arrayBuffer();
        size += r.value.length;
        if (limit && size > limit) { reader.cancel(); throw new Error('The file unpacks to more than is allowed'); }
        parts.push(r.value); return read();
      });
    }
    return read();
  }

  /* -> Promise<Uint8Array> (gzip when the browser can, plain UTF-8 otherwise) */
  function pack(rec) {
    var bytes = new TextEncoder().encode(toText(rec));
    if (!canGzip) return Promise.resolve(bytes);
    return pipeThrough(bytes, new CompressionStream('gzip')).then(function (b) { return new Uint8Array(b); });
  }

  /* -> Promise<parsed object>, rejects with a readable message */
  function unpack(data) {
    var bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    if (bytes.length > MAX_FILE) return Promise.reject(new Error('The file is too large for a replay'));
    var gz = bytes[0] === 0x1f && bytes[1] === 0x8b;
    if (gz && !canGzip) return Promise.reject(new Error('This browser cannot open compressed replays. Export as JSON instead'));
    var p = gz ? pipeThrough(bytes, new DecompressionStream('gzip'), MAX_TEXT).then(function (b) { return new Uint8Array(b); }, function (e) { throw new Error(/allowed/.test(e && e.message) ? e.message : 'The file is damaged (it cannot be unpacked)'); }) : Promise.resolve(bytes);
    return p.then(function (u) {
      var text = new TextDecoder().decode(u), obj;
      try { obj = JSON.parse(text); } catch (e) { throw new Error('This is not a replay file, or it is cut off'); }
      if (!obj || obj.magic !== R.MAGIC) throw new Error('This is not a Flappy Bird replay file');
      var crc = obj.crc, body = Object.assign({}, obj); delete body.crc;
      if (crc !== R.hash(JSON.stringify(body))) throw new Error('The file is damaged (checksum does not match)');
      delete obj.crc;
      return obj;
    });
  }

  function fileName(rec, ext) {
    var d = new Date(rec.meta.at), pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return 'flappy-replay-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '-score' + rec.meta.score + ext;
  }

  R.Serializer = {
    toText: toText, pack: pack, unpack: unpack, canGzip: canGzip, fileName: fileName,
    /* -> Promise<{blob, name}> */
    exportFile: function (rec, compact) {
      if (compact && canGzip) return pack(rec).then(function (u) { return { blob: new Blob([u], { type: 'application/gzip' }), name: fileName(rec, '.fbreplay') }; });
      return Promise.resolve({ blob: new Blob([toText(rec)], { type: 'application/json' }), name: fileName(rec, '.fbreplay.json') });
    },
    /* short description for a share sheet or chat message. It does not put the replay online. */
    describe: function (rec) {
      var m = rec.meta;
      return 'Flappy Bird replay: ' + m.score + ' points in ' + m.modeName + (m.level ? ' (' + m.level + ')' : '') + ', ' + R.time(m.survival) + ', ' + new Date(m.at).toLocaleDateString() + '. Open the attached file with Replays > Import.';
    }
  };
})(window.FB);
