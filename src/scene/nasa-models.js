import * as T from '../../vendor/three/three.module.js';
import {meshCollider} from '../physics/mesh-bvh.js';
function subset(geometry,indices){
  const result=new T.BufferGeometry(),ids=new Map(),order=[],next=[];
  for(const i of indices){if(!ids.has(i)){ids.set(i,ids.size);order.push(i);}next.push(ids.get(i));}
  for(const [name,attribute] of Object.entries(geometry.attributes)){const array=new Float32Array(order.length*attribute.itemSize);order.forEach((id,i)=>{for(let k=0;k<attribute.itemSize;k++)array[i*attribute.itemSize+k]=attribute.array[id*attribute.itemSize+k];});result.setAttribute(name,new T.BufferAttribute(array,attribute.itemSize));}
  result.setIndex(next);result.computeBoundingBox();result.computeBoundingSphere();return result;
}
function materialBounds(mesh,predicate=()=>true){const box=new T.Box3(),p=new T.Vector3(),g=mesh.geometry;for(let i=0;i<g.attributes.position.count;i++){p.fromBufferAttribute(g.attributes.position,i).applyMatrix4(mesh.matrixWorld);if(predicate(p))box.expandByPoint(p);}return box;}
export function calibrateEMU(model,astronaut){
  const parent=model.parent;model.removeFromParent();model.rotation.set(0,Math.PI+.26,0);model.position.set(0,0,0);model.scale.setScalar(1);model.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(model),scale=2/bounds.getSize(new T.Vector3()).y;
  let torso;model.traverse(m=>{if(m.isMesh&&m.material.name?.endsWith('emusuit4_justbody_lambert2SG'))torso=m;});
  const center=torso?materialBounds(torso).getCenter(new T.Vector3()):bounds.getCenter(new T.Vector3());
  model.scale.setScalar(scale);model.position.set(-center.x*scale,-bounds.min.y*scale-1,-center.z*scale);model.updateMatrixWorld(true);
  let gold,lampMesh;model.traverse(m=>{
    if(!m.isMesh)return;
    m.castShadow=true;m.receiveShadow=true;
    if(m.material.name?.endsWith('emusuit4_justbody_blinn3SG'))gold=m;
    if(m.material.name==='EMU:emusuit21_blinn3SG')lampMesh=m;
    m.material.roughness=Math.max(.5,m.material.roughness||.75);m.material.metalness=Math.min(.4,m.material.metalness||0);
    if('transmission'in m.material)m.material.transmission=0;
  });
  if(!gold)throw new Error('NASA EMU gold faceplate material missing');
  const headIndices=[],waistIndices=[],g=gold.geometry,p=new T.Vector3();
  for(let i=0;i<g.index.count;i+=3){let y=0;for(let k=0;k<3;k++)y+=p.fromBufferAttribute(g.attributes.position,g.index.getX(i+k)).applyMatrix4(gold.matrixWorld).y/3;
    (y>.52?headIndices:waistIndices).push(g.index.getX(i),g.index.getX(i+1),g.index.getX(i+2));}
  const visor=new T.Mesh(subset(g,headIndices),astronaut.visor.material);visor.name='NASA EMU gold faceplate / custom CG reflection';visor.matrix.copy(gold.matrix);visor.matrixAutoUpdate=false;visor.castShadow=true;visor.receiveShadow=true;gold.parent.add(visor);
  gold.geometry=subset(g,waistIndices);gold.visible=waistIndices.length>0;
  model.updateMatrixWorld(true);const headBox=materialBounds(visor),head=headBox.getCenter(new T.Vector3()),forward=new T.Vector3(0,0,1);
  const mounts=[];
  if(lampMesh){for(const side of [-1,1])mounts.push(materialBounds(lampMesh,v=>v.y>.72&&(v.x-head.x)*side>0).getCenter(new T.Vector3()));
    const keep=[];for(let i=0;i<lampMesh.geometry.index.count;i+=3){let y=0;for(let k=0;k<3;k++)y+=p.fromBufferAttribute(lampMesh.geometry.attributes.position,lampMesh.geometry.index.getX(i+k)).applyMatrix4(lampMesh.matrixWorld).y/3;if(y<.72)keep.push(...[0,1,2].map(k=>lampMesh.geometry.index.getX(i+k)));}lampMesh.geometry=subset(lampMesh.geometry,keep);lampMesh.visible=keep.length>0;
  }
  const profile={name:'NASA EMU',tether:[.3,-.16,.20],head:head.toArray(),eye:head.clone().addScaledVector(forward,.215).toArray(),probe:head.clone().addScaledVector(forward,.04).toArray(),closeOffset:[.26,.07,.86],lampMounts:mounts.map(v=>v.toArray()),lampForward:[0,-.027,1],lampScale:.75,
    grip:[-.33,.119,.318,.68],proxies:[[[0,.15,.03],.32],[head.toArray(),.235],[[0,.17,-.43],.37],[[-.16,-.79,.13],.23],[[.16,-.79,.13],.23],[[-.43,.02,.36],.24],[[.43,.02,.36],.24]].map(([local,radius])=>({local:new T.Vector3(...local),radius}))};
  astronaut.visor=visor;astronaut.profile=profile;model.userData.evaAnatomy='nasa';parent.add(model);
  return {profile,triangles:countTriangles(model),visorTriangles:headIndices.length/3,height:2};
}
export function countTriangles(root){let n=0;root.traverse(m=>{if(m.isMesh&&m.visible)n+=(m.geometry.index?.count||m.geometry.attributes.position.count)/3;});return n;}
export function calibrateISS(model,station){
  const parent=model.parent;model.removeFromParent();
  // Original +X is station normal, +Z is cross-truss, +Y is longitudinal axis.
  const rotation=new T.Matrix4().set(0,0,-1,0,1,0,0,0,0,-1,0,0,0,0,0,1);
  model.quaternion.setFromRotationMatrix(rotation);model.position.set(0,0,0);model.scale.setScalar(1);model.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(model),scale=109/box.getSize(new T.Vector3()).x;model.scale.setScalar(scale);model.updateMatrixWorld(true);
  model.traverse(m=>{if(!m.isMesh)return;m.castShadow=true;m.receiveShadow=true;m.material.roughness=.48;m.material.metalness=.68;
    if(m.material.name?.includes('lambert3SG')){m.material.color.set(0xc2c9cc);m.material.metalness=.26;m.material.roughness=.67;}
    if(m.material.name?.includes('lambert7SG')){
      m.material.color.set(0x64482f);m.material.metalness=.65;m.material.roughness=.35;
      m.material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 vArrayWorld;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvArrayWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
        shader.fragmentShader='varying vec3 vArrayWorld;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          vec2 cell=vArrayWorld.xz*vec2(5.,3.);
          vec2 seam=abs(fract(cell)-.5);vec2 aa=max(fwidth(cell),vec2(.003));
          float grid=max(smoothstep(.47-aa.x,.47+aa.x,seam.x),smoothstep(.46-aa.y,.46+aa.y,seam.y));
          float variation=.9+.15*sin(floor(cell.x)*19.3+floor(cell.y)*7.1);
          diffuseColor.rgb*=mix(vec3(.78,.68,1.)*variation,vec3(1.5,1.35,1.),grid*.6);
        `);
      };m.material.customProgramCacheKey=()=> 'nasa-solar-cells-1';
    }
  });
  const local=meshCollider(model),hit=local.raycast(new T.Vector3(0,.4,30),new T.Vector3(0,0,-1));if(!hit)throw new Error('NASA ISS forward service hull not found');
  const anchorHit=local.raycast(new T.Vector3(.65,.6,30),new T.Vector3(0,0,-1))||hit;
  const profile={port:hit.point.toArray(),anchor:anchorHit.point.clone().add(new T.Vector3(0,0,.07)).toArray(),hullBeacons:[hit.point.clone().add(new T.Vector3(-.7,.45,.16)).toArray(),hit.point.clone().add(new T.Vector3(.7,.45,.16)).toArray()],wingBeacons:[[-52,0,-24],[52,0,-24]],bounce:hit.point.clone().add(new T.Vector3(0,.7,.13)).toArray()};
  parent.add(model);station.group.scale.setScalar(1);station.group.position.set(8,-2,-20);station.group.updateMatrixWorld(true);
  const collision=meshCollider(model);station.colliders=[collision];station.collisionStats={triangles:collision.triangles,leaves:collision.leaves,nodes:collision.nodes};station.profile=profile;
  station.anchor.copy(new T.Vector3(...profile.anchor).applyMatrix4(station.group.matrixWorld));
  return {profile,triangles:collision.triangles,span:109,collider:collision};
}
