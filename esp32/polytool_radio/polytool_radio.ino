/* Polytool Radio: an ESP32 with a CC1101 that the Polytool app controls over Bluetooth.
 * Board: "ESP32 Dev Module" (a classic ESP32; S2, S3 and C3 have no Bluetooth Classic). No extra libraries.
 * It receives and sends only fixed 24 bit codes, and it stays idle unless the app has the Sub-GHz screen open.
 * GPL-3.0, see LICENSE. Use it only with devices that are yours. */
#include <SPI.h>
#include <BluetoothSerial.h>
#include "radio_core.h"
#include "modules_core.h"

// Add-on modules. Uncomment a line ONLY for a part you have actually wired.
// An enabled module that is not connected makes the box tell the app the tool
// is available when it is not. These cannot be probed reliably, so they are
// opt-in. The CC1101 (Sub-GHz) is the exception: it is detected automatically.
//#define HAVE_IR 1    // TSOP infrared receiver on IR_RX, for learning remotes
//#define HAVE_RFID 1  // RDM6300 125 kHz reader on Serial2 (RF_RX)
//#define HAVE_IBTN 1  // Dallas 1-Wire on IBTN_PIN with a 4.7k pull-up to 3V3
static const int IR_RX = 21, RF_RX = 22, IBTN_PIN = 15;

#if !defined(CONFIG_BT_SPP_ENABLED)
#error "Choose a classic ESP32 board (ESP32 Dev Module). This chip has no Bluetooth Classic."
#endif

static bool irMode = false, rfidMode = false, ibtnMode = false;
static uint16_t irCnt = 0;
static bool irSkip = false; // buffer was full: ignore the rest of this press
static uint8_t rbn = 0;
static const int PIN_SCK = 18, PIN_MISO = 19, PIN_MOSI = 23, PIN_CS = 5, PIN_GDO0 = 4, PIN_LED = 2;

BluetoothSerial bt;
SPISettings spi(4000000, MSBFIRST, SPI_MODE0);
Princeton decoder;
Airtime airtime;
bool chip = false, listening = false, linked = false;
uint32_t khz = 0, lastRssi = 0, lastKey = 0, lastSeen = 0;
char line[64];
uint8_t lineLen = 0;

// Edges collected by the interrupt: duration << 1 | level
static const uint16_t RING = 1024;
volatile uint32_t ring[RING];
volatile uint16_t head = 0;
uint16_t tail = 0;
volatile uint32_t edge = 0;

void IRAM_ATTR onEdge() {
    uint32_t now = micros();
    uint16_t next = (head + 1) % RING;
    bool ended = !digitalRead(PIN_GDO0); // the level that has just finished
    ring[head] = (now - edge) << 1 | (ended ? 1 : 0);
    edge = now;
    head = next; // if the loop falls behind, old noise is dropped
}

/* ---- CC1101 ---- */
bool select() { // the chip pulls MISO low when it is ready
    SPI.beginTransaction(spi);
    digitalWrite(PIN_CS, LOW);
    uint32_t t = micros();
    while(digitalRead(PIN_MISO)) if(micros() - t > 5000) { release(); return false; }
    return true;
}
void release() { digitalWrite(PIN_CS, HIGH); SPI.endTransaction(); }
void strobe(uint8_t c) { if(select()) { SPI.transfer(c); release(); } }
void writeReg(uint8_t a, uint8_t v) { if(select()) { SPI.transfer(a); SPI.transfer(v); release(); } }
uint8_t readStatus(uint8_t a) { uint8_t v = 0; if(select()) { SPI.transfer(a | 0xC0); v = SPI.transfer(0); release(); } return v; }
uint8_t readReg(uint8_t a) { uint8_t v = 0; if(select()) { SPI.transfer(a | 0x80); v = SPI.transfer(0); release(); } return v; }
bool waitState(uint8_t want) {
    for(uint32_t t = millis(); millis() - t < 50;) if((readStatus(0x35) & 0x1F) == want) return true;
    return false;
}

void radioIdle() {
    detachInterrupt(digitalPinToInterrupt(PIN_GDO0));
    pinMode(PIN_GDO0, INPUT);
    listening = false;
    strobe(0x36); // SIDLE
}
void radioSleep() { radioIdle(); strobe(0x39); digitalWrite(PIN_LED, LOW); } // SPWD

