import * as T from '../../vendor/three/three.module.js';

/** Compose shadow * inverse(view) on the CPU before uploading float32 uniforms.
 * World-space shadow lookups lose suit-scale detail millions of metres away.
 */
export function shadowFromView(shadowMatrix,cameraWorld,target=new T.Matrix4()){
  return target.multiplyMatrices(shadowMatrix,cameraWorld);
}

export function createStableShadows(scene){
  const installed=new WeakSet(),directional=[],spot=[];
  scene.traverse(o=>{if(o.castShadow&&o.isDirectionalLight)directional.push(o);if(o.castShadow&&o.isSpotLight)spot.push(o);});
  const uniforms={uShadowViewDirectional:{value:directional.map(()=>new T.Matrix4())},uShadowViewSpot:{value:spot.map(()=>new T.Matrix4())}};
  let lastCamera=null,lastFrame=-1;
  const shadowVertex=T.ShaderChunk.shadowmap_vertex
    .replace('directionalShadowMatrix[ i ] * shadowWorldPosition','uShadowViewDirectional[ i ] * ( mvPosition + vec4( normalize( transformedNormal ) * directionalLightShadows[ i ].shadowNormalBias, 0.0 ) )')
    .replace('spotLightMatrix[ i ] * shadowWorldPosition','uShadowViewSpot[ i ] * ( mvPosition + vec4( normalize( transformedNormal ) * spotLightShadows[ i ].shadowNormalBias, 0.0 ) )');
  const declarations=`
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      uniform mat4 uShadowViewDirectional[ NUM_DIR_LIGHT_SHADOWS ];
    #endif
    #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
      uniform mat4 uShadowViewSpot[ NUM_SPOT_LIGHT_SHADOWS ];
    #endif
  `;
  function install(root){root.traverse(object=>{
    const materials=Array.isArray(object.material)?object.material:[object.material];
    for(const material of materials){
      if(!material?.isMeshStandardMaterial||installed.has(material))continue;
      installed.add(material);
      const compile=material.onBeforeCompile,before=material.onBeforeRender,key=material.customProgramCacheKey();
      material.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer);Object.assign(shader.uniforms,uniforms);
        shader.vertexShader=declarations+shader.vertexShader.replace('#include <shadowmap_vertex>',shadowVertex);
      };
      material.onBeforeRender=function(renderer,scene,camera,...rest){
        before.call(this,renderer,scene,camera,...rest);
        const frame=renderer.info.render.frame;
        if(camera===lastCamera&&frame===lastFrame)return;
        directional.forEach((light,i)=>shadowFromView(light.shadow.matrix,camera.matrixWorld,uniforms.uShadowViewDirectional.value[i]));
        spot.forEach((light,i)=>shadowFromView(light.shadow.matrix,camera.matrixWorld,uniforms.uShadowViewSpot.value[i]));
        lastCamera=camera;lastFrame=frame;
      };
      material.customProgramCacheKey=()=>key+'|view-shadow-1';material.needsUpdate=true;
    }
  });}
  install(scene);return {install};
}

/** Fit a single map to the suit and nearby station, then tighten it in free space. */
export function fitSunShadow(light,focus,bounds=[]){
  const shadow=light.shadow,camera=shadow.camera;
  light.updateMatrixWorld();light.target.updateMatrixWorld();shadow.updateMatrices(light);
  const box=new T.Box3().setFromCenterAndSize(focus,new T.Vector3(4.4,4.4,4.4));
  for(const bound of bounds)if(bound&&!bound.isEmpty()&&bound.distanceToPoint(focus)<160)box.union(bound);
  const projected=box.clone().applyMatrix4(camera.matrixWorldInverse),padding=1.5;
  const width=Math.max(16,projected.max.x-projected.min.x+2*padding),height=Math.max(16,projected.max.y-projected.min.y+2*padding);
  const texelX=width/shadow.mapSize.x,texelY=height/shadow.mapSize.y;
  const x=Math.round((projected.max.x+projected.min.x)/2/texelX)*texelX,y=Math.round((projected.max.y+projected.min.y)/2/texelY)*texelY;
  camera.left=x-width/2;camera.right=x+width/2;camera.bottom=y-height/2;camera.top=y+height/2;
  camera.near=Math.max(.1,-projected.max.z-5);camera.far=Math.max(camera.near+10,-projected.min.z+5);
  shadow.normalBias=T.MathUtils.clamp(Math.max(texelX,texelY)*.65,.0025,.02);shadow.bias=-.000025;
  camera.updateProjectionMatrix();
}
