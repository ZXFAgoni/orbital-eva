import * as T from '../../vendor/three/three.module.js';

export const ARM_RESTS={
  nasa:[{side:-1,shoulder:[-.30,.52,-.015],elbow:[-.48,.19,.015],wrist:[-.395,.27,.155],grip:[-.3295,.119,.318]},{side:1,shoulder:[.30,.52,-.015],elbow:[.52,.18,.015],wrist:[.455,.27,.155],grip:[.3942,.119,.318]}],
  procedural:[{side:-1,shoulder:[-.44,.45,0],elbow:[-.62,.02,.06],wrist:[-.63,-.27,.26],grip:[-.63,-.27,.38]},{side:1,shoulder:[.44,.45,0],elbow:[.62,.02,.06],wrist:[.63,-.27,.26],grip:[.63,-.27,.38]}],
};
export const smooth=(a,b,x)=>{const t=T.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function solveArm(rest,target){
  const s=new T.Vector3(...rest.shoulder),e0=new T.Vector3(...rest.elbow),w0=new T.Vector3(...rest.wrist),upper=e0.clone().sub(s),lower=w0.clone().sub(e0),l1=upper.length(),l2=lower.length();
  const direction=target.clone().sub(s),wanted=direction.length();if(wanted<1e-8)direction.copy(w0).sub(s);direction.normalize();
  const distance=T.MathUtils.clamp(wanted,Math.abs(l1-l2)+.004,l1+l2-.006),pole=upper.clone().addScaledVector(direction,-upper.dot(direction));
  if(pole.lengthSq()<1e-8)pole.set(rest.side,-.6,-.2).addScaledVector(direction,-new T.Vector3(rest.side,-.6,-.2).dot(direction));pole.normalize();
  const cos=T.MathUtils.clamp((l1*l1+distance*distance-l2*l2)/(2*l1*distance),-1,1),elbow=s.clone().addScaledVector(direction,l1*cos).addScaledVector(pole,l1*Math.sqrt(1-cos*cos)),wrist=s.clone().addScaledVector(direction,distance);
  const upperRotation=new T.Quaternion().setFromUnitVectors(upper.clone().normalize(),elbow.clone().sub(s).normalize()),lowerRotation=new T.Quaternion().setFromUnitVectors(lower.clone().normalize(),wrist.clone().sub(elbow).normalize());
  return {shoulder:s,elbow,wrist,upperRotation,lowerRotation,error:wrist.distanceTo(target),lengths:[l1,l2]};
}
export function armWeights(p,rest,kind,rigid=false){
  const x=Math.abs(p.x),hand=smooth(.14,.25,x)*smooth(.20,.29,p.z)*(1-smooth(.22,.34,p.y));
  let amount=kind==='procedural'?(rigid?1:0):Math.max(smooth(.25,.39,x),hand);
  if(kind==='nasa'&&p.y<.36&&p.z>.10&&x>.25)amount=1;
  if(kind==='nasa')amount*=smooth(-.18,-.02,p.y)*(1-smooth(.60,.70,p.y))*smooth(-.25,-.12,p.z);
  if(amount<1e-5)return [1,0,0,0];
  const s=new T.Vector3(...rest.shoulder),e=new T.Vector3(...rest.elbow),w=new T.Vector3(...rest.wrist),upper=e.clone().sub(s),lower=w.clone().sub(e),t=p.clone().sub(e).dot(lower)/lower.lengthSq();
  // The rest forearm folds back toward the shoulder. A single projection onto
  // that bone also classifies the upper sleeve as wrist, stretching it on lift.
  const u=T.MathUtils.clamp(p.clone().sub(s).dot(upper)/upper.lengthSq(),0,1),v=T.MathUtils.clamp(t,0,1);
  const upperDistance=p.distanceTo(s.addScaledVector(upper,u)),lowerDistance=p.distanceTo(e.addScaledVector(lower,v));
  const elbow=smooth(-.045,.045,upperDistance-lowerDistance),wrist=smooth(.70,1.02,t);
  return [1-amount,amount*(1-elbow),amount*elbow*(1-wrist),amount*elbow*wrist];
}
export function cartridgeMotion(progress,index){const phase=T.MathUtils.clamp(progress*4-index,0,1);return Math.sin(Math.PI*smooth(.18,.82,phase))*.10;}
