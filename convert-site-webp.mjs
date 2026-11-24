import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const root=process.cwd(),source=path.join(root,'github-pages'),backup=path.join(root,'assets','originals-before-webp');
fs.mkdirSync(backup,{recursive:true});
const files=fs.readdirSync(source).filter(f=>/\.(?:jpe?g|png)$/i.test(f));
const mapping=files.map(name=>[name,name.replace(/\.[^.]+$/,'.webp')]);
let before=0,after=0;
for(const [from,to] of mapping){
 const input=path.join(source,from),output=path.join(source,to);
 if(fs.existsSync(output))throw Error('Destination exists: '+to);
 fs.copyFileSync(input,path.join(backup,from));
 execFileSync('C:/Program Files/ImageMagick-7.1.2-Q16-HDRI/magick.exe',[input,'-auto-orient','-strip','-quality','90',output]);
 before+=fs.statSync(input).size;after+=fs.statSync(output).size;
}
function rewrite(dir,recursive){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
 const file=path.join(dir,entry.name);
 if(entry.isDirectory()){if(recursive)rewrite(file,true);continue;}
 if(!/\.(?:html|css|js|cjs|mjs|json)$/i.test(entry.name)||entry.name==='convert-site-webp.mjs')continue;
 const old=fs.readFileSync(file,'utf8');let text=old;for(const [from,to]of mapping)text=text.replaceAll(from,to);if(text!==old)fs.writeFileSync(file,text);
}}
rewrite(source,true);rewrite(path.join(root,'site','dist'),true);rewrite(root,false);
for(const [from,to]of mapping){fs.copyFileSync(path.join(source,to),path.join(root,'site','dist',to));fs.unlinkSync(path.join(source,from));const dist=path.join(root,'site','dist',from);if(fs.existsSync(dist))fs.unlinkSync(dist);const built=path.join(root,'cloudflare','public',from);if(fs.existsSync(built))fs.unlinkSync(built);}
const replace=column=>mapping.reduce((sql,[from,to])=>`replace(${sql},'${from}','${to}')`,column);
fs.writeFileSync(path.join(root,'cloudflare','migrations-webp.sql'),`UPDATE cms_state SET draft=${replace('draft')},published=${replace('published')},revision=revision+1;\nUPDATE cms_versions SET content=${replace('content')};\n`);
console.log(JSON.stringify({converted:files.length,before,after,saved:before-after,mapping},null,2));
