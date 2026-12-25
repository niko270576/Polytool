/* .rfid and .ibtn key files (documentation/file_formats of the Flipper Zero Firmware). Read/save only. */
(function (root) {
  'use strict';
  function hx(h) { return h.match(/../g).join(' '); }
  var RfidFile = {
    build: function (h) { return 'Filetype: Flipper RFID key\nVersion: 1\nKey type: EM4100\nData: ' + hx(h) + '\n'; },
    parse: function (t) { var m = /Data:\s*([0-9A-Fa-f ]+)/.exec(t); if (!/Flipper RFID key/.test(t) || !m) throw new Error('This is not a Flipper .rfid file.'); return m[1].replace(/\s+/g, '').toUpperCase(); }
  };
  var IbtnFile = {
    build: function (h) { return 'Filetype: Flipper iButton key\nVersion: 2\nProtocol: DS1990\nRom Data: ' + hx(h) + '\n'; },
    parse: function (t) { var m = /Rom Data:\s*([0-9A-Fa-f ]+)/.exec(t); if (!/Flipper iButton key/.test(t) || !m) throw new Error('This is not a Flipper .ibtn file.'); return m[1].replace(/\s+/g, '').toUpperCase(); }
  };
  root.RfidFile = RfidFile; root.IbtnFile = IbtnFile;
  if (typeof module !== 'undefined') module.exports = { RfidFile: RfidFile, IbtnFile: IbtnFile };
})(typeof window !== 'undefined' ? window : globalThis);
