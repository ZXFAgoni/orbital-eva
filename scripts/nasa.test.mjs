import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import * as T from '../vendor/three/three.module.js';
import {decodePrimitives} from './nasa-geometry.mjs';
import {calibrateEMU,calibrateISS} from '../src/scene/nasa-models.js';
import {meshCollider} from '../src/physics/mesh-bvh.js';
import {createPracticalLights} from '../src/scene/practical-lights.js';
import {sphereContact,resolveContacts} from '../src/physics/collision.js';
import {EVABody,XPBDTether} from '../src/physics/eva.js';
function fixture(name){
  const model=new T.Group();for(const p of decodePrimitives(`public/assets/nasa/${name}.glb`).primitives){
    const g=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(p.positions,3));g.setIndex(new T.BufferAttribute(p.indices,1));
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({name:p.material.name}));mesh.matrix.copy(p.matrix);mesh.matrixAutoUpdate=false;model.add(mesh);
  }const group=new T.Group(),visual=new T.Group();group.add(visual);visual.add(model);return {model,group,visual};
}
const emu=fixture('emu'),astronaut={...emu,visor:{material:new T.ShaderMaterial()}},sourceMaterial=astronaut.visor.material;
const emuReport=calibrateEMU(emu.model,astronaut);
const iss=fixture('iss'),station={...iss,anchor:new T.Vector3()},issReport=calibrateISS(iss.model,station);
test('official EMU is 2 m and original curved visor retains the custom material',()=>{
  const box=new T.Box3().setFromObject(emu.model);assert.ok(Math.abs(box.getSize(new T.Vector3()).y-2)<.002);
  assert.equal(astronaut.visor.material,sourceMaterial);assert.equal(emuReport.visorTriangles,3120);
  assert.ok(astronaut.profile.eye[2]>astronaut.profile.head[2]);assert.equal(astronaut.profile.proxies.length,7);
  assert.ok(emuReport.triangles<150000);assert.ok(astronaut.profile.lampMounts.every(v=>v.every(Number.isFinite)));
});
test('official ISS is 109 m across and actual arrays/trusses are in the triangle BVH',()=>{
  const span=new T.Box3().setFromObject(iss.model).getSize(new T.Vector3()).x;assert.ok(Math.abs(span-109)<.01);
  assert.equal(issReport.triangles,172200);assert.ok(station.collisionStats.leaves>204);
  assert.ok(station.anchor.length()<18);assert.ok(station.anchor.distanceTo(new T.Vector3(...station.profile.port).applyMatrix4(station.group.matrixWorld))<2);
  // Sample surfaces on remote wings as well as the central hull.
  const samples=[-45,-25,0,25,45].map(x=>issReport.collider.raycast(new T.Vector3(8+x,30,-44),new T.Vector3(0,-1,0)));
  assert.ok(samples.filter(Boolean).length>=3);for(const hit of samples.filter(Boolean))assert.ok(sphereContact(hit.point.clone().addScaledVector(hit.normal,.05),.1,issReport.collider));
});
test('BVH ray queries from inside a node preserve near hits and empty holes',()=>{
  const root=new T.Group();root.add(new T.Mesh(new T.BoxGeometry(2,2,2)),new T.Mesh(new T.BoxGeometry(.1,.1,.1)));
  const bvh=meshCollider(root,2);assert.ok(Math.abs(bvh.raycast(new T.Vector3(.4,0,0),new T.Vector3(1,0,0),.7).distance-.6)<1e-5);
  assert.equal(bvh.raycast(new T.Vector3(0,2,0),new T.Vector3(1,0,0)),null);
});
test('calibrated EMU lamps and ISS beacons remain local and reversibly reconfigure',()=>{
  const rig=createPracticalLights(emu.group,iss.group,{helmet:astronaut.profile,station:station.profile});rig.update(0,1);
  for(const lamp of rig.lamps)assert.ok(lamp.position.distanceTo(new T.Vector3(...astronaut.profile.head))<.3);
  for(const {light} of rig.beacons)if(light){assert.ok(light.distance<=2.6);assert.ok(light.intensity<=5.5);}
  rig.configure({});assert.equal(rig.lamps[0].scale.x,1);
});
mkdirSync('tmp',{recursive:true});
test('real NASA hull impact transfers angular momentum while the waist tether remains aligned',()=>{
  const body=new EVABody();body.position.copy(new T.Vector3(...station.profile.port).applyMatrix4(station.group.matrixWorld)).add(new T.Vector3(0,.6,4.8));
  body.rotation.setFromEuler(new T.Euler(-.14,Math.PI,0));body.velocity.set(0,0,0);body.collisionProxies=astronaut.profile.proxies;body.tetherOffset=new T.Vector3(...astronaut.profile.tether);
  const tether=new XPBDTether(station.anchor,body);let contacts=0,maxSpin=0;
  for(let i=0;i<1200;i++){body.step(1/120,{z:1});tether.step(1/120);contacts+=resolveContacts(body,station.colliders).contacts;tether.points[tether.count].copy(tether.endpoint());maxSpin=Math.max(maxSpin,body.angularVelocity.length());}
  assert.ok(contacts>0);assert.ok(maxSpin>.01);assert.ok(tether.maxStretch()<.1);assert.ok(tether.points[0].distanceTo(station.anchor)<1e-6);
  assert.ok(tether.points[tether.count].distanceTo(tether.endpoint())<1e-6);assert.ok(body.position.toArray().every(Number.isFinite));
  writeFileSync('tmp/nasa-collision-check.json',JSON.stringify({contacts,maxSpin,position:body.position.toArray(),angularVelocity:body.angularVelocity.toArray(),maxStretch:tether.maxStretch(),waistEndpoint:tether.endpoint().toArray(),stationAnchor:station.anchor.toArray()},null,2));
});
writeFileSync('tmp/nasa-calibration.json',JSON.stringify({emu:{triangles:emuReport.triangles,visorTriangles:emuReport.visorTriangles,height:emuReport.height,profile:emuReport.profile},iss:{triangles:issReport.triangles,span:issReport.span,collision:station.collisionStats,profile:station.profile,anchor:station.anchor.toArray()}},null,2));
