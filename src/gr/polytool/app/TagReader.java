package gr.polytool.app;

import android.nfc.*;
import android.nfc.tech.*;
import org.json.*;
import java.io.IOException;
import java.util.*;

/** Reads a tag into JSON and writes NDEF messages. Runs on the NFC callback thread. */
final class TagReader {
    static final String[] DEFAULT_KEYS = {"FFFFFFFFFFFF", "A0A1A2A3A4A5", "D3F7D3F7D3F7", "000000000000"};

    static JSONObject read(Tag tag, String userKeys) throws JSONException {
        JSONObject o = new JSONObject();
        o.put("uid", Hex.of(tag.getId()));
        JSONArray techs = new JSONArray();
        List<String> names = new ArrayList<String>();
        for (String t : tag.getTechList()) { String n = t.substring(t.lastIndexOf('.') + 1); names.add(n); techs.put(n); }
        o.put("techs", techs);
        NfcA a = NfcA.get(tag);
        if (a != null) {
            byte[] q = a.getAtqa();
            o.put("atqa", String.format("%02X %02X", q[1] & 255, q[0] & 255)); // the .nfc format is MSB first
            o.put("sak", String.format("%02X", a.getSak() & 255));
        }
        NfcB b = NfcB.get(tag);
        if (b != null) { o.put("appData", Hex.of(b.getApplicationData())); o.put("protInfo", Hex.of(b.getProtocolInfo())); }
        NfcF f = NfcF.get(tag);
        if (f != null) { o.put("systemCode", Hex.of(f.getSystemCode())); o.put("pmm", Hex.of(f.getManufacturer())); }
        NfcV v = NfcV.get(tag);
        if (v != null) o.put("dsfid", String.format("%02X", v.getDsfId() & 255));
        IsoDep d = IsoDep.get(tag);
        if (d != null) o.put("historical", Hex.of(d.getHistoricalBytes() != null ? d.getHistoricalBytes() : d.getHiLayerResponse()));

        Ndef ndef = Ndef.get(tag);
        if (ndef != null) {
            JSONObject n = new JSONObject();
            n.put("size", ndef.getMaxSize()); n.put("writable", ndef.isWritable());
            n.put("records", records(ndef.getCachedNdefMessage()));
            o.put("ndef", n);
        }
        MifareClassic mc = MifareClassic.get(tag);
        // SAK 00 with a 7 byte UID is Ultralight/NTAG, also where the stack does not list MifareUltralight.
        if (mc != null) classic(mc, userKeys, o);
        else if (a != null && a.getSak() == 0 && tag.getId().length == 7) ultralight(a, o);
        return o;
    }

    static JSONArray records(NdefMessage m) throws JSONException {
        JSONArray out = new JSONArray();
        if (m == null) return out;
        for (NdefRecord r : m.getRecords()) {
            JSONObject j = new JSONObject();
            byte[] p = r.getPayload();
            if (r.toUri() != null) { j.put("kind", "uri"); j.put("text", r.toUri().toString()); }
            else if (r.getTnf() == NdefRecord.TNF_WELL_KNOWN && Arrays.equals(r.getType(), NdefRecord.RTD_TEXT)
                    && p.length > 0 && p.length >= 1 + (p[0] & 63)) {
                int skip = 1 + (p[0] & 63);
                j.put("kind", "text");
                j.put("text", new String(p, skip, p.length - skip, java.nio.charset.Charset.forName((p[0] & 128) != 0 ? "UTF-16" : "UTF-8")));
            } else {
                j.put("kind", r.toMimeType() != null ? r.toMimeType() : "data");
                j.put("text", Hex.of(p.length > 256 ? Arrays.copyOf(p, 256) : p));
            }
            out.put(j);
        }
        return out;
    }

    /** Sends one command; a tag that rejects one drops the field, so reconnect for the next. */
    private static byte[] ask(NfcA a, int... cmd) {
        byte[] c = new byte[cmd.length];
        for (int i = 0; i < c.length; i++) c[i] = (byte) cmd[i];
        try { if (!a.isConnected()) a.connect(); return a.transceive(c); }
        catch (IOException e) { close(a); return null; }
    }

    private static void ultralight(NfcA a, JSONObject o) throws JSONException {
        try {
            byte[] ver = ask(a, 0x60);
            if (ver != null && ver.length != 8) ver = null;
            int total = 16, counters = 0; String type = "Mifare Ultralight";
            if (ver != null) {
                boolean ntag = ver[2] == 4; int size = ver[6] & 255;
                type = null;
                if (ntag && ver[4] == 1) {
                    if (size == 0x0F) { type = "NTAG213"; total = 45; }
                    else if (size == 0x11) { type = "NTAG215"; total = 135; }
                    else if (size == 0x13) { type = "NTAG216"; total = 231; }
                } else if (ver[2] == 3) {
                    if (size == 0x0B) { type = "Mifare Ultralight 11"; total = 20; counters = 3; }
                    else if (size == 0x0E) { type = "Mifare Ultralight 21"; total = 41; counters = 3; }
                }
                if (type == null) total = 45; // unknown family: show what can be read, do not claim a type
            } else {
                byte[] r = ask(a, 0x30, 41); // 42 pages without GET_VERSION is NTAG203
                byte[] first = ask(a, 0x30, 0);
                if (r != null && r.length == 16 && first != null && first.length == 16) {
                    byte[] beyond = ask(a, 0x30, 43);
                    if (beyond == null || beyond.length != 16) { type = "NTAG203"; total = 42; }
                    else { type = null; total = 48; } // for instance Ultralight C
                }
            }
            JSONArray pages = new JSONArray();
            for (int p = 0; p < total; p += 4) {
                byte[] r = ask(a, 0x30, p);
                for (int i = 0; i < 4 && p + i < total; i++)
                    pages.put(r != null && r.length == 16 ? Hex.of(Arrays.copyOfRange(r, 4 * i, 4 * i + 4)) : JSONObject.NULL);
                if (r == null && p == 0) return; // tag gone
            }
            JSONObject u = new JSONObject();
            if (type != null) u.put("type", type);
            u.put("pages", pages);
            if (ver != null) {
                u.put("version", Hex.of(ver));
                byte[] sig = ask(a, 0x3C, 0);
                if (sig != null && sig.length == 32) u.put("signature", Hex.of(sig));
                JSONArray cs = new JSONArray(), ts = new JSONArray();
                for (int i = 0; i < 3; i++) {
                    byte[] c = i < counters ? ask(a, 0x39, i) : null, t = i < counters ? ask(a, 0x3E, i) : null;
                    cs.put(c != null && c.length == 3 ? (c[0] & 255) | (c[1] & 255) << 8 | (c[2] & 255) << 16 : 0);
                    ts.put(t != null && t.length == 1 ? Hex.of(t) : "00");
                }
                u.put("counters", cs); u.put("tearing", ts);
            }
            o.put("ultralight", u);
        } finally { close(a); }
    }

