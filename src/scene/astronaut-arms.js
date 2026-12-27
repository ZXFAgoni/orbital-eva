import * as T from '../../vendor/three/three.module.js';
import {ARM_RESTS,solveArm,armWeights,smooth} from './arm-ik.js';
import {setOpeningHands} from './opening-hands.js';

/** Bind a local, detached skeleton so planet-scale coordinates never enter GPU bone matrices. */
export function createAstronautArms(astronaut){
  let kind=astronaut.profile?.name==='NASA EMU'?'nasa':'procedural';const roots=[...astronaut.visual.children];
  if(kind==='nasa'&&!roots.some(r=>r.userData.evaAnatomy==='nasa'))return null;
  if(kind==='procedural'&&!roots.some(r=>r.userData.evaAnatomy==='procedural'))return null;
  const rest=ARM_RESTS[kind],bodyGroup=new T.Group(),group=new T.Group();bodyGroup.name='Runtime IK torso partition';group.name='Runtime IK sleeves and gloves';
  // Retain the original NASA gloves, temporarily stowing the static controller props.
  setOpeningHands(astronaut.visual,true);astronaut.group.updateWorldMatrix(true,true);
  const inverse=astronaut.group.matrixWorld.clone().invert(),sources=[],geometries=[],bones=[new T.Bone()],chains=[],meshes=[],p=new T.Vector3();
  for(const arm of rest){const shoulder=new T.Bone(),elbow=new T.Bone(),wrist=new T.Bone();shoulder.position.fromArray(arm.shoulder);elbow.position.fromArray(arm.elbow).sub(shoulder.position);wrist.position.fromArray(arm.wrist).sub(new T.Vector3(...arm.elbow));bones[0].add(shoulder);shoulder.add(elbow);elbow.add(wrist);chains.push({shoulder,elbow,wrist});bones.push(shoulder,elbow,wrist);}
  bones[0].updateMatrixWorld(true);const skeleton=new T.Skeleton(bones);skeleton.calculateInverses();
  const candidates=[];astronaut.visual.traverse(m=>{if(m.isMesh&&m.material?.isMeshStandardMaterial&&!m.isSkinnedMesh)candidates.push(m);});
  for(const source of candidates){
    const local=new T.Matrix4().multiplyMatrices(inverse,source.matrixWorld),geometry=source.geometry.clone().applyMatrix4(local),position=geometry.attributes.position,center=new T.Box3().setFromBufferAttribute(position).getCenter(new T.Vector3());
    const rigid=kind==='procedural'&&Math.abs(center.x)>.40&&center.y>-.45&&center.y<.66&&center.z>-.12&&center.z<.44;
    const rigidGlove=rigid&&source.geometry.type==='SphereGeometry'&&rest.some(a=>center.distanceTo(new T.Vector3(...a.wrist))<.06);
    const indices=new Uint16Array(position.count*4),weights=new Float32Array(position.count*4);let affected=0;
    for(let i=0;i<position.count;i++){p.fromBufferAttribute(position,i);const glove=geometry.attributes.evaGlove?.getX(i)||0,side=glove?glove-1:p.x<0?0:1,values=glove||rigidGlove?[0,0,0,1]:armWeights(p,rest[side],kind,rigid);indices.set([0,1+side*3,2+side*3,3+side*3],i*4);weights.set(values,i*4);if(values[0]<.99999)affected++;}
    if(!affected){geometry.dispose();continue;}
    if(!geometry.attributes.normal)geometry.computeVertexNormals();geometry.setAttribute('skinIndex',new T.BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
    const armIndex=[],bodyIndex=[],index=geometry.index;
    for(let i=0;i<(index?.count||position.count);i+=3){const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;(Math.min(weights[a*4],weights[b*4],weights[c*4])<.99999?armIndex:bodyIndex).push(a,b,c);}
    function partition(list,skinned){if(!list.length)return;const g=new T.BufferGeometry();for(const [name,attribute] of Object.entries(geometry.attributes))g.setAttribute(name,attribute);g.setIndex(list);geometries.push(g);const mesh=skinned?new T.SkinnedMesh(g,source.material):new T.Mesh(g,source.material);mesh.name=source.name+(skinned?' / IK arms':' / static body');mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
      if(skinned){mesh.bindMode=T.DetachedBindMode;mesh.bind(skeleton,new T.Matrix4());mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.2,.1),1.65);group.add(mesh);meshes.push(mesh);}else bodyGroup.add(mesh);}
    partition(armIndex,true);partition(bodyIndex,false);sources.push({source,visible:source.visible});source.visible=false;
  }
  if(!meshes.length){skeleton.dispose();return null;}
  astronaut.visual.add(bodyGroup);astronaut.group.add(group);
  const results=rest.map(a=>solveArm(a,new T.Vector3(...a.wrist))),proxies=(astronaut.profile?.proxies||[[[0,.26,0],.43],[[0,.96,.08],.40],[[0,.25,-.36],.36],[[0,-.77,.13],.40]].map(([local,radius])=>({local:new T.Vector3(...local),radius}))).slice(0,astronaut.profile?5:4).map(c=>({local:c.local.clone(),radius:c.radius}));
  for(let i=0;i<2;i++)proxies.push({local:results[i].elbow.clone(),radius:kind==='nasa'?.13:.15},{local:results[i].wrist.clone(),radius:.10});
  const baseProxyCount=proxies.length-4;
  function pose({position,rotation,targets=null,blend=0,time=0,shock=0,opening=false}={}){
    const inverseRotation=rotation.clone().invert();let maxError=0;
    for(let i=0;i<2;i++){
      const arm=rest[i],chain=chains[i],weight=opening?1:(i===0?smooth(0,.78,blend):smooth(.15,1,blend)),target=new T.Vector3(...arm.wrist),gripOffset=new T.Vector3(...arm.grip).sub(target),handRotation=new T.Quaternion();
      if(targets&&!opening){const direction=new T.Vector3(0,0,-1).applyQuaternion(inverseRotation);handRotation.slerp(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),direction),weight);}
      if(targets){const contact=targets[i].clone().sub(position).applyQuaternion(inverseRotation).sub(gripOffset.clone().applyQuaternion(handRotation));target.lerp(contact,weight);}
      else target.add(new T.Vector3(arm.side*Math.sin(time*.73)*.006,Math.sin(time*.89+i)*.008+shock*.04,shock*.035));
      const solved=solveArm(arm,target);results[i]=solved;chain.shoulder.quaternion.copy(solved.upperRotation);chain.elbow.quaternion.copy(solved.upperRotation).invert().multiply(solved.lowerRotation);
      solved.grip=solved.wrist.clone().add(gripOffset.clone().applyQuaternion(handRotation));chain.wrist.quaternion.copy(solved.lowerRotation).invert().multiply(handRotation);proxies[baseProxyCount+i*2].local.copy(solved.elbow);proxies[baseProxyCount+i*2+1].local.copy(solved.wrist).lerp(solved.grip,.6);if(weight>.98)maxError=Math.max(maxError,solved.error);
    }
    bones[0].updateMatrixWorld(true);skeleton.update();return {error:maxError,wrists:results.map(r=>r.wrist.clone().applyQuaternion(rotation).add(position)),grips:results.map(r=>r.grip.clone().applyQuaternion(rotation).add(position)),elbows:results.map(r=>r.elbow.clone().applyQuaternion(rotation).add(position))};
  }
  function dispose(){group.removeFromParent();bodyGroup.removeFromParent();for(const g of geometries)g.dispose();for(const {source,visible} of sources)source.visible=visible;skeleton.dispose();setOpeningHands(astronaut.visual,false);}
  return {kind,group,bodyGroup,skeleton,meshes,rest,proxies,pose,dispose,get results(){return results;}};
}
