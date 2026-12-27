import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {orbitalLighting,lightEnabled} from '../src/scene/lighting-state.js';
import {createPracticalLights} from '../src/scene/practical-lights.js';
import {TetherMesh} from '../src/scene/tether-mesh.js';
import {capsuleCollider,boxCollider,sphereContact,resolveContacts,collectStationColliders} from '../src/physics/collision.js';
import {EVABody} from '../src/physics/eva.js';
test('Earthshine and environment disappear when the visible cap is entirely dark',()=>{
  const night=orbitalLighting(-35),day=orbitalLighting(45),twilight=orbitalLighting(-12);
  assert.equal(night.irradiance,0);assert.equal(night.earthshine,0);assert.equal(night.environment,0);assert.equal(night.sun,0);
  assert.ok(day.earthshine>twilight.earthshine&&twilight.earthshine>night.earthshine);assert.ok(day.environment>0);
});
test('solar disc and automatic night lights cross the physical limb continuously',()=>{
  const values=[-20.05,-19.9,-19.75,-19.6].map(a=>orbitalLighting(a).sun);
  for(let i=1;i<values.length;i++)assert.ok(values[i]>=values[i-1]);
  assert.ok(values.some(x=>x>0&&x<3.1));
  assert.equal(lightEnabled('auto',orbitalLighting(12).night),false);assert.equal(lightEnabled('auto',orbitalLighting(-32).night),true);
  assert.equal(lightEnabled('off',1),false);assert.equal(lightEnabled('on',0),true);
});
test('helmet and navigation manual switches override automatic lighting',()=>{
  const astronaut=new T.Group(),station=new T.Group(),rig=createPracticalLights(astronaut,station);
  rig.update(0,1);assert.ok(rig.spotlights.every(l=>l.visible&&l.intensity>0));assert.ok(rig.beacons.some(b=>b.bulb.material.emissiveIntensity>1));
  rig.update(.15,0,'on','on');assert.equal(rig.status().headlights,true);assert.equal(rig.status().navigation,true);
  rig.update(.15,1,'off','off');assert.ok(rig.spotlights.every(l=>l.intensity===0));assert.ok(rig.beacons.every(b=>b.bulb.material.emissiveIntensity===0));
  // Replacing the separate visual subtree leaves the light rig attached.
  const visual=new T.Group();astronaut.add(visual);visual.clear();assert.equal(rig.helmetRig.parent,astronaut);
});
test('navigation spill excludes the EVA suit and LED bounce follows the illuminated hull',()=>{
  const astronaut=new T.Group(),station=new T.Group();station.position.set(4.5,-2,-12);station.scale.setScalar(.75);
  astronaut.position.set(4.5,-.45,-6.5);astronaut.rotation.set(-.2,Math.PI,0);
  const rig=createPracticalLights(astronaut,station);rig.update(0,1);station.updateWorldMatrix(true,true);
  for(const {light} of rig.beacons)if(light){
    const distance=light.getWorldPosition(new T.Vector3()).distanceTo(astronaut.position);
    assert.ok(light.distance<distance-.65,'navigation light must not reach the suit');
    assert.ok(light.intensity<=6);
  }
  for(const lamp of rig.lamps){assert.ok(lamp.geometry.parameters.radius<=.025);assert.ok(lamp.position.z<.271);}
  assert.ok(rig.bounce.visible&&rig.bounce.intensity>0&&rig.bounce.intensity<4);
  astronaut.rotation.set(0,0,0);rig.update(0,1);assert.equal(rig.bounce.intensity,0);
  astronaut.rotation.set(-.2,Math.PI,0);rig.update(0,1,'off');assert.equal(rig.bounce.intensity,0);
});
test('day/night and manual switches preserve compiled practical-light topology',()=>{
  const astronaut=new T.Group(),station=new T.Group(),rig=createPracticalLights(astronaut,station);
  const visibleLights=()=>{const lights=[];for(const root of [astronaut,station])root.traverseVisible(o=>{if(o.isLight)lights.push(o.uuid);});return lights;};
  rig.update(0,0,'off','off');const baseline=visibleLights();
  for(const night of [0,.5,1])for(const mode of ['off','on','auto']){rig.update(2,night,mode,mode);assert.deepEqual(visibleLights(),baseline);}
  assert.equal(rig.status().headlights,true);assert.ok(rig.spotlights.some(l=>l.intensity>0));
});
test('rotated, thin solar-panel OBB contacts agree with the rendered orientation',()=>{
  const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),.4),half=new T.Vector3(2,.08,4);
  const panel=boxCollider(new T.Vector3(),half,q,'solar array');
  const center=new T.Vector3(.8,.3,0).applyQuaternion(q),hit=sphereContact(center,.35,panel);
  assert.ok(hit);assert.ok(hit.normal.distanceTo(new T.Vector3(0,1,0).applyQuaternion(q))<1e-9);assert.ok(Math.abs(hit.depth-.13)<1e-9);
  assert.equal(sphereContact(new T.Vector3(5,5,5),.35,panel),null);
});
test('hull / truss capsule catches its cylindrical body and rounded ends',()=>{
  const truss=capsuleCollider(new T.Vector3(-2,0,0),new T.Vector3(2,0,0),.07,'truss');
  assert.ok(sphereContact(new T.Vector3(0,.3,0),.3,truss));assert.ok(sphereContact(new T.Vector3(2.25,0,0),.3,truss));
  assert.equal(sphereContact(new T.Vector3(3,0,0),.3,truss),null);
});
test('off-centre impact transfers momentum into rotation without adding kinetic energy',()=>{
  const body=new EVABody();body.position.set(-1.1,0,.24);body.rotation.identity();body.velocity.set(.8,0,0);
  const hull=capsuleCollider(new T.Vector3(0,-2,0),new T.Vector3(0,2,0),.8,'hull');
  const before=.5*body.mass*body.velocity.lengthSq(),contact=resolveContacts(body,[hull]);
  const w=body.angularVelocity,after=.5*body.mass*body.velocity.lengthSq()+.5*(45*w.x*w.x+35*w.y*w.y+30*w.z*w.z);
  assert.ok(contact.contacts>0);assert.ok(contact.maxImpulse>0);assert.ok(w.length()>.001);assert.ok(after<=before+1e-7);assert.ok(body.position.x<-1.1);
});
test('static collider transforms include parent scale and panel rotations',()=>{
  const root=new T.Group();root.position.set(5,-2,-12);root.scale.setScalar(.75);
  const panel=new T.Group();panel.position.set(3,2,1);panel.rotation.x=-.16;panel.userData.collider={kind:'box',half:[2,.2,4],name:'solar array'};root.add(panel);
  const truss=new T.Mesh(new T.CylinderGeometry(.1,.1,2));truss.userData.collider={kind:'capsule',name:'truss'};root.add(truss);
  const colliders=collectStationColliders(root);assert.equal(colliders.length,2);
  const box=colliders.find(c=>c.kind==='box');assert.ok(box.center.distanceTo(new T.Vector3(7.25,-.5,-11.25))<1e-10);assert.ok(Math.abs(box.half.y-.15)<1e-10);
  assert.ok(Math.abs(colliders.find(c=>c.kind==='capsule').radius-.075)<1e-10);
});
test('deforming tether keeps its geometry buffers and produces finite unit normals',()=>{
  const points=[new T.Vector3(),new T.Vector3(1,1,0),new T.Vector3(2,0,0)],rope=new TetherMesh(points,.014,24,8);
  const positions=rope.geometry.attributes.position.array,normals=rope.geometry.attributes.normal.array;
  points[1].z=1;points[2].y=.5;rope.update();
  assert.equal(rope.geometry.attributes.position.array,positions);assert.equal(rope.castShadow,true);assert.equal(rope.receiveShadow,true);
  for(let i=0;i<normals.length;i+=3){const length=Math.hypot(normals[i],normals[i+1],normals[i+2]);assert.ok(Math.abs(length-1)<1e-5);}
  assert.ok([...positions].every(Number.isFinite));
  const mean=new T.Vector3();for(let j=0;j<8;j++)mean.add(new T.Vector3().fromArray(positions,(24*9+j)*3));mean.multiplyScalar(1/8);assert.ok(mean.distanceTo(points[2])<1e-6);
});
