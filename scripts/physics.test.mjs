import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {EVABody,XPBDTether} from '../src/physics/eva.js';
test('zero input conserves translational inertia',()=>{
  const b=new EVABody();b.velocity.set(.4,-.2,.1);const initial=b.velocity.clone();
  for(let i=0;i<1200;i++)b.step(1/120,{});
  assert.ok(b.velocity.distanceTo(initial)<1e-12);assert.ok(b.position.distanceTo(initial.clone().multiplyScalar(10))<1e-9);
});
test('thrust follows body rotation and F = ma',()=>{
  const b=new EVABody();b.velocity.set(0,0,0);b.rotation.setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2);
  for(let i=0;i<120;i++)b.step(1/120,{z:-1});
  assert.ok(Math.abs(b.velocity.x+b.thrust/b.mass)<1e-10);assert.ok(Math.abs(b.velocity.z)<1e-10);
});
test('active braking stops without numerical reversal',()=>{
  const b=new EVABody();b.velocity.set(.3,-.1,.2);
  for(let i=0;i<600;i++)b.step(1/120,{brake:true});assert.ok(b.velocity.length()<.004);
});
test('angular momentum persists and quaternion stays normalized',()=>{
  const b=new EVABody();for(let i=0;i<120;i++)b.step(1/120,{roll:1});const w=b.angularVelocity.clone();
  for(let i=0;i<1200;i++)b.step(1/120,{});assert.ok(b.angularVelocity.distanceTo(w)<1e-10);assert.ok(Math.abs(b.rotation.length()-1)<1e-12);
});
test('XPBD anchor fixed, slack rope does not push',()=>{
  const b=new EVABody();b.position.set(3,0,0);b.velocity.set(0,0,0);const r=new XPBDTether(new T.Vector3(),b,32,18);
  for(let i=0;i<120;i++)r.step(1/120);assert.ok(r.points[0].length()<1e-12);assert.ok(b.position.distanceTo(new T.Vector3(3,0,0))<.02);
});
test('XPBD limits outward drift under sustained thrust',()=>{
  const b=new EVABody();b.position.set(4,0,0);b.velocity.set(.5,0,0);b.rotation.identity();const r=new XPBDTether(new T.Vector3(),b,32,6);
  for(let i=0;i<2400;i++){b.step(1/120,{x:1});r.step(1/120);}
  assert.ok(b.position.length()<7,`distance ${b.position.length()}`);assert.ok(r.maxStretch()<.06,`stretch ${r.maxStretch()}`);assert.ok(Number.isFinite(r.tension));assert.ok(r.tension>0);
});
test('disabled tether permits free drift',()=>{
  const b=new EVABody();b.velocity.set(1,0,0);const r=new XPBDTether(new T.Vector3(),b);r.enabled=false;
  for(let i=0;i<1200;i++){b.step(1/120);r.step(1/120);}assert.ok(b.position.x>9.99);assert.equal(r.tension,0);
});
test('station startup arc does not inject velocity',()=>{
  const b=new EVABody(),v=b.velocity.clone(),r=new XPBDTether(new T.Vector3(9.875,4.125,-13),b);
  for(let i=0;i<1200;i++){b.step(1/120);r.step(1/120);}
  assert.ok(b.velocity.distanceTo(v)<.01,`unexpected velocity ${b.velocity.toArray()}`);
});
