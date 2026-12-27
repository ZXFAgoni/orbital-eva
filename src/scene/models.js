import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { collectStationColliders } from '../physics/collision.js';
import { visorVertex,visorFragment } from '../shaders/visor.js';
const metal=new T.MeshStandardMaterial({color:0xaebbc6,metalness:.82,roughness:.32});
const white=new T.MeshStandardMaterial({color:0xe1e3dd,metalness:.15,roughness:.68});
const dark=new T.MeshStandardMaterial({color:0x17212b,metalness:.5,roughness:.46});
const gold=new T.MeshStandardMaterial({color:0xb08a43,metalness:.83,roughness:.3});
function mesh(g,m,parent,p=[0,0,0],s){const o=new T.Mesh(g,m);o.position.set(...p);if(s)o.scale.set(...s);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
const ball=(r,m,p,pos,s)=>mesh(new T.SphereGeometry(r,24,18),m,p,pos,s);
const box=(size,m,p,pos)=>mesh(new T.BoxGeometry(...size),m,p,pos);
function tube(a,b,r,m,p){const va=new T.Vector3(...a),vb=new T.Vector3(...b);const o=mesh(new T.CylinderGeometry(r,r,va.distanceTo(vb),12),m,p);o.position.copy(va).add(vb).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),vb.sub(va).normalize());o.userData.collider={kind:'capsule',name:'truss / pipe'};return o;}
function canvasTexture(width,height,draw){const c=document.createElement('canvas');c.width=width;c.height=height;draw(c.getContext('2d'),width,height);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;}
function label(text,parent,pos,width=1.5){const t=canvasTexture(512,128,(ctx,w,h)=>{ctx.fillStyle='#c7d0d1';ctx.fillRect(0,0,w,h);ctx.fillStyle='#182a3b';ctx.font='600 45px sans-serif';ctx.textAlign='center';ctx.fillText(text,w/2,80);});const o=mesh(new T.PlaneGeometry(width,width/4),new T.MeshStandardMaterial({map:t,roughness:.6}),parent,pos);return o;}
export function createStation(){
  const group=new T.Group();group.name='Horizon procedural station';group.position.set(4.5,-2,-12);group.scale.setScalar(.75);
  const foil=canvasTexture(256,256,(c,w,h)=>{c.fillStyle='#a47c32';c.fillRect(0,0,w,h);let s=23;for(let i=0;i<1500;i++){s=(s*16807)%2147483647;const x=s%256;s=(s*16807)%2147483647;const y=s%256;c.strokeStyle=i%2?'#d9b45c88':'#32291588';c.beginPath();c.moveTo(x,y);c.lineTo(x+12,y+6);c.stroke();}});
  const foilMat=gold.clone();foilMat.map=foil;foilMat.bumpMap=foil;foilMat.bumpScale=.035;
  // Longitudinal pressure modules, ring seams and radial docking collars.
  for(let i=0;i<3;i++){
    const z=-i*5;
    const m=mesh(new T.CylinderGeometry(1.35,1.35,4.6,48),white,group,[0,0,z]);m.rotation.x=Math.PI/2;m.userData.collider={kind:'capsule',name:'pressure hull'};
    for(const dz of [-2.1,-1.3,1.3,2.1]){const r=mesh(new T.TorusGeometry(1.37,.045,8,48),metal,group,[0,0,z+dz]);}
    ball(1.34,metal,group,[0,0,z-2.3],[1,1,.36]);
    for(let a=0;a<8;a++){const ang=a*Math.PI/4;const rail=box([.045,.045,3.1],metal,group,[Math.cos(ang)*1.39,Math.sin(ang)*1.39,z]);}
    for(const sign of [-1,1]){box([.5,.7,1.1],foilMat,group,[sign*1.35,.2,z+.1]);}
  }
  label('HORIZON / 01',group,[0,.2,2.34],1.8);
  const hatch=mesh(new T.CylinderGeometry(.78,.78,.3,40),metal,group,[0,0,2.5]);hatch.rotation.x=Math.PI/2;
  const ring=mesh(new T.TorusGeometry(.63,.065,10,40),dark,group,[0,0,2.69]);
  for(let a=0;a<6;a++){const t=a*Math.PI/3;box([.12,.12,.15],gold,group,[Math.cos(t)*.65,Math.sin(t)*.65,2.8]);}
  // Transverse truss with structural diagonal members, not a single box.
  for(let x=-18;x<18;x+=2){
    for(const y of [-.55,.55])for(const z of [-.55,.55])tube([x,2.4+y,-4+z],[x+2,2.4+y,-4+z],.055,metal,group);
    for(const z of [-.55,.55]){tube([x,1.85,-4+z],[x+2,2.95,-4+z],.035,metal,group);tube([x,2.95,-4+z],[x+2,1.85,-4+z],.035,metal,group);}
    for(const y of [1.85,2.95])tube([x,y,-4.55],[x,y,-3.45],.045,metal,group);
  }
  const panelTexture=canvasTexture(512,1024,(c,w,h)=>{
    c.fillStyle='#131e38';c.fillRect(0,0,w,h);
    for(let y=0;y<24;y++)for(let x=0;x<10;x++){
      c.fillStyle=(x+y)%3===0?'#293f62':(x+y)%3===1?'#1c2f54':'#253757';c.fillRect(x*w/10+2,y*h/24+2,w/10-4,h/24-4);
      c.fillStyle='#7081a840';c.fillRect(x*w/10+5,y*h/24+4,w/10-10,1);c.fillStyle='#b29b6f90';c.fillRect(x*w/10+w/20,y*h/24,1,h/24);
    }
  });panelTexture.anisotropy=8;
  const solar=new T.MeshStandardMaterial({map:panelTexture,metalness:.68,roughness:.33,side:T.DoubleSide,color:0xb2c9ee});
  for(const x of [-15,-9,9,15])for(const sign of [-1,1]){
    const wing=new T.Group();wing.position.set(x,2.4,-4+sign*5.8);wing.rotation.x=-.16;wing.userData.collider={kind:'box',half:[2.24,.20,4.82],name:'solar array'};group.add(wing);
    box([4.3,.09,9.4],metal,wing,[0,0,0]);
    const sheet=mesh(new T.BoxGeometry(4.12,.1,9.2),solar,wing,[0,.07,0]);
    for(const edge of [-2.18,2.18])box([.065,.13,9.5],gold,wing,[edge,.08,0]);
    for(let z=-4.65;z<4.7;z+=2.33)box([4.4,.14,.05],metal,wing,[0,.1,z]);
    tube([x,2.4,-4],[x,2.4,-4+sign*5.8],.15,metal,group);
  }
  // Thermal radiators on the aft section.
  for(const s of [-1,1]){const r=box([4,.12,5],white,group,[s*3,-1,-10]);r.rotation.z=s*.22;for(let x=0;x<10;x++)box([.018,.03,4.8],metal,r,[-1.8+x*.4,.08,0]);}
  // Cupola and airlock, with a separate tether attachment near the hatch.
  const cupola=mesh(new T.CylinderGeometry(.6,1,.8,8),dark,group,[0,1.5,-.5]);
  ball(.6,new T.MeshPhysicalMaterial({color:0x406b87,metalness:.3,roughness:.12}),group,[0,1.9,-.5],[1,.3,1]);
  tube([1.3,0,0],[2.5,0,0],.72,white,group);ball(.71,metal,group,[2.5,0,0],[.3,1,1]);
  tube([2.5,.7,0],[2.5,1.5,0],.055,gold,group);
  // Long articulated robotic arm.
  const joints=[[0,1.4,-7],[2.6,5,-5],[5,4,-1],[5,2,1]];
  for(let i=0;i<joints.length-1;i++){tube(joints[i],joints[i+1],.15,white,group);ball(.27,dark,group,joints[i]);}
  ball(.23,metal,group,joints.at(-1));
  const visual=new T.Group();visual.name='Replaceable station visual';for(const child of [...group.children])visual.add(child);group.add(visual);
  group.updateMatrixWorld(true);
  return {group,visual,anchor:new T.Vector3(2.5,1.5,0).applyMatrix4(group.matrixWorld),colliders:collectStationColliders(visual)};
}
export function createAstronaut(envMap){
  const group=new T.Group();group.name='Procedural EVA astronaut';
  // Body reference origin is the centre of mass; whole suit is ~2 m tall.
  const fabric=canvasTexture(128,128,(c,w,h)=>{c.fillStyle='#d7d9d3';c.fillRect(0,0,w,h);c.strokeStyle='#b1b6af';c.lineWidth=.5;for(let i=0;i<128;i+=4){c.beginPath();c.moveTo(i,0);c.lineTo(i,h);c.stroke();c.beginPath();c.moveTo(0,i);c.lineTo(w,i);c.stroke();}});
  const suit=white.clone();suit.bumpMap=fabric;suit.bumpScale=.008;
  ball(.43,suit,group,[0,.13,0],[1,.95,.62]);
  box([.66,.6,.48],suit,group,[0,.22,0]);
  box([.67,.83,.32],white,group,[0,.3,-.4]);box([.48,.32,.18],dark,group,[0,.6,-.6]);
  box([.48,.32,.1],metal,group,[0,.25,.31]);
  for(const x of [-.13,0,.13])ball(.025,x===0?gold:dark,group,[x,.28,.38]);
  label('EVA 01',group,[0,.46,.325],.28);
  const collar=mesh(new T.TorusGeometry(.26,.055,10,32),metal,group,[0,.68,0]);collar.rotation.x=Math.PI/2;
  ball(.39,suit,group,[0,.95,0],[1,1.05,.95]);
  const visorUniforms={uEnvironment:{value:envMap},uSun:{value:new T.Vector3(1,1,1).normalize()},uSunIntensity:{value:1}};
  const visorMat=new T.ShaderMaterial({uniforms:visorUniforms,vertexShader:visorVertex,fragmentShader:visorFragment});
  const visor=ball(.345,visorMat,group,[0,.96,.2],[1,.85,.72]);
  for(const s of [-1,1]){
    ball(.17,suit,group,[s*.44,.45,0]);
    tube([s*.44,.4,0],[s*.63,.02,.06],.135,suit,group);ball(.14,dark,group,[s*.62,.02,.06]);
    tube([s*.63,.02,.06],[s*.63,-.25,.24],.12,suit,group);ball(.125,suit,group,[s*.63,-.27,.26],[1,.95,1.2]);
    for(let i=0;i<5;i++){const ring=mesh(new T.TorusGeometry(.133,.009,6,20),metal,group,[s*(.47+i*.025),.32-i*.06,.02]);ring.rotation.x=.2;}
    ball(.19,dark,group,[s*.22,-.25,0]);tube([s*.22,-.28,0],[s*.25,-.65,.04],.17,suit,group);ball(.17,dark,group,[s*.25,-.66,.04]);
    tube([s*.25,-.67,.04],[s*.28,-1.04,.12],.15,suit,group);box([.31,.25,.48],white,group,[s*.28,-1.1,.22]);
    box([.32,.06,.49],dark,group,[s*.28,-1.24,.22]);
    const stripe=new T.MeshStandardMaterial({color:0xa44a35,roughness:.8});const armband=mesh(new T.CylinderGeometry(.138,.138,.055,24),stripe,group,[s*.52,.23,.03]);armband.rotation.z=s*.42;
    tube([s*.26,.13,.3],[s*.38,-.12,.29],.022,gold,group);
    for(const y of [.1,.55]){const nozzle=mesh(new T.CylinderGeometry(.055,.035,.1,12),dark,group,[s*.37,y,-.48]);nozzle.rotation.z=s*Math.PI/2;}
  }
  const visual=new T.Group();visual.name='Replaceable suit visual';
  for(const child of [...group.children]){child.userData.evaAnatomy='procedural';visual.add(child);}group.add(visual);
  return {group,visual,visor,visorUniforms};
}
/** Replace only the visual child; body/tether/camera remain in the stable root.
 * Local GLB coordinates: +Y up, +Z face, metres; transform using options. */
export async function replaceVisual(root,url,{scale=1,position=[0,0,0],rotation=[0,0,0]}={}){
  const draco=new DRACOLoader().setDecoderPath(new URL('../../vendor/addons/libs/draco/gltf/',import.meta.url).href).setWorkerLimit(2);
  let gltf;try{gltf=await new GLTFLoader().setDRACOLoader(draco).loadAsync(url);}finally{draco.dispose();}
  gltf.scene.scale.setScalar(scale);gltf.scene.position.set(...position);gltf.scene.rotation.set(...rotation);
  gltf.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  const old=[...root.children];root.clear();root.add(gltf.scene);
  return {model:gltf.scene,restore(){root.clear();root.add(...old);}};
}
