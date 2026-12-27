const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
/** Irradiance quadrature over the visible Earth cap, not the entire Earth hemisphere. */
export function orbitalLighting(elevationDegrees,altitude=400000){
  const a=elevationDegrees*Math.PI/180,cap=Math.acos(6371000/(6371000+altitude));
  let light=0,weight=0;
  for(let r=0;r<6;r++)for(let j=0;j<12;j++){
    const t=(r+.5)/6,theta=cap*Math.sqrt(t),phi=(j+.5)*Math.PI/6,w=Math.pow(1-t,.55);
    light+=Math.max(0,Math.cos(theta)*Math.sin(a)+Math.sin(theta)*Math.cos(phi)*Math.cos(a))*w;weight+=w;
  }
  const irradiance=light/weight,brightness=Math.pow(irradiance,.55);
  const clearance=elevationDegrees+cap*180/Math.PI;
  return {irradiance,earthshine:1.55*brightness,environment:.95*brightness,
    sun:3.1*smooth(-.27,.27,clearance),warmth:1-smooth(.1,7,clearance),
    night:1-smooth(-12,5,elevationDegrees),clearance};
}
export const lightEnabled=(mode,night)=>mode==='on'||(mode==='auto'&&night>.45);
