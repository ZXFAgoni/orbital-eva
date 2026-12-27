import * as T from 'three';
/** Data contract: providers produce render-local positions in metres (+Y up) at simulation seconds.
 * A future TLE adapter must propagate UTC/ECI, convert to local ENU, then inject here.
 * Data providers do not own renderer, camera, physics or UI. */
export class OrbitalDataLayer extends EventTarget {
  constructor(scene){super();this.group=new T.Group();this.group.name='External orbital data';scene.add(this.group);this.group.visible=false;this.provider=null;this.records=[];this.markers=new Map();}
  setProvider(provider){if(!provider||typeof provider.sample!=='function')throw new TypeError('Provider requires sample(seconds)');this.provider=provider;}
  setEnabled(value){this.group.visible=Boolean(value);this.dispatchEvent(new CustomEvent('visibility',{detail:this.group.visible}));}
  update(seconds){
    if(!this.provider||!this.group.visible)return;
    let records;
    try{records=this.provider.sample(seconds);}catch(error){this.dispatchEvent(new CustomEvent('provider-error',{detail:error}));return;}
    if(!Array.isArray(records))return;
    this.records=records.filter(r=>typeof r.id==='string'&&Array.isArray(r.position)&&r.position.length===3&&r.position.every(Number.isFinite));
    const ids=new Set(this.records.map(r=>r.id));
    for(const [id,m] of this.markers)if(!ids.has(id)){this.group.remove(m);m.geometry.dispose();m.material.dispose();this.markers.delete(id);}
    for(const r of this.records){let marker=this.markers.get(r.id);if(!marker){marker=new T.Mesh(new T.OctahedronGeometry(.5),new T.MeshBasicMaterial({color:0xe5b586,wireframe:true}));this.group.add(marker);this.markers.set(r.id,marker);}marker.position.fromArray(r.position);}
    this.dispatchEvent(new CustomEvent('sample',{detail:this.records}));
  }
}
export const syntheticProvider={name:'Local synthetic data',sample(seconds){return [{id:'DEMO-A',label:'本地标记 A',position:[30*Math.cos(seconds*.008),9,-40+Math.sin(seconds*.008)*6],risk:.12},{id:'DEMO-B',label:'本地标记 B',position:[-25,12+Math.sin(seconds*.02)*4,-32],risk:.28}];}};
