/* Keyboard map (US layout) and the script player. Commands follow documentation/file_formats/BadUsbScriptFormat.md */
(function (root) {
  'use strict';
  var MOD = { CTRL: 1, CONTROL: 1, SHIFT: 2, ALT: 4, GUI: 8, WINDOWS: 8 };
  var KEY = { ENTER: 40, ESC: 41, ESCAPE: 41, BACKSPACE: 42, TAB: 43, SPACE: 44, CAPSLOCK: 57, PRINTSCREEN: 70, SCROLLLOCK: 71,
    PAUSE: 72, BREAK: 72, INSERT: 73, HOME: 74, PAGEUP: 75, DELETE: 76, END: 77, PAGEDOWN: 78, RIGHT: 79, RIGHTARROW: 79,
    LEFT: 80, LEFTARROW: 80, DOWN: 81, DOWNARROW: 81, UP: 82, UPARROW: 82, NUMLOCK: 83, APP: 101, MENU: 101 };
  for (var i = 1; i <= 12; i++) KEY['F' + i] = 57 + i;
  var MEDIA = { POWER: 0x30, SLEEP: 0x32, HOME: 0x223, BACK: 0x224, FORWARD: 0x225, REFRESH: 0x227, SNAPSHOT: 0x65, PLAY: 0xB0, PAUSE: 0xB1,
    PLAY_PAUSE: 0xCD, NEXT_TRACK: 0xB5, PREV_TRACK: 0xB6, STOP: 0xB7, EJECT: 0xB8, MUTE: 0xE2, VOLUME_UP: 0xE9, VOLUME_DOWN: 0xEA,
    BRIGHT_UP: 0x6F, BRIGHT_DOWN: 0x70 };
  var CLICK = { LEFTCLICK: 1, LEFT_CLICK: 1, RIGHTCLICK: 2, RIGHT_CLICK: 2, MIDDLECLICK: 4, MIDDLE_CLICK: 4, WHEELCLICK: 4, WHEEL_CLICK: 4 };
  var CH = { ' ': [44, 0], '\n': [40, 0], '\t': [43, 0] };
  'abcdefghijklmnopqrstuvwxyz'.split('').forEach(function (c, n) { CH[c] = [4 + n, 0]; CH[c.toUpperCase()] = [4 + n, 2]; });
  '1234567890'.split('').forEach(function (c, n) { CH[c] = [30 + n, 0]; CH['!@#$%^&*()'.charAt(n)] = [30 + n, 2]; });
  [['-_', 45], ['=+', 46], ['[{', 47], [']}', 48], ['\\|', 49], [';:', 51], ["'\"", 52], ['`~', 53], [',<', 54], ['.>', 55], ['/?', 56]]
    .forEach(function (p) { CH[p[0].charAt(0)] = [p[1], 0]; CH[p[0].charAt(1)] = [p[1], 2]; });

  function h(n) { return ('0' + (n & 255).toString(16)).slice(-2).toUpperCase(); }
  function kb(mod, keys) { var s = h(mod) + '00'; for (var i = 0; i < 6; i++) s += h(keys && keys[i] || 0); return s; }
  function mouse(b, x, y, w) { function c(v) { return h(Math.max(-127, Math.min(127, Math.round(v || 0)))); } return h(b) + c(x) + c(y) + c(w); }
  function media(u) { return h(u) + h(u >> 8); }

  function combo(line) { // CTRL-ALT DELETE, GUI r, F5
    var mod = 0, key = 0, w = line.trim().split(/[\s]+/), parts = [];
    w.forEach(function (x) { // a hyphen joins modifiers but can also be the key itself
      if (x.length > 1 && x.indexOf('-') > 0) x.split('-').forEach(function (y) { if (y) parts.push(y); }); else parts.push(x);
    });
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (MOD[p] !== undefined) mod |= MOD[p];
      else if (key) return null;
      else if (KEY[p]) key = KEY[p];
      else if (p.length === 1 && CH[p]) { key = CH[p][0]; if (!/[A-Z]/.test(p)) mod |= CH[p][1]; }
      else return null;
    }
    return mod || key ? [mod, key] : null;
  }

  /* Turns a script into steps: {r, h} is a report, {d} a pause. */
  function compile(text) {
    var steps = [], errors = [], skipped = 0, gap = 0, strGap = 0, once = 0, held = [], heldMod = 0, prev = null;
    function press(mod, key) {
      steps.push({ r: 1, h: kb(heldMod | mod, held.concat(key ? [key] : [])) }, { d: 8 });
      steps.push({ r: 1, h: kb(heldMod, held) }, { d: 8 });
    }
    function type(s) {
      var g = once || strGap; once = 0;
      Array.from(s).forEach(function (c) { var k = CH[c]; if (!k) { skipped++; return; } press(k[1], k[0]); if (g) steps.push({ d: g }); });
    }
    function num(v, line) { var n = parseInt(v, 10); if (!(n >= 0 && n <= 3600000)) { errors.push('Line ' + line + ': invalid number'); return 0; } return n; }
    text.split(/\r?\n/).forEach(function (raw, i) {
      var l = raw.replace(/^[ \t]+/, ''), n = i + 1;
      if (!l.trim()) return;
      var sp = l.search(/[ \t]/), cmd = sp < 0 ? l : l.slice(0, sp), arg = sp < 0 ? '' : l.slice(sp + 1);
      function run() {
        if (cmd === 'DELAY') steps.push({ d: num(arg, n) });
        else if (cmd === 'STRING') type(arg);
        else if (cmd === 'STRINGLN') { type(arg); press(0, 40); }
        else if (cmd === 'MEDIA') {
          var u = MEDIA[arg.trim()]; if (!u) { errors.push('Line ' + n + ': unknown key ' + arg); return; }
          steps.push({ r: 3, h: media(u) }, { d: 20 }, { r: 3, h: media(0) }, { d: 20 });
        } else if ((cmd === 'HOLD' || cmd === 'RELEASE') && CLICK[arg.trim()]) steps.push({ r: 2, h: mouse(cmd === 'HOLD' ? CLICK[arg.trim()] : 0) }, { d: 8 });
        else if (cmd === 'HOLD' || cmd === 'RELEASE') {
          var c = combo(arg); if (!c) { errors.push('Line ' + n + ': unknown key ' + arg); return; }
          if (cmd === 'HOLD') { heldMod |= c[0]; if (c[1] && held.indexOf(c[1]) < 0) held.push(c[1]); if (held.length > 5) errors.push('Line ' + n + ': up to 5 held keys'); }
          else { heldMod &= ~c[0]; held = held.filter(function (k) { return k !== c[1]; }); }
          steps.push({ r: 1, h: kb(heldMod, held) }, { d: 8 });
        } else if (cmd === 'ALTCHAR' || cmd === 'ALTSTRING' || cmd === 'ALTCODE') {
          (cmd === 'ALTCHAR' ? [arg.trim()] : Array.from(arg).map(function (c) { return String(c.charCodeAt(0)); })).forEach(function (code) {
            if (!/^\d{1,4}$/.test(code)) { errors.push('Line ' + n + ': invalid code'); return; }
            steps.push({ r: 1, h: kb(4) }, { d: 8 });
            code.split('').forEach(function (g) { steps.push({ r: 1, h: kb(4, [g === '0' ? 98 : 88 + +g]) }, { d: 8 }, { r: 1, h: kb(4) }, { d: 8 }); });
            steps.push({ r: 1, h: kb(heldMod, held) }, { d: 8 });
          });
        } else if (cmd === 'SYSRQ') {
          var q = CH[arg.trim()]; if (!q) { errors.push('Line ' + n + ': invalid key'); return; }
          steps.push({ r: 1, h: kb(4, [70]) }, { d: 8 }, { r: 1, h: kb(4, [70, q[0]]) }, { d: 8 }, { r: 1, h: kb(heldMod, held) }, { d: 8 });
        } else if (CLICK[cmd]) steps.push({ r: 2, h: mouse(CLICK[cmd]) }, { d: 20 }, { r: 2, h: mouse(0) }, { d: 8 });
        else if (cmd === 'MOUSEMOVE' || cmd === 'MOUSE_MOVE' || cmd === 'MOUSESCROLL' || cmd === 'MOUSE_SCROLL') {
          var m = arg.trim().split(/\s+/).map(Number), scroll = /SCROLL/.test(cmd);
          if (m.length !== (scroll ? 1 : 2) || m.some(function (v) { return !(Math.abs(v) <= 127); })) { errors.push('Line ' + n + ': values from -127 to 127'); return; }
          steps.push({ r: 2, h: scroll ? mouse(0, 0, 0, m[0]) : mouse(0, m[0], m[1]) }, { d: 8 });
        } else { var k = combo(l); if (!k) errors.push('Line ' + n + ': not supported “' + cmd + '”'); else press(k[0], k[1]); }
      }
      if (cmd === 'REM' || cmd === 'ID' || cmd === 'BT_ID' || cmd === 'BLE_ID') return;
      if (cmd === 'DEFAULT_DELAY' || cmd === 'DEFAULTDELAY') { gap = num(arg, n); return; }
      if (cmd === 'STRING_DELAY' || cmd === 'STRINGDELAY') { once = num(arg, n); return; }
      if (cmd === 'DEFAULT_STRING_DELAY' || cmd === 'DEFAULTSTRINGDELAY') { strGap = num(arg, n); return; }
      if (cmd === 'REPEAT') {
        var t = num(arg, n); if (!prev) return;
        if (t > 1000) { errors.push('Line ' + n + ': up to 1000 repeats'); return; }
        while (t--) { prev(); if (gap) steps.push({ d: gap }); }
        return;
      }
      run(); prev = run; if (gap) steps.push({ d: gap });
    });
    steps.push({ r: 1, h: kb(0) }, { r: 2, h: mouse(0) });
    return { steps: steps, errors: errors, skipped: skipped };
  }
  var api = { MOD: MOD, KEY: KEY, MEDIA: MEDIA, CH: CH, kb: kb, mouse: mouse, media: media, combo: combo, compile: compile };
  root.Keys = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
