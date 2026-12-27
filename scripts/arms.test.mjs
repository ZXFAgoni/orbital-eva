import {test} from 'node:test';import assert from 'node:assert/strict';
import {safePortraitOffset} from '../src/scene/camera-rig.js';
import * as T from '../vendor/three/three.module.js';import {ARM_RESTS,solveArm,armWeights,cartridgeMotion} from '../src/scene/arm-ik.js';import {createAstronautArms} from '../src/scene/astronaut-arms.js';import {applySuitFinish} from '../src/scene/suit-finish.js';import {createMissionKit} from '../src/scene/mission-kit.js';import {EVAMission,MISSION_STATE_WIDTH,REPAIR_SECONDS} from '../src/director/mission.js';import {EVABody} from '../src/physics/eva.js';import {decodePrimitives} from './nasa-geometry.mjs';import {calibrateEMU,countTriangles} from '../src/scene/nasa-models.js';import {sphereContact} from '../src/physics/collision.js';
function nasa(){const model=new T.Group();for(const p of decodePrimitives('public/assets/nasa/emu.glb').primitives){const g=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(p.positions,3));g.setIndex(new T.BufferAttribute(p.indices,1));const m=new T.Mesh(g,new T.MeshStandardMaterial({name:p.material.name}));m.matrix.copy(p.matrix);m.matrixAutoUpdate=false;model.add(m);}const group=new T.Group(),visual=new T.Group();group.add(visual);visual.add(model);const astronaut={group,visual,visor:{material:new T.ShaderMaterial()}};calibrateEMU(model,astronaut);return astronaut;}
test('two-bone IK retains limb lengths, clamps unreachable targets and recovers the exact rest elbow',()=>{
  for(const kind of Object.keys(ARM_RESTS))for(const rest of ARM_RESTS[kind]){const base=solveArm(rest,new T.Vector3(...rest.wrist));assert.ok(base.elbow.distanceTo(new T.Vector3(...rest.elbow))<1e-7);for(const target of [new T.Vector3(rest.side*.4,.4,.5),new T.Vector3(0,4,5),new T.Vector3(...rest.shoulder)]){const pose=solveArm(rest,target);assert.ok(Math.abs(pose.elbow.distanceTo(pose.shoulder)-pose.lengths[0])<1e-8);assert.ok(Math.abs(pose.wrist.distanceTo(pose.elbow)-pose.lengths[1])<1e-8);assert.ok(pose.wrist.toArray().every(Number.isFinite));assert.ok(Math.abs(pose.upperRotation.length()-1)<1e-10);}}
});
test('weights remain normalized and keep the helmet, backpack and torso centre stationary',()=>{
  const rest=ARM_RESTS.nasa[1];for(let x=-.7;x<.7;x+=.05)for(let y=-1;y<1;y+=.1){const w=armWeights(new T.Vector3(x,y,.2),rest,'nasa');assert.ok(w.every(v=>v>=0&&v<=1));assert.ok(Math.abs(w.reduce((a,b)=>a+b,0)-1)<1e-10);}for(const p of [[.35,.83,0],[.35,.3,-.5],[0,.3,.18],[.25,-.8,.1]])assert.deepEqual(armWeights(new T.Vector3(...p),rest,'nasa'),[1,0,0,0]);
  for(const arm of ARM_RESTS.nasa){const weights=armWeights(new T.Vector3(...arm.shoulder),arm,'nasa');assert.ok(weights[1]>.99*(1-weights[0]));assert.ok(weights[3]<.001,'folded forearm must not pull shoulder vertices');}
});
test('NASA and fallback grasps stay reachable without palm-proxy collisions',()=>{
  const kit=createMissionKit(new T.Scene());kit.configure(new T.Vector3());const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI),inv=q.clone().invert();
  for(const kind of ['nasa','procedural'])for(const stage of ['approach','return'])for(let i=0;i<=100;i++){const progress=i/100,root=stage==='return'?kit.home:kit.repair,targets=kit.handTargets(stage,progress);for(let j=0;j<2;j++){const pose=solveArm(ARM_RESTS[kind][j],targets[j].clone().sub(root).applyQuaternion(inv).sub(new T.Vector3(...ARM_RESTS[kind][j].grip).sub(new T.Vector3(...ARM_RESTS[kind][j].wrist))));assert.ok(pose.error<.001,`${stage} p=${progress}, arm=${j}, error=${pose.error}`);const wrist=pose.wrist.clone().applyQuaternion(q).add(root).lerp(targets[j],.6);for(const collider of kit.colliders)assert.equal(sphereContact(wrist,.10,collider),null);}}
});
test('cartridge stroke starts after the hand reaches it and returns before the hand lets go',()=>{
  for(let index=0;index<4;index++){assert.equal(cartridgeMotion(index/4,index),0);assert.equal(cartridgeMotion((index+.1)/4,index),0);assert.ok(Math.abs(cartridgeMotion((index+.5)/4,index)-.10)<1e-10);assert.ok(cartridgeMotion((index+.95)/4,index)<1e-8);}
});
test('the working glove targets the actual instanced cartridge handle, not an offset in space',()=>{
  const kit=createMissionKit(new T.Scene());kit.configure(new T.Vector3(8,-2,-12));const matrix=new T.Matrix4();for(let i=0;i<4;i++){const progress=(i+.5)/4;kit.update({stage:'approach',repairProgress:progress,interacting:true},0);kit.handles.getMatrixAt(i,matrix);const centre=new T.Vector3().setFromMatrixPosition(matrix).add(kit.group.position),target=kit.handTargets('approach',progress)[i<2?1:0];assert.ok(centre.distanceTo(target)<1e-6);}
});
test('NASA skinning preserves the curved visor, UVs, rest positions and body-space precision at large coordinates',()=>{
  const a=nasa(),visor=a.visor,triangles=countTriangles(a.visual);applySuitFinish(a);const rig=createAstronautArms(a);assert.ok(rig.meshes.length>0);assert.equal(a.visor,visor);assert.equal(visor.geometry.index.count/3,3120);rig.pose({position:new T.Vector3(),rotation:new T.Quaternion(),time:0});
  const mesh=rig.meshes[0];rig.pose({position:new T.Vector3(),rotation:new T.Quaternion(),targets:rig.rest.map(r=>new T.Vector3(...r.grip)),blend:0,opening:true});
  for(const m of rig.meshes){assert.equal(m.bindMode,T.DetachedBindMode);assert.ok(m.bindMatrix.equals(new T.Matrix4()));assert.ok(m.geometry.attributes.uv===undefined||m.geometry.attributes.uv.count===m.geometry.attributes.position.count);for(let i=0;i<m.geometry.attributes.position.count;i+=101){const p=new T.Vector3().fromBufferAttribute(m.geometry.attributes.position,i),skinned=m.getVertexPosition(i,new T.Vector3());assert.ok(p.distanceTo(skinned)<1e-5);}}
  a.group.position.set(1e7,-2e7,3e7);a.group.updateMatrixWorld(true);rig.pose({position:a.group.position,rotation:new T.Quaternion(),targets:rig.rest.map(r=>new T.Vector3(...r.grip).add(a.group.position)),blend:1,opening:true});assert.ok([...rig.skeleton.boneMatrices].every(v=>Number.isFinite(v)&&Math.abs(v)<3));for(const m of rig.meshes)assert.ok(m.bindMatrixInverse.equals(new T.Matrix4()));assert.equal(rig.group.parent,a.group);assert.equal(rig.bodyGroup.parent,a.visual);
  rig.dispose();assert.equal(countTriangles(a.visual),triangles);assert.equal(a.group.children.length,1);
});
test('a skinned sleeve follows a world contact and can be disposed and rebound without duplicate models',()=>{
  const a=nasa();applySuitFinish(a);const count=a.group.children.length;for(let n=0;n<3;n++){const rig=createAstronautArms(a),kit=createMissionKit(new T.Scene());kit.configure(new T.Vector3());const p=kit.repair.clone(),q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI),targets=kit.handTargets('approach',.4);const result=rig.pose({position:p,rotation:q,targets,blend:1,time:0});assert.ok(result.error<.01);for(let i=0;i<2;i++)assert.ok(result.grips[i].distanceTo(targets[i])<.01);assert.ok(rig.proxies.length===9);rig.dispose();assert.equal(a.group.children.length,count);}
});
test('contact acquisition gates progress, is replayable and releases immediately on flight input',()=>{
  const kit=createMissionKit(new T.Scene()),m=new EVAMission(),b=new EVABody();const config=kit.configure(new T.Vector3());m.configure(config.repair,config.home,config.repairAim,config.homeAim);m.start();b.position.copy(m.repair).add(new T.Vector3(0,0,1));b.velocity.set(0,0,0);b.rotation.setFromAxisAngle(new T.Vector3(0,1,0),Math.PI);const input=()=>({position:b.position,velocity:b.velocity,forward:new T.Vector3(0,0,1).applyQuaternion(b.rotation),interact:true,contactReady:m.contactReady});
  m.driveContact(b,1/120,true);m.step(1/120,input());assert.equal(m.repairProgress,0);assert.equal(m.engaged,true);const data=new Float64Array(MISSION_STATE_WIDTH);m.write(data);const blend=m.poseBlend;m.poseBlend=0;m.read(data);assert.equal(m.poseBlend,blend);
  for(let i=0;i<350;i++){m.driveContact(b,1/120,true);m.step(1/120,input());}assert.ok(m.contactReady);assert.ok(m.repairProgress>0);const before=m.poseBlend;assert.equal(m.driveContact(b,1/120,true,true),false);assert.equal(m.engaged,false);assert.ok(m.poseBlend<before);assert.equal(REPAIR_SECONDS,4.8);
});
test('fabric finish preserves maps and masks, has bounded albedo and roughness, and is idempotent',()=>{
  const a=nasa(),visor=a.visor;applySuitFinish(a);const materials=[];a.visual.traverse(m=>{if(m.material?.userData.evaSuitFinish){materials.push(m.material);assert.ok(m.geometry.attributes.suitFabric);assert.equal(m.material.defines.PHYSICAL,'');assert.ok(m.material.color.r<=.731);assert.ok(m.material.roughness>=.8);assert.ok(m.material.specularIntensity<=.4);}});assert.ok(materials.length>0);applySuitFinish(a);const after=[];a.visual.traverse(m=>{if(m.material?.userData.evaSuitFinish)after.push(m.material);});assert.deepEqual(after,materials);assert.equal(a.visor,visor);
});
test('helmet closeups remain clear of both working panels and the airlock hatch',()=>{
  const kit=createMissionKit(new T.Scene());kit.configure(new T.Vector3());const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI),preferred=new T.Vector3(.26,.07,.86);
  for(const root of [kit.repair,kit.home]){const head=root.clone().add(new T.Vector3(.03,.785,-.0045).applyQuaternion(q)),offset=safePortraitOffset(head,q,preferred,kit.colliders),world=offset.clone().applyQuaternion(q).add(head);assert.ok(offset.distanceTo(preferred)>.1);assert.ok(kit.colliders.every(c=>!sphereContact(world,.075,c)));assert.ok(safePortraitOffset(head,q,preferred,kit.colliders,offset).equals(offset));}
});





