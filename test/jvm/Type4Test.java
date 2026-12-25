package gr.polytool.app;
/** Plays the reader's side of a Type 4 NDEF read. */
public class Type4Test {
    static byte[] get(Type4 t, String s, byte[] n) { return t.process(Hex.parse(s), n); }
    static void ck(boolean b, String m) { if (!b) throw new AssertionError(m); }
    public static void main(String[] a) {
        for (int size : new int[]{0, 1, 20, 243, 244, 245, 246, 500, 2048}) {
            byte[] n = new byte[size]; new java.util.Random(size).nextBytes(n);
            Type4 t = new Type4();
            ck(Hex.of(get(t, "00A4000C02E104", n)).equals("69 85"), "file before app");
            ck(Hex.of(get(t, "00A4040007D276000085010100", n)).equals("90 00"), "aid");
            ck(Hex.of(get(t, "00A4000C02E103", n)).equals("90 00"), "cc");
            byte[] cc = get(t, "00B000000F", n); ck(cc.length == 17 && cc[1] == 15 && cc[9] == (byte) 0xE1 && cc[10] == 4 && cc[14] == (byte) 0xFF, "cc body " + Hex.of(cc));
            ck((((cc[11] & 255) << 8) | (cc[12] & 255)) >= size + 2, "cc size");
            get(t, "00A4000C02E104", n);
            byte[] l = get(t, "00B0000002", n); int len = (l[0] & 255) << 8 | l[1] & 255; ck(len == size && l.length == 4, "len");
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            while (o.size() < len) { byte[] r = get(t, String.format("00B0%04X%02X", 2 + o.size(), Math.min(0xF6, len - o.size())), n); ck(r[r.length - 2] == (byte) 0x90 && r.length > 2, "sw"); o.write(r, 0, r.length - 2); }
            ck(java.util.Arrays.equals(o.toByteArray(), n), "body");
            ck(Hex.of(get(t, "00D6000001AA", n)).equals("6D 00"), "write refused");
        }
        ck(Hex.of(get(new Type4(), "00A4040007D2760000850101", null)).equals("6A 82"), "off");
        ck(Hex.of(get(new Type4(), "00A404", null)).equals("6D 00"), "short");
        System.out.println("type4 ok");
    }
}
