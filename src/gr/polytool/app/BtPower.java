package gr.polytool.app;

import android.bluetooth.BluetoothAdapter;

/** Turns Bluetooth on for a tool that needs it and puts it back as it was afterwards. */
final class BtPower {
    private boolean weTurnedOn;
    private int uses; // cancels a pending restore when a tool starts again

    synchronized void keep() { uses++; }

    /** Blocks for up to 20 seconds; call from a worker thread. */
    boolean ensure() {
        BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter();
        if (a == null) return false;
        keep();
        boolean asked = false;
        for (int i = 0; i < 100; i++) {
            if (a.isEnabled()) return true;
            if (!asked && a.getState() == BluetoothAdapter.STATE_OFF) { // not while it is still turning off
                if (!a.enable()) return false;
                asked = true;
                synchronized (this) { weTurnedOn = true; }
            }
            try { Thread.sleep(200); } catch (InterruptedException e) { return false; }
        }
        return false;
    }
    /** Restores after a few seconds, unless another tool has started by then. */
    synchronized void restoreSoon() {
        if (!weTurnedOn) return;
        final int mine = uses;
        new Thread() { @Override public void run() {
            try { Thread.sleep(3000); } catch (InterruptedException e) { /* restore now */ }
            synchronized (BtPower.this) { if (mine == uses) restore(); }
        } }.start();
    }
    synchronized void restore() {
        if (!weTurnedOn) return;
        weTurnedOn = false;
        BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter();
        if (a != null) a.disable();
    }
}
