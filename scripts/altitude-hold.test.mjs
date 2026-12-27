import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {EVABody} from '../src/physics/eva.js';
import {FreeExplorer,EXPLORE_SPEEDS,faceDirection} from '../src/physics/explorer.js';
const center=new T.Vector3(0,-6771000,0),radius=6371000,dt=1/120;
function setup(){const body=new EVABody(),flight=new FreeExplorer(center,radius);body.rotation.identity();flight.enter(body);return {body,flight};}
function run(flight,body,steps,input){for(let i=0;i<steps;i++)flight.step(dt,body,input);}
test('enabling altitude hold captures current radius, removes descent and preserves position / attitude',()=>{
  const {body,flight}=setup();body.position.set(2000,50000,-3000);body.velocity.set(30,-700,50);body.rotation.setFromEuler(new T.Euler(.9,.5,1.1));const p=body.position.clone(),q=body.rotation.clone(),radial=p.clone().sub(center).normalize();
  flight.setAltitudeHold(body,true);assert.ok(body.position.equals(p));assert.deepEqual(body.rotation.toArray(),q.toArray());assert.ok(Math.abs(body.velocity.dot(radial))<1e-10);assert.ok(Math.abs(flight.targetAltitude-(p.distanceTo(center)-radius))<1e-9);assert.equal(flight.orbit,false);
});
test('pitched manual flight steers over the Earth without losing altitude',()=>{
  const {body,flight}=setup();body.rotation.setFromEuler(new T.Euler(1.05,.5,.3));flight.setAltitudeHold(body,true);const r=flight.holdRadius,start=body.position.clone();
  for(let i=0;i<3000;i++){flight.step(dt,body,{z:1,yaw:i%600<200?.3:0,roll:i%700<80?.2:0});assert.ok(Math.abs(body.position.distanceTo(center)-r)<1e-6);}
  assert.ok(body.position.distanceTo(start)>50000);assert.ok(Math.abs(body.velocity.dot(body.position.clone().sub(center).normalize()))<1e-7);assert.equal(flight.orbit,false);
});
test('all speeds and fivefold boost follow a sphere and transport heading continuously',()=>{
  for(let index=0;index<EXPLORE_SPEEDS.length;index++){
    const {body,flight}=setup();flight.setSpeed(index);flight.setAltitudeHold(body,true);const r=flight.holdRadius;
    for(let i=0;i<2400;i++){flight.step(dt,body,{z:1,boost:true});assert.ok(Math.abs(body.position.distanceTo(center)-r)<1e-6);}
    const n=body.position.clone().sub(center).normalize(),forward=new T.Vector3(0,0,1).applyQuaternion(body.rotation);assert.ok(Math.abs(n.dot(forward))<1e-10);assert.ok(Math.abs(body.velocity.length()-flight.speed*5)<1e-5);
    assert.ok(Math.abs(body.rotation.length()-1)<1e-12);
  }
});
test('R/F deliberately change altitude even when inverted and release / braking keep the new altitude',()=>{
  const {body,flight}=setup();body.rotation.setFromAxisAngle(new T.Vector3(0,0,1),Math.PI);flight.setSpeed(3);flight.setAltitudeHold(body,true);const start=flight.targetAltitude;
  run(flight,body,120,{y:1});assert.ok(flight.targetAltitude>start+400);const top=flight.targetAltitude;run(flight,body,240,{});assert.equal(flight.targetAltitude,top);
  run(flight,body,60,{y:-1});assert.ok(flight.targetAltitude<top-100);const lower=flight.targetAltitude;run(flight,body,240,{y:1,brake:true});assert.equal(flight.targetAltitude,lower);assert.ok(body.velocity.length()<.01);
});
test('minimum altitude protection remains finite and releases immediately when climbing',()=>{
  const {body,flight}=setup();body.position.copy(center).add(new T.Vector3(0,radius+flight.minimumAltitude+50,0));flight.setSpeed(3);flight.setAltitudeHold(body,true);
  run(flight,body,240,{y:-1});assert.equal(flight.targetAltitude,flight.minimumAltitude);assert.ok(body.position.toArray().every(Number.isFinite));run(flight,body,30,{y:1});assert.ok(flight.targetAltitude>flight.minimumAltitude+50);
});
test('orbit is exclusive, teleport reanchors height, and returning to EVA clears assistance',()=>{
  const {body,flight}=setup();flight.toggleOrbit(body);flight.setAltitudeHold(body,true);assert.equal(flight.orbit,false);flight.toggleOrbit(body);assert.equal(flight.altitudeHold,false);
  flight.setAltitudeHold(body,true);body.position.copy(center).add(new T.Vector3(0,radius*2,0));flight.captureAltitude(body);assert.equal(flight.targetAltitude,radius);run(flight,body,120,{});assert.equal(body.position.distanceTo(center),radius*2);
  flight.exit(body);assert.equal(flight.altitudeHold,false);assert.equal(flight.setAltitudeHold(body,true),false);flight.enter(body);assert.equal(flight.altitudeHold,false);
});
test('disabling hold restores the vertical component of suit-relative forward thrust',()=>{
  const {body,flight}=setup();body.rotation.setFromEuler(new T.Euler(1,0,0));flight.setAltitudeHold(body,true);run(flight,body,120,{z:1});const h=flight.targetAltitude;flight.setAltitudeHold(body,false);run(flight,body,240,{z:1});assert.ok(body.position.distanceTo(center)-radius<h-1000);
});
test('straight-down viewing and side rolls retain controllable horizontal movement without a pole flip',()=>{
  for(const side of [false,true]){
    const {body,flight}=setup();if(side)body.rotation.setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/2);else faceDirection(body,new T.Vector3(0,-1,0),new T.Vector3(0,0,1));flight.setAltitudeHold(body,true);const p=body.position.clone(),r=flight.holdRadius;let previous=body.rotation.clone();
    for(let i=0;i<1000;i++){flight.step(dt,body,side?{x:1}:{z:1});assert.ok(body.rotation.angleTo(previous)<.002);previous.copy(body.rotation);}
    assert.ok(body.position.distanceTo(p)>50000);assert.ok(Math.abs(body.position.distanceTo(center)-r)<1e-6);assert.ok(body.velocity.toArray().every(Number.isFinite));
  }
});
