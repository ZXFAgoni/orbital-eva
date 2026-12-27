/** Presentation chapters describe real, individually playable engine states. */
export const SHOWCASE_CHAPTERS=Object.freeze([
  {id:'opening',title:'01 · 离地四百公里',duration:'30 秒',description:'扶手特写展开地球，交接到可驾驶的头盔视角。',hint:'观看开场 · Space 跳过，随后可自由驾驶'},
  {id:'repair',title:'02 · 舱外维修',duration:'60–90 秒',description:'靠近真实维修板，按 E 或直接点击，逐块恢复电源。',hint:'面板旁按 E / 点击面板 · 每次更换一个模块'},
  {id:'impact',title:'03 · 碎片来袭',duration:'60 秒',description:'撞击定格、0.08× 子弹时间、环绕与短时倒流。',hint:'已定格 · 点继续播放 0.08× · 鼠标环绕，J 倒流'},
  {id:'night',title:'04 · 极地夜航',duration:'45 秒',description:'观察头灯、绿紫极光与镀金面罩中的实时反射。',hint:'已定格 · 4 面罩特写，2 查看夜航全景'},
  {id:'algorithms',title:'05 · 画面背后的算法',duration:'90 秒',description:'云密度积分 / 透射率、手臂 IK 和 XPBD 张力实测。',hint:'切换观察内容 · 定位观察对象 · P 暂停 / 继续'},
]);
export const OBSERVATIONS=Object.freeze({
  off:{title:'电影画面',description:'返回完整光照与材质。'},
  density:{title:'云密度积分',description:'沿相机射线累计 τ = ΣρσΔs；蓝色稀薄，黄色到红色更厚。与正常云使用同一密度函数及步长。'},
  transmittance:{title:'云透射率',description:'T = exp(−τ)；黑色不透光，白色全透。保留当前视角、云量、抖动与采样步数。'},
  ik:{title:'双骨 IK',description:'青色：肩—肘—腕—实际抓点；琥珀十字：接触目标；粉色：抓点误差。骨架透视显示。'},
  tension:{title:'XPBD 张力',description:'各绳段约束力 F = max(0, −λ/Δt²)；蓝色松弛，黄红色受拉。颜色范围随本帧峰值调整。'},
});
export function chapterAt(id,offset=0){const index=SHOWCASE_CHAPTERS.findIndex(c=>c.id===id);return SHOWCASE_CHAPTERS[Math.max(0,Math.min(SHOWCASE_CHAPTERS.length-1,(index<0?0:index)+offset))];}
export function moduleStates(progress,stage='approach'){
  const p=Math.max(0,Math.min(1,Number.isFinite(progress)?progress:0)),completed=Math.min(4,Math.floor(p*4+1e-8));
  return Array.from({length:4},(_,i)=>i<completed?'done':stage==='approach'&&i===completed?'active':'waiting');
}
export function constraintForce(lambda,dt){return Number.isFinite(lambda)&&Number.isFinite(dt)&&dt>0?Math.max(0,-lambda/(dt*dt)):0;}
