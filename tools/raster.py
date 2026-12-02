import json, base64
from PIL import Image, ImageDraw
W=2400; LAT0=84; LAT1=-58; H=round(W*(LAT0-LAT1)/360)
S=4  # supersample
fc=json.load(open('countries.geojson'))
img=Image.new('L',(W*S,H*S),0); d=ImageDraw.Draw(img)
names=[]
def px(lon,lat): return ((lon+180)/360*W*S, (LAT0-lat)/(LAT0-LAT1)*H*S)
feats=[f for f in fc['features'] if f['geometry'] and f['properties'].get('name')!='Antarctica']
# big countries first so small ones overwrite
def area(f):
    g=f['geometry'];polys=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    a=0
    for p in polys:
        r=p[0];a+=abs(sum(r[i][0]*r[i-1][1]-r[i-1][0]*r[i][1] for i in range(len(r))))
    return a
feats.sort(key=area,reverse=True)
for i,f in enumerate(feats):
    names.append(f['properties']['name']); idx=i+1
    g=f['geometry'];polys=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    for p in polys:
        ring=p[0]
        if max(abs(ring[k][0]-ring[k-1][0]) for k in range(1,len(ring)))>180:
            u=[(c[0]+360 if c[0]<0 else c[0],c[1]) for c in ring]
            d.polygon([px(*c) for c in u],fill=idx); d.polygon([px(c[0]-360,c[1]) for c in u],fill=idx); continue
        d.polygon([px(*c[:2]) for c in ring],fill=idx)
        for hole in p[1:]: d.polygon([px(*c[:2]) for c in hole],fill=0)
