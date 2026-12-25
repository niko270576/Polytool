package gr.polytool.app;

final class Hex {
    static String of(byte[] b) {
        StringBuilder s = new StringBuilder();
        if (b != null) for (byte x : b) { if (s.length() > 0) s.append(' '); s.append(String.format("%02X", x & 255)); }
        return s.toString();
    }
    static byte[] parse(String s) {
        s = s.replace(" ", "");
        byte[] b = new byte[s.length() / 2];
        for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(s.substring(2 * i, 2 * i + 2), 16);
        return b;
    }
}
