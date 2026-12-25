package gr.polytool.app;

import android.nfc.cardemulation.HostApduService;
import android.os.Bundle;

/** Answers readers while the "phone as tag" screen is open. */
public class TagService extends HostApduService {
    static volatile byte[] ndef; // null: off
    static volatile Runnable onRead;
    private final Type4 tag = new Type4();
    @Override public byte[] processCommandApdu(byte[] c, Bundle extras) {
        byte[] r = tag.process(c, ndef);
        Runnable f = onRead;
        if (f != null && c != null && c.length > 1 && (c[1] & 255) == 0xB0 && r.length > 4) f.run();
        return r;
    }
    @Override public void onDeactivated(int reason) { tag.reset(); }
}
