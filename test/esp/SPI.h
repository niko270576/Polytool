#pragma once
struct SPISettings{SPISettings(uint32_t,int,int);};struct S_{void begin(int,int,int,int);void beginTransaction(SPISettings);void endTransaction();uint8_t transfer(uint8_t);};extern S_ SPI;
