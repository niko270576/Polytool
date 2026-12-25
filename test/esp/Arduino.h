#pragma once
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#define IRAM_ATTR
#define CONFIG_BT_SPP_ENABLED 1
enum{LOW,HIGH,INPUT,OUTPUT,INPUT_PULLUP,CHANGE,SERIAL_8N1,MSBFIRST,SPI_MODE0};
uint32_t micros();uint32_t millis();void delay(uint32_t);void delayMicroseconds(uint32_t);int digitalRead(int);void digitalWrite(int,int);void pinMode(int,int);
int digitalPinToInterrupt(int);void attachInterrupt(int,void(*)(),int);void detachInterrupt(int);
struct Ser{void begin(int);template<class T>void println(T);};extern Ser Serial;
struct HardwareSerial { void begin(long); void begin(long, int, int, int); int available(); int read(); };
extern HardwareSerial Serial2;
