import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
await mkdir('dist', {recursive:true});
for (const p of ['index.html','style.css','src','vendor','public','ASSETS.md']) await cp(p, `dist/${p}`, {recursive:true});
const manifest = { project:'Orbital EVA', three:'0.180.0', builtAt:new Date().toISOString(), offline:true };
await writeFile('dist/build.json', JSON.stringify(manifest,null,2));
console.log('Offline distribution ready in dist/ · node scripts/serve.mjs --dist');
