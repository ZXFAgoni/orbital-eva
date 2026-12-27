import {test} from 'node:test';import assert from 'node:assert/strict';
import * as T from '../vendor/three/three.module.js';
import {periodicNoise,cloudNoiseData,createCloudNoiseTexture} from '../src/scene/cloud-noise.js';
test('cloud volume field is continuous and periodic across all three axes',()=>{
 for(const period of [4,8,16,32])for(let i=0;i<20;i++){
  const p=[i*.273-2,i*.419+.3,i*.751-4],v=periodicNoise(...p,period,17);
  assert.ok(v>=0&&v<=1);
  for(let axis=0;axis<3;axis++){const q=[...p];q[axis]+=period;assert.ok(Math.abs(v-periodicNoise(...q,period,17))<1e-10);}
  const a=periodicNoise(-1e-5,p[1],p[2],period),b=periodicNoise(1e-5,p[1],p[2],period);assert.ok(Math.abs(a-b)<1e-6);
 }
});
test('cloud volume contains deterministic nonconstant independent erosion and shape channels',()=>{
 const a=cloudNoiseData(16),b=cloudNoiseData(16);assert.deepEqual(a,b);
 for(let c=0;c<4;c++){let min=255,max=0;for(let i=c;i<a.length;i+=4){min=Math.min(min,a[i]);max=Math.max(max,a[i]);}assert.ok(max-min>70);}
 assert.ok(a.some((v,i)=>i%4===0&&v!==a[i+1]));assert.throws(()=>cloudNoiseData(0),RangeError);
});
test('runtime cloud volume has trilinear filtering and wraps on every axis without remote assets',()=>{
 const t=createCloudNoiseTexture(16);assert.equal(t.image.data.length,16**3*4);assert.equal(t.image.depth,16);
 assert.equal(t.wrapS,T.RepeatWrapping);assert.equal(t.wrapT,T.RepeatWrapping);assert.equal(t.wrapR,T.RepeatWrapping);assert.equal(t.minFilter,T.LinearMipmapLinearFilter);assert.equal(t.magFilter,T.LinearFilter);assert.equal(t.generateMipmaps,true);assert.equal(t.colorSpace,T.NoColorSpace);t.dispose();
});
