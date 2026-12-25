const IR=require('../assets/ir.js'),fs=require('fs'),cp=require('child_process');
const q=[];let sig=0,raw=0;
for(const f of ['tv','audio','projector','ac']){const t=fs.readFileSync(__dirname+'/../assets/ir/'+f+'.ir','utf8');const r=IR.parse(t);
 const names=(t.match(/^name:/gm)||[]).length;console.log(f,'signals',r.signals.length,'of',names,'skipped',r.skipped);
 const rt=IR.parse(IR.serialize(r.signals));if(JSON.stringify(rt.signals)!==JSON.stringify(r.signals))throw 'roundtrip '+f;
 r.signals.forEach(s=>{if(s.type==='raw'){raw++;return}sig++;for(const n of [1,2,4])for(const g of [0,1])q.push([s.protocol,s.address,s.command,n,g])})}
for(const p in IR.protocols)for(let i=0;i<300;i++)q.push([p,Math.random()*2**32>>>0,Math.random()*2**32>>>0,1+i%4,i&1]);
const out=cp.execFileSync(__dirname+'/ref',{input:q.map(x=>[x[0],x[1].toString(16),x[2].toString(16),x[3],x[4]].join(' ')).join('\n'),maxBuffer:1e9}).toString().trim().split('\n');
const bad={};q.forEach((x,i)=>{const w=IR.encode({protocol:x[0],address:x[1],command:x[2]},x[3],x[4]);const s=[w.f,...w.d].join(' ');if(s!==out[i]){bad[x[0]]=(bad[x[0]]||0)+1;if(bad[x[0]]===1)console.log(x,'\nJS ',s.slice(0,700),'\nREF',out[i].slice(0,700))}});
console.log('parsed',sig,'raw',raw,'comparisons',q.length,'mismatches',JSON.stringify(bad));
