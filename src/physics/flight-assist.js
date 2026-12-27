import * as T from '../../vendor/three/three.module.js';

/** A bounded RCS velocity servo; forces still pass through EVABody and consume fuel. */
function velocityControls(body,desired,controls={}){
  const maximum=body.thrust*(controls.boost?3:1),force=desired.clone().sub(body.velocity).multiplyScalar(body.mass*2.6).clampLength(0,maximum).applyQuaternion(body.rotation.clone().invert()).multiplyScalar(1/maximum);
  return {...controls,x:force.x,y:force.y,z:force.z,brake:false};
}
export function assistedFlight(body,controls){
  if(controls.brake)return controls;
  const desired=new T.Vector3(controls.x||0,controls.y||0,controls.z||0).clampLength(0,1).multiplyScalar(controls.boost?5:2.2).applyQuaternion(body.rotation);
  // Released translation uses the same three-bank braking authority as Space.
  const released=!(controls.x||controls.y||controls.z);
  return velocityControls(body,desired,{...controls,boost:!!controls.boost||released});
}

/** Approach with thrusters and stop; interaction belongs to the player. */
export class MissionGuide {
  constructor(){this.cancel();}
  cancel(){this.active=false;this.stage=null;this.phase='idle';this.elapsed=0;}
  start(stage){this.cancel();if(!['approach','return'].includes(stage))return false;this.active=true;this.stage=stage;this.phase='travel';return true;}
  update(body,mission,dt){
    if(!this.active)return null;
    if(mission.stage!==this.stage){this.cancel();return null;}
    this.elapsed+=dt;
    const goal=mission.target.clone().add(new T.Vector3(0,0,1.05)),delta=goal.clone().sub(body.position),distance=delta.length(),forward=mission.aimPoint.clone().sub(mission.target).setY(0).normalize(),right=new T.Vector3(0,1,0).cross(forward).normalize(),up=forward.clone().cross(right),orientation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,forward));
    const angle=body.rotation.angleTo(orientation);if(body.fuel>0&&angle>1e-8)body.rotation.slerp(orientation,Math.min(1,dt*.9/angle)).normalize();body.angularVelocity.set(0,0,0);
    if(this.phase==='travel'&&distance<.13&&body.velocity.length()<.16&&angle<.07)this.phase='arrived';
    if(this.phase==='arrived')return {controls:{x:0,y:0,z:0,stabilize:true},request:false,arrived:true};
    const acceleration=body.thrust/body.mass,speed=Math.min(2.2,Math.sqrt(2*acceleration*distance)*.65),desired=distance>1e-8?delta.multiplyScalar(speed/distance):new T.Vector3();
    return {controls:velocityControls(body,desired,{stabilize:true}),request:false};
  }
}
