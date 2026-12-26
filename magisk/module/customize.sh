# Runs inside Magisk during install.
[ "$API" -lt 26 ] && abort "! Polytool needs Android 8.0 or newer"
[ -f "$MODPATH/system/app/Polytool/Polytool.apk" ] || abort "! Polytool.apk is missing from this zip"
ui_print "- Polytool becomes a system app after the next reboot"
ui_print "- If Polytool is already installed as a normal app, it must be"
ui_print "  signed with the same key, or Android will refuse it"
set_perm_recursive "$MODPATH/system" 0 0 0755 0644
