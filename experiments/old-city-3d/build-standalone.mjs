import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
const dir=fileURLToPath(new URL('./',import.meta.url)),require=createRequire(import.meta.url);
const {buildSync}=require(process.env.ESBUILD_MODULE||'esbuild');
const read=name=>readFile(join(dir,name),'utf8');
const js=buildSync({entryPoints:[join(dir,'game.js')],bundle:true,minify:true,format:'iife',target:'es2020',legalComments:'inline',write:false}).outputFiles[0].text;
const [template,css,catalog,maps,license]=await Promise.all(['index.html','style.css','../../js/runner-characters.js','../../js/runner-maps.js','vendor/THREE-LICENSE.txt'].map(read));
const script=src=>'<script>'+src.replace(/<\/script/gi,'<\\/script')+'</script>';
const html=template.replace('<link rel="stylesheet" href="./style.css">',()=>'<style>'+css+'</style>')
 .replace('<script src="../../js/runner-characters.js"></script>',()=>script(catalog))
 .replace('<script src="../../js/runner-maps.js"></script>',()=>script(maps))
 .replace('<script type="module" src="./game.js"></script>',()=>script('/*! Three.js r160. '+license+' */\n'+js))
 .replace(/\r\n/g,'\n').replace(/[\t ]+$/gm,'');
const file=process.argv[2]?resolve(process.argv[2]):join(dir,'play.html');
await writeFile(file,html);console.log(file,Buffer.byteLength(html),'bytes');
