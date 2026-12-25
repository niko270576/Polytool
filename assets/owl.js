/* The app's own mascot: a pixel owl. Left half only, mirrored when drawn. '#' is lit. */
(function (root) {
  'use strict';
  var BODY = ['..##......', '..####....', '..########', '.#########', '.##....###', '.#......##', '.#......##', '.#......#.', '.#......#.', '.##....##.',
    '.#########', '##########', '##.#######', '##.##.##.#', '##.#######', '##.#.##.##', '.#.#######', '...#######', '....##.###', '...##.##..'];
  var WING = { 11: '.#########', 12: '#.########', 13: '#.###.##.#', 14: '#.########', 15: '...#.##.##', 16: '...#######' };
  /* pose: { eyes: 'open' | 'shut' | 'happy', look: -1..1, wing: bool } -> 20 rows of 20 booleans */
  function frame(p) {
    return BODY.map(function (r, y) {
      var h = (p.wing && WING[y] || r).split('').map(function (c) { return c === '#'; }), row = h.concat(h.slice().reverse());
      [3, 13].forEach(function (x0) { // each eye is a dark hole, x0..x0+3 with a two pixel pupil in the middle
        for (var x = x0; x < x0 + 4; x++) {
          if (p.eyes === 'open') { if ((y === 6 || y === 7) && x >= x0 + 1 + (p.look || 0) && x <= x0 + 2 + (p.look || 0)) row[x] = true; }
          else if (y >= 4 && y <= 9) row[x] = p.eyes === 'shut' ? y !== 7 : !((y === 6 && (x === x0 + 1 || x === x0 + 2)) || (y === 7 && (x === x0 || x === x0 + 3)));
        }
        if (p.eyes !== 'open' && y >= 5 && y <= 8) row[x0 - 1] = row[x0 + 4] = true;
      });
      return row;
    });
  }
  function paint(c, p, zz) {
    var x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.fillStyle = '#C3D66E';
    frame(p).forEach(function (r, y) { r.forEach(function (on, i) { if (on) x.fillRect((i + 1) * 4, (y + 1) * 4, 4, 4); }); });
    x.fillRect(0, 84, 104, 4); x.fillRect(12, 88, 20, 4); // branch
    if (zz) ['111', '001', '010', '100', '111'].forEach(function (r, y) { r.split('').forEach(function (b, i) { if (b === '1') x.fillRect(92 + i * 4, (y + 3 - zz) * 4, 4, 4); }); });
  }
  // Props drawn beside the owl, in 4px cells. Each returns the lit cells for frame n.
  function box(x, y, w, h) { var o = [], i; for (i = 0; i < w; i++) o.push([x + i, y], [x + i, y + h - 1]); for (i = 1; i < h - 1; i++) o.push([x, y + i], [x + w - 1, y + i]); return o; }
  function arcs(x, y, n, dir) { // three growing waves, one after another
    var o = [], k, r, i; for (k = 0; k < n % 4; k++) { r = 2 + k * 3; for (i = -r; i <= r; i++) o.push([x + dir * (r - Math.max(0, Math.abs(i) - Math.ceil(r / 2))), y + i]); } return o;
  }
  var PROP = {
    ir: function (n) { return box(24, 9, 5, 11).concat([[26, 12], [26, 14], [25, 16], [27, 16]], arcs(29, 9, n, 1).filter(function (c) { return c[1] >= 1 && c[1] < 20; })); },
    nfc: function (n) { var d = [0, 1, 2, 1][n % 4]; return box(36 - d, 6, 8, 13).concat([[39 - d, 9], [40 - d, 9], [39 - d, 10], [40 - d, 10]], arcs(23, 12, n, 1).filter(function (c) { return c[0] < 32; })); },
    tag: function (n) { return box(27, 5, 9, 15).concat([[31, 17]], arcs(36, 12, n, 1).filter(function (c) { return c[0] < 46; })); },
    type: function (n) { var o = box(24, 12, 21, 8), k = (n * 5) % 14; for (var i = 0; i < 14; i++) { var x = 26 + (i % 7) * 2.5 | 0, y = 14 + (i / 7 | 0) * 2; if (i !== k) o.push([x, y]); } for (i = 0; i < n % 8; i++) o.push([26 + i * 2, 9]); return o; },
    link: function (n) { var o = box(30, 7, 14, 9).concat([[35, 16], [36, 16], [37, 16], [38, 16], [33, 18], [34, 18], [35, 18], [36, 18], [37, 18], [38, 18], [39, 18], [40, 18]]); for (var i = 0; i <= n % 3; i++) o.push([23 + i * 2, 11]); return o; },
    radio: function (n) { return box(24, 12, 13, 8).concat([[27, 15], [28, 15], [27, 16], [28, 16], [31, 17], [33, 17], [34, 11], [34, 10], [34, 9], [34, 8], [34, 7], [34, 6]], arcs(35, 7, n, 1).filter(function (c) { return c[1] >= 0 && c[0] < 46; })); },
    ok: function (n) { var o = []; [[0, 4], [1, 5], [2, 6], [3, 7], [4, 6], [5, 5], [6, 4], [7, 3], [8, 2], [9, 1]].slice(0, 2 + n * 3).forEach(function (c) { o.push([28 + c[0], 5 + c[1]], [28 + c[0], 6 + c[1]], [28 + c[0], 7 + c[1]]); }); return o; },
    err: function (n) { var o = [], i; if (n % 2 && n < 6) return o; for (i = 0; i < 9; i++) o.push([29 + i, 6 + i], [30 + i, 6 + i], [38 - i, 6 + i], [37 - i, 6 + i]); return o; }
  };
  function scene(c, kind, still) { // returns { set, stop }
    var n = 0, tm; c.width = 188; c.height = 92;
    function tick() {
      var p = { eyes: 'open', look: 1 };
      if (kind === 'ok') { p.eyes = 'happy'; p.wing = n < 6 && n % 2 === 0; } else if (kind === 'err') p.eyes = n < 4 ? 'shut' : 'open'; else if (n % 19 === 7) p.eyes = 'shut';
      paint(c, p, 0); var x = c.getContext('2d'); x.fillRect(104, 84, 84, 4);
      PROP[kind](still ? kind === 'err' ? 0 : 3 : n).forEach(function (q) { x.fillRect(q[0] * 4, (q[1] + 1) * 4, 4, 4); }); n++;
      if (!still) tm = setTimeout(tick, 240);
    }
    tick();
    return { set: function (k) { if (k === kind) return; clearTimeout(tm); kind = k; n = 0; tick(); }, stop: function () { clearTimeout(tm); } };
  }
  function greeting(h) { return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : h < 23 ? 'Good evening' : 'Good night'; }
  function start(c, still) { // returns { stop, poke }
    var n = 0, happy = 0, awake = 0, tm;
    function tick() {
      var h = new Date().getHours(), sleep = (h >= 23 || h < 7) && awake <= 0, k = n % 24, p = { eyes: 'open', look: 0 };
      if (awake > 0) awake--;
      if (happy > 0) { p.eyes = 'happy'; p.wing = happy % 2 === 1; happy--; }
      else if (sleep) p.eyes = 'shut';
      else if (k === 5 || k === 17) p.eyes = 'shut';
      else if (k >= 8 && k <= 11) p.look = -1;
      else if (k >= 19 && k <= 21) p.look = 1;
      paint(c, p, sleep ? 1 + (n >> 1) % 2 : 0); n++;
      if (!still) tm = setTimeout(tick, 260);
    }
    tick();
    return { stop: function () { clearTimeout(tm); }, poke: function () { clearTimeout(tm); happy = still ? 1 : 6; awake = 40; tick(); } };
  }
  var api = { scene: scene, frame: frame, start: start, greeting: greeting };
  root.Owl = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