import numpy as np
A=np.array(img,dtype=np.uint8).reshape(H,S,W,S).transpose(0,2,1,3).reshape(H,W,S*S)
landfrac=(A>0).mean(axis=2)
center=A[:,:,(S//2)*S+S//2]
first=np.where(A>0,A,0).max(axis=2)
grid=np.where(landfrac>=.5,np.where(center>0,center,first),0).astype(np.uint8)
small=Image.fromarray(grid,'L');sp=small.load()
data=list(small.get_flattened_data())
out=bytearray(); i=0
while i<len(data):
    v=data[i]; n=1
    while i+n<len(data) and data[i+n]==v and n<255: n+=1
    out+=bytes([v,n]); i+=n
present=set(data)
print(W,H,len(names),'land',sum(1 for v in data if v),'rle',len(out),'missing',[names[k-1] for k in range(1,len(names)+1) if k not in present][:40])
json.dump({'W':W,'H':H,'names':names,'rle':base64.b64encode(out).decode()},open('map.json','w'))
prev=Image.new('RGB',(W,H)); pp=prev.load()
for y in range(H):
    for x in range(W):
        v=sp[x,y]; pp[x,y]=(20,40,90) if v==0 else ((v*67)%200+40,(v*131)%200+40,(v*29)%200+40)
prev.save('preview.png')

# ---- terreno: montagne (Natural Earth Range/mtn), fiumi e laghi ----
def geoms(path,cls=None):
    d=json.load(open(path))
    for f in d['features']:
        p=f['properties'];fc=p.get('FEATURECLA') or p.get('featurecla')
        if cls and fc not in cls: continue
        if f['geometry']: yield f['geometry'],p
def polys(g):
    return g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
def blocks(im,thr):
    A=np.array(im,dtype=np.uint8).reshape(H,S,W,S).transpose(0,2,1,3).reshape(H,W,S*S)
    return (A>0).sum(axis=2)>=thr
mt=Image.new('L',(W*S,H*S),0);dm=ImageDraw.Draw(mt)
for g,p in geoms('ne/ne_50m_geography_regions_polys.geojson',{'Range/mtn'}):
    for poly in polys(g):
        ring=poly[0]
        if max(abs(ring[k][0]-ring[k-1][0]) for k in range(1,len(ring)))>180: continue
        dm.polygon([px(*c[:2]) for c in ring],fill=1)
rv=Image.new('L',(W*S,H*S),0);dr=ImageDraw.Draw(rv)
for g,p in geoms('ne/ne_50m_rivers_lake_centerlines.geojson'):
    lines=g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]
    for ln in lines:
        pts=[px(*c[:2]) for c in ln]
        if len(pts)>1: dr.line(pts,fill=1,width=S)
lk=Image.new('L',(W*S,H*S),0);dl=ImageDraw.Draw(lk)
for g,p in geoms('ne/ne_50m_lakes.geojson'):
    for poly in polys(g):
        dl.polygon([px(*c[:2]) for c in poly[0]],fill=1)
MT=blocks(mt,8);RV=blocks(rv,5);LK=blocks(lk,8)
grid2=grid.copy();grid2[LK]=0
ter=np.zeros((H,W),np.uint8);ter[MT]=1;ter[RV&~MT]=2;ter[grid2==0]=0;ter[LK&(grid>0)]=3
def rle_arr(a):
    a=a.flatten().tolist();out=bytearray();i=0
    while i<len(a):
        v=a[i];n=1
        while i+n<len(a) and a[i+n]==v and n<255: n+=1
        out+=bytes([v,n]);i+=n
    return base64.b64encode(out).decode()
m=json.load(open('map.json'))
m['rle']=rle_arr(grid2);m['ter']=rle_arr(ter)
json.dump(m,open('map.json','w'))
print('mountain cells',int((ter==1).sum()),'river cells',int((ter==2).sum()),'lake cells',int((LK&(grid>0)).sum()),'ter rle',len(m['ter']))
pv=np.array(prev).copy() if False else None
img2=Image.new('RGB',(W,H));q=img2.load()
for y in range(H):
    for x in range(W):
        v=grid2[y,x];t=ter[y,x]
        q[x,y]=(20,40,90) if v==0 else (120,100,80) if t==1 else (70,140,220) if t==2 else (220,210,170)
img2.crop((1000,80,1700,450)).save('terrain_preview.png')

# ---- terreno dalle altitudini reali (ETOPO1 10', fatiando-data, CC-BY) ----
# codici: 0 pianura, 1 montagna, 2 fiume, 3 lago, 4 collina, 5 vetta, 6 deserto
import h5py
from scipy.interpolate import RegularGridInterpolator
f=h5py.File('dem/topo.nc','r');Z=f['topography'][:].astype(np.float32);la=f['latitude'][:];lo=f['longitude'][:]
interp=RegularGridInterpolator((la,lo),Z)
lats=84-(np.arange(H)+.5)/H*142;lons=-180+(np.arange(W)+.5)/W*360
LA,LO=np.meshgrid(lats,lons,indexing='ij');E=interp(np.stack([LA,LO],-1))
ds=Image.new('L',(W*S,H*S),0);dd=ImageDraw.Draw(ds)
for g,p in geoms('ne/ne_50m_geography_regions_polys.geojson',{'Desert'}):
    for poly in polys(g):
        ring=poly[0]
        if max(abs(ring[k][0]-ring[k-1][0]) for k in range(1,len(ring)))>180: continue
        dd.polygon([px(*c[:2]) for c in ring],fill=1)
DS=blocks(ds,8)
land=grid2>0
T=np.zeros((H,W),np.uint8)
MT_E=1300
T[land&(E>=300)]=4
T[land&DS&(E<MT_E)]=6
T[land&(E>=MT_E)]=1
T[land&((E>=3200)|((LA>=60)&(E>=1000)))]=5   # vette e calotte di ghiaccio (Groenlandia)
T[land&RV&(E<MT_E)]=2
T[LK&(grid>0)]=3
m=json.load(open('map.json'));m['ter']=rle_arr(T);json.dump(m,open('map.json','w'))
from collections import Counter
print('terreno',{k:int(v) for k,v in zip(*np.unique(T[land],return_counts=True))})
COL={0:(168,198,128),4:(122,158,94),1:(150,150,150),5:(232,234,236),2:(110,160,205),6:(226,206,150),3:(44,92,138)}
pv=np.zeros((H,W,3),np.uint8);pv[:]=(15,43,74)
for k,c in COL.items(): pv[(T==k)&(land|(T==3))]=c
Image.fromarray(pv).crop((1100,120,1500,360)).resize((800,480),Image.NEAREST).save('terrain_eu.png')
Image.fromarray(pv).resize((1200,474)).save('terrain_world.png')
