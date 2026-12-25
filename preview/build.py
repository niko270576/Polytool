import json,re,os
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda p:open(p,encoding='utf-8').read()
import base64
css=re.sub(r'url\((fonts/[^)]+)\)',lambda m:'url(data:font/woff2;base64,'+base64.b64encode(open('../assets/'+m[1],'rb').read()).decode()+')',r('../assets/app.css'))
out=[]
for l in css.split('\n'):
    if l.startswith(':root{'): l=l.replace(':root','.phone')
    elif l.startswith('html,body{'): l='.phone{background:var(--body);color:var(--text);font:500 20px/1.25 Pix,monospace}'
    elif l.startswith('body{'): l='.phone{display:flex;flex-direction:column;-webkit-user-select:none;user-select:none}'
    elif re.match(r'(button,input|main\{|h2|p\.|label|input|textarea|pre|dl)',l): 
        l=re.sub(r'(^|\}|,(?![^{]*\}))(?=[a-z.])',r'\1.phone ',l)
    out.append(l)
lib={'ir/%s.ir'%n:r('../assets/ir/%s.ir'%n) for n in('tv','audio','projector','ac')}
s=lambda t:'<script>\n'+t.replace('</','<\\/')+'\n</script>\n'
h=r('head.html')+'\n'.join(out)+r('body.html')+s('const LIB='+json.dumps(lib,ensure_ascii=False)+';')+''.join(s(r('../assets/'+f)) for f in('ir.js','keys.js','nfcfile.js','subfile.js','keyfiles.js','owl.js'))+s(r('sim.js'))+s(r('../assets/app.js'))+'</body></html>\n'
open('index.html','w',encoding='utf-8').write(h);print(len(h))
