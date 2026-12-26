package gr.polytool.app;

import android.bluetooth.*;
import java.io.*;
import java.util.UUID;

/** Talks to the Polytool Radio (ESP32 with CC1101) over a Bluetooth serial connection, one text line at a time. */
final class RadioLink {
    interface Listener { void onState(String state); void onLine(String line); }
    static final String NAME = "Polytool Radio";
    private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private final BtPower power; private final Listener out;
    private Session session;

    RadioLink(BtPower p, Listener l) { power = p; out = l; }

    synchronized void start() { if (session != null) return; session = new Session(); session.start(); }

    /** Ends the session: the box goes idle by itself, then Bluetooth returns to what it was. */
    void stop(final boolean restore) {
        final Session s;
        synchronized (this) { s = session; session = null; }
        if (s == null) { if (restore) power.restoreSoon(); return; }
        s.ended = true;
        if (restore) power.restoreSoon();
        new Thread() { @Override public void run() {
            s.write("IDLE");
            try { Thread.sleep(150); } catch (InterruptedException e) { /* closing anyway */ }
            s.close(); s.interrupt();
        } }.start();
    }
    void send(final String line) {
        final Session s; synchronized (this) { s = session; }
        if (s != null) new Thread() { @Override public void run() { s.write(line); } }.start();
    }

    private final class Session extends Thread {
        volatile boolean ended; volatile BluetoothSocket socket;
        @Override public void run() {
            say("power");
            if (!power.ensure()) { finish("off"); return; }
            BluetoothDevice box = null;
            for (BluetoothDevice d : BluetoothAdapter.getDefaultAdapter().getBondedDevices()) if (NAME.equals(d.getName())) box = d;
            if (box == null) { finish("unpaired"); return; }
            say("connecting");
            String end = "absent";
            try {
                BluetoothSocket s = box.createRfcommSocketToServiceRecord(SPP);
                socket = s;
                if (ended) return;
                s.connect();
                end = "lost";
                BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), "US-ASCII"));
                write("HELLO");
                String l;
                while (!ended && (l = in.readLine()) != null) if (!l.isEmpty() && l.length() < 4096) { if (!ended) out.onLine(l.trim()); }
            } catch (IOException e) { /* reported below */ }
            close();
            finish(end);
        }
        private void say(String s) { if (!ended) out.onState(s); }
        private void finish(String s) {
            synchronized (RadioLink.this) { if (session == this) session = null; }
            say(s);
        }
        synchronized void write(String l) {
            BluetoothSocket s = socket;
            if (s == null || !s.isConnected()) return;
            try { s.getOutputStream().write((l + "\n").getBytes("US-ASCII")); } catch (IOException e) { close(); }
        }
        void close() { BluetoothSocket s = socket; if (s != null) try { s.close(); } catch (IOException e) { /* already closed */ } }
    }
}
