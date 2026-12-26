/* Stands in for the Android side of the app: same methods, simulated devices. */
{
  const $ = i => document.getElementById(i), send = (e, d = 20) => setTimeout(() => window.onNative(e), d);
  const fs = { 'ir/Living room.ir': IR.serialize([['Power', 2], ['Mute', 15], ['Vol_up', 7], ['Ch_next', 18], ['Vol_dn', 11], ['Ch_prev', 16]].map(([name, command]) => ({ name, type: 'parsed', protocol: 'Samsung32', address: 7, command }))) };
  // television: reacts only when the received pulses match its own codes
  const tv = { on: false, ch: 1, vol: 12, mute: false }, code = c => IR.encode({ protocol: 'Samsung32', address: 7, command: c }, 1, 0).d.join(',');
  const act = { [code(2)]: () => tv.on = !tv.on, [code(15)]: () => tv.mute = !tv.mute, [code(7)]: () => { tv.vol = Math.min(50, tv.vol + 1); tv.mute = false; }, [code(11)]: () => tv.vol = Math.max(0, tv.vol - 1), [code(18)]: () => tv.ch = tv.ch % 9 + 1, [code(16)]: () => tv.ch = (tv.ch + 7) % 9 + 1 };
  const paintTv = () => { $('tv').classList.toggle('on', tv.on); $('ch').textContent = 'CH ' + tv.ch; $('vol').textContent = tv.mute ? 'Mute' : 'Vol ' + tv.vol; $('sky').setAttribute('fill', ['#C3D66E', '#6FA8B8', '#C77B6B', '#7FA96B', '#8583B5', '#CDB65A', '#5E9C8C', '#B06E5C', '#8593A3'][tv.ch - 1]); };
  let hit;
  // laptop: decodes the keyboard and mouse reports
  const pc = { on: false, text: '', x: 50, y: 50, keys: [], vol: 40, note: '' }, map = {};
  for (const c in Keys.CH) map[Keys.CH[c].join()] = c;
  const paintPc = () => { const p = $('pc'); p.className = 'pc' + (pc.on ? '' : ' off'); p.textContent = pc.on ? pc.text + '▏' : 'Waiting for Bluetooth';
    if (pc.on) { p.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 16 22"><path d="M1 1v17l4-4 3 7 3-1-3-7h6z" fill="#111" stroke="#fff"/></svg>'); p.lastChild.style.left = pc.x + '%'; p.lastChild.style.top = pc.y + '%'; }
    p.scrollTop = p.scrollHeight; $('pcT').textContent = pc.on ? pc.note || 'Computer, connected' : 'Computer, not connected'; };
  const NAMES = { 0xB6: 'Previous track', 0xB5: 'Next track', 0xCD: 'Play or pause', 0xE2: 'Mute' };
  function report(id, h) {
    if (!pc.on) return false; const b = h.match(/../g).map(x => parseInt(x, 16)), s = v => v > 127 ? v - 256 : v;
    if (id === 1) { const k = b.slice(2).filter(Boolean);
      k.filter(x => !pc.keys.includes(x)).forEach(x => { const c = map[[x, b[0] & 2]]; if (b[0] & 13) pc.note = 'Key shortcut'; else if (x === 42) pc.text = pc.text.slice(0, -1); else if (c) pc.text += c; else pc.note = 'Key ' + (Object.keys(Keys.KEY).find(n => Keys.KEY[n] === x) || x); }); pc.keys = k; }
    else if (id === 2) { pc.x = Math.max(0, Math.min(95, pc.x + s(b[1]) / 4)); pc.y = Math.max(0, Math.min(90, pc.y + s(b[2]) / 2)); if (b[0]) pc.note = b[0] & 1 ? 'Left click' : 'Right click'; else if (b[3]) pc.note = 'Scroll'; }
    else { const u = b[0] | b[1] << 8; if (u === 0xE9 || u === 0xEA) { pc.vol += u === 0xE9 ? 2 : -2; pc.note = 'Vol ' + pc.vol + '%'; } else if (u) pc.note = NAMES[u] || 'Media key'; }
    paintPc(); return true;
  }
  // Bluetooth switch: the app turns it on for a tool and puts it back afterwards
  let bton = false, offTimer;
  const power = (on) => { clearTimeout(offTimer); if (on) { bton = true; $('bt').textContent = 'Phone Bluetooth: on, turned on by the app'; } else offTimer = setTimeout(() => { bton = false; $('bt').textContent = 'Phone Bluetooth: off again, as before'; }, 3000); };
  // radio box, wireless remote and plug
  const fob = { khz: 433920, key: '95D5D4', te: 400, guard: 30 }; let rx = 0, box = false, meterT, lampOn = false, gen = 0;
  const lamp = (t) => { lampOn = !lampOn; $('lamp').classList.toggle('on', lampOn); $('subT').textContent = 'Wireless plug with a lamp, ' + (lampOn ? 'on' : 'off') + '. ' + t; };
  const RAW = '9000 4500 560 560 560 1690 560 560 560 1690 560 1690 560 1690 560 560 560 39000';
  const bind = (id, line) => { const e = $(id); if (e) e.onclick = () => { if (box) send({ t: 'radioLine', line }); else $('boxT').textContent = 'Open a box tool on the phone first'; }; };
  bind('remote', 'IRRAW 38000 ' + RAW); bind('rcard', 'RFID 1A2B3C4D5E'); bind('ikey', 'IBTN 01DEADBEEFFACE4E');
  $('fob').onclick = () => { lamp('Switched by its own remote'); if (rx === fob.khz) { send({ t: 'radioLine', line: 'RSSI -48' }, 10); send({ t: 'radioLine', line: ['SIG', fob.khz, fob.key, fob.te, fob.guard].join(' ') }, 120); } };
  const gpin = {}; const updLed = () => { const on = !!gpin[13]; $('gled').classList.toggle('on', on); $('gpioT').textContent = 'An LED on pin 13 (' + (on ? 'on' : 'off') + '). Open GPIO'; };
  function radio(l) {
    if (!box) return; const p = l.split(' ');
    if (p[0] === 'SET') { gpin[+p[1]] = +p[2]; updLed(); return; }
    if (p[0] === 'PIN') return;
    if (p[0] === 'GET') { send({ t: 'radioLine', line: 'PIN ' + p[1] + ' ' + (gpin[+p[1]] || 0) }); return; }
    if (p[0] === 'TX') { if (p[2] === fob.key && +p[1] === fob.khz) lamp('Switched by the phone'); send({ t: 'radioLine', line: 'OK TX' }, 500); return; }
    rx = p[0] === 'RX' ? +p[1] : 0; clearInterval(meterT); if (rx) meterT = setInterval(() => window.onNative({ t: 'radioLine', line: 'RSSI ' + (-98 + Math.round(Math.random() * 8)) }), 300);
  }
  // NFC card
  let nfc = ['off', '', ''], rec = [{ kind: 'uri', text: 'https://example.com' }];
  $('card').onclick = () => {
    if (nfc[0] === 'off') { $('cardT').textContent = 'First open on the phone: NFC, Read card'; return; }
    $('card').classList.add('go'); setTimeout(() => $('card').classList.remove('go'), 700); send({ t: 'nfcBusy' });
    if (nfc[0] === 'write') { rec = nfc[1] === 'empty' ? [] : [{ kind: nfc[1], text: nfc[2] }]; send({ t: 'nfcWritten' }, 600); $('cardT').textContent = rec.length ? 'The card now holds: ' + rec[0].text : 'The card is empty'; return; }
    const raw = []; if (rec[0]) { const p = [...new TextEncoder().encode(rec[0].text)], body = rec[0].kind === 'uri' ? [0xD1, 1, p.length + 1, 0x55, 0, ...p] : [0xD1, 1, p.length + 3, 0x54, 2, 0x65, 0x6E, ...p]; raw.push(3, body.length, ...body, 0xFE); } else raw.push(3, 3, 0xD0, 0, 0, 0xFE);
    const pages = ['04 85 92 9B', '8A A0 61 81', 'CA 48 00 00', 'E1 10 12 00']; for (let i = 0; i < 36; i++) pages.push([0, 1, 2, 3].map(k => ('0' + (raw[i * 4 + k] || 0).toString(16)).slice(-2).toUpperCase()).join(' ')); pages.push('00 00 00 BD', '04 00 00 FF', '00 05 00 00', '00 00 00 00', '00 00 00 00');
    send({ t: 'nfc', tag: { uid: '04 85 92 8A A0 61 81', techs: ['NfcA', 'MifareUltralight', 'Ndef'], atqa: '00 44', sak: '00', ndef: { size: 137, writable: true, records: rec }, ultralight: { type: 'NTAG213', pages, version: '00 04 04 02 01 00 0F 03', counters: [0, 0, 0], tearing: ['00', '00', '00'] } } }, 600);
    $('cardT').textContent = 'Read';
  };
  let home = false, tagText = '';
  const APPS = ['Phone', 'Messages', 'Camera', 'Chrome', 'Settings', 'Gallery', 'Clock', 'Calculator'];
  let kind; $('file').onchange = async e => { const f = e.target.files[0]; if (f) send({ t: 'import', kind, name: f.name, text: await f.text() }); e.target.value = ''; };
  window.Native = {
    info: () => JSON.stringify({ model: 'Android phone (simulated)', android: '11', sdk: 30, home, deviceOwner: !!window.OWNER, kiosk: !!window.KIOSK, sim: true, hce: true, ir: true, irRanges: [[30000, 60000]], nfc: true, nfcOn: true, classic: true, bt: true }),
    asset: n => LIB[n], vibrate() {}, keepScreen() {}, openSettings() {}, hidStop() { if (bton) power(false); pc.on = false; paintPc(); },
    irSend(id, f, csv) { $('tv').classList.add('hit'); clearTimeout(hit); hit = setTimeout(() => $('tv').classList.remove('hit'), 90);
      const a = act[csv]; if (a && (tv.on || csv === code(2))) { a(); paintTv(); } $('tvT').textContent = a ? tv.on ? 'The TV reacted' : 'The TV turned off' : 'Not this TV’s code, no reaction'; send({ t: 'ir', id, err: '' }, 70); },
    list: d => JSON.stringify(Object.keys(fs).filter(k => k.startsWith(d + '/')).map(k => k.slice(d.length + 1)).sort()),
    readFile(n) { if (!(n in fs)) throw Error('missing'); return fs[n]; }, writeFile: (n, t) => (fs[n] = t, true), deleteFile: n => delete fs[n],
    importFile(k) { kind = k; $('file').click(); },
    exportFile(n, t) { const m = $('modal'), f = document.createElement('form'); f.innerHTML = '<h3></h3><p class="note">On the phone this is saved as a file. Here you see its content.</p><textarea readonly></textarea><div class="g"><button class="k main" type="submit">Close</button></div>'; f.firstChild.textContent = n; f.querySelector('textarea').value = t; f.onsubmit = e => { e.preventDefault(); m.hidden = true; m.textContent = ''; }; m.textContent = ''; m.append(f); m.hidden = false; },
    nfcMode(...a) { nfc = a; $('cardT').textContent = a[0] === 'off' ? 'Open NFC, Read card' : 'Ready. Tap the card'; },
    hidStart() { send({ t: 'hid', state: 'power', name: '' }); setTimeout(() => power(true), 300); send({ t: 'hid', state: 'ready', name: '' }, 700); },
    radioStart() { const g = ++gen; send({ t: 'radio', state: 'power' }); setTimeout(() => g === gen && power(true), 400); setTimeout(() => { if (g !== gen) return; window.onNative({ t: 'radio', state: 'connecting' }); setTimeout(() => { if (g !== gen) return; box = true; window.onNative({ t: 'radioLine', line: 'POLYTOOL 2 OK SUB GPIO IR RFID IBTN' }); }, 900); }, 700); },
    radioStop() { gen++; box = false; rx = 0; clearInterval(meterT); for (const k in gpin) gpin[k] = 0; updLed(); power(false); }, radioSend: radio,
    hidDevices: () => JSON.stringify([{ name: 'Test computer', addr: 'Tap to connect', major: 256 }]),
    hidConnect() { pc.on = true; paintPc(); send({ t: 'hid', state: 'connected', name: 'Test computer' }, 300); }, hidDisconnect() { pc.on = false; paintPc(); send({ t: 'hid', state: 'ready', name: '' }); },
    battery: () => 82, apps: () => send({ t: 'apps', list: APPS.map(n => ({ n, c: n })) }), openApp: n => send({ t: 'toast', msg: 'On the phone this would open: ' + n }),
    simOwner() { window.OWNER = true; send({ t: 'resume' }); send({ t: 'toast', msg: 'Simulation: now Device Owner.' }, 60); },
    releaseOwner() { window.OWNER = window.KIOSK = false; send({ t: 'kiosk', on: false }); },
    kiosk(on) { if (!window.OWNER) { send({ t: 'toast', msg: 'Not Device Owner yet.' }); return; } window.KIOSK = on; send({ t: 'kiosk', on }); },
    chooseHome() { home = !home; send({ t: 'resume' }); send({ t: 'toast', msg: home ? 'Simulation: this is now the home screen.' : 'Simulation: back to the usual home screen.' }, 60); },
    tag(k, t) { tagText = k === 'off' ? '' : t; $('cardT').textContent = tagText ? 'The phone is sharing: ' + tagText : 'Open NFC, Read card'; return ''; },
    hidDiscoverable: () => send({ t: 'toast', msg: 'Here, tap “Test computer” directly.' }), hidReport: report
  };
  // on narrow screens show the device that the open screen talks to
  const seen = new MutationObserver(() => { const t = $('title').textContent, s = /Sub-GHz|Saved signals/.test(t) ? 'sub' : /GPIO/.test(t) ? 'gpio' : /Learn infrared|RFID|iButton/.test(t) ? 'box' : /NFC/.test(t) ? 'nfc' : /Keyboard|Scripts|Run/.test(t) ? 'pc' : /Polytool|Infrared/.test(t) ? 'tv' : ''; if (s) document.querySelectorAll('[data-s]').forEach(e => e.classList.toggle('now', e.dataset.s === s)); });
  seen.observe($('title'), { childList: true }); paintTv(); paintPc();
}
