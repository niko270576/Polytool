/* Reads and writes .sub key files for fixed 24 bit codes (documentation/file_formats/SubGhzFileFormats.md). */
(function (root) {
  'use strict';
  var FREQ = [433920, 868350]; // kHz, the same list as in esp32/polytool_radio/radio_core.h
  function build(s) {
    return 'Filetype: Flipper SubGhz Key File\nVersion: 1\nFrequency: ' + s.khz * 1000 + '\nPreset: FuriHalSubGhzPresetOok650Async\nProtocol: Princeton\nBit: 24\nKey: 00 00 00 00 00 ' +
      s.key.match(/../g).join(' ') + '\nTE: ' + s.te + '\nGuard_time: ' + s.guard + '\n';
  }
  function parse(text) {
    var o = {}; text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach(function (l) { var i = l.indexOf(':'); if (i > 0 && l.charAt(0) !== '#') o[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
    if (!/^Flipper SubGhz/.test(o.Filetype || '')) throw new Error('This is not a Flipper .sub file.');
    if (o.Protocol !== 'Princeton' || o.Bit !== '24') throw new Error('Only fixed 24 bit codes (Princeton) are supported.');
    var b = (o.Key || '').split(/\s+/), khz = Math.round(+o.Frequency / 1000), te = +o.TE, g = +(o.Guard_time || 30);
    if (FREQ.indexOf(khz) < 0) throw new Error('Only 433.92 and 868.35 MHz are supported.');
    if (b.length !== 8 || b.some(function (x) { return !/^[0-9a-f]{2}$/i.test(x); }) || !(te >= 100 && te <= 700)) throw new Error('The file is damaged.');
    var key = b.slice(5).join('').toUpperCase(); if (key === '000000') throw new Error('The file is damaged.');
    return { khz: khz, key: key, te: Math.round(te), guard: g >= 15 && g <= 72 ? Math.round(g) : 30 };
  }
  function command(s, times) { return 'TX ' + [s.khz, s.key, s.te, s.guard, times || 8].join(' '); }
  function signal(line) { var m = /^SIG (\d+) ([0-9A-F]{6}) (\d+) (\d+)$/.exec(line); return m && { khz: +m[1], key: m[2], te: +m[3], guard: +m[4] }; }
  var api = { FREQ: FREQ, build: build, parse: parse, command: command, signal: signal };
  root.SubFile = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
