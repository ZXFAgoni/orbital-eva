import * as T from '../../vendor/three/three.module.js';
import {lightEnabled} from './lighting-state.js';
export function createPracticalLights(astronaut,station,profiles={}){
  const helmetRig=new T.Group();helmetRig.name='Persistent helmet LED rig';astronaut.add(helmetRig);
  const spotlights=[],lamps=[],fixtures=[];let lampOrigin=new T.Vector3(0,1.08,.3),lampDirection=new T.Vector3(0,-.027,1).normalize();
  for(const side of [-1,1]){
    const casing=new T.MeshStandardMaterial({color:0x172129,metalness:.7,roughness:.36});
    const housing=new T.Mesh(new T.CylinderGeometry(.046,.054,.072,20,1,true),casing);
    housing.name='Recessed LED housing';housing.position.set(side*.31,1.08,.235);housing.rotation.x=Math.PI/2;helmetRig.add(housing);
    const bezel=new T.Mesh(new T.RingGeometry(.027,.047,24),casing);bezel.position.set(side*.31,1.08,.273);helmetRig.add(bezel);
    const bulb=new T.Mesh(new T.CircleGeometry(.024,20),new T.MeshStandardMaterial({color:0xddefff,emissive:0xc6e2ff,emissiveIntensity:0}));bulb.position.set(side*.31,1.08,.265);helmetRig.add(bulb);lamps.push(bulb);
    const light=new T.SpotLight(0xe4efff,0,65,.29,.48,2);light.position.set(side*.31,1.08,.3);
    const target=new T.Object3D();target.position.set(side*.1,.65,16);helmetRig.add(target);light.target=target;
    // One shadowed LED provides geometric penumbrae; the other is a soft fill.
    light.castShadow=side===-1;light.shadow.mapSize.set(512,512);light.shadow.camera.near=.12;light.shadow.camera.far=65;light.shadow.normalBias=.015;light.shadow.bias=-.0001;
    light.shadow.camera.updateProjectionMatrix();
    helmetRig.add(light);spotlights.push(light);
    fixtures.push({housing,bezel,bulb,light,target});
  }
  const navigationRig=new T.Group();navigationRig.name='Persistent navigation lights';station.add(navigationRig);
  // A small, conditional diffuse bounce from the headlamp-lit upper hull.
  // Unlike Earthshine this fill exists only while a headlamp actually points at the hull patch.
  const bounce=new T.PointLight(0xd8e5f0,0,7,2);bounce.position.set(0,1.5,1);navigationRig.add(bounce);
  const lampWorld=new T.Vector3(),patchWorld=new T.Vector3(),forward=new T.Vector3();
  const beacons=[];
  for(const side of [-1,1]){
    const color=side<0?0xff2920:0x4dffb0;
    for(const p of [[side*17.8,2.9,-4],[side*1.45,.65,2.6]]){
      const material=new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:0,roughness:.25});
      const bulb=new T.Mesh(new T.SphereGeometry(.085,12,10),material);bulb.position.set(...p);navigationRig.add(bulb);
      let light=null;
      if(Math.abs(p[0])<2){light=new T.PointLight(color,0,2.6,2);light.position.copy(bulb.position);light.position.z+=.14;navigationRig.add(light);}
      beacons.push({side,bulb,light});
    }
  }
  let headOn=false,navOn=false;
  function configure({helmet,station:stationProfile}={}){
    if(helmet?.lampMounts?.length===2){const forward=new T.Vector3(...helmet.lampForward).normalize(),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),forward),scale=helmet.lampScale||1;
      lampOrigin.set(0,0,0);lampDirection.copy(forward);
      fixtures.forEach((f,i)=>{const mount=new T.Vector3(...helmet.lampMounts[i]);f.housing.position.copy(mount);f.housing.quaternion.copy(q).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2));f.housing.scale.setScalar(scale);
        f.bezel.position.copy(mount).addScaledVector(forward,.038*scale);f.bezel.quaternion.copy(q);f.bezel.scale.setScalar(scale);f.bulb.position.copy(mount).addScaledVector(forward,.030*scale);f.bulb.quaternion.copy(q);f.bulb.scale.setScalar(scale);
        f.light.position.copy(mount).addScaledVector(forward,.065*scale);f.target.position.copy(mount).addScaledVector(forward,16);lampOrigin.add(f.light.position);
      });lampOrigin.multiplyScalar(.5);
    }else{
      lampOrigin.set(0,1.08,.3);lampDirection.set(0,-.027,1).normalize();fixtures.forEach((f,i)=>{const side=i?1:-1;f.housing.position.set(side*.31,1.08,.235);f.housing.rotation.set(Math.PI/2,0,0);f.housing.scale.setScalar(1);f.bezel.position.set(side*.31,1.08,.273);f.bezel.quaternion.identity();f.bezel.scale.setScalar(1);f.bulb.position.set(side*.31,1.08,.265);f.bulb.quaternion.identity();f.bulb.scale.setScalar(1);f.light.position.set(side*.31,1.08,.3);f.target.position.set(side*.1,.65,16);});
    }
    for(const [i,b] of beacons.entries()){
      const side=i<2?-1:1,wing=i%2===0;
      b.bulb.position.fromArray(stationProfile?(wing?stationProfile.wingBeacons[side<0?0:1]:stationProfile.hullBeacons[side<0?0:1]):(wing?[side*17.8,2.9,-4]:[side*1.45,.65,2.6]));
      if(b.light){b.light.position.copy(b.bulb.position);b.light.position.z+=.14;}
    }
    bounce.position.fromArray(stationProfile?.bounce||[0,1.5,1]);
  }
  configure(profiles);
  return {helmetRig,navigationRig,spotlights,lamps,beacons,bounce,configure,
    update(time,night,headMode='auto',navMode='auto'){
      headOn=lightEnabled(headMode,night);navOn=lightEnabled(navMode,night);
      // Keep the light topology fixed: toggling visibility changes shader defines and
      // caused multi-second compilation stalls when crossing the terminator in flight.
      spotlights.forEach(light=>{light.intensity=headOn?240:0;light.visible=true;});
      lamps.forEach(lamp=>lamp.material.emissiveIntensity=headOn?2.3:0);
      astronaut.updateWorldMatrix(true,false);station.updateWorldMatrix(true,false);
      lampWorld.copy(lampOrigin).applyMatrix4(astronaut.matrixWorld);
      patchWorld.copy(bounce.position).applyMatrix4(station.matrixWorld).sub(lampWorld);
      const distance=patchWorld.length();
      forward.copy(lampDirection).transformDirection(astronaut.matrixWorld);
      const alignment=forward.dot(patchWorld.normalize());
      const facing=T.MathUtils.smoothstep(alignment,Math.cos(.29),Math.cos(.15));
      bounce.intensity=headOn?3.5*facing*Math.min(1,20/Math.max(1,distance*distance)):0;
      bounce.visible=true;
      beacons.forEach(({side,bulb,light})=>{
        const phase=((time+(side<0?0:.8))%2.4+2.4)%2.4;
        const flash=navOn&&(phase<.10||(phase>.22&&phase<.31));
        // A dim running light remains between the two bright strobe pulses.
        const power=navOn?(flash?1:.045):0;
        bulb.material.emissiveIntensity=power*6;if(light){light.intensity=power*5.5;light.visible=true;}
      });
    },status:()=>({headlights:headOn,navigation:navOn})};
}
