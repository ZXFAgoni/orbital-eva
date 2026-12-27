import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {shadowFromView,fitSunShadow,createStableShadows} from '../src/scene/stable-shadows.js';
import {detailMaterial} from '../src/scene/station-finish.js';
const gpu=(matrix,p)=>{const a=matrix.elements.map(Math.fround),v=[p.x,p.y,p.z,p.w??1].map(Math.fround),out=[];for(let r=0;r<4;r++){let s=0;for(let c=0;c<4;c++)s=Math.fround(s+Math.fround(a[c*4+r]*v[c]));out[r]=s;}return new T.Vector3(out[0]/out[3],out[1]/out[3],out[2]/out[3]);};
test('view-space shadow coordinates retain sub-centimetre detail at ten million metres',()=>{
  const focus=new T.Vector3(1e7,3e6,-4e6),light=new T.DirectionalLight(),camera=new T.PerspectiveCamera();light.position.copy(focus).add(new T.Vector3(-30,90,-100));light.target.position.copy(focus);light.updateMatrixWorld();light.target.updateMatrixWorld();light.shadow.updateMatrices(light);
  camera.position.copy(focus).add(new T.Vector3(.4,2,5));camera.lookAt(focus);camera.updateMatrixWorld();
  const vertex=focus.clone().add(new T.Vector3(.123,.765,.333)),view=vertex.clone().applyMatrix4(camera.matrixWorldInverse),exact=vertex.clone().applyMatrix4(light.shadow.matrix);
  const ordinary=gpu(light.shadow.matrix,vertex),stable=gpu(shadowFromView(light.shadow.matrix,camera.matrixWorld),view);
  assert.ok(ordinary.distanceTo(exact)>.001);assert.ok(stable.distanceTo(exact)<2e-6);
});
test('sun map includes the nearby station and tightens around an isolated astronaut',()=>{
  const sun=new T.DirectionalLight(),focus=new T.Vector3(),station=new T.Box3(new T.Vector3(-55,-10,-70),new T.Vector3(55,15,5));sun.shadow.mapSize.set(2048,2048);sun.position.set(-30,160,-200);sun.target.position.copy(focus);
  fitSunShadow(sun,focus,[station]);sun.shadow.updateMatrices(sun);
  for(const x of [station.min.x,station.max.x])for(const y of [station.min.y,station.max.y])for(const z of [station.min.z,station.max.z]){const p=new T.Vector3(x,y,z).applyMatrix4(sun.shadow.matrix);assert.ok(p.toArray().every(v=>v>0&&v<1));}
  const wide=sun.shadow.camera.right-sun.shadow.camera.left;focus.set(1e7,0,0);sun.target.position.copy(focus);sun.position.copy(focus).add(new T.Vector3(-30,160,-200));fitSunShadow(sun,focus,[station]);
  assert.equal(sun.shadow.camera.right-sun.shadow.camera.left,16);assert.ok(wide>80);assert.ok(sun.shadow.normalBias<.01);assert.ok(sun.shadow.camera.far>sun.shadow.camera.near);
});
test('shadow correction preserves PBR detail hooks and installs once on replacement materials',()=>{
  const scene=new T.Scene(),sun=new T.DirectionalLight(),spot=new T.SpotLight();sun.castShadow=spot.castShadow=true;scene.add(sun,spot);const mesh=new T.Mesh(new T.BoxGeometry(),detailMaterial(new T.MeshStandardMaterial(),'foil'));scene.add(mesh);
  const original=mesh.material.customProgramCacheKey(),rig=createStableShadows(scene);rig.install(scene);assert.equal(mesh.material.customProgramCacheKey(),original+'|view-shadow-1');
  const shader={uniforms:{},vertexShader:'#include <worldpos_vertex>\n#include <shadowmap_vertex>',fragmentShader:'#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>'};mesh.material.onBeforeCompile(shader,{});
  assert.ok(shader.fragmentShader.includes('fold'));assert.ok(shader.vertexShader.includes('uShadowViewDirectional[ i ] * ( mvPosition'));assert.ok(shader.vertexShader.includes('uShadowViewSpot[ i ] * ( mvPosition'));assert.equal(shader.uniforms.uShadowViewSpot.value.length,1);
  mesh.material=new T.MeshStandardMaterial();rig.install(mesh);assert.ok(mesh.material.customProgramCacheKey().endsWith('|view-shadow-1'));
});
