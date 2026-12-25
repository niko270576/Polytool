/* Builds and reads .nfc files, version 4 (documentation/file_formats/NfcFileFormats.md). */
(function (root) {
  'use strict';
  function kind(t) {
    if (t.ultralight) return t.ultralight.type || 'Ultralight / NTAG';
    if (t.classic) return 'Mifare Classic ' + ({ 320: 'Mini', 1024: '1K', 2048: '2K', 4096: '4K' }[t.classic.size] || '');
    if (t.techs.indexOf('IsoDep') >= 0) return t.appData ? 'ISO 14443-4B' : 'ISO 14443-4A';
    if (t.techs.indexOf('NfcV') >= 0) return 'ISO 15693';
    if (t.techs.indexOf('NfcF') >= 0) return 'FeliCa';
    if (t.techs.indexOf('NfcB') >= 0) return 'ISO 14443-3B';
    if (t.sak && (parseInt(t.sak, 16) & 8)) return 'Mifare Classic (this phone cannot read it)';
    return 'ISO 14443-3A';
  }
  function build(t) {
    function head(type) { return 'Filetype: Flipper NFC device\nVersion: 4\nDevice type: ' + type + '\nUID: ' + t.uid + '\n'; }
    var len = t.uid.split(' ').length;
    if (!t.atqa) {
      if (t.appData && len === 4 && t.protInfo && t.protInfo.split(' ').length === 3)
        return head('ISO14443-3B') + 'Application data: ' + t.appData + '\nProtocol info: ' + t.protInfo + '\n';
      return null;
    }
    var a = 'ATQA: ' + t.atqa + '\nSAK: ' + t.sak + '\n', u = t.ultralight, c = t.classic;
    if (u && u.type) {
      var read = 0; while (read < u.pages.length && u.pages[read]) read++;
      var z = function (n) { return new Array(n + 1).join('00 ').trim(); };
      var s = head('NTAG/Ultralight') + a + 'Data format version: 2\nNTAG/Ultralight type: ' + u.type + '\nSignature: ' + (u.signature || z(32)) +
        '\nMifare version: ' + (u.version || z(8)) + '\n';
      for (var i = 0; i < 3; i++) s += 'Counter ' + i + ': ' + (u.counters ? u.counters[i] : 0) + '\nTearing ' + i + ': ' + (u.tearing ? u.tearing[i] : '00') + '\n';
      s += 'Pages total: ' + u.pages.length + '\nPages read: ' + read + '\n';
      return s + u.pages.map(function (p, n) { return 'Page ' + n + ': ' + (p || '00 00 00 00') + '\n'; }).join('') + 'Failed authentication attempts: 0\n';
    }
    var type = c && { 320: 'MINI', 1024: '1K', 4096: '4K' }[c.size];
    if (type) return head('Mifare Classic') + a + 'Mifare Classic type: ' + type + '\nData format version: 2\n' +
      c.blocks.map(function (b, n) { return 'Block ' + n + ': ' + (b || new Array(17).join('?? ').trim()) + '\n'; }).join('');
    return head('ISO14443-3A') + a; // enough for type and UID; the phone does not expose the full ATS
  }
  function parse(text) {
    var o = {}; if (!/^\uFEFF?Filetype: Flipper NFC device/.test(text)) throw new Error('This is not a Flipper .nfc file.');
    var rows = [];
    text.split(/\r?\n/).forEach(function (l) {
      if (!l || l.charAt(0) === '#') return; var i = l.indexOf(':'); if (i < 0) return;
      var k = l.slice(0, i).trim(), v = l.slice(i + 1).trim(); o[k] = v;
      if (/^(Page|Block) \d+$/.test(k)) rows.push([k.replace(/\D+/, ''), v]);
    });
    return { type: o['NTAG/Ultralight type'] || (o['Mifare Classic type'] ? 'Mifare Classic ' + o['Mifare Classic type'] : o['Device type']), uid: o.UID, atqa: o.ATQA, sak: o.SAK, rows: rows };
  }
  var api = { kind: kind, build: build, parse: parse };
  root.NfcFile = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
