import * as THREE from '../../vendor/three/three.module.js';
export class EVABody {
  constructor(){this.mass=120;this.thrust=18;this.position=new THREE.Vector3();this.velocity=new THREE.Vector3();this.rotation=new THREE.Quaternion();this.angularVelocity=new THREE.Vector3();this.lastForce=new THREE.Vector3();this.fuel=100;this.reset();}
  reset(){this.position.set(0,0,0);this.velocity.set(.018,.008,0);this.rotation.setFromEuler(new THREE.Euler(0,-.2,0));this.angularVelocity.set(0,0,0);this.lastForce.set(0,0,0);this.fuel=100;}
  step(dt,input={}){
    const v=new THREE.Vector3(input.x||0,input.y||0,input.z||0);
    if(v.lengthSq()>1)v.normalize();
    v.applyQuaternion(this.rotation).multiplyScalar(this.thrust*(input.boost?3:1));
    if(input.brake&&this.velocity.lengthSq()>.00001){v.add(this.velocity.clone().normalize().multiplyScalar(-this.thrust*3));}
    if(this.fuel<=0)v.set(0,0,0);
    // Do not let a discrete braking impulse reverse a nearly stopped body.
    if(input.brake&&v.length()*dt/this.mass>this.velocity.length()&&!(input.x||input.y||input.z))v.copy(this.velocity).multiplyScalar(-this.mass/dt);
    this.lastForce.copy(v);this.velocity.addScaledVector(v,dt/this.mass);this.position.addScaledVector(this.velocity,dt);
    const torque=new THREE.Vector3(input.pitch||0,input.yaw||0,input.roll||0).multiplyScalar(this.fuel>0?(this.angularThrust??.22):0);
    this.angularVelocity.addScaledVector(torque,dt);
    if(input.brake)this.angularVelocity.multiplyScalar(Math.exp(-3*dt));
    if(input.stabilize&&torque.lengthSq()===0&&this.fuel>0){const before=this.angularVelocity.length();this.angularVelocity.multiplyScalar(Math.exp(-(input.angularDamping??2.2)*dt));if(this.angularVelocity.length()<.0001)this.angularVelocity.set(0,0,0);this.fuel=Math.max(0,this.fuel+(this.angularVelocity.length()-before)*.004);}
    this.angularVelocity.clampLength(0,this.maxAngularSpeed??.65);
    const speed=this.angularVelocity.length();
    if(speed>1e-8)this.rotation.multiply(new THREE.Quaternion().setFromAxisAngle(this.angularVelocity.clone().normalize(),speed*dt)).normalize();
    this.fuel=Math.max(0,this.fuel-v.length()*dt*.0009-torque.length()*dt*.006);
  }
}
export class XPBDTether {
  endpoint(){return this.body.position.clone().add((this.body.tetherOffset||new THREE.Vector3()).clone().applyQuaternion(this.body.rotation));}
  constructor(anchor,body,count=32,length=18){
    this.anchor=anchor.clone();this.body=body;this.count=count;this.length=length;this.compliance=1e-6;this.enabled=true;this.attached=true;this.detachedAt=-1;this.tension=0;
    this.points=Array.from({length:count+1},()=>new THREE.Vector3());this.previous=this.points.map(p=>p.clone());this.lambdas=new Float64Array(count);this.reset();
  }
  reset(){
    this.attached=true;this.detachedAt=-1;
    // Fit the initial arc inside the available length, so startup creates no artificial impulse.
    const end=this.endpoint(),distance=this.anchor.distanceTo(end),target=distance+Math.max(0,this.length-distance)*.65;
    let lo=0,hi=this.length*.5;
    const arc=amplitude=>{let total=0,last=this.anchor.clone();for(let i=1;i<=this.count;i++){const t=i/this.count,p=new THREE.Vector3().lerpVectors(this.anchor,end,t).add(new THREE.Vector3(Math.sin(t*Math.PI)*amplitude*.35,Math.sin(t*Math.PI)*amplitude,Math.sin(t*2*Math.PI)*amplitude*.12));total+=last.distanceTo(p);last=p;}return total;};
    for(let j=0;j<24;j++){const m=(lo+hi)*.5;if(arc(m)>target)hi=m;else lo=m;}
    const path=[],distances=[0];
    for(let i=0;i<=256;i++){const t=i/256,p=new THREE.Vector3().lerpVectors(this.anchor,end,t).add(new THREE.Vector3(Math.sin(t*Math.PI)*lo*.35,Math.sin(t*Math.PI)*lo,Math.sin(t*2*Math.PI)*lo*.12));path.push(p);if(i)distances.push(distances[i-1]+p.distanceTo(path[i-1]));}
    let cursor=1;
    for(let i=0;i<=this.count;i++){const along=distances[256]*i/this.count;while(cursor<256&&distances[cursor]<along)cursor++;const t=(along-distances[cursor-1])/(distances[cursor]-distances[cursor-1]);this.points[i].lerpVectors(path[cursor-1],path[cursor],t);this.previous[i].copy(this.points[i]);}
    this.tension=0;
  }
  detach(velocity=new THREE.Vector3(),time=-1){
    if(!this.attached)return false;this.attached=false;this.detachedAt=time;this.tension=0;
    // The old attached endpoint has no Verlet history: seed it explicitly.
    this.previous[this.count].copy(this.points[this.count]).addScaledVector(velocity,-1/120);this.lambdas.fill(0);return true;
  }
  step(dt){
    if(!this.enabled){this.tension=0;return;}
    const n=this.count,oldBody=this.body.position.clone(),rest=this.length/n,alpha=this.compliance/(dt*dt);
    this.points[0].copy(this.anchor);const offset=this.endpoint().sub(this.body.position);if(this.attached)this.points[n].copy(this.body.position).add(offset);
    for(let i=1;i<(this.attached?n:n+1);i++){
      const p=this.points[i],prev=this.previous[i],v=p.clone().sub(prev).multiplyScalar(.9995);prev.copy(p);p.add(v);
    }
    this.lambdas.fill(0);
    for(let iteration=0;iteration<18;iteration++){
      for(let k=0;k<n;k++){
        // Alternate sweeps so corrections propagate from both endpoints.
        const i=iteration%2?k:n-1-k;
        const a=this.points[i],b=this.points[i+1],d=b.clone().sub(a),dist=d.length();
        if(dist<1e-9)continue;
        const C=dist-rest;
        // Rope is a unilateral inequality: it may bend/slacken, never push the astronaut.
        const wA=i===0?0:12,wB=i+1===n&&this.attached?1/this.body.mass:12;
        const dl=(-C-alpha*this.lambdas[i])/(wA+wB+alpha);
        const lambda=Math.min(0,this.lambdas[i]+dl),delta=lambda-this.lambdas[i];this.lambdas[i]=lambda;
        d.multiplyScalar(1/dist);a.addScaledVector(d,-delta*wA);b.addScaledVector(d,delta*wB);
      }
    }
    if(this.attached){this.body.position.copy(this.points[n]).sub(offset);this.body.velocity.add(this.body.position.clone().sub(oldBody).multiplyScalar(1/dt));}
    this.tension=this.attached?Math.max(0,-this.lambdas[n-1]/(dt*dt)):0;
  }
  maxStretch(){let max=0;for(let i=0;i<this.count;i++)max=Math.max(max,this.points[i].distanceTo(this.points[i+1])-this.length/this.count);return max;}
}
