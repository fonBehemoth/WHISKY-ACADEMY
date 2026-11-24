import fs from 'node:fs/promises';import path from 'node:path';import vm from 'node:vm';import {fileURLToPath} from 'node:url';import {JSDOM} from 'jsdom';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.resolve(root,'../github-pages'),out=path.join(root,'public');
const files=['locale-data.js','page-data.js','home-data.js','academy-data.js','author-gallery-data.js','new-collection.js','tasting-gallery.js','topics-data.js','privacy-data.js'];
const context={structuredClone,window:{addEventListener(){}},document:{documentElement:{lang:'en'},querySelectorAll:()=>[],getElementById:()=>null}};
for(const file of files){const code=await fs.readFile(path.join(source,file),'utf8');vm.runInNewContext(code.split('(()=>')[0],context)}
vm.runInNewContext('globalThis.datasets={copy,pagesCopy,homeCopy,academyContent,authorGalleryCopy,newCollectionCaptions,tastingGalleryCopy,whiskyTopics,privacyCopy}',context);
context.datasets.academyContent.ru.programs.forEach((programme,index)=>{
 programme.splice(1,programme.length-1,...context.datasets.whiskyTopics[index].ru);
});
const langs=['en','de','uk','fr','it','ru'],pages={},gallery=[],legacyGalleryImages={},decode=s=>s.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
await fs.mkdir(out,{recursive:true});
for(const file of await fs.readdir(source))if((await fs.stat(path.join(source,file))).isFile())await fs.copyFile(path.join(source,file),path.join(out,file));
for(const file of ['index.html','author.html','collection.html','tastings.html','projects.html','project-linkwood.html','contact.html']){
 let html=await fs.readFile(path.join(source,file),'utf8'),sectionIndex=0,imageIndex=0,linkIndex=0;
 const sections=[],images=[],links=[],videos=[];
 if(['collection.html','tastings.html'].includes(file))for(const figure of html.matchAll(/<figure>[\s\S]*?<\/figure>/g)){
  const src=figure[0].match(/data-photo="([^"]+)"/)?.[1];if(!src)continue;
  const caption=decode(figure[0].match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1]||figure[0].match(/alt="([^"]*)"/)?.[1]||'');
  const captionIndex=figure[0].match(/data-new-collection-caption="(\d+)"/)?.[1],tastingIndex=figure[0].match(/data-tasting-alt="(\d+)"/)?.[1];
  gallery.push({album:file==='collection.html'?'collection':'tastings',src,category:'',caption:Object.fromEntries(langs.map(l=>[l,captionIndex!==undefined?context.datasets.newCollectionCaptions[l][Number(captionIndex)]:tastingIndex!==undefined?context.datasets.tastingGalleryCopy[l].alts[Number(tastingIndex)]:caption]))});
 }
 if(file==='tastings.html')for(const photo of html.matchAll(/<button\b[^>]*data-photo="([^"]+)"[^>]*>[\s\S]*?<\/button>/g)){
  const index=photo[0].match(/data-tasting-alt="(\d+)"/)?.[1];if(index===undefined)continue;
  gallery.push({album:'tastings',src:photo[1],category:'',caption:Object.fromEntries(langs.map(l=>[l,context.datasets.tastingGalleryCopy[l].alts[Number(index)]]))});
 }
 const parsed=new JSDOM(html),main=parsed.window.document.querySelector('main');
 for(const block of main.children){const id='section-'+sectionIndex++;sections.push({id,label:(block.querySelector('h1,h2')?.textContent||block.id||id).trim().slice(0,160),hidden:false});block.setAttribute('data-cms-section',id)}
 html=html.replace(/(<main\b[^>]*>)[\s\S]*?(<\/main>)/,'$1'+main.innerHTML+'$2');parsed.window.close();
 html=html.replace(/<img\b([^>]*)>/g,(all,attrs)=>{
  const src=attrs.match(/\bsrc="([^"]+)"/)?.[1];if(!src||/svg$/.test(src))return all;
  const slide=file==='index.html'?attrs.match(/\bdata-author-photo="(\d+)"/)?.[1]:undefined;
  // Keep the original gallery slots and reserve the removed slot so later CMS images keep their IDs.
  const id='image-'+(slide===undefined?imageIndex++:1+Number(slide));
  if(slide!==undefined)imageIndex=Math.max(imageIndex,5);
  const alt=decode(attrs.match(/\balt="([^"]*)"/)?.[1]||'');
  const localized=l=>{for(const [attr,dataset,key] of [['data-new-collection-alt','newCollectionCaptions',null],['data-author-photo','authorGalleryCopy','alts'],['data-tasting-alt','tastingGalleryCopy','alts'],['data-home-collection-image','homeCopy','collectionAlts']]){const n=attrs.match(new RegExp(attr+'="(\\d+)"'))?.[1];if(n!==undefined)return key?context.datasets[dataset][l][key][Number(n)]:context.datasets[dataset][l][Number(n)]}if(attrs.includes('data-home-image="philosophy"'))return context.datasets.homeCopy[l].philosophyAlt;return alt};
  const image={id,src,alt:Object.fromEntries(langs.map(l=>[l,localized(l)]))};
  if(gallery.some(photo=>photo.album+'.html'===file&&photo.src===src)){
   (legacyGalleryImages[file]??=[]).push(image);
   return all;
  }
  images.push(image);return `<img${attrs} data-cms-media="${id}">`;
 });
 html=html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/g,(all,attrs,body)=>{
  const href=attrs.match(/\bhref="([^"]+)"/)?.[1];if(!href||href.startsWith('#')||attrs.includes('data-privacy-static')||/class="(?:wordmark|skip)/.test(attrs))return all;
  const id='link-'+linkIndex++;links.push({id,label:decode(body).trim()||href,href});return `<a${attrs} data-cms-link="${id}">${body}</a>`;
 });
 html=html.replace(/<video\b([^>]*)>([\s\S]*?)<\/video>/g,(all,attrs,body)=>{
  const src=body.match(/(?:data-src|src)="([^"]+\.mp4)"/)?.[1]||attrs.match(/(?:data-src|src)="([^"]+\.mp4)"/)?.[1];if(!src)return all;
  const id='video-'+videos.length;videos.push({id,src});return `<video${attrs} data-cms-video="${id}">${body}</video>`;
 });
 const index=['index.html','author.html','collection.html','tastings.html','projects.html','project-linkwood.html','contact.html'].indexOf(file);
 pages[file]={sections,images,videos,links,seo:Object.fromEntries(langs.map(l=>{const d=context.datasets;const descriptions=[d.homeCopy[l].heroSub,d.academyContent[l].author[0].paragraphs[0],d.pagesCopy[l].collectionIntro,d.academyContent[l].tasting.intro[0],d.pagesCopy[l].projectsText,d.pagesCopy[l].linkwoodText,d.pagesCopy[l].contactsNote];return[l,{title:d.pagesCopy[l].pageNames[index]+' | OM WHISKY ACADEMY',description:descriptions[index].slice(0,500),image:''}]}))};
 const missing=files.filter(name=>!html.includes('src="'+name)).map(name=>`<script src="${name}" defer></script>`).join('');
 html=html.replace(/(<script src="website\.js[^>]*>)/,missing+'$1');
 html=html.replace('</head>','<script src="/cms-runtime.js" defer></script></head>').replace("script-src 'self'","script-src 'self' https://challenges.cloudflare.com").replace(/connect-src [^;]+;/,"connect-src 'self' https://challenges.cloudflare.com;").replace(/frame-src [^;]+;/,"frame-src https://www.youtube-nocookie.com https://challenges.cloudflare.com;");
 if(file==='contact.html')html=html.replace('id="enquiry"','id="enquiry" data-hosted-enquiry');
 await fs.writeFile(path.join(out,file),html);
}
const seed={schema:1,datasets:context.datasets,pages,gallery,contact:{email:'',phone:'',instagram:'',facebook:''},translations:Object.fromEntries(langs.map(l=>[l,true])),programs:Array.from({length:16},(_,id)=>({id,group:id<8?0:id<10?1:2,hidden:false,details:Object.fromEntries(langs.map(l=>[l,'']))}))};
await fs.writeFile(path.join(root,'seed.mjs'),'// Generated from the approved site; contains public content only.\nexport const legacyGalleryImages='+JSON.stringify(legacyGalleryImages)+';\nexport default '+JSON.stringify(seed)+';\n');
await fs.mkdir(path.join(out,'admin'),{recursive:true});for(const file of ['index.html','admin.css','admin.js'])await fs.copyFile(path.join(root,'admin',file),path.join(out,'admin',file));
await fs.copyFile(path.join(root,'cms-runtime.js'),path.join(out,'cms-runtime.js'));
await fs.appendFile(path.join(out,'review-nov14.css'),'\n.cms-preview-banner{position:fixed;bottom:0;left:0;right:0;z-index:99999;background:#bca46c;color:#111!important;padding:10px;text-align:center;margin:0}#cmsCategory{margin:20px 0;padding:12px;background:#191e18;color:#fff;border:1px solid #bca46c}\n');
console.log(`Cloudflare build: ${Object.keys(pages).length} pages, six languages, ${JSON.stringify(seed).length} characters of editable content.`);
