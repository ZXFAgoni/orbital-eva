import * as T from '../../vendor/three/three.module.js';

const fract=x=>x-Math.floor(x),mix=(a,b,t)=>a+(b-a)*t,clamp=x=>Math.max(0,Math.min(1,x));
function hash(x,y,z){return fract(Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453);}
function noise(x,y,z){const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);x-=ix;y-=iy;z-=iz;x=x*x*(3-2*x);y=y*y*(3-2*y);z=z*z*(3-2*z);return mix(mix(mix(hash(ix,iy,iz),hash(ix+1,iy,iz),x),mix(hash(ix,iy+1,iz),hash(ix+1,iy+1,iz),x),y),mix(mix(hash(ix,iy,iz+1),hash(ix+1,iy,iz+1),x),mix(hash(ix,iy+1,iz+1),hash(ix+1,iy+1,iz+1),x),y),z);}
const fbm=(x,y,z)=>.62*noise(x,y,z)+.26*noise(x*2.03,y*2.03,z*2.03)+.12*noise(x*4.09,y*4.09,z*4.09);
const storms=[{lat:.58,lon:1.3,radius:.25},{lat:-.62,lon:-1.2,radius:.29},{lat:.75,lon:-2.3,radius:.20}].map(s=>({...s,n:new T.Vector3(Math.cos(s.lat)*Math.cos(s.lon),Math.sin(s.lat),Math.cos(s.lat)*Math.sin(s.lon)),east:new T.Vector3(-Math.sin(s.lon),0,Math.cos(s.lon)),north:new T.Vector3(-Math.sin(s.lat)*Math.cos(s.lon),Math.cos(s.lat),-Math.sin(s.lat)*Math.sin(s.lon))}));

/** Sphere-space weather: continuous at longitude wrap and both poles, deterministic offline. */
export function weatherAt(longitude,latitude){
  const p=new T.Vector3(Math.cos(latitude)*Math.cos(longitude),Math.sin(latitude),Math.cos(latitude)*Math.sin(longitude));
  // Use the canonical longitude at the poles so the weather has a unique value there.
  if(Math.abs(Math.cos(latitude))<1e-8)longitude=0;
  const broad=fbm(p.x*3.1+7.4,p.y*3.1-2.7,p.z*3.1+13.1),warp=fbm(p.x*5+4,p.y*5,p.z*5-8);
  const belt=Math.exp(-(((Math.abs(latitude)-(.56+.12*Math.sin(longitude*2)))/.24)**2));
  const front=(.5+.5*Math.sin(longitude*3+latitude*12+warp*5))**4*belt;
  const tropics=Math.exp(-(((latitude-.09*Math.sin(longitude*3))/.16)**2));
  const breakup=fbm(p.x*14.3+3.7,p.y*14.3-9.1,p.z*14.3+5.6);
  let cover=.27+(broad-.45)*1.35+front*.36+tropics*Math.max(0,broad-.35)*.8+(breakup-.5)*.16;
  for(const storm of storms){const delta=p.clone().sub(storm.n),x=delta.dot(storm.east),y=delta.dot(storm.north),r=delta.length()/storm.radius,angle=Math.atan2(y,x);const spiral=(.5+.5*Math.sin(angle*2+r*13))**2;const cyclone=Math.exp(-r*r*1.5)*(.38+.57*spiral)*(1-Math.exp(-r*r*130));cover=Math.max(cover,cyclone);}
  return [clamp(cover),clamp(.25+.75*broad+front*.25),clamp(belt*.45+tropics*.3)];
}
export function createWeatherTexture(width=256,height=128){
  const data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const weather=weatherAt(((x+.5)/width-.5)*Math.PI*2,((y+.5)/height-.5)*Math.PI),i=(y*width+x)*4;for(let k=0;k<3;k++)data[i+k]=Math.round(weather[k]*255);data[i+3]=255;}
  const texture=new T.DataTexture(data,width,height,T.RGBAFormat);texture.wrapS=T.RepeatWrapping;texture.wrapT=T.ClampToEdgeWrapping;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;texture.name='Offline procedural synoptic weather';return texture;
}