    private static void classic(MifareClassic mc, String userKeys, JSONObject o) throws JSONException {
        LinkedHashSet<String> keys = new LinkedHashSet<String>(Arrays.asList(DEFAULT_KEYS));
        for (String k : userKeys.split("[\\s,;]+")) if (k.matches("[0-9A-Fa-f]{12}")) keys.add(k.toUpperCase(Locale.ROOT));
        JSONObject c = new JSONObject();
        String[] blocks = new String[mc.getBlockCount()];
        int open = 0; boolean lost = false;
        try {
            mc.connect();
            for (int s = 0; s < mc.getSectorCount() && !lost; s++) {
                String ka = null, kb = null; 
                int start = mc.sectorToBlock(s), n = mc.getBlockCountInSector(s);
                for (int side = 0; side < 2 && !lost; side++) for (String k : keys) {
                    try {
                        byte[] key = Hex.parse(k);
                        if (!(side == 0 ? mc.authenticateSectorWithKeyA(s, key) : mc.authenticateSectorWithKeyB(s, key))) continue;
                        if (side == 0) ka = k; else kb = k;
                        for (int i = 0; i < n; i++) if (blocks[start + i] == null) {
                            try { blocks[start + i] = Hex.of(Arrays.copyOf(mc.readBlock(start + i), 16)); }
                            catch (TagLostException e) { lost = true; break; }
                            catch (IOException e) { // this key may not read this block; authenticate again for the rest
                                if (!(side == 0 ? mc.authenticateSectorWithKeyA(s, key) : mc.authenticateSectorWithKeyB(s, key))) break;
                            }
                        }
                        break;
                    } catch (TagLostException e) { lost = true; break; }
                    catch (IOException e) { try { mc.close(); mc.connect(); } catch (IOException e2) { lost = true; break; } }
                }
                if (ka != null || kb != null) open++;
                int t = start + n - 1; // the tag never returns key A, and may mask key B
                if (blocks[t] != null || ka != null || kb != null) {
                    String[] q = new String[16];
                    Arrays.fill(q, "??");
                    if (blocks[t] != null) { String[] r = blocks[t].split(" "); for (int i = 6; i < 10; i++) q[i] = r[i]; }
                    if (ka != null) for (int i = 0; i < 6; i++) q[i] = ka.substring(2 * i, 2 * i + 2);
                    if (kb != null) for (int i = 0; i < 6; i++) q[10 + i] = kb.substring(2 * i, 2 * i + 2);
                    StringBuilder sb = new StringBuilder();
                    for (String x : q) sb.append(sb.length() > 0 ? " " : "").append(x);
                    blocks[t] = sb.toString();
                }
            }
        } catch (IOException e) { lost = true; }
        finally { close(mc); }
        JSONArray b = new JSONArray();
        for (String x : blocks) b.put(x == null ? JSONObject.NULL : x);
        c.put("size", mc.getSize()); c.put("sectors", mc.getSectorCount()); c.put("open", open);
        c.put("lost", lost); c.put("blocks", b);
        o.put("classic", c);
    }

    static void write(Tag tag, String kind, String text) throws Exception {
        NdefMessage m = message(kind, text);
        writeMessage(tag, m);
    }

    static NdefMessage message(String kind, String text) {
        return new NdefMessage(kind.equals("uri") ? NdefRecord.createUri(text)
                : kind.equals("text") ? NdefRecord.createTextRecord("en", text)
                : new NdefRecord(NdefRecord.TNF_EMPTY, null, null, null));
    }

    private static void writeMessage(Tag tag, NdefMessage m) throws Exception {
        Ndef n = Ndef.get(tag);
        if (n != null) {
            try {
                n.connect();
                if (!n.isWritable()) throw new Exception("The tag is locked.");
                if (n.getMaxSize() < m.toByteArray().length) throw new Exception("Too long: the tag holds " + n.getMaxSize() + " bytes.");
                n.writeNdefMessage(m);
            } finally { close(n); }
            return;
        }
        NdefFormatable nf = NdefFormatable.get(tag);
        if (nf == null) throw new Exception("This card does not accept NDEF.");
        try { nf.connect(); nf.format(m); } finally { close(nf); }
    }

    private static void close(TagTechnology t) { try { t.close(); } catch (Exception e) { /* already gone */ } }
}
