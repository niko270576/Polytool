const K=require('../assets/keys.js'),F=require('../assets/nfcfile.js'),fs=require('fs'),A=require('assert');
// HID descriptor: report sizes per id
const src=fs.readFileSync(__dirname+'/../src/gr/polytool/app/HidLink.java','utf8');
const hex=[...src.slice(src.indexOf('DESC ='),src.indexOf('private final Context')).matchAll(/"([0-9A-F ]+)"/g)].map(m=>m[1]).join('').replace(/ /g,'').match(/../g).map(x=>parseInt(x,16));
let i=0,id=0,sz=0,cnt=0,depth=0,inp={},out={};while(i<hex.length){const b=hex[i++],n=[0,1,2,4][b&3];let v=0;for(let k=0;k<n;k++)v|=hex[i++]<<(8*k);const t=b&0xfc;
 if(t==0x84)id=v;if(t==0x74)sz=v;if(t==0x94)cnt=v;if(t==0x80)inp[id]=(inp[id]||0)+sz*cnt;if(t==0x90)out[id]=(out[id]||0)+sz*cnt;if(t==0xa0)depth++;if(t==0xc0)depth--}
console.log('descriptor bits',inp,out,'depth',depth);A.deepEqual(inp,{1:64,2:32,3:16});A.equal(depth,0);
A.equal(K.kb(0,[4]).length,16);A.equal(K.mouse(1,-200,5,0),'01810500');A.equal(K.media(0xE9),'E900');
// the firmware's own demo scripts
for(const f of fs.readdirSync(process.argv[2]+'/applications/main/bad_usb/resources/badusb').filter(x=>x.endsWith('.txt'))){const c=K.compile(fs.readFileSync(process.argv[2]+'/applications/main/bad_usb/resources/badusb/'+f,'utf8'));console.log(f,c.steps.length,c.errors.slice(0,3),c.skipped)}
A.deepEqual(K.combo('CTRL-ALT DELETE'),[5,76]);A.deepEqual(K.combo('GUI r'),[8,21]);A.deepEqual(K.combo('CTRL -'),[1,45]);A.equal(K.combo('FOO'),null);
const c=K.compile('STRING aB!').steps.filter(s=>s.r).map(s=>s.h);A.deepEqual(c.slice(0,5),['0000040000000000','0000000000000000','0200050000000000','0000000000000000','02001E0000000000']);
// .nfc: same key order as the firmware loader reads
const pages=Array.from({length:45},(_,i)=>'01 02 03 04');
const t={uid:'04 85 90 54 12 98 23',techs:['NfcA'],atqa:'00 44',sak:'00',ultralight:{type:'NTAG213',pages,version:'00 04 04 02 01 00 0F 03'}};
const mine=F.build(t).split('\n').map(l=>l.split(':')[0]);
const doc=fs.readFileSync(process.argv[2]+'/documentation/file_formats/NfcFileFormats.md','utf8').split('## NTAG/Ultralight')[1].split('### Description')[0].split('\n').map(x=>x.trim()).filter(x=>x&&!/^#|^\.\.\./.test(x)).map(l=>l.split(':')[0]);
let p=0;for(const k of doc){if(/^Page \d+$/.test(k)&&+k.slice(5)>44)continue;const q=mine.indexOf(k,p);A(q>=0,'missing/out of order '+k);p=q}
A.equal(F.parse(F.build(t)).rows.length,45);console.log('all ok');
