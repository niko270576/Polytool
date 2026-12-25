package android.bluetooth;
import java.util.concurrent.Executor;
/** Compile-time signatures only (API 28); never packaged. */
public final class BluetoothHidDevice implements BluetoothProfile {
    public static abstract class Callback {
        public void onAppStatusChanged(BluetoothDevice d, boolean registered) {}
        public void onConnectionStateChanged(BluetoothDevice d, int state) {}
        public void onGetReport(BluetoothDevice d, byte type, byte id, int size) {}
        public void onSetReport(BluetoothDevice d, byte type, byte id, byte[] data) {}
    }
    public java.util.List<BluetoothDevice> getConnectedDevices() { return null; }
    public java.util.List<BluetoothDevice> getDevicesMatchingConnectionStates(int[] s) { return null; }
    public int getConnectionState(BluetoothDevice d) { return 0; }
    public boolean registerApp(BluetoothHidDeviceAppSdpSettings s, BluetoothHidDeviceAppQosSettings i, BluetoothHidDeviceAppQosSettings o, Executor e, Callback c) { return false; }
    public boolean unregisterApp() { return false; }
    public boolean sendReport(BluetoothDevice d, int id, byte[] data) { return false; }
    public boolean replyReport(BluetoothDevice d, byte type, byte id, byte[] data) { return false; }
    public boolean connect(BluetoothDevice d) { return false; }
    public boolean disconnect(BluetoothDevice d) { return false; }
}
