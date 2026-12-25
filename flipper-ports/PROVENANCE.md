# What we reused from the Flipper Zero Firmware

Polytool is an independent project. It does **not** modify the Flipper Zero Firmware.
Instead it reuses some of that firmware's GPL-3.0 code and data, ported to the platforms
Polytool runs on (an Android app and ESP32). This folder lets you compare both sides:

- `original/` — files copied unchanged from https://github.com/flipperdevices/flipperzero-firmware
- `polytool/` — our versions

Everything here is GPL-3.0 (see `original/LICENSE`).

## Map: original → our port, and what changed

| Original (Flipper) | Our port | Change |
| --- | --- | --- |
| `original/infrared_encoder_decoder/` (C) | `polytool/ir.js` | The eight IR protocol encoders (NEC, Samsung32, RC5/6, SIRC, Kaseikyo, RCA, Pioneer) rewritten in JavaScript. Same timing constants and bit order. Verified: our output matches the original C encoder on 12,192 signals (test in the main project, `test/ir.test.js` driving `test/ref.c` built from these C files). |
| `original/subghz/princeton.c` | `polytool/radio_core.h` (`Princeton`) | The 24-bit fixed-code decoder, ported to C++ for the ESP32. Same state machine and tolerances. Verified against a line-by-line copy of the original on 20,000 signals. Rolling codes are deliberately ignored. |
| `original/subghz/cc1101_configs.c` | `polytool/radio_core.h` (`CC_REGS`) | The OOK 270 kHz register preset, as address/value pairs. |
| `original/one_wire/maxim_crc.c` | `polytool/modules_core.h` (`maximCrc8`) | Dallas CRC-8 (poly 0x8C), same algorithm, used to validate DS1990 iButton ROMs. |
| `original/file_formats/InfraredFileFormats.md` | `polytool/ir.js` | We read and write `.ir` to this spec. |
| `original/file_formats/NfcFileFormats.md` | `polytool/nfcfile.js` | We build `.nfc` (v4) to this spec. |
| `original/file_formats/SubGhzFileFormats.md` | `polytool/subfile.js` | We read and write Princeton `.sub` to this spec. |
| `original/file_formats/LfRfidFileFormat.md` | `polytool/keyfiles.js` (`RfidFile`) | We save EM4100 `.rfid` to this spec. |
| `original/file_formats/iButtonFileFormat.md` | `polytool/keyfiles.js` (`IbtnFile`) | We save DS1990 `.ibtn` (v2) to this spec. |
| `original/file_formats/BadUsbScriptFormat.md` | `polytool/keys.js` | Our Duckyscript player follows this command set. |
| `original/ir_assets/*.ir` | bundled in the app unchanged | The universal TV / audio / projector / A-C code libraries. |

## Not reused

The NFC Type 4 tag (`Type4.java`), the Bluetooth HID keyboard, the ESP32 glue, the owl, the
UI and the whole Android app are our own code, written for this project.
