import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { lensShader } from './shaders/lens.js';
import { createEarth,EARTH_CENTER,EARTH_RADIUS } from './scene/earth.js';
import { createStation,createAstronaut,replaceVisual } from './scene/models.js';
import { createStars,createDebris,createPlume } from './scene/particles.js';
import { EVABody,XPBDTether } from './physics/eva.js';
import { OrbitalDataLayer,syntheticProvider } from './data/orbital-data.js';
import { orbitalLighting } from './scene/lighting-state.js';
import { createPracticalLights } from './scene/practical-lights.js';
import { TetherMesh } from './scene/tether-mesh.js';
import { resolveContacts,collectStationColliders,sphereContact } from './physics/collision.js';
import {calibrateEMU,calibrateISS} from './scene/nasa-models.js';
import {applyStationFinish,createStationAccents} from './scene/station-finish.js';
import {createStorm} from './scene/storm.js';
import {FlightHistory} from './director/history.js';
import {SuitAudio} from './director/audio.js';
import {flightStateWidth,writeFlight,readFlight} from './director/flight-state.js';
import {translationInput,FLIGHT_PROFILES,RELEASE_TIME,ejectFromStation,releaseAttitude,isAttitudeKey} from './physics/flight-control.js';
import {FreeExplorer,EXPLORE_SPEEDS,formatSpeed,faceDirection} from './physics/explorer.js';
import {createStableShadows,fitSunShadow} from './scene/stable-shadows.js';
import {CameraOrbit,placeCameraInFrame,safePortraitOffset} from './scene/camera-rig.js';
import {OpeningShot,openingFrame,anchoredOpeningPose} from './director/opening.js';
import {createEVAPlatform} from './scene/eva-platform.js';
import {setOpeningHands} from './scene/opening-hands.js';
import {EVAMission,MISSION_STATE_WIDTH} from './director/mission.js';
import {createMissionKit} from './scene/mission-kit.js';
import {createAstronautArms} from './scene/astronaut-arms.js';
import {applySuitFinish} from './scene/suit-finish.js';
import {SHOWCASE_CHAPTERS,OBSERVATIONS,chapterAt,moduleStates} from './director/showcase.js';
import {createAlgorithmObserver} from './scene/algorithm-observer.js';
import {assistedFlight,MissionGuide} from './physics/flight-assist.js';
import {createGameShell} from './ui/game-shell.js';
const $=s=>document.querySelector(s);
const state={time:0,paused:false,camera:'cinematic',sunAngle:12,reflection:true,clean:false,frames:0,fps:0,ms:0,quality:'balanced',azimuth:.48,polar:1.31,distance:14,errors:[],benchmark:null,benchmarkResults:[],accumulator:0};
Object.assign(state,{latitude:34.4,headMode:'auto',navMode:'auto',lighting:orbitalLighting(12),contacts:0,maxImpulse:0,gpu:'',glbVisors:[]});
Object.assign(state,{assets:{emu:'procedural',iss:'procedural'},assetErrors:[],nasaHandles:[],modelMode:'procedural'});
Object.assign(state,{rate:1,orbitCamera:true,directorAngle:0});
Object.assign(state,{controlMode:'body',flightProfile:'agile',pilotActive:false,autoRelease:true,staging:false});
Object.assign(state,{attitudeAssist:true,initialAltitudeKM:400,useInitialAltitude:false});
const explorer=new FreeExplorer(EARTH_CENTER,EARTH_RADIUS);
const cameraOrbit=new CameraOrbit();
let portraitOffset=null;
const opening=new OpeningShot();let platform,openingBase;
const mission=new EVAMission();let missionKit,missionHeld=false;
const missionGuide=new MissionGuide();state.drivingMode='assist';
let armRig,armSample={error:0};const workLook={yaw:0,pitch:0};
let observer,gameShell,chapterTransition=false;state.observation='off';state.chapter=null;

