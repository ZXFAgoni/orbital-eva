import * as T from 'three';
function randomGenerator(){let seed=82731;return()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};}
export function createStars(){
  const random=randomGenerator(),n=7000,positions=new Float32Array(n*3),colors=new Float32Array(n*3);
  for(let i=0;i<n;i++){const y=random()*2-1,a=random()*Math.PI*2,r=Math.sqrt(1-y*y);positions.set([r*Math.cos(a)*6e7,y*6e7,r*Math.sin(a)*6e7],i*3);const b=.18+Math.pow(random(),7)*1.8;colors.set([b*.8,b*.88,b],i*3);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3));g.setAttribute('color',new T.BufferAttribute(colors,3));
  const m=new T.PointsMaterial({size:1.2,sizeAttenuation:false,vertexColors:true,depthWrite:false,transparent:true,blending:T.AdditiveBlending});const points=new T.Points(g,m);points.frustumCulled=false;points.renderOrder=-2000;return points;
}
export function createDebris(){
  const random=randomGenerator(),n=40000,seeds=new Float32Array(n*3);
  for(let i=0;i<seeds.length;i++)seeds[i]=random();
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(seeds,3));
  const uniforms={uTime:{value:0}};
  const m=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float uTime;varying float vB;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main(){float a=position.x*6.283185+uTime*(.008+position.y*.006);float r=70.+position.y*380.;vec3 p=vec3(cos(a)*r,(position.z-.5)*120.-20.,sin(a)*r-100.);p.y+=sin(a*3.+position.z*6.)*8.;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(160./-mv.z,.6,2.4);vB=.14+position.z*.7;\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader:`varying float vB;\n#include <logdepthbuf_pars_fragment>\nvoid main(){float a=1.-smoothstep(.1,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(vec3(.5,.7,.87)*vB,a*.65);\n#include <logdepthbuf_fragment>\n}`});
  const points=new T.Points(g,m);points.frustumCulled=false;points.visible=false;return {points,uniforms,count:n};
}
export function createPlume(){
  const random=randomGenerator(),n=1500,seeds=new Float32Array(n*3);for(let i=0;i<seeds.length;i++)seeds[i]=random();
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(seeds,3));
  const uniforms={uTime:{value:0},uPower:{value:0},uDirection:{value:new T.Vector3(0,0,-1)},uOrigin:{value:new T.Vector3(0,.25,-.56)}};
  const m=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float uTime,uPower;uniform vec3 uDirection,uOrigin;varying float vAlpha;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main(){float age=fract(position.x+uTime*1.7);vec3 d=normalize(uDirection+vec3(.00001));vec3 side=normalize(cross(d,abs(d.y)>.9?vec3(1,0,0):vec3(0,1,0)));vec3 up=cross(side,d);float a=position.y*6.283185;float radius=age*.4*position.z;vec3 p=uOrigin+d*(age*2.5+.35)+(cos(a)*side+sin(a)*up)*radius;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(25./-mv.z,1.,7.);vAlpha=(1.-age)*(1.-age)*uPower*.24;\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader:`varying float vAlpha;\n#include <logdepthbuf_pars_fragment>\nvoid main(){float a=1.-smoothstep(.05,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(.65,.82,1.,a*vAlpha);\n#include <logdepthbuf_fragment>\n}`});
  const points=new T.Points(g,m);points.frustumCulled=false;return {points,uniforms};
}

