package gr.polytool.app;

import android.content.*;

/** Starts Polytool when the phone boots (it is also the home app, so the system launches it anyway). */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())) {
            try {
                c.startActivity(new Intent(c, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED));
            } catch (RuntimeException e) { /* the launcher is started by the system regardless */ }
        }
    }
}
