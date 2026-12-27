import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import * as T from '../vendor/three/three.module.js';
const require=createRequire(import.meta.url),module={exports:{}};
new Function('module','exports','require','__dirname',readFileSync(new URL('../vendor/addons/libs/draco/gltf/draco_decoder.js',import.meta.url),'utf8'))(module,module.exports,require,new URL('../vendor/addons/libs/draco/gltf/',import.meta.url).pathname);
const draco=await module.exports();
export function readGLB(path){const bytes=readFileSync(path),length=bytes.readUInt32LE(12),json=JSON.parse(bytes.subarray(20,20+length).toString());return {bytes,json,bin:bytes.subarray(28+length)};}
export function decodePrimitives(path){
  const {json,bin}=readGLB(path),result=[];
  function visit(index,parent){
    const node=json.nodes[index],m=node.matrix?new T.Matrix4().fromArray(node.matrix):new T.Matrix4().compose(new T.Vector3(...(node.translation||[0,0,0])),new T.Quaternion(...(node.rotation||[0,0,0,1])),new T.Vector3(...(node.scale||[1,1,1])));
    m.premultiply(parent);
    if(node.mesh!==undefined)for(const [primitiveIndex,p] of json.meshes[node.mesh].primitives.entries()){
      const spec=p.extensions.KHR_draco_mesh_compression,view=json.bufferViews[spec.bufferView],data=bin.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength);
      const decoder=new draco.Decoder(),buffer=new draco.DecoderBuffer(),mesh=new draco.Mesh();buffer.Init(new Int8Array(data),data.length);const status=decoder.DecodeBufferToMesh(buffer,mesh);if(!status.ok())throw new Error(status.error_msg());
      const positions=new Float32Array(mesh.num_points()*3),indices=new Uint32Array(mesh.num_faces()*3),values=new draco.DracoFloat32Array(),face=new draco.DracoInt32Array();
      const attribute=decoder.GetAttributeByUniqueId(mesh,spec.attributes.POSITION);decoder.GetAttributeFloatForAllPoints(mesh,attribute,values);
      for(let i=0;i<positions.length;i++)positions[i]=values.GetValue(i);
      for(let i=0;i<mesh.num_faces();i++){decoder.GetFaceFromMesh(mesh,i,face);for(let k=0;k<3;k++)indices[i*3+k]=face.GetValue(k);}
      for(const o of [values,face,mesh,buffer,decoder])draco.destroy(o);
      result.push({node:node.name,primitive:primitiveIndex,material:json.materials[p.material],positions,indices,matrix:m.clone()});
    }
    for(const child of node.children||[])visit(child,m);
  }
  for(const node of json.scenes[json.scene||0].nodes)visit(node,new T.Matrix4());return {json,primitives:result};
}
export function boundsOf(positions,matrix){const box=new T.Box3(),point=new T.Vector3();for(let i=0;i<positions.length;i+=3)box.expandByPoint(point.fromArray(positions,i).applyMatrix4(matrix));return box;}
