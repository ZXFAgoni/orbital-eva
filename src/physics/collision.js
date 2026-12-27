import * as T from '../../vendor/three/three.module.js';
const clamp=T.MathUtils.clamp;
const absolute=v=>v.set(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z));
export function capsuleCollider(a,b,radius,name='capsule'){
  return {kind:'capsule',a:a.clone(),b:b.clone(),radius,name,bounds:new T.Box3().setFromPoints([a,b]).expandByScalar(radius)};
}
export function boxCollider(center,half,rotation=new T.Quaternion(),name='box'){
  const inverse=rotation.clone().invert(),bounds=new T.Box3();
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])bounds.expandByPoint(new T.Vector3(x*half.x,y*half.y,z*half.z).applyQuaternion(rotation).add(center));
  return {kind:'box',center:center.clone(),half:half.clone(),rotation:rotation.clone(),inverse,name,bounds};
}
export function sphereContact(center,radius,collider){
  const c=collider;
  if(c.bounds.distanceToPoint(center)>radius)return null;
  if(c.kind==='mesh')return c.contactSphere(center,radius);
  let normal,depth;
  if(c.kind==='capsule'){
    const axis=c.b.clone().sub(c.a),t=clamp(center.clone().sub(c.a).dot(axis)/Math.max(axis.lengthSq(),1e-12),0,1);
    normal=center.clone().sub(c.a.clone().addScaledVector(axis,t));const distance=normal.length();depth=radius+c.radius-distance;
    if(depth<=0)return null;
    if(distance>1e-8)normal.multiplyScalar(1/distance);else normal.set(1,0,0);
  }else{
    const local=center.clone().sub(c.center).applyQuaternion(c.inverse);
    const closest=local.clone().clamp(c.half.clone().negate(),c.half);
    normal=local.clone().sub(closest);const distance=normal.length();depth=radius-distance;
    if(depth<=0)return null;
    if(distance>1e-8)normal.multiplyScalar(1/distance);
    else{
      const gaps=[c.half.x-Math.abs(local.x),c.half.y-Math.abs(local.y),c.half.z-Math.abs(local.z)];
      const axis=gaps.indexOf(Math.min(...gaps));normal.set(0,0,0);normal.setComponent(axis,local.getComponent(axis)>=0?1:-1);depth=radius+gaps[axis];
    }
    normal.applyQuaternion(c.rotation);
  }
  return {normal,depth,point:center.clone().addScaledVector(normal,-radius),collider:c.name};
}
const proxies=[[[0,.26,0],.43],[[0,.96,.08],.40],[[0,.25,-.36],.36],[[0,-.77,.13],.40],[[-.57,.02,.1],.19],[[.57,.02,.1],.19]].map(([p,r])=>({local:new T.Vector3(...p),radius:r}));
const inertia=new T.Vector3(45,35,30);
function inverseInertia(v,rotation){return v.clone().applyQuaternion(rotation.clone().invert()).divide(inertia).applyQuaternion(rotation);}
export function resolveContacts(body,colliders,iterations=3){
  let contacts=0,maxImpulse=0;
  for(let pass=0;pass<iterations;pass++)for(const proxy of body.collisionProxies||proxies){
    let center=proxy.local.clone().applyQuaternion(body.rotation).add(body.position);
    for(const collider of colliders){
      const hit=sphereContact(center,proxy.radius,collider);if(!hit)continue;
      contacts++;
      const r=hit.point.clone().sub(body.position),n=hit.normal;
      const omega=body.angularVelocity.clone().applyQuaternion(body.rotation);
      const velocity=body.velocity.clone().add(omega.cross(r)),vn=velocity.dot(n);
      if(vn<-.00001){
        const rCrossN=r.clone().cross(n),denominator=1/body.mass+n.dot(inverseInertia(rCrossN,body.rotation).cross(r));
        const j=-(1.08)*vn/denominator;maxImpulse=Math.max(maxImpulse,j);
        const impulse=n.clone().multiplyScalar(j);
        const tangent=velocity.clone().addScaledVector(n,-vn),speed=tangent.length();
        if(speed>1e-6){tangent.multiplyScalar(1/speed);const rt=r.clone().cross(tangent);const tangentMass=1/body.mass+tangent.dot(inverseInertia(rt,body.rotation).cross(r));impulse.addScaledVector(tangent,-Math.min(j*.15,speed/tangentMass));}
        body.velocity.addScaledVector(impulse,1/body.mass);
        const angular=inverseInertia(r.clone().cross(impulse),body.rotation).applyQuaternion(body.rotation.clone().invert());body.angularVelocity.add(angular);
      }
      body.position.addScaledVector(n,hit.depth+.00005);center=proxy.local.clone().applyQuaternion(body.rotation).add(body.position);
    }
  }
  return {contacts,maxImpulse};
}
/** Derive static world-space colliders from the same geometry/transforms used for rendering. */
export function collectStationColliders(root,{allMeshes=false}={}){
  root.updateWorldMatrix(true,true);const result=[];
  root.traverse(object=>{
    const shape=object.userData.collider;
    if(shape?.kind==='box'){
      const center=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();object.matrixWorld.decompose(center,q,s);
      result.push(boxCollider(center,absolute(new T.Vector3(...shape.half).multiply(s)),q,shape.name));
    }else if(object.isMesh&&(shape?.kind==='capsule')){
      const p=object.geometry.parameters,scale=new T.Vector3().setFromMatrixScale(object.matrixWorld);
      const a=new T.Vector3(0,-p.height/2,0).applyMatrix4(object.matrixWorld),b=new T.Vector3(0,p.height/2,0).applyMatrix4(object.matrixWorld);
      result.push(capsuleCollider(a,b,Math.max(p.radiusTop,p.radiusBottom)*Math.max(scale.x,scale.z),shape.name));
    }else if(allMeshes&&object.isMesh){
      object.geometry.computeBoundingBox();const box=object.geometry.boundingBox,center=box.getCenter(new T.Vector3()).applyMatrix4(object.matrixWorld);
      const q=new T.Quaternion(),s=new T.Vector3();object.matrixWorld.decompose(new T.Vector3(),q,s);
      result.push(boxCollider(center,absolute(box.getSize(new T.Vector3()).multiplyScalar(.5).multiply(s)),q,object.name||'GLB mesh'));
    }
  });return result;
}
