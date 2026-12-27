import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {EVABody} from '../src/physics/eva.js';
import {translationInput} from '../src/physics/flight-control.js';
import {FreeExplorer,EXPLORE_SPEEDS,faceDirection} from '../src/physics/explorer.js';
const radius=6371000,center=new T.Vector3(0,-6771000,0);
test('default propulsion is suit-relative under arbitrary camera rotations; exhaust opposes thrust',()=>{
  for(const yaw of [0,.8,Math.PI])for(const roll of [0,.7]){
    const body=new EVABody();body.rotation.setFromEuler(new T.Euler(.2,yaw,roll));body.position.set(0,0,0);body.velocity.set(0,0,0);
    const camera=new T.Quaternion().setFromEuler(new T.Euler(-.7,2.1,1));
    assert.deepEqual(translationInput({x:0,y:0,z:1},camera,body.rotation),{x:0,y:0,z:1});
    for(const [axes,expected] of [[{x:0,y:0,z:1},[0,0,1]],[{x:1,y:0,z:0},[-1,0,0]],[{x:-1,y:0,z:0},[1,0,0]],[{x:0,y:1,z:0},[0,1,0]]]){
      body.step(1/120,translationInput(axes,camera,body.rotation));
      const thrust=body.lastForce.clone().applyQuaternion(body.rotation.clone().invert()).normalize();assert.ok(thrust.distanceTo(new T.Vector3(...expected))<1e-10);
      assert.ok(thrust.clone().negate().dot(new T.Vector3(...expected))<-.99999);
    }
  }
});
test('exploration traverses kilometres without fuel or tether constraints and stops on release',()=>{
  const body=new EVABody(),explorer=new FreeExplorer(center,radius);body.rotation.identity();body.fuel=0;explorer.enter(body);
  for(let i=0;i<120;i++)explorer.step(1/120,body,{z:1});
  assert.ok(body.position.z>8800);assert.equal(body.fuel,0);
  for(let i=0;i<240;i++)explorer.step(1/120,body);assert.ok(body.velocity.length()<.01);
  explorer.exit(body);assert.equal(explorer.active,false);assert.equal(body.velocity.length(),0);
});
test('exploration speed bounds, diagonal normalisation and fivefold boost',()=>{
  const body=new EVABody(),explorer=new FreeExplorer(center,radius);explorer.enter(body);body.rotation.identity();
  explorer.setSpeed(99);assert.equal(explorer.speed,EXPLORE_SPEEDS.at(-1));explorer.setSpeed(-99);assert.equal(explorer.speed,5);
  for(let i=0;i<240;i++)explorer.step(1/120,body,{x:1,y:1,z:1,boost:true});assert.ok(Math.abs(body.velocity.length()-25)<1e-5);
  for(let i=0;i<120;i++)explorer.step(1/120,body,{brake:true});assert.ok(body.velocity.length()<.01);
});
test('constant-altitude orbit wraps the Earth and transports the suit frame',()=>{
  const body=new EVABody(),explorer=new FreeExplorer(center,radius);body.position.set(0,0,0);body.rotation.identity();explorer.enter(body);explorer.setSpeed(7);explorer.toggleOrbit(body);
  const start=body.position.clone(),q=body.rotation.clone(),r=body.position.distanceTo(center),total=2*Math.PI*r/explorer.speed;
  for(let i=0;i<6000;i++)explorer.step(total/6000,body);assert.ok(body.position.distanceTo(start)<.001);assert.ok(Math.abs(body.position.distanceTo(center)-r)<.001);assert.ok(body.rotation.angleTo(q)<1e-6);
  explorer.step(1/120,body,{x:1});assert.equal(explorer.orbit,false);
});
test('surface guard stays finite even at the centre and rejects inward velocity',()=>{
  const body=new EVABody(),explorer=new FreeExplorer(center,radius);body.position.copy(center);body.velocity.set(0,-1000,0);explorer.protectSurface(body);
  assert.ok(body.position.toArray().every(Number.isFinite));assert.equal(body.position.distanceTo(center),radius+20000);assert.equal(body.velocity.y,0);
});
test('deep-space heading and model-view retain centimetre-scale local geometry',()=>{
  const body=new EVABody();body.position.set(9e7,8e7,-6e7);const heading=center.clone().sub(body.position).normalize();faceDirection(body,heading,new T.Vector3(0,1,0));
  assert.ok(new T.Vector3(0,0,1).applyQuaternion(body.rotation).distanceTo(heading)<1e-10);
  const camera=new T.PerspectiveCamera();camera.position.copy(body.position).add(new T.Vector3(.2,.5,3).applyQuaternion(body.rotation));camera.quaternion.copy(body.rotation);camera.updateMatrixWorld();
  const model=new T.Matrix4().compose(body.position,body.rotation,new T.Vector3(1,1,1)),mv=camera.matrixWorldInverse.clone().multiply(model);
  const a=new T.Vector3(0,0,0).applyMatrix4(mv),b=new T.Vector3(.01,0,0).applyMatrix4(mv);assert.ok(Math.abs(a.distanceTo(b)-.01)<1e-8);
});
