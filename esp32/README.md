# Polytool Radio (ESP32 + CC1101)

The small box behind the app's Sub-GHz screen. Type-checked and tested on a computer, not yet on a real board.

## Parts

- A classic ESP32 board, such as "ESP32 DevKit" with an ESP32-WROOM-32. Not S2, S3 or C3: they have no Bluetooth Classic.
- A CC1101 module with antenna. Buy the version for the band you need (433 MHz or 868 MHz): the antenna circuit suits only one.
- 7 female jumper wires and USB power (cable, power bank)

## Wiring

| CC1101 | ESP32 |
|---|---|
| VCC | **3V3** (5 V destroys the module) |
| GND | GND |
| SCK | GPIO 18 |
| MISO (SO, GDO1) | GPIO 19 |
| MOSI (SI) | GPIO 23 |
| CSN | GPIO 5 |
| GDO0 | GPIO 4 |
| GDO2 | not connected |

Pin order differs between modules, so follow the labels of yours. Attach the antenna before power.

## Install

1. In the Arduino IDE open *Boards Manager* and install "esp32 by Espressif Systems".
2. Open `polytool_radio/polytool_radio.ino` and choose the board "ESP32 Dev Module". If it does not fit, choose *Partition Scheme: Huge APP*.
3. Upload. The Serial Monitor (115200) says "Polytool Radio is ready to pair".
4. In the phone's Bluetooth settings pair "Polytool Radio", once.
5. In the app open Sub-GHz.

## Add-on modules

Each is optional and off by default. Uncomment its `HAVE_*` line at the top of the sketch for the part you wired; the box then reports it and the app shows that tool. A module left enabled but not wired would make the box claim a tool it does not have. The CC1101 (Sub-GHz) is the one part detected automatically at runtime.

| Tool | Part | ESP32 pin |
|---|---|---|
| Infrared learning | TSOP1838 receiver | GPIO 21 |
| RFID 125 kHz (read) | RDM6300 | TX to GPIO 22 |
| iButton (read) | two contacts + 4.7k pull-up to 3V3 | GPIO 15 |

RFID and iButton read a card or key and save it to a file; they do not emulate or copy it. Comment out `HAVE_IR`, `HAVE_RFID` or `HAVE_IBTN` at the top of the sketch for parts you did not wire.

## What it does

**GPIO** works on any ESP32, even without the CC1101: switch pins 13, 25, 26, 27 and read 32-39 from the app.

The radio part receives and sends fixed 24 bit codes (PT2262, EV1527 and similar) on 433.92 and 868.35 MHz. It ignores rolling codes and has no raw replay. Sending is limited to 36 seconds an hour. When the app leaves the Sub-GHz screen or the connection drops, the radio chip is put to sleep.

Use it only with your own devices and within your country's radio rules.
