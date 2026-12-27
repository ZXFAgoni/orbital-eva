import * as T from '../../vendor/three/three.module.js';
const prepared=new WeakMap();

/** Temporarily put down the EMU's controller boxes for its handrail shot.
 * Connected components retain original glove surfaces and texture coordinates.
 */
function prepare(root,localRoot){
  root.updateWorldMatrix(true,true);const inverse=localRoot.matrixWorld.clone().invert(),parts=[];
  root.traverse(mesh=>{
    if(!mesh.isMesh||!/(emusuit5_lambert2SG|EMU:emusuit21_lambert2SG|EMU:emusuit21_blinn2SG)$/.test(mesh.material?.name||''))return;
    const original=mesh.geometry,p=original.attributes.position,index=original.index,n=p.count,parent=Int32Array.from({length:n},(_,i)=>i),keys=new Map(),positions=[],v=new T.Vector3();
    const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;},join=(a,b)=>parent[find(a)]=find(b);
    for(let i=0;i<n;i++){v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);positions.push(v.clone());const key=v.toArray().map(x=>Math.round(x*1e5)).join(',');if(keys.has(key))join(i,keys.get(key));else keys.set(key,i);}
    for(let i=0;i<index.count;i+=3){join(index.getX(i),index.getX(i+1));join(index.getX(i),index.getX(i+2));}
    const boxes=new Map();for(let i=0;i<n;i++){const id=find(i);if(!boxes.has(id))boxes.set(id,new T.Box3());boxes.get(id).expandByPoint(positions[i]);}
    const removed=new Set(),gloves=new Map();for(const [id,box] of boxes){const center=box.getCenter(v),size=box.getSize(new T.Vector3());
      const controller=Math.abs(center.x)>.25&&box.min.y<-.04&&box.max.y<.22&&box.min.z>.22&&box.max.z>.50;
      const bracket=Math.abs(center.x)>.25&&box.min.y>-.01&&box.max.y<.35&&size.x<.10&&box.min.z<-.15&&box.max.z>.27;
      const stick=mesh.material.name==='EMU:emusuit21_blinn2SG'&&Math.abs(center.x)>.25&&size.x<.035&&box.min.y>.04&&box.max.y<.20&&box.min.z>.27&&box.max.z<.37;
      if(controller||bracket||stick)removed.add(id);
      if(Math.abs(center.x)>.25&&box.min.y>.07&&box.max.y<.32&&box.min.z>.12&&box.max.z>.40&&size.x>.15&&size.x<.30)gloves.set(id,center.x<0?1:2);
    }
    const gloveAttribute=new Float32Array(n);for(let i=0;i<n;i++)gloveAttribute[i]=gloves.get(find(i))||0;original.setAttribute('evaGlove',new T.BufferAttribute(gloveAttribute,1));
    if(!removed.size)return;
    const keep=[];for(let i=0;i<index.count;i+=3)if(!removed.has(find(index.getX(i))))keep.push(index.getX(i),index.getX(i+1),index.getX(i+2));
    const held=original.clone();held.setIndex(keep);parts.push({mesh,original,held});
  });return parts;
}
export function setOpeningHands(visual,active){
  for(const root of visual.children){
    if(active&&!prepared.has(root))prepared.set(root,prepare(root,visual.parent));
    for(const part of prepared.get(root)||[])part.mesh.geometry=active?part.held:part.original;
  }
}
