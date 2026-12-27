import {test} from 'node:test';import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {EVAMission,MISSION_STATE_WIDTH,REPAIR_SECONDS} from '../src/director/mission.js';
import {weatherAt,createWeatherTexture} from '../src/scene/cloud-weather.js';
import {createMissionKit} from '../src/scene/mission-kit.js';
import {sphereContact} from '../src/physics/collision.js';
const sample=()=>({position:new T.Vector3(0,0,1),velocity:new T.Vector3(),forward:new T.Vector3(0,0,-1),interact:true,tetherAttached:true});
function repair(m,s=sample()){let event;for(let i=0;i<Math.ceil(REPAIR_SECONDS*120)+1;i++)event=m.step(1/120,s)||event;return event;}
test('repair requires proximity, low relative speed, facing the target and an explicit hold',()=>{
  for(const change of [{position:new T.Vector3(0,0,5)},{velocity:new T.Vector3(1,0,0)},{forward:new T.Vector3(0,0,1)},{interact:false}]){const m=new EVAMission();m.start();repair(m,{...sample(),...change});assert.equal(m.repairProgress,0);assert.equal(m.stage,'approach');}
  const m=new EVAMission();m.start();assert.equal(repair(m),'repaired');assert.equal(m.stage,'warning');assert.equal(m.repairProgress,1);
});
test('the task proceeds through warning and actual tether release before accepting a return',()=>{
  const m=new EVAMission();m.configure(new T.Vector3(),new T.Vector3(8,0,0));m.start();repair(m);assert.equal(m.step(2.21,sample()),'storm');assert.equal(m.stage,'storm');m.step(20,sample());assert.equal(m.stage,'storm');assert.equal(m.step(.01,{...sample(),tetherAttached:false}),'return');assert.ok(m.target.equals(m.home));m.step(3,sample());assert.equal(m.dockProgress,0);
  const dock={...sample(),position:new T.Vector3(8,0,1),tetherAttached:false};let complete;for(let i=0;i<217;i++)complete=m.step(1/120,dock)||complete;assert.equal(complete,'complete');const time=m.elapsed;m.step(100,dock);assert.equal(m.elapsed,time);assert.ok(m.duration>0);
});
test('hold release suspends progress; pausing cannot complete repair or docking',()=>{
  const m=new EVAMission();m.start();m.step(1,sample());const value=m.repairProgress;m.step(1,{...sample(),interact:false});m.step(0,sample());assert.equal(m.repairProgress,value);assert.equal(m.interacting,false);
});
test('early manual disconnection cannot skip the storm impact before return guidance',()=>{
  const m=new EVAMission();m.start();repair(m);assert.equal(m.step(2.21,sample()),'storm');const free={...sample(),tetherAttached:false};assert.equal(m.step(.01,free),null);assert.equal(m.stage,'storm');m.step(5.19,free);assert.equal(m.stage,'storm');m.step(.89,free);assert.equal(m.stage,'storm');assert.equal(m.step(.01,free),'return');assert.equal(m.phaseTime,0);
});
test('completed docking captures the suit smoothly, clears motion and requires an explicit mode exit',()=>{
  const m=new EVAMission();m.configure(new T.Vector3(),new T.Vector3(2,0,0),new T.Vector3(0,.8,-1),new T.Vector3(2,.8,-1));const body={position:new T.Vector3(3,0,0),velocity:new T.Vector3(2,1,0),angularVelocity:new T.Vector3(.2,0,.1),lastForce:new T.Vector3(80,0,0),rotation:new T.Quaternion()};m.secure(body,.1);assert.equal(body.position.x,3);m.stage='complete';m.secure(body,1/120);assert.ok(body.position.x>2.9&&body.position.x<3);for(let i=0;i<240;i++)m.secure(body,1/120);assert.ok(body.position.distanceTo(m.home)<.00005);assert.equal(body.velocity.length(),0);assert.equal(body.angularVelocity.length(),0);assert.equal(body.lastForce.length(),0);assert.deepEqual(body.rotation.toArray(),[0,0,0,1]);
});
test('rewind snapshots restore mission phase, hold progress, elapsed time and assistance together',()=>{
  const m=new EVAMission();m.start();m.step(.8,sample());m.assisted=true;const before=m.status(sample().position,sample().velocity,sample().forward),data=new Float64Array(MISSION_STATE_WIDTH);m.write(data);repair(m);m.read(data);const after=m.status(sample().position,sample().velocity,sample().forward);assert.deepEqual(after,before);m.reset();assert.equal(m.stage,'idle');assert.equal(m.active,false);
});
test('mission targets are station-relative, outside the solid service panel, and support fallback stations',()=>{
  const scene=new T.Scene(),kit=createMissionKit(scene),anchor=new T.Vector3(8,-2,-13);kit.configure(anchor);assert.ok(kit.repair.distanceTo(anchor)<18);kit.update({stage:'approach',repairProgress:0,interacting:false},0);
  // Work poses approach within arm's reach: check torso clearance, with individual
  // animated palm proxies and both model anatomies covered in arms.test.mjs.
  for(const root of [kit.repair,kit.home])for(const c of kit.colliders)assert.equal(sphereContact(root,.43,c),null);
  assert.ok(kit.home.distanceTo(kit.repair)>5);const count=kit.group.children.length;kit.configure(new T.Vector3());assert.equal(kit.group.children.length,count);kit.update({stage:'idle',repairProgress:0,interacting:false},0);assert.ok(kit.colliders.length>=2);
});
test('weather is deterministic, bounded and seamless at longitude wrap and both poles',()=>{
  for(let lat=-Math.PI/2;lat<=Math.PI/2;lat+=Math.PI/32){assert.deepEqual(weatherAt(-Math.PI,lat).map(v=>+v.toFixed(8)),weatherAt(Math.PI,lat).map(v=>+v.toFixed(8)));for(let lon=-Math.PI;lon<=Math.PI;lon+=.2)assert.ok(weatherAt(lon,lat).every(v=>Number.isFinite(v)&&v>=0&&v<=1));}
  for(const lat of [-Math.PI/2,Math.PI/2])for(const lon of [-2,0,2])assert.ok(Math.max(...weatherAt(lon,lat).map((v,i)=>Math.abs(v-weatherAt(0,lat)[i])))<1e-6);
});
test('synoptic weather contains both clear regions and contiguous cloud systems at global scale',()=>{
  let clear=0,cloud=0,adjacent=0,total=0;for(let y=0;y<60;y++)for(let x=0;x<120;x++){const lon=(x/120-.5)*Math.PI*2,lat=(y/60-.5)*Math.PI*.9,v=weatherAt(lon,lat)[0];if(v<.22)clear++;if(v>.46)cloud++;adjacent+=Math.abs(v-weatherAt(lon+.01,lat)[0]);total++;}assert.ok(clear/total>.12);assert.ok(cloud/total>.03);assert.ok(adjacent/total<.03);
});
test('weather texture is generated locally with repeat wrapping and mip filtering',()=>{
  const a=createWeatherTexture(32,16),b=createWeatherTexture(32,16);assert.deepEqual(a.image.data,b.image.data);assert.equal(a.image.data.length,32*16*4);assert.equal(a.wrapS,T.RepeatWrapping);assert.equal(a.generateMipmaps,true);a.dispose();b.dispose();
});




