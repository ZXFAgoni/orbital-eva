import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {CameraOrbit,placeCameraInFrame} from '../src/scene/camera-rig.js';
import {EVABody} from '../src/physics/eva.js';
import {FreeExplorer} from '../src/physics/explorer.js';
const offset=new T.Vector3(0,Math.cos(1.3)*7.5,-Math.sin(1.3)*7.5),focus=new T.Vector3(0,1534500,0);
test('follow camera passes both global poles through two complete pitch rotations without a flip',()=>{
  const camera=new T.PerspectiveCamera();let previous=null;
  for(let i=0;i<=1440;i++){
    const reference=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),i*Math.PI/360);
    placeCameraInFrame(camera,focus,offset,reference);
    if(previous)assert.ok(previous.angleTo(camera.quaternion)<.008727,'camera jumped during half-degree body pitch');
    const screenForward=new T.Vector3(0,0,-1).applyQuaternion(camera.quaternion),toward=focus.clone().sub(camera.position).normalize();assert.ok(screenForward.distanceTo(toward)<1e-8);
    previous=camera.quaternion.clone();
  }
});
test('closeup and follow retain their local view continuously under full rolls and yaw',()=>{
  for(const localOffset of [offset,new T.Vector3(.26,.07,.86)]){
    const camera=new T.PerspectiveCamera();placeCameraInFrame(camera,focus,localOffset);const local=camera.quaternion.clone();let previous=null;
    for(let i=0;i<=1440;i++){
      const reference=new T.Quaternion().setFromEuler(new T.Euler(.7,i*.004,i*Math.PI/360));placeCameraInFrame(camera,focus,localOffset,reference);
      assert.ok(reference.clone().invert().multiply(camera.quaternion).angleTo(local)<1e-7);
      if(previous)assert.ok(previous.angleTo(camera.quaternion)<.02);previous=camera.quaternion.clone();
    }
  }
});
test('orbit damping follows shortest azimuth and keeps a positive distance outside local poles',()=>{
  const rig=new CameraOrbit();rig.update({azimuth:Math.PI*1.99,polar:1.3,distance:7.5},0,true);
  rig.update({azimuth:.01,polar:0,distance:0},1/60);assert.ok(rig.azimuth>Math.PI*1.99);assert.ok(rig.polar>=.15);assert.ok(rig.distance>0);
  rig.update({azimuth:-20,polar:Math.PI,distance:3},0,true);assert.equal(rig.azimuth,-20);assert.ok(rig.polar<Math.PI);
});
test('full Earth circumnavigation keeps follow orientation and distance continuous',()=>{
  const center=new T.Vector3(0,-6771000,0),body=new EVABody(),explorer=new FreeExplorer(center,6371000),camera=new T.PerspectiveCamera();body.rotation.identity();body.position.set(0,0,0);explorer.enter(body);explorer.setSpeed(7);explorer.toggleOrbit(body);
  const dt=2*Math.PI*body.position.distanceTo(center)/explorer.speed/6000;let previous=null;
  for(let i=0;i<6000;i++){
    explorer.step(dt,body);placeCameraInFrame(camera,body.position,offset,body.rotation);
    if(previous)assert.ok(previous.angleTo(camera.quaternion)<.002);assert.ok(Math.abs(camera.position.distanceTo(body.position)-7.5)<1e-7);previous=camera.quaternion.clone();
  }
});
