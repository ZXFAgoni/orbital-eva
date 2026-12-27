import {test} from 'node:test';import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {EVABody} from '../src/physics/eva.js';import {FLIGHT_PROFILES,releaseAttitude} from '../src/physics/flight-control.js';
import {FreeExplorer} from '../src/physics/explorer.js';import {openingFrame,OPENING_DURATION} from '../src/director/opening.js';
const center=new T.Vector3(0,-6771000,0),radius=6371000;
test('releasing a brief turn stops attitude without consuming translation inertia',()=>{
  const b=new EVABody();Object.assign(b,FLIGHT_PROFILES.agile);b.velocity.set(.3,-.2,.1);const v=b.velocity.clone();for(let i=0;i<60;i++)b.step(1/120,{yaw:1,stabilize:true,angularDamping:12});releaseAttitude(b,new Set());const q=b.rotation.clone();
  for(let i=0;i<600;i++)b.step(1/120,{stabilize:true,angularDamping:12});assert.deepEqual(b.rotation.toArray(),q.toArray());assert.ok(b.velocity.distanceTo(v)<1e-12);assert.equal(b.angularVelocity.length(),0);
});
test('releasing one axis retains another held axis; pure inertia remains selectable',()=>{
  const b=new EVABody();b.angularVelocity.set(.2,.3,.4);releaseAttitude(b,new Set(['ArrowRight']));assert.deepEqual(b.angularVelocity.toArray(),[0,.3,0]);b.angularVelocity.set(.2,.3,.4);releaseAttitude(b,new Set(),false);assert.deepEqual(b.angularVelocity.toArray(),[.2,.3,.4]);
});
test('uncommanded collision rotation is damped quickly by the default assist input',()=>{
  const b=new EVABody();b.angularVelocity.set(.4,-.2,.1);const q=b.rotation.clone();for(let i=0;i<120;i++)b.step(1/120,{stabilize:true,angularDamping:12});assert.equal(b.angularVelocity.length(),0);assert.ok(q.angleTo(b.rotation)<.05);
});
test('custom starting heights clear motion, preserve height hold and put Earth ahead of the player',()=>{
  const b=new EVABody(),f=new FreeExplorer(center,radius);f.enter(b);f.setAltitudeHold(b,true);
  for(const h of [120000,400000,1000000,8500000,20000000]){
    b.velocity.set(40,-30,20);b.angularVelocity.set(.4,.3,.2);assert.equal(f.setStartAltitude(b,h),true);assert.ok(Math.abs(b.position.distanceTo(center)-radius-h)<1e-6);assert.ok(Math.abs(f.targetAltitude-h)<1e-6);assert.equal(f.altitudeHold,true);assert.equal(f.orbit,false);assert.equal(b.velocity.length(),0);assert.equal(b.angularVelocity.length(),0);
    const forward=new T.Vector3(0,0,1).applyQuaternion(b.rotation),o=b.position.clone().sub(center),t=-o.dot(forward),closest=o.clone().addScaledVector(forward,t);assert.ok(t>0&&closest.length()<radius,'Earth must be inside the forward ray');
  }
});
test('invalid start heights leave the current flight untouched',()=>{
  const b=new EVABody(),f=new FreeExplorer(center,radius);f.enter(b);const p=b.position.clone(),q=b.rotation.clone();for(const h of [0,119999,20000001,NaN,Infinity]){assert.equal(f.setStartAltitude(b,h),false);assert.ok(b.position.equals(p));assert.deepEqual(b.rotation.toArray(),q.toArray());}
});
test('opening uses one gentle turn rather than a wrap around the helmet',()=>{
  let previous=openingFrame(0),sum=0,maxRate=0;for(let i=1;i<=864;i++){const frame=openingFrame(i/120);const angle=previous.rotation.angleTo(frame.rotation);sum+=angle;maxRate=Math.max(maxRate,angle*120);previous=frame;}
  assert.ok(sum<Math.PI/2);assert.ok(maxRate<.55);assert.ok(Math.abs(OPENING_DURATION-7.2)<1e-12);
});
