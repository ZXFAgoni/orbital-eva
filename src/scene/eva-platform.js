import * as T from '../../vendor/three/three.module.js';
import {capsuleCollider,boxCollider} from '../physics/collision.js';
import {detailMaterial} from './station-finish.js';

/** Static station-mounted handhold, fitted to the calibrated suit's existing glove pose. */
export function createEVAPlatform(scene){
  const group=new T.Group();group.name='Station EVA observation handhold';scene.add(group);
  const metal=detailMaterial(new T.MeshStandardMaterial(),'alloy'),gold=new T.MeshStandardMaterial({color:0xd8a752,metalness:.72,roughness:.27}),dark=new T.MeshStandardMaterial({color:0x182634,metalness:.7,roughness:.42});
  let colliders=[],armed=false,configured=false;const spawn=new T.Vector3();
  function add(geometry,material){const mesh=new T.Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;}
  function rod(a,b,r,material=metal){const d=b.clone().sub(a),mesh=add(new T.CylinderGeometry(r,r,d.length(),20),material);mesh.position.copy(a).lerp(b,.5);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());colliders.push(capsuleCollider(a,b,r,'EVA observation rail'));return mesh;}
  function configure(bodyPosition,bodyRotation,stationAnchor,profile){
    for(const child of [...group.children]){child.geometry.dispose();group.remove(child);}colliders=[];spawn.copy(bodyPosition);armed=false;configured=true;
    const grip=new T.Vector3(...(profile?.grip||[0,-.27,.30])),half=profile?.grip?.[3]||.80;
    const railY=profile?.grip ? -.12 : grip.y,railZ=profile?.grip ? .283 : grip.z;
    const world=p=>p.clone().applyQuaternion(bodyRotation).add(bodyPosition);
    const a=world(new T.Vector3(-half,railY,railZ)),b=world(new T.Vector3(half,railY,railZ));rod(a,b,.018,gold);
    if(profile?.grip)for(const x of [-.3295,.3942])rod(world(new T.Vector3(x,railY,railZ)),world(new T.Vector3(x,.061,.284)),.011,gold);
    for(const side of [-1,1]){
      const tip=world(new T.Vector3(side*half,railY,railZ)),knee=world(new T.Vector3(side*half,-1.18,.22));
      const mount=stationAnchor.clone().add(new T.Vector3(side*.94,-.55,.16));rod(tip,knee,.027);rod(knee,mount,.036);rod(tip,mount,.018);
      const foot=add(new T.BoxGeometry(.25,.18,.12),dark);foot.position.copy(mount);
      for(const shift of [-.04,0,.04]){const ring=add(new T.TorusGeometry(.019,.0015,6,20),dark);ring.position.copy(world(new T.Vector3(side*.38+shift,railY,railZ)));ring.quaternion.copy(bodyRotation).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2));}
    }
    const deckCenter=world(new T.Vector3(0,-1.29,-.10)),deck=add(new T.BoxGeometry(1.6,.06,1.05),metal);deck.position.copy(deckCenter);deck.quaternion.copy(bodyRotation);
    colliders.push(boxCollider(deckCenter,new T.Vector3(.80,.03,.525),bodyRotation,'EVA observation footrest'));
    group.updateMatrixWorld(true);return {grip:grip.clone().setX(profile?.grip?grip.x:-.63),railA:a,railB:b};
  }
  return {group,configure,get configured(){return configured;},get colliders(){return armed?colliders:[];},get allColliders(){return colliders;},armAfterLeaving(position){if(configured&&position.distanceTo(spawn)>2.2)armed=true;},disarm(){armed=false;}};
}
