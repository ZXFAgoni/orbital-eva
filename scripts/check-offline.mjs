import {readFile,stat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(process.argv.includes('--dist')?'dist':'.');
const html=await readFile(resolve(root,'index.html'),'utf8');
const map=JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports;
const visited=new Set();
async function visit(path){
  path=resolve(path);if(visited.has(path))return;visited.add(path);
  const source=(await readFile(path,'utf8')).replace(/\/\*[\s\S]*?\*\//g,'');
  const refs=[...source.matchAll(/(?:^|\n)[ \t]*(?:import|export)\s+(?:\{[^}]*\}|\*\s+as\s+\w+|\w+(?:\s*,\s*\{[^}]*\})?)\s+from\s*['"]([^'"]+)['"]/g)].map(m=>m[1]);
  for(const ref of refs){
    if(/^https?:/.test(ref))throw new Error(`External import: ${ref}`);
    let target;
    if(ref.startsWith('.'))target=resolve(dirname(path),ref);
    else if(ref==='three')target=resolve(root,map.three);
    else if(ref.startsWith('three/addons/'))target=resolve(root,map['three/addons/'],ref.slice(13));
    else throw new Error(`Unmapped import ${ref} in ${path}`);
    await visit(target);
  }
}
await visit(resolve(root,'src/bootstrap.js'));
await visit(resolve(root,'src/main.js'));
for(const asset of ['earth-day.jpg','earth-night.png','earth-specular.jpg','earth-day-8k.jpg','earth-height.jpg','earth-region.jpg','earth-clouds.jpg']){
  const s=await stat(resolve(root,'public/assets',asset));if(s.size<10000)throw new Error(`Asset too small: ${asset}`);
}
const earthManifest=JSON.parse(await readFile(resolve(root,'public/assets/earth-manifest.json'),'utf8'));
for(const asset of earthManifest.assets){const bytes=await readFile(resolve(root,'public/assets',asset.output));if(createHash('sha256').update(bytes).digest('hex')!==asset.sha256)throw new Error(`Earth data checksum mismatch: ${asset.output}`);}
if(/https?:\/\//.test(await readFile(resolve(root,'style.css'),'utf8')))throw new Error('Remote CSS dependency');
const manifest=JSON.parse(await readFile(resolve(root,'public/assets/nasa/manifest.json'),'utf8'));
for(const model of ['emu','iss']){
  const bytes=await readFile(resolve(root,'public/assets/nasa',model+'.glb'));
  if(bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(8)!==bytes.length)throw new Error(`Invalid GLB: ${model}`);
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  if(createHash('sha256').update(bytes).digest('hex')!==manifest.models[model].sha256)throw new Error(`GLB checksum mismatch: ${model}`);
  for(const accessor of json.accessors||[])if(accessor.bufferView!==undefined&&!json.bufferViews[accessor.bufferView])throw new Error(`GLB missing bufferView: ${model}`);
  for(const view of json.bufferViews)if((view.byteOffset||0)+view.byteLength>json.buffers[0].byteLength)throw new Error(`GLB bufferView outside binary: ${model}`);
  for(const resource of [...json.buffers,...json.images||[]])if(resource.uri&&!resource.uri.startsWith('data:'))throw new Error(`GLB external resource: ${resource.uri}`);
}
for(const file of ['draco_wasm_wrapper.js','draco_decoder.wasm','draco_decoder.js'])await stat(resolve(root,'vendor/addons/libs/draco/gltf',file));
console.log(`Offline closure OK: ${visited.size} local ES modules, 7 Earth data files with NASA manifest checksums, 2 self-contained NASA GLBs, local Draco JS/WASM decoder.`);
