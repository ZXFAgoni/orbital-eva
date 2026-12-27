import * as THREE from 'three';
import { earthVertex, earthFragment } from '../shaders/earth.js';
import {createWeatherTexture} from './cloud-weather.js';
import {createCloudNoiseTexture} from './cloud-noise.js';
export const EARTH_RADIUS=6371000;
export const EARTH_CENTER=new THREE.Vector3(0,-6771000,0);
export async function createEarth(){
  const loader=new THREE.TextureLoader();
  const [day,night,sea,height,region,cloudMap]=await Promise.all([
    loader.loadAsync('./public/assets/earth-day-8k.jpg').catch(()=>loader.loadAsync('./public/assets/earth-day.jpg')),
    loader.loadAsync('./public/assets/earth-night.png'),loader.loadAsync('./public/assets/earth-specular.jpg'),
    loader.loadAsync('./public/assets/earth-height.jpg'),loader.loadAsync('./public/assets/earth-region.jpg').catch(()=>null),loader.loadAsync('./public/assets/earth-clouds.jpg').catch(()=>null)
  ]);
  for(const t of [day,night])t.colorSpace=THREE.SRGBColorSpace;
  if(region){region.colorSpace=THREE.SRGBColorSpace;region.anisotropy=8;}
  if(cloudMap){cloudMap.wrapS=THREE.RepeatWrapping;cloudMap.anisotropy=8;}
  for(const t of [day,night,sea,height]){t.wrapS=THREE.RepeatWrapping;t.anisotropy=8;}
  const rot=new THREE.Matrix4().makeRotationY(-.38).multiply(new THREE.Matrix4().makeRotationZ(-.97));
  const uniforms={uCenter:{value:EARTH_CENTER},uSun:{value:new THREE.Vector3()},uEarthRotation:{value:new THREE.Matrix3().setFromMatrix4(rot)},uDay:{value:day},uNight:{value:night},uSea:{value:sea},uTime:{value:0},uCoverage:{value:.52},uSteps:{value:24},uAtmosphere:{value:1},uClouds:{value:1},uJitter:{value:1},uAurora:{value:0},uAuroraSteps:{value:24}};
  uniforms.uWeather={value:createWeatherTexture(512,256)};uniforms.uCloudNoise={value:createCloudNoiseTexture()};uniforms.uHeight={value:height};uniforms.uHeightTexel={value:new THREE.Vector2(1/4096,1/2048)};uniforms.uWeatherModel={value:1};uniforms.uObservation={value:0};
  uniforms.uRegion={value:region||day};uniforms.uRegionEnabled={value:region?1:0};uniforms.uRegionBounds={value:new THREE.Vector4(.5+6/360,.5+22/180,.5+38/360,.5+48/180)};
  uniforms.uCloudMap={value:cloudMap||uniforms.uWeather.value};uniforms.uObservedClouds={value:cloudMap?1:0};
  const material=new THREE.ShaderMaterial({uniforms,vertexShader:earthVertex,fragmentShader:earthFragment,side:THREE.BackSide,depthWrite:false,transparent:true,premultipliedAlpha:true});
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(6711000,64,32),material);
  mesh.position.copy(EARTH_CENTER);mesh.frustumCulled=false;mesh.renderOrder=-1000;
  return {mesh,uniforms,setLatitude(degrees){const rotation=new THREE.Matrix4().makeRotationY(-.38).multiply(new THREE.Matrix4().makeRotationZ(-(90-degrees)*Math.PI/180));uniforms.uEarthRotation.value.setFromMatrix4(rotation);}};
}
