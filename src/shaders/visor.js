export const visorVertex=/* glsl */`
varying vec3 vP,vN;
varying vec2 vUv;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){
  vUv=uv;vP=(modelViewMatrix*vec4(position,1.0)).xyz;
  vN=normalize(normalMatrix*normal);
  gl_Position=projectionMatrix*vec4(vP,1.0);
  #include <logdepthbuf_vertex>
}`;
export const visorFragment=/* glsl */`
varying vec3 vP,vN;
varying vec2 vUv;
uniform samplerCube uEnvironment;
uniform vec3 uSun;
uniform float uSunIntensity;
#include <common>
#include <logdepthbuf_pars_fragment>
void main(){
  vec3 n=normalize(inverseTransformDirection(vN,viewMatrix));
  vec3 v=normalize(inverseTransformDirection(normalize(-vP),viewMatrix));
  float footprint=max(fwidth(vUv.x),fwidth(vUv.y));
  float detail=1.0-smoothstep(.0005,.004,footprint);
  float scratch=sin(vUv.x*1900.0+sin(vUv.y*43.0)*3.0)*sin(vUv.y*1700.0);
  vec3 tangent=normalize(cross(n,abs(n.y)<.95?vec3(0,1,0):vec3(1,0,0)));
  n=normalize(n+tangent*scratch*.0025*detail);
  vec3 r=reflect(-v,n),F0=vec3(.95,.73,.32);
  vec3 F=F0+(1.0-F0)*pow(1.0-max(dot(n,v),0.0),5.0);
  vec3 reflected=textureCube(uEnvironment,r).rgb;
  float sun=pow(max(dot(r,uSun),0.0),650.0)*uSunIntensity;
  gl_FragColor=vec4(reflected*F*1.16+sun*vec3(3.0,2.3,1.2),1.0);
  #include <logdepthbuf_fragment>
}`;
