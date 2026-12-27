import { Vector2 } from 'three';
// Screen-space optical ghosts in linear HDR; solar visibility is ray-tested in world space.
export const lensShader={
  uniforms:{tDiffuse:{value:null},uSunScreen:{value:new Vector2(.5,.5)},uVisibility:{value:0},uAspect:{value:1},uWarmth:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:/* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 uSunScreen;
    uniform float uVisibility,uAspect,uWarmth;
    varying vec2 vUv;
    void main(){
      vec3 color=texture2D(tDiffuse,vUv).rgb;
      vec2 p=(vUv-uSunScreen)*vec2(uAspect,1.0);
      float r=length(p);
      vec3 solarColor=mix(vec3(1.0,.94,.79),vec3(1.0,.37,.085),uWarmth);
      vec3 flare=solarColor*(18.0*exp(-r*r/0.000013)+.7*exp(-r*33.0));
      flare+=solarColor*(exp(-r*13.0)*.19+exp(-r*58.0)*.55)*uWarmth;
      flare+=vec3(1.0,.23,.045)*exp(-pow((r-.09)*23.0,2.0))*.035*uWarmth;
      flare+=vec3(1.0,.65,.32)*exp(-abs(p.y)*600.0)*exp(-abs(p.x)*9.0)*.6;
      vec2 axis=vec2(.5)-uSunScreen;
      for(int i=0;i<3;i++){
        float f=float(i);
        vec2 center=uSunScreen+axis*(1.3+f*.55);
        float d=length((vUv-center)*vec2(uAspect,1.0));
        float radius=.017+f*.012;
        float ring=exp(-pow((d-radius)*350.0,2.0));
        flare+=vec3(.14,.3,.38)*ring*.16/(1.0+f);
      }
      gl_FragColor=vec4(color+flare*uVisibility,1.0);
    }`
};
