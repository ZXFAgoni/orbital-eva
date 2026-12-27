import * as T from '../../vendor/three/three.module.js';
import {sphereContact} from '../physics/collision.js';

const identity=new T.Quaternion(),zero=new T.Vector3(),up=new T.Vector3(0,1,0),view=new T.Matrix4();

/** Construct the view in a reference frame, before moving it into world space.
 * A suit-relative orbit never uses a fixed world-up lookAt at its global poles.
 */
export function placeCameraInFrame(camera,focus,offset,reference=identity){
  camera.position.copy(offset).applyQuaternion(reference).add(focus);
  view.lookAt(offset,zero,up);
  camera.quaternion.setFromRotationMatrix(view).premultiply(reference).normalize();
  camera.up.copy(up).applyQuaternion(reference);
  return camera;
}

/** Keep portrait cameras in front of nearby panels and clear the sightline to the visor. */
export function safePortraitOffset(focus,reference,preferred,colliders,previous=null){
  function clear(offset,radius){
    const position=offset.clone().applyQuaternion(reference).add(focus),direction=focus.clone().sub(position),length=direction.length();direction.normalize();const ray=new T.Ray(position,direction);
    for(const c of colliders){
      if(sphereContact(position,radius,c))return false;
      if(c.kind==='mesh'){if(c.raycast(position,direction,Math.max(0,length-.08)))return false;}
      else if(c.kind==='box'){const local=new T.Ray(position.clone().sub(c.center).applyQuaternion(c.inverse),direction.clone().applyQuaternion(c.inverse)),hit=local.intersectBox(new T.Box3(c.half.clone().negate(),c.half),new T.Vector3());if(hit&&hit.distanceTo(local.origin)<length-.08)return false;}
      else{const point=new T.Vector3();if(ray.distanceSqToSegment(c.a,c.b,point,new T.Vector3())<c.radius*c.radius&&point.distanceTo(position)<length-.08)return false;}
    }return true;
  }
  if(previous&&clear(previous,.075))return previous.clone();
  const options=[preferred,new T.Vector3(.45,.10,.50),new T.Vector3(-.45,.10,.50),new T.Vector3(.65,.15,.30),new T.Vector3(-.65,.15,.30),new T.Vector3(.45,.35,.40)];
  return (options.find(p=>clear(p,.095))||options[1]).clone();
}

/** Damping only the orbit parameters avoids a lagging camera crossing its target. */
export class CameraOrbit {
  constructor(){this.azimuth=0;this.polar=1.3;this.distance=7.5;this.ready=false;}
  update(target,dt,snap=false){
    const polar=T.MathUtils.clamp(target.polar,.15,Math.PI-.15),distance=Math.max(.1,target.distance);
    if(snap||!this.ready){this.azimuth=target.azimuth;this.polar=polar;this.distance=distance;this.ready=true;}
    else{
      const a=1-Math.exp(-12*Math.max(0,dt)),delta=Math.atan2(Math.sin(target.azimuth-this.azimuth),Math.cos(target.azimuth-this.azimuth));
      this.azimuth+=delta*a;this.polar+=(polar-this.polar)*a;this.distance+=(distance-this.distance)*a;
    }
    return this;
  }
}
