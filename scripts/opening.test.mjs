import {test} from 'node:test';import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {OpeningShot,openingFrame,anchoredOpeningPose,OPENING_DURATION} from '../src/director/opening.js';
import {createEVAPlatform} from '../src/scene/eva-platform.js';
import {setOpeningHands} from '../src/scene/opening-hands.js';
import {calibrateEMU,countTriangles} from '../src/scene/nasa-models.js';
import {decodePrimitives} from './nasa-geometry.mjs';
const profile={head:[.03,.785,-.0045],eye:[.03,.785,.2105],grip:[-.33,.119,.318,.68]};
test('opening camera path and quaternion remain continuous on desktop and portrait screens',()=>{
  for(const aspect of [16/9,390/844])for(const p of [profile,undefined]){
    let previous=null;for(let i=0;i<=864;i++){const f=openingFrame(i/120,p,aspect);assert.ok(f.position.toArray().every(Number.isFinite));assert.ok(Math.abs(f.rotation.length()-1)<1e-12);if(previous){assert.ok(f.position.distanceTo(previous.position)<.05);assert.ok(f.rotation.angleTo(previous.rotation)<.06);}previous=f;}
  }
});
test('final sample matches the actual helmet position, rotation and FOV exactly',()=>{
  const f=openingFrame(OPENING_DURATION,profile);assert.ok(f.position.distanceTo(new T.Vector3(...profile.eye))<1e-12);assert.ok(f.rotation.angleTo(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI))<1e-12);assert.equal(f.fov,76);assert.equal(f.hideSuit,true);assert.equal(f.helmetOpacity,1);
});
test('opening clock holds the first shot through the loading fade and finishes after its full duration',()=>{
  const shot=new OpeningShot();shot.start(.8);assert.equal(shot.tick(.4),false);assert.equal(shot.elapsed,0);shot.tick(.5);assert.ok(Math.abs(shot.elapsed-.1)<1e-12);assert.equal(shot.tick(100),true);assert.equal(shot.elapsed,OPENING_DURATION);shot.finish();assert.equal(shot.active,false);assert.equal(shot.tick(1),false);
});
test('microgravity sway keeps the chosen glove contact fixed',()=>{
  const position=new T.Vector3(8,-.7,-10.7),rotation=new T.Quaternion().setFromEuler(new T.Euler(.61,.12,0)),grip=new T.Vector3(-.33,.119,.318),anchor=grip.clone().applyQuaternion(rotation).add(position);
  for(let i=0;i<=864;i++){const pose=anchoredOpeningPose(position,rotation,grip,i/120);assert.ok(grip.clone().applyQuaternion(pose.rotation).add(pose.position).distanceTo(anchor)<1e-12);assert.ok(pose.position.distanceTo(position)<.02);}
});
test('station handrail is static, shadowed and collision-safe until the astronaut leaves the grip',()=>{
  const scene=new T.Scene(),rig=createEVAPlatform(scene),p=new T.Vector3(8,-.7,-10.7),q=new T.Quaternion().setFromEuler(new T.Euler(.61,.12,0)),anchor=new T.Vector3(8,-1.4,-13.35);
  const fitted=rig.configure(p,q,anchor,profile),count=rig.group.children.length;assert.ok(count>10);assert.ok(rig.group.children.every(m=>m.castShadow&&m.receiveShadow));assert.equal(rig.colliders.length,0);rig.armAfterLeaving(p.clone().add(new T.Vector3(0,0,1)));assert.equal(rig.colliders.length,0);rig.armAfterLeaving(p.clone().add(new T.Vector3(0,0,3)));assert.ok(rig.colliders.length>8);assert.ok(rig.colliders.every(c=>c.bounds.min.toArray().every(Number.isFinite)));
  const node=rig.group.children[0].position.clone();p.add(new T.Vector3(0,0,10));assert.ok(rig.group.children[0].position.equals(node));rig.configure(p,q,anchor,profile);assert.equal(rig.group.children.length,count);assert.equal(rig.colliders.length,0);assert.ok(fitted.railA.distanceTo(fitted.railB)>1);
});
test('NASA glove staging removes controller props reversibly while preserving the real visor',()=>{
  const model=new T.Group();for(const p of decodePrimitives('public/assets/nasa/emu.glb').primitives){const g=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(p.positions,3));g.setIndex(new T.BufferAttribute(p.indices,1));const mesh=new T.Mesh(g,new T.MeshStandardMaterial({name:p.material.name}));mesh.matrix.copy(p.matrix);mesh.matrixAutoUpdate=false;model.add(mesh);}
  const group=new T.Group(),visual=new T.Group();group.add(visual);visual.add(model);const astronaut={group,visual,visor:{material:new T.ShaderMaterial()}};calibrateEMU(model,astronaut);const before=countTriangles(model),visor=astronaut.visor.geometry;setOpeningHands(visual,true);const staged=countTriangles(model);assert.ok(staged<before);assert.ok(before-staged<3000);assert.equal(astronaut.visor.geometry,visor);setOpeningHands(visual,false);assert.equal(countTriangles(model),before);setOpeningHands(visual,true);assert.equal(countTriangles(model),staged);setOpeningHands(visual,false);
});
