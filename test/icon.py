import json,subprocess
from PIL import Image,ImageDraw
rows=json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require('./assets/owl.js').frame({eyes:'open',look:0})))"]))
i=Image.new('RGBA',(192,192),(0,0,0,0));d=ImageDraw.Draw(i);d.rounded_rectangle((8,8,183,183),30,fill='#0B0D0A')
for y,r in enumerate(rows):
    for x,on in enumerate(r):
        if on:d.rectangle((26+x*7,26+y*7,32+x*7,32+y*7),fill='#C3D66E')
i.save('res/mipmap-xxxhdpi/ic_launcher.png')
