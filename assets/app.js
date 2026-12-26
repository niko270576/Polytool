(function () {
  'use strict';
  var N = window.Native, $ = function (id) { return document.getElementById(id); };
  var info = JSON.parse(N.info()), stack = [], wait = {}, seq = 0, leave = null, onEvt = {}, hid = { state: '', name: '' }, toggle = 0;

  /* ---------- small helpers ---------- */
  function el(tag, a) {
    var e = document.createElement(tag);
    for (var k in a || {}) {
      if (k === 'on') for (var v in a.on) e.addEventListener(v, a.on[v]);
      else if (k === 'text') e.textContent = a[k]; else if (k in e && k !== 'list') e[k] = a[k]; else e.setAttribute(k, a[k]);
    }
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) e.appendChild(arguments[i]);
    return e;
  }
  function key(text, fn, cls) { return el('button', { className: 'k ' + (cls || ''), text: text, type: 'button', on: { click: fn } }); }
  function row(t, s, fn) { return el('button', { className: 'k row', type: 'button', on: { click: fn } }, el('b', { text: t }), el('span', { text: s })); }
  // 12x12 bitmaps, one hex triplet per line
  var ICON = {
    ir: '000 0f0 108 264 492 060 0f0 0f0 0f0 0f0 0f0 0f0', gpio: '000 aaa 000 7fe 402 402 402 7fe 000 aaa 000 000', rfid: '000 7fe 402 5fa 402 5fa 402 7fe 000 240 240 000', ibtn: '000 0f0 318 618 618 618 618 318 0f0 000 000 000', sub: '000 924 492 924 000 060 060 060 0f0 0f0 1f8 000', nfc: '000 7c0 442 449 545 545 545 545 449 442 7c0 000',
    kbd: '000 000 fff 801 b6d 801 b6d 801 9f9 801 fff 000', apps: '000 000 eee aaa eee 000 000 eee aaa eee 000 000', txt: '000 fff 801 fff 801 a01 911 a01 87d 801 fff 000',
    snake: '000 7e0 7f0 030 030 3f0 7e0 600 600 7fb 3f3 000', dev: '0f8 108 1f8 108 168 108 168 108 168 108 1f8 0f8'
  };
  function icon(n) {
    var d = ''; ICON[n].split(' ').forEach(function (h, y) { var v = parseInt(h, 16); for (var x = 0; x < 12; x++) if (v >> (11 - x) & 1) d += 'M' + x + ' ' + y + 'h1v1h-1z'; });
    var b = el('div'); b.innerHTML = '<svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="' + d + '"/></svg>'; return b.firstChild;
  }
  function menu(i, t, s, fn) { return el('button', { className: 'k row menu', type: 'button', on: { click: fn } }, icon(i), el('div', {}, el('b', { text: t }), el('span', { text: s }))); }
  function grid(n, items) { var g = el('div', { className: 'g g' + n }); items.forEach(function (i) { g.appendChild(i); }); return g; }
  function put() { for (var i = 0; i < arguments.length; i++) if (arguments[i]) $('main').appendChild(arguments[i]); }
  function h2(t) { return el('h2', { text: t }); }
  function note(t, warn) { return el('p', { className: 'note' + (warn ? ' warn' : ''), text: t }); }
  function status(t) { $('status').textContent = t || ''; }
  var tt; function toast(t) { $('toast').textContent = t; $('toast').className = 'on'; clearTimeout(tt); tt = setTimeout(function () { $('toast').className = ''; }, 3200); }
  function facts(rows) { var d = el('dl'); rows.forEach(function (r) { if (r[1] !== undefined && r[1] !== '') { d.appendChild(el('dt', { text: r[0] })); d.appendChild(el('dd', { text: r[1] })); } }); return d; }
  function form(title, fields, ok, cb) {
    var f = el('form', {}, el('h3', { text: title })), inp = {};
    fields.forEach(function (x) {
      if (x.note) { f.appendChild(note(x.note)); return; }
      var e = x.options ? el('select') : el('input', { value: x.value || '', autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
      if (x.options) x.options.forEach(function (o) { e.appendChild(el('option', { text: o, value: o })); });
      if (x.options && x.value) e.value = x.value;
      f.appendChild(el('label', { text: x.label }, e)); inp[x.id] = e;
    });
    function close() { $('modal').hidden = true; $('modal').textContent = ''; }
    f.appendChild(grid(2, [key('Cancel', close), el('button', { className: 'k main', type: 'submit', text: ok })]));
    f.addEventListener('submit', function (e) { e.preventDefault(); var o = {}; for (var k in inp) o[k] = inp[k].value; if (cb(o) !== false) close(); });
    $('modal').textContent = ''; $('modal').appendChild(f); $('modal').hidden = false;
  }
  function count(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function cleanName(s) { return s.replace(/[\\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^\.+/, '').trim().slice(0, 60); }
  function freeName(dir, name, ext) {
    var all = JSON.parse(N.list(dir)), base = cleanName(name) || 'File', n = base, i = 2;
    while (all.indexOf(n + ext) >= 0) n = base + ' ' + i++;
    return n;
  }
  function names(dir, ext) { return JSON.parse(N.list(dir)).filter(function (f) { return f.slice(-ext.length) === ext; }).map(function (f) { return f.slice(0, -ext.length); }); }
  function write(p, t) { if (!N.writeFile(p, t)) { toast('Could not save. Check the free space on the phone.'); return false; } return true; }

  var STILL = window.matchMedia('(prefers-reduced-motion:reduce)').matches, owls = [];
  function mascot(box, kind) { // animated owl showing what is going on; stops by itself on leaving
    var c = el('canvas', { className: 'mascot', 'aria-hidden': 'true' }); box.appendChild(c); var o = Owl.scene(c, kind, STILL); owls.push(o); return o;
  }
  function restOwls() { owls.forEach(function (o) { o.stop(); }); owls = []; }

  /* ---------- navigation ---------- */
  function draw() {
    var s = stack[stack.length - 1];
    if (leave) { var l = leave; leave = null; l(); }
    restOwls();
    onEvt = {}; $('main').textContent = ''; $('main').scrollTop = 0; $('title').textContent = s.title; status(''); wave(null);
    $('back').style.display = stack.length > 1 ? '' : 'none'; s.fn(s.arg);
  }
  function go(title, fn, arg) { stack.push({ title: title, fn: fn, arg: arg }); draw(); }
  function back() { if (!$('modal').hidden) { $('modal').hidden = true; $('modal').textContent = ''; return true; } if (stack.length < 2) return false; stack.pop(); draw(); return true; }
  window.onBack = back; $('back').onclick = back;
  window.onNative = function (e) {
    if (e.t === 'ir') { var cb = wait[e.id]; delete wait[e.id]; if (cb) cb(e.err); return; }
    if (e.t === 'home') { if (!$('modal').hidden) back(); if (stack.length > 1) { stack.length = 1; draw(); } return; }
    if (e.t === 'toast') return toast(e.msg);
    if (e.t === 'resume') info = JSON.parse(N.info());
    if (e.t === 'hid') hid = { state: e.state, name: e.name };
    if (e.t === 'import') return imported(e);
    if (onEvt[e.t]) onEvt[e.t](e);
  };

  /* ---------- infrared ---------- */
  function wave(w) { // draws the timings that were really sent
    var c = $('wave'), r = window.devicePixelRatio || 1; c.style.display = w ? '' : 'none'; if (!w) return;
    c.width = c.clientWidth * r; c.height = c.clientHeight * r;
    var x = c.getContext('2d'), d = w.d.slice(0, 80), sum = d.reduce(function (a, b) { return a + Math.min(b, 9000); }, 0), at = 0, H = c.height;
    x.strokeStyle = '#0B0D0A'; x.lineWidth = 2 * r; x.beginPath(); x.moveTo(0, H - 2 * r);
    d.forEach(function (t, i) { var y = i % 2 ? H - 2 * r : 2 * r; x.lineTo(at, y); at += Math.min(t, 9000) / sum * c.width; x.lineTo(at, y); });
    x.stroke();
  }
  function describe(s) { return s.type === 'raw' ? 'RAW ' + s.frequency / 1000 + ' kHz' : s.protocol + ' ' + s.address.toString(16).toUpperCase() + ' / ' + s.command.toString(16).toUpperCase(); }
  function send(s, cb) {
    var w = IR.toWave(s, 1, toggle), id = ++seq, max = 1900000, sum = 0, n = 0;
    while (n < w.d.length && sum + w.d[n] < max) sum += w.d[n++]; // Android accepts under two seconds
    var d = w.d.slice(0, n % 2 ? n : n - 1);
    wait[id] = function (err) { if (err) { toast(err); status(err); } if (cb) cb(err); };
    wave(w); N.irSend(id, w.f, d.join(','));
  }
  function holdKey(label, sig) { // one press sends once; holding repeats
    var b = key(label, function () {}, ''), down = false, busy = false;
    function fire() { if (busy) return; busy = true; status(sig.name + '  ' + describe(sig)); send(sig, function (err) { busy = false; if (down && !err) setTimeout(function () { if (down) fire(); }, 90); }); }
    function up() { down = false; b.classList.remove('on'); }
    b.addEventListener('pointerdown', function () { toggle ^= 1; down = true; b.classList.add('on'); N.vibrate(12); setTimeout(function () { if (down) fire(); else if (!b.moved) fire(); }, 60); b.moved = false; });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', function () { b.moved = true; up(); }); b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return b;
  }
  var GR = { Power: 'On / Off', Off: 'Off', Mute: 'Mute', Vol_up: 'Vol +', Vol_dn: 'Vol −', Ch_next: 'Ch +', Ch_prev: 'Ch −', Next: 'Next', Prev: 'Previous', Play: 'Play', Pause: 'Pause', Dh: 'Dehumidify', Cool_hi: 'Cool, high', Cool_lo: 'Cool, low', Heat_hi: 'Heat, high', Heat_lo: 'Heat, low' };
  function label(n) { return GR[n] || n.replace(/_/g, ' '); }
  function irHome() {
    if (!info.ir) put(note('This phone has no infrared emitter, so the buttons will not send anything.', 1));
    put(h2('Find your device’s code'), grid(2, [['TV', 'tv'], ['Audio', 'audio'], ['Projector', 'projector'], ['Air conditioner', 'ac']].map(function (x) {
      return key(x[0], function () { go(x[0], universal, x[1]); }); })));
    put(h2('My remotes'));
    var mine = names('ir', '.ir');
    mine.forEach(function (n) { put(row(n, count(IR.parse(N.readFile('ir/' + n + '.ir')).signals.length, 'button', 'buttons'), function () { go(n, remote, n); })); });
    if (!mine.length) put(note('None yet. Find a code above, or open a .ir file from a Flipper.'));
    put(key('Learn from a remote (box)', function () { go('Learn infrared', irLearn); }, 'row'));
    put(grid(2, [key('Open .ir', function () { N.importFile('ir'); }), key('New, empty', newRemote)]));
  }
  function newRemote() {
    form('New remote', [{ id: 'n', label: 'Name' }], 'Create', function (o) {
      if (!cleanName(o.n)) return false; var n = freeName('ir', o.n, '.ir');
      if (write('ir/' + n + '.ir', IR.serialize([]))) go(n, remote, n);
    });
  }
  var libs = {};
  function universal(lib) {
    var all = libs[lib] || (libs[lib] = IR.parse(N.asset('ir/' + lib + '.ir')).signals), order = [], by = {};
    all.forEach(function (s) { if (!by[s.name]) { by[s.name] = []; order.push(s.name); } by[s.name].push(s); });
    if (lib === 'tv') order = ['Power', 'Mute', 'Vol_up', 'Ch_next', 'Vol_dn', 'Ch_prev'];
    put(note('Point the top of the phone at the device and pick a button. Codes are tried one by one.'));
    put(grid(2, order.map(function (n) { return key(label(n), function () { go(label(n), scan, by[n]); }); })));
  }
  function scan(list) {
    var i = 0, run = false, dead = false, bar = el('i'), go1, prev, next, save;
    function show() { status('Code ' + (i + 1) + ' of ' + list.length + '  ' + describe(list[i])); bar.style.width = 100 * (i + 1) / list.length + '%'; prev.disabled = run || !i; next.disabled = run || i === list.length - 1; save.disabled = run; go1.textContent = run ? 'Stop, it reacted' : i ? 'Continue from here' : 'Start'; }
    function fire(cb) { toggle ^= 1; show(); send(list[i], cb); }
    function step() { if (!run || dead) return; fire(function (err) {
      if (dead) return; if (err || !run) { halt(); return; }
      if (i === list.length - 1) { halt(); toast('All codes were tried.'); return; }
      setTimeout(function () { if (run && !dead) { i++; step(); } }, 180); }); }
    function halt() { run = false; restOwls(); N.keepScreen(false); show(); }
    go1 = key('', function () { if (run) halt(); else { run = true; restOwls(); top.textContent = ''; mascot(top, 'ir'); N.keepScreen(true); step(); } }, 'main row');
    prev = key('◀ Previous', function () { i--; fire(); }); next = key('Next ▶', function () { i++; fire(); });
    save = key('This one works, save it', function () { saveSignal(list[i], function () { restOwls(); top.textContent = ''; mascot(top, 'ok'); }); }, 'row');
    var top = el('div', { className: 'stage' }); put(top); var art = mascot(top, 'ir'); art.stop();
    put(el('div', { className: 'bar' }, bar), go1, note('Stop as soon as the device reacts. If the phone has already moved on, step back until it reacts again.'), grid(2, [prev, next]), key('Send it again', function () { if (!run) fire(); }, 'row'), save);
    show(); wave(null); leave = function () { dead = true; run = false; N.keepScreen(false); };
  }
  function saveSignal(sig, done) {
    var mine = names('ir', '.ir'), NEW = 'New remote', f = [{ id: 'r', label: 'Remote', options: mine.concat([NEW]) }, { id: 'n', label: 'Name, if new', value: '' }, { id: 'k', label: 'Button name', value: sig.name }];
    form('Save button', f, 'Save', function (o) {
      var isNew = o.r === NEW, n = isNew ? freeName('ir', o.n || 'Remote', '.ir') : o.r, s = isNew ? [] : IR.parse(N.readFile('ir/' + n + '.ir')).signals;
      var c = JSON.parse(JSON.stringify(sig)); c.name = cleanName(o.k) || sig.name; s.push(c);
      if (write('ir/' + n + '.ir', IR.serialize(s))) { toast('Saved to “' + n + '”.'); if (done) done(); }
    });
  }
  function remote(n) {
    var path = 'ir/' + n + '.ir', sig = IR.parse(N.readFile(path)).signals, edit = false, box = el('div');
    function store() { if (write(path, IR.serialize(sig))) paint(); }
    function paint() {
      box.textContent = '';
      if (!sig.length) box.appendChild(note('No buttons yet. Add one, or save a code here from the search.'));
      if (edit) box.appendChild(note('Tap a button to rename or delete it.'));
      box.appendChild(grid(2, sig.map(function (s, i) {
        return edit ? key(label(s.name), function () { editKey(s, i); }) : holdKey(label(s.name), s); })));
      box.appendChild(h2('Manage'));
      box.appendChild(grid(2, [key(edit ? 'Done' : 'Edit buttons', function () { edit = !edit; paint(); }), key('New button', addKey),
        key('Export .ir', function () { N.exportFile(n + '.ir', IR.serialize(sig)); }), key('Delete', function () { ask('Delete “' + n + '”?', function () { N.deleteFile(path); back(); }); })]));
    }
    function editKey(s, i) { form('Button', [{ id: 'n', label: 'Name (empty to delete)', value: s.name }, { note: describe(s) }], 'Save', function (o) { var c = cleanName(o.n); if (c) s.name = c; else sig.splice(i, 1); store(); }); }
    function addKey() { form('New button', [{ id: 'n', label: 'Name' }, { id: 'p', label: 'Protocol', options: Object.keys(IR.protocols) }, { id: 'a', label: 'Address (hex, as on a Flipper)', value: '00 00 00 00' }, { id: 'c', label: 'Command (hex)', value: '00 00 00 00' }], 'Add', function (o) {
      var a = IR.hexLE(o.a), c = IR.hexLE(o.c); if (!cleanName(o.n) || a === null || c === null) { toast('Enter a name and up to 4 hex bytes.'); return false; }
      sig.push({ name: cleanName(o.n), type: 'parsed', protocol: o.p, address: a, command: c }); store(); }); }
    put(box); paint();
  }
  function ask(q, fn) { form(q, [{ note: 'This cannot be undone.' }], 'Delete', function () { setTimeout(fn, 0); }); }
  function imported(e) {
    try {
      var ext = '.' + e.kind, base = e.name.replace(/\.[^.]*$/, '');
      if (e.kind === 'ir') {
        var r = IR.parse(e.text); if (!r.signals.length) throw new Error('The file has no supported signals.');
        var n = freeName('ir', base, ext); if (!write('ir/' + n + ext, IR.serialize(r.signals))) return;
        go(n, remote, n); toast(count(r.signals.length, 'button', 'buttons') + (r.skipped ? ', ' + r.skipped + ' not supported' : ''));
      } else if (e.kind === 'sub') {
        var sg = SubFile.build(SubFile.parse(e.text)), w = freeName('sub', base, ext); if (write('sub/' + w + ext, sg)) { toast('Added “' + w + '”.'); draw(); }
      } else if (e.kind === 'nfc') {
        NfcFile.parse(e.text); var m = freeName('nfc', base, ext); if (write('nfc/' + m + ext, e.text)) go(m, nfcSaved, m);
      } else { var k = freeName('txt', base, '.txt'); if (write('txt/' + k + '.txt', e.text)) go(k, script, k); }
    } catch (x) { toast(x.message); }
  }

  /* ---------- NFC ---------- */
  function nfcOk() {
    if (!info.nfc) { put(note('This phone has no NFC.', 1)); return false; }
    if (!info.nfcOn) { put(note('NFC is off.', 1), key('Open NFC settings', function () { N.openSettings('nfc'); }, 'main row')); onEvt.resume = draw; return false; }
    return true;
  }
  function nfcHome() {
    put(row('Read card', 'Type, UID, NDEF, memory', function () { go('Read NFC', nfcRead); }),
      row('Write tag', 'Link, text or erase', function () { go('Write NFC', nfcWrite); }),
      row('Phone as tag', 'Gives a link or text to another phone', function () { go('NFC tag', nfcTag); }),
      row('Mifare Classic keys', 'For your own cards', nfcKeys), h2('Saved'));
    var s = names('nfc', '.nfc'); s.forEach(function (n) { var p = NfcFile.parse(N.readFile('nfc/' + n + '.nfc')); put(row(n, p.type + '  ' + p.uid, function () { go(n, nfcSaved, n); })); });
    if (!s.length) put(note('None yet.'));
    put(key('Open .nfc', function () { N.importFile('nfc'); }, 'row'));
  }
  function getKeys() { try { return N.readFile('keys/classic.txt'); } catch (e) { return ''; } }
  function nfcKeys() {
    form('Mifare Classic keys', [{ note: 'The four factory keys are always tried. Add the keys of your own cards here: 12 hex digits each, separated by spaces.' }, { id: 'k', label: 'Keys', value: getKeys() }], 'Save', function (o) {
      var a = o.k.split(/[\s,;]+/).filter(Boolean); if (a.some(function (x) { return !/^[0-9a-f]{12}$/i.test(x); })) { toast('Each key has exactly 12 hex digits.'); return false; }
      write('keys/classic.txt', a.join(' ').toUpperCase());
    });
  }
  function nfcRead() {
    if (!nfcOk()) return; var box = el('div'); put(box);
    function idle() { status('Hold the card to the back, near the camera'); }
    var art = mascot(box, 'nfc'); box.appendChild(note('Keep it still until the phone vibrates.')); idle();
    onEvt.nfcBusy = function () { art.set('nfc'); status('Reading, keep it still…'); };
    onEvt.nfcError = function (e) { status(e.msg); N.vibrate(200); art.set('err'); };
    onEvt.nfc = function (e) { N.vibrate(60); restOwls(); box.textContent = ''; showTag(e.tag, box); };
    N.keepScreen(true); N.nfcMode('read', getKeys(), ''); leave = function () { N.keepScreen(false); N.nfcMode('off', '', ''); };
  }
  function pre(rows) { return el('pre', { text: rows.map(function (r) { return ('  ' + r[0]).slice(-3) + '  ' + r[1]; }).join('\n') }); }
  function showTag(t, box) {
    var k = NfcFile.kind(t); status(k + '  ' + t.uid);
    box.appendChild(facts([['Type', k], ['UID', t.uid], ['ATQA', t.atqa], ['SAK', t.sak], ['System code', t.systemCode], ['DSFID', t.dsfid], ['Historical bytes', t.historical], ['Technologies', t.techs.join(', ')]]));
    if (t.ndef) {
      box.appendChild(h2('NDEF, ' + t.ndef.size + ' bytes' + (t.ndef.writable ? '' : ', locked')));
      if (!t.ndef.records.length) box.appendChild(note('Empty.'));
      t.ndef.records.forEach(function (r) { box.appendChild(facts([[r.kind === 'uri' ? 'Link' : r.kind === 'text' ? 'Text' : r.kind, r.text]])); });
    }
    if (t.classic) {
      box.appendChild(h2('Memory: ' + t.classic.open + ' of ' + t.classic.sectors + ' sectors'));
      if (t.classic.lost) box.appendChild(note('The card was removed too early, so the memory is incomplete.', 1));
      else if (t.classic.open < t.classic.sectors) box.appendChild(note('The others need different keys.'));
      box.appendChild(pre(t.classic.blocks.map(function (b, i) { return [i, b || '??']; })));
    }
    if (t.ultralight) { box.appendChild(h2('Memory')); box.appendChild(pre(t.ultralight.pages.map(function (b, i) { return [i, b || '?? protected']; }))); }
    var f = NfcFile.build(t);
    if (f) box.appendChild(el('div', { className: 'g', style: 'margin-top:16px' }, key('Save', function () {
      form('Save card', [{ id: 'n', label: 'Name' }], 'Save', function (o) { if (!cleanName(o.n)) return false; if (write('nfc/' + freeName('nfc', o.n, '.nfc') + '.nfc', f)) toast('Saved.'); });
    }, 'main')));
    if (f && !(t.ultralight && t.ultralight.type) && !t.classic && t.atqa) box.appendChild(note('For this type the file keeps only the type and UID.'));
  }
  function nfcSaved(n) {
    var path = 'nfc/' + n + '.nfc', text = N.readFile(path), p = NfcFile.parse(text);
    put(facts([['Type', p.type], ['UID', p.uid], ['ATQA', p.atqa], ['SAK', p.sak]]), p.rows.length ? h2('Memory') : null, p.rows.length ? pre(p.rows) : null,
      note('This file also opens on a Flipper Zero. The phone itself cannot act as this card, because Android does not allow it.'),
      grid(2, [key('Export .nfc', function () { N.exportFile(n + '.nfc', text); }), key('Delete', function () { ask('Delete “' + n + '”?', function () { N.deleteFile(path); back(); }); })]));
  }
  function nfcWrite() {
    if (!nfcOk()) return;
    var kind = el('select'), txt = el('input', { value: 'https://', autocapitalize: 'off', autocomplete: 'off' }), armed = false, b;
    [['uri', 'Link'], ['text', 'Text'], ['empty', 'Erase']].forEach(function (o) { kind.appendChild(el('option', { value: o[0], text: o[1] })); });
    kind.onchange = function () { stop(); txt.style.display = kind.value === 'empty' ? 'none' : ''; if (kind.value === 'text' && txt.value === 'https://') txt.value = ''; };
    txt.oninput = function () { stop(); };
    function stop() { if (armed) { armed = false; N.nfcMode('off', '', ''); } b.textContent = 'Write to the next tag'; status(''); }
    b = key('Write to the next tag', function () {
      if (armed) return stop(); var v = txt.value.trim();
      if (kind.value === 'uri' && !/^[a-z][a-z0-9+.\-]*:./i.test(v.replace(/^https?:\/\/$/, ''))) return toast('Enter the full link.');
      if (kind.value === 'text' && !v) return toast('Enter the text.');
      armed = true; b.textContent = 'Cancel'; status('Hold the tag to the phone. Its content will be replaced.'); N.nfcMode('write', kind.value, v);
    }, 'main row');
    var top = el('div', { className: 'stage' }); put(top); var art = mascot(top, 'nfc');
    onEvt.nfcBusy = function () { art.set('nfc'); };
    onEvt.nfcWritten = function () { N.vibrate(60); stop(); status('Written.'); art.set('ok'); };
    onEvt.nfcError = function (e) { N.vibrate(200); status(e.msg); art.set('err'); };
    put(el('label', { text: 'What to write' }, kind), el('label', { text: 'Content' }, txt), el('div', { style: 'height:16px' }), b, note('Replaces any NDEF content on the tag. It does not change the UID.'));
    leave = function () { N.nfcMode('off', '', ''); };
  }

  function nfcTag() {
    if (!nfcOk()) return; if (!info.hce) return put(note('This phone cannot act as a tag.', 1));
    var kind = el('select'), txt = el('input', { value: 'https://', autocapitalize: 'off', autocomplete: 'off' }), on = false, last = 0;
    [['uri', 'Link'], ['text', 'Text']].forEach(function (o) { kind.appendChild(el('option', { value: o[0], text: o[1] })); });
    function stop() { if (on) N.tag('off', ''); on = false; N.keepScreen(false); b.textContent = 'Start'; status(''); }
    kind.onchange = function () { stop(); if (kind.value === 'text' && txt.value === 'https://') txt.value = ''; }; txt.oninput = stop;
    var b = key('Start', function () {
      if (on) return stop(); var v = txt.value.trim();
      if (kind.value === 'uri' ? !/^(https?:\/\/.+|(?!https?:)[a-z][a-z0-9+.\-]*:.+)/i.test(v) : !v) return toast(kind.value === 'uri' ? 'Enter the full link.' : 'Enter the text.');
      var err = N.tag(kind.value, v); if (err) return toast(err);
      on = true; N.keepScreen(true); b.textContent = 'Stop'; status('Active. Hold the other phone back to back');
    }, 'main row');
    var top = el('div', { className: 'stage' }); put(top); var art = mascot(top, 'tag');
    put(el('label', { text: 'What to share' }, kind), el('label', { text: 'Content' }, txt), el('div', { style: 'height:16px' }), b,
      note('Works while this screen is open. If the other phone does not see it, choose “HCE” as the secure element position in your phone’s NFC settings. It does not copy existing cards.'));
    onEvt.tagRead = function () { if (!on || Date.now() - last < 1500) return; last = Date.now(); N.vibrate(60); status('Read. Still active'); art.set('ok'); setTimeout(function () { art.set('tag'); if (!on) art.stop(); }, 1600); };
    onEvt.pause = stop; leave = stop;
  }

  /* ---------- Sub-GHz ---------- */
  var RADIO_TXT = { power: 'Turning Bluetooth on…', connecting: 'Connecting to the radio box…', off: 'Bluetooth did not turn on', unpaired: 'Radio box not paired yet', absent: 'The radio box did not answer',
    lost: 'The connection was lost', closed: 'Stopped', denied: 'The nearby devices permission is needed', nochip: 'The box has no working CC1101' };
  var RADIO_ERR = { LIMIT: 'Hourly sending limit reached. Try again later.', RADIO: 'The radio chip did not respond.', NOCHIP: 'The box has no working CC1101.', FREQUENCY: 'This frequency is not allowed.', RANGE: 'This signal cannot be sent.', SYNTAX: 'The app and the box have different versions.' };
  function mhz(k) { return (k / 1000).toFixed(2) + ' MHz'; }
  function subghz() {
    var st = '', khz = 433920, listen = false, heard = [], top = el('div', { className: 'stage' }), box = el('div'), art, meter = null, hear = null, sent = '';
    put(top, box); art = mascot(top, 'link');
    function set(s) {
      st = s; listen = false; meter = hear = null; box.textContent = ''; status(s === 'ready' ? 'Ready. ' + mhz(khz) : RADIO_TXT[s] || s);
      if (s === 'ready') return panel();
      art.set(s === 'power' || s === 'connecting' ? 'link' : 'err'); if (s === 'power' || s === 'connecting') return;
      if (s === 'unpaired') box.appendChild(note('Power the radio box, open Bluetooth settings and pair “Polytool Radio”. You do this once. Then come back here.'));
      if (s === 'absent') box.appendChild(note('Check that the box has power and is close to the phone.'));
      if (s === 'nochip') box.appendChild(note('Check the wires between the ESP32 and the CC1101.'));
      if (s === 'unpaired') box.appendChild(key('Open Bluetooth settings', function () { N.openSettings('bt'); }, 'main row'));
      box.appendChild(key('Try again', begin, s === 'unpaired' ? 'row' : 'main row'));
      box.appendChild(note('A phone has no Sub-GHz radio. This screen works with a small box: an ESP32 and a CC1101.'));
    }
    function begin() { set('connecting'); N.radioStart(); }
    function transmit(name, s) { sent = name; status('Sending ' + name); art.set('radio'); N.vibrate(12); N.radioSend(SubFile.command(s)); }
    function heardList() {
      hear.textContent = '';
      if (!heard.length) hear.appendChild(note(listen ? 'Press your remote near the box.' : 'Nothing yet.'));
      heard.forEach(function (s) { hear.appendChild(row(s.key, mhz(s.khz) + ', ' + s.te + ' µs. Tap to save', function () {
        form('Save signal', [{ id: 'n', label: 'Name' }, { note: s.key + ' at ' + mhz(s.khz) }], 'Save', function (o) { if (!cleanName(o.n)) return false; if (write('sub/' + freeName('sub', o.n, '.sub') + '.sub', SubFile.build(s))) { heard.splice(heard.indexOf(s), 1); panel(); } }); })); });
    }
    function panel() {
      box.textContent = '';
      var f = grid(2, SubFile.FREQ.map(function (k) { var b = key(mhz(k), function () { khz = k; if (listen) N.radioSend('RX ' + khz); panel(); status((listen ? 'Listening on ' : 'Ready. ') + mhz(khz)); }); if (k === khz) { b.classList.add('pick'); b.setAttribute('aria-pressed', 'true'); } return b; }));
      meter = el('i'); hear = el('div');
      box.appendChild(f); box.appendChild(el('div', { className: 'bar' }, meter));
      box.appendChild(key(listen ? 'Stop listening' : 'Listen', function () {
        listen = !listen; N.keepScreen(listen); N.radioSend(listen ? 'RX ' + khz : 'IDLE'); status((listen ? 'Listening on ' : 'Ready. ') + mhz(khz)); art.set(listen ? 'radio' : 'link'); if (!listen) art.stop(); panel(); }, 'main row'));
      box.appendChild(h2('Received')); box.appendChild(hear); heardList();
      box.appendChild(h2('Saved, tap to send'));
      var all = names('sub', '.sub');
      all.forEach(function (n) { var s = SubFile.parse(N.readFile('sub/' + n + '.sub')); box.appendChild(row(n, s.key + ', ' + mhz(s.khz), function () { transmit(n, s); })); });
      if (!all.length) box.appendChild(note('None yet.'));
      box.appendChild(grid(2, [key('Open .sub', function () { N.importFile('sub'); }), key('Manage', function () { go('Saved signals', subFiles); })]));
      box.appendChild(note('Works with simple fixed codes, such as wireless plugs and doorbells. Rolling codes are ignored. Use it only with your own devices.'));
    }
    onEvt.radio = function (e) { set(e.state); };
    onEvt.radioLine = function (e) {
      var l = e.line, m, s;
      if (/^POLYTOOL /.test(l)) { if (l.split(' ').indexOf('SUB') >= 0) { set('ready'); art.set('ok'); N.vibrate(30); } else set('nochip'); }
      else if (st !== 'ready') return;
      else if ((m = /^RSSI (-?\d+)$/.exec(l))) { if (meter && listen) meter.style.width = Math.max(0, Math.min(100, (+m[1] + 110) * 1.4)) + '%'; }
      else if ((s = SubFile.signal(l))) { if (!heard.some(function (h) { return h.key === s.key && h.khz === s.khz; })) { heard.unshift(s); heard = heard.slice(0, 20); } N.vibrate(40); status('Received ' + s.key); heardList(); }
      else if (l === 'OK TX') { status('Sent ' + sent); art.set(listen ? 'radio' : 'ok'); }
      else if ((m = /^ERR (\w+)/.exec(l))) { toast(RADIO_ERR[m[1]] || l); status(RADIO_ERR[m[1]] || l); if (/RADIO|NOCHIP/.test(l)) { listen = false; panel(); } art.set('err'); }
    };
    onEvt.resume = function () { if (st !== 'ready') begin(); };
    leave = function () { N.keepScreen(false); N.radioStop(); }; // the box goes idle, Bluetooth returns to what it was
    set('connecting'); N.radioStart();
  }
  function gpio() {
    var st = '', top = el('div', { className: 'stage' }), box = el('div'), art, pins = { 13: 0, 25: 0, 26: 0, 27: 0 };
    put(top, box); art = mascot(top, 'link');
    function set(s) {
      st = s; box.textContent = ''; status(s === 'ready' ? 'Connected to the box' : RADIO_TXT[s] || s);
      if (s === 'ready') { art.set('ok'); return panel(); }
      art.set(s === 'power' || s === 'connecting' ? 'link' : 'err'); if (s === 'power' || s === 'connecting') return;
      if (s === 'unpaired') box.appendChild(key('Open Bluetooth settings', function () { N.openSettings('bt'); }, 'main row'));
      box.appendChild(key('Try again', begin, s === 'unpaired' ? 'row' : 'main row'));
      box.appendChild(note('A phone has no GPIO pins. This screen switches the pins of the Polytool box (ESP32). Pair it first, like the radio box.'));
    }
    function begin() { set('connecting'); N.radioStart(); }
    function panel() {
      box.textContent = ''; box.appendChild(h2('Output pins'));
      Object.keys(pins).forEach(function (p) {
        box.appendChild(key('GPIO ' + p + ': ' + (pins[p] ? 'HIGH' : 'LOW'), function () {
          pins[p] = pins[p] ? 0 : 1; N.radioSend('PIN ' + p + ' 1'); N.radioSend('SET ' + p + ' ' + pins[p]);
          status('GPIO ' + p + ' ' + (pins[p] ? 'HIGH' : 'LOW')); art.set('radio'); panel();
        }, pins[p] ? 'row pick' : 'row'));
      });
      box.appendChild(note('Wire an LED and resistor, a relay or another part to a pin and switch it here. Use only your own circuits.'));
    }
    onEvt.radio = function (e) { set(e.state); };
    onEvt.radioLine = function (e) {
      var l = e.line, m;
      if (/^POLYTOOL /.test(l)) { if (l.split(' ').indexOf('GPIO') >= 0) { set('ready'); art.set('ok'); N.vibrate(30); } else set('nochip'); }
      else if (st !== 'ready') return;
      else if ((m = /^PIN (\d+) (\d)$/.exec(l))) { if (pins[+m[1]] !== undefined) { pins[+m[1]] = +m[2]; panel(); } }
    };
    onEvt.resume = function () { if (st !== 'ready') begin(); };
    leave = function () { N.keepScreen(false); N.radioStop(); };
    set('connecting'); N.radioStart();
  }

  function subFiles() {
    var all = names('sub', '.sub'); if (!all.length) put(note('None yet.'));
    all.forEach(function (n) { put(h2(n), grid(2, [key('Export .sub', function () { N.exportFile(n + '.sub', N.readFile('sub/' + n + '.sub')); }), key('Delete', function () { ask('Delete “' + n + '”?', function () { N.deleteFile('sub/' + n + '.sub'); draw(); }); })])); });
  }

  /* ---------- add-on modules on the box ---------- */
  function boxScreen(cap, capName, ready) {
    var state = '', top = el('div', { className: 'stage' }), box = el('div'), art, lineCb = null;
    put(top, box); art = mascot(top, 'link');
    function set(s) {
      state = s; box.textContent = '';
      status(s === 'ready' ? 'Connected to the box' : s === 'nocap' ? capName + ' not connected' : RADIO_TXT[s] || s);
      if (s === 'ready') { art.set('ok'); ready({ box: box, art: art, onLine: function (cb) { lineCb = cb; }, send: N.radioSend }); return; }
      art.set(s === 'power' || s === 'connecting' ? 'link' : 'err'); if (s === 'power' || s === 'connecting') return;
      if (s === 'nocap') box.appendChild(note('The box is connected but the ' + capName + ' is not wired. Connect it and try again.'));
      if (s === 'unpaired') box.appendChild(key('Open Bluetooth settings', function () { N.openSettings('bt'); }, 'main row'));
      box.appendChild(key('Try again', begin, s === 'unpaired' ? 'row' : 'main row'));
      if (s !== 'nocap') box.appendChild(note('This needs the Polytool box with the ' + capName + '. Pair the box first.'));
    }
    function begin() { set('connecting'); N.radioStart(); }
    onEvt.radio = function (e) { set(e.state); };
    onEvt.radioLine = function (e) {
      var l = e.line;
      if (/^POLYTOOL /.test(l)) { var ok = l.split(' ').indexOf(cap) >= 0; set(ok ? 'ready' : 'nocap'); if (ok) { art.set('ok'); N.vibrate(30); } }
      else if (state === 'ready' && lineCb) lineCb(l);
    };
    onEvt.resume = function () { if (state !== 'ready') begin(); };
    leave = function () { N.keepScreen(false); N.radioStop(); };
    set('connecting'); N.radioStart();
  }

  function readTool(cap, capName, cmd, re, dir, ext, kindName, note1, fileApi) {
    boxScreen(cap, capName, function (ctx) {
      ctx.box.appendChild(note(note1));
      var got = [], list = el('div'), saved = el('div');
      function savedList() {
        saved.textContent = ''; var all = names(dir, ext); if (all.length) saved.appendChild(h2('Saved'));
        all.forEach(function (n) {
          var h = fileApi.parse(N.readFile(dir + '/' + n + ext));
          saved.appendChild(row(n, h, function () { go(n, function () {
            put(facts([['Type', kindName], ['Data', h]]), grid(2, [
              key('Export ' + ext, function () { N.exportFile(n + ext, N.readFile(dir + '/' + n + ext)); }),
              key('Delete', function () { ask('Delete \u201c' + n + '\u201d?', function () { N.deleteFile(dir + '/' + n + ext); back(); }); })])); }); }));
        });
      }
      function show() {
        list.textContent = ''; if (!got.length) list.appendChild(note('Nothing yet.'));
        got.forEach(function (h) {
          list.appendChild(row(h, kindName + '. Tap to save', function () {
            form('Save', [{ id: 'n', label: 'Name' }, { note: kindName + ' ' + h }], 'Save', function (o) {
              if (!cleanName(o.n)) return false;
              if (write(dir + '/' + freeName(dir, o.n, ext) + ext, fileApi.build(h))) { got.splice(got.indexOf(h), 1); show(); savedList(); toast('Saved.'); } }); }));
        });
      }
      ctx.box.appendChild(h2('Read')); ctx.box.appendChild(list); ctx.box.appendChild(saved);
      show(); savedList();
      ctx.onLine(function (l) { var m = re.exec(l); if (m) { if (got.indexOf(m[1]) < 0) got.unshift(m[1]); got = got.slice(0, 10); N.vibrate(40); status('Read ' + m[1]); ctx.art.set('ok'); show(); } });
      N.keepScreen(true); ctx.send(cmd);
    });
  }
  function rfidScreen() { readTool('RFID', '125 kHz reader (RDM6300)', 'RFID', /^RFID ([0-9A-F]{10})$/, 'rfid', '.rfid', 'EM4100', 'Hold a 125 kHz card or fob to the reader. Use only your own. The box reads the card; it does not copy it.', RfidFile); }
  function ibtnScreen() { readTool('IBTN', 'iButton contacts', 'IBTN', /^IBTN ([0-9A-F]{16})$/, 'ibtn', '.ibtn', 'DS1990', 'Touch a Dallas iButton key to the contacts. Use only your own. The box reads the key; it does not copy it.', IbtnFile); }
  function irLearn() {
    boxScreen('IR', 'infrared receiver', function (ctx) {
      ctx.box.appendChild(note('Point a remote at the box receiver and press a button. The learned signal is saved as a raw .ir, which the phone can send with its own emitter.'));
      var info = el('div'); ctx.box.appendChild(info);
      ctx.onLine(function (l) {
        var m = /^IRRAW (\d+) (.+)$/.exec(l); if (!m) return;
        var d = m[2].trim().split(/\s+/).map(Number); if (d.length < 4 || d.some(function (x) { return !(x > 0); })) return;
        var sig = { name: 'Learned', type: 'raw', frequency: +m[1] || 38000, duty: '0.330000', data: d.length % 2 ? d : d.slice(0, -1) };
        N.vibrate(40); ctx.art.set('ok'); status('Learned a signal (' + sig.data.length + ' edges)');
        info.textContent = ''; info.appendChild(row('Learned signal', sig.data.length + ' edges. Tap to save', function () { saveSignal(sig); }));
      });
      N.keepScreen(true); ctx.send('IRRX');
    });
  }

  /* ---------- apps ---------- */
  var appList = [];
  function apps() {
    var q = el('input', { placeholder: 'Search', autocomplete: 'off', autocapitalize: 'off', 'aria-label': 'Search apps' }), box = el('div', { style: 'margin-top:10px' });
    function flat(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
    function paint() { var f = flat(q.value.trim()); box.textContent = ''; appList.filter(function (a) { return flat(a.n).indexOf(f) >= 0; }).forEach(function (a) { box.appendChild(el('button', { className: 'k row app', type: 'button', text: a.n, on: { click: function () { N.openApp(a.c); } } })); }); status(appList.length ? appList.length + ' apps' : 'Loading…'); }
    q.oninput = paint; put(q, box); paint();
    onEvt.apps = function (e) { appList = e.list.sort(function (a, b) { return a.n.localeCompare(b.n); }); paint(); };
    N.apps();
  }

  /* ---------- Bluetooth keyboard ---------- */
  var HID_TXT = { '': 'Inactive', power: 'Turning Bluetooth on…', ready: 'Ready, not connected', connecting: 'Connecting…', connected: 'Connected', off: 'Bluetooth is off', none: 'No Bluetooth',
    unsupported: 'This phone’s software does not allow keyboard mode', failed: 'Did not start. Turn Bluetooth off and on.', closed: 'Stopped', denied: 'The nearby devices permission is needed' };
  function hidStatus() { status((HID_TXT[hid.state] || hid.state) + (hid.name ? ': ' + hid.name : '')); }
  function link(box) { // connection panel, or false once connected
    restOwls(); box.textContent = ''; hidStatus();
    if (hid.state === 'connected') return true;
    if (hid.state === 'off') box.appendChild(key('Open Bluetooth settings', function () { N.openSettings('bt'); }, 'main row'));
    if (hid.state === 'closed' || hid.state === 'failed' || hid.state === 'denied') box.appendChild(key('Try again', function () { N.hidStart(); }, 'main row'));
    if (hid.state === 'ready' || hid.state === 'connecting') {
      mascot(box, 'link'); box.appendChild(note('First time? Make the phone visible, then add it as a Bluetooth device from the computer or TV. If they were paired before, remove the old pairing on both sides first.'));
      box.appendChild(key('Make the phone visible', function () { N.hidDiscoverable(); }, 'main row'));
      var d = JSON.parse(N.hidDevices()).filter(function (x) { return x.major !== 0x400 && x.major !== 0x700 && x.major !== 0x500; });
      if (d.length) box.appendChild(h2('Connect to'));
      d.forEach(function (x) { box.appendChild(row(x.name, x.addr, function () { N.writeFile('keys/host.txt', x.addr); N.hidConnect(x.addr); })); });
    }
    return false;
  }
  function hidOff() { N.hidStop(); hid = { state: '', name: '' }; }
  function hidScreen(paint) {
    var box = el('div'), last = null, tried = false; put(box);
    function up() { if (last && hid.state === 'connected') return; var on = link(box); if (on) paint(box); last = on;
      if (hid.state === 'ready' && !tried) { tried = true; var h = ''; try { h = N.readFile('keys/host.txt'); } catch (e) { /* no computer yet */ } if (h && N.hidDevices().indexOf('"' + h + '"') >= 0) N.hidConnect(h); } }
    leave = hidOff;
    onEvt.hid = up; onEvt.resume = function () { if (hid.state !== 'connected') N.hidStart(); };
    if (!info.bt) { status(HID_TXT.unsupported); return; }
    up(); if (hid.state !== 'connected') N.hidStart();
  }
  function tap(mod, k) { N.hidReport(1, Keys.kb(mod, [k])); setTimeout(function () { N.hidReport(1, Keys.kb(0)); }, 12); }
  function mediaTap(u) { N.hidReport(3, Keys.media(u)); setTimeout(function () { N.hidReport(3, Keys.media(0)); }, 30); N.vibrate(12); }
  function keyboard() {
    hidScreen(function (box) {
      var pad = el('div', { id: 'pad', text: 'Drag to move. One finger: click. Two fingers: scroll or right click.' }), pts = {}, moved = 0, many = 0, ax = 0, ay = 0, wy = 0, t0 = 0, tick = null;
      function flush() { tick = null; var n = Object.keys(pts).length; if (many > 1) { var w = Math.trunc(wy / 14); if (w) { N.hidReport(2, Keys.mouse(0, 0, 0, w)); wy -= w * 14; } ax = ay = 0; return; }
        var x = Math.trunc(ax), y = Math.trunc(ay); if (n && (x || y)) { N.hidReport(2, Keys.mouse(0, x, y, 0)); ax -= x; ay -= y; } }
      pad.addEventListener('pointerdown', function (e) { pad.setPointerCapture(e.pointerId); if (!Object.keys(pts).length) { moved = 0; many = 0; ax = ay = wy = 0; t0 = Date.now(); } pts[e.pointerId] = [e.clientX, e.clientY]; many = Math.max(many, Object.keys(pts).length); });
      pad.addEventListener('pointermove', function (e) { var p = pts[e.pointerId]; if (!p) return; var dx = e.clientX - p[0], dy = e.clientY - p[1]; pts[e.pointerId] = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy); ax += dx * 1.6; ay += dy * 1.6; wy += dy / Math.max(1, many) ; if (!tick) tick = setTimeout(flush, 12); });
      function end(e) { if (!pts[e.pointerId]) return; delete pts[e.pointerId]; if (!Object.keys(pts).length && e.type === 'pointerup' && moved < 10 && Date.now() - t0 < 300) click(many > 1 ? 2 : 1); }
      pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
      function click(b) { N.hidReport(2, Keys.mouse(b, 0, 0, 0)); setTimeout(function () { N.hidReport(2, Keys.mouse(0, 0, 0, 0)); }, 20); N.vibrate(8); }
      box.appendChild(pad); box.appendChild(grid(2, [key('Left click', function () { click(1); }), key('Right click', function () { click(2); })]));
      box.appendChild(h2('Text'));
      var t = el('input', { autocapitalize: 'off', autocomplete: 'off', spellcheck: false, 'aria-label': 'Text to send' }); box.appendChild(t);
      box.appendChild(note('Sends Latin characters. The computer needs an English keyboard layout.'));
      var r = null; box.appendChild(key('Send text', function () { if (r || !t.value) return; var c = Keys.compile('STRING ' + t.value); r = play(c.steps, function (err) { r = null; if (err) return toast('The connection was lost.'); if (c.skipped) toast('Not sent, unsupported: ' + count(c.skipped, 'character', 'characters') + '.'); }); }, 'main row'));
      function K(l, k, m) { return key(l, function () { tap(m || 0, k); N.vibrate(8); }); }
      box.appendChild(grid(3, [K('Esc', 41), K('▲', 82), K('⌫', 42), K('◀', 80), K('▼', 81), K('▶', 79), K('Tab', 43), K('Space', 44), K('Enter', 40), K('Ctrl C', 6, 1), K('Ctrl V', 25, 1), K('Ctrl Z', 29, 1)]));
      box.appendChild(h2('Music and slides'));
      box.appendChild(grid(3, [['⏮', 0xB6, 'Previous'], ['⏯', 0xCD, 'Play or pause'], ['⏭', 0xB5, 'Next'], ['Vol −', 0xEA], ['Mute', 0xE2], ['Vol +', 0xE9]].map(function (m) { var b = key(m[0], function () { mediaTap(m[1]); }); if (m[2]) b.setAttribute('aria-label', m[2]); return b; })));
      box.appendChild(grid(2, [K('Page Up', 75), K('Page Down', 78)]));
      box.appendChild(key('Disconnect', function () { N.hidDisconnect(); }, 'row'));
    });
  }
  function play(steps, done, prog) { // returns stop()
    var i = 0, dead = false, tm;
    function fin(e) { if (dead) return; dead = true; clearTimeout(tm); N.hidReport(1, Keys.kb(0)); N.hidReport(2, Keys.mouse(0)); done(e); }
    (function next() {
      if (dead) return;
      while (i < steps.length) { var s = steps[i++]; if (s.r) { if (!N.hidReport(s.r, s.h)) return fin('link'); } else { if (prog) prog(i / steps.length); tm = setTimeout(next, s.d); return; } }
      fin();
    })();
    return function () { fin('stop'); };
  }
  function scripts() {
    put(note('Typing scripts in the Flipper format (.txt). They only run on a computer you have paired yourself over Bluetooth.'));
    names('txt', '.txt').forEach(function (n) { put(row(n, N.readFile('txt/' + n + '.txt').split('\n').length + ' lines', function () { go(n, script, n); })); });
    put(grid(2, [key('Open .txt', function () { N.importFile('txt'); }), key('New script', function () { form('New script', [{ id: 'n', label: 'Name' }], 'Create', function (o) { if (!cleanName(o.n)) return false; var n = freeName('txt', o.n, '.txt'); if (write('txt/' + n + '.txt', 'REM Write your commands here\nSTRINGLN Hello\n')) go(n, script, n); }); })]));
  }
  function script(n) {
    var path = 'txt/' + n + '.txt', saved = N.readFile(path), t = el('textarea', { value: saved, spellcheck: false, autocapitalize: 'off', 'aria-label': 'Script' });
    function save() { if (t.value !== saved && write(path, t.value)) saved = t.value; }
    put(t, el('div', { style: 'height:12px' }), key('Run', function () { save(); var c = Keys.compile(t.value); if (c.errors.length) return toast(c.errors[0]); go('Run: ' + n, runScript, c); }, 'main row'),
      grid(2, [key('Export .txt', function () { N.exportFile(n + '.txt', t.value); }), key('Delete', function () { ask('Delete “' + n + '”?', function () { t.value = saved; N.deleteFile(path); back(); }); })]));
    onEvt.pause = save; leave = save;
  }
  function runScript(c) {
    var stop = null;
    hidScreen(function (box) {
      if (stop) return; var bar = el('i'), art = mascot(box, 'type'); art.stop();
      box.appendChild(note('On the computer, open the window that should receive the typing. It needs an English keyboard layout.' + (c.skipped ? ' Will skip ' + count(c.skipped, 'character', 'characters') + ' not supported.' : '')));
      box.appendChild(el('div', { className: 'bar' }, bar));
      var b = key('Start', function () {
        if (stop) return stop(); N.keepScreen(true); b.textContent = 'Stop';
        var ended = false, s = play(c.steps, function (e) { ended = true; stop = null; N.keepScreen(false); b.textContent = 'Run again'; status(e === 'stop' ? 'Stopped' : e ? 'The connection was lost' : 'Finished'); if (!e) bar.style.width = '100%'; art.set(e === 'link' ? 'err' : e ? 'type' : 'ok'); if (e === 'stop') art.stop(); }, function (p) { bar.style.width = 100 * p + '%'; });
        if (!ended) { stop = s; status('Typing…'); art.set('ir'); art.set('type'); }
      }, 'main row'); box.appendChild(b);
    });
    leave = function () { if (stop) stop(); N.keepScreen(false); hidOff(); };
  }

  /* ---------- snake ---------- */
  function snake() {
    var W = 32, H = 16, c = el('canvas', { id: 'snake', width: W * 20, height: H * 20 }), x = c.getContext('2d'), s, d, q, food, tm, over, best = 0;
    try { best = +N.readFile('keys/snake.txt') || 0; } catch (e) { /* first game */ }
    function drop() { do food = [Math.floor(Math.random() * W), Math.floor(Math.random() * H)]; while (s.some(function (p) { return p[0] === food[0] && p[1] === food[1]; })); }
    function start() { clearTimeout(tm); s = [[8, 8], [7, 8], [6, 8], [5, 8]]; d = [1, 0]; q = []; over = false; drop(); tick(); }
    function score() { return s.length - 4; }
    function paint() { x.fillStyle = '#C3D66E'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#0B0D0A'; s.forEach(function (p) { x.fillRect(p[0] * 20 + 1, p[1] * 20 + 1, 18, 18); }); x.beginPath(); x.arc(food[0] * 20 + 10, food[1] * 20 + 10, 7, 0, 7); x.fill(); status((over ? 'Game over. ' : '') + 'Score ' + score() + '  Best ' + best); }
    function tick() {
      if (q.length) d = q.shift(); var h = [s[0][0] + d[0], s[0][1] + d[1]], eat = h[0] === food[0] && h[1] === food[1], body = eat ? s : s.slice(0, -1);
      if (h[0] < 0 || h[1] < 0 || h[0] >= W || h[1] >= H || body.some(function (p) { return p[0] === h[0] && p[1] === h[1]; })) { over = true; N.vibrate(150); if (score() > best) { best = score(); N.writeFile('keys/snake.txt', '' + best); } return paint(); }
      s.unshift(h); if (eat) { N.vibrate(10); drop(); } else s.pop(); paint(); tm = setTimeout(tick, Math.max(70, 170 - score() * 3));
    }
    function turn(a, b) { if (over) return start(); var l = q.length ? q[q.length - 1] : d; if (l[0] !== -a || l[1] !== -b) if ((l[0] !== a || l[1] !== b) && q.length < 2) q.push([a, b]); }
    function K(t, a, b, n) { return el('button', { className: 'k', type: 'button', text: t, 'aria-label': n, style: 'min-height:72px', on: { pointerdown: function () { turn(a, b); } } }); }
    var e = function () { return el('div'); };
    put(c, grid(3, [e(), K('▲', 0, -1, 'Up'), e(), K('◀', -1, 0, 'Left'), K('▼', 0, 1, 'Down'), K('▶', 1, 0, 'Right')]), note('When the game ends, press an arrow to play again.'));
    start(); leave = function () { clearTimeout(tm); }; onEvt.pause = function () { clearTimeout(tm); if (!over) { over = true; paint(); } };
  }

  function systemMode() {
    if (info.deviceOwner) {
      put(note('Polytool is the phone\u2019s system controller (Device Owner). It starts on boot, stays the home screen, and can lock the phone into itself.'));
      var on = info.kiosk;
      put(key(on ? 'Kiosk is on \u2014 tap to unlock' : 'Lock the phone into Polytool (kiosk)', function () { N.kiosk(!on); }, on ? 'row pick' : 'main row'));
      put(note('Kiosk pins Polytool fullscreen and blocks other apps and the status bar. Tap again to release.'));
      put(key('Remove System mode', function () { form('Remove System mode?', [{ note: 'Polytool stops being Device Owner and can be uninstalled. Turning it on again needs a computer.' }], 'Remove', function () { N.releaseOwner(); }); }, 'row'));
    } else {
      put(note('By default Polytool is an app that also acts as the home screen. To run it as the phone\u2019s system software \u2014 start on boot, kiosk, take over the home \u2014 set it as Device Owner. This is a one-time setup and needs a computer.'));
      put(h2('One-time setup'),
        note('1. Use a fresh or factory-reset phone with no Google or other account added (Device Owner cannot be set otherwise).'),
        note('2. Turn on Developer options and USB debugging, connect the phone to a computer with adb, then run this once:'));
      put(el('input', { value: 'adb shell dpm set-device-owner gr.polytool.app/.AdminReceiver', readonly: true, 'aria-label': 'adb command' }));
      put(note('3. Reopen this screen \u2014 it will show as Device Owner.'),
        note('A full operating-system replacement (a custom ROM) would need a separate build for your exact phone model and is not included here.'));
      if (info.sim) put(key('Simulate: set as Device Owner', function () { N.simOwner(); }, 'main row'));
    }
    onEvt.kiosk = function () { info = JSON.parse(N.info()); draw(); };
    onEvt.resume = function () { info = JSON.parse(N.info()); draw(); };
  }

  /* ---------- device ---------- */
  function device() {
    function y(b) { return b ? 'Yes' : 'No'; }
    status(info.model);
    put(facts([['Model', info.model], ['Android', info.android], ['Infrared emitter', y(info.ir)], ['IR frequencies', info.irRanges.map(function (r) { return r[0] === r[1] ? r[0] / 1000 + ' kHz' : r[0] / 1000 + '–' + r[1] / 1000 + ' kHz'; }).join(', ')],
      ['NFC', info.nfc ? info.nfcOn ? 'Yes' : 'Yes, turned off' : 'No'], ['Mifare Classic', y(info.classic)], ['Bluetooth HID', info.bt ? 'Try it from the menu' : 'No']]),
      h2('What a phone cannot do'), note('These work only with the external box: Sub-GHz, 125 kHz RFID, iButton, GPIO and infrared learning. The box reads cards and keys but does not copy them. Android does not allow copying NFC cards to the phone. U2F and USB-cable Bad USB are not included.'),
      h2('Home screen'), key(info.home ? 'Go back to the usual home screen' : 'Set as home screen', function () { N.chooseHome(); }, 'row'),
      key('System mode (device owner, boot, kiosk)', function () { go('System mode', systemMode); }, 'row'),
      h2('Licence'), note('Based on code and files from the Flipper Zero Firmware, under GPL-3.0. An independent app, not a Flipper Devices product.'));
  }

  document.addEventListener('keydown', function (e) { // arrow keys walk the menu when a keyboard is attached
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('snake')) return;
    var b = [].slice.call(document.querySelectorAll('#main button:not(:disabled)')), i = b.indexOf(document.activeElement); if (!b.length) return;
    e.preventDefault(); b[(i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + b.length) % b.length].focus();
  });

  go('Polytool', function () {
    var tm; function clock() { var d = new Date(), b = N.battery(); status(d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + '  ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + (b > 0 && b <= 100 ? '  Battery ' + b + '%' : '')); }
    clock(); tm = setInterval(clock, 5000); leave = function () { clearInterval(tm); };
    onEvt.resume = draw;
    var cv = el('canvas', { width: 104, height: 92 }), owl = Owl.start(cv, STILL);
    put(el('button', { className: 'owl', type: 'button', 'aria-label': 'Owl', on: { click: function () { owl.poke(); N.vibrate(10); } } }, cv, el('b', { text: Owl.greeting(new Date().getHours()) })));
    leave = function () { clearInterval(tm); owl.stop(); }; onEvt.pause = function () { owl.stop(); };
    if (!info.home) put(key('Set as the phone’s home screen', function () { N.chooseHome(); }, 'main row'));
    put(menu('sub', 'Sub-GHz', '433 and 868 MHz, with the radio box', function () { go('Sub-GHz', subghz); }),
      menu('gpio', 'GPIO', 'Switch the box pins', function () { go('GPIO', gpio); }),
      menu('rfid', 'RFID 125 kHz', 'Read EM4100 cards, with the box', function () { go('RFID 125 kHz', rfidScreen); }),
      menu('ibtn', 'iButton', 'Read Dallas keys, with the box', function () { go('iButton', ibtnScreen); }),
      menu('ir', 'Infrared', 'Device codes, .ir', function () { go('Infrared', irHome); }),
      menu('nfc', 'NFC', 'Read, write, .nfc', function () { go('NFC', nfcHome); }),
      menu('kbd', 'Keyboard and mouse', 'Bluetooth HID', function () { go('Keyboard', keyboard); }),
      menu('txt', 'Scripts', 'Automatic typing, .txt', function () { go('Scripts', scripts); }),
      menu('snake', 'Snake', 'Game', function () { go('Snake', snake); }),
      menu('apps', 'Apps', 'Phone, settings and the rest', function () { go('Apps', apps); }),
      menu('dev', 'My phone', 'What it supports', function () { go('My phone', device); }));
  });
})();
