// Signal logic of the Polytool Radio. No Arduino calls, so it can be tested on a computer.
// Ported on 24 Dec 2026 from lib/subghz/protocols/princeton.c, Flipper Zero Firmware, GPL-3.0.
#pragma once
#include <stdint.h>
#include <stdio.h>
#include <string.h>

struct Signal {
    uint32_t key; // 24 bits
    uint16_t te; // shortest pulse, in microseconds
    uint8_t guard; // pause between frames, in te
};

static const uint32_t FREQS[] = {433920, 868350}; // kHz; common licence-free channels in Europe
static const uint8_t FRAME_LEN = 50; // 24 bits, stop pulse and pause
static const uint8_t MAX_REPEAT = 10;
static const uint32_t AIRTIME_MS_PER_HOUR = 36000; // 1 % duty cycle

inline uint32_t diff(uint32_t a, uint32_t b) { return a > b ? a - b : b - a; }

// Fixed 24 bit codes (PT2262, EV1527 and similar). Rolling codes do not have this shape and are ignored.
class Princeton {
public:
    bool feed(bool level, uint32_t us, Signal& out) {
        const uint32_t S = 390, L = 1170, D = 300;
        switch(step) {
        case Reset:
            if(!level && diff(us, S * 36) < D * 36) { step = High; clear(); }
            break;
        case High:
            if(level) { last = us; sum += us; step = Low; }
            break;
        case Low:
            if(level) { step = Reset; break; }
            if(us >= L * 2) {
                step = High;
                bool found = false;
                if(count == 24) {
                    if(prev == data && data) {
                        out.key = data;
                        out.te = (uint16_t)(sum / 97);
                        uint32_t g = (us + out.te / 2) / out.te;
                        out.guard = g < 15 || g > 72 ? 30 : (uint8_t)g;
                        found = true;
                    }
                    prev = data;
                }
                clear();
                return found;
            }
            sum += us;
            if(diff(last, S) < D && diff(us, L) < D * 3) add(0);
            else if(diff(last, L) < D * 3 && diff(us, S) < D) add(1);
            else step = Reset;
            break;
        }
        return false;
    }

private:
    enum { Reset, High, Low } step = Reset;
    uint32_t data = 0, prev = 0, last = 0, sum = 0;
    uint8_t count = 0;
    void clear() { data = 0; count = 0; sum = 0; }
    void add(uint32_t b) { data = data << 1 | b; if(count < 255) count++; step = High; }
};

// Durations of one frame: high, low, high, low, ... FRAME_LEN of them.
inline void buildFrame(const Signal& s, uint32_t* d) {
    for(int i = 0; i < 24; i++) {
        bool one = s.key >> (23 - i) & 1;
        *d++ = one ? s.te * 3u : s.te;
        *d++ = one ? s.te : s.te * 3u;
    }
    *d++ = s.te;
    *d = (uint32_t)s.te * s.guard;
}
inline uint32_t frameUs(const Signal& s) { return (uint32_t)s.te * (24 * 4 + 1 + s.guard); }

inline bool freqOk(uint32_t khz) {
    for(uint32_t f : FREQS) if(f == khz) return true;
    return false;
}

// "TX <kHz> <key, 6 hex> <te> <guard> <repeat>"; returns an error text or nullptr.
inline const char* parseTx(const char* line, uint32_t& khz, Signal& s, uint8_t& repeat) {
    unsigned long f, k; unsigned te, g, n; char extra;
    if(sscanf(line, "TX %lu %6lx %u %u %u %c", &f, &k, &te, &g, &n, &extra) != 5) return "SYNTAX";
    if(!freqOk((uint32_t)f)) return "FREQUENCY";
    if(k == 0 || k > 0xFFFFFF || te < 100 || te > 700 || g < 15 || g > 72 || n < 1 || n > MAX_REPEAT) return "RANGE";
    khz = (uint32_t)f; s.key = (uint32_t)k; s.te = (uint16_t)te; s.guard = (uint8_t)g; repeat = (uint8_t)n;
    return nullptr;
}

// Keeps transmissions under the hourly limit.
class Airtime {
public:
    bool take(uint32_t nowMs, uint32_t ms) {
        if(nowMs - start >= 3600000UL) { start = nowMs; used = 0; }
        if(used + ms > AIRTIME_MS_PER_HOUR) return false;
        used += ms;
        return true;
    }
private:
    uint32_t start = 0, used = 0;
};

inline int rssiDbm(uint8_t raw) { return (raw >= 128 ? (int)raw - 256 : (int)raw) / 2 - 74; }

// CC1101 settings: address, value. OOK, asynchronous data on GDO0 (from cc1101_configs.c, OOK 270 kHz).
static const uint8_t CC_REGS[][2] = {
    {0x02, 0x0D}, {0x03, 0x47}, {0x08, 0x32}, {0x0B, 0x06}, {0x14, 0x00}, {0x13, 0x00}, {0x12, 0x30}, {0x11, 0x32}, {0x10, 0x67},
    {0x18, 0x18}, {0x19, 0x18}, {0x1D, 0x40}, {0x1C, 0x00}, {0x1B, 0x03}, {0x20, 0xFB}, {0x22, 0x11}, {0x21, 0xB6}};
inline uint32_t freqWord(uint32_t khz) { return (uint32_t)(((uint64_t)khz << 16) / 26000); }
