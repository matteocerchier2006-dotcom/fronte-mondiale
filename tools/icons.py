from PIL import Image, ImageDraw
import math
def icon(size,maskable=False,path='x.png'):
    S=size*4;im=Image.new('RGBA',(S,S),(0,0,0,0));d=ImageDraw.Draw(im)
    bg=(15,43,74,255)
    if maskable: d.rectangle([0,0,S,S],fill=bg)
    else: d.rounded_rectangle([0,0,S-1,S-1],radius=S*0.22,fill=bg)
    k=0.78 if maskable else 1.0 # zona sicura per le icone adattive
    cx=cy=S/2;R=S*0.36*k
    d.ellipse([cx-R,cy-R,cx+R,cy+R],fill=(226,214,178,255))
    # meridiani e paralleli
    for i in range(-2,3):
        w=R*abs(math.cos(i*math.pi/6));d.ellipse([cx-w,cy-R,cx+w,cy+R],outline=(190,176,140,255),width=max(2,S//160))
        y=cy+i*R/3;hw=math.sqrt(max(0,R*R-(y-cy)**2));d.line([cx-hw,y,cx+hw,y],fill=(190,176,140,255),width=max(2,S//160))
    # territorio rosso
    pts=[(-.55,-.25),(-.1,-.55),(.35,-.35),(.45,.05),(.15,.4),(-.3,.35),(-.6,.1)]
    d.polygon([(cx+x*R,cy+y*R) for x,y in pts],fill=(214,58,44,255),outline=(150,36,28,255))
    # bandiera
    fx,fy=cx+R*0.05,cy-R*0.05;d.line([fx,fy,fx,fy-R*0.75],fill=(243,238,224,255),width=max(3,S//60))
    d.polygon([(fx,fy-R*0.75),(fx+R*0.5,fy-R*0.62),(fx,fy-R*0.48)],fill=(243,238,224,255))
    d.ellipse([cx-R,cy-R,cx+R,cy+R],outline=(243,238,224,255),width=max(3,S//70))
    im.resize((size,size),Image.LANCZOS).save(path)
import os;os.makedirs('dist/icons',exist_ok=True)
icon(192,False,'dist/icons/icon-192.png');icon(512,False,'dist/icons/icon-512.png');icon(512,True,'dist/icons/icon-maskable-512.png');icon(180,True,'dist/icons/apple-touch-icon.png');icon(64,False,'dist/icons/favicon.png')
