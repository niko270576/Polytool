#pragma once
#include <assert.h>
#include <stdlib.h>
#define furi_assert(...) do{ if(!(__VA_ARGS__)) abort(); }while(0)
#define furi_check(...) do{ if(!(__VA_ARGS__)) abort(); }while(0)
#define furi_crash(...) abort()
