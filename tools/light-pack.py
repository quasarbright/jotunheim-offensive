# Packs an hour's light from /tmp/bake into the four pictures the game loads, in light/. See light.sh.
import os,sys,numpy as np
from PIL import Image
h=sys.argv[1];o=os.path.dirname(os.path.abspath(__file__))+'/../light/';os.makedirs(o,exist_ok=True);B='/tmp/bake/'
def save(a,n,q):
    Image.fromarray(a).save(o+f'{h}-{n}.webp',quality=q,method=4);print(n,a.shape,os.path.getsize(o+f'{h}-{n}.webp')//1024,'KB')
t=np.fromfile(B+f'town-{h}.rgba',np.uint8).reshape(-1,4096,4);a=t[...,3]==0;t=t[...,:3].copy();t[a]=np.median(t[~a][::97],0);save(t,'town',82)
for n in('ground','roof'):
    t=np.fromfile(B+f'{n}-{h}.rgba',np.uint8).reshape(2048,2048,4)[...,:3];save(t,n,82)
W,H,D=142,16,142;v=np.fromfile(B+f'air-{h}.rgba',np.uint8).reshape(6,D,H,W,4);good=v[...,3]>0;c=v[...,:3].astype(np.float32)*good[...,None]
w=good.astype(np.float32)
for it in range(40):  # spots inside walls take their neighbors' light
    if w.all():break
    s=c.copy();k=w.copy()
    for ax in(1,2,3):
        for d in(1,-1):
            sc=np.roll(c,d,ax);sw=np.roll(w,d,ax);ix=[slice(None)]*4;ix[ax]=0 if d==1 else -1;sw[tuple(ix)]=0;s+=sc*sw[...,None];k+=sw
    m=(w==0)&(k>0);c[m]=s[m]/k[m][:,None];w[m]=1
sheet=np.zeros((8*D,12*W,3),np.uint8)
for f in range(6):
    for y in range(H):
        n=f*H+y;r,q=n//12,n%12;sheet[r*D:r*D+D,q*W:q*W+W]=np.clip(c[f,:,y]+.5,0,255)
save(sheet,'air',88)
