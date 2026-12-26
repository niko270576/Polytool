package gr.polytool.app;

import android.app.Activity;
import android.bluetooth.*;
import android.content.*;
import android.content.pm.*;
import android.hardware.ConsumerIrManager;
import android.net.Uri;
import android.nfc.*;
import android.nfc.cardemulation.CardEmulation;
import android.app.admin.DevicePolicyManager;
import android.os.*;
import android.provider.OpenableColumns;
import android.view.WindowManager;
import android.webkit.*;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

public class MainActivity extends Activity {
    private static final int OPEN = 1, SAVE = 2, PERM = 3, HOME = 4;
    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService irThread = Executors.newSingleThreadExecutor();
    private ConsumerIrManager ir;
    private NfcAdapter nfc;
    private HidLink hid;
    private final BtPower power = new BtPower();
    private RadioLink radio;
    private boolean visiting; // a settings screen we opened ourselves
    private DevicePolicyManager dpm;
    private ComponentName admin;
    private boolean resumed;
    private volatile String nfcMode = "off", nfcA = "", nfcB = "";
    private String openKind = "", saveText = "";
    private Runnable afterPerm;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        dpm = (DevicePolicyManager) getSystemService(DEVICE_POLICY_SERVICE);
        admin = new ComponentName(this, AdminReceiver.class);
        ir = (ConsumerIrManager) getSystemService(CONSUMER_IR_SERVICE);
        nfc = NfcAdapter.getDefaultAdapter(this);
        if (Build.VERSION.SDK_INT >= 28) hid = new HidLink(this, new Executor() {
            @Override public void execute(Runnable r) { ui.post(r); }
        }, power, new HidLink.Listener() {
            @Override public void onState(String st, String name) { emit("hid", "state", st, "name", name); }
        });
        radio = new RadioLink(power, new RadioLink.Listener() {
            @Override public void onState(String st) { emit("radio", "state", st); }
            @Override public void onLine(String l) { emit("radioLine", "line", l); }
        });
        web = new WebView(this);
        web.setBackgroundColor(0xFF0B0D0A);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setTextZoom(100);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; } // only the bundled page
        });
        web.addJavascriptInterface(new Bridge(), "Native");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override protected void onResume() {
        super.onResume(); resumed = true; web.onResume(); applyNfc();
        if (isOwner() && kioskWanted() && lockState() == 0) startKiosk();
        emit("resume");
    }
    @Override protected void onNewIntent(Intent i) { // the Home button, while already in front
        super.onNewIntent(i);
        if (i.hasCategory(Intent.CATEGORY_HOME)) emit("home");
    }
    private boolean isHome() {
        ResolveInfo r = getPackageManager().resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY);
        return r != null && r.activityInfo != null && getPackageName().equals(r.activityInfo.packageName);
    }
    private void homeSettings() {
        try { startActivity(new Intent("android.settings.HOME_SETTINGS")); }
        catch (ActivityNotFoundException e) { startActivity(new Intent("android.settings.SETTINGS")); }
    }
    private boolean isOwner() { return dpm != null && dpm.isDeviceOwnerApp(getPackageName()); }
    private int lockState() {
        try { return ((android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE)).getLockTaskModeState(); }
        catch (RuntimeException e) { return 0; }
    }
    private boolean kioskWanted() { try { return N_readKiosk(); } catch (Exception e) { return false; } }
    private boolean N_readKiosk() throws java.io.IOException { File f = file("kiosk.txt"); return f.exists() && "1".equals(slurp(new java.io.FileInputStream(f), 8).trim()); }
    private void setPersistentHome(boolean on) {
        try {
            IntentFilter f = new IntentFilter(Intent.ACTION_MAIN);
            f.addCategory(Intent.CATEGORY_HOME); f.addCategory(Intent.CATEGORY_DEFAULT);
            if (on) dpm.addPersistentPreferredActivity(admin, f, new ComponentName(this, MainActivity.class));
            else dpm.clearPackagePersistentPreferredActivities(admin, getPackageName());
        } catch (RuntimeException e) { /* needs device owner */ }
    }
    private void startKiosk() {
        try { dpm.setLockTaskPackages(admin, new String[]{ getPackageName() }); } catch (RuntimeException e) { return; }
        setPersistentHome(true);
        try { startLockTask(); } catch (RuntimeException e) { /* already pinned */ }
    }
    private void setTag(byte[] ndef) {
        TagService.ndef = ndef;
        if (nfc == null || !getPackageManager().hasSystemFeature("android.hardware.nfc.hce")) return;
        try {
            CardEmulation ce = CardEmulation.getInstance(nfc);
            if (ndef != null && resumed) ce.setPreferredService(this, new ComponentName(this, TagService.class)); else ce.unsetPreferredService(this);
        } catch (RuntimeException e) { /* the service still answers by its AID */ }
    }
    @Override protected void onPause() {
        setTag(null);
        resumed = false; emit("pause");
        if (nfc != null) nfc.disableReaderMode(this);
        super.onPause();
    }
    /** Leaving the app ends every session and puts Bluetooth back as it was. */
    @Override protected void onStop() {
        super.onStop();
        boolean restore = !visiting;
        visiting = false;
        if (hid != null) hid.stop(restore);
        radio.stop(restore);
        emit("hid", "state", "closed", "name", ""); emit("radio", "state", "closed");
    }
    @Override protected void onDestroy() { power.restore(); irThread.shutdownNow(); web.destroy(); super.onDestroy(); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.onBack?window.onBack():false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"true".equals(v) && !isHome()) moveTaskToBack(true); }
        });
    }

    /** Sends an event to the page: emit(type, key, value, ...). */
    private void emit(String type, Object... kv) {
        final JSONObject o = new JSONObject();
        try { o.put("t", type); for (int i = 0; i + 1 < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); }
        catch (JSONException e) { return; }
        ui.post(new Runnable() { @Override public void run() { web.evaluateJavascript("window.onNative&&window.onNative(" + o + ")", null); } });
    }

    private void applyNfc() {
        if (nfc == null || !resumed) return;
        if (nfcMode.equals("off")) { nfc.disableReaderMode(this); return; }
        Bundle b = new Bundle();
        b.putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 1000);
        nfc.enableReaderMode(this, new NfcAdapter.ReaderCallback() {
            @Override public void onTagDiscovered(Tag tag) {
                String mode = nfcMode, a = nfcA, b = nfcB;
                if (mode.equals("off")) return;
                emit("nfcBusy");
                try {
                    if (mode.equals("read")) emit("nfc", "tag", TagReader.read(tag, a));
                    else { TagReader.write(tag, a, b); emit("nfcWritten"); }
                } catch (Exception e) {
                    String m = e.getMessage();
                    emit("nfcError", "msg", e instanceof IOException || e instanceof FormatException || m == null || e instanceof RuntimeException
                        ? "The card was removed or did not answer. Keep it still and try again." : m);
                }
            }
        }, NfcAdapter.FLAG_READER_NFC_A | NfcAdapter.FLAG_READER_NFC_B | NfcAdapter.FLAG_READER_NFC_F | NfcAdapter.FLAG_READER_NFC_V, b);
    }

    private File file(String name) throws IOException {
        File root = new File(getFilesDir(), "data").getCanonicalFile(), f = new File(root, name).getCanonicalFile();
        if (!f.getPath().startsWith(root.getPath() + File.separator)) throw new IOException("bad path");
        return f;
    }
    private static String slurp(InputStream in, int max) throws IOException {
        try {
            ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; int n;
            while ((n = in.read(b)) > 0) { o.write(b, 0, n); if (o.size() > max) throw new IOException("The file is too large."); }
            return o.toString("UTF-8");
        } finally { in.close(); }
    }

    private void withBtPermission(Runnable r) {
        if (Build.VERSION.SDK_INT >= 31) {
            String c = "android.permission.BLUETOOTH_CONNECT", a = "android.permission.BLUETOOTH_ADVERTISE";
            if (checkSelfPermission(c) != PackageManager.PERMISSION_GRANTED || checkSelfPermission(a) != PackageManager.PERMISSION_GRANTED) {
                afterPerm = r; requestPermissions(new String[]{c, a}, PERM); return;
            }
        }
        r.run();
    }
    @Override public void onRequestPermissionsResult(int code, String[] p, int[] g) {
        if (code != PERM || afterPerm == null) return;
        Runnable r = afterPerm; afterPerm = null;
        if (g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED) r.run(); else { emit("hid", "state", "denied", "name", ""); emit("radio", "state", "denied"); }
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req == HOME) { if (!isHome()) homeSettings(); return; }
        if (res != RESULT_OK || data == null || data.getData() == null) return;
        Uri u = data.getData();
        try {
            if (req == OPEN) {
                String name = "import";
                Cursor c = new Cursor(u);
                if (c.name != null) name = c.name;
                emit("import", "kind", openKind, "name", name, "text", slurp(getContentResolver().openInputStream(u), 4 << 20));
            } else if (req == SAVE) {
                OutputStream o = getContentResolver().openOutputStream(u, "wt");
                try { o.write(saveText.getBytes("UTF-8")); } finally { o.close(); }
                emit("toast", "msg", "File saved.");
            }
        } catch (Exception e) { emit("toast", "msg", "Could not open the file: " + e.getMessage()); }
    }
    private final class Cursor {
        String name;
        Cursor(Uri u) {
            android.database.Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null);
            if (c != null) try { if (c.moveToFirst()) name = c.getString(0); } finally { c.close(); }
        }
    }

    /** Called from the page on a background thread. */
    private final class Bridge {
        @JavascriptInterface public String info() throws JSONException {
            JSONObject o = new JSONObject();
            o.put("model", Build.MANUFACTURER + " " + Build.MODEL).put("android", Build.VERSION.RELEASE).put("sdk", Build.VERSION.SDK_INT);
            boolean has = ir != null && ir.hasIrEmitter();
            o.put("ir", has);
            JSONArray r = new JSONArray();
            ConsumerIrManager.CarrierFrequencyRange[] fr = has ? ir.getCarrierFrequencies() : null;
            if (fr != null) for (ConsumerIrManager.CarrierFrequencyRange x : fr) r.put(new JSONArray().put(x.getMinFrequency()).put(x.getMaxFrequency()));
            o.put("irRanges", r).put("nfc", nfc != null).put("nfcOn", nfc != null && nfc.isEnabled());
            o.put("classic", getPackageManager().hasSystemFeature("com.nxp.mifare"));
            o.put("home", isHome()).put("hce", getPackageManager().hasSystemFeature("android.hardware.nfc.hce"));
            o.put("deviceOwner", isOwner()).put("kiosk", isOwner() && kioskWanted());
            o.put("bt", BluetoothAdapter.getDefaultAdapter() != null && Build.VERSION.SDK_INT >= 28);
            return o.toString();
        }
        @JavascriptInterface public String asset(String name) throws IOException { return slurp(getAssets().open(name), 4 << 20); }

        @JavascriptInterface public void irSend(final int id, final int freq, final String csv) {
            irThread.execute(new Runnable() { @Override public void run() {
                String err = "";
                try {
                    String[] p = csv.split(","); int[] d = new int[p.length];
                    for (int i = 0; i < d.length; i++) d[i] = Integer.parseInt(p[i]);
                    if (ir == null || !ir.hasIrEmitter()) err = "This phone has no infrared emitter.";
                    else ir.transmit(freq, d);
                } catch (Exception e) { err = "The signal was not sent: " + e.getMessage(); }
                emit("ir", "id", id, "err", err);
            }});
        }

        @JavascriptInterface public String list(String dir) throws IOException {
            String[] n = file(dir).list();
            if (n == null) n = new String[0];
            Arrays.sort(n);
            return new JSONArray(Arrays.asList(n)).toString();
        }
        @JavascriptInterface public String readFile(String name) throws IOException { return slurp(new FileInputStream(file(name)), 4 << 20); }
        @JavascriptInterface public boolean writeFile(String name, String text) {
            try {
                File f = file(name), t = new File(f.getPath() + ".tmp"); f.getParentFile().mkdirs();
                FileOutputStream o = new FileOutputStream(t);
                try { o.write(text.getBytes("UTF-8")); o.getFD().sync(); } finally { o.close(); }
                return t.renameTo(f);
            } catch (IOException e) { return false; }
        }
        @JavascriptInterface public boolean deleteFile(String name) throws IOException { return file(name).delete(); }

        @JavascriptInterface public void importFile(String kind) {
            openKind = kind;
            pick(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN);
        }
        @JavascriptInterface public void exportFile(String name, String text) {
            saveText = text;
            pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name), SAVE);
        }
        private void pick(final Intent i, final int code) {
            ui.post(new Runnable() { @Override public void run() {
                try { startActivityForResult(i, code); } catch (ActivityNotFoundException e) { emit("toast", "msg", "No file app was found."); }
            }});
        }

        @JavascriptInterface public void nfcMode(final String mode, final String a, final String b) {
            ui.post(new Runnable() { @Override public void run() { nfcA = a; nfcB = b; nfcMode = mode; applyNfc(); } });
        }
        @JavascriptInterface public void openSettings(final String which) {
            ui.post(new Runnable() { @Override public void run() {
                visiting = true;
                try { startActivity(new Intent(which.equals("nfc") ? "android.settings.NFC_SETTINGS" : "android.settings.BLUETOOTH_SETTINGS")); }
                catch (ActivityNotFoundException e) { startActivity(new Intent("android.settings.SETTINGS")); }
            }});
        }

        @JavascriptInterface public void hidStart() {
            ui.post(new Runnable() { @Override public void run() {
                if (hid == null) { emit("hid", "state", "unsupported", "name", ""); return; }
                withBtPermission(new Runnable() { @Override public void run() { hid.start(); } });
            }});
        }
        @JavascriptInterface public void hidStop() { ui.post(new Runnable() { @Override public void run() { if (hid != null) hid.stop(true); } }); }
        @JavascriptInterface public void radioStart() {
            ui.post(new Runnable() { @Override public void run() { withBtPermission(new Runnable() { @Override public void run() { radio.start(); } }); } });
        }
        @JavascriptInterface public void radioStop() { radio.stop(true); }
        @JavascriptInterface public void radioSend(String line) { if (line.matches("[A-Z]{2,5}( [0-9A-F]{1,6}){0,5}")) radio.send(line); }
        @JavascriptInterface public String hidDevices() {
            JSONArray r = new JSONArray();
            try {
                BluetoothAdapter ad = BluetoothAdapter.getDefaultAdapter();
                if (ad != null) for (BluetoothDevice d : ad.getBondedDevices()) {
                    BluetoothClass k = d.getBluetoothClass();
                    r.put(new JSONObject().put("name", HidLink.name(d)).put("addr", d.getAddress()).put("major", k == null ? 0 : k.getMajorDeviceClass()));
                }
            } catch (Exception e) { /* no permission yet: empty list */ }
            return r.toString();
        }
        @JavascriptInterface public void hidConnect(final String addr) {
            ui.post(new Runnable() { @Override public void run() { if (hid == null || !hid.connect(addr)) emit("toast", "msg", "The connection did not start."); } });
        }
        @JavascriptInterface public void hidDisconnect() { ui.post(new Runnable() { @Override public void run() { if (hid != null) hid.disconnect(); } }); }
        @JavascriptInterface public boolean hidReport(int id, String hex) { return hid != null && hid.send(id, hex); }
        @JavascriptInterface public void hidDiscoverable() {
            ui.post(new Runnable() { @Override public void run() {
                withBtPermission(new Runnable() { @Override public void run() {
                    startActivity(new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE).putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 180));
                }});
            }});
        }

        @JavascriptInterface public int battery() {
            return ((BatteryManager) getSystemService(BATTERY_SERVICE)).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
        }
        /** Lists what the normal home screen would show; answers with an "apps" event. */
        @JavascriptInterface public void apps() {
            new Thread() { @Override public void run() { try { listApps(); } catch (JSONException e) { emit("apps", "list", new JSONArray()); } } }.start();
        }
        private void listApps() throws JSONException {
            PackageManager pm = getPackageManager();
            JSONArray r = new JSONArray();
            for (ResolveInfo i : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0))
                if (!i.activityInfo.packageName.equals(getPackageName()))
                    r.put(new JSONObject().put("n", String.valueOf(i.loadLabel(pm))).put("c", new ComponentName(i.activityInfo.packageName, i.activityInfo.name).flattenToString()));
            emit("apps", "list", r);
        }
        @JavascriptInterface public void openApp(final String c) {
            ui.post(new Runnable() { @Override public void run() {
                try {
                    startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setComponent(ComponentName.unflattenFromString(c))
                        .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED));
                } catch (RuntimeException e) { emit("toast", "msg", "The app did not open."); }
            }});
        }
        @JavascriptInterface public void kiosk(final boolean on) {
            ui.post(new Runnable() { @Override public void run() {
                if (!isOwner()) { emit("toast", "msg", "Not set as Device Owner yet."); return; }
                writeFile_("kiosk.txt", on ? "1" : "0");
                if (on) startKiosk();
                else { try { stopLockTask(); } catch (RuntimeException e) {} setPersistentHome(false); }
                emit("kiosk", "on", on);
            }});
        }
        /** Gives up Device Owner, so the app can be uninstalled without a factory reset. */
        @JavascriptInterface public void releaseOwner() {
            ui.post(new Runnable() { @Override public void run() {
                if (!isOwner()) { emit("kiosk", "on", false); return; }
                writeFile_("kiosk.txt", "0");
                try { stopLockTask(); } catch (RuntimeException e) { /* was not locked */ }
                setPersistentHome(false);
                try { dpm.setLockTaskPackages(admin, new String[0]); dpm.clearDeviceOwnerApp(getPackageName()); }
                catch (RuntimeException e) { emit("toast", "msg", "System mode was not removed: " + e.getMessage()); }
                emit("kiosk", "on", false);
            }});
        }
        private void writeFile_(String name, String text) {
            try { File f = file(name); f.getParentFile().mkdirs(); java.io.FileOutputStream o = new java.io.FileOutputStream(f); o.write(text.getBytes("UTF-8")); o.close(); }
            catch (java.io.IOException e) { /* ignore */ }
        }
        @JavascriptInterface public void chooseHome() {
            ui.post(new Runnable() { @Override public void run() {
                if (!isHome() && Build.VERSION.SDK_INT >= 29) try { // RoleManager.createRequestRoleIntent, API 29
                    Object rm = getSystemService("role");
                    startActivityForResult((Intent) rm.getClass().getMethod("createRequestRoleIntent", String.class).invoke(rm, "android.app.role.HOME"), HOME);
                    return;
                } catch (Exception e) { /* fall through to the settings screen */ }
                homeSettings();
            }});
        }
        /** Phone as an NFC tag; kind "off" stops. Returns an error text or "". */
        @JavascriptInterface public String tag(String kind, String text) {
            if (kind.equals("off")) { ui.post(new Runnable() { @Override public void run() { setTag(null); } }); return ""; }
            final byte[] m;
            try { m = TagReader.message(kind, text).toByteArray(); } catch (RuntimeException e) { return "This content cannot be made into a tag."; }
            if (m.length > Type4.MAX) return "The text is too long.";
            TagService.onRead = new Runnable() { @Override public void run() { emit("tagRead"); } };
            ui.post(new Runnable() { @Override public void run() { setTag(m); } });
            return "";
        }

        @JavascriptInterface public void vibrate(int ms) {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v != null) v.vibrate(ms);
        }
        @JavascriptInterface public void keepScreen(final boolean on) {
            ui.post(new Runnable() { @Override public void run() {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }});
        }
    }
}
