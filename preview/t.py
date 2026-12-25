import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for w,h,n in((1280,860,'d'),(390,844,'m')):
        pg=b.new_page(viewport={'width':w,'height':h});er=[];pg.on('pageerror',lambda e:er.append(str(e)))
        pg.goto('file://'+os.path.abspath('index.html'),wait_until='domcontentloaded')
        T=lambda t:pg.locator('.phone button',has_text=t).first.click()
        T('Set as');pg.wait_for_timeout(100);pg.screenshot(path=f'/tmp/{n}0.png');T('Infrared');T('Living room');T('On / Off');pg.wait_for_timeout(300);T('Vol +');T('Ch +');pg.wait_for_timeout(300);print(pg.inner_text('#tvT'),pg.inner_text('#vol'),pg.inner_text('#ch'));T('On / Off');pg.wait_for_timeout(300)
        pg.evaluate('onBack()');T('TV');T('On / Off');T('Start')
        pg.wait_for_function("document.querySelector('#tv').classList.contains('on')",timeout=120000);T('Stop');print(pg.inner_text('#status'));pg.screenshot(path=f'/tmp/{n}1.png')
        while pg.evaluate('onBack()'):pass
        T('NFC');T('Read card');pg.click('#card');pg.wait_for_timeout(900);print(pg.inner_text('#status'));pg.screenshot(path=f'/tmp/{n}2.png')
        while pg.evaluate('onBack()'):pass
        T('Keyboard');pg.wait_for_timeout(100);pg.wait_for_timeout(900);T('Test computer');pg.wait_for_timeout(500);pg.fill('.phone main input','Hello World!');T('Send text');pg.wait_for_timeout(700);print(pg.inner_text('#pc'));pg.screenshot(path=f'/tmp/{n}3.png')
        while pg.evaluate('onBack()'):pass
        T('GPIO');pg.wait_for_function("document.querySelector('#status').textContent=='Connected to the box'");T('GPIO 13: LOW');pg.wait_for_timeout(200);print('gpio',pg.inner_text('#gpioT'));pg.evaluate('onBack()')
        while pg.evaluate('onBack()'):pass
        T('Sub-GHz');pg.wait_for_function("document.querySelector('#status').textContent.startsWith('Ready')");T('Listen');pg.click('#fob');pg.wait_for_timeout(400);print(pg.inner_text('#status'),'|',pg.inner_text('#subT'),'|',pg.inner_text('#bt'));T('95D5D4');pg.fill('#modal input','Lamp');pg.locator('#modal button.main').click();T('Lamp');pg.wait_for_timeout(700);print(pg.inner_text('#status'),'|',pg.inner_text('#subT'));pg.screenshot(path=f'/tmp/{n}4.png');pg.evaluate('onBack()');pg.wait_for_timeout(3300);print(pg.inner_text('#bt'))
        print(er,pg.evaluate('document.documentElement.scrollWidth'))
    from PIL import Image
    s=Image.new('RGB',(1280*2+390*2,860),'white')
    for i in [0,4]:s.paste(Image.open(f'/tmp/d{i}.png').convert('RGB'),((i//4)*1280,0));s.paste(Image.open(f'/tmp/m{i}.png').convert('RGB'),(2560+i//4*390,0))
    s.resize((s.width//2,s.height//2)).save('/tmp/prev.png')
