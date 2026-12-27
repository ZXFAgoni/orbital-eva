import * as T from '../../vendor/three/three.module.js';

export const EXPLORE_SPEEDS=[5,25,100,500,2500,10000,50000,150000];
export const formatSpeed=v=>v>=1000?`${(v/1000).toFixed(v%1000?1:0)} km/s`:`${v.toFixed(v<10?1:0)} m/s`;

/** Explicit assisted exploration, separate from the mass/thrust/fuel EVA simulation. */
export class FreeExplorer {
  constructor(center,radius){this.center=center.clone();this.radius=radius;this.minimumAltitude=20000;this.active=false;this.orbit=false;this.speedIndex=5;this.axis=new T.Vector3(1,0,0);this.altitudeHold=false;this.holdRadius=radius+400000;this.climbSpeed=0;this.heldForward=new T.Vector3(0,0,1);this.heldLeft=new T.Vector3(1,0,0);}
  get speed(){return EXPLORE_SPEEDS[this.speedIndex];}
  setSpeed(index){this.speedIndex=T.MathUtils.clamp(Math.round(index),0,EXPLORE_SPEEDS.length-1);}
  setStartAltitude(body,altitude){
    if(!this.active||!Number.isFinite(altitude)||altitude<120000||altitude>20000000)return false;
    const normal=body.position.clone().sub(this.center);if(normal.lengthSq()<1e-10)normal.set(0,1,0);normal.normalize();
    const heading=new T.Vector3(0,0,1).applyQuaternion(body.rotation).projectOnPlane(normal);
    if(heading.lengthSq()<1e-8)heading.copy(this.heldForward).projectOnPlane(normal);
    if(heading.lengthSq()<1e-8)heading.copy(Math.abs(normal.z)<.9?new T.Vector3(0,0,1):new T.Vector3(1,0,0)).projectOnPlane(normal);heading.normalize();
    const r=this.radius+altitude,angle=Math.min(Math.PI/2,Math.acos(this.radius/r)+14*Math.PI/180),c=Math.cos(angle),s=Math.sin(angle);
    body.position.copy(this.center).addScaledVector(normal,r);
    faceDirection(body,heading.clone().multiplyScalar(c).addScaledVector(normal,-s),normal.clone().multiplyScalar(c).addScaledVector(heading,s));
    body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);body.lastForce.set(0,0,0);this.orbit=false;this.climbSpeed=0;
    if(this.altitudeHold)this.captureAltitude(body);return true;
  }
  enter(body){this.active=true;this.orbit=false;this.altitudeHold=false;this.climbSpeed=0;body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);body.lastForce.set(0,0,0);}
  exit(body){this.active=false;this.orbit=false;this.altitudeHold=false;this.climbSpeed=0;body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);body.lastForce.set(0,0,0);}
  get targetAltitude(){return this.holdRadius-this.radius;}
  captureAltitude(body){
    this.protectSurface(body);const radial=body.position.clone().sub(this.center).normalize();
    this.holdRadius=body.position.distanceTo(this.center);this.climbSpeed=0;body.velocity.addScaledVector(radial,-body.velocity.dot(radial));
    this.updatePlanarAxes(body,radial,true);
  }
  setAltitudeHold(body,enabled=!this.altitudeHold){
    if(!this.active)return false;
    enabled=!!enabled;if(enabled&&!this.altitudeHold){this.orbit=false;this.captureAltitude(body);}
    this.altitudeHold=enabled;if(!enabled)this.climbSpeed=0;return this.altitudeHold;
  }
  toggleOrbit(body){
    this.orbit=!this.orbit;
    if(this.orbit){
      this.altitudeHold=false;this.climbSpeed=0;
      const radial=body.position.clone().sub(this.center).normalize(),forward=new T.Vector3(0,0,1).applyQuaternion(body.rotation);
      this.axis.crossVectors(radial,forward);
      if(this.axis.lengthSq()<1e-8)this.axis.crossVectors(radial,Math.abs(radial.y)<.9?new T.Vector3(0,1,0):new T.Vector3(0,0,1));
      this.axis.normalize();body.angularVelocity.set(0,0,0);
    }
    return this.orbit;
  }
  step(dt,body,input={}){
    const local=new T.Vector3(input.x||0,input.y||0,input.z||0),turn=new T.Vector3(input.pitch||0,input.yaw||0,input.roll||0);
    if(local.lengthSq()>0||turn.lengthSq()>0||input.brake)this.orbit=false;
    const old=body.velocity.clone();
    // Angular controls and mouse steering use the suit frame in both flight modes.
    const steering=turn.lengthSq()>0;body.angularVelocity.lerp(turn.multiplyScalar(1.15),1-Math.exp(-(steering?10:20)*dt));if(!steering&&body.angularVelocity.length()<.0001)body.angularVelocity.set(0,0,0);
    const angularSpeed=body.angularVelocity.length();
    if(angularSpeed>1e-8)body.rotation.multiply(new T.Quaternion().setFromAxisAngle(body.angularVelocity.clone().normalize(),angularSpeed*dt)).normalize();
    if(this.orbit){
      const radial=body.position.clone().sub(this.center),r=Math.max(this.radius+this.minimumAltitude,radial.length());radial.setLength(r);
      const angle=this.speed*(input.boost?5:1)*dt/r,q=new T.Quaternion().setFromAxisAngle(this.axis,angle),before=body.position.clone();
      body.position.copy(radial.applyQuaternion(q)).add(this.center);body.rotation.premultiply(q).normalize();
      body.velocity.copy(body.position).sub(before).multiplyScalar(1/dt);body.lastForce.set(0,0,0);
    }else if(this.altitudeHold){
      this.stepHeld(dt,body,input);
      body.lastForce.copy(body.velocity).sub(old).multiplyScalar(body.mass/dt);
    }else{
      local.clampLength(0,1).applyQuaternion(body.rotation).multiplyScalar(input.brake?0:this.speed*(input.boost?5:1));
      // Assisted speed control stops promptly on release, unlike inertial EVA.
      body.velocity.lerp(local,1-Math.exp(-(input.brake?24:9)*dt));body.position.addScaledVector(body.velocity,dt);
      this.protectSurface(body);
      body.lastForce.copy(body.velocity).sub(old).multiplyScalar(body.mass/dt);
      if(local.lengthSq()===0&&body.velocity.length()<.01){body.velocity.set(0,0,0);body.lastForce.set(0,0,0);}
    }
  }
  stepHeld(dt,body,input){
    const normal=body.position.clone().sub(this.center).normalize();
    const x=input.x||0,y=input.y||0,z=input.z||0,scale=this.speed*(input.boost?5:1)/Math.max(1,Math.hypot(x,y,z));
    // Keep useful movement speed while looking down or rolling onto one's side.
    // Near a vertical body axis, retain its transported horizontal heading.
    this.updatePlanarAxes(body,normal);
    const desired=this.heldLeft.clone().multiplyScalar(x).addScaledVector(this.heldForward,z).clampLength(0,Math.hypot(x,z)).multiplyScalar(input.brake?0:scale);
    const tangent=body.velocity.clone().projectOnPlane(normal).lerp(desired,1-Math.exp(-(input.brake?24:9)*dt));
    if(!input.brake&&y)this.climbSpeed=T.MathUtils.lerp(this.climbSpeed,y*scale,1-Math.exp(-9*dt));
    else this.climbSpeed=0; // R/F release captures the new altitude without residual climb.
    const before=this.holdRadius;
    this.holdRadius=Math.max(this.radius+this.minimumAltitude,before+this.climbSpeed*dt);
    this.climbSpeed=(this.holdRadius-before)/dt;
    const speed=tangent.length();
    if(speed>.000001){
      // Exponential map on the sphere; transporting the local frame follows curvature
      // continuously while mouse/keys remain in full control of pitch/yaw/roll.
      const axis=new T.Vector3().crossVectors(normal,tangent).normalize(),q=new T.Quaternion().setFromAxisAngle(axis,speed*dt/((before+this.holdRadius)*.5));
      normal.applyQuaternion(q);tangent.applyQuaternion(q);body.rotation.premultiply(q).normalize();
      this.heldForward.applyQuaternion(q);this.heldLeft.applyQuaternion(q);
    }
    body.position.copy(this.center).addScaledVector(normal,this.holdRadius);
    body.velocity.copy(tangent).addScaledVector(normal,this.climbSpeed);
    if(!x&&!z&&!this.climbSpeed&&body.velocity.length()<.01)body.velocity.set(0,0,0);
  }
  updatePlanarAxes(body,normal,capture=false){
    const forward=new T.Vector3(0,0,1).applyQuaternion(body.rotation).projectOnPlane(normal),left=new T.Vector3(1,0,0).applyQuaternion(body.rotation).projectOnPlane(normal);
    if(capture){
      if(forward.lengthSq()<.0064)forward.crossVectors(left,normal);
      if(left.lengthSq()<.0064)left.crossVectors(normal,forward);
      this.heldForward.copy(forward).normalize();this.heldLeft.copy(left).normalize();
    }else{
      if(forward.lengthSq()>=.0064)this.heldForward.copy(forward).normalize();
      if(left.lengthSq()>=.0064)this.heldLeft.copy(left).normalize();
    }
  }
  protectSurface(body){
    const radial=body.position.clone().sub(this.center),min=this.radius+this.minimumAltitude;
    if(radial.lengthSq()<min*min){
      if(radial.lengthSq()<1e-12)radial.set(0,1,0);radial.normalize();body.position.copy(this.center).addScaledVector(radial,min);
      body.velocity.addScaledVector(radial,-Math.min(0,body.velocity.dot(radial)));
    }
  }
}

/** Orient +Z forward / +Y up; a camera uses a separate 180° yaw. */
export function faceDirection(body,direction,up){
  const z=direction.clone().normalize(),x=up.clone().cross(z);
  if(x.lengthSq()<1e-8)x.crossVectors(Math.abs(z.y)<.9?new T.Vector3(0,1,0):new T.Vector3(1,0,0),z);
  x.normalize();const y=z.clone().cross(x).normalize();body.rotation.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
}
