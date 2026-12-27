import * as T from '../../vendor/three/three.module.js';
export const IMPACT_TIME=5.2;
export const NEAR_MISSES=[3.25,4.15];
export function randomSequence(seed=70427){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
export function eventPhase(age){return age<0?'idle':age<2?'warning':age<IMPACT_TIME?'incoming':age<IMPACT_TIME+.7?'impact':'aftermath';}
export function impactPulse(age){const t=age-IMPACT_TIME;return t<0?0:Math.exp(-t*9)*(1+.25*Math.sin(t*125));}
export function shockEnvelope(age){let power=age>=IMPACT_TIME?Math.exp(-(age-IMPACT_TIME)*2.8):0;for(const t of NEAR_MISSES)if(age>=t)power+=.27*Math.exp(-(age-t)*9);return power;}
/** Tile fragments spin about principal axes: constant world angular momentum in zero gravity. */
export function makeFragments(){const random=randomSequence(),fragments=[];
  for(let i=0;i<64;i++){
    const panel=i<60,x=i%10,y=Math.floor(i/10),size=panel?new T.Vector3(.536,.456,.028):new T.Vector3(1.35,.065,.065);
    const origin=panel?new T.Vector3((x-4.5)*.54,(y-2.5)*.46,0):new T.Vector3((i-61.5)*1.35,-1.45,.04);
    const mass=panel?.35:.8,axis=[new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)][Math.floor(random()*3)],omega=(random()-.5)*7;
    const inertia=mass*(axis.x?(size.y**2+size.z**2):axis.y?(size.x**2+size.z**2):(size.x**2+size.y**2))/12;
    const velocity=new T.Vector3(origin.x*.48+(random()-.5)*1.1,origin.y*.6+(random()-.5)*1.2,1.4+random()*3.1);
    fragments.push({origin,size,mass,axis,omega,inertia,velocity,angularMomentum:axis.clone().multiplyScalar(inertia*omega)});
  }return fragments;
}
export function fragmentPose(fragment,seconds,position=new T.Vector3(),quaternion=new T.Quaternion()){
  position.copy(fragment.origin).addScaledVector(fragment.velocity,Math.max(0,seconds));quaternion.setFromAxisAngle(fragment.axis,fragment.omega*Math.max(0,seconds));return {position,quaternion};
}
