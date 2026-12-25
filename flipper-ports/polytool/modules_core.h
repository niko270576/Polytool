// Pure helpers for the add-on modules, testable on a computer.
// Formats follow documentation/file_formats of the Flipper Zero Firmware (GPL-3.0).
#pragma once
#include <stdint.h>

// Dallas/Maxim CRC-8 (poly 0x31, reflected 0x8C), as lib/one_wire/maxim_crc.c
inline uint8_t maximCrc8(const uint8_t* d, uint8_t n) {
    uint8_t crc = 0;
    for(uint8_t i = 0; i < n; i++) {
        uint8_t b = d[i];
        for(uint8_t j = 0; j < 8; j++) {
            uint8_t mix = (crc ^ b) & 1;
            crc >>= 1;
            if(mix) crc ^= 0x8C;
            b >>= 1;
        }
    }
    return crc;
}

// DS1990: 8-byte ROM, family code 0x01, last byte is the CRC of the first seven.
inline bool ds1990Valid(const uint8_t* rom) { return rom[0] == 0x01 && maximCrc8(rom, 7) == rom[7]; }

inline int hexNib(uint8_t c) {
    if(c >= '0' && c <= '9') return c - '0';
    if(c >= 'A' && c <= 'F') return c - 'A' + 10;
    if(c >= 'a' && c <= 'f') return c - 'a' + 10;
    return -1;
}

// RDM6300 frame: 0x02, 10 ASCII-hex EM4100 id (5 bytes), 2 ASCII-hex XOR checksum, 0x03.
// Writes the 5 id bytes to id5 and returns true when framing and checksum are valid.
inline bool parseRdm6300(const uint8_t* f, uint8_t* id5) {
    if(f[0] != 0x02 || f[13] != 0x03) return false;
    uint8_t x = 0;
    for(int i = 0; i < 6; i++) {
        int hi = hexNib(f[1 + i * 2]), lo = hexNib(f[2 + i * 2]);
        if(hi < 0 || lo < 0) return false;
        uint8_t b = (uint8_t)(hi << 4 | lo);
        if(i < 5) { id5[i] = b; x ^= b; }
        else if(b != x) return false;
    }
    return true;
}
