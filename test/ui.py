import json,sys,os
from playwright.sync_api import sync_playwright
A=os.path.abspath('assets')
MOCK='''(()=>{const fs={},L=window.LOG={ir:[],hid:[],calls:[]};const ev=(e,d=5)=>setTimeout(()=>window.onNative(e),d);const cb=(n)=>(...a)=>{L.calls.push([n,...a])};
window.Native={info:()=>JSON.stringify({model:'Xiaomi Mi 9 Pro 5G',android:'11',sdk:30,ir:true,irRanges:[[30000,60000]],nfc:true,nfcOn:true,classic:true,bt:true,home:!!window.HOME,hce:true,sim:true,deviceOwner:!!window.OWNER,kiosk:!!window.KIOSK}),battery:()=>82,radioStart:()=>{L.calls.push(['radioStart']);ev({t:'radio',state:window.BOX===0?'unpaired':'connecting'},2);if(window.BOX!==0)ev({t:'radioLine',line:(window.CAPS||'POLYTOOL 2 OK SUB GPIO IR RFID IBTN')},30)},radioStop:cb('radioStop'),radioSend:l=>{L.calls.push(['rs',l]);ev({t:'radioLine',line:l.startsWith('TX')?'OK TX':l.startsWith('RX')?'OK RX':'OK IDLE'})},apps:()=>ev({t:'apps',list:[{n:'Settings',c:'s'},{n:'Camera',c:'k'},{n:'Phone',c:'t'}]}),openApp:cb('open'),chooseHome:()=>{window.HOME=true;ev({t:'resume'})},simOwner:()=>{window.OWNER=true;ev({t:'resume'})},releaseOwner:()=>{window.OWNER=window.KIOSK=false;ev({t:'kiosk',on:false})},kiosk:(on)=>{window.KIOSK=on;ev({t:'kiosk',on})},tag:(...a)=>{L.calls.push(['tag',...a]);return ''},
asset:n=>ASSETS[n],irSend:(id,f,c)=>{L.ir.push([f,c]);ev({t:'ir',id,err:''})},
list:d=>JSON.stringify(Object.keys(fs).filter(k=>k.startsWith(d+'/')).map(k=>k.slice(d.length+1)).sort()),
readFile:n=>{if(!(n in fs))throw Error('nofile');return fs[n]},writeFile:(n,t)=>{fs[n]=t;return true},deleteFile:n=>delete fs[n],
importFile:cb('import'),exportFile:cb('export'),nfcMode:cb('nfc'),openSettings:cb('settings'),vibrate(){},keepScreen:cb('screen'),
hidStart:()=>ev({t:'hid',state:'ready',name:''}),hidStop(){},hidDevices:()=>JSON.stringify([{name:'Laptop',addr:'AA:BB',major:256},{name:'Headset',addr:'CC',major:1024}]),
hidConnect:()=>ev({t:'hid',state:'connected',name:'Laptop'}),hidDisconnect:()=>ev({t:'hid',state:'ready',name:''}),hidReport:(i,h)=>{L.hid.push([i,h]);return true},hidDiscoverable:cb('disc')}})()'''
assets={'ir/%s.ir'%n:open(A+'/ir/%s.ir'%n).read() for n in('tv','audio','projector','ac')}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');pg=b.new_page(viewport={'width':393,'height':800},device_scale_factor=2,has_touch=True)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and errs.append(m.text))
    pg.add_init_script('const ASSETS='+json.dumps(assets)+';'+MOCK);pg.goto('file://'+A+'/index.html')
    shots=[]
    def shot(n): pg.wait_for_timeout(120);pg.screenshot(path='/tmp/s_%s.png'%n);shots.append(n)
    def tap(t,exact=True): pg.get_by_role('button',name=t,exact=exact).first.click()
    def back(): assert pg.evaluate('onBack()')
    st=lambda: pg.inner_text('#status')
    shot('home')
    tap('Apps',False);pg.wait_for_timeout(60);pg.fill('main input','camera');assert pg.locator('.app').count()==1;shot('apps');tap('Camera');assert pg.evaluate("LOG.calls.slice(-1)[0].join()")=='open,k';pg.evaluate("onNative({t:'home'})");assert pg.inner_text('#title')=='Polytool'
    tap('Set as the phone’s home screen');pg.wait_for_timeout(60);assert pg.locator('main button.main').count()==0;shot('home2')
    tap('NFC',False);tap('Phone as tag',False);tap('Start');assert pg.inner_text('#toast').startswith('Enter');pg.fill('main input','https://example.com');tap('Start');assert pg.evaluate("LOG.calls.some(c=>c.join()=='tag,uri,https://example.com')");pg.evaluate("onNative({t:'tagRead'})");shot('hce');back();assert pg.evaluate("LOG.calls.some(c=>c.join()=='tag,off,')");back()
    tap('Sub-GHz',False);pg.wait_for_timeout(450);assert st().startswith('Ready'),st();tap('Listen');pg.wait_for_timeout(50);assert pg.evaluate("LOG.calls.slice(-1)[0].join()")=='rs,RX 433920'
    pg.evaluate("onNative({t:'radioLine',line:'RSSI -60'});onNative({t:'radioLine',line:'SIG 433920 95D5D4 400 30'});onNative({t:'radioLine',line:'SIG 433920 95D5D4 401 30'})");shot('sub');assert pg.locator('.row',has_text='95D5D4').count()==1
    tap('95D5D4',False);pg.fill('#modal input','Lamp');pg.locator('#modal button.main').click();tap('Lamp',False);pg.wait_for_timeout(60);assert pg.evaluate("LOG.calls.slice(-1)[0].join()")=='rs,TX 433920 95D5D4 400 30 8';assert st()=='Sent Lamp'
    tap('Manage');tap('Export .sub');x=pg.evaluate("LOG.calls.slice(-1)[0]");assert 'Key: 00 00 00 00 00 95 D5 D4' in x[2] and 'Frequency: 433920000' in x[2];back();pg.wait_for_timeout(100)
    pg.evaluate("t=>onNative({t:'import',kind:'sub',name:'Bell.sub',text:t})",x[2]);assert pg.locator('.row',has_text='Bell').count()==1 or pg.wait_for_timeout(100) or pg.locator('.row',has_text='Bell').count()==1
    pg.evaluate("onNative({t:'import',kind:'sub',name:'R.sub',text:'Filetype: Flipper SubGhz RAW File\\nProtocol: RAW'})");assert 'Only fixed' in pg.inner_text('#toast')
    back();assert pg.evaluate("LOG.calls.slice(-1)[0][0]")=='radioStop';pg.evaluate('window.BOX=0');tap('Sub-GHz',False);pg.wait_for_timeout(60);assert 'not paired' in st();shot('unpaired');back();pg.evaluate('window.BOX=1')
    tap('GPIO',False);pg.wait_for_timeout(120);assert 'Connected' in st(),st();tap('GPIO 13: LOW',False);pg.wait_for_timeout(40);assert pg.evaluate("LOG.calls.some(c=>c.join()=='rs,SET 13 1')");assert st()=='GPIO 13 HIGH';shot('gpio');back()
    pg.evaluate('window.BOX=1')
    tap('RFID 125 kHz',False);pg.wait_for_timeout(120);assert 'Connected' in st(),st();pg.evaluate("onNative({t:'radioLine',line:'RFID 1A2B3C4D5E'})");assert pg.locator('.row',has_text='1A2B3C4D5E').count()==1;tap('1A2B3C4D5E',False);pg.fill('#modal input','Fob');pg.locator('#modal button.main').click();pg.wait_for_timeout(60);assert pg.locator('.row',has_text='Fob').count()>=1;shot('rfid');back()
    tap('iButton',False);pg.wait_for_timeout(100);assert 'Connected' in st();pg.evaluate("onNative({t:'radioLine',line:'IBTN 01DEADBEEFFACE4E'})");assert pg.locator('.row',has_text='01DEADBEEFFACE4E').count()==1;back()
    pg.evaluate("window.CAPS='POLYTOOL 2 OK GPIO'");tap('iButton',False);pg.wait_for_timeout(120);assert 'not connected' in st().lower(),st();shot('nocap');pg.evaluate('window.CAPS=null');back()
    tap('Infrared',False);tap('Learn from a remote (box)',False);pg.wait_for_timeout(120);assert 'Connected' in st();pg.evaluate("onNative({t:'radioLine',line:'IRRAW 38000 9000 4500 560 1690 560 560 560 39000'})");assert pg.locator('.row',has_text='edges').count()==1;tap('Learned signal',False);pg.wait_for_timeout(60);assert pg.locator('#modal').count()==1;pg.locator('#modal button',has_text='Cancel').click();back();back()
    tap('Infrared',False);shot('ir')
    tap('TV');tap('On / Off');tap('Start');pg.wait_for_timeout(900);tap('Stop, it reacted');pg.wait_for_timeout(300)
    n=pg.evaluate('LOG.ir.length');pg.wait_for_timeout(500);assert n==pg.evaluate('LOG.ir.length')>3;s1=st();tap('◀ Previous');print(s1,'|',st());shot('scan')
    tap('This one works, save it');pg.fill('#modal input >> nth=0','Living room');shot('save');tap('Save');back();back();shot('ir2')
    tap('Living room',False);n=pg.evaluate('LOG.ir.length');pg.get_by_role('button',name='On / Off').dispatch_event('pointerdown',{});pg.wait_for_timeout(500);pg.get_by_role('button',name='On / Off').dispatch_event('pointerup',{});pg.wait_for_timeout(200);k=pg.evaluate('LOG.ir.length');pg.wait_for_timeout(300);assert k==pg.evaluate('LOG.ir.length')>n+2,'hold';
    pg.get_by_role('button',name='On / Off').click();pg.wait_for_timeout(150);assert pg.evaluate('LOG.ir.length')==k+1,'tap once'
    tap('New button');pg.fill('#modal input >> nth=0','Vol_up');pg.select_option('#modal select','Samsung32');pg.fill('#modal input >> nth=1','07 00 00 00');pg.fill('#modal input >> nth=2','07 00 00 00');tap('Add')
    pg.get_by_role('button',name='Vol +').click();pg.wait_for_timeout(200);shot('remote');tap('Export .ir');print(pg.evaluate('LOG.calls').pop())
    pg.evaluate("onNative({t:'import',kind:'ir',name:'LG.ir',text:Native.asset('ir/projector.ir')})");pg.wait_for_timeout(100);print(pg.inner_text('#title'),pg.inner_text('#toast'));
    pg.evaluate("onNative({t:'import',kind:'ir',name:'x.jpg',text:'junk'})");print(pg.inner_text('#toast'))
    while pg.evaluate('onBack()'):pass
    tap('NFC',False);shot('nfc');tap('Read card',False);assert pg.evaluate("LOG.calls.some(c=>c[0]=='nfc'&&c[1]=='read')")
    pages=['04 85 92 9B','8A A0 61 81','CA 48 00 00','E1 10 12 00']+['01 02 03 04']*37+[None]*4
    pg.evaluate('t=>onNative({t:"nfc",tag:t})',{'uid':'04 85 92 8A A0 61 81','techs':['NfcA','MifareUltralight','Ndef'],'atqa':'00 44','sak':'00','ndef':{'size':137,'writable':True,'records':[{'kind':'uri','text':'https://example.com'}]},'ultralight':{'type':'NTAG213','pages':pages,'version':'00 04 04 02 01 00 0F 03','counters':[0,0,0],'tearing':['00']*3}});shot('tag')
    tap('Save');pg.fill('#modal input','Card');pg.locator('#modal button.main').click();back();assert pg.evaluate("LOG.calls.slice(-1)[0][1]")=='off';pg.locator('.row',has_text='NTAG213').click();assert 'Flipper Zero' in pg.inner_text('main');assert 'Page' not in pg.inner_text('pre');shot('saved');back()
    tap('Write tag',False);tap('Write to the next tag');print(pg.inner_text('#toast'));pg.fill('main input','https://example.com');tap('Write to the next tag');assert pg.evaluate("LOG.calls.slice(-1)[0].join()")=='nfc,write,uri,https://example.com';shot('write');pg.evaluate("onNative({t:'nfcWritten'})");print(st())
    while pg.evaluate('onBack()'):pass
    tap('Keyboard and mouse',False);pg.wait_for_timeout(100);shot('pair');tap('Laptop',False);pg.wait_for_timeout(100);shot('kbd')
    pg.fill('main input','Hi α');tap('Send text');pg.wait_for_timeout(200);print(pg.evaluate('LOG.hid'),pg.inner_text('#toast'))
    pg.evaluate('LOG.hid.length=0');bx=pg.locator('#pad').bounding_box();pg.mouse.move(bx['x']+50,bx['y']+50);pg.mouse.down();pg.mouse.move(bx['x']+110,bx['y']+80,steps=8);pg.wait_for_timeout(40);pg.mouse.up();print('move',pg.evaluate('LOG.hid'));pg.evaluate('LOG.hid.length=0');pg.mouse.click(bx['x']+50,bx['y']+50);pg.wait_for_timeout(50);print('click',pg.evaluate('LOG.hid'))
    back();tap('Scripts',False);tap('New script');pg.fill('#modal input','Demo');tap('Create');shot('script');tap('Run');pg.wait_for_timeout(100);pg.evaluate('LOG.hid.length=0');tap('Start');pg.wait_for_timeout(400);print(st(),pg.evaluate('LOG.hid.length'));shot('run')
    while pg.evaluate('onBack()'):pass
    tap('Snake',False);pg.wait_for_timeout(500);tap('Up');pg.wait_for_timeout(300);shot('snake');pg.wait_for_timeout(2500);print(st());back()
    tap('My phone',False);shot('dev')
    tap('System mode',False);pg.wait_for_timeout(120)
    assert 'dpm set-device-owner gr.polytool.app' in pg.input_value('#main input'),'cmd'
    tap('Simulate: set as Device Owner');pg.wait_for_timeout(200)
    assert pg.locator('#main button',has_text='Lock the phone').count()==1,'kiosk btn'
    pg.locator('#main button',has_text='Lock the phone').click();pg.wait_for_timeout(200)
    assert 'Kiosk is on' in pg.inner_text('#main'),'kiosk on';shot('sysmode');tap('Remove System mode');shot('release');pg.locator('#modal button.main').click();pg.wait_for_timeout(200);assert pg.locator('#main button',has_text='Simulate: set').count()==1,'released';back();pg.set_viewport_size({'width':320,'height':600});back();shot('small')
    print('overflow',pg.evaluate('document.documentElement.scrollWidth>innerWidth'),'errors',errs)
    b.close()
from PIL import Image
im=[Image.open('/tmp/s_%s.png'%n).convert('RGB').resize((393,800)) for n in shots if n!='small'];c=8
sh=Image.new('RGB',(c*400,((len(im)+c-1)//c)*810),'white')
for i,x in enumerate(im):sh.paste(x,((i%c)*400,(i//c)*810))
sh.save('/tmp/sheet.png')
