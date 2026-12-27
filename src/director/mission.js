import * as T from '../../vendor/three/three.module.js';
import {RELEASE_TIME} from '../physics/flight-control.js';

export const MISSION_STATE_WIDTH=13;
export const REPAIR_SECONDS=4.8;
export const MISSION_STAGES=['idle','approach','warning','storm','return','complete'];
const labels={idle:'轨道维修',approach:'更换外部电源模块',warning:'维修完成 · 碎片接近',storm:'冲击来袭 · 稳住姿态',return:'失去系绳 · 返回气闸',complete:'气闸锁定 · EVA 完成'};

/** Fixed-step mission state. All mutable values participate in the flight replay. */
export class EVAMission {
  constructor(){this.repair=new T.Vector3();this.home=new T.Vector3();this.repairAim=new T.Vector3(0,.8,0);this.homeAim=new T.Vector3(0,.8,0);this.reset();}
  configure(repair,home,repairAim=repair.clone().add(new T.Vector3(0,.8,0)),homeAim=home.clone().add(new T.Vector3(0,.8,0))){this.repair.copy(repair);this.home.copy(home);this.repairAim.copy(repairAim);this.homeAim.copy(homeAim);this.reset();}
  reset(){this.stage='idle';this.elapsed=0;this.phaseTime=0;this.repairProgress=0;this.dockProgress=0;this.duration=0;this.assisted=false;this.interacting=false;this.poseBlend=0;this.engaged=false;this.contactReady=false;this.workGoal=0;this.panelHeld=false;}
  canReach(position,velocity){return ['idle','approach','return'].includes(this.stage)&&position.distanceTo(this.target)<=2.05&&position.z>=this.target.z-.10&&velocity.length()<=1.2;}
  interactOnce(position,velocity){
    if(this.workGoal>0){this.cancelInteraction();return false;}
    if(!this.canReach(position,velocity))return false;
    if(this.stage==='idle')this.start();
    this.workGoal=this.stage==='return'?1:Math.min(1,(Math.floor(this.repairProgress*4+1e-7)+1)/4);this.panelHeld=true;return true;
  }
  cancelInteraction(){this.workGoal=0;this.panelHeld=false;}
  start(){this.reset();this.stage='approach';}
  get active(){return !['idle','complete'].includes(this.stage);}
  get target(){return this.stage==='return'||this.stage==='complete'?this.home:this.repair;}
  get aimPoint(){return this.stage==='return'||this.stage==='complete'?this.homeAim:this.repairAim;}
  driveContact(body,dt,request,moving=false){
    if(dt<=0)return false;
    if(moving)this.cancelInteraction();
    if(this.stage==='complete'){this.engaged=true;this.contactReady=true;this.poseBlend=1;return false;}
    const status=this.status(body.position,body.velocity,new T.Vector3(0,0,1).applyQuaternion(body.rotation));
    const allowed=['approach','return'].includes(this.stage)&&request&&!moving&&(this.engaged||status.ready||this.panelHeld&&this.canReach(body.position,body.velocity));
    this.engaged=allowed;this.contactReady=false;this.poseBlend=T.MathUtils.damp(this.poseBlend,allowed?1:0,7,dt);if(this.poseBlend<.0001)this.poseBlend=0;
    if(!allowed)return false;
    const delta=this.target.clone().sub(body.position),limit=(this.stage==='return'?.55:.74)*dt;delta.clampLength(0,limit);body.position.add(delta);body.velocity.copy(delta).multiplyScalar(1/dt);body.angularVelocity.set(0,0,0);body.lastForce.set(0,0,0);
    const z=this.aimPoint.clone().sub(this.target);z.y=0;if(z.lengthSq()<1e-8)z.set(0,0,1).applyQuaternion(body.rotation).setY(0);if(z.lengthSq()<1e-8)z.set(0,0,1);z.normalize();const x=new T.Vector3(0,1,0).cross(z).normalize(),y=z.clone().cross(x),orientation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z)),angle=body.rotation.angleTo(orientation);
    if(angle>1e-8)body.rotation.slerp(orientation,Math.min(1,dt*.65/angle)).normalize();
    this.contactReady=body.position.distanceTo(this.target)<.055&&body.rotation.angleTo(orientation)<.06&&this.poseBlend>.98;
    if(body.position.distanceTo(this.target)<.002)body.velocity.set(0,0,0);
    return true;
  }
  secure(body,dt){
    if(this.stage!=='complete'||dt<=0)return;
    const a=1-Math.exp(-5*dt);body.position.lerp(this.home,a);body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);body.lastForce.set(0,0,0);
  }
  step(dt,{position,velocity,forward,interact=false,tetherAttached=true,contactReady=true}={}){
    if(!this.active||dt<=0)return null;
    this.elapsed+=dt;this.phaseTime+=dt;this.interacting=false;
    if(this.stage==='approach'){
      const distance=this.repair.distanceTo(position),direction=this.repairAim.clone().sub(position).sub(new T.Vector3(0,.8,0));
      const aligned=direction.lengthSq()<.0025||forward.dot(direction.normalize())>.55;
      const ready=distance<=1.45&&velocity.length()<=.8&&aligned;
      this.interacting=ready&&interact;
      if(this.interacting&&contactReady)this.repairProgress=Math.min(this.workGoal||1,this.repairProgress+dt/REPAIR_SECONDS);
      if(this.workGoal>0&&this.repairProgress>=this.workGoal-1e-9){this.repairProgress=this.workGoal;this.workGoal=0;}
      if(this.repairProgress>=1){this.cancelInteraction();this.stage='warning';this.phaseTime=0;return 'repaired';}
    }else if(this.stage==='warning'&&this.phaseTime>=2.2){this.stage='storm';this.phaseTime=0;return 'storm';}
    else if(this.stage==='storm'&&this.phaseTime+1e-8>=RELEASE_TIME&&!tetherAttached){this.stage='return';this.phaseTime=0;return 'return';}
    else if(this.stage==='return'){
      const distance=this.home.distanceTo(position),direction=this.homeAim.clone().sub(position).sub(new T.Vector3(0,.8,0));
      this.interacting=interact&&distance<=1.5&&velocity.length()<=.65&&(direction.lengthSq()<.0025||forward.dot(direction.normalize())>.45);
      if(this.interacting&&contactReady)this.dockProgress=Math.min(1,this.dockProgress+dt/1.8);
      if(this.dockProgress>=1){this.workGoal=0;this.stage='complete';this.duration=this.elapsed;this.interacting=false;return 'complete';}
    }
    return null;
  }
  status(position,velocity,forward){
    const distance=position.distanceTo(this.target),delta=this.aimPoint.clone().sub(position).sub(new T.Vector3(0,.8,0)),alignment=delta.lengthSq()<.0025?1:forward.dot(delta.normalize());
    const dock=this.stage==='return',limit=dock?1.5:1.45,speedLimit=dock?.65:.8;
    const ready=distance<=limit&&velocity.length()<=speedLimit&&alignment>(dock?.45:.55);
    return {stage:this.stage,active:this.active,title:labels[this.stage],elapsed:this.elapsed,phaseTime:this.phaseTime,distance,speed:velocity.length(),ready,reachable:this.canReach(position,velocity),workGoal:this.workGoal,panelHeld:this.panelHeld,interacting:this.interacting,engaged:this.engaged,contactReady:this.contactReady,poseBlend:this.poseBlend,progress:dock?this.dockProgress:this.repairProgress,repairProgress:this.repairProgress,dockProgress:this.dockProgress,duration:this.duration,assisted:this.assisted,target:this.target.toArray()};
  }
  write(out){out.set([MISSION_STAGES.indexOf(this.stage),this.elapsed,this.phaseTime,this.repairProgress,this.dockProgress,this.duration,+this.assisted,+this.interacting,this.poseBlend,+this.engaged,+this.contactReady,this.workGoal,+this.panelHeld]);}
  read(data){this.stage=MISSION_STAGES[data[0]]||'idle';this.elapsed=data[1];this.phaseTime=data[2];this.repairProgress=data[3];this.dockProgress=data[4];this.duration=data[5];this.assisted=!!data[6];this.interacting=!!data[7];this.poseBlend=data[8];this.engaged=!!data[9];this.contactReady=!!data[10];this.workGoal=data[11]||0;this.panelHeld=!!data[12];}
}