bool radioSetup(uint32_t f) {
    strobe(0x30); // SRES: always start from known settings
    delay(2);
    for(auto& r : CC_REGS) writeReg(r[0], r[1]);
    uint32_t w = freqWord(f);
    writeReg(0x0D, w >> 16); writeReg(0x0E, w >> 8); writeReg(0x0F, w);
    if(select()) { // OOK: off is entry 0, on is entry 1. 0xC8 is about +7 dBm at 433, 0xCD at 868
        SPI.transfer(0x7E); SPI.transfer(0x00); SPI.transfer(f < 500000 ? 0xC8 : 0xCD);
        release();
    }
    khz = f;
    return readReg(0x02) == 0x0D && readReg(0x0D) == (uint8_t)(w >> 16);
}

bool startRx(uint32_t f) {
    radioIdle();
    if(!radioSetup(f)) return false;
    strobe(0x34); // SRX
    if(!waitState(0x0D)) return false;
    decoder = Princeton();
    lastKey = 0;
    tail = head;
    edge = micros();
    attachInterrupt(digitalPinToInterrupt(PIN_GDO0), onEdge, CHANGE);
    listening = true;
    return true;
}

bool transmit(uint32_t f, const Signal& s, uint8_t repeat) {
    radioIdle();
    if(!radioSetup(f)) return false;
    digitalWrite(PIN_GDO0, LOW);
    pinMode(PIN_GDO0, OUTPUT); // GDO0 is the data input while sending
    strobe(0x35); // STX
    bool ok = waitState(0x13);
    if(ok) {
        uint32_t d[FRAME_LEN];
        buildFrame(s, d);
        digitalWrite(PIN_LED, HIGH);
        uint32_t t = micros();
        for(uint8_t n = 0; n < repeat; n++)
            for(uint8_t i = 0; i < FRAME_LEN; i++) {
                digitalWrite(PIN_GDO0, i % 2 ? LOW : HIGH);
                t += d[i];
                int32_t left = (int32_t)(t - micros());
                if(left > 0) delayMicroseconds(left);
            }
        digitalWrite(PIN_GDO0, LOW);
        digitalWrite(PIN_LED, LOW);
    }
    radioIdle();
    return ok;
}

/* ---- commands from the app ---- */
void reply(const char* s) { bt.println(s); }
void stopModes(); void serviceIr(); void serviceRfid(); void serviceIbtn(); void IRAM_ATTR irEdge();

// GPIO: a few free pins, kept away from the SPI bus and GDO0 used by the CC1101.
static const uint8_t OUT_PINS[] = {13, 25, 26, 27};
static const uint8_t IN_PINS[] = {13, 25, 26, 27, 32, 33, 34, 35, 36, 39};
static bool inList(const uint8_t* a, uint8_t n, int p) { for(uint8_t i = 0; i < n; i++) if(a[i] == p) return true; return false; }
void gpioCommand(const char* c) {
    char cmd[4]; int pin = -1, val = 0;
    int got = sscanf(c, "%3s %d %d", cmd, &pin, &val);
    if(got < 2) { reply("ERR SYNTAX"); return; }
    if(!strcmp(cmd, "GET")) {
        if(!inList(IN_PINS, sizeof(IN_PINS), pin)) { reply("ERR PIN"); return; }
        char b[16]; snprintf(b, sizeof(b), "PIN %d %d", pin, digitalRead(pin) ? 1 : 0); reply(b);
    } else if(!strcmp(cmd, "PIN")) { // 0 input, 1 output, 2 input with pull-up
        bool out = val == 1;
        if(!inList(out ? OUT_PINS : IN_PINS, out ? sizeof(OUT_PINS) : sizeof(IN_PINS), pin)) { reply("ERR PIN"); return; }
        pinMode(pin, out ? OUTPUT : (val == 2 ? INPUT_PULLUP : INPUT));
        reply("OK PIN");
    } else if(!strcmp(cmd, "SET")) {
        if(!inList(OUT_PINS, sizeof(OUT_PINS), pin)) { reply("ERR PIN"); return; }
        digitalWrite(pin, val ? HIGH : LOW); reply("OK SET");
    } else reply("ERR SYNTAX");
}

