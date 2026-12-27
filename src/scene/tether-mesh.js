import * as T from '../../vendor/three/three.module.js';
/** Fixed topology TubeGeometry; update attributes in place instead of allocating a mesh per frame. */
export class TetherMesh extends T.Mesh{
  constructor(points,radius=.014,tubularSegments=96,radialSegments=8){
    const curve=new T.CatmullRomCurve3(points,false,'centripetal');
    const geometry=new T.TubeGeometry(curve,tubularSegments,radius,radialSegments,false);
    const material=new T.MeshStandardMaterial({color:0xcfc2a3,roughness:.62,metalness:.22});
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float braid=sin(vMapUv.x*1800.0+vMapUv.y*37.7)*sin(vMapUv.x*1800.0-vMapUv.y*37.7);
        roughnessFactor=clamp(roughnessFactor+braid*.09,.25,.95);`);
    };
    // Explicit UV varying via a tiny local map keeps the material compatible with standard shadow passes.
    const pixels=new Uint8Array([255,255,255,255]);const map=new T.DataTexture(pixels,1,1);map.needsUpdate=true;material.map=map;
    super(geometry,material);this.curve=curve;this.radius=radius;this.segments=tubularSegments;this.radial=radialSegments;
    this.castShadow=true;this.receiveShadow=true;this.frustumCulled=false;this.name='XPBD braided safety tether';
    geometry.attributes.position.setUsage(T.DynamicDrawUsage);geometry.attributes.normal.setUsage(T.DynamicDrawUsage);
  }
  update(){
    this.curve.updateArcLengths();const frames=this.curve.computeFrenetFrames(this.segments,false);
    const p=this.geometry.attributes.position,n=this.geometry.attributes.normal;
    for(let i=0;i<=this.segments;i++){
      const center=this.curve.getPointAt(i/this.segments),N=frames.normals[i],B=frames.binormals[i];
      for(let j=0;j<=this.radial;j++){
        const a=j/this.radial*Math.PI*2,c=-Math.cos(a),s=Math.sin(a),k=i*(this.radial+1)+j;
        const x=c*N.x+s*B.x,y=c*N.y+s*B.y,z=c*N.z+s*B.z;
        p.setXYZ(k,center.x+x*this.radius,center.y+y*this.radius,center.z+z*this.radius);n.setXYZ(k,x,y,z);
      }
    }
    p.needsUpdate=true;n.needsUpdate=true;
  }
}
