#include "../../esp32/polytool_radio/radio_core.h"
#include "../../esp32/polytool_radio/modules_core.h"
#include <assert.h>
#include <vector>
#include <random>
// Reference: the state machine of princeton.c, kept as close to the source as C++ allows.
#define DURATION_DIFF(x,y) (((x)<(y))?((y)-(x)):((x)-(y)))
struct Ref{int st=0;uint64_t d=0;uint32_t last_data=0,te=0,tl=0,n=0;uint32_t k=0,ote=0;
 bool feed(bool level,uint32_t du){const uint32_t s=390,l=1170,de=300;bool hit=false;switch(st){
 case 0:if((!level)&&(DURATION_DIFF(du,s*36)<de*36)){st=1;d=0;n=0;te=0;}break;
 case 1:if(level){tl=du;te+=du;st=2;}break;
 case 2:if(!level){if(du>=l*2){st=1;if(n==24){if(last_data==d&&last_data){te/=(n*4+1);k=d;ote=te;hit=true;}last_data=d;}d=0;n=0;te=0;break;}te+=du;
  if(DURATION_DIFF(tl,s)<de&&DURATION_DIFF(du,l)<de*3){d=d<<1;n++;st=1;}else if(DURATION_DIFF(tl,l)<de*3&&DURATION_DIFF(du,s)<de){d=d<<1|1;n++;st=1;}else st=0;}else st=0;break;}return hit;}};
int main(){std::mt19937 r(1);int found=0,cases=0,agree=0;
 for(int t=0;t<20000;t++){Signal s{(uint32_t)(r()%0xFFFFFF+1),(uint16_t)(150+r()%400),(uint8_t)(20+r()%20)};
  std::vector<std::pair<bool,uint32_t>> v;for(int i=0;i<40;i++)v.push_back({!(i&1),20+r()%400});v.push_back({true,s.te});v.push_back({false,(uint32_t)s.te*s.guard});
  uint32_t d[FRAME_LEN];buildFrame(s,d);uint32_t sum=0;for(int i=0;i<FRAME_LEN;i++)sum+=d[i];assert(sum==frameUs(s));
  int jit=t%3?30:120;for(int k=0;k<4;k++)for(int i=0;i<FRAME_LEN;i++)v.push_back({!(i&1),(uint32_t)((int)d[i]+(int)(r()%(2*jit+1))-jit)});
  Princeton p;Ref q;bool ok=false;for(auto&e:v){Signal o{};bool a=p.feed(e.first,e.second,o),b=q.feed(e.first,e.second);assert(a==b);if(a){assert(o.key==q.k&&o.te==q.ote);agree++;if(o.key==s.key)ok=true;}}
  if(s.te>=200&&s.te<=500&&jit==30){cases++;found+=ok;}}
 // rolling-code shaped traffic (KeeLoq, 66 bits, new code every time) must never be reported
 int leak=0;for(int t=0;t<5000;t++){Princeton p;Signal o;for(int k=0;k<6;k++){for(int i=0;i<12;i++){p.feed(1,400,o);p.feed(0,400,o);}p.feed(1,400,o);leak+=p.feed(0,4000,o);for(int i=0;i<66;i++){bool b=r()&1;leak+=p.feed(1,b?400:800,o);leak+=p.feed(0,b?800:400,o);}p.feed(1,400,o);leak+=p.feed(0,16000,o);}}
 uint32_t f;Signal s;uint8_t n;assert(!parseTx("TX 433920 95D5D4 400 30 8",f,s,n)&&f==433920&&s.key==0x95D5D4&&n==8);
 for(const char*b:{"TX 433920 95D5D4 400 30 11","TX 315000 95D5D4 400 30 8","TX 433920 0 400 30 8","TX 433920 95D5D4 50 30 8","TX 433920 95D5D4 400 30","TX 433920 95D5D4F 400 30 8","TX 433920 95D5D4 400 30 8 9","TX"})assert(parseTx(b,f,s,n));
 Airtime a;int c=0;while(a.take(1000,500))c++;assert(c==72&&!a.take(3000000,500)&&a.take(3700000,500));
 assert(freqWord(433920)==0x10B071&&rssiDbm(0)==-74&&rssiDbm(200)==-102);
 { uint8_t rom[8]={0x01,0xDE,0xAD,0xBE,0xEF,0xFA,0xCE,0}; rom[7]=maximCrc8(rom,7); assert(ds1990Valid(rom));
   rom[3]^=1; assert(!ds1990Valid(rom)); rom[3]^=1; rom[0]=0x02; assert(!ds1990Valid(rom));
   for(int t=0;t<5000;t++){uint8_t id[5];for(int i=0;i<5;i++)id[i]=(uint8_t)r();uint8_t x=0;for(int i=0;i<5;i++)x^=id[i];
    uint8_t f[14];f[0]=2;f[13]=3;const char*H="0123456789ABCDEF";uint8_t all[6];for(int i=0;i<5;i++)all[i]=id[i];all[5]=x;
    for(int i=0;i<6;i++){f[1+i*2]=H[all[i]>>4];f[2+i*2]=H[all[i]&15];}
    uint8_t o2[5];assert(parseRdm6300(f,o2));for(int i=0;i<5;i++)assert(o2[i]==id[i]);
    f[5]^=1;assert(!parseRdm6300(f,o2));f[5]^=1;f[0]=0;assert(!parseRdm6300(f,o2));f[0]=2;f[2]='G';assert(!parseRdm6300(f,o2));}
   printf("modules ok\n"); }
 printf("decoded %d/%d, agreements %d, rolling leaks %d, ok\n",found,cases,agree,leak);}
