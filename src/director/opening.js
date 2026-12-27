import * as T from '../../vendor/three/three.module.js';

export const OPENING_DURATION=7.2;
const ease=t=>{t=T.MathUtils.clamp(t,0,1);return t*t*t*(t*(t*6-15)+10);};

/** A camera track in suit-local metres; its final sample is the real helmet camera. */
export function openingFrame(time,profile={},aspect=16/9){
  const head=new T.Vector3(...(profile.head||[0,.96,.2])),eye=new T.Vector3(...(profile.eye||[0,.97,.37]));
  const t=T.MathUtils.clamp(time/OPENING_DURATION,0,1),move=ease((t-.10)/.90),wide=Math.max(1,Math.min(1.35,1.15/aspect));
  const points=[
    head.clone().add(new T.Vector3(1.65,.28,.52)),
    head.clone().add(new T.Vector3(1.48,.23,.56)),
    head.clone().add(new T.Vector3(1.12,.19,.52)),
    head.clone().add(new T.Vector3(.72,.15,.43)),
    head.clone().add(new T.Vector3(.38,.08,.31)),
    eye,
  ];
  const curve=new T.CatmullRomCurve3(points,false,'centripetal'),position=curve.getPoint(move);
  position.sub(head).multiplyScalar(T.MathUtils.lerp(wide,1,ease((t-.42)/.28))).add(head);
  const focus=head.clone().add(new T.Vector3(-.06,-.33,.62)),first=points[0].clone().sub(head).multiplyScalar(wide).add(head),matrix=new T.Matrix4().lookAt(first,focus,new T.Vector3(0,1,0));
  const closeRotation=new T.Quaternion().setFromRotationMatrix(matrix),helmetRotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI);
  const rotation=closeRotation.slerp(helmetRotation,ease((t-.10)/.90));
  return {position,rotation,fov:T.MathUtils.lerp(58,76,ease((t-.24)/.76)),progress:t,hideSuit:t>.88,helmetOpacity:ease((t-.86)/.14),phase:t<.30?'grip':t<.72?'reveal':'helmet'};
}

export class OpeningShot {
  constructor(){this.active=false;this.elapsed=0;this.delay=0;this.duration=OPENING_DURATION;}
  start(delay=0){this.active=true;this.elapsed=0;this.delay=delay;}
  tick(dt){
    if(!this.active)return false;
    dt=Math.max(0,dt);const consumed=Math.min(this.delay,dt);this.delay-=consumed;dt-=consumed;
    this.elapsed=Math.min(this.duration,this.elapsed+dt);return this.elapsed>=this.duration;
  }
  finish(){this.active=false;this.delay=0;}
}

/** Sway around one fixed glove contact rather than moving a hand through its rail. */
export function anchoredOpeningPose(position,rotation,grip,time){
  const swing=new T.Quaternion().setFromEuler(new T.Euler(.009*Math.sin(time*.85),.006*Math.sin(time*.61),.008*Math.sin(time*.76)));
  const orientation=rotation.clone().multiply(swing),anchor=grip.clone().applyQuaternion(rotation).add(position);
  return {position:anchor.clone().sub(grip.clone().applyQuaternion(orientation)),rotation:orientation,anchor};
}
