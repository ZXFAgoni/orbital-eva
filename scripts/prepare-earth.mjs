// Optional asset preparation only. The application never downloads remote data.
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
let sharp;try{sharp=require('sharp');}catch{sharp=require(resolve(dirname(process.execPath),'../node_modules/sharp'));}
const root='tmp/earth-source';await mkdir(root,{recursive:true});
const sources=[
 {file:'world.topo.200407.jpg',url:'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography/july/world.topo.200407.3x21600x10800.jpg',output:'earth-day-8k.jpg',width:8192,height:4096,quality:91},
 {file:'gebco-elevation.jpg',url:'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/topography/gebco_08_rev_elev_21600x10800.jpg',output:'earth-height.jpg',width:4096,height:2048,quality:94},
 {file:'world.topo.200407.jpg',url:'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography/july/world.topo.200407.3x21600x10800.jpg',output:'earth-region.jpg',width:1920,height:1560,quality:95,crop:{left:11160,top:2520,width:1920,height:1560},bounds:[6,22,38,48]},
 {file:'cloud_combined_8192.tif',url:'https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/cloud_combined_8192.tif',mirror:'https://raw.githubusercontent.com/voltura/voltura-worlds/main/assets/orbit/earth-clouds-8192.tif',originalSha256:'d137775d8966ab8d443fd5126dc6e7ad72072bc1ed50555c5818d221735daf0f',output:'earth-clouds.jpg',width:4096,height:2048,quality:94}
];
const manifest={source:'NASA Blue Marble Next Generation / July 2004; GEBCO elevation scaled 0–6400 m; NASA MODIS Blue Marble 2002 cloud mosaic',preparedAt:new Date().toISOString(),assets:[]};
for(const s of sources){
 let raw;try{raw=await readFile(root+'/'+s.file);}catch{let response;try{response=await fetch(s.url,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw new Error(s.url+': '+response.status);}catch(e){if(!s.mirror)throw e;response=await fetch(s.mirror,{signal:AbortSignal.timeout(120000)});if(!response.ok)throw new Error(s.mirror+': '+response.status);}raw=Buffer.from(await response.arrayBuffer());await writeFile(root+'/'+s.file,raw);}
 if(s.originalSha256&&createHash('sha256').update(raw).digest('hex')!==s.originalSha256)throw new Error('Original NASA checksum mismatch: '+s.file);
 const original=await sharp(raw,{limitInputPixels:600000000}).metadata();let image=sharp(raw,{limitInputPixels:600000000});if(s.crop)image=image.extract(s.crop);image=image.resize(s.width,s.height,{kernel:'lanczos3'});if(s.output.includes('height')||s.output.includes('clouds'))image=image.grayscale();
 const bytes=await image.jpeg({quality:s.quality,chromaSubsampling:'4:4:4'}).toBuffer();await writeFile('public/assets/'+s.output,bytes);
 manifest.assets.push({...s,originalSize:[original.width,original.height],originalBytes:raw.length,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});console.log(s.output,bytes.length);
}
await writeFile('public/assets/earth-manifest.json',JSON.stringify(manifest,null,2));

