# Polytool on a custom ROM

Polytool is an app, not a whole operating system. It runs on the Android your phone already has.
These are the three ways to give it more control, from easiest to hardest.

| Way | Root | Unlocked bootloader | Wipes the phone | What you get |
|---|---|---|---|---|
| **Device Owner** (in the app) | no | no | no* | starts on boot, kiosk, home screen |
| **Magisk module** | yes | yes | when you unlock | Polytool as a system app |
| **Custom ROM with Polytool inside** | optional | yes | yes | Polytool built into the system |

\* Device Owner needs a phone with no accounts on it, so in practice you set it up right after a reset.

## 1. Device Owner (recommended)

My phone > System mode, and follow the one-time adb steps. Remove it any time with **Remove System mode**.

## 2. Magisk module

For phones that already have [Magisk](https://github.com/topjohnwu/Magisk).

1. Download `Polytool-Magisk.zip` from Releases.
2. Magisk > Modules > Install from storage > choose the zip.
3. Reboot. Polytool is now in `/system/app`.

It is systemless: remove the module in Magisk and reboot, and the phone is as before.
Build it yourself: `./build.sh`, then `magisk/build.sh`.

## 3. A custom ROM

Every phone needs its own ROM, built for its chip and drivers, so there is no single ROM for all phones.

1. **Find a ROM for your exact model** (look up its codename): [LineageOS devices](https://wiki.lineageos.org/devices/) or the model's forum on XDA.
2. **Back up everything.** Unlocking the bootloader erases the phone.
3. **Unlock the bootloader.** Each maker has its own way (Xiaomi: Mi Unlock, with a waiting period). Some phones and carriers do not allow it.
4. **Install the ROM** with the steps on the ROM's own page, word for word.
5. **Add Polytool:** install the APK, or flash the Magisk module, or set up Device Owner.

Warnings: a wrong file can leave the phone unable to start; banking and payment apps may stop working on an unlocked phone; the warranty may not cover it.

### Building Polytool into your own ROM

If you build a ROM from source (AOSP or LineageOS), put `Polytool.apk` in `packages/apps/Polytool/` with this `Android.bp`:

```
android_app_import {
    name: "Polytool",
    apk: "Polytool.apk",
    presigned: true,
    dex_preopt: { enabled: false },
}
```

and add `PRODUCT_PACKAGES += Polytool` to your device's `device.mk`.
