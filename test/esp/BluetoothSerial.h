#pragma once
struct BluetoothSerial{bool begin(const char*);bool hasClient();int available();int read();void print(const char*);void print(char);void print(int);void print(unsigned);void print(unsigned long);void println(const char*);void println(int);};
