package gr.polytool.app;

import java.util.Arrays;

/** A read-only NFC Forum Type 4 tag. Plain Java, so it can be tested without a phone. */
final class Type4 {
    static final byte[] AID = Hex.parse("D2760000850101"), OK = Hex.parse("9000"), NOT_FOUND = Hex.parse("6A82"),
        BAD_RANGE = Hex.parse("6B00"), UNSUPPORTED = Hex.parse("6D00"), NOT_SELECTED = Hex.parse("6985");
    static final int MAX = 2048;
    private int file; // 0 none, 1 application, 0xE103 capability container, 0xE104 NDEF

    void reset() { file = 0; }

    byte[] process(byte[] c, byte[] ndef) {
        if (c == null || c.length < 4) return UNSUPPORTED;
        int ins = c[1] & 255, p1 = c[2] & 255, p2 = c[3] & 255;
        if (ins == 0xA4) {
            int n = c.length > 4 ? c[4] & 255 : 0;
            if (c.length < 5 + n) return NOT_FOUND;
            byte[] id = Arrays.copyOfRange(c, 5, 5 + n);
            if (p1 == 4) { if (ndef == null || !Arrays.equals(id, AID)) return NOT_FOUND; file = 1; return OK; }
            if (file == 0) return NOT_SELECTED;
            int f = n == 2 ? (id[0] & 255) << 8 | id[1] & 255 : 0;
            if (f != 0xE103 && f != 0xE104) return NOT_FOUND;
            file = f; return OK;
        }
        if (ins != 0xB0) return UNSUPPORTED;
        if (file < 0xE103 || ndef == null) return NOT_SELECTED;
        byte[] data;
        if (file == 0xE103) data = Hex.parse("000F2000F600F60406E104" + String.format("%04X", MAX + 2) + "00FF");
        else {
            data = new byte[ndef.length + 2];
            data[0] = (byte) (ndef.length >> 8); data[1] = (byte) ndef.length;
            System.arraycopy(ndef, 0, data, 2, ndef.length);
        }
        int off = p1 << 8 | p2, len = c.length > 4 ? c[4] & 255 : 0;
        if (len == 0) len = 256;
        if (off >= data.length) return BAD_RANGE;
        int end = Math.min(data.length, off + Math.min(len, 0xF6));
        byte[] r = Arrays.copyOf(Arrays.copyOfRange(data, off, end), end - off + 2);
        r[end - off] = (byte) 0x90;
        return r;
    }
}