void command(const char* c) {
    unsigned long f;
    if(!strcmp(c, "HELLO")) {
        strobe(0x30); delay(2);
        uint8_t v = readStatus(0x31);
        chip = v != 0x00 && v != 0xFF;
        char caps[64] = "POLYTOOL 2 OK GPIO";
        if(chip) strcat(caps, " SUB");
#ifdef HAVE_IR
        strcat(caps, " IR");
#endif
#ifdef HAVE_RFID
        strcat(caps, " RFID");
#endif
#ifdef HAVE_IBTN
        strcat(caps, " IBTN");
#endif
        reply(caps); // GPIO needs no CC1101; SUB appears only when the chip answers
        radioSleep();
    } else if(!strcmp(c, "IDLE")) {
        stopModes();
        radioSleep();
        reply("OK IDLE");
    } else if(!strncmp(c, "PIN ", 4) || !strncmp(c, "SET ", 4) || !strncmp(c, "GET ", 4)) {
        gpioCommand(c); // allowed without the radio chip
    } else if(!strcmp(c, "IRRX")) {
#ifdef HAVE_IR
        stopModes(); radioIdle(); irCnt = 0; irSkip = false; edge = micros(); tail = head;
        attachInterrupt(digitalPinToInterrupt(IR_RX), irEdge, CHANGE);
        irMode = true; reply("OK IRRX");
#else
        reply("ERR CAP");
#endif
    } else if(!strcmp(c, "RFID")) {
#ifdef HAVE_RFID
        stopModes(); radioIdle(); rbn = 0; rfidMode = true; reply("OK RFID");
#else
        reply("ERR CAP");
#endif
    } else if(!strcmp(c, "IBTN")) {
#ifdef HAVE_IBTN
        stopModes(); radioIdle(); ibtnMode = true; reply("OK IBTN");
#else
        reply("ERR CAP");
#endif
    } else if(!chip) {
        reply("ERR NOCHIP");
    } else if(sscanf(c, "RX %lu", &f) == 1) {
        if(!freqOk(f)) reply("ERR FREQUENCY");
        else reply(startRx(f) ? "OK RX" : "ERR RADIO");
    } else if(!strncmp(c, "TX ", 3)) {
        uint32_t k; Signal s; uint8_t n;
        const char* e = parseTx(c, k, s, n);
        if(e) { bt.print("ERR "); reply(e); return; }
        if(!airtime.take(millis(), frameUs(s) / 1000 * n + 1)) { reply("ERR LIMIT"); return; }
        bool back = listening;
        uint32_t was = khz;
        bool ok = transmit(k, s, n);
        if(back) startRx(was); else radioSleep();
        reply(ok ? "OK TX" : "ERR RADIO");
    } else reply("ERR SYNTAX");
}

/* ---- add-on modules ---- */
void stopModes() {
    if(irMode) { detachInterrupt(digitalPinToInterrupt(IR_RX)); irMode = false; }
    rfidMode = false; ibtnMode = false;
    digitalWrite(PIN_LED, LOW);
}

// Infrared learning: capture raw mark/space timings from the TSOP and send them to the app.
static uint32_t irBuf[400];
static uint32_t irLast = 0;
static const uint32_t IR_GAP = 30000; // Sony and Pioneer repeat after 25 ms and need the repeats
void IRAM_ATTR irEdge() {
    uint32_t now = micros();
    bool endedMark = digitalRead(IR_RX); // TSOP idles high; a high level now means a mark just ended
    ring[head] = (now - edge) << 1 | (endedMark ? 1 : 0);
    edge = now;
    head = (head + 1) % RING;
}
void flushIr() {
    if(irCnt > 8) {
        if(irCnt % 2 == 0) irCnt--; // end on a mark
        bt.print("IRRAW 38000");
        for(uint16_t i = 0; i < irCnt; i++) { bt.print(' '); bt.print(irBuf[i]); }
        bt.println("");
        digitalWrite(PIN_LED, HIGH);
    }
    irCnt = 0;
}
void serviceIr() {
    while(tail != head) {
        uint32_t e = ring[tail];
        tail = (tail + 1) % RING;
        uint32_t d = e >> 1;
        if(irCnt == 0 && !(e & 1)) continue; // begin at the end of a mark
        if(d > IR_GAP) { flushIr(); irSkip = false; continue; } // also drops short repeat frames of a held button
        if(irSkip) continue;
        if(irCnt < 400) { irBuf[irCnt++] = d; irLast = millis(); } else { flushIr(); irSkip = true; }
    }
    if(irCnt > 8 && millis() - irLast > 60) flushIr();
}

// 125 kHz RFID: an RDM6300 streams a 14-byte EM4100 frame while a card is near.
static uint8_t rb[14];
static uint32_t rfLast = 0;
void serviceRfid() {
#ifdef HAVE_RFID
    while(Serial2.available()) {
        uint8_t c = (uint8_t)Serial2.read();
        if(rbn == 0 && c != 0x02) continue;
        rb[rbn++] = c;
        if(rbn == 14) {
            uint8_t id[5];
            if(parseRdm6300(rb, id) && millis() - rfLast > 600) {
                rfLast = millis();
                char b[40];
                snprintf(b, sizeof(b), "RFID %02X%02X%02X%02X%02X", id[0], id[1], id[2], id[3], id[4]);
                reply(b); digitalWrite(PIN_LED, HIGH);
            }
            rbn = 0;
        }
    }
#endif
}

