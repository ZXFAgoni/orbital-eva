import * as T from '../../vendor/three/three.module.js';
/** PBR detail stays in linear lighting; analytic height gradients perturb the BRDF normal. */
export function detailMaterial(material,kind='alloy'){
  const m=material.clone(),solar=kind==='solar',foil=kind==='foil',radiator=kind==='radiator';
  m.color.set(solar?0x20375d:foil?0xd7a443:radiator?0xc9cecc:0xd3d2c8);m.metalness=solar?.86:foil?.96:radiator?.22:.67;m.roughness=solar?.25:foil?.29:radiator?.6:.39;
  m.userData.finish=kind;
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vFinishP;varying vec3 vFinishN;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
      vec4 finishP=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        finishP=instanceMatrix*finishP;
      #endif
      vFinishP=(modelMatrix*finishP).xyz;vFinishN=normalize(mat3(modelMatrix)*normal);
      #ifdef USE_INSTANCING
        // Attach cell grids and foil folds to the tumbling rigid surface.
        vFinishP=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vFinishN=normal;
      #endif
    `);
    shader.fragmentShader='varying vec3 vFinishP;varying vec3 vFinishN;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 fn=abs(vFinishN);vec2 panel=fn.z>fn.x&&fn.z>fn.y?vFinishP.xy:(fn.y>fn.x?vFinishP.xz:vFinishP.zy);
      vec2 q=panel*${solar?'vec2(6.,4.)':'vec2(.9,1.3)'};
      vec2 edge=abs(fract(q)-.5),aa=max(fwidth(q),vec2(.001));
      float seam=max(smoothstep(.485-aa.x,.485+aa.x,edge.x),smoothstep(.485-aa.y,.485+aa.y,edge.y));
      float grain=sin(panel.x*169.+sin(panel.y*4.3))*sin(panel.y*131.);
      float fold=sin(panel.x*32.+sin(panel.y*13.)*2.)+sin(panel.y*39.+panel.x*7.)*.5;
      ${solar?'diffuseColor.rgb*=mix(vec3(.36,.53,.95),vec3(1.4,1.3,1.),seam*.72);':'diffuseColor.rgb*=mix(1.,.57,seam*.8);'}
      ${foil?'diffuseColor.rgb*=.83+.12*fold;':'diffuseColor.rgb*=.96+.035*grain;'}
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+${foil?'.09*fold':solar?'.16*seam':'.12*seam+.04*grain'},.12,.87);
    `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 gradient=vec3(cos(vFinishP.x*${foil?'32.':'47.'}+sin(vFinishP.y*13.)*2.),sin(vFinishP.y*${foil?'39.':'79.'}+vFinishP.z*11.),cos(vFinishP.z*53.));
      normal=normalize(normal+mat3(viewMatrix)*gradient*${foil?'.19':solar?'.008':'.025'});
    `);
  };m.customProgramCacheKey=()=> 'orbital-finish-'+kind+'-2';return m;
}
export function applyStationFinish(root){root.traverse(mesh=>{if(!mesh.isMesh)return;const name=mesh.material.name||'';
  const kind=name.includes('lambert7SG')||mesh.material.map?.image?.height===1024?'solar':/blinn[45]SG|soyuz_blinn2SG/.test(name)?'foil':name.includes('lambert3SG')?'radiator':'alloy';
  if(!mesh.material.userData.finish)mesh.material=detailMaterial(mesh.material,kind);
});}
export function createStationAccents(station){
  const group=new T.Group();group.name='MLI junctions and illuminated service window';station.group.add(group);
  const gold=detailMaterial(new T.MeshStandardMaterial(),'foil'),metal=detailMaterial(new T.MeshStandardMaterial(),'alloy');
  for(const side of [-1,1]){const node=new T.Mesh(new T.BoxGeometry(.55,.64,.34,5,5,3),gold);node.position.set(side*1.42,.35,-.52);node.castShadow=node.receiveShadow=true;group.add(node);}
  const ring=new T.Mesh(new T.TorusGeometry(.37,.045,10,40),metal);ring.position.z=.12;group.add(ring);
  const window=new T.Mesh(new T.CircleGeometry(.325,40),new T.MeshPhysicalMaterial({color:0x54422b,metalness:.1,roughness:.19,emissive:0xffb15e,emissiveIntensity:1.35}));window.position.z=.13;group.add(window);
  for(let i=0;i<6;i++){const bar=new T.Mesh(new T.BoxGeometry(.025,.65,.035),metal);bar.position.z=.15;bar.rotation.z=i*Math.PI/3;group.add(bar);}
  const warm=new T.PointLight(0xffb577,4.5,4,2);warm.position.z=.35;group.add(warm);
  function configure(){group.position.fromArray(station.profile?.port||[0,.4,2.55]);}
  configure();return {group,configure};
}
