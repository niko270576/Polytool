package gr.polytool.app;

import android.bluetooth.*;
import android.content.Context;
import java.util.concurrent.Executor;

/** Makes the phone a Bluetooth keyboard, mouse and media remote (Android 9+). */
final class HidLink {
    interface Listener { void onState(String state, String name); }
    static final int HID_DEVICE = 19;
    // Report 1: keyboard, 2: mouse, 3: consumer control
    static final byte[] DESC = Hex.parse(
        "05 01 09 06 A1 01 85 01 05 07 19 E0 29 E7 15 00 25 01 75 01 95 08 81 02 95 01 75 08 81 01"
      + "05 08 19 01 29 05 95 05 75 01 91 02 95 01 75 03 91 01"
      + "95 06 75 08 15 00 26 FF 00 05 07 19 00 29 FF 81 00 C0"
      + "05 01 09 02 A1 01 85 02 09 01 A1 00 05 09 19 01 29 03 15 00 25 01 95 03 75 01 81 02 95 01 75 05 81 01"
      + "05 01 09 30 09 31 09 38 15 81 25 7F 75 08 95 03 81 06 C0 C0"
      + "05 0C 09 01 A1 01 85 03 15 00 26 FF 03 19 00 2A FF 03 75 10 95 01 81 00 C0");
    private final Context ctx; private final Listener out; private final Executor main;
    private BluetoothHidDevice hid; private volatile BluetoothDevice host; private boolean wanted, asked, registered;

    private final BtPower power;
    HidLink(Context c, Executor main, BtPower p, Listener l) { ctx = c; this.main = main; power = p; out = l; }

    void start() {
        wanted = true;
        BluetoothAdapter ad = BluetoothAdapter.getDefaultAdapter();
        if (ad == null) { open(); return; }
        power.keep();
        if (ad.isEnabled()) { open(); return; }
        out.onState("power", "");
        new Thread() { @Override public void run() {
            power.ensure();
            main.execute(new Runnable() { @Override public void run() { if (wanted) open(); } });
        } }.start();
    }

    private void open() {
        BluetoothAdapter ad = BluetoothAdapter.getDefaultAdapter();
        if (ad == null) { out.onState("none", ""); return; }
        if (!ad.isEnabled()) { out.onState("off", ""); return; }
        if (hid != null) { register(); return; }
        if (asked) return;
        asked = ad.getProfileProxy(ctx, new BluetoothProfile.ServiceListener() {
            @Override public void onServiceConnected(int p, BluetoothProfile proxy) { asked = false; hid = (BluetoothHidDevice) proxy; if (wanted) register(); }
            @Override public void onServiceDisconnected(int p) { asked = false; registered = false; hid = null; host = null; out.onState("closed", ""); }
        }, HID_DEVICE);
        if (!asked) out.onState("unsupported", "");
    }

    private void register() {
        BluetoothHidDeviceAppSdpSettings s = new BluetoothHidDeviceAppSdpSettings("Polytool", "Keyboard and mouse", "Polytool", (byte) 0xC0, DESC);
        if (host != null) { out.onState("connected", name(host)); return; }
        if (registered) { out.onState("ready", ""); return; }
        if (!hid.registerApp(s, null, null, main, cb)) out.onState("failed", "");
    }

    private final BluetoothHidDevice.Callback cb = new BluetoothHidDevice.Callback() {
        @Override public void onAppStatusChanged(BluetoothDevice d, boolean on) {
            registered = on;
            if (!on) host = null;
            out.onState(on ? "ready" : "closed", "");
        }
        @Override public void onConnectionStateChanged(BluetoothDevice d, int st) {
            if (st == BluetoothProfile.STATE_CONNECTED) { host = d; out.onState("connected", name(d)); }
            else if (st == BluetoothProfile.STATE_CONNECTING) out.onState("connecting", name(d));
            else if (st == BluetoothProfile.STATE_DISCONNECTED) { host = null; out.onState("ready", ""); }
        }
        @Override public void onGetReport(BluetoothDevice d, byte type, byte id, int size) {
            if (hid != null) hid.replyReport(d, type, id, new byte[id == 1 ? 8 : id == 2 ? 4 : 2]);
        }
    };

    static String name(BluetoothDevice d) { return d.getName() == null ? d.getAddress() : d.getName(); }
    boolean connect(String addr) { return hid != null && hid.connect(BluetoothAdapter.getDefaultAdapter().getRemoteDevice(addr)); }
    void disconnect() { if (hid != null && host != null) hid.disconnect(host); }
    boolean send(int id, String hex) { BluetoothDevice d = host; return hid != null && d != null && hid.sendReport(d, id, Hex.parse(hex)); }
    void stop(boolean restore) {
        wanted = false;
        if (hid != null) {
            if (host != null) hid.disconnect(host);
            hid.unregisterApp();
            BluetoothAdapter.getDefaultAdapter().closeProfileProxy(HID_DEVICE, (BluetoothProfile) hid);
        }
        hid = null; host = null; registered = false;
        if (restore) power.restoreSoon();
    }
}
