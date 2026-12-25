/* Infrared engine. Ported on 24 Dec 2026 from C (lib/infrared/encoder_decoder, Flipper Zero Firmware, GPL-3.0). */
(function (root) {
  'use strict';
  function T(pm, ps, m1, s1, m0, s0, silence) { return { pm: pm, ps: ps, m1: m1, s1: s1, m0: m0, s0: s0, silence: silence }; }
  var NEC = T(9000, 4500, 560, 1690, 560, 560, 110000);
  var SAM = T(4500, 4500, 550, 1650, 550, 550, 145000);
  var SIRC = T(2400, 600, 1200, 600, 600, 600, 10000);
  var KAS = T(3456, 1728, 432, 1296, 432, 432, 130000);
  var RCA = T(4000, 4000, 500, 2000, 500, 1000, 8000);
  var PIO = T(8500, 4225, 500, 1500, 500, 500, 26000);
  // a, c: number of address and command bits; f: carrier; n: least number of frames per press
  var P = {
    NEC: { a: 8, c: 8, f: 38000, n: 1 }, NECext: { a: 16, c: 16, f: 38000, n: 1 },
    NEC42: { a: 13, c: 8, f: 38000, n: 1 }, NEC42ext: { a: 26, c: 16, f: 38000, n: 1 },
    Samsung32: { a: 8, c: 8, f: 38000, n: 1 }, RC6: { a: 8, c: 8, f: 36000, n: 1 },
    RC5: { a: 5, c: 6, f: 36000, n: 1 }, RC5X: { a: 5, c: 7, f: 36000, n: 1 },
    SIRC: { a: 5, c: 7, f: 40000, n: 3 }, SIRC15: { a: 8, c: 7, f: 40000, n: 3 }, SIRC20: { a: 13, c: 7, f: 40000, n: 3 },
    Kaseikyo: { a: 26, c: 10, f: 38000, n: 1 }, RCA: { a: 4, c: 8, f: 38000, n: 1 }, Pioneer: { a: 8, c: 8, f: 40000, n: 2 }
  };
  function lsb(out, v, n) { for (var i = 0; i < n; i++) out.push((v >>> i) & 1); }
  function msb(out, v, n) { for (var i = n - 1; i >= 0; i--) out.push((v >>> i) & 1); }

  // Timeline builder that joins neighbours of the same level and never starts with a space.
  function Line() { this.d = []; }
  Line.prototype.add = function (level, us) {
    var len = this.d.length;
    if (!len && !level) return;
    if (len && ((len % 2 === 1) === !!level)) this.d[len - 1] += us; else this.d.push(us);
  };
  Line.prototype.frame = function (t, bits, stop) {
    var sum = t.pm + t.ps, self = this;
    this.add(1, t.pm); this.add(0, t.ps);
    bits.forEach(function (b, i) {
      var m = b ? t.m1 : t.m0, s = b ? t.s1 : t.s0;
      self.add(1, m); sum += m;
      if (stop || i < bits.length - 1) { self.add(0, s); sum += s; }
    });
    if (stop) { this.add(1, t.m0); sum += t.m0; }
    return sum;
  };

  function encode(sig, times, toggle) {
    var p = sig.protocol, spec = P[p], a = sig.address >>> 0, c = sig.command >>> 0;
    if (!spec) throw new Error('Unknown protocol: ' + p);
    var n = Math.max(spec.n, times || 1), L = new Line(), b = [], i, k, sum;
    if (p.slice(0, 3) === 'NEC') {
      if (p === 'NEC') { lsb(b, a, 8); lsb(b, ~a, 8); lsb(b, c, 8); lsb(b, ~c, 8); }
      else if (p === 'NECext') { lsb(b, a, 16); lsb(b, c, 16); }
      else if (p === 'NEC42') { lsb(b, a, 13); lsb(b, ~a, 13); lsb(b, c, 8); lsb(b, ~c, 8); }
      else { lsb(b, a, 26); lsb(b, c, 16); }
      sum = L.frame(NEC, b, true);
      for (i = 1; i < n; i++) {
        L.add(0, i === 1 ? 110000 - sum : 110000 - 9000 - 2250 - 560);
        L.add(1, 9000); L.add(0, 2250); L.add(1, 560);
      }
    } else if (p === 'Samsung32') {
      lsb(b, a, 8); lsb(b, a, 8); lsb(b, c, 8); lsb(b, ~c, 8);
      L.frame(SAM, b, true);
      for (i = 1; i < n; i++) {
        L.add(0, i === 1 ? 46000 : 97000);
        L.add(1, 4500); L.add(0, 4500); L.add(1, 550); L.add(0, 1650); L.add(1, 550);
      }
    } else if (p.slice(0, 4) === 'SIRC') {
      lsb(b, c, 7); lsb(b, a, spec.a);
      for (i = 0; i < n; i++) { if (i) L.add(0, 45000 - sum); sum = L.frame(SIRC, b, false); }
    } else if (p === 'RC5' || p === 'RC5X') {
      b.push(1, p === 'RC5' ? 1 : 0, toggle ? 1 : 0); msb(b, a, 5); msb(b, c, 6);
      for (i = 0; i < n; i++) {
        L.add(0, 27000);
        for (k = 0; k < b.length; k++) { L.add(b[k] ? 0 : 1, 888); if (b[k] || k < b.length - 1) L.add(b[k] ? 1 : 0, 888); }
      }
    } else if (p === 'RC6') {
      b.push(1, 0, 0, 0, toggle ? 1 : 0); msb(b, a, 8); msb(b, c, 8);
      for (i = 0; i < n; i++) {
        L.add(0, 27000); L.add(1, 2666); L.add(0, 889);
        for (k = 0; k < b.length; k++) {
          var u = k === 4 ? 888 : 444;
          L.add(b[k], u); if (!b[k] || k < b.length - 1) L.add(!b[k], u);
        }
      }
    } else {
      var t = KAS, stop = true;
      if (p === 'Kaseikyo') {
        var id = (a >>> 24) & 3, v = (a >>> 8) & 0xffff, d = [v & 255, v >>> 8], x = d[0] ^ d[1];
        x = (x & 15) ^ (x >>> 4);
        d[2] = (x & 15) | (((a >>> 4) & 15) << 4); d[3] = (a & 15) | ((c & 15) << 4);
        d[4] = (id << 6) | ((c & 0xffff) >>> 4 & 255); d[4] &= 255; d[5] = d[2] ^ d[3] ^ d[4];
        d.forEach(function (y) { lsb(b, y, 8); });
      } else if (p === 'RCA') { t = RCA; lsb(b, a, 4); lsb(b, c, 8); lsb(b, ~a, 4); lsb(b, ~c, 8); }
      else { t = PIO; stop = false; lsb(b, a, 8); lsb(b, ~a, 8); lsb(b, c, 8); lsb(b, ~c, 8); b.push(0); }
      for (i = 0; i < n; i++) { if (i) L.add(0, t.silence + (p === 'Pioneer' ? t.s0 : 0)); L.frame(t, b, stop); }
    }
    if (L.d.length % 2 === 0) L.d.pop(); // end on a mark
    return { f: spec.f, d: L.d };
  }

  function toWave(sig, times, toggle) {
    if (sig.type === 'raw') return { f: sig.frequency, d: sig.data.length % 2 ? sig.data : sig.data.slice(0, -1) };
    return encode(sig, times, toggle);
  }

  function hexLE(s) {
    var b = s.trim().split(/\s+/).map(function (x) { return parseInt(x, 16); });
    if (!b.length || b.length > 4 || b.some(function (x) { return !(x >= 0 && x <= 255); })) return null;
    return b.reduce(function (n, x, i) { return n + x * Math.pow(256, i); }, 0);
  }
  function toHexLE(v) {
    var o = [];
    for (var i = 0; i < 4; i++) o.push(('0' + ((v >>> (8 * i)) & 255).toString(16)).slice(-2).toUpperCase());
    return o.join(' ');
  }

  function parse(text) {
    var lines = text.replace(/^\uFEFF/, '').split(/\r?\n/), out = [], cur = null, bad = 0, head = false;
    function flush() {
      if (!cur) return;
      var s = null, u = cur;
      if (u.type === 'parsed' && P[u.protocol] && u.address && u.command) {
        var a = hexLE(u.address), c = hexLE(u.command);
        if (a !== null && c !== null) s = { name: u.name, type: 'parsed', protocol: u.protocol, address: a, command: c };
      } else if (u.type === 'raw' && u.data) {
        var d = u.data.trim().split(/\s+/).map(Number), f = Number(u.frequency);
        if (d.length <= 1024 && f >= 10000 && f <= 100000 && d.every(function (x) { return x > 0 && Math.floor(x) === x; }))
          s = { name: u.name, type: 'raw', frequency: f, duty: u.duty_cycle || '0.330000', data: d };
      }
      if (s) out.push(s); else bad++;
      cur = null;
    }
    lines.forEach(function (l) {
      if (!l || l.charAt(0) === '#') return;
      var i = l.indexOf(':'); if (i < 0) return;
      var k = l.slice(0, i).trim(), v = l.slice(i + 1).trim();
      if (k === 'Filetype') { head = /^IR (signals|library) file$/.test(v); return; }
      if (k === 'name') { flush(); cur = { name: v }; } else if (cur) cur[k] = v;
    });
    flush();
    if (!head) throw new Error('This is not a Flipper .ir file.');
    return { signals: out, skipped: bad };
  }
  function serialize(signals) {
    return 'Filetype: IR signals file\nVersion: 1\n' + signals.map(function (s) {
      var h = '#\nname: ' + s.name + '\ntype: ' + s.type + '\n';
      return s.type === 'raw'
        ? h + 'frequency: ' + s.frequency + '\nduty_cycle: ' + s.duty + '\ndata: ' + s.data.join(' ') + '\n'
        : h + 'protocol: ' + s.protocol + '\naddress: ' + toHexLE(s.address) + '\ncommand: ' + toHexLE(s.command) + '\n';
    }).join('');
  }
  var api = { protocols: P, encode: encode, toWave: toWave, parse: parse, serialize: serialize, hexLE: hexLE, toHexLE: toHexLE };
  root.IR = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
