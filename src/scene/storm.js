import * as T from '../../vendor/three/three.module.js';
import {boxCollider} from '../physics/collision.js';
import {detailMaterial} from './station-finish.js';
import {IMPACT_TIME,NEAR_MISSES,randomSequence,makeFragments,fragmentPose,eventPhase,impactPulse,shockEnvelope} from '../director/storm-state.js';
const particleVertex=/* glsl */`
attribute vec3 aOrigin,aVelocity;attribute float aBirth,aLife,aSeed;
uniform float uAge,uKind;varying vec2 vUv;varying float vAlpha,vSeed;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){
  float t=uAge-aBirth,life=t/aLife;vSeed=aSeed;vUv=uv;vAlpha=step(0.,t)*step(t,aLife);
  vec3 p=aOrigin+aVelocity*t;
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  if(uKind<1.5){
    vec3 along=normalize(aVelocity);vec3 side=normalize(cross(cameraPosition-p,along));
    float width=uKind<.5?.009:.0035;float length=uKind<.5?1.2+aSeed*1.8:.035+.11*aSeed;
    p+=side*position.x*width+along*position.y*length;
    if(uKind>.5)vAlpha*=pow(max(0.,1.-life),1.7);
  }else{
    float size=.09+t*(.23+.15*aSeed);p+=(right*position.x+up*position.y)*size;
    vAlpha*=smoothstep(0.,.12,life)*pow(max(0.,1.-life),1.5)*.22;
  }
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  #include <logdepthbuf_vertex>
}`;
const particleFragment=/* glsl */`
uniform float uKind;varying vec2 vUv;varying float vAlpha,vSeed;
#include <common>
#include <logdepthbuf_pars_fragment>
void main(){
  vec2 p=vUv*2.-1.;float radial=length(p);
  float a=uKind>1.5?pow(max(0.,1.-radial),2.):exp(-p.x*p.x*12.)*(1.-abs(p.y));
  a*=vAlpha;if(a<.002)discard;
  vec3 color=uKind<.5?mix(vec3(.6,1.4,2.5),vec3(3.,1.7,.5),vSeed):uKind<1.5?mix(vec3(5.,.6,.035),vec3(8.,4.,.8),vSeed):vec3(.8,.91,1.);
  gl_FragColor=vec4(color,a);
  #include <logdepthbuf_fragment>
}`;
function particles(records,kind){
  const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));g.setIndex([0,1,2,0,2,3]);
  for(const [attribute,key,width] of [['aOrigin','origin',3],['aVelocity','velocity',3],['aBirth','birth',1],['aLife','life',1],['aSeed','seed',1]])g.setAttribute(attribute,new T.InstancedBufferAttribute(new Float32Array(records.flatMap(r=>width===3?r[key].toArray():[r[key]])),width));
  g.instanceCount=records.length;
  const uniforms={uAge:{value:-100},uKind:{value:kind}},material=new T.ShaderMaterial({uniforms,vertexShader:particleVertex,fragmentShader:particleFragment,transparent:true,depthWrite:false,blending:kind>1.5?T.NormalBlending:T.AdditiveBlending,side:T.DoubleSide});
  const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;mesh.renderOrder=kind>1.5?3:4;return {mesh,uniforms,count:records.length};
}
export function createStorm(scene,station,body){
  const root=new T.Group();root.name='EVA service wing / reversible disaster';scene.add(root);
  const attachment=new T.Group();root.add(attachment);
  const solar=detailMaterial(new T.MeshStandardMaterial(),'solar'),alloy=detailMaterial(new T.MeshStandardMaterial(),'alloy'),gold=detailMaterial(new T.MeshStandardMaterial(),'foil');
  const intact=new T.Group();attachment.add(intact);
  const panel=new T.Mesh(new T.BoxGeometry(5.4,2.76,.035),solar);panel.castShadow=panel.receiveShadow=true;intact.add(panel);
  for(const y of [-1.42,1.42]){const beam=new T.Mesh(new T.BoxGeometry(5.65,.07,.10),gold);beam.position.y=y;intact.add(beam);}
  for(const x of [-2.8,2.8]){const beam=new T.Mesh(new T.BoxGeometry(.07,2.9,.10),alloy);beam.position.x=x;intact.add(beam);}
  const boom=new T.Mesh(new T.CylinderGeometry(.08,.08,3.1,12),alloy);boom.rotation.z=Math.PI/2;boom.position.set(-4.15,-.65,-.18);attachment.add(boom);
  const shards=new T.InstancedMesh(new T.BoxGeometry(1,1,1),solar,60),beams=new T.InstancedMesh(new T.BoxGeometry(1,1,1),gold,4);
  shards.instanceMatrix.setUsage(T.DynamicDrawUsage);beams.instanceMatrix.setUsage(T.DynamicDrawUsage);shards.castShadow=shards.receiveShadow=beams.castShadow=beams.receiveShadow=true;shards.frustumCulled=beams.frustumCulled=false;attachment.add(shards,beams);
  const fragmentData=makeFragments(),center=new T.Vector3(),orientation=new T.Quaternion().setFromEuler(new T.Euler(-.1,-.23,.1)),m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),v=new T.Vector3();
  let batches=[],active=false,age=-1,collider,startTime=0,near=[new T.Vector3(),new T.Vector3()];
  const arcMaterial=new T.MeshBasicMaterial({color:new T.Color(3,7,14),transparent:true,blending:T.AdditiveBlending,depthWrite:false});
  const arc=new T.Group();root.add(arc);const random=randomSequence(86);
  for(let i=0;i<9;i++){const points=[new T.Vector3()];for(let j=1;j<=9;j++)points.push(new T.Vector3((random()-.5)*.8,(random()-.5)*.5,j*.07));const wire=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),22,.006,4,false),arcMaterial);arc.add(wire);}
  const flash=new T.PointLight(0xaed9ff,0,15,2);root.add(flash);
  const alarm=new T.PointLight(0xff2415,0,4,2);root.add(alarm);
  const alarmBulb=new T.Mesh(new T.SphereGeometry(.055,10,8),new T.MeshStandardMaterial({color:0xff3020,emissive:0xff1100,emissiveIntensity:0}));root.add(alarmBulb);
  function clearParticles(){for(const b of batches){root.remove(b.mesh);b.mesh.geometry.dispose();b.mesh.material.dispose();}batches=[];}
  function buildParticles(){clearParticles();const random=randomSequence(22109),incoming=[],sparks=[],gas=[],direction=new T.Vector3(.18,.06,1).normalize();
    for(let i=0;i<1300;i++){const birth=1.7+random()*5.5,velocity=direction.clone().multiplyScalar(90+random()*170),target=center.clone().add(new T.Vector3((random()-.5)*70,(random()-.5)*35,(random()-.5)*40));incoming.push({origin:target.addScaledVector(velocity,-.65),velocity,birth,life:1.3,seed:random()});}
    for(let i=0;i<2;i++){const velocity=new T.Vector3(i?-.32:.23,i?-.04:.03,1).normalize().multiplyScalar(160);const target=near[i];incoming.push({origin:target.clone().addScaledVector(velocity,-.65),velocity,birth:NEAR_MISSES[i]-.65,life:1.3,seed:.04});}
    // Targeted projectile reaches the panel exactly at IMPACT_TIME.
    const velocity=direction.clone().multiplyScalar(210);incoming.push({origin:center.clone().addScaledVector(velocity,-.8),velocity,birth:IMPACT_TIME-.8,life:1.1,seed:.8});
    for(let i=0;i<3300;i++){const dir=new T.Vector3(random()-.5,random()-.5,.2+random()).normalize();sparks.push({origin:center.clone().add(new T.Vector3((random()-.5)*.5,(random()-.5)*.3,.1)),velocity:dir.multiplyScalar(1+random()*12),birth:IMPACT_TIME+random()*.45,life:.4+random()*2.5,seed:random()});}
    for(let i=0;i<650;i++)gas.push({origin:center.clone().add(new T.Vector3((random()-.5)*.15,-.85,0)),velocity:new T.Vector3((random()-.5)*.35,.65+random()*1.7,.4+random()*.4),birth:IMPACT_TIME+random()*7,life:1.5+random()*2.5,seed:random()});
    batches=[particles(incoming,0),particles(sparks,1),particles(gas,2)];batches.forEach(b=>root.add(b.mesh));
  }
  function configure(){station.group.updateWorldMatrix(true,true);const port=new T.Vector3(...(station.profile?.port||[0,.4,2.5])).applyMatrix4(station.group.matrixWorld);
    center.copy(port).add(new T.Vector3(3.25,1.1,-.3));attachment.position.copy(center);attachment.quaternion.copy(orientation);arc.position.copy(center);flash.position.copy(center).add(new T.Vector3(0,0,.8));alarm.position.copy(port).add(new T.Vector3(1.05,.55,.3));alarmBulb.position.copy(alarm.position);
    collider=boxCollider(center.clone(),new T.Vector3(2.84,1.48,.11),orientation,'service solar wing');
    const head=body.position.clone().add(new T.Vector3(0,.8,0));near=[head.clone().add(new T.Vector3(.34,.07,0)),head.clone().add(new T.Vector3(-.36,-.06,.05))];buildParticles();update(-1);
  }
  function update(time){age=active?time-startTime:-1;const broken=age>=IMPACT_TIME;intact.visible=!broken;shards.visible=beams.visible=broken;
    if(broken){for(let i=0;i<fragmentData.length;i++){const f=fragmentData[i];fragmentPose(f,age-IMPACT_TIME,p,q);m.compose(p,q,f.size);(i<60?shards:beams).setMatrixAt(i<60?i:i-60,m);}shards.instanceMatrix.needsUpdate=beams.instanceMatrix.needsUpdate=true;}
    batches.forEach(b=>{b.mesh.visible=active;b.uniforms.uAge.value=age;});const power=impactPulse(age);flash.intensity=power*180;arc.visible=active&&age>=IMPACT_TIME&&age<IMPACT_TIME+1.6;arcMaterial.opacity=Math.min(1,power*.8+(arc.visible?.025*Math.abs(Math.sin(age*55)):0));arc.children.forEach((wire,i)=>wire.visible=i%3===Math.floor(age*13)%3&&Math.sin(age*53+i*7)>-.2);
    alarm.intensity=active&&age<12?((Math.sin(age*30)>0)?5:.1):0;alarmBulb.material.emissiveIntensity=alarm.intensity;
  }
  configure();return {root,center,configure,
    trigger(time){active=true;startTime=time;configure();update(time);},reset(){active=false;startTime=0;update(-1);},update,
    get active(){return active;},get age(){return age;},get startTime(){return startTime;},get collider(){return active&&age>=IMPACT_TIME?null:collider;},
    get shock(){return shockEnvelope(age);},get flash(){return impactPulse(age);},get broken(){return age>=IMPACT_TIME;},
    status:()=>({active,age,phase:eventPhase(age),fragments:age>=IMPACT_TIME?64:0,gpuParticles:batches.reduce((n,b)=>n+b.count,0),impactTime:IMPACT_TIME}),
    kick(previous,next){const before=previous-startTime,after=next-startTime;if(!active)return false;
      for(const t of [...NEAR_MISSES,IMPACT_TIME])if(before<t&&after>=t){const hit=t===IMPACT_TIME;body.velocity.add(new T.Vector3(hit?-.12:.012,hit?-.04:.004,hit?.08:0));body.angularVelocity.add(new T.Vector3(hit?.09:.015,hit?-.06:.006,.01));return true;}return false;
    },
    fragmentWorld(index,time){const pose=fragmentPose(fragmentData[index],time-IMPACT_TIME);return pose.position.applyQuaternion(orientation).add(center);}
  };
}
