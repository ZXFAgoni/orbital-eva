import * as T from '../../vendor/three/three.module.js';
/** Three cameras look down -Z; the suit looks along +Z, so suit-right is -X. */
export function translationInput(axes,cameraRotation,bodyRotation,mode='body'){
  const vector=mode==='body'?new T.Vector3(-axes.x,axes.y,axes.z):new T.Vector3(axes.x,axes.y,-axes.z).applyQuaternion(cameraRotation).applyQuaternion(bodyRotation.clone().invert());
  return {x:vector.x||0,y:vector.y||0,z:vector.z||0};
}
export const FLIGHT_PROFILES={agile:{thrust:84,angularThrust:.55,maxAngularSpeed:.95},cruise:{thrust:48,angularThrust:.38,maxAngularSpeed:.8},precision:{thrust:18,angularThrust:.22,maxAngularSpeed:.65}};
export const RELEASE_TIME=6.1;
const attitudeAxes=[['x','ArrowUp','ArrowDown'],['y','ArrowLeft','ArrowRight'],['z','KeyQ','KeyE']];
/** Release only angular axes with no held steering key; translation keeps its inertia. */
export function releaseAttitude(body,keys,enabled=true){
  if(!enabled)return;
  for(const [axis,a,b] of attitudeAxes)if(!keys.has(a)&&!keys.has(b))body.angularVelocity[axis]=0;
}
export const isAttitudeKey=code=>attitudeAxes.some(([,a,b])=>code===a||code===b);
export function ejectFromStation(body,tether,origin,time){
  if(!tether.attached)return false;
  const away=body.position.clone().sub(origin);if(away.lengthSq()<1e-8)away.set(0,.1,1);away.normalize();
  body.velocity.addScaledVector(away,2.8).add(new T.Vector3(0,.25,0));body.angularVelocity.add(new T.Vector3(.15,-.09,.12));
  const recoil=tether.anchor.clone().sub(tether.endpoint()).normalize().multiplyScalar(.8).add(new T.Vector3(0,.45,0));
  tether.detach(recoil,time);return true;
}