state.sunYaw=0;
let storm,accents,history;const audio=new SuitAudio();
let renderer,scene,camera,earth,station,astronaut,body,tether,composer,bloom,lens,fxaa,cubeCamera,cubeTarget,dataLayer,plume,debris,ropeLine,sun;
let earthshine,practicals,closeCubeCamera,closeCubeTarget,stars,stableShadows;
let reflectionTime=-100,toastTimer,cleanToolsTimer,drag=null,scenePress=null,lastTime=0,statsTime=0,statsFrames=0,drawCalls=0;
const interactionRaycaster=new T.Raycaster();
const keys=new Set(),FIXED=1/120,look=new T.Vector3(),sunDirection=new T.Vector3();
const sunRaycaster=new T.Raycaster(),solarScreen=new T.Vector3();
const qualityPresets={low:{steps:12,dpr:.7},balanced:{steps:24,dpr:1},high:{steps:48,dpr:Math.min(devicePixelRatio,1.5)}};
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3200);}
function clearToast(){clearTimeout(toastTimer);$('#toast').classList.remove('show');$('#toast').textContent='';}
function fail(error){const message=error instanceof Error?error.message:String(error);state.errors.push(message);$('#fatal-message').textContent=message;$('#fatal').hidden=false;$('#loading').style.display='none';console.error(error);}
async function init(){
  const canvas=document.createElement('canvas');
  if(!canvas.getContext('webgl2',{antialias:false}))throw new Error('此浏览器未启用 WebGL2。请开启硬件加速，并用新版 Chrome / Edge 打开本地地址。');
  renderer=new T.WebGLRenderer({canvas,antialias:false,logarithmicDepthBuffer:true,powerPreference:'high-performance'});
  renderer.setClearColor(0x020408);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const gl=renderer.getContext(),gpuInfo=gl.getExtension('WEBGL_debug_renderer_info');state.gpu=gpuInfo?gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  renderer.debug.onShaderError=(gl,program,vs,fs)=>fail(`GLSL 编译失败：${gl.getProgramInfoLog(program)} ${gl.getShaderInfoLog(vs)} ${gl.getShaderInfoLog(fs)}`);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();state.paused=true;fail('WebGL 上下文已丢失，请关闭占用 GPU 的程序后重新载入。');});
  $('#viewport').append(canvas);
  canvas.tabIndex=0;
  scene=new T.Scene();stars=createStars();scene.add(stars);
  camera=new T.PerspectiveCamera(48,innerWidth/innerHeight,.045,1.5e8);
  earth=await createEarth();scene.add(earth.mesh);
  station=createStation();scene.add(station.group);
  body=new EVABody();tether=new XPBDTether(station.anchor,body);
  Object.assign(body,FLIGHT_PROFILES.agile);
  cubeTarget=new T.WebGLCubeRenderTarget(128,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  cubeCamera=new T.CubeCamera(.08,1.5e8,cubeTarget);scene.add(cubeCamera);
  astronaut=createAstronaut(cubeTarget.texture);scene.add(astronaut.group);
  $('#load-status').textContent='解码 NASA EMU 与 ISS 离线模型';
  for(const [kind,replace,url] of [['iss',replaceStationModel,'./public/assets/nasa/iss.glb'],['emu',replaceAstronautModel,'./public/assets/nasa/emu.glb']]){
    try{const handle=await replace(url,{nasa:true});state.nasaHandles.push(handle);}catch(error){state.assetErrors.push(`${kind}: ${error.message}`);console.warn('NASA fallback',kind,error);}
  }
  state.modelMode=state.nasaHandles.length?'nasa':'procedural';tether.reset();
  applyStationFinish(station.visual);accents=createStationAccents(station);storm=createStorm(scene,station,body);
  history=new FlightHistory(flightStateWidth(tether)+MISSION_STATE_WIDTH);recordSimulation();
  earthshine=new T.HemisphereLight(0x010203,0x579be0,0);scene.add(earthshine);
  practicals=createPracticalLights(astronaut.group,station.group,{helmet:astronaut.profile,station:station.profile});
  sun=new T.DirectionalLight(0xfff4dd,3.1);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-35;sun.shadow.camera.right=35;sun.shadow.camera.top=25;sun.shadow.camera.bottom=-25;sun.shadow.camera.near=.5;sun.shadow.camera.far=220;sun.shadow.normalBias=.025;sun.shadow.bias=-.00015;sun.shadow.camera.updateProjectionMatrix();scene.add(sun);scene.add(sun.target);sun.target.position.set(0,0,-10);
  // Low-cost local reflection fill for station PBR; the visor samples the actual dynamic cube.
  const envScene=new T.Scene();envScene.background=new T.Color(0x182633);const envGround=new T.Mesh(new T.SphereGeometry(10,16,8),new T.MeshBasicMaterial({color:0x558fca,side:T.BackSide}));envGround.position.y=-10;envScene.add(envGround);
  const pmrem=new T.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(envScene,.01,.1,100).texture;pmrem.dispose();
  ropeLine=new TetherMesh(tether.points);scene.add(ropeLine);
  debris=createDebris();scene.add(debris.points);plume=createPlume();astronaut.group.add(plume.points);
  dataLayer=new OrbitalDataLayer(scene);dataLayer.setProvider(syntheticProvider);
  composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));
  lens=new ShaderPass(lensShader);composer.addPass(lens);
  bloom=new UnrealBloomPass(new T.Vector2(innerWidth,innerHeight),.32,.65,1.05);composer.addPass(bloom);composer.addPass(new OutputPass());fxaa=new ShaderPass(FXAAShader);composer.addPass(fxaa);
  platform=createEVAPlatform(scene);missionKit=createMissionKit(scene);configureMissionKit();configureArmRig();observer=createAlgorithmObserver(scene);stableShadows=createStableShadows(scene);
  gameShell=createGameShell({state,onStart:startGame});
  bindUI();setQuality('balanced');startOpening(.8);updateVisuals();updateCamera(0);
  $('#load-status').textContent='预热 Shader 与环境反射';
  await renderer.compileAsync(scene,camera);
  // Warm the hidden instanced / particle programs before the first live impact.
  practicals.update(0,1,'on','on');storm.trigger(0);storm.update(5.3);await renderer.compileAsync(scene,camera);renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);storm.reset();updateVisuals();
  renderer.shadowMap.needsUpdate=true;updateReflection();renderer.shadowMap.needsUpdate=true;composer.render();
  $('#loading').style.opacity='0';setTimeout(()=>$('#loading').style.display='none',750);
  state.ready=true;lastTime=performance.now();requestAnimationFrame(frame);
  // Stable extension boundary for local data, asset replacement and reproducible QA.
  window.orbitalEVA={
    setProvider:p=>dataLayer.setProvider(p),showData:enabled=>{$('#data-enabled').checked=enabled;dataLayer.setEnabled(enabled);},
    replaceAstronaut:replaceAstronautModel,replaceStation:replaceStationModel,
    setCamera,setQuality,setSun,resetFlight,setPreset,setModelMode,triggerStorm,resetScene,setTimeRate,enterFlight,releaseTether,enterExplore,exploreDestination,setAltitudeHold,applyInitialAltitude,startOpening,startMission,aimMissionTarget,skipIntro:finishOpening,startGame,
    snapshot:()=>({ready:state.ready,introActive:opening.active,camera:state.camera,fps:state.fps,frameMs:state.ms,position:body.position.toArray(),velocity:body.velocity.toArray(),fuel:body.fuel,tension:tether.tension,maxStretch:tether.maxStretch(),cloudSteps:earth.uniforms.uSteps.value,quality:state.quality,drawCalls,shaderErrors:[...state.errors],benchmark:state.benchmarkResults,webgl:renderer.getContext().getParameter(renderer.getContext().VERSION),logDepth:renderer.capabilities.logarithmicDepthBuffer}),
    startBenchmark,exportBenchmark,mission:missionStatus,setObservation,startChapter,focusObservation,setDrivingMode,toggleMissionGuide,interactMission,
    controls:()=>({mode:state.drivingMode,guide:missionGuide.active,phase:missionGuide.phase,screen:state.screen,menuOpen:state.menuOpen,tetherAttached:tether.attached,tetherEnabled:tether.enabled,ropeVisible:ropeLine.visible}),
    presentation:()=>({chapter:state.chapter,observation:state.observation,open:!$('#showcase').hidden,modules:missionKit.moduleStatus,observer:observer.status}),
  };
  window.dispatchEvent(new Event('orbital-eva-ready'));
}
function configureAttachments(){if(opening.active)finishOpening(false);if(practicals)practicals.configure({helmet:astronaut.profile,station:station.profile});if(tether)tether.anchor.copy(station.anchor);if(body)body.tetherOffset=new T.Vector3(...(astronaut.profile?.tether||[0,0,0]));if(accents){applyStationFinish(station.visual);accents.configure();}if(storm){storm.reset();storm.configure();}if(platform)configureOpeningPlatform();if(missionKit)configureMissionKit();if(state.ready||armRig)configureArmRig();stableShadows?.install(scene);reflectionTime=-100;}
function configureArmRig(){armRig?.dispose();armRig=null;if(astronaut.visual.children.some(root=>root.userData.evaAnatomy))applySuitFinish(astronaut);armRig=createAstronautArms(astronaut);body.collisionProxies=armRig?.proxies||astronaut.profile?.proxies;armSample={error:0};workLook.yaw=workLook.pitch=0;}
function configureMissionKit(){station.group.updateWorldMatrix(true,true);const mount=new T.Vector3(...(station.profile?.port||[0,.4,2.5])).applyMatrix4(station.group.matrixWorld).add(new T.Vector3(0,0,2));const task=missionKit.configure(mount);mission.configure(task.repair,task.home,task.repairAim,task.homeAim);}
function configureOpeningPlatform(){
  const position=station.anchor.clone().add(new T.Vector3(0,.70,station.profile?2.65:4.65));
  const rotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.12).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.61));
  const mount=station.profile?new T.Vector3(...station.profile.port).applyMatrix4(station.group.matrixWorld):station.anchor;
  const fitted=platform.configure(position,rotation,mount,astronaut.profile);return {position,rotation,grip:fitted.grip};
}
function startOpening(delay=0){
  if(state.benchmark)return;gameShell?.screen('intro');if(!chapterTransition)state.chapter=null;missionGuide.cancel();setObservation('off');clearToast();keys.clear();drag=null;explorer.exit(body);storm.reset();body.reset();
  mission.reset();missionHeld=false;
  openingBase=configureOpeningPlatform();body.position.copy(openingBase.position);body.rotation.copy(openingBase.rotation);body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);body.lastForce.set(0,0,0);
  setOpeningHands(astronaut.visual,true);
  state.time=0;state.accumulator=0;state.paused=false;state.rate=1;state.pilotActive=false;state.orbitCamera=false;$('#director-orbit').checked=false;
  state.sunYaw=Math.PI+.48;setLatitude(34.4);setSun(2);state.headMode=state.navMode='auto';$('#headlights').value=$('#navigation').value='auto';earth.uniforms.uAurora.value=0;$('#aurora').checked=false;
  earth.uniforms.uClouds.value=1;$('#clouds').checked=true;earth.uniforms.uCoverage.value=.44;$('#coverage').value=.44;$('#coverage-out').value='.44';
  tether.enabled=true;tether.reset();history.reset();recordSimulation();opening.start(delay);setCamera('intro');
  document.body.classList.add('intro');$('#opening-overlay').hidden=false;$('#help').hidden=true;if(!$('#lab').hidden)toggleLab();
  document.querySelectorAll('.overlay,#lab,#help,#clean-controls').forEach(el=>el.inert=true);stableShadows.install(platform.group);
  updateVisuals();updateCamera(0);updateDirectorUI();$('#scene-preset').value='intro';reflectionTime=-100;
}
function finishOpening(handoff=true){
  if(!opening.active)return;
  body.position.copy(astronaut.group.position);body.rotation.copy(astronaut.group.quaternion);body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);body.lastForce.set(0,0,0);
  opening.finish();document.body.classList.remove('intro');document.body.style.removeProperty('--opening-helmet');document.body.style.removeProperty('--opening-bars');$('#opening-overlay').hidden=true;
  setOpeningHands(astronaut.visual,false);
  document.querySelectorAll('.overlay,#lab,#help').forEach(el=>el.inert=state.clean);$('#clean-controls').inert=false;
  gameShell?.screen('playing');keys.clear();drag=null;state.accumulator=0;state.pilotActive=true;state.paused=false;state.rate=1;setCamera('helmet');mission.start();tether.reset();history.reset();recordSimulation();
  updateVisuals();updateCamera(0);updateDirectorUI();if(handoff)showTitle();
}
function showTitle(){
  gameShell.screen('title');missionGuide.cancel();mission.reset();missionHeld=false;explorer.exit(body);keys.clear();drag=null;clearToast();tether.enabled=true;tether.reset();state.paused=true;state.rate=1;state.accumulator=0;state.pilotActive=false;state.orbitCamera=false;state.chapter=null;$('#director-orbit').checked=false;state.azimuth=.85;state.polar=1.30;state.distance=7.4;state.cameraCut=true;setCamera('follow');updateVisuals();updateCamera(0);updateDirectorUI();
}
function startGame(){
  if(!state.ready||state.benchmark)return false;if(state.clean)toggleClean();state.initialAltitudeKM=400;state.useInitialAltitude=false;document.querySelectorAll('[data-start-altitude]').forEach(input=>input.value=400);startMission();enterFlight('follow',{resume:true});state.distance=6.5;state.azimuth=.85;state.polar=1.3;state.cameraCut=true;tether.enabled=true;tether.reset();updateVisuals();updateCamera(0);updateDirectorUI();clearToast();return true;
}
function startMission(){if(state.benchmark)return;startOpening();finishOpening(false);aimMissionTarget();toast(state.drivingMode==='assist'?'维修任务已重启 · 靠近维修面板按 E，Enter 可辅助接近':'维修任务已重启 · 靠近后 E 逐块维修，或按住 C 连续操作');}
function setDrivingMode(mode){if(state.benchmark||!['assist','expert'].includes(mode))return false;missionGuide.cancel();state.drivingMode=mode;document.body.classList.toggle('easy-driving',mode==='assist');$('#driving-mode').value=mode;$('#clean-driving-mode').textContent=mode==='assist'?'轻松驾驶已开':'惯性驾驶';$('#clean-driving-mode').setAttribute('aria-pressed',String(mode==='assist'));updateDirectorUI();return true;}
function toggleMissionGuide(){
  if(state.benchmark)return false;if(opening.active)finishOpening(false);
  if(missionGuide.active){missionGuide.cancel();focusFlight();return false;}
  if(!['approach','return'].includes(mission.stage))return false;
  if(body.fuel<=0){toast('推进剂不足 · M 重开任务');return false;}
  missionHeld=false;keys.clear();drag=null;missionGuide.start(mission.stage);state.paused=false;state.rate=1;state.accumulator=0;
  enterFlight('follow',{resume:false});state.distance=5;state.azimuth=.85;state.polar=1.35;state.cameraCut=true;updateCamera(0);toast('辅助接近中 · 到位后按 E 或点击面板交互，WASD / 空格可接管');return true;
}
function interactMission(){
  if(state.benchmark||opening.active)return false;
  if(!['idle','approach','return'].includes(mission.stage))return false;
  if(!mission.canReach(body.position,body.velocity)&&!mission.workGoal){toast(body.velocity.length()>1.2?'先松开推进减速，再按 E 操作':'靠近带四个金色模块的维修面板正面，再按 E');return false;}
  missionGuide.cancel();keys.delete('KeyE');missionHeld=false;
  if(explorer.active)explorer.exit(body);
  const started=mission.interactOnce(body.position,body.velocity);
  if(state.paused||state.rate<0){state.paused=false;state.rate=1;state.accumulator=0;}
  state.pilotActive=true;state.orbitCamera=false;$('#director-orbit').checked=false;focusFlight();updateMissionUI();
  if(started)toast(mission.stage==='return'?'抓住气闸扶手并锁定 · 移动可中断':`正在更换 ${Math.min(4,Math.floor(mission.repairProgress*4)+1)} 号模块 · 移动可中断`);return started;
}
function hitMissionSurface(x,y){
  if(opening.active||state.benchmark||!['idle','approach','return'].includes(mission.stage))return false;
  interactionRaycaster.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera);interactionRaycaster.far=50;
  const hits=interactionRaycaster.intersectObjects(missionKit.interactionObjects(mission.stage),true).filter(hit=>hit.object.isMesh);if(!hits.length)return false;
  const ray=interactionRaycaster.ray,limit=hits[0].distance-.02;
  if(station.colliders.some(c=>c.kind==='mesh'&&c.raycast(ray.origin,ray.direction,limit)))return false;
  return true;
}
function toggleShowcase(open=$('#showcase').hidden){
  
  $('#showcase').hidden=!open;$('#showcase-button').setAttribute('aria-expanded',String(open));document.body.classList.toggle('showcase-open',open);
  if(open){keys.clear();missionHeld=false;drag=null;if(!$('#lab').hidden)toggleLab();$('#help').hidden=true;$('#close-showcase').focus({preventScroll:true});}else focusFlight();
  if(open&&state.observation!=='off')$('#observation-mode').scrollIntoView({block:'center'});
}
function setObservation(mode){
  if(!OBSERVATIONS[mode]||state.benchmark)return false;state.observation=mode;earth.uniforms.uObservation.value=mode==='density'?1:mode==='transmittance'?2:0;
  if(['density','transmittance'].includes(mode)){earth.uniforms.uClouds.value=1;$('#clouds').checked=true;}
  observer?.restore();if(observer)observer.group.visible=false;document.body.classList.toggle('observing',mode!=='off');document.body.classList.toggle('observing-cloud',['density','transmittance'].includes(mode));$('#observation-mode').value=mode;$('#observation-description').textContent=OBSERVATIONS[mode].description;
  $('#observation-focus').disabled=mode==='off';$('#observation-focus').textContent=mode==='ik'?'定位维修机位':mode==='tension'?'定位受力系绳':'定位云层机位';$('#observation-hud').hidden=mode==='off';reflectionTime=-100;return true;
}
function prepareRepairChapter(){
  startMission();keys.clear();missionHeld=false;body.position.copy(mission.repair).add(new T.Vector3(0,0,.72));body.rotation.setFromAxisAngle(new T.Vector3(0,1,0),Math.PI);body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);body.lastForce.set(0,0,0);mission.assisted=true;tether.reset();history.reset();recordSimulation();enterFlight('helmet',{resume:false,focus:false});clearToast();
}
function prepareCloudChapter(){
  setPreset('day');explorer.enter(body);tether.detach(new T.Vector3(),state.time);tether.enabled=false;explorer.setStartAltitude(body,8500000);explorer.setAltitudeHold(body,true);state.pilotActive=true;state.orbitCamera=false;$('#director-orbit').checked=false;setCamera('helmet');state.paused=true;history.reset();recordSimulation();
}
function prepareTensionChapter(){
  setPreset('day');state.paused=false;body.rotation.identity();body.position.copy(station.anchor).add(new T.Vector3(0,0,tether.length-.10)).sub(body.tetherOffset||new T.Vector3());body.velocity.set(0,0,.4);body.angularVelocity.set(0,0,0);tether.reset();history.reset();recordSimulation();state.staging=true;keys.add('KeyW');
  try{for(let i=0;i<180;i++){step(FIXED);if(tether.tension>5)break;}}finally{state.staging=false;keys.clear();}
  state.paused=true;state.rate=1;state.pilotActive=false;state.orbitCamera=false;$('#director-orbit').checked=false;state.azimuth=1.05;state.polar=1.25;state.distance=15;setCamera('follow');
}
function focusObservation(){
  if(state.benchmark||state.observation==='off')return;const mode=state.observation,paused=state.paused,rate=state.rate,chapter=state.chapter;
  if(mode==='ik'){
    if(!['approach','return','complete'].includes(mission.stage))prepareRepairChapter();
    state.pilotActive=true;state.orbitCamera=false;$('#director-orbit').checked=false;state.distance=3.8;state.azimuth=.90;state.polar=1.35;setCamera('follow');state.paused=paused;state.rate=rate;
  }else if(mode==='tension')prepareTensionChapter();else prepareCloudChapter();
  state.chapter=chapter;setObservation(mode);state.accumulator=0;state.cameraCut=true;updateVisuals();updateCamera(0);updateDirectorUI();toggleShowcase(false);clearToast();
}
function startChapter(id){
  if(state.benchmark||!SHOWCASE_CHAPTERS.some(c=>c.id===id))return false;toggleShowcase(false);keys.clear();missionHeld=false;drag=null;setObservation('off');state.chapter=id;
  chapterTransition=true;try{
    if(id==='opening')startOpening();
    else if(id==='repair')prepareRepairChapter();
    else if(id==='impact'){prepareStormShot('impact',5.48);state.rate=.08;state.paused=true;}
    else if(id==='night'){setPreset('portrait');state.paused=true;state.orbitCamera=false;$('#director-orbit').checked=false;}
    else{prepareCloudChapter();setObservation('density');}
  }finally{chapterTransition=false;}
  state.accumulator=0;state.cameraCut=true;clearToast();updateVisuals();updateCamera(0);updateDirectorUI();updateShowcaseUI();focusFlight();return true;
}
function updateShowcaseUI(){
  const chapter=SHOWCASE_CHAPTERS.find(c=>c.id===state.chapter),mode=state.observation,info=observer.status;$('#demo-strip').hidden=!chapter;
  if(chapter){$('#demo-title').textContent=chapter.title;$('#demo-hint').textContent=chapter.hint;$('#demo-prev').disabled=!!state.benchmark||chapter===SHOWCASE_CHAPTERS[0];$('#demo-next').disabled=!!state.benchmark||chapter===SHOWCASE_CHAPTERS.at(-1);}
  $('#demo-pause').textContent=$('#observation-pause').textContent=state.paused?'继续':'暂停';document.querySelectorAll('[data-chapter]').forEach(b=>{if(b.dataset.chapter===state.chapter)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});
  $('#observation-steps').value=earth.uniforms.uSteps.value;$('#observation-steps-out').value=earth.uniforms.uSteps.value;$('#observation-title').textContent=OBSERVATIONS[mode].title;$('#observation-legend').textContent=OBSERVATIONS[mode].description;
  $('#observation-readout').textContent=mode==='ik'?(info.available?`抓点误差 ${((info.error||0)*1000).toFixed(2)} mm · 接触淡入 ${Math.round((info.blend||0)*100)}% · ${info.targets||0} 个目标`:'当前替换模型没有可观察的肩肘腕骨架'):mode==='tension'?(info.enabled?`峰值 ${info.peak.toFixed(2)} N · 末端 ${info.endpoint.toFixed(2)} N · 色标 0–${info.range} N · ${info.segments} 段 / 120 Hz${info.attached?'':' · 已脱离'}`:'系绳已关闭 · 可定位受力系绳重新观察'):`${earth.uniforms.uSteps.value} 步 · 云量 ${earth.uniforms.uCoverage.value.toFixed(2)} · ${earth.uniforms.uJitter.value?'IGN 抖动':'中心采样'} · P 暂停 / 继续`;
}
function aimMissionTarget(){if(!mission.active||state.benchmark)return;const delta=body.position.distanceTo(mission.target)<=1.45?mission.aimPoint.clone().sub(body.position).sub(new T.Vector3(0,.8,0)):mission.target.clone().sub(body.position);if(delta.lengthSq()>.0025){faceDirection(body,delta,new T.Vector3(0,1,0));body.angularVelocity.set(0,0,0);}mission.assisted=true;enterFlight(state.camera==='follow'?'follow':'helmet',{resume:false});state.cameraCut=true;reflectionTime=-100;}
function flightColliders(){return [...station.colliders,...(storm?.collider?[storm.collider]:[]),...(platform?.colliders||[]),...(missionKit?.colliders||[])];}
function writeSimulation(data){const width=flightStateWidth(tether);writeFlight(body,tether,data.subarray(0,width));mission.write(data.subarray(width));}
function readSimulation(data,time){missionGuide.cancel();const width=flightStateWidth(tether);readFlight(body,tether,data.subarray(0,width));mission.read(data.subarray(width));state.time=time;storm?.update(time);}
function recordSimulation(){history?.record(state.time,writeSimulation);}
function focusFlight(){renderer.domElement.focus({preventScroll:true});}
function enterFlight(mode='helmet',{resume=true,snap=true,focus=true}={}){
  if(opening.active)finishOpening(false);
  gameShell?.screen('playing');
  if(state.benchmark)return;const wasPilot=state.pilotActive;state.pilotActive=true;state.orbitCamera=false;$('#director-orbit').checked=false;
  if(state.attitudeAssist)releaseAttitude(body,keys,true);
  if(!wasPilot)state.cameraCut=true;
  if(resume){state.paused=false;state.rate=1;state.accumulator=0;}
  if(mode==='follow'){state.distance=Math.min(state.distance,7.5);if(!wasPilot){state.azimuth=0;state.polar=1.30;}}
  if(focus){$('#help').hidden=true;if(!$('#lab').hidden)toggleLab();}setCamera(mode);updateVisuals();if(snap)updateCamera(0);updateDirectorUI();if(focus)focusFlight();
}
function enterExplore(){
  if(opening.active)finishOpening(false);
  if(state.benchmark)return;gameShell?.screen('playing');
  const releasedView=!explorer.active&&mission.engaged&&state.camera==='helmet'?camera.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-Math.PI)):null;
  if(!chapterTransition)state.chapter=null;missionGuide.cancel();mission.reset();missionHeld=false;
  if(explorer.active){explorer.exit(body);startGame();toast('已返回空间站 · 安全绳重新连接');return;}
  keys.clear();storm.reset();tether.detach(new T.Vector3(),state.time);tether.enabled=false;
  explorer.enter(body);history.reset();state.controlMode='body';$('#control-mode').value='body';
  if(state.useInitialAltitude)explorer.setStartAltitude(body,state.initialAltitudeKM*1000);
  else if(releasedView)body.rotation.copy(releasedView);
  enterFlight('helmet');
  toast('自由探索 · 按住 W 飞行，拖动转向，滚轮变速 · O 环地球');
}
function applyInitialAltitude(value){
  if(state.benchmark)return false;const km=Number(value);
  if(!Number.isFinite(km)||km<120||km>20000){toast('起始高度请输入 120–20000 km');return false;}
  state.initialAltitudeKM=km;state.useInitialAltitude=true;document.querySelectorAll('[data-start-altitude]').forEach(input=>input.value=km);
  if(!explorer.active)enterExplore();else explorer.setStartAltitude(body,km*1000);
  state.accumulator=0;state.paused=false;state.rate=1;keys.clear();state.orbitCamera=false;$('#director-orbit').checked=false;state.cameraCut=true;updateVisuals();updateCamera(0);updateDirectorUI();focusFlight();reflectionTime=-100;toast(`已从 ${km.toLocaleString()} km 高度开始自由探索`);return true;
}
function exploreDestination(name){
  if(state.benchmark)return;if(!explorer.active)enterExplore();
  keys.clear();explorer.orbit=false;body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);body.lastForce.set(0,0,0);
  if(name==='panorama'){
    body.position.copy(EARTH_CENTER).add(new T.Vector3(0,EARTH_RADIUS*1.5,EARTH_RADIUS*1.8));
    faceDirection(body,EARTH_CENTER.clone().sub(body.position),new T.Vector3(0,1,0));
  }else{
    body.reset();body.position.set(0,8,18);faceDirection(body,new T.Vector3(0,0,-1),new T.Vector3(0,1,0));explorer.setSpeed(2);
  }
  if(explorer.altitudeHold)explorer.captureAltitude(body);
  state.paused=false;state.rate=1;state.accumulator=0;enterFlight('helmet');reflectionTime=-100;
}
function setAltitudeHold(enabled=!explorer.altitudeHold){
  if(state.benchmark)return false;
  if(!explorer.active){toast('按 U 进入自由探索后，可开启保持高度');focusFlight();return false;}
  const held=explorer.setAltitudeHold(body,enabled);updateDirectorUI();focusFlight();
  toast(held?'保持高度已开启 · WASD 平飞，R/F 调整高度，松开后保持':'保持高度已关闭 · 恢复自身方向自由推进');return held;
}
function toggleExploreOrbit(){
  if(!explorer.active)return;
  if(!explorer.orbit&&explorer.speed<50000)explorer.setSpeed(7);
  explorer.toggleOrbit(body);updateDirectorUI();focusFlight();
}
function updateLocalLighting(){
  const radial=body.position.clone().sub(EARTH_CENTER),altitude=Math.max(20000,radial.length()-EARTH_RADIUS);
  const elevation=Math.asin(T.MathUtils.clamp(radial.normalize().dot(sunDirection),-1,1))*180/Math.PI;
  state.lighting=orbitalLighting(elevation,altitude);
  const solidAngle=1-Math.sqrt(Math.max(0,1-(EARTH_RADIUS/(EARTH_RADIUS+altitude))**2)),baseAngle=1-Math.sqrt(1-(EARTH_RADIUS/(EARTH_RADIUS+400000))**2);
  earthshine.position.copy(radial);earthshine.intensity=state.lighting.earthshine*solidAngle/baseAngle;
  scene.environmentIntensity=state.lighting.environment*solidAngle/baseAngle;
  sun.target.position.copy(astronaut.group.position);sun.position.copy(sunDirection).multiplyScalar(260).add(sun.target.position);sun.intensity=state.lighting.sun;
  fitSunShadow(sun,astronaut.group.position,[...station.colliders.map(c=>c.bounds),storm?.collider?.bounds]);
  sun.color.setRGB(1,T.MathUtils.lerp(.36,.96,1-state.lighting.warmth),T.MathUtils.lerp(.10,.87,1-state.lighting.warmth));
  astronaut.visorUniforms.uSunIntensity.value=state.lighting.sun/3.1;lens.uniforms.uWarmth.value=state.lighting.warmth;
}
function releaseTether(manual=true,time=state.time){
  if(manual&&state.benchmark)return false;
  const origin=storm.active?storm.center:station.anchor;
  if(!ejectFromStation(body,tether,origin,time))return false;
  if(!state.staging&&!state.benchmark){enterFlight(state.camera==='helmet'?'helmet':'follow',{resume:manual,focus:manual});toast('系绳已脱离 · WASD 自由推进，空格制动，X 复原');}
  reflectionTime=-100;return true;
}
function setFlightProfile(name){if(!FLIGHT_PROFILES[name])return;state.flightProfile=name;Object.assign(body,FLIGHT_PROFILES[name]);$('#thrust').value=body.thrust;$('#thrust-out').value=`${body.thrust} N`;history?.reset();recordSimulation();}
function setTimeRate(rate){if(state.benchmark)return;if(rate<0)missionGuide.cancel();if(explorer.active&&rate<0){toast('自由探索使用实时驾驶 · X 返回风暴重放');focusFlight();return;}state.rate=rate;state.paused=false;state.accumulator=0;keys.clear();updateDirectorUI();focusFlight();}
function updateDirectorUI(){if(!storm)return;const info=storm.status(),reverse=state.rate<0;
  $('#time-state').textContent=state.paused?'PAUSED':reverse?'REWIND':state.rate===.08?'0.08×':'1.00×';
  $('#bullet-button').classList.toggle('active',state.rate===.08&&!state.paused);$('#rewind-button').classList.toggle('active',reverse&&!state.paused);
  $('#director-dock').classList.toggle('time-adjusted',state.rate!==1);
  $('#director-pause').textContent=state.paused?'继续':'暂停';$('#pause-button').textContent=state.paused?'▶':'Ⅱ';$('#pause-button').setAttribute('aria-label',state.paused?'继续模拟':'暂停模拟');
  document.body.classList.toggle('storm-active',info.active&&mission.stage!=='complete');$('#event-hud').hidden=!info.active||mission.stage==='complete';
  document.body.classList.toggle('piloting',state.pilotActive);
  document.body.classList.toggle('exploring',explorer.active);$('#explore-controls').hidden=!explorer.active;
  if(!explorer.active)$('#explore-settings').open=false;
  $('#explore-button').textContent=explorer.active?'返回近站 U':'自由探索 U';
  $('#clean-explore').textContent=explorer.active?'惯性 EVA':'自由探索';$('#clean-explore').classList.toggle('active',explorer.active);
  $('#clean-speed-controls').hidden=!explorer.active;$('#clean-speed').textContent=formatSpeed(explorer.speed);
  $('#clean-pause').textContent=state.paused?'继续':'暂停';$('#clean-bullet').classList.toggle('active',state.rate===.08&&!state.paused);
  for(const id of ['#altitude-hold','#clean-altitude-hold']){const button=$(id);button.disabled=!explorer.active||!!state.benchmark;button.classList.toggle('active',explorer.altitudeHold);button.setAttribute('aria-pressed',String(explorer.altitudeHold));button.textContent=explorer.altitudeHold?'定高已开 T':'保持高度 T';button.title=explorer.altitudeHold?`锁定 ${ (explorer.targetAltitude/1000).toFixed(1) } km · R/F 主动调整高度`:'锁定当前高度，保留自由转向 · T';}
  $('#explore-help').textContent=explorer.altitudeHold?'定高：WASD 沿地球表面飞行 · R/F 主动升降后保持 · 拖动转向 · Shift ×5 · 空格急停':'WASD / RF 自身方向 · 拖动转向 · T 保持高度 · 滚轮或 + / − 变速 · Shift ×5 · 空格急停';
  $('#explore-speed').value=explorer.speedIndex;$('#explore-orbit').classList.toggle('active',explorer.orbit);$('#explore-orbit').textContent=explorer.orbit?'停止巡航 O':'环地球 O';
  $('#explore-altitude').textContent=`高度 ${((body.position.distanceTo(EARTH_CENTER)-EARTH_RADIUS)/1000).toFixed(1)} km`;
  $('#pilot-button').textContent=state.camera==='helmet'?'第三人称 V':'头盔视角 V';
  $('#flight-guide').hidden=!state.pilotActive;
  $('#flight-status').textContent=explorer.active?(explorer.orbit?'自由探索 · 环地球巡航':explorer.altitudeHold?`自由探索 · 定高 ${(explorer.targetAltitude/1000).toFixed(1)} km`:'自由探索 · 松手减速'):!tether.attached?'系绳已脱离 · 自由漂流':!tether.enabled?'系绳已关闭':'系绳连接中';
  const range=body.position.distanceTo(station.anchor);$('#station-range').textContent=`距挂点 ${range>=1000?(range/1000).toFixed(1)+' km':range.toFixed(1)+' m'}`;
  $('#flight-basis').textContent=explorer.active?`自身坐标 · ${formatSpeed(explorer.speed)}`:missionGuide.active?'任务引导中 · WASD 可接管':state.drivingMode==='assist'?'轻松驾驶 · 松手减速':`${state.controlMode==='view'?'视角辅助':'自身坐标'} · ${body.thrust} N`;
  $('#flight-guide small').textContent=state.drivingMode==='assist'?'WASD 移动 · R 上升 / F 下降 · E 交互 · 空格急停':'W 后喷前进 · A/D 自身左右 · R 上升 / F 下降 · 空格制动';
  $('#helmet-tether').textContent=mission.stage==='complete'?'AIRLOCK SECURED':explorer.active?'FREE EXPLORATION':!tether.attached?'FREE EVA':tether.enabled?'TETHER ATTACHED':'TETHER OFF';
  $('#release-tether').disabled=!tether.attached||!!state.benchmark;$('#tether').checked=tether.enabled;
  $('#tether').disabled=explorer.active||!!state.benchmark;$('#control-mode').disabled=explorer.active||!!state.benchmark;$('#rewind-button').disabled=explorer.active||!!state.benchmark;

  const messages={warning:'碰撞预警 / DEBRIS APPROACH',incoming:'保持系绳 / INCOMING',impact:'结构撞击 / ARRAY IMPACT',aftermath:'外侧翼板失联 / FREE DRIFT',idle:''};
  $('#event-message').textContent=!tether.attached?'系绳失联 / FREE EVA':messages[info.phase];$('#event-age').textContent=`${Math.max(0,info.age).toFixed(2)} s`;$('#event-progress').value=Math.min(12,Math.max(0,info.age));updateShowcaseUI();
}
function triggerStorm({missionEvent=false}={}){
  if(missionEvent){keys.clear();missionHeld=false;state.rate=1;state.paused=false;storm.trigger(state.time);enterFlight('follow',{resume:false,focus:false});toast('碎片风暴接近 · 冲击时按 B 进入子弹时间 · 脱绳后返回气闸');return;}
  if(opening.active)finishOpening(false);state.sunYaw=0;
  if(state.benchmark)return;gameShell?.screen('playing');if(!chapterTransition)state.chapter=null;missionGuide.cancel();setObservation('off');clearToast();explorer.exit(body);keys.clear();body.reset();state.time=0;state.accumulator=0;state.rate=1;state.paused=false;state.pilotActive=false;
  mission.reset();missionHeld=false;
  const port=new T.Vector3(...(station.profile?.port||[0,.4,2.5])).applyMatrix4(station.group.matrixWorld);
  body.position.copy(port).add(new T.Vector3(0,.6,5.7));body.velocity.set(0,0,0);body.rotation.setFromEuler(new T.Euler(-.08,2.72,0));tether.enabled=true;tether.reset();
  setLatitude(62);setSun(-8);earth.uniforms.uAurora.value=1;$('#aurora').checked=true;earth.uniforms.uCoverage.value=.43;$('#coverage').value=.43;$('#coverage-out').value='.43';
  state.headMode='on';$('#headlights').value='on';storm.trigger(0);history.reset();recordSimulation();state.azimuth=1.05;state.polar=1.35;state.distance=9;state.orbitCamera=true;$('#director-orbit').checked=true;setCamera('director');
  updateVisuals();updateCamera(0);updateDirectorUI();$('#scene-preset').value='storm';reflectionTime=-100;
}
function prepareStormShot(name,targetTime){if(name==='drift'){state.autoRelease=true;$('#storm-release').checked=true;}triggerStorm();const target=targetTime??(name==='impact'?5.28:name==='drift'?9:5.95);state.staging=true;try{while(state.time+FIXED*.5<target)step(FIXED);}finally{state.staging=false;}state.rate=name==='drift'?1:.08;state.paused=name!=='drift';state.orbitCamera=false;$('#director-orbit').checked=false;state.azimuth=name==='impact'?1.05:1.20;state.distance=name==='impact'?8.3:7.1;state.polar=1.38;if(name==='drift')enterFlight('follow',{resume:false});else setCamera('director');updateVisuals();updateCamera(0);updateDirectorUI();$('#scene-preset').value=name;}
function resetScene(){if(state.benchmark)return;storm.reset();tether.enabled=true;state.rate=1;state.paused=false;setPreset('day');updateDirectorUI();}
function setModelMode(mode){
  if(opening.active)finishOpening(false);
  if(state.benchmark)return;
  for(const handle of state.nasaHandles)mode==='nasa'?handle.activate():handle.restore();
  state.modelMode=mode;$('#model-mode').value=mode;configureAttachments();resetFlight();setPreset('day');
}
function setSun(degrees){
  state.sunAngle=Number(degrees);state.lighting=orbitalLighting(state.sunAngle);
  const a=state.sunAngle*Math.PI/180;sunDirection.set(-.2*Math.cos(a),Math.sin(a),-.98*Math.cos(a)).normalize().applyAxisAngle(new T.Vector3(0,1,0),state.sunYaw);
  sun.position.copy(sunDirection).multiplyScalar(90).add(sun.target.position);sun.intensity=state.lighting.sun;
  sun.color.setRGB(1,T.MathUtils.lerp(.36,.96,1-state.lighting.warmth),T.MathUtils.lerp(.10,.87,1-state.lighting.warmth));
  earthshine.intensity=state.lighting.earthshine;scene.environmentIntensity=state.lighting.environment;
  earth.uniforms.uSun.value.copy(sunDirection);astronaut.visorUniforms.uSun.value.copy(sunDirection);astronaut.visorUniforms.uSunIntensity.value=state.lighting.sun/3.1;
  lens.uniforms.uWarmth.value=state.lighting.warmth;
  $('#sun-angle').value=degrees;$('#sun-out').textContent=`${degrees}°`;reflectionTime=-100;
}
function setLatitude(value){state.latitude=+value;earth.setLatitude(state.latitude);$('#latitude').value=value;$('#latitude-out').value=`${Number(value).toFixed(0)}° N`;reflectionTime=-100;}
function resize(){const p=qualityPresets[state.quality];renderer.setPixelRatio(p.dpr);renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();composer.setPixelRatio(p.dpr);composer.setSize(innerWidth,innerHeight);fxaa.uniforms.resolution.value.set(1/(innerWidth*p.dpr),1/(innerHeight*p.dpr));}
function setQuality(name){if(!qualityPresets[name])return;state.quality=name;const p=qualityPresets[name];earth.uniforms.uSteps.value=p.steps;$('#quality').value=name;$('#cloud-steps').value=p.steps;$('#steps-out').value=p.steps;resize();}
function setCamera(mode){
  if(!['cinematic','follow','helmet','closeup','director','intro'].includes(mode))return;if(opening.active&&mode!=='intro')finishOpening(false);if(state.camera!==mode)state.cameraCut=true;state.camera=mode;
  document.body.classList.toggle('helmet',mode==='helmet');document.body.classList.toggle('closeup',mode==='closeup');
  if(['closeup','intro'].includes(mode)&&!closeCubeTarget){closeCubeTarget=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});closeCubeCamera=new T.CubeCamera(.08,1.5e8,closeCubeTarget);scene.add(closeCubeCamera);}
  const texture=['closeup','intro'].includes(mode)?closeCubeTarget.texture:cubeTarget.texture;
  astronaut.visorUniforms.uEnvironment.value=texture;state.glbVisors.forEach(m=>{m.envMap=texture;m.needsUpdate=true;});
  document.querySelectorAll('[data-camera],[data-clean-camera]').forEach(b=>b.classList.toggle('active',(b.dataset.camera||b.dataset.cleanCamera)===mode));reflectionTime=-100;
}
function resetFlight(){missionGuide.cancel();if(opening.active)finishOpening(false);mission.reset();missionHeld=false;explorer.exit(body);body.reset();tether.enabled=true;tether.reset();keys.clear();state.accumulator=0;state.rate=1;state.paused=false;history?.reset();recordSimulation();updateDirectorUI();reflectionTime=-100;toast('宇航员与安全绳已重置');}
function setPreset(name){
  if(name==='intro'){startOpening();return;}if(opening.active)finishOpening(false);state.sunYaw=0;
  if(name==='storm'){triggerStorm();return;}if(['impact','bullet','drift'].includes(name)){prepareStormShot(name);return;}
  if(state.benchmark)return;gameShell?.screen('playing');if(!chapterTransition)state.chapter=null;missionGuide.cancel();setObservation('off');clearToast();explorer.exit(body);keys.clear();body.reset();tether.enabled=true;state.time=0;state.accumulator=0;
  mission.reset();missionHeld=false;
  storm?.reset();state.rate=1;state.pilotActive=false;
  state.azimuth=.48;state.polar=1.31;state.distance=14;
  const polar=name==='night'||name==='portrait';
  state.headMode=state.navMode='auto';$('#headlights').value=$('#navigation').value='auto';
  setLatitude(polar?62:34.4);setSun(polar?-32:name==='sunrise'?-19.65:12);
  earth.uniforms.uAurora.value=+polar;$('#aurora').checked=polar;
  earth.uniforms.uClouds.value=1;$('#clouds').checked=true;
  earth.uniforms.uCoverage.value=polar?.36:name==='sunrise'?.43:.52;$('#coverage').value=earth.uniforms.uCoverage.value;$('#coverage-out').value=earth.uniforms.uCoverage.value.toFixed(2);
  if(polar){
    if(station.profile)body.position.copy(new T.Vector3(...station.profile.port).applyMatrix4(station.group.matrixWorld)).add(new T.Vector3(0,.6,4.8));else body.position.set(4.5,-.45,-6.5);
    body.velocity.set(0,0,0);body.rotation.setFromEuler(new T.Euler(station.profile?-.14:-.2,Math.PI,0));state.azimuth=.82;state.polar=1.27;state.distance=11;
  }
  tether.reset();setCamera(name==='portrait'?'closeup':'follow');updateVisuals();updateCamera(0);reflectionTime=-100;
  $('#scene-preset').value=name;
  history?.reset();recordSimulation();updateDirectorUI();
}
async function replaceAstronautModel(url,options){
  if(opening.active)finishOpening(false);
  armRig?.dispose();armRig=null;
  const old={profile:astronaut.profile,visor:astronaut.visor,proxies:body.collisionProxies,asset:state.assets.emu};
  let result;try{result=await replaceVisual(astronaut.visual,url,options);}catch(error){configureArmRig();throw error;}
  if(options?.nasa){
    let report;try{report=calibrateEMU(result.model,astronaut);}catch(e){result.restore();astronaut.profile=old.profile;astronaut.visor=old.visor;body.collisionProxies=old.proxies;configureArmRig();throw e;}
    body.collisionProxies=report.profile.proxies;state.assets.emu={kind:'NASA EMU',...report,profile:undefined};
    const nasa={visor:astronaut.visor,profile:astronaut.profile,asset:state.assets.emu};const restore=result.restore;
    result.restore=()=>{restore();astronaut.visor=old.visor;astronaut.profile=old.profile;body.collisionProxies=old.proxies;state.assets.emu=old.asset;configureAttachments();};
    result.activate=()=>{astronaut.visual.clear();astronaut.visual.add(result.model);astronaut.visor=nasa.visor;astronaut.profile=nasa.profile;body.collisionProxies=nasa.profile.proxies;state.assets.emu=nasa.asset;configureAttachments();};configureAttachments();return result;
  }
  state.glbVisors=[];
  result.model.traverse(mesh=>{if(mesh.isMesh&&/visor|faceplate|glass/i.test(mesh.name)){for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])if(material.isMeshStandardMaterial){material.envMap=state.camera==='closeup'?closeCubeTarget.texture:cubeTarget.texture;material.color.set(0xf4c56b);material.metalness=1;material.roughness=.08;material.needsUpdate=true;state.glbVisors.push(material);}}});
  const restore=result.restore;result.restore=()=>{restore();state.glbVisors=[];configureArmRig();stableShadows?.install(scene);reflectionTime=-100;};configureArmRig();stableShadows?.install(scene);reflectionTime=-100;return result;
}
async function replaceStationModel(url,options){
  if(opening.active)finishOpening(false);
  const old=station.colliders,prior={position:station.group.position.clone(),scale:station.group.scale.clone(),profile:station.profile,anchor:station.anchor.clone(),stats:station.collisionStats,asset:state.assets.iss};
  const result=await replaceVisual(station.visual,url,options);
  if(options?.nasa){
    let report;try{report=calibrateISS(result.model,station);}catch(e){result.restore();station.group.position.copy(prior.position);station.group.scale.copy(prior.scale);throw e;}
    state.assets.iss={kind:'NASA ISS B',triangles:report.triangles,span:report.span};const nasa={profile:station.profile,colliders:station.colliders,anchor:station.anchor.clone(),stats:station.collisionStats,asset:state.assets.iss},restore=result.restore;
    result.restore=()=>{restore();station.group.position.copy(prior.position);station.group.scale.copy(prior.scale);station.profile=prior.profile;station.anchor.copy(prior.anchor);station.colliders=old;station.collisionStats=prior.stats;state.assets.iss=prior.asset;configureAttachments();};
    result.activate=()=>{station.visual.clear();station.visual.add(result.model);station.group.position.set(8,-2,-20);station.group.scale.setScalar(1);station.profile=nasa.profile;station.anchor.copy(nasa.anchor);station.colliders=nasa.colliders;station.collisionStats=nasa.stats;state.assets.iss=nasa.asset;configureAttachments();};configureAttachments();return result;
  }
  station.colliders=collectStationColliders(result.model,{allMeshes:true});
  const restore=result.restore;result.restore=()=>{restore();station.colliders=old;reflectionTime=-100;};reflectionTime=-100;return result;
}
function updateCamera(dt){
  const pose=astronaut.group,snap=dt===0||state.cameraCut;state.cameraCut=false;
  const orbit=cameraOrbit.update({azimuth:state.azimuth,polar:state.polar,distance:state.distance},dt,snap);
  if(opening.active){
    const shot=state.openingSample||openingFrame(opening.elapsed,astronaut.profile,camera.aspect);
    camera.position.copy(shot.position).applyQuaternion(pose.quaternion).add(pose.position);camera.quaternion.copy(pose.quaternion).multiply(shot.rotation);camera.up.set(0,1,0).applyQuaternion(pose.quaternion);camera.fov=shot.fov;
  }else if(state.camera==='director'){
    look.copy(pose.position);if(!explorer.active)look.lerp(storm.center,.43);look.add(new T.Vector3(0,.45,0));
    const d=orbit.distance*Math.max(1,1.25/camera.aspect),offset=new T.Vector3(Math.sin(orbit.azimuth)*d*Math.sin(orbit.polar),Math.cos(orbit.polar)*d,Math.cos(orbit.azimuth)*d*Math.sin(orbit.polar));
    placeCameraInFrame(camera,look,offset);camera.fov=51;
  }else if(state.camera==='helmet'){
    camera.position.copy(pose.position).add(new T.Vector3(...(astronaut.profile?.eye||[0,.97,.37])).applyQuaternion(pose.quaternion));
    const aim=mission.aimPoint.clone().sub(pose.position).applyQuaternion(pose.quaternion.clone().invert()).sub(new T.Vector3(...(astronaut.profile?.eye||[0,.97,.37]))),workTilt=mission.poseBlend*T.MathUtils.clamp(Math.atan2(aim.y,Math.max(.2,aim.z)),-.55,.35)*T.MathUtils.smoothstep(aim.z,.05,.3);
    camera.quaternion.copy(pose.quaternion).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI)).multiply(new T.Quaternion().setFromEuler(new T.Euler(workLook.pitch+workTilt,workLook.yaw,0,'YXZ')));camera.up.set(0,1,0).applyQuaternion(pose.quaternion);camera.fov=76;
  }else if(state.camera==='closeup'){
    const head=pose.position.clone().add(new T.Vector3(...(astronaut.profile?.head||[0,.96,.2])).applyQuaternion(pose.quaternion));
    const preferred=new T.Vector3(...(storm?.active?[-.32,.08,.92]:(astronaut.profile?.closeOffset||[.55,.12,1.5]))),offset=safePortraitOffset(head,pose.quaternion,preferred,flightColliders(),snap?null:portraitOffset);portraitOffset=offset;
    placeCameraInFrame(camera,head,offset,pose.quaternion);camera.fov=offset.distanceTo(preferred)<.001?37:50;
  }else{
    const drift=state.camera==='cinematic'&&state.orbitCamera?state.time*.018+Math.sin(state.time*.09)*.025:0;
    const overview=state.camera==='cinematic'&&station.profile&&!explorer.active;
    const a=orbit.azimuth+drift,p=orbit.polar,d=orbit.distance*(overview?4.6:1)*Math.max(1,1.6/camera.aspect);
    const relative=state.pilotActive&&state.camera==='follow';
    const offset=relative?new T.Vector3(-Math.sin(a)*Math.sin(p)*d,Math.cos(p)*d,-Math.cos(a)*Math.sin(p)*d):new T.Vector3(Math.sin(a)*Math.sin(p)*d,Math.cos(p)*d,Math.cos(a)*Math.sin(p)*d);
    const targetOffset=new T.Vector3(0,.2,-.5);if(relative)targetOffset.applyQuaternion(pose.quaternion);
    look.copy(pose.position).add(targetOffset);if(overview)look.lerp(station.colliders[0].bounds.getCenter(new T.Vector3()),.55);
    placeCameraInFrame(camera,look,offset,relative?pose.quaternion:undefined);camera.fov=48;
  }
  const shock=storm?.shock||0,viewTime=state.time+(!state.paused&&state.rate>0?state.accumulator:0);camera.position.add(new T.Vector3(Math.sin(viewTime*63),Math.sin(viewTime*47+.7),0).multiplyScalar(.025*shock));camera.quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.sin(viewTime*39)*.007*shock));
  if(state.camera==='director')for(let i=0;i<2;i++)for(const collider of station.colliders){const hit=sphereContact(camera.position,.32,collider);if(hit)camera.position.addScaledVector(hit.normal,hit.depth+.005);}
  camera.far=Math.max(1.5e8,camera.position.distanceTo(EARTH_CENTER)*3+6e7);camera.updateProjectionMatrix();
  // Analytic Earth occlusion for flare, because the atmosphere pass doesn't write depth.
  const o=camera.position.clone().sub(EARTH_CENTER),clearance=Math.asin(T.MathUtils.clamp(o.clone().normalize().dot(sunDirection),-1,1))+Math.acos(Math.min(1,EARTH_RADIUS/o.length()));
  let visibility=T.MathUtils.smoothstep(clearance,-.27*Math.PI/180,.27*Math.PI/180);
  camera.updateMatrixWorld(true);
  solarScreen.copy(sunDirection).multiplyScalar(1e7).add(camera.position).project(camera);
  if(!$('#bloom').checked||solarScreen.z>=1||Math.abs(solarScreen.x)>1.2||Math.abs(solarScreen.y)>1.2)visibility=0;
  if(visibility>0){sunRaycaster.set(camera.position,sunDirection);sunRaycaster.far=250;const blocked=station.colliders[0]?.kind==='mesh'?station.colliders[0].raycast(camera.position,sunDirection,250):sunRaycaster.intersectObject(station.visual,true).length;if(blocked||astronaut.visual.visible&&sunRaycaster.intersectObject(astronaut.visual,true).length||armRig?.group.visible&&sunRaycaster.intersectObject(armRig.group,true).length||platform?.configured&&sunRaycaster.intersectObject(platform.group,true).length)visibility=0;}
  lens.uniforms.uSunScreen.value.set(solarScreen.x*.5+.5,solarScreen.y*.5+.5);lens.uniforms.uVisibility.value=visibility;lens.uniforms.uAspect.value=camera.aspect;
}
function input(){const down=k=>keys.has(k)?1:0,axes={x:down('KeyD')-down('KeyA'),y:down('KeyR')-down('KeyF'),z:down('KeyW')-down('KeyS')};return {...translationInput(axes,camera.quaternion,body.rotation,explorer.active?'body':state.controlMode),pitch:down('ArrowDown')-down('ArrowUp'),yaw:down('ArrowLeft')-down('ArrowRight'),roll:down('KeyQ')-down('KeyE'),brake:keys.has('Space'),boost:keys.has('ShiftLeft')||keys.has('ShiftRight'),stabilize:state.attitudeAssist,angularDamping:12};}
function step(dt){
  platform?.armAfterLeaving(body.position);const colliders=flightColliders();
  if(explorer.active){
    const before=body.position.clone();let blocked=false;explorer.step(dt,body,input());
    // Swept centre query prevents high exploration speeds tunnelling through station hulls.
    const delta=body.position.clone().sub(before),distance=delta.length();
    if(distance>1e-8){const direction=delta.clone().normalize();let closest=null;for(const collider of colliders){
      let hit;if(collider.kind==='mesh')hit=collider.raycast(before,direction,distance+1.1);
      else{const point=new T.Ray(before,direction).intersectBox(collider.bounds.clone().expandByScalar(1.1),new T.Vector3());if(point){const d=point.distanceTo(before);if(d<=distance+1.1)hit={distance:d};}}
      if(hit&&(!closest||hit.distance<closest.distance))closest=hit;
    }if(closest){body.position.copy(before).addScaledVector(direction,Math.max(0,closest.distance-1.1));body.velocity.set(0,0,0);explorer.orbit=false;blocked=true;}}
    const contact=resolveContacts(body,colliders);state.contacts=contact.contacts;state.maxImpulse=contact.maxImpulse;
    if(explorer.altitudeHold&&(blocked||contact.contacts))explorer.captureAltitude(body);
    state.time+=dt;return;
  }
  const next=state.time+dt;if(storm?.kick(state.time,next))reflectionTime=-100;storm?.update(next);
  if(storm?.active&&state.autoRelease&&tether.attached&&next-storm.startTime>=RELEASE_TIME)releaseTether(false,next);
  const manual=input(),moving=!!(manual.x||manual.y||manual.z||manual.pitch||manual.yaw||manual.roll||manual.brake||(drag?.button===2&&state.camera!=='helmet'));
  if(moving)missionGuide.cancel();let automatic=missionGuide.update(body,mission,dt);
  if(automatic?.arrived){missionGuide.cancel();automatic=null;toast('已到达交互范围 · 看向面板，按 E 或直接点击操作');}
  if(missionGuide.active&&missionGuide.elapsed>35){missionGuide.cancel();toast('接近受阻 · 可手动调整位置后再点任务按钮');}
  const assisted=!state.staging&&!state.benchmark&&state.pilotActive&&state.drivingMode==='assist'&&(!storm.active||storm.age>RELEASE_TIME+3||moving),controls=automatic?.controls||(assisted?assistedFlight(body,manual):manual),request=!!automatic?.request||keys.has('KeyC')||missionHeld||mission.workGoal>0,guided=mission.driveContact(body,dt,request||mission.panelHeld,moving);
  if(mission.stage==='complete')mission.secure(body,dt);else if(!guided)body.step(dt,controls);tether.step(dt);
  updateArmPose(body.position,body.rotation,state.time+dt);
  const contact=resolveContacts(body,flightColliders());state.contacts=contact.contacts;state.maxImpulse=contact.maxImpulse;
  if(tether.attached)tether.points[tether.count].copy(tether.endpoint());
  state.time+=dt;
  const previousGoal=mission.workGoal,event=mission.step(dt,{position:body.position,velocity:body.velocity,forward:new T.Vector3(0,0,1).applyQuaternion(body.rotation),interact:request&&!moving,tetherAttached:tether.attached,contactReady:mission.contactReady&&(!armRig||armSample.error<.04)});
  if(previousGoal>0&&mission.workGoal===0&&mission.stage==='approach')toast(`${Math.round(previousGoal*4)} 号模块已恢复 · 按 E 更换下一个`);
  if(mission.interacting){body.velocity.multiplyScalar(Math.exp(-12*dt));body.angularVelocity.multiplyScalar(Math.exp(-12*dt));}
  if(event==='repaired'){missionGuide.cancel();missionHeld=false;reflectionTime=-100;toast('电源模块已恢复 · 轨道雷达检测到高速碎片');}
  if(event==='storm')triggerStorm({missionEvent:true});
  if(event==='return'){missionHeld=false;toast('系绳已断开 · 返回气闸扶手旁，按 E 锁定 · Enter 可辅助接近');}
  if(event==='complete'){missionGuide.cancel();body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);missionHeld=false;toast(`气闸锁定，EVA 完成 · 用时 ${Math.round(mission.duration)} 秒 · M 重玩，U 自由探索`);}
  recordSimulation();
}
function updateVisuals(){
  if(opening.active||mission.stage==='idle'){workLook.yaw=workLook.pitch=0;}else if(!mission.engaged&&(workLook.yaw||workLook.pitch)){const half=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI);body.rotation.multiply(half).multiply(new T.Quaternion().setFromEuler(new T.Euler(workLook.pitch,workLook.yaw,0,'YXZ'))).multiply(half.clone().invert()).normalize();workLook.yaw=workLook.pitch=0;}
  astronaut.group.position.copy(body.position);astronaut.group.quaternion.copy(body.rotation);astronaut.visual.visible=state.camera!=='helmet';
  const visualTime=state.time+(!state.paused&&state.rate>0?state.accumulator:0),shock=storm?.shock||0,t=visualTime;astronaut.group.position.addScaledVector(body.velocity,visualTime-state.time).add(new T.Vector3(Math.sin(t*.71)*.012,Math.sin(t*.93)*.018,0));astronaut.group.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(.008*Math.sin(t*.8)+shock*.018*Math.sin(t*15),.006*Math.sin(t*.62),.009*Math.sin(t*.74)+shock*.018*Math.cos(t*19))));
  if(opening.active){
    state.openingSample=openingFrame(opening.elapsed,astronaut.profile,camera.aspect);const held=anchoredOpeningPose(openingBase.position,openingBase.rotation,openingBase.grip,opening.elapsed);
    astronaut.group.position.copy(held.position);astronaut.group.quaternion.copy(held.rotation);astronaut.visual.visible=!state.openingSample.hideSuit;
    $('#opening-progress').style.transform=`scaleX(${state.openingSample.progress})`;document.body.style.setProperty('--opening-helmet',state.openingSample.helmetOpacity);
    document.body.style.setProperty('--opening-bars',1-T.MathUtils.smoothstep(state.openingSample.progress,.9,1));
    const captions={grip:'离地四百公里。',reveal:'地球，就在眼前。',helmet:'即将接管 · U 自由探索 · T 保持高度'};$('#opening-caption').textContent=captions[state.openingSample.phase];
  }
  if(explorer.active&&explorer.altitudeHold){
    const normal=astronaut.group.position.clone().sub(EARTH_CENTER).normalize(),before=body.position.clone().sub(EARTH_CENTER).normalize();
    const radius=Math.max(EARTH_RADIUS+explorer.minimumAltitude,explorer.holdRadius+explorer.climbSpeed*(visualTime-state.time));
    astronaut.group.position.copy(EARTH_CENTER).addScaledVector(normal,radius);astronaut.group.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(before,normal));
  }
  updateArmPose(astronaut.group.position,astronaut.group.quaternion,visualTime);if(armRig)armRig.group.visible=!opening.active||!state.openingSample.hideSuit;
  stars.position.copy(astronaut.group.position);updateLocalLighting();
  ropeLine.update();ropeLine.visible=tether.enabled;
  practicals.update(state.time,state.lighting.night,state.headMode,state.navMode);
  storm?.update(visualTime);audio.update(visualTime,storm?.age??-1,state.rate,state.paused);
  earth.uniforms.uTime.value=visualTime;debris.uniforms.uTime.value=visualTime;plume.uniforms.uTime.value=visualTime;
  const target=Math.min(1,body.lastForce.length()/body.thrust);plume.uniforms.uPower.value+=(target-plume.uniforms.uPower.value)*.3;
  if(body.lastForce.lengthSq()>.001){const d=plume.uniforms.uDirection.value.copy(body.lastForce).negate().applyQuaternion(body.rotation.clone().invert()).normalize(),back=astronaut.profile?-.82:-.56;
    plume.uniforms.uOrigin.value.set(Math.abs(d.x)>.45?Math.sign(d.x)*.42:0,Math.abs(d.y)>.55?(d.y>0?.72:-.25):.28,back+(d.z>.55?.16:0));}
  dataLayer.update(state.time);
  missionKit?.update(missionStatus(),visualTime);
  observer?.update(state.observation,{rig:armRig,sample:armSample,astronaut,tether,tetherMesh:ropeLine,dt:FIXED});
}
function missionStatus(){return mission.status(body.position,body.velocity,new T.Vector3(0,0,1).applyQuaternion(body.rotation));}
function updateArmPose(position,rotation,time){
  if(!armRig)return;let targets=null,blend=mission.poseBlend;
  if(opening.active&&openingBase){targets=armRig.rest.map((a,i)=>{const p=new T.Vector3(...a.grip);if(i===1){const release=Math.sin(Math.PI*T.MathUtils.clamp((opening.elapsed-1.6)/1.2,0,1));p.add(new T.Vector3(0,release*.045,-release*.09));}return p.applyQuaternion(openingBase.rotation).add(openingBase.position);});blend=1;}
  else if(mission.stage!=='idle'&&blend>0)targets=missionKit.handTargets(mission.stage,mission.repairProgress);
  armSample=armRig.pose({position,rotation,targets,blend,time,shock:storm?.shock||0,opening:opening.active});armSample.targets=targets;armSample.blend=blend;
}
function updateMissionUI(){
  const s=missionStatus(),nearIdle=s.stage==='idle'&&s.distance<2.5,visible=(s.stage!=='idle'||nearIdle)&&!opening.active&&!state.benchmark;$('#mission-panel').hidden=!visible;document.body.classList.toggle('mission-active',visible);
  $('#mission-target').hidden=!visible||['warning','storm','complete'].includes(s.stage);$('#scene-interact').hidden=true;
  if(!visible)return;
  const panelBottom=state.clean&&$('#clean-controls').classList.contains('expanded')?`${Math.ceil($('#clean-controls').getBoundingClientRect().height)+32}px`:'';if($('#mission-panel').style.bottom!==panelBottom)$('#mission-panel').style.bottom=panelBottom;
  const returning=s.stage==='return',complete=s.stage==='complete',danger=['warning','storm'].includes(s.stage);
  const awaitingRelease=s.stage==='storm'&&storm.age>=RELEASE_TIME&&tether.attached;
  const workIndex=Math.min(4,Math.floor(s.repairProgress*4+1e-7)+1),action=s.workGoal>0?'取消当前操作':returning?'锁定气闸':`更换 ${workIndex} 号模块`;
  $('#mission-guide').hidden=danger||complete||nearIdle||s.reachable&&!missionGuide.active;$('#mission-guide').textContent=missionGuide.active?'停止辅助接近':returning?'辅助靠近气闸 ↵':'辅助靠近维修面板 ↵';$('#mission-guide').setAttribute('aria-pressed',String(missionGuide.active));$('#mission-easy-hint').hidden=danger||complete;$('#mission-easy-hint').textContent=s.reachable?(s.workGoal>0?'正在操作 · E 或移动可中断':'已在交互范围 · 按 E 或直接点击场景中的面板'):missionGuide.active?'正在辅助接近 · 到位后按 E 操作':'找到四个金色模块的维修板，靠近后按 E；也可辅助接近。';
  $('#mission-step').textContent=complete?'EVA COMPLETE':returning?'03 / RETURN':danger?'02 / SURVIVE':'01 / RESTORE';$('#mission-objective').textContent=s.title;
  $('#mission-detail').textContent=complete?`用时 ${Math.round(s.duration)} 秒 · 组件供电恢复 · 宇航员安全返回`:danger?(awaitingRelease?'系绳仍连接 · G 手动脱离，开始返航':'B 可看慢动作 · 脱绳后可辅助返航'):`${s.distance.toFixed(1)} m · ${s.speed.toFixed(2)} m/s · ${s.contactReady?'已抓牢扶手':missionGuide.active?'任务引导中':s.engaged?(s.panelHeld?'正在抓稳扶手':'靠拢扶手 · 继续按住 C'):s.ready?'已到交互范围':state.drivingMode==='assist'?'轻松驾驶 · 松手减速':s.distance>(returning?1.5:1.45)?'W 接近，空格制动':s.speed>(returning?.65:.8)?'空格减速后交互':'N 朝向目标'}`;
  $('#module-progress').hidden=returning||complete;moduleStates(s.repairProgress,s.stage).forEach((value,i)=>{const item=$('#module-progress').children[i];item.dataset.state=value;item.setAttribute('aria-label',`${i+1}号模块：${value==='done'?'已恢复':value==='active'?'当前操作':'等待'}`);});
  $('#mission-interact').hidden=danger||complete||state.drivingMode==='assist'&&!s.reachable;$('#mission-interact').disabled=state.drivingMode==='assist'?!s.reachable:!s.ready;$('#mission-interact').textContent=state.drivingMode==='assist'?`E · ${action}`:`按住 C ${returning?'锁定气闸':'更换模块'}`;$('#mission-aim').hidden=danger||complete;$('#mission-restart').hidden=!complete;$('#mission-meter').value=complete?1:danger?1:s.progress;
  if($('#mission-target').hidden)return;
  const point=mission.aimPoint.clone().project(camera),local=mission.aimPoint.clone().sub(camera.position).applyQuaternion(camera.quaternion.clone().invert()),behind=local.z>=0;
  const x=behind?(local.x>=0?innerWidth-95:95):T.MathUtils.clamp((point.x*.5+.5)*innerWidth,95,innerWidth-95),y=behind?innerHeight*.48:T.MathUtils.clamp((-point.y*.5+.5)*innerHeight,190,innerHeight-210);
  $('#mission-target').style.left=`${x}px`;$('#mission-target').style.top=`${y}px`;$('#mission-target').classList.toggle('offscreen',behind||Math.abs(point.x)>.85||Math.abs(point.y)>.75);$('#mission-target').classList.toggle('reachable',s.reachable);
  $('#mission-target-label').textContent=behind?'目标在身后 · 转向或按 N':`${returning?'气闸扶手':'维修面板'} · ${s.distance.toFixed(1)} m${s.reachable?'':s.distance>2.05?' · 靠近后按 E':s.speed>1.2?' · 松手减速':' · 绕到正面'}`;
  $('#scene-interact').hidden=behind||s.distance>2.5;$('#scene-interact').disabled=!s.reachable;$('#scene-interact').textContent=`E · ${action}${s.workGoal>0?'': ' / 点击面板'}`;
  if(innerWidth<=750&&!$('#scene-interact').hidden){
    const bounds=$('#mission-target').getBoundingClientRect(),panels=[$('#mission-panel'),$('#demo-strip'),...($('#clean-controls').classList.contains('expanded')?[$('#clean-toolbar')]:[])].filter(el=>!el.hidden).map(el=>el.getBoundingClientRect()),half=bounds.height/2,left=T.MathUtils.clamp(x,bounds.width/2+8,innerWidth-bounds.width/2-8);
    const options=[y,panels[0].top-half-12,panels[0].bottom+half+12,innerHeight*.45];
    const clear=top=>top-half>130&&top+half<innerHeight-12&&panels.every(p=>left+bounds.width/2<p.left||left-bounds.width/2>p.right||top+half<p.top-5||top-half>p.bottom+5);
    $('#mission-target').style.left=`${Math.round(left/2)*2}px`;$('#mission-target').style.top=`${Math.round((options.find(clear)??y)/2)*2}px`;
  }
}
function updateReflection(){
  if(!state.reflection)return;
  const visible=astronaut.visual.visible,ropeVisible=ropeLine.visible,plumeVisible=plume.points.visible;
  const armsVisible=armRig?.group.visible;if(armRig)armRig.group.visible=false;
  const observation=earth.uniforms.uObservation.value,observerVisible=observer.group.visible;earth.uniforms.uObservation.value=0;observer.group.visible=false;
  astronaut.visual.visible=false;ropeLine.visible=false;plume.points.visible=false;
  practicals.lamps.forEach(m=>m.visible=false);
  const probe=['closeup','intro'].includes(state.camera)?closeCubeCamera:cubeCamera;
  for(const face of probe.children)if(face.isPerspectiveCamera&&face.far<camera.far){face.far=camera.far;face.updateProjectionMatrix();}
  probe.position.copy(astronaut.group.position).add(new T.Vector3(...(astronaut.profile?.probe||[0,.95,.2])).applyQuaternion(astronaut.group.quaternion));
  // ShaderMaterial cameraPosition follows each cube face; all Earth rays stay world-correct.
  renderer.shadowMap.needsUpdate=true;probe.update(renderer,scene);
  astronaut.visual.visible=visible;ropeLine.visible=ropeVisible;plume.points.visible=plumeVisible;practicals.lamps.forEach(m=>m.visible=true);
  if(armRig)armRig.group.visible=armsVisible;
  earth.uniforms.uObservation.value=observation;observer.group.visible=observerVisible;
  reflectionTime=performance.now()*.001;
}
function frame(now){
  const wallDt=(now-lastTime)*.001,dt=Math.min(wallDt,.1);lastTime=now;
  const openingDone=opening.active&&!document.hidden?opening.tick(dt):false;
  if(!opening.active&&!state.paused){if(state.rate<0){if(!history.rewind(dt*-state.rate,readSimulation)){state.paused=true;updateDirectorUI();}}else{state.accumulator+=dt*state.rate;let substeps=0;while(state.accumulator>=FIXED&&substeps<12){step(FIXED);state.accumulator-=FIXED;substeps++;}}}
  if(state.screen==='title')state.azimuth+=dt*.012;
  if(state.camera==='director'&&state.orbitCamera&&!state.benchmark)state.azimuth+=dt*(state.rate===.08?.19:storm.active&&storm.age<5.2?.025:.10);
  updateVisuals();updateCamera(dt);updateMissionUI();
  renderer.info.reset();renderer.info.autoReset=false;
  if(now*.001-reflectionTime>=((['closeup','intro'].includes(state.camera)||storm?.active&&storm.age>=3&&storm.age<9)?.125:.25)||reflectionTime<0)updateReflection();
  renderer.shadowMap.needsUpdate=true;composer.render();drawCalls=renderer.info.render.calls;
  if(openingDone)finishOpening($('#showcase').hidden);
  statsFrames++;statsTime+=wallDt;state.frames++;
  if(now-(state.lastHUD||0)>100){updateDirectorUI();state.lastHUD=now;}
  if(statsTime>=.5){state.fps=statsFrames/statsTime;state.ms=statsTime*1000/statsFrames;statsTime=0;statsFrames=0;updateTelemetry();}
  benchmarkTick(now,wallDt*1000);
  requestAnimationFrame(frame);
}
function updateTelemetry(){
  $('#asset-label').innerHTML=state.modelMode==='nasa'?'NASA / ISS + EMU<br><small>国际空间站 / 官方离线模型</small>':'HORIZON STATION<br><small>轨道实验站 / 程序化构建</small>';
  $('#velocity').innerHTML=`${body.velocity.length().toFixed(2)} <small>m/s</small>`;
  $('#altitude').innerHTML=`${((body.position.distanceTo(EARTH_CENTER)-EARTH_RADIUS)/1000).toFixed(1)} <small>km</small>`;
  $('#helmet-speed').textContent=formatSpeed(body.velocity.length());
  const tension=tether.tension;$('#tension').innerHTML=!tether.attached?'FREE <small>已脱离</small>':!tether.enabled?'OFF <small>已关闭</small>':tension>1?`${tension.toFixed(0)} <small>N 拉力</small>`:'SLACK <small>松弛</small>';
  $('#fps').innerHTML=`${Math.round(state.fps)} <small>FPS</small>`;$('#frame-ms').textContent=`${state.ms.toFixed(1)} ms`;$('#draw-calls').textContent=drawCalls;
  if(mission.stage==='complete'){$('#tension').innerHTML='SECURED <small>气闸锁定</small>';$('#helmet-tether').textContent='AIRLOCK SECURED';}
  $('#cube-status').textContent=['closeup','intro'].includes(state.camera)?'256² · 8 Hz':storm.active&&storm.age>=3&&storm.age<9?'128² · 8 Hz':'128² · 4 Hz';$('#earthshine-power').textContent=state.lighting.earthshine.toFixed(3);
  const t=Math.floor(state.time),pad=n=>String(n).padStart(2,'0');$('#clock').textContent=`T+ ${pad(Math.floor(t/3600))}:${pad(Math.floor(t/60)%60)}:${pad(t%60)}`;
  $('#viewport').dataset.telemetry=JSON.stringify({attitudeAssist:state.attitudeAssist,initialAltitudeKM:state.initialAltitudeKM,intro:{active:opening.active,elapsed:opening.elapsed,duration:opening.duration,phase:state.openingSample?.phase||null},gripAnchor:openingBase?openingBase.grip.clone().applyQuaternion(astronaut.group.quaternion).add(astronaut.group.position).toArray():null,visualPosition:astronaut.group.position.toArray(),cameraBodyDistance:camera.position.distanceTo(astronaut.group.position),programs:renderer.info.programs.length,altitudeHold:explorer.altitudeHold,targetAltitude:explorer.targetAltitude,verticalSpeed:body.velocity.dot(body.position.clone().sub(EARTH_CENTER).normalize()),exploring:explorer.active,exploreOrbit:explorer.orbit,exploreSpeed:explorer.speed,altitude:body.position.distanceTo(EARTH_CENTER)-EARTH_RADIUS,thrustLocal:body.lastForce.clone().applyQuaternion(body.rotation.clone().invert()).toArray(),exhaustLocal:plume.uniforms.uDirection.value.toArray(),time:state.time,timeRate:state.rate,paused:state.paused,historySeconds:history.duration,storm:storm.status(),camera:state.camera,cameraPosition:camera.position.toArray(),cameraQuaternion:camera.quaternion.toArray(),bodyQuaternion:body.rotation.toArray(),position:body.position.toArray(),velocity:body.velocity.toArray(),angularVelocity:body.angularVelocity.toArray(),fuel:body.fuel,tension:tether.tension,tetherAttached:tether.attached,tetherEnabled:tether.enabled,tetherDetachedAt:tether.detachedAt,ropeEndpoint:tether.points[tether.count].toArray(),stationDistance:body.position.distanceTo(station.anchor),controlMode:state.controlMode,flightProfile:state.flightProfile,thrust:body.thrust,pilotActive:state.pilotActive,maxStretch:tether.maxStretch(),fps:state.fps,frameMs:state.ms,cloudSteps:earth.uniforms.uSteps.value,aurora:!!earth.uniforms.uAurora.value,latitude:state.latitude,earthshine:state.lighting.earthshine,environment:scene.environmentIntensity,...practicals.status(),colliders:station.collisionStats?.leaves||station.colliders.length,collisionStats:station.collisionStats,modelMode:state.modelMode,assets:state.assets,assetErrors:state.assetErrors,contacts:state.contacts,shaderErrors:state.errors,logDepth:renderer.capabilities.logarithmicDepthBuffer,benchmark:state.benchmarkResults,resolution:[renderer.domElement.width,renderer.domElement.height],gpu:state.gpu,visibility:document.visibilityState});
}
function togglePause(){state.paused=!state.paused;keys.clear();if(state.attitudeAssist)body.angularVelocity.set(0,0,0);updateDirectorUI();}
function toggleLab(){const open=$('#lab').hidden;if(open&&!$('#showcase').hidden)toggleShowcase(false);$('#lab').hidden=!open;$('#lab-button').setAttribute('aria-expanded',open);document.body.classList.toggle('lab-open',open);}
function showCleanTools(open){clearTimeout(cleanToolsTimer);$('#clean-controls').classList.toggle('expanded',open);$('#clean-toolbar').inert=!open;$('#clean-reveal').setAttribute('aria-expanded',String(open));}
function hideCleanToolsAfter(delay=800){clearTimeout(cleanToolsTimer);cleanToolsTimer=setTimeout(()=>{const root=$('#clean-controls');if(!root.matches(':hover')&&!root.contains(document.activeElement))showCleanTools(false);},delay);}
function toggleClean(){
  state.clean=!state.clean;document.body.classList.toggle('clean',state.clean);$('#clean-controls').hidden=!state.clean;$('#clean-button').setAttribute('aria-pressed',String(state.clean));
  document.querySelectorAll('.overlay,#lab,#help').forEach(el=>el.inert=state.clean||opening.active);
  if(state.clean){setObservation('off');$('#help').hidden=true;if(!$('#lab').hidden)toggleLab();showCleanTools(true);hideCleanToolsAfter(3200);}
  else{showCleanTools(false);focusFlight();}
}
function bindUI(){
  $('#scene-interact').onclick=interactMission;
  $('#driving-mode').onchange=e=>setDrivingMode(e.target.value);$('#clean-driving-mode').onclick=()=>setDrivingMode(state.drivingMode==='assist'?'expert':'assist');$('#mission-guide').onclick=toggleMissionGuide;setDrivingMode('assist');
  for(const chapter of SHOWCASE_CHAPTERS){const button=document.createElement('button');button.dataset.chapter=chapter.id;const strong=document.createElement('strong'),small=document.createElement('small'),span=document.createElement('span');strong.textContent=chapter.title;small.textContent=chapter.duration;span.textContent=chapter.description;button.append(strong,small,span);button.onclick=()=>startChapter(chapter.id);$('#showcase-chapters').append(button);}
  $('#showcase-button').onclick=$('#clean-showcase').onclick=$('#opening-showcase').onclick=$('#demo-menu').onclick=()=>toggleShowcase(true);$('#close-showcase').onclick=()=>toggleShowcase(false);
  $('#demo-prev').onclick=()=>startChapter(chapterAt(state.chapter,-1).id);$('#demo-next').onclick=()=>startChapter(chapterAt(state.chapter,1).id);
  $('#demo-exit').onclick=()=>{state.chapter=null;setObservation('off');updateShowcaseUI();focusFlight();};
  $('#observation-mode').onchange=e=>setObservation(e.target.value);$('#observation-focus').onclick=focusObservation;
  $('#observation-off').onclick=$('#observation-hud-off').onclick=()=>setObservation('off');$('#observation-pause').onclick=$('#demo-pause').onclick=()=>togglePause();
  $('#observation-steps').oninput=e=>{earth.uniforms.uSteps.value=+e.target.value;$('#cloud-steps').value=e.target.value;$('#steps-out').value=e.target.value;updateShowcaseUI();};setObservation('off');
  $('#attitude-assist').onchange=e=>{state.attitudeAssist=e.target.checked;if(state.attitudeAssist)body.angularVelocity.set(0,0,0);focusFlight();};
  const applyHeight=input=>{if(!input.checkValidity()){input.reportValidity();return;}applyInitialAltitude(input.value);};
  document.querySelectorAll('[data-apply-start-altitude]').forEach(button=>button.onclick=()=>applyHeight(document.getElementById(button.dataset.applyStartAltitude)));
  document.querySelectorAll('[data-start-altitude]').forEach(input=>{input.addEventListener('input',()=>{document.querySelectorAll('[data-start-altitude]').forEach(other=>{if(other!==input)other.value=input.value;});});input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();applyHeight(input);}});});
  $('#skip-intro').onclick=()=>finishOpening();
  $('#replay-opening').onclick=()=>startOpening();
  $('#mission-button').onclick=$('#mission-restart').onclick=$('#clean-mission').onclick=startMission;
  $('#mission-aim').onclick=()=>aimMissionTarget();
  const holdButton=$('#mission-interact');holdButton.onclick=()=>{if(state.drivingMode==='assist')interactMission();};holdButton.addEventListener('pointerdown',e=>{if(state.drivingMode==='assist')return;e.preventDefault();if(!holdButton.disabled){missionHeld=true;holdButton.setPointerCapture(e.pointerId);}});for(const event of ['pointerup','pointercancel','lostpointercapture'])holdButton.addEventListener(event,()=>{missionHeld=false;});
  $('#altitude-hold').onclick=$('#clean-altitude-hold').onclick=()=>setAltitudeHold();
  $('#clean-reveal').onclick=()=>showCleanTools(true);$('#clean-exit').onclick=toggleClean;
  $('#clean-controls').addEventListener('pointerenter',()=>showCleanTools(true));$('#clean-controls').addEventListener('pointerleave',()=>hideCleanToolsAfter());
  $('#clean-controls').addEventListener('focusin',()=>showCleanTools(true));$('#clean-controls').addEventListener('focusout',()=>hideCleanToolsAfter());
  $('#clean-explore').onclick=enterExplore;$('#clean-home').onclick=()=>exploreDestination('station');
  $('#clean-pause').onclick=()=>{togglePause();focusFlight();};$('#clean-storm').onclick=triggerStorm;$('#clean-bullet').onclick=()=>$('#bullet-button').click();
  $('#clean-slower').onclick=()=>{explorer.setSpeed(explorer.speedIndex-1);updateDirectorUI();focusFlight();};$('#clean-faster').onclick=()=>{explorer.setSpeed(explorer.speedIndex+1);updateDirectorUI();focusFlight();};
  $('#explore-button').onclick=enterExplore;$('#explore-orbit').onclick=toggleExploreOrbit;
  $('#explore-speed').onchange=e=>{explorer.setSpeed(+e.target.value);focusFlight();};
  $('#explore-panorama').onclick=()=>exploreDestination('panorama');$('#explore-home').onclick=()=>exploreDestination('station');
  $('#pilot-button').onclick=()=>enterFlight(state.camera==='helmet'?'follow':'helmet',{resume:false});
  $('#release-tether').onclick=()=>releaseTether();
  $('#storm-release').onchange=e=>state.autoRelease=e.target.checked;
  $('#control-mode').onchange=e=>{state.controlMode=e.target.value;history.reset();recordSimulation();};
  $('#flight-profile').onchange=e=>setFlightProfile(e.target.value);
  $('#storm-button').onclick=triggerStorm;$('#bullet-button').onclick=()=>{setTimeRate(state.rate===.08?1:.08);if(storm.active)setCamera('director');};$('#normal-button').onclick=()=>setTimeRate(1);$('#rewind-button').onclick=()=>setTimeRate(state.rate<0?1:-1.6);$('#director-pause').onclick=togglePause;$('#scene-reset').onclick=resetScene;
  $('#director-orbit').onchange=e=>state.orbitCamera=e.target.checked;
  $('#audio-button').onclick=async()=>{try{const enabled=await audio.toggle();$('#audio-button').setAttribute('aria-pressed',String(enabled));$('#audio-button').setAttribute('aria-label',enabled?'关闭声音':'开启声音');$('#audio-button').title=enabled?'关闭声音':'开启声音';}catch{toast('浏览器尚未启用音频，请再点一次声音开关');}};
  $('#lab-button').onclick=toggleLab;$('#close-lab').onclick=toggleLab;$('#clean-button').onclick=toggleClean;
  $('#help-button').onclick=()=>$('#help').hidden=!$('#help').hidden;$('#close-help').onclick=()=>$('#help').hidden=true;
  $('#begin-flight').onclick=()=>enterFlight('helmet');$('#pause-button').onclick=togglePause;$('#reset-flight').onclick=resetFlight;
  document.querySelectorAll('[data-camera],[data-clean-camera]').forEach(b=>b.onclick=()=>{const mode=b.dataset.camera||b.dataset.cleanCamera;if(['helmet','follow'].includes(mode))enterFlight(mode,{resume:false});else{state.pilotActive=false;setCamera(mode);focusFlight();}});
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(t=>t.classList.toggle('active',t===b));document.querySelectorAll('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==b.dataset.tab);});
  $('#quality').onchange=e=>setQuality(e.target.value);
  $('#model-mode').value=state.modelMode;$('#model-mode').onchange=e=>setModelMode(e.target.value);
  $('#scene-preset').onchange=e=>{setPreset(e.target.value);focusFlight();};
  $('#latitude').oninput=e=>setLatitude(e.target.value);
  $('#aurora').onchange=e=>{earth.uniforms.uAurora.value=+e.target.checked;if(e.target.checked&&state.latitude<55)setLatitude(67);reflectionTime=-100;};
  $('#jitter').onchange=e=>earth.uniforms.uJitter.value=+e.target.checked;
  $('#headlights').onchange=e=>{state.headMode=e.target.value;reflectionTime=-100;};
  $('#navigation').onchange=e=>{state.navMode=e.target.value;reflectionTime=-100;};
  $('#cloud-steps').oninput=e=>{earth.uniforms.uSteps.value=+e.target.value;$('#steps-out').value=e.target.value;};
  $('#coverage').oninput=e=>{earth.uniforms.uCoverage.value=+e.target.value;$('#coverage-out').value=(+e.target.value).toFixed(2);};
  $('#sun-angle').oninput=e=>setSun(e.target.value);
  $('#exposure').oninput=e=>{renderer.toneMappingExposure=+e.target.value;$('#exposure-out').value=(+e.target.value).toFixed(2);};
  $('#atmosphere').onchange=e=>{earth.uniforms.uAtmosphere.value=+e.target.checked;reflectionTime=-100;};
  $('#clouds').onchange=e=>{earth.uniforms.uClouds.value=+e.target.checked;reflectionTime=-100;};
  $('#weather-model').onchange=e=>{earth.uniforms.uWeatherModel.value=+e.target.value;reflectionTime=-100;};
  $('#bloom').onchange=e=>bloom.enabled=e.target.checked;
  $('#reflection').onchange=e=>{state.reflection=e.target.checked;if(state.reflection)reflectionTime=-100;};
  $('#debris').onchange=e=>debris.points.visible=e.target.checked;
  $('#thrust').oninput=e=>{body.thrust=+e.target.value;$('#thrust-out').value=`${e.target.value} N`;};
  $('#rope-length').oninput=e=>{tether.length=+e.target.value;$('#rope-out').value=`${e.target.value} m`;};
  $('#tether').onchange=e=>{tether.enabled=e.target.checked;if(tether.enabled&&tether.attached){if(tether.endpoint().distanceTo(tether.anchor)>tether.length)tether.detach(new T.Vector3(),state.time);else tether.reset();}history.reset();recordSimulation();};
  $('#data-enabled').onchange=e=>dataLayer.setEnabled(e.target.checked);
  document.querySelectorAll('#lab select').forEach(select=>select.addEventListener('change',focusFlight));
  dataLayer.addEventListener('sample',e=>{
    // Text-only DOM writes: providers may be external and their labels are untrusted.
    if(state.frames%30!==0)return;const list=$('#data-list');list.replaceChildren();
    for(const record of e.detail){const row=document.createElement('div');row.className='data-row';const label=document.createElement('span');label.textContent=record.label||record.id;const val=document.createElement('small');val.textContent=`${new T.Vector3(...record.position).distanceTo(body.position).toFixed(1)} m`;row.append(label,val);list.append(row);}
  });
  $('#benchmark').onclick=startBenchmark;$('#export-benchmark').onclick=exportBenchmark;
  window.addEventListener('resize',resize);
  window.addEventListener('keydown',e=>{
    if(state.screen==='title'){if(e.code==='Enter'&&!e.repeat){e.preventDefault();startGame();}return;}
    if(opening.active){if(['Space','Escape'].includes(e.code)){e.preventDefault();finishOpening();}return;}
    if(e.code==='Escape'){e.preventDefault();if(!$('#showcase').hidden)toggleShowcase(false);else if(!$('#lab').hidden)toggleLab();else if(!$('#help').hidden)$('#help').hidden=true;else if(state.clean)toggleClean();else if(mission.workGoal>0)mission.cancelInteraction();return;}
    if(e.code==='F2'){e.preventDefault();if(!e.repeat&&!state.benchmark)toggleShowcase();return;}
    if(e.code==='Escape'&&!$('#showcase').hidden){e.preventDefault();toggleShowcase(false);return;}
    if(e.target.closest?.('#showcase'))return;
    if(e.target.closest?.('#demo-strip,#observation-hud')&&['Space','Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))return;
    if(e.target.closest?.('#explore-controls,#director-dock')&&e.target.closest?.('button,summary')&&['Space','Enter'].includes(e.code))return;
    if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
    if(['Tab','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home'].includes(e.code))e.preventDefault();
    if(state.benchmark)return;
    if(e.code==='Enter'){if(e.target.closest?.('button,a'))return;e.preventDefault();if(!e.repeat){if(!missionGuide.active&&mission.canReach(body.position,body.velocity))interactMission();else toggleMissionGuide();}return;}
    if(e.code==='KeyE'&&(state.drivingMode==='assist'||mission.canReach(body.position,body.velocity))){e.preventDefault();if(!e.repeat){if(opening.active)finishOpening(false);interactMission();}return;}
    if(e.code==='Escape'&&mission.workGoal>0){e.preventDefault();mission.cancelInteraction();return;}
    if(!e.repeat&&e.code==='KeyM'){e.preventDefault();startMission();return;}
    if(!e.repeat&&e.code==='KeyN'){e.preventDefault();if(opening.active)finishOpening(false);aimMissionTarget();return;}
    if(opening.active&&['Space','Escape','KeyV'].includes(e.code)){e.preventDefault();finishOpening();return;}
    if(opening.active&&['KeyW','KeyA','KeyS','KeyD','KeyR','KeyF','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Digit1','Digit2','Digit3','Digit4','Digit5','KeyU','KeyK','KeyX','KeyH','KeyB','KeyT','KeyO','Home','KeyP','KeyI','Tab'].includes(e.code))finishOpening(false);
    const movement=['KeyW','KeyA','KeyS','KeyD','KeyR','KeyF','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code);
    if(movement){missionGuide.cancel();if(!state.pilotActive&&!explorer.active||state.paused||state.rate<0)enterFlight(state.camera==='helmet'?'helmet':'follow',{resume:state.paused||state.rate<0});}
    keys.add(e.code);
    if(!e.repeat){if(e.code==='KeyI')startOpening();if(e.code==='KeyU')enterExplore();if(e.code==='KeyT')setAltitudeHold();if(e.code==='KeyO')toggleExploreOrbit();if(e.code==='Home')exploreDestination('station');if(explorer.active&&['Equal','Minus','NumpadAdd','NumpadSubtract'].includes(e.code)){explorer.setSpeed(explorer.speedIndex+(['Equal','NumpadAdd'].includes(e.code)?1:-1));updateDirectorUI();}}
    if(!e.repeat){if(e.code==='Tab')toggleClean();if(e.code==='KeyH'){if(state.clean)toggleClean();$('#help').hidden=!$('#help').hidden;}if(e.code==='KeyP')togglePause();if(e.code==='Digit1'){state.pilotActive=false;setCamera('cinematic');}if(e.code==='Digit2')enterFlight('follow',{resume:false});if(e.code==='Digit3')enterFlight('helmet',{resume:false});if(e.code==='Digit4'){state.pilotActive=false;setCamera('closeup');}if(e.code==='Digit5'){state.pilotActive=false;setCamera('director');}if(e.code==='KeyV')enterFlight(state.camera==='helmet'?'follow':'helmet',{resume:false});if(e.code==='KeyG')releaseTether();if(e.code==='KeyK')triggerStorm();if(e.code==='KeyB'){$('#bullet-button').click();}if(e.code==='KeyJ')setTimeRate(state.rate<0?1:-1.6);if(e.code==='KeyX')resetScene();if(e.code==='KeyL'){$('#headlights').value=state.headMode=state.headMode==='off'?'on':'off';reflectionTime=-100;}if(e.code==='Escape'){if(state.clean)toggleClean();$('#help').hidden=true;if(!$('#lab').hidden)toggleLab();}}
  });
  window.addEventListener('keyup',e=>{keys.delete(e.code);if(isAttitudeKey(e.code))releaseAttitude(body,keys,state.attitudeAssist);});window.addEventListener('blur',()=>{mission.cancelInteraction();missionGuide.cancel();keys.clear();drag=null;missionHeld=false;if(state.attitudeAssist)body.angularVelocity.set(0,0,0);});
  document.addEventListener('visibilitychange',()=>{keys.clear();drag=null;missionHeld=false;if(state.attitudeAssist)body.angularVelocity.set(0,0,0);lastTime=performance.now();state.accumulator=0;if(document.hidden&&state.benchmark)cancelBenchmark();});
  renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());
  renderer.domElement.addEventListener('pointerdown',e=>{if(opening.active){finishOpening();return;}if(state.screen!=='playing'||state.menuOpen||state.benchmark||![0,2].includes(e.button))return;e.preventDefault();scenePress=e.button===0?{x:e.clientX,y:e.clientY}:null;focusFlight();if(state.orbitCamera){if(state.camera==='cinematic'){const drift=state.time*.018+Math.sin(state.time*.09)*.025;state.azimuth+=drift;cameraOrbit.azimuth+=drift;}state.orbitCamera=false;$('#director-orbit').checked=false;}if(state.camera==='helmet'||e.button===2){if(state.attitudeAssist)body.angularVelocity.set(0,0,0);explorer.orbit=false;}drag={x:e.clientX,y:e.clientY,button:e.button,id:e.pointerId};renderer.domElement.setPointerCapture(e.pointerId);});
  renderer.domElement.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;if(scenePress&&Math.hypot(e.clientX-scenePress.x,e.clientY-scenePress.y)>6)scenePress=null;if((state.camera==='helmet'&&!mission.engaged)||drag.button===2)missionGuide.cancel();if(!e.buttons){drag=null;return;}const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag={...drag,x:e.clientX,y:e.clientY};if(state.camera==='helmet'&&mission.engaged){workLook.pitch=T.MathUtils.clamp(workLook.pitch-dy*.0025,-.65,.65);workLook.yaw=T.MathUtils.clamp(workLook.yaw-dx*.0025,-1.0,1.0);}else if(state.camera==='helmet'||drag.button===2){if(state.attitudeAssist)body.angularVelocity.set(0,0,0);body.rotation.multiply(new T.Quaternion().setFromEuler(new T.Euler(dy*.0025,-dx*.0025,0))).normalize();}else{state.azimuth-=dx*.004;state.polar=T.MathUtils.clamp(state.polar+dy*.004,.35,2.5);cameraOrbit.update({azimuth:state.azimuth,polar:state.polar,distance:state.distance},0,true);}});
  const release=e=>{const clicked=e.type==='pointerup'&&scenePress&&Math.hypot(e.clientX-scenePress.x,e.clientY-scenePress.y)<6;scenePress=null;if(clicked&&hitMissionSurface(e.clientX,e.clientY))interactMission();if(drag?.id===e.pointerId){if((state.camera==='helmet'||drag.button===2)&&state.attitudeAssist)releaseAttitude(body,keys,true);drag=null;}};renderer.domElement.addEventListener('pointerup',release);renderer.domElement.addEventListener('pointercancel',release);renderer.domElement.addEventListener('lostpointercapture',release);
  renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();if(state.benchmark)return;if(explorer.active){explorer.setSpeed(explorer.speedIndex+(e.deltaY<0?1:-1));updateDirectorUI();}else state.distance=T.MathUtils.clamp(state.distance+e.deltaY*.015,3,45);},{passive:false});
}
function startBenchmark(){
  if(state.benchmark)return;missionGuide.cancel();if(opening.active)finishOpening(false);
  const observation=state.observation;setObservation('off');
  if(explorer.active)resetScene();
  const scenario=$('#benchmark-scenario').value;
  if(scenario!=='current')prepareStormShot('impact',scenario==='storm-live'?4.3:undefined);
  const restore={quality:state.quality,steps:earth.uniforms.uSteps.value,paused:state.paused,camera:state.camera,clouds:earth.uniforms.uClouds.value,rate:state.rate,observation};
  keys.clear();state.rate=scenario==='storm-live'?1:scenario==='bullet'?.08:state.rate;state.paused=!['bullet','storm-live'].includes(scenario);setCamera(scenario==='current'?'follow':'director');earth.uniforms.uClouds.value=1;updateCamera(0);
  // Hold pixel ratio fixed so this isolates ray-marching steps, not resolution.
  const baseline=new Float64Array(flightStateWidth(tether)+MISSION_STATE_WIDTH);writeSimulation(baseline);
  state.benchmark={index:0,start:performance.now(),samples:[],restore,steps:[12,24,48],resolution:[renderer.domElement.width,renderer.domElement.height],scenario,baseline,baseTime:state.time};state.benchmarkResults=[];
  earth.uniforms.uSteps.value=12;$('#cloud-steps').value=12;$('#steps-out').value=12;
  benchmarkLock(true);$('#benchmark').disabled=true;$('#export-benchmark').disabled=true;$('#benchmark-status').textContent='正在测量 12 步：预热 1 秒，采样 3 秒…';
}
function benchmarkLock(locked){document.querySelectorAll('#lab input,#lab select,[data-camera],#pause-button,#reset-flight,#begin-flight,#pilot-button,#replay-opening,#mission-button,#mission-panel button,#explore-button,#explore-controls button,#explore-speed,#director-dock button,#clean-toolbar button,[data-start-altitude],[data-apply-start-altitude],#showcase button,#showcase input,#showcase select,#demo-strip button,#observation-hud button,#showcase-button').forEach(el=>el.disabled=locked);}
function benchmarkTick(now,frameMs){
  const b=state.benchmark;if(!b)return;const elapsed=now-b.start;
  if(elapsed>1000&&Number.isFinite(frameMs)&&frameMs>0)b.samples.push(frameMs);
  if(elapsed<4000)return;
  const sorted=[...b.samples].sort((a,b)=>a-b),mean=b.samples.reduce((a,b)=>a+b,0)/b.samples.length;
  state.benchmarkResults.push({steps:b.steps[b.index],frames:b.samples.length,meanFrameMs:+mean.toFixed(2),fps:+(1000/mean).toFixed(2),p95FrameMs:+(sorted[Math.floor(sorted.length*.95)]||0).toFixed(2),resolution:b.resolution,renderer:state.gpu,aurora:!!earth.uniforms.uAurora.value,reflectionHz:state.reflection?(storm.active&&storm.age>=3&&storm.age<9?8:4):0,scenario:b.scenario,timeRate:state.rate,livePhysics:!state.paused,storm:storm.status()});
  b.index++;
  if(b.index<3){if(['bullet','storm-live'].includes(b.scenario)){readSimulation(b.baseline,b.baseTime);history.reset();recordSimulation();state.accumulator=0;}b.samples=[];b.start=now;earth.uniforms.uSteps.value=b.steps[b.index];$('#cloud-steps').value=b.steps[b.index];$('#steps-out').value=b.steps[b.index];$('#benchmark-status').textContent=`正在测量 ${b.steps[b.index]} 步：预热 1 秒，采样 3 秒…`;}
  else{
    setQuality(b.restore.quality);earth.uniforms.uSteps.value=b.restore.steps;$('#cloud-steps').value=b.restore.steps;$('#steps-out').value=b.restore.steps;earth.uniforms.uClouds.value=b.restore.clouds;state.paused=b.restore.paused;state.rate=b.restore.rate;setCamera(b.restore.camera);state.benchmark=null;benchmarkLock(false);$('#benchmark').disabled=false;$('#export-benchmark').disabled=false;
    setObservation(b.restore.observation);$('#benchmark-status').textContent=state.benchmarkResults.map(r=>`${r.steps} 步 ${r.fps} FPS`).join(' / ');toast('同分辨率采样对照已记录，可导出 JSON');
  }
}
function cancelBenchmark(){
  const b=state.benchmark;if(!b)return;
  setQuality(b.restore.quality);earth.uniforms.uSteps.value=b.restore.steps;$('#cloud-steps').value=b.restore.steps;$('#steps-out').value=b.restore.steps;
  earth.uniforms.uClouds.value=b.restore.clouds;state.paused=b.restore.paused;state.rate=b.restore.rate;setCamera(b.restore.camera);state.benchmark=null;state.benchmarkResults=[];
  benchmarkLock(false);$('#benchmark').disabled=false;$('#export-benchmark').disabled=true;$('#benchmark-status').textContent='页面进入后台，本次测量已停止。请保持演示页可见后重新记录。';
  setObservation(b.restore.observation);
}
function exportBenchmark(){if(!state.benchmarkResults.length)return;const blob=new Blob([JSON.stringify({project:'Orbital EVA',measuredAt:new Date().toISOString(),note:'CPU wall-clock frame intervals, fixed camera and resolution; includes present/vsync and all rendering passes, not isolated GPU timestamps.',samples:state.benchmarkResults},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='orbital-eva-benchmark.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
window.addEventListener('unhandledrejection',e=>fail(e.reason));
init().catch(fail);









