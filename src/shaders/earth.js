// Physical lengths in this shader are kilometres, avoiding loss of precision at Earth scale.
export const earthVertex = /* glsl */`
varying vec3 vWorld;
#include <common>
#include <logdepthbuf_pars_vertex>
void main(){
  vec4 world = modelMatrix * vec4(position,1.0);
  vWorld=world.xyz;
  gl_Position=projectionMatrix*viewMatrix*world;
  #include <logdepthbuf_vertex>
}`;
export const earthFragment = /* glsl */`
precision highp float;
varying vec3 vWorld;
uniform vec3 uCenter,uSun;
uniform mat3 uEarthRotation;
uniform sampler2D uDay,uNight,uSea,uWeather,uHeight,uRegion,uCloudMap;
uniform vec4 uRegionBounds;
uniform float uRegionEnabled,uObservedClouds;
uniform highp sampler3D uCloudNoise;
uniform vec2 uHeightTexel;
uniform float uTime,uCoverage,uAtmosphere,uClouds,uAurora,uJitter,uWeatherModel;
uniform int uSteps,uAuroraSteps,uObservation;
#include <logdepthbuf_pars_fragment>
const float R=6371.0, RA=6471.0, PI=3.14159265359;
const vec3 betaR=vec3(.005802,.013558,.033100);
const vec3 betaM=vec3(.003996);
const vec3 betaO=vec3(.000650,.001881,.000085);
float rayCone=0.0;
vec2 sphere(vec3 o,vec3 d,float radius){
  float b=dot(o,d),c=dot(o,o)-radius*radius,h=b*b-c;
  if(h<0.0)return vec2(1e8,-1e8);
  return -b+vec2(-sqrt(h),sqrt(h));
}
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float noise3(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){return noise3(p)*.55+noise3(p*2.03)*.27+noise3(p*4.09)*.12+noise3(p*8.17)*.06;}
float cloudLegacy(vec3 p){
  float h=length(p)-R;
  if(h<2.0||h>13.0)return 0.0;
  vec3 q=uEarthRotation*p*.026+vec3(uTime*.0009,0.0,0.0);
  float shape=fbm(q+2.5*vec3(noise3(q*.35),0.0,noise3(q*.3+4.0)));
  float profile=smoothstep(2.0,4.2,h)*(1.0-smoothstep(7.0,13.0,h));
  float d=smoothstep(.94-uCoverage,1.14-uCoverage,shape);
  return max(0.0,d-.22*noise3(q*10.0))*profile*.62;
}
vec2 uvOf(vec3 n){vec3 p=uEarthRotation*n;return vec2(atan(p.z,p.x)/(2.0*PI)+.5,asin(clamp(p.y,-1.0,1.0))/PI+.5);}
float cloudDensity(vec3 p){
  if(uWeatherModel<.5)return cloudLegacy(p);
  float h=length(p)-R;if(h<1.2||h>13.0)return 0.0;
  vec2 uv=uvOf(normalize(p));
  vec3 weather=texture2D(uWeather,uv).rgb;
  float observed=texture2D(uCloudMap,uv+vec2(uTime*.0000002,0.0)).r;
  float macro=mix((weather.r-.15)*2.1,(pow(observed,.72)-.025)*1.3,uObservedClouds);
  float coverage=clamp(macro+(uCoverage-.52)*.9,0.0,1.0);
  if(coverage<.005)return 0.0;
  // A cached periodic volume keeps fine erosion affordable during light marching.
  vec3 geographic=uEarthRotation*p;
  vec3 flow=textureLod(uCloudNoise,geographic*.00017+vec3(uTime*.000003),0.0).rgb-.5;
  vec3 q=geographic*.0025+flow*1.7+vec3(uTime*.00004,0.0,-uTime*.000025);
  float footprint=distance(p,(cameraPosition-uCenter)*.001)*rayCone*.0025*64.0;
  float lod=clamp(log2(max(1.0,footprint)),0.0,5.0);
  vec4 base=textureLod(uCloudNoise,q,lod);
  float detailLod=clamp(log2(max(1.0,footprint*7.17)),0.0,5.0);
  vec4 fine=textureLod(uCloudNoise,q*7.17+base.brg*.13+flow,detailLod);
  vec3 detail=fine.gba;
  float shape=base.r*.7+mix(base.g,fine.g,.65)*.3;
  float body=coverage*clamp((shape-.20)/.55,0.0,1.0);
  float baseHeight=mix(1.35,2.1,weather.g);
  float top=mix(3.8,10.8,coverage*.7+weather.g*.3)+(base.b-.5)*3.5+fine.g*1.8;
  float profile=smoothstep(baseHeight,baseHeight+.65,h)*(1.0-smoothstep(top-1.8,top,h));
  float erosion=(1.0-detail.x)*.04*coverage*(1.0-body*.45);
  float volume=max(0.0,body-erosion)*mix(.45,1.7,fine.a)*profile*.85;
  // Thin upper cirrus has a separate, stretched density field rather than flat white paint.
  vec3 wind=q*vec3(3.1,.32,1.0)+base.bgr*.08;
  float strands=textureLod(uCloudNoise,wind,lod).a;
  float cirrus=smoothstep(.53,.73,strands+coverage*.12)*weather.b*coverage;
  cirrus*=smoothstep(8.0,9.0,h)*(1.0-smoothstep(11.0,13.0,h))*.065;
  return volume+cirrus;
}
float ign(vec2 pixel){return fract(52.9829189*fract(dot(pixel,vec2(.06711056,.00583715))));}
// Jittered district lights: kilometres in a geographic chart, footprint-filtered in screen space.
vec3 districtLights(vec2 km,float scale,float seed){
  vec2 q=km*scale,cell=floor(q),f=fract(q);
  vec3 sum=vec3(0.0);float footprint=max(length(dFdx(q)),length(dFdy(q)));
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    vec2 k=cell+vec2(float(x),float(y));
    float h=hash(vec3(k,seed));
    vec2 offset=vec2(hash(vec3(k,seed+1.0)),hash(vec3(k,seed+7.0)))*.76+.12;
    float distance=length(vec2(float(x),float(y))+offset-f),radius=.035+.065*h;
    // Preserve energy when a sub-pixel emitter is filtered; avoid flickering pinpricks.
    float width=max(radius,footprint*.55);
    float point=exp(-2.0*distance*distance/(width*width))*min(1.0,radius*radius/(width*width));
    vec3 temperature=mix(vec3(1.0,.36,.075),vec3(1.0,.84,.57),hash(vec3(k,seed+3.0)));
    sum+=temperature*point*(.5+2.5*h)*step(.22,h);
  }
  return sum;
}
vec3 cityEmission(vec3 n,vec3 macro,float sea){
  float mask=smoothstep(.002,.12,dot(macro,vec3(.3,.59,.11)))*(1.0-smoothstep(.35,.75,sea));
  if(mask<.002)return vec3(0.0);
  vec3 geographic=uEarthRotation*n;
  float latitude=asin(clamp(geographic.y,-1.0,1.0));
  vec2 km=vec2(atan(geographic.z,geographic.x)*cos(latitude),latitude)*R;
  vec3 dots=districtLights(km,.075,13.0)*9.0+districtLights(km,.24,29.0)*5.0;
  vec2 district=floor(km*.035);
  float angle=(hash(vec3(district,4.0))-.5)*1.2,c=cos(angle),s=sin(angle);
  vec2 blocks=mat2(c,-s,s,c)*km*.16;
  blocks+=vec2(noise3(vec3(km*.025,2.0)),noise3(vec3(km*.025,6.0)))*.7;
  vec2 grid=abs(fract(blocks)-.5),aa=max(fwidth(blocks),vec2(.006));
  vec2 lanes=(1.0-smoothstep(vec2(.013),vec2(.013)+aa,grid))*min(vec2(1.0),vec2(.026)/aa);
  float roads=max(lanes.x,lanes.y)*.10;
  return mask*(dots+roads*vec3(1.0,.53,.16)) + macro*vec3(.003,.0022,.0013);
}
vec3 auroraEmission(vec3 p){
  float h=length(p)-R;
  if(h<95.0||h>335.0)return vec3(0.0);
  vec3 n=normalize(p),geo=uEarthRotation*n;
  float latitude=abs(asin(clamp(geo.y,-1.0,1.0))),longitude=atan(geo.z,geo.x);
  float night=1.0-smoothstep(-.09,.015,dot(n,uSun));
  if(night<.002||latitude<.85)return vec3(0.0);
  float flow=noise3(geo*20.0+vec3(uTime*.025,0.0,uTime*.012));
  float oval=latitude-1.17-sin(longitude*7.0+uTime*.035)*.035-(flow-.5)*.06;
  float fold=sin(longitude*39.0+h*.010+uTime*.12)*.009;
  float curtain=exp(-abs(oval+fold)*310.0)+.42*exp(-abs(oval-.035+fold*.6)*400.0);
  float rays=.2+.8*pow(.5+.5*sin(longitude*240.0+flow*6.0+uTime*.1),3.0);
  float profile=smoothstep(95.0,120.0,h)*exp(-max(0.0,h-125.0)/84.0)*(1.0-smoothstep(275.0,335.0,h));
  vec3 oxygen=vec3(.06,1.0,.37),nitrogen=vec3(.58,.11,1.0);
  vec3 spectrum=mix(oxygen,nitrogen,smoothstep(165.0,275.0,h));
  return spectrum*curtain*rays*profile*night*.0105;
}
vec2 airDensity(vec3 p){float h=max(0.0,length(p)-R);return exp(-h/vec2(8.0,1.2));}
vec3 mediumDensity(vec3 p){float h=max(0.0,length(p)-R);return vec3(airDensity(p),max(0.0,1.0-abs(h-25.0)/15.0));}
vec3 extinction(vec3 od){return betaR*od.x+betaM*1.1*od.y+betaO*od.z;}
vec3 transmittanceSun(vec3 p){
  vec2 ground=sphere(p,uSun,R);
  if(ground.x>0.0)return vec3(0.0);
  float path=max(0.0,sphere(p,uSun,RA).y),ds=path/6.0;
  vec3 od=vec3(0.0);
  for(int j=0;j<6;j++) od+=mediumDensity(p+uSun*(float(j)+.5)*ds)*ds;
  return exp(-extinction(od));
}
vec3 terrainNormal(vec3 n,vec2 uv,float sea){
  vec3 geographic=uEarthRotation*n;
  vec3 east=normalize(vec3(-geographic.z,0.0,geographic.x)+vec3(1e-7,0.0,0.0));
  vec3 north=cross(geographic,east);
  float e=texture2D(uHeight,uv+vec2(uHeightTexel.x,0.0)).r-texture2D(uHeight,uv-vec2(uHeightTexel.x,0.0)).r;
  float v=texture2D(uHeight,uv+vec2(0.0,uHeightTexel.y)).r-texture2D(uHeight,uv-vec2(0.0,uHeightTexel.y)).r;
  float latitudeScale=max(.08,length(geographic.xz));
  vec2 slope=vec2(e/(4.0*PI*R*uHeightTexel.x*latitudeScale),v/(2.0*PI*R*uHeightTexel.y))*6.4;
  // Elevation is kilometres, not an arbitrary high-contrast bump map.
  vec3 detail=normalize(geographic-(east*slope.x+north*slope.y)*1.35*(1.0-sea));
  return transpose(uEarthRotation)*detail;
}
float oceanSpecular(vec3 n,vec3 v,vec3 l,float roughness){
  vec3 h=normalize(v+l);float nv=max(.001,dot(n,v)),nl=max(.001,dot(n,l)),nh=max(0.0,dot(n,h)),vh=max(0.0,dot(v,h));
  float a=roughness*roughness,a2=a*a,d=nh*nh*(a2-1.0)+1.0;
  float distribution=a2/(PI*d*d);
  float gv=2.0*nv/(nv+sqrt(a2+(1.0-a2)*nv*nv));
  float gl=2.0*nl/(nl+sqrt(a2+(1.0-a2)*nl*nl));
  float fresnel=.0204+.9796*pow(1.0-vh,5.0);
  return distribution*gv*gl*fresnel/max(.004,4.0*nv*nl);
}
void main(){
  vec3 ro=(cameraPosition-uCenter)*.001;
  vec3 rd=normalize(vWorld-cameraPosition);
  rayCone=max(length(dFdx(rd)),length(dFdy(rd)));
  vec2 bounds=sphere(ro,rd,uAurora>.5?R+340.0:RA);
  if(bounds.y<0.0||bounds.x>bounds.y)discard;
  vec2 outer=sphere(ro,rd,RA);
  vec2 ground=sphere(ro,rd,R);
  float surface=ground.x>0.0?ground.x:1e8;
  float a=max(0.0,outer.x),b=min(outer.y,surface);
  vec3 color=vec3(0.0);
  float opacity=surface<1e7?1.0:0.0;
  if(surface<1e7&&uObservation==0){
    vec3 p=ro+rd*surface,n=normalize(p);
    vec2 uv=uvOf(n);
    vec3 day=texture2D(uDay,uv).rgb;
    vec2 regionalUV=(uv-uRegionBounds.xy)/(uRegionBounds.zw-uRegionBounds.xy);
    vec2 edge=smoothstep(vec2(0.0),vec2(.055),regionalUV)*(1.0-smoothstep(vec2(.945),vec2(1.0),regionalUV));
    float regionalBlend=edge.x*edge.y*uRegionEnabled*(1.0-smoothstep(1400.0,4000.0,length(ro)-R));
    day=mix(day,texture2D(uRegion,clamp(regionalUV,0.0,1.0)).rgb,regionalBlend);
    vec3 night=texture2D(uNight,uv).rgb;
    float sea=texture2D(uSea,uv).r;
    // Keep the detailed coastline from the colour data inside the coarse sea-mask transition.
    float coast=1.0-abs(sea*2.0-1.0);
    float blueWater=smoothstep(.008,.065,day.b-day.r)*smoothstep(.003,.025,day.b-day.g);
    sea=mix(sea,blueWater,coast*.85);
    vec3 surfaceN=terrainNormal(n,uv,sea);
    float nl=dot(n,uSun),terrainLight=max(0.0,dot(surfaceN,uSun));
    float wind=texture2D(uWeather,uv).g;
    float spec=oceanSpecular(n,-rd,uSun,mix(.18,.26,wind))*sea;
    vec3 direct=uAtmosphere>.5?transmittanceSun(p+n*.05):vec3(1.0);
    float cloudShadow=1.0;
    if(uClouds>.5&&nl>.025){
      float depth=0.0;
      for(int j=0;j<5;j++) depth+=cloudDensity(p+uSun*((2.0+float(j)*2.1)/max(nl,.08)));
      cloudShadow=exp(-depth*2.1*.85/max(nl,.15));
    }
    vec3 water=mix(day*.65,vec3(.003,.015,.038),.65);
    vec3 albedo=mix(day,water,sea);
    color=albedo*(terrainLight*1.45*direct*cloudShadow+vec3(.001,.002,.004));
    color+=vec3(1.0,.97,.91)*spec*max(nl,0.0)*direct*cloudShadow*2.5;
    if(nl<.04)color+=cityEmission(n,night,sea)*(1.0-smoothstep(-.14,.04,nl));
  }
  float cloudOD=0.0,cloudT=1.0;
  // Front-to-back Beer-Lambert integration of an actual 3-D shell density.
  if(uClouds>.5){
    vec2 ch=sphere(ro,rd,R+13.0);
    float ca=max(0.0,ch.x),cb=min(ch.y,surface);
    vec2 cloudBase=sphere(ro,rd,R+1.2);
    if(cloudBase.x>ca&&cloudBase.x<cb)cb=cloudBase.x;
    // Cap to the near cloud shell; ground occludes the back hemisphere.
    if(cb>ca){
      float ds=(cb-ca)/float(uSteps),T=1.0;
      float jitter=mix(.5,ign(gl_FragCoord.xy),uJitter);
      vec3 radiance=vec3(0.0);
      vec3 cloudSun=uAtmosphere>.5?transmittanceSun(ro+rd*((ca+cb)*.5)):vec3(1.0);
      for(int i=0;i<64;i++){
        if(i>=uSteps||T<.012)break;
        float sampleJitter=mix(.5,fract(jitter+ign(gl_FragCoord.xy+vec2(float(i)*47.0,float(i)*17.0))),uJitter);
        vec3 p=ro+rd*(ca+(float(i)+sampleJitter)*ds);
        float d=cloudDensity(p);
        if(d>.002){
          cloudOD+=d*ds*.85;
          if(uObservation>0){T*=exp(-d*ds*.85);continue;}
          float nl=dot(normalize(p),uSun);
          float shadow=0.0;
          if(nl>-.06)for(int j=1;j<=3;j++){float s=float(j);shadow+=cloudDensity(p+uSun*(s*s*.8))*(s*1.6-.8);}
          float mu=dot(rd,uSun),g=.72;
          float forward=(1.0-g*g)/pow(1.0+g*g-2.0*g*mu,1.5);
          float backward=.91/pow(1.09+.6*mu,1.5);
          float phase=.82*forward+.18*backward;
          float dayFactor=smoothstep(-.065,.09,nl),lightT=exp(-shadow*.85);
          float heightFill=smoothstep(1.2,11.0,length(p)-R);
          vec3 sky=mix(vec3(.055,.085,.135),vec3(.12,.17,.24),heightFill)*dayFactor;
          // Cheap higher-order bounce preserves white cloud interiors and blue-grey crevices.
          vec3 multiple=cloudSun*.18*exp(-shadow*.16)*dayFactor;
          vec3 sunlight=cloudSun*lightT*dayFactor*(.9+.035*phase);
          vec3 lighting=vec3(.00015,.00035,.0007)+sky+sunlight+multiple;
          float alpha=1.0-exp(-d*ds*.85);
          radiance+=T*lighting*alpha;
          T*=1.0-alpha;
        }
      }
      color=color*T+radiance;
      cloudT=T;
      opacity=1.0-(1.0-opacity)*T;
    }
  }
  if(uObservation>0){
    float density=1.0-exp(-cloudOD*.45);
    vec3 diagnostic=mix(vec3(.015,.055,.15),vec3(.12,.65,.78),smoothstep(0.0,.4,density));
    diagnostic=mix(diagnostic,vec3(1.0,.75,.16),smoothstep(.3,.7,density));
    diagnostic=mix(diagnostic,vec3(.95,.11,.055),smoothstep(.7,1.0,density));
    gl_FragColor=vec4(uObservation==1?diagnostic:vec3(cloudT),1.0);
    #include <logdepthbuf_fragment>
    return;
  }
  if(uAtmosphere>.5&&outer.y>max(0.0,outer.x)){
    float ds=(b-a)/16.0;
    vec3 od=vec3(0.0);
    vec3 scatterR=vec3(0.0),scatterM=vec3(0.0);
    float mu=dot(rd,uSun),g=mix(.76,.86,smoothstep(.92,1.0,mu));
    float phaseR=3.0/(16.0*PI)*(1.0+mu*mu);
    float phaseM=3.0/(8.0*PI)*((1.0-g*g)*(1.0+mu*mu))/((2.0+g*g)*pow(1.0+g*g-2.0*g*mu,1.5));
    for(int i=0;i<16;i++){
      float airJitter=mix(.5,ign(gl_FragCoord.xy+vec2(97.0+float(i)*13.0,float(i)*41.0)),uJitter);
      vec3 p=ro+rd*(a+(float(i)+airJitter)*ds);
      vec3 density=mediumDensity(p);
      vec3 attenuation=exp(-extinction(od+density*ds*.5))*transmittanceSun(p);
      scatterR+=attenuation*density.x*ds;
      scatterM+=attenuation*density.y*ds;
      od+=density*ds;
    }
    vec3 viewT=exp(-extinction(od));
    color=color*viewT+10.0*scatterR*betaR*phaseR+19.0*scatterM*betaM*phaseM;
    opacity=1.0-(1.0-opacity)*dot(viewT,vec3(.333333));
  }
  if(uAurora>.5){
    vec2 shell=sphere(ro,rd,R+335.0);
    float start=max(0.0,shell.x),end=min(shell.y,surface);
    // The nearest lower-shell hit ends the front curtain interval, avoiding empty samples.
    vec2 inner=sphere(ro,rd,R+95.0);
    if(inner.x>start&&inner.x<end)end=inner.x;
    if(end>start){
      float ds=(end-start)/float(uAuroraSteps);
      vec3 emission=vec3(0.0);
      for(int i=0;i<40;i++){if(i>=uAuroraSteps)break;float jitter=mix(.5,ign(gl_FragCoord.xy+vec2(29.0+float(i)*17.0,float(i)*31.0)),uJitter);emission+=auroraEmission(ro+rd*(start+(float(i)+jitter)*ds))*ds;}
      color+=emission;
      opacity=1.0-(1.0-opacity)*exp(-dot(emission,vec3(.01)));
    }
  }
  gl_FragColor=vec4(color,opacity);
  #include <logdepthbuf_fragment>
}`;
