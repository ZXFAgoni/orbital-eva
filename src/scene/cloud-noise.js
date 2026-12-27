import * as T from '../../vendor/three/three.module.js';

const mix=(a,b,t)=>a+(b-a)*t,wrap=(i,n)=>(i%n+n)%n;
function hash(x,y,z,seed=0){let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,2147483647)^seed;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295;}
/** Periodic lattice noise; the same field joins continuously on every volume face. */
export function periodicNoise(x,y,z,period,seed=0){
 const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);x-=ix;y-=iy;z-=iz;
 const fade=t=>t*t*t*(t*(t*6-15)+10);x=fade(x);y=fade(y);z=fade(z);
 const h=(a,b,c)=>hash(wrap(ix+a,period),wrap(iy+b,period),wrap(iz+c,period),seed);
 return mix(mix(mix(h(0,0,0),h(1,0,0),x),mix(h(0,1,0),h(1,1,0),x),y),mix(mix(h(0,0,1),h(1,0,1),x),mix(h(0,1,1),h(1,1,1),x),y),z);
}
function worley(x,y,z,period){
 const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);let nearest=4;
 for(let dz=-1;dz<=1;dz++)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  const a=ix+dx,b=iy+dy,c=iz+dz,wx=wrap(a,period),wy=wrap(b,period),wz=wrap(c,period);
  const px=a+.15+.7*hash(wx,wy,wz,17)-x,py=b+.15+.7*hash(wx,wy,wz,41)-y,pz=c+.15+.7*hash(wx,wy,wz,97)-z;
  nearest=Math.min(nearest,px*px+py*py+pz*pz);
 }
 return Math.max(0,1-Math.sqrt(nearest)*.9);
}
export function cloudNoiseData(size=64){
 if(!Number.isInteger(size)||size<8||size>128)throw new RangeError('Cloud noise size must be an integer from 8 to 128');
 const data=new Uint8Array(size**3*4);
 for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const a=(x+.5)/size,b=(y+.5)/size,c=(z+.5)/size,i=((z*size+y)*size+x)*4;
  const n=(f,s)=>periodicNoise(a*f,b*f,c*f,f,s);
  data[i]=Math.round(255*(.57*n(4,11)+.29*n(8,23)+.14*n(16,37)));
  data[i+1]=Math.round(255*worley(a*8,b*8,c*8,8));
  data[i+2]=Math.round(255*(.65*n(8,59)+.35*n(16,83)));
  data[i+3]=Math.round(255*(.65*n(16,101)+.35*n(32,131)));
 }
 return data;
}
export function createCloudNoiseTexture(size=64){
 const texture=new T.Data3DTexture(cloudNoiseData(size),size,size,size);
 texture.format=T.RGBAFormat;texture.type=T.UnsignedByteType;
 texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping;
 texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.generateMipmaps=true;texture.unpackAlignment=1;
 texture.needsUpdate=true;texture.name='Periodic 3D cloud Perlin-Worley / erosion';return texture;
}
