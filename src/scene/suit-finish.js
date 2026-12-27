import * as T from '../../vendor/three/three.module.js';

/** Bounded fabric reflectance and filtered microroughness; gold visor stays independent. */
export function applySuitFinish(astronaut){
  astronaut.group.updateWorldMatrix(true,true);const inverse=astronaut.group.matrixWorld.clone().invert(),cache=new Map(),point=new T.Vector3();
  astronaut.visual.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material?.isMeshStandardMaterial||mesh.material.userData.evaSuitFinish)return;
    const name=mesh.material.name||'',isNASA=/EMU:/.test(name),source=mesh.material;
    if(isNASA&&!/lambert2SG$|lambert3SG$/.test(name))return;
    if(!isNASA&&(source.color.r<.4||source.color.g<.4||source.metalness>.45))return;
    const local=new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld),p=mesh.geometry.attributes.position,mask=new Float32Array(p.count);
    for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(local);mask[i]=(1-T.MathUtils.smoothstep(point.y,.62,.76))*T.MathUtils.smoothstep(point.z,-.35,-.19);}
    mesh.geometry.setAttribute('suitFabric',new T.BufferAttribute(mask,1));
    let material=cache.get(source);
    if(!material){
      material=new T.MeshPhysicalMaterial();T.MeshStandardMaterial.prototype.copy.call(material,source);material.name=source.name;material.color.multiplyScalar(.73);material.metalness=.035;material.roughness=.86;material.ior=1.42;material.specularIntensity=.34;material.sheen=.16;material.sheenColor.set(0xb8c4c9);material.sheenRoughness=.9;
      material.defines={STANDARD:'',PHYSICAL:''};
      material.userData={...source.userData,evaSuitFinish:true};
      material.onBeforeCompile=shader=>{
        shader.vertexShader='attribute float suitFabric;varying float vSuitFabric;varying vec2 vSuitWeave;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSuitFabric=suitFabric;vSuitWeave=uv;');
        shader.fragmentShader='varying float vSuitFabric;varying vec2 vSuitWeave;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          float suitFilter=1.0-smoothstep(.18,.65,max(fwidth(vSuitWeave.x),fwidth(vSuitWeave.y))*210.0);
          float suitWeave=sin(vSuitWeave.x*1319.47)*sin(vSuitWeave.y*1319.47)*suitFilter*vSuitFabric;
          diffuseColor.rgb*=.972+.025*suitWeave;
        `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=clamp(mix(.64,.88,vSuitFabric)+.035*suitWeave,.60,.96);
        `).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
          metalnessFactor=mix(.10,.025,vSuitFabric);
        `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          vec3 suitDx=dFdx(-vViewPosition),suitDy=dFdy(-vViewPosition),suitR1=cross(suitDy,normal),suitR2=cross(normal,suitDx);
          float suitDet=dot(suitDx,suitR1),suitHeight=suitWeave*.00012;
          if(abs(suitDet)>1e-12)normal=normalize(abs(suitDet)*normal-sign(suitDet)*(dFdx(suitHeight)*suitR1+dFdy(suitHeight)*suitR2));
        `);
      };material.customProgramCacheKey=()=> 'eva-fabric-physical-1';cache.set(source,material);
    }mesh.material=material;
  });
}
