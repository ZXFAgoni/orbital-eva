import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {EVABody,XPBDTether} from '../src/physics/eva.js';
import {translationInput,FLIGHT_PROFILES,RELEASE_TIME,ejectFromStation} from '../src/physics/flight-control.js';
import {flightStateWidth,writeFlight,readFlight} from '../src/director/flight-state.js';
test('screen-relative A/D follow camera-right through yaw, roll and helmet rotations',()=>{
  for(const yaw of [0,.8,Math.PI,4.1])for(const roll of [0,.7]){
    const body=new T.Quaternion().setFromEuler(new T.Euler(.2,yaw,roll)),camera=body.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI));
    for(const cameraQ of [camera,new T.Quaternion().setFromEuler(new T.Euler(-.3,1.2,.1))]){
      const right=new T.Vector3(1,0,0).applyQuaternion(cameraQ);
      for(const sign of [-1,1]){const local=translationInput({x:sign,y:0,z:0},cameraQ,body,'view');const world=new T.Vector3(local.x,local.y,local.z).applyQuaternion(body);assert.ok(world.dot(right)*sign>.999999);}
      const forward=translationInput({x:0,y:0,z:1},cameraQ,body,'view');assert.ok(new T.Vector3(forward.x,forward.y,forward.z).applyQuaternion(body).dot(new T.Vector3(0,0,-1).applyQuaternion(cameraQ))>.999999);
    }
  }
});
test('suit-relative right is -X when looking along the suit +Z axis',()=>{
  assert.deepEqual(translationInput({x:1,y:0,z:0},new T.Quaternion(),new T.Quaternion(),'body'),{x:-1,y:0,z:0});
});
test('agile thrust is visibly faster while unpowered translation retains inertia',()=>{
  const run=profile=>{const body=new EVABody();Object.assign(body,profile);body.position.set(0,0,0);body.velocity.set(0,0,0);body.rotation.identity();for(let i=0;i<240;i++)body.step(1/120,{z:1});return body;};
  const agile=run(FLIGHT_PROFILES.agile),precision=run(FLIGHT_PROFILES.precision);assert.ok(agile.position.z>1.39);assert.ok(agile.position.z>precision.position.z*4.5);
  const before=agile.velocity.clone();for(let i=0;i<120;i++)agile.step(1/120,{stabilize:true});assert.ok(agile.velocity.distanceTo(before)<1e-12);
});
test('release decouples the body, animates a loose rope endpoint and keeps the station anchor fixed',()=>{
  const body=new EVABody();body.position.set(0,0,5);body.velocity.set(0,0,0);const rope=new XPBDTether(new T.Vector3(),body);
  assert.equal(ejectFromStation(body,rope,new T.Vector3(),RELEASE_TIME),true);const initial=body.velocity.clone(),tip=rope.points[rope.count].clone();
  for(let i=0;i<1200;i++){body.step(1/120);rope.step(1/120);}
  assert.equal(rope.attached,false);assert.equal(rope.detachedAt,RELEASE_TIME);assert.equal(rope.tension,0);assert.ok(body.position.z>30);assert.ok(body.velocity.distanceTo(initial)<1e-10);
  assert.ok(rope.points[rope.count].distanceTo(tip)>.1);assert.ok(rope.points[0].length()<1e-12);assert.ok(rope.points[rope.count].distanceTo(rope.anchor)<rope.length+.5);
  const velocity=body.velocity.clone();assert.equal(ejectFromStation(body,rope,new T.Vector3(),7),false);assert.deepEqual(body.velocity.toArray(),velocity.toArray());
});
test('detachment seeds Verlet history and does not launch the loose endpoint explosively',()=>{
  const body=new EVABody();body.position.set(4,0,0);body.velocity.set(.4,0,0);const rope=new XPBDTether(new T.Vector3(),body);
  for(let i=0;i<240;i++){body.step(1/120);rope.step(1/120);}const tip=rope.points[rope.count].clone();rope.detach(new T.Vector3(0,.3,0),2);rope.step(1/120);
  assert.ok(rope.points[rope.count].distanceTo(tip)<.05);assert.ok(body.position.toArray().every(Number.isFinite));
});
test('rewind restores attachment / loose-rope state and reproduces the next detached step',()=>{
  const body=new EVABody(),rope=new XPBDTether(new T.Vector3(0,0,-4),body),before=new Float64Array(flightStateWidth(rope)),after=before.slice(),expected=before.slice(),actual=before.slice();writeFlight(body,rope,before);
  ejectFromStation(body,rope,new T.Vector3(0,0,-4),RELEASE_TIME);for(let i=0;i<40;i++){body.step(1/120);rope.step(1/120);}writeFlight(body,rope,after);body.step(1/120);rope.step(1/120);writeFlight(body,rope,expected);
  readFlight(body,rope,before);assert.equal(rope.attached,true);assert.equal(rope.detachedAt,-1);readFlight(body,rope,after);assert.equal(rope.attached,false);body.step(1/120);rope.step(1/120);writeFlight(body,rope,actual);assert.deepEqual(actual,expected);
  rope.reset();assert.equal(rope.attached,true);assert.equal(rope.detachedAt,-1);
});
