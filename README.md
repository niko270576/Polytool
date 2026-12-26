<p align="center">
  <img src="docs/owl.png" alt="Polytool" width="340">
</p>

# Polytool

An Android app (Android 8+, keyboard mode needs Android 9+) with the pocket-tool functions a phone can really do. It can also be set as the phone's home screen.

- **Infrared:** 1,974 device codes, code search, saved remotes, `.ir` files
- **NFC:** read cards, write NDEF tags, phone as a Type 4 tag, `.nfc` files
- **Bluetooth:** keyboard, mouse, media keys, typing scripts (`.txt`)
- **GPIO:** switch the box's pins from the phone
- **Infrared learning, RFID 125 kHz (read), iButton (read):** with the matching module on the box. Enable each in the ESP32 sketch (uncomment its `HAVE_*` line) for the part you wired; the app then shows that tool. Only the CC1101 (Sub-GHz) is auto-detected
- **Sub-GHz:** with the external radio box in `esp32/` (ESP32 and CC1101). Fixed codes on 433.92 and 868.35 MHz, `.sub` files
- Tools turn Bluetooth on when they need it and restore it a few seconds after you leave
- **System mode:** set as Device Owner (one-time adb setup) to run on boot and lock the phone into Polytool (kiosk)
- Snake, and a pixel owl

Not possible on a phone: 125 kHz RFID, iButton, GPIO, learning infrared, copying cards.

Status: tested in simulation only, not yet on real phones.

Downloads (APK, ESP32 firmware) are in [Releases](../../releases/latest).

System mode (Device Owner) can be removed inside the app: My phone > System mode > Remove System mode. This and infrared learning are tested on a computer only, not yet on real devices.

## Magisk and custom ROMs

Polytool as a system app with Magisk (`Polytool-Magisk.zip` in Releases), or inside a custom ROM: see [docs/ROM.md](docs/ROM.md).

## Build (Ubuntu)

    sudo apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange libandroid-23-java
    ./build.sh        # writes build/Polytool.apk

The first build creates a signing key, `polytool.jks`. Never upload it. Set your own with `KEYSTORE` and `KEYPASS`.

Browser simulator: open `preview/index.html` (rebuild with `python3 preview/build.py`).

## Origin and changes

Contains code and files from the [Flipper Zero Firmware](https://github.com/flipperdevices/flipperzero-firmware). Modified version, 24 December 2026:

- `assets/ir.js`: infrared encoders ported from C (`lib/infrared/encoder_decoder`) to JavaScript
- `assets/ir/*.ir`: device codes, copied unchanged
- `esp32/polytool_radio/radio_core.h`: decoder ported from `lib/subghz/protocols/princeton.c`, radio settings from `lib/subghz/devices/cc1101_configs.c`
- `assets/keys.js`, `assets/nfcfile.js`, `assets/subfile.js`: new code that follows the documented file formats

The folder [`flipper-ports/`](flipper-ports) holds the original Flipper files next to our versions, with a full map in [`PROVENANCE.md`](flipper-ports/PROVENANCE.md).

Everything else, including the owl and all graphics, was made for this project.

## Licence

GPL-3.0, see `LICENSE`. The Handjet font is under OFL 1.1, see `assets/fonts/OFL.txt`.

An independent project, not made or endorsed by Flipper Devices.
