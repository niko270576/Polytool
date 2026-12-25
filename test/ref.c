#include <stdio.h>
#include <string.h>
#include "infrared.h"
/* stdin: protocol addr cmd times toggle -> freq and merged timings, no outer spaces */
int main(void){ char p[32]; unsigned a,c; int times,tog;
 while(scanf("%31s %x %x %d %d",p,&a,&c,&times,&tog)==5){
  InfraredMessage m={.protocol=infrared_get_protocol_by_name(p),.address=a,.command=c,.repeat=false};
  InfraredEncoderHandler*h=infrared_alloc_encoder(); infrared_reset_encoder(h,&m); if(tog) infrared_reset_encoder(h,&m);
  int n=infrared_get_protocol_min_repeat_count(m.protocol); if(times>n)n=times;
  static unsigned d[20000]; int k=0; 
  while(n){ uint32_t u; bool l; InfraredStatus s=infrared_encode(h,&u,&l);
   if(!k&&!l){} else if(k&&((k%2==1)==l)) d[k-1]+=u; else d[k++]=u;
   if(s==InfraredStatusDone)n--; }
  if(k%2==0)k--;
  printf("%u",infrared_get_protocol_frequency(m.protocol)); for(int i=0;i<k;i++)printf(" %u",d[i]); puts("");
  infrared_free_encoder(h);} }
