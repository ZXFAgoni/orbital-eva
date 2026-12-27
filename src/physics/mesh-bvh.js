import * as T from '../../vendor/three/three.module.js';
/** Static triangle BVH: actual NASA hull/array triangles, with sphere and ray queries. */
export function meshCollider(root,leafSize=12){
  root.updateWorldMatrix(true,true);const values=[],point=new T.Vector3();
  root.traverse(mesh=>{if(!mesh.isMesh||mesh.userData.noCollision)return;const g=mesh.geometry,p=g.attributes.position,index=g.index,count=index?index.count:p.count;
    for(let i=0;i<count;i++){point.fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld);values.push(point.x,point.y,point.z);}
  });
  const triangles=new Float32Array(values),count=triangles.length/9,ids=Uint32Array.from({length:count},(_,i)=>i),centers=new Float32Array(count*3),nodes=[];
  for(let i=0;i<count;i++)for(let a=0;a<3;a++)centers[i*3+a]=(triangles[i*9+a]+triangles[i*9+3+a]+triangles[i*9+6+a])/3;
  let leaves=0;
  function build(start,end){
    const box=new T.Box3();for(let i=start;i<end;i++){const k=ids[i]*9;for(let v=0;v<3;v++)box.expandByPoint(point.fromArray(triangles,k+v*3));}
    const node={box,start,count:end-start,left:-1,right:-1},id=nodes.push(node)-1;
    if(end-start<=leafSize){leaves++;return id;}
    const size=box.getSize(new T.Vector3()),axis=size.x>size.y?(size.x>size.z?0:2):(size.y>size.z?1:2);
    ids.subarray(start,end).sort((a,b)=>centers[a*3+axis]-centers[b*3+axis]);
    const mid=(start+end)>>>1;node.left=build(start,mid);node.right=build(mid,end);return id;
  }
  if(!count)throw new Error('NASA collision geometry contains no triangles');build(0,count);
  const tri=new T.Triangle(),closest=new T.Vector3(),normal=new T.Vector3(),ray=new T.Ray(),rayHit=new T.Vector3();
  function readTriangle(id){const k=id*9;tri.a.fromArray(triangles,k);tri.b.fromArray(triangles,k+3);tri.c.fromArray(triangles,k+6);}
  return {kind:'mesh',name:'NASA ISS triangle surface',bounds:nodes[0].box,triangles:count,leaves,nodes:nodes.length,
    contactSphere(center,radius){let deepest=null;const stack=[0];
      while(stack.length){const node=nodes[stack.pop()];if(node.box.distanceToPoint(center)>radius)continue;
        if(node.left>=0){stack.push(node.left,node.right);continue;}
        for(let i=node.start;i<node.start+node.count;i++){readTriangle(ids[i]);tri.closestPointToPoint(center,closest);normal.copy(center).sub(closest);const d=normal.length();if(d>=radius)continue;
          if(!deepest||radius-d>deepest.depth){if(d>1e-8)normal.multiplyScalar(1/d);else tri.getNormal(normal);deepest={normal:normal.clone(),point:closest.clone(),depth:radius-d,collider:'NASA triangle'};}
        }
      }return deepest;
    },
    raycast(origin,direction,maxDistance=Infinity){ray.set(origin,direction);let hit=null,best=maxDistance;const stack=[0];
      while(stack.length){const node=nodes[stack.pop()];if(!ray.intersectBox(node.box,rayHit)||!node.box.containsPoint(origin)&&rayHit.distanceTo(origin)>best)continue;
        if(node.left>=0){stack.push(node.left,node.right);continue;}
        for(let i=node.start;i<node.start+node.count;i++){readTriangle(ids[i]);if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,rayHit)){const d=origin.distanceTo(rayHit);if(d<best){best=d;hit={distance:d,point:rayHit.clone(),normal:tri.getNormal(new T.Vector3())};}}}
      }return hit;
    }};
}