// iButton: read the 8-byte ROM of a Dallas DS1990 over 1-Wire.
bool owReset() {
    pinMode(IBTN_PIN, OUTPUT); digitalWrite(IBTN_PIN, LOW); delayMicroseconds(480);
    pinMode(IBTN_PIN, INPUT); delayMicroseconds(70);
    bool present = !digitalRead(IBTN_PIN);
    delayMicroseconds(410);
    return present;
}
void owWrite(uint8_t b) {
    for(int i = 0; i < 8; i++) {
        pinMode(IBTN_PIN, OUTPUT); digitalWrite(IBTN_PIN, LOW);
        if(b & 1) { delayMicroseconds(6); pinMode(IBTN_PIN, INPUT); delayMicroseconds(64); }
        else { delayMicroseconds(60); pinMode(IBTN_PIN, INPUT); delayMicroseconds(10); }
        b >>= 1;
    }
}
uint8_t owRead() {
    uint8_t v = 0;
    for(int i = 0; i < 8; i++) {
        pinMode(IBTN_PIN, OUTPUT); digitalWrite(IBTN_PIN, LOW); delayMicroseconds(6);
        pinMode(IBTN_PIN, INPUT); delayMicroseconds(9);
        if(digitalRead(IBTN_PIN)) v |= 1 << i;
        delayMicroseconds(55);
    }
    return v;
}
static uint32_t ibLast = 0, ibSeen = 0;
void serviceIbtn() {
#ifdef HAVE_IBTN
    if(millis() - ibLast < 120) return;
    ibLast = millis();
    if(!owReset()) { digitalWrite(PIN_LED, LOW); return; }
    owWrite(0x33); // READ ROM
    uint8_t rom[8];
    for(int i = 0; i < 8; i++) rom[i] = owRead();
    if(ds1990Valid(rom) && millis() - ibSeen > 600) {
        ibSeen = millis();
        char b[48];
        snprintf(b, sizeof(b), "IBTN %02X%02X%02X%02X%02X%02X%02X%02X", rom[0], rom[1], rom[2], rom[3], rom[4], rom[5], rom[6], rom[7]);
        reply(b); digitalWrite(PIN_LED, HIGH);
    }
#endif
}

void setup() {
    Serial.begin(115200);
    pinMode(PIN_LED, OUTPUT);
    pinMode(PIN_CS, OUTPUT);
    digitalWrite(PIN_CS, HIGH);
    pinMode(PIN_GDO0, INPUT);
    SPI.begin(PIN_SCK, PIN_MISO, PIN_MOSI, PIN_CS);
    radioSleep();
#ifdef HAVE_RFID
    Serial2.begin(9600, SERIAL_8N1, RF_RX, -1);
#endif
#ifdef HAVE_IR
    pinMode(IR_RX, INPUT_PULLUP); // the pin's input is off after reset
#endif
#ifdef HAVE_IBTN
    pinMode(IBTN_PIN, INPUT);
#endif
    bt.begin("Polytool Radio");
    Serial.println("Polytool Radio is ready to pair");
}

void loop() {
    bool now = bt.hasClient();
    if(linked && !now) { stopModes(); radioSleep(); lineLen = 0; } // the app closed: everything off
    linked = now;

    while(bt.available()) {
        char c = (char)bt.read();
        if(c == '\n' || c == '\r') {
            if(lineLen) { line[lineLen] = 0; lineLen = 0; command(line); }
        } else if(lineLen < sizeof(line) - 1) line[lineLen++] = c;
        else lineLen = 0;
    }

    if(irMode) { serviceIr(); delay(1); return; }
    if(rfidMode) { serviceRfid(); delay(2); return; }
    if(ibtnMode) { serviceIbtn(); return; }
    if(!listening) { delay(5); return; }
    Signal s{};
    while(tail != head) {
        uint32_t e = ring[tail];
        tail = (tail + 1) % RING;
        if(decoder.feed(e & 1, e >> 1, s) && (s.key != lastKey || millis() - lastSeen > 800)) {
            char b[64];
            snprintf(b, sizeof(b), "SIG %lu %06lX %u %u", (unsigned long)khz, (unsigned long)s.key, s.te, s.guard);
            reply(b);
            lastKey = s.key;
            digitalWrite(PIN_LED, HIGH);
        }
        if(s.key == lastKey) lastSeen = millis();
        s.key = 0;
    }
    if(millis() - lastRssi > 250) {
        lastRssi = millis();
        bt.print("RSSI "); bt.println(rssiDbm(readStatus(0x34)));
        if(millis() - lastSeen > 300) digitalWrite(PIN_LED, LOW);
    }
    delay(1);
}
