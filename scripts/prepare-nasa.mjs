import {readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readGLB,decodePrimitives,boundsOf} from './nasa-geometry.mjs';
import * as T from '../vendor/three/three.module.js';
mkdirSync('tmp/nasa-original',{recursive:true});
const manifest={license:'NASA Public Domain (US); NASA identifiers subject to NASA usage guidelines',models:{}};
for(const name of ['emu','iss']){
  const output=`public/assets/nasa/${name}.glb`,original=`tmp/nasa-original/${name}.glb`;
  if(!existsSync(original))copyFileSync(output,original);
  const {bytes,json,bin}=readGLB(original),decoded=decodePrimitives(original),box=new T.Box3();
  for(const p of decoded.primitives)box.union(boundsOf(p.positions,p.matrix));
  const originalTriangles=decoded.primitives.reduce((s,p)=>s+p.indices.length/3,0);
  if(name==='emu'){
    // Legacy export contains coincident patch layers and four extremely tessellated LED lenses.
    // Our calibrated physical lamp rig replaces those lenses; the real visor is primitive 13.
    const removed=new Set([3,8,17,18,23,24]);
    json.meshes[0].primitives=json.meshes[0].primitives.filter((p,i)=>!removed.has(i));
    for(const m of json.materials){if(m.extensions){delete m.extensions.KHR_materials_transmission;delete m.extensions.KHR_materials_ior;delete m.extensions.KHR_materials_specular;}}
    json.extensionsUsed=json.extensionsUsed.filter(x=>!['KHR_materials_transmission','KHR_materials_ior','KHR_materials_specular'].includes(x));
  }else{
    // Seven detached modelling helpers at Y≈41 are not part of the ISS assembly.
    for(const node of json.nodes)if(node.children)node.children=node.children.filter(i=>json.nodes[i].name.startsWith('polySurfa'));
  }
  // Compact the binary chunk without re-quantising any geometry or re-encoding images.
  const views=new Set();
  for(const mesh of json.meshes)for(const p of mesh.primitives)if(p.extensions?.KHR_draco_mesh_compression)views.add(p.extensions.KHR_draco_mesh_compression.bufferView);
  for(const image of json.images||[])if(image.bufferView!==undefined)views.add(image.bufferView);
  for(const accessor of json.accessors||[])if(accessor.bufferView!==undefined)views.add(accessor.bufferView);
  const chunks=[],remap=new Map();let offset=0;
  for(const index of [...views].sort((a,b)=>a-b)){const v=json.bufferViews[index],data=bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength),padded=Buffer.alloc(Math.ceil(data.length/4)*4);data.copy(padded);remap.set(index,{index:chunks.length,view:{...v,byteOffset:offset}});chunks.push(padded);offset+=padded.length;}
  const nextViews=[...remap.values()].map(x=>x.view);
  for(const mesh of json.meshes)for(const p of mesh.primitives){const d=p.extensions?.KHR_draco_mesh_compression;if(d)d.bufferView=remap.get(d.bufferView).index;}
  for(const image of json.images||[])if(image.bufferView!==undefined)image.bufferView=remap.get(image.bufferView).index;
  for(const accessor of json.accessors||[])if(accessor.bufferView!==undefined)accessor.bufferView=remap.get(accessor.bufferView).index;
  json.bufferViews=nextViews;json.buffers=[{byteLength:offset}];
  json.asset.generator=(json.asset.generator||'NASA')+'; Orbital EVA offline lossless buffer compaction';
  let text=Buffer.from(JSON.stringify(json));text=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);
  const binary=Buffer.concat(chunks),result=Buffer.alloc(12+8+text.length+8+binary.length);
  result.writeUInt32LE(0x46546c67,0);result.writeUInt32LE(2,4);result.writeUInt32LE(result.length,8);result.writeUInt32LE(text.length,12);result.writeUInt32LE(0x4e4f534a,16);text.copy(result,20);
  result.writeUInt32LE(binary.length,20+text.length);result.writeUInt32LE(0x004e4942,24+text.length);binary.copy(result,28+text.length);writeFileSync(output,result);
  const source=name==='emu'?'Extravehicular Mobility Unit':'International Space Station (ISS) (B)';
  manifest.models[name]={sourcePage:`https://science.nasa.gov/3d-resources/${name==='emu'?'extravehicular-mobility-unit':'international-space-station-iss-b'}/`,sourceURL:'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/'+['3D Models',source,source+'.glb'].map(encodeURIComponent).join('/'),credit:name==='emu'?'NASA / Michael D. Carbajal':'NASA',originalBytes:bytes.length,bytes:result.length,originalTriangles,originalBounds:{min:box.min.toArray(),max:box.max.toArray(),size:box.getSize(new T.Vector3()).toArray()},originalSHA256:createHash('sha256').update(bytes).digest('hex'),sha256:createHash('sha256').update(result).digest('hex'),draco:true};
}
writeFileSync('public/assets/nasa/manifest.json',JSON.stringify(manifest,null,2));console.log(JSON.stringify(manifest,null,2));
