import * as T from '../../vendor/three/three.module.js';
import {boxCollider} from '../physics/collision.js';
import {detailMaterial} from './station-finish.js';
import {cartridgeMotion,smooth} from './arm-ik.js';
import {moduleStates} from '../director/showcase.js';

/** Small station-mounted task hardware; the targets are safe body-root poses outside it. */
export function createMissionKit(scene){
  const group=new T.Group();group.name='EVA power service bay and return handhold';scene.add(group);
  const alloy=detailMaterial(new T.MeshPhysicalMaterial({anisotropy:.25}),'alloy'),dark=new T.MeshStandardMaterial({color:0x11232f,metalness:.55,roughness:.58}),gold=new T.MeshStandardMaterial({color:0x987c47,metalness:.78,roughness:.49});
  alloy.color.set(0x8896a4);alloy.metalness=.56;alloy.roughness=.62;
  const statusLight=new T.MeshStandardMaterial({color:0x55cde2,emissive:0x55cde2,emissiveIntensity:1.3,roughness:.35});
  const repair=new T.Vector3(),home=new T.Vector3(),cartridges=[],indicators=[],highlights=[],moduleMaterials=[];let colliders=[],panel,hatch,homeRing,handles,handleMounts,panelBorder,hatchBorder,states=moduleStates(0,'idle');const hardwarePose=new T.Object3D();
  function mesh(geometry,material,position){const m=new T.Mesh(geometry,material);m.position.copy(position);m.castShadow=m.receiveShadow=true;group.add(m);return m;}
  function configure(anchor){
    group.traverse(child=>{if(child.geometry)child.geometry.dispose();});for(const child of [...group.children]){child.dispose?.();group.remove(child);}for(const m of moduleMaterials)m.dispose();moduleMaterials.length=0;colliders=[];cartridges.length=indicators.length=highlights.length=0;group.position.copy(anchor);
    const board=new T.Vector3(4.2,.85,1.5),port=new T.Vector3(-2.1,.7,1.2);
    panel=mesh(new T.BoxGeometry(1.16,.76,.18),alloy,board);colliders.push(boxCollider(board.clone().add(anchor),new T.Vector3(.58,.38,.09),new T.Quaternion(),'EVA service power module'));
    const outlineMaterial=new T.LineBasicMaterial({color:0x78e6d0,toneMapped:false});moduleMaterials.push(outlineMaterial);panelBorder=new T.LineSegments(new T.EdgesGeometry(panel.geometry),outlineMaterial);panelBorder.scale.setScalar(1.015);panelBorder.visible=false;panel.add(panelBorder);
    mesh(new T.BoxGeometry(.94,.54,.04),dark,board.clone().add(new T.Vector3(0,0,.11)));
    for(let i=0;i<4;i++){
      const material=gold.clone(),led=statusLight.clone();moduleMaterials.push(material,led);const cartridge=mesh(new T.BoxGeometry(.16,.32,.06),material,board.clone().add(new T.Vector3(-.33+i*.22,0,.16)));cartridges.push(cartridge);indicators.push(mesh(new T.BoxGeometry(.1,.025,.012),led,board.clone().add(new T.Vector3(-.33+i*.22,.23,.15))));
      const outlineMaterial=new T.LineBasicMaterial({color:0xffcc85,transparent:true,opacity:.8,toneMapped:false});moduleMaterials.push(outlineMaterial);const outline=new T.LineSegments(new T.EdgesGeometry(cartridge.geometry),outlineMaterial);outline.scale.setScalar(1.018);outline.visible=false;cartridge.add(outline);highlights.push(outline);
    }
    handles=new T.InstancedMesh(new T.CylinderGeometry(.012,.012,.12,14),dark,4);handleMounts=new T.InstancedMesh(new T.BoxGeometry(.025,.025,.13),dark,8);
    for(const m of [handles,handleMounts]){m.castShadow=m.receiveShadow=true;m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(m);}moveHardware(0);
    for(const x of [-.48,.48])mesh(new T.TorusGeometry(.055,.012,8,20),gold,board.clone().add(new T.Vector3(x,-.25,.15)));
    const mount=mesh(new T.BoxGeometry(4.4,.10,.10),alloy,new T.Vector3(2.1,.2,1.15));mount.rotation.z=.1;
    mesh(new T.BoxGeometry(.10,.10,3.2),alloy,new T.Vector3(0,.2,-.4));
    mesh(new T.BoxGeometry(.10,.65,.10),alloy,board.clone().add(new T.Vector3(0,-.62,-.14)));
    hatch=mesh(new T.CylinderGeometry(.59,.59,.14,48),alloy,port.clone().add(new T.Vector3(0,0,-.03)));hatch.rotation.x=Math.PI/2;hatchBorder=new T.LineSegments(new T.EdgesGeometry(hatch.geometry,20),outlineMaterial);hatchBorder.scale.setScalar(1.015);hatchBorder.visible=false;hatch.add(hatchBorder);
    homeRing=mesh(new T.TorusGeometry(.65,.045,12,56),gold,port);mesh(new T.BoxGeometry(2.15,.09,.09),alloy,new T.Vector3(-1.05,.15,.8));
    mesh(new T.TorusGeometry(.49,.025,8,48),dark,port.clone().add(new T.Vector3(0,0,.06)));
    for(const sign of [-1,1])mesh(new T.BoxGeometry(.09,.38,.09),gold,port.clone().add(new T.Vector3(sign*.39,0,.20)));
    colliders.push(boxCollider(port.clone().add(anchor),new T.Vector3(.65,.65,.1),new T.Quaternion(),'EVA return airlock hatch'));
    repair.copy(anchor).add(new T.Vector3(4.2,.30,2.30));home.copy(anchor).add(new T.Vector3(-2.1,.14,1.92));group.updateMatrixWorld(true);
    return {repair,home,repairAim:board.clone().add(anchor),homeAim:port.clone().add(anchor)};
  }
  function moveHardware(progress){for(let i=0;i<4;i++){const x=4.2-.33+i*.22,z=cartridgeMotion(progress,i);hardwarePose.position.set(x,.85,1.82+z);hardwarePose.updateMatrix();handles.setMatrixAt(i,hardwarePose.matrix);for(let j=0;j<2;j++){hardwarePose.position.set(x,.85+(j?-.05:.05),1.755+z);hardwarePose.updateMatrix();handleMounts.setMatrixAt(i*2+j,hardwarePose.matrix);}}handles.instanceMatrix.needsUpdate=handleMounts.instanceMatrix.needsUpdate=true;}
  function update(status,time){const returning=['return','complete'].includes(status.stage);statusLight.color.setHex(status.repairProgress>=1?0x58deb0:0x55cde2);statusLight.emissive.copy(statusLight.color);statusLight.emissiveIntensity=status.interacting?1.35:.8;
    panelBorder.visible=!!status.reachable&&!returning;hatchBorder.visible=!!status.reachable&&status.stage==='return';
    states=moduleStates(status.repairProgress,status.stage);
    for(let i=0;i<cartridges.length;i++){
      const current=states[i],active=current==='active',done=current==='done';cartridges[i].position.z=1.66+cartridgeMotion(status.repairProgress,i);highlights[i].visible=active;highlights[i].material.opacity=.65+.15*Math.sin(time*3);
      cartridges[i].material.emissive.setHex(active?0xd09c50:0);cartridges[i].material.emissiveIntensity=active?.08:0;
      const led=indicators[i].material;led.color.setHex(done?0x58deb0:active?0xffc57c:0x427584);led.emissive.copy(led.color);led.emissiveIntensity=done?.85:active?1.1:.18;
    }
    moveHardware(status.repairProgress);
    panel.visible=homeRing.visible=true;homeRing.material=returning?statusLight:gold;}
  function handTargets(stage,progress){
    const dock=['return','complete'].includes(stage),targets=dock?[new T.Vector3(-2.1+.39,.7,1.40),new T.Vector3(-2.1-.39,.7,1.40)]:[new T.Vector3(4.2+.425,.60,1.65),new T.Vector3(4.2-.425,.60,1.65)];
    if(!dock){const index=Math.min(3,Math.floor(progress*4)),phase=T.MathUtils.clamp(progress*4-index,0,1),hand=index<2?1:0,reach=smooth(0,.18,phase)*(1-smooth(.82,1,phase)),work=new T.Vector3(4.2-.33+index*.22,.85,1.82+cartridgeMotion(progress,index));targets[hand].lerp(work,reach);}
    return targets.map(p=>p.add(group.position));
  }
  return {group,configure,repair,home,update,handTargets,interactionObjects:stage=>stage==='return'?[hatch,homeRing,...group.children.filter(m=>m.isMesh&&m.geometry.type==='BoxGeometry'&&Math.abs(m.position.x+2.1)<.5)]:[panel,...cartridges,handles],get handles(){return handles;},get moduleStatus(){return [...states];},get indicators(){return indicators;},get highlights(){return highlights;},get colliders(){return colliders;}};
}

