import * as T from '../../vendor/three/three.module.js';
import {constraintForce} from '../director/showcase.js';

/** Pooled, body-local debug geometry. The observer never modifies the solver. */
export function createAlgorithmObserver(scene){
  const group=new T.Group();group.name='Algorithm observation overlay';group.visible=false;scene.add(group);
  const position=new T.BufferAttribute(new Float32Array(240),3),color=new T.BufferAttribute(new Float32Array(240),3),geometry=new T.BufferGeometry();geometry.setAttribute('position',position);geometry.setAttribute('color',color);position.setUsage(T.DynamicDrawUsage);color.setUsage(T.DynamicDrawUsage);
  const lines=new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,depthTest:false,depthWrite:false,transparent:true,opacity:.95,toneMapped:false}));lines.renderOrder=2000;lines.frustumCulled=false;group.add(lines);
  const nodeGeometry=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(105),3)),nodes=new T.Points(nodeGeometry,new T.PointsMaterial({color:0xd1f9ef,size:5,sizeAttenuation:false,depthTest:false,depthWrite:false,toneMapped:false}));nodes.renderOrder=2001;nodes.frustumCulled=false;group.add(nodes);
  const bones=new T.InstancedMesh(new T.CylinderGeometry(.007,.007,1,6),new T.MeshBasicMaterial({depthTest:false,depthWrite:false,toneMapped:false,transparent:true,opacity:.95}),40),transform=new T.Object3D(),up=new T.Vector3(0,1,0);bones.frustumCulled=false;bones.renderOrder=2000;bones.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(bones);
  const stressMaterial=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});let originalMaterial=null,rope=null,last={mode:'off'};
  const blue=new T.Color(0x3f9bdd),red=new T.Color(0xff6659),yellow=new T.Color(0xffb34e),cyan=new T.Color(0x168eac),pink=new T.Color(0xff8db8),c=new T.Color();
  function restore(){if(rope&&originalMaterial)rope.material=originalMaterial;}
  function update(mode,{rig,sample,astronaut,tether,tetherMesh,dt=1/120}={}){
    restore();group.visible=false;bones.visible=false;lines.visible=true;last={mode};if(mode==='ik'&&rig){
      group.visible=true;bones.visible=true;lines.visible=false;group.position.copy(astronaut.group.position);group.quaternion.copy(astronaut.group.quaternion);const inverse=group.quaternion.clone().invert();let n=0,count=0,boneCount=0,error=0;
      function segment(a,b,tint){const direction=b.clone().sub(a),length=direction.length();if(length<1e-6)return;for(const v of [a,b]){position.setXYZ(n,v.x,v.y,v.z);color.setXYZ(n,tint.r,tint.g,tint.b);n++;}transform.position.copy(a).lerp(b,.5);transform.scale.set(1,length,1);transform.quaternion.setFromUnitVectors(up,direction.multiplyScalar(1/length));transform.updateMatrix();bones.setMatrixAt(boneCount,transform.matrix);bones.setColorAt(boneCount++,tint);}
      for(let i=0;i<2;i++){const result=rig.results[i],s=new T.Vector3(...rig.rest[i].shoulder),grip=sample.grips[i].clone().sub(group.position).applyQuaternion(inverse);segment(s,result.elbow,cyan);segment(result.elbow,result.wrist,cyan);segment(result.wrist,grip,cyan);
        for(const point of [s,result.elbow,result.wrist,grip]){nodeGeometry.attributes.position.setXYZ(count++,point.x,point.y,point.z);}
        const target=sample.targets?.[i];if(target){error=Math.max(error,sample.grips[i].distanceTo(target));const p=target.clone().sub(group.position).applyQuaternion(inverse);for(const axis of [new T.Vector3(.055,0,0),new T.Vector3(0,.055,0),new T.Vector3(0,0,.055)])segment(p.clone().sub(axis),p.clone().add(axis),yellow);segment(grip,p,pink);}
      }
      bones.count=boneCount;bones.instanceMatrix.needsUpdate=true;if(bones.instanceColor)bones.instanceColor.needsUpdate=true;geometry.setDrawRange(0,n);nodeGeometry.setDrawRange(0,count);position.needsUpdate=color.needsUpdate=nodeGeometry.attributes.position.needsUpdate=true;last={mode,available:true,error,solveError:sample.error,blend:sample.blend,targets:sample.targets?.length||0};
    }else if(mode==='ik')last={mode,available:false};
    else if(mode==='tension'){
      rope=tetherMesh;originalMaterial??=rope.material;const forces=Array.from(tether.lambdas,x=>constraintForce(x,dt)),peak=Math.max(0,...forces),range=Math.max(10,Math.ceil(peak/10)*10);
      last={mode,peak,range,endpoint:tether.tension,attached:tether.attached,enabled:tether.enabled,segments:tether.count,dt};
      if(!tether.enabled)return last;
      group.visible=true;group.position.copy(tether.anchor);group.quaternion.identity();let n=0;
      for(let i=0;i<tether.count;i++){const f=forces[i]/range;c.copy(blue).lerp(f<.5?yellow:red,f<.5?f*2:(f-.5)*2);if(f>=.5)c.copy(yellow).lerp(red,(f-.5)*2);for(const p of [tether.points[i],tether.points[i+1]]){const v=p.clone().sub(tether.anchor);position.setXYZ(n,v.x,v.y,v.z);color.setXYZ(n,c.r,c.g,c.b);n++;}}
      for(let i=0;i<tether.points.length;i++){const p=tether.points[i].clone().sub(tether.anchor);nodeGeometry.attributes.position.setXYZ(i,p.x,p.y,p.z);}geometry.setDrawRange(0,n);nodeGeometry.setDrawRange(0,tether.points.length);position.needsUpdate=color.needsUpdate=nodeGeometry.attributes.position.needsUpdate=true;
      const g=rope.geometry;if(!g.attributes.color)g.setAttribute('color',new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3).setUsage(T.DynamicDrawUsage));
      for(let i=0;i<=rope.segments;i++){const t=rope.curve.getUtoTmapping(i/rope.segments),index=Math.min(forces.length-1,Math.floor(t*forces.length)),f=forces[index]/range;c.copy(f<.5?blue:yellow).lerp(f<.5?yellow:red,f<.5?f*2:(f-.5)*2);for(let j=0;j<=rope.radial;j++)g.attributes.color.setXYZ(i*(rope.radial+1)+j,c.r,c.g,c.b);}g.attributes.color.needsUpdate=true;rope.material=stressMaterial;
    }
    return last;
  }
  return {group,update,restore,get status(){return last;}};
}
