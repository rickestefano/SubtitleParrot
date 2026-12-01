# Usage: python3 tools/make-og.py "BrandName"   (writes public/og.png)
import sys, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
name=sys.argv[1] if len(sys.argv)>1 else 'SubtitleParrot'
W,H=1200,630
im=Image.new('RGB',(W,H),'#08080c')
glow=Image.new('RGB',(W,H),'#08080c'); g=ImageDraw.Draw(glow)
g.ellipse([-150,-250,650,350],fill='#3b1f7a'); g.ellipse([700,350,1400,900],fill='#5a1740')
im=Image.blend(im,glow.filter(ImageFilter.GaussianBlur(140)),1)
d=ImageDraw.Draw(im)
f=lambda s,b=True: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if b else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',s)
def grad(w,h):
    g=Image.new('RGB',(w,h)); px=g.load(); stops=[(0,(139,92,246)),(.55,(236,72,153)),(1,(245,158,11))]
    for x in range(w):
        t=x/max(1,w-1)
        for i in range(len(stops)-1):
            a,ca=stops[i]; b,cb=stops[i+1]
            if a<=t<=b: k=(t-a)/(b-a); c=tuple(int(ca[j]+(cb[j]-ca[j])*k) for j in range(3))
        for y in range(h): px[x,y]=c
    return g
import os
mp=os.path.join(os.path.dirname(os.path.abspath(__file__)),'mark.png')
if os.path.exists(mp):
    mk=Image.open(mp).convert('RGBA').resize((84,84),Image.LANCZOS); im.paste(mk,(80,86),mk)
else:
    m=Image.new('L',(84,84),0); ImageDraw.Draw(m).rounded_rectangle([0,0,83,83],22,fill=255)
    im.paste(grad(84,84),(80,86),m)
    d.polygon([(114,106),(140,122),(114,138)],fill='white'); d.rounded_rectangle([100,146,144,153],3,fill='white')
d.text((188,92),name,font=f(62),fill='white')
d.text((80,236),'AI subtitles & translation',font=f(60),fill='white')
t2='for any video, in 40+ languages'; tw=int(d.textlength(t2,font=f(46,False)))
mask=Image.new('L',(tw+10,64),0); ImageDraw.Draw(mask).text((0,0),t2,font=f(46,False),fill=255)
im.paste(grad(tw+10,64),(80,316),mask)
d.rounded_rectangle([80,452,1120,540],20,fill=(22,22,31),outline=(48,48,64),width=2)
d.text((600,496),'Free  ·  No signup  ·  SRT / VTT  ·  Bilingual captions',font=f(32),fill='#ededf3',anchor='mm')
im.save('public/og.png',optimize=True)
