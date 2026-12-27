import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {FlightHistory} from '../src/director/history.js';
import {makeFragments,fragmentPose,eventPhase,IMPACT_TIME,impactPulse,randomSequence} from '../src/director/storm-state.js';
import {createStorm} from '../src/scene/storm.js';
import {detailMaterial} from '../src/scene/station-finish.js';
import {EVABody,XPBDTether} from '../src/physics/eva.js';
import {flightStateWidth,writeFlight,readFlight} from '../src/director/flight-state.js';
test('bounded history wraps, rewinds coupled state and truncates the future branch',()=>{
  const history=new FlightHistory(4,5);for(let i=0;i<9;i++)history.record(i,data=>data.set([i,i*2,i*i,42]));
  assert.equal(history.size,5);assert.equal(history.duration,4);let restored;history.rewind(2,(data,time)=>restored={data:[...data],time});assert.deepEqual(restored,{data:[6,12,36,42],time:6});
  history.record(6.5,data=>data.set([6.5,13,42.25,43]));assert.equal(history.size,4);history.rewind(1,(data,time)=>restored={data:[...data],time});assert.equal(restored.time,5);
  history.rewind(100,()=>{});assert.equal(history.size,1);assert.equal(history.duration,0);
});
test('restored EVA / XPBD snapshot reproduces the next physical step exactly',()=>{
  const body=new EVABody(),rope=new XPBDTether(new T.Vector3(0,0,-8),body),snapshot=new Float64Array(flightStateWidth(rope)),expected=snapshot.slice(),actual=snapshot.slice();
  const step=()=>{body.step(1/120,{z:.3,roll:.2});rope.step(1/120);};for(let i=0;i<120;i++)step();writeFlight(body,rope,snapshot);step();writeFlight(body,rope,expected);
  for(let i=0;i<600;i++)step();readFlight(body,rope,snapshot);step();writeFlight(body,rope,actual);assert.deepEqual(actual,expected);
});
test('64 rigid fragments conserve velocity, principal-axis angular momentum and replay exactly',()=>{
  const fragments=makeFragments();assert.equal(fragments.length,64);
  for(const f of fragments){const a=fragmentPose(f,.4),b=fragmentPose(f,2.4);assert.ok(b.position.clone().sub(a.position).distanceTo(f.velocity.clone().multiplyScalar(2))<1e-9);
    assert.ok(Math.abs(b.quaternion.length()-1)<1e-12);const angular=f.angularMomentum.clone().applyQuaternion(b.quaternion);assert.ok(angular.distanceTo(f.angularMomentum)<1e-10);
    const replay=fragmentPose(f,.4);assert.deepEqual(replay.position.toArray(),a.position.toArray());assert.deepEqual(replay.quaternion.toArray(),a.quaternion.toArray());assert.ok(f.inertia>0);
  }
});
test('reversing the impact restores the intact wing and collision surface; reset is idempotent',()=>{
  const scene=new T.Scene(),group=new T.Group(),body=new EVABody();scene.add(group);const storm=createStorm(scene,{group,profile:{port:[0,.4,2.5]}},body);
  storm.trigger(0);storm.update(IMPACT_TIME-.01);assert.ok(storm.collider);storm.update(IMPACT_TIME+.1);assert.equal(storm.collider,null);assert.equal(storm.status().fragments,64);assert.ok(storm.flash>0);
  const point=storm.fragmentWorld(8,IMPACT_TIME+.3);storm.update(1);assert.ok(storm.collider);assert.equal(storm.broken,false);storm.update(IMPACT_TIME+.3);assert.deepEqual(storm.fragmentWorld(8,IMPACT_TIME+.3).toArray(),point.toArray());
  storm.reset();storm.reset();assert.equal(storm.active,false);assert.equal(storm.status().fragments,0);assert.ok(storm.collider);
});
test('impact kick is crossed once, and deterministic event seeds repeat',()=>{
  const scene=new T.Scene(),group=new T.Group(),body=new EVABody();scene.add(group);const storm=createStorm(scene,{group},body);storm.trigger(0);body.velocity.set(0,0,0);assert.equal(storm.kick(5.19,5.21),true);const speed=body.velocity.clone();assert.equal(storm.kick(5.21,5.22),false);assert.deepEqual(body.velocity.toArray(),speed.toArray());
  const a=randomSequence(),b=randomSequence();for(let i=0;i<32;i++)assert.equal(a(),b());assert.equal(eventPhase(-1),'idle');assert.equal(eventPhase(5.3),'impact');assert.equal(impactPulse(5),0);
});
test('PBR finishes retain maps and independent alloy, gold foil, solar BRDF programs',()=>{
  const base=new T.MeshStandardMaterial(),map=new T.Texture();base.map=map;const kinds=['alloy','foil','solar'];const materials=kinds.map(k=>detailMaterial(base,k));assert.ok(materials.every(m=>m.map===map));assert.equal(new Set(materials.map(m=>m.customProgramCacheKey())).size,3);assert.ok(materials[2].metalness>.8);assert.ok(materials[1].color.r>materials[1].color.b*2);
});
