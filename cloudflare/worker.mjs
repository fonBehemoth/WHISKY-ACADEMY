import seed,{legacyGalleryImages} from './seed.mjs';
import editorialChanges from './editorial-nov20.mjs';
import {authenticate,sameOrigin} from './auth.mjs';
import {fail,readJson,validateContent,languages} from './validation.mjs';
import {updateTranslations} from './translation.mjs';
import academyRenderer from '../github-pages/academy-render.js';
const {academyFragments}=academyRenderer;
const siteOrigin='https://omwhiskyacademy.com';
const publicPagePath=page=>page==='index.html'?'/':'/'+page.replace(/\.html$/,'');
const tastingUrl=lang=>siteOrigin+'/tastings'+(lang==='en'?'':'?lang='+lang);
const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function sitemap(){
 const urls=Object.keys(seed.pages).map(page=>siteOrigin+publicPagePath(page));
 urls.push(...languages.filter(lang=>lang!=='en').map(tastingUrl));
 return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
  urls.map(url=>'  <url><loc>'+escapeHtml(url)+'</loc></url>').join('\n')+'\n</urlset>\n';
}
function renderTastings(rewriter,content,lang){
 const {copy,pagesCopy,academyContent,whiskyTopics,tastingGalleryCopy}=content.datasets;
 const fragments=academyFragments(lang,{data:academyContent,topics:whiskyTopics,programmes:content.programs.filter(p=>!p.hidden)});
 const sections={'academy-tasting-intro':fragments.tastingIntro,themes:fragments.programmes,'academy-method':fragments.method,'academy-private':fragments.private};
 for(const [id,html] of Object.entries(sections))rewriter.on('#'+id,{element(e){e.setInnerContent(html,{html:true})}});
 rewriter.on('html',{element(e){e.setAttribute('lang',lang)}});
 rewriter.on('[data-nav]',{element(e){const label=pagesCopy[lang].nav[e.getAttribute('data-nav')];if(label)e.setInnerContent(label)}});
 rewriter.on('[data-t]',{element(e){const label=copy[lang][e.getAttribute('data-t')];if(typeof label==='string')e.setInnerContent(label)}});
 rewriter.on('[data-tasting-gallery]',{element(e){const label=tastingGalleryCopy[lang][e.getAttribute('data-tasting-gallery')];if(typeof label==='string')e.setInnerContent(label)}});
 rewriter.on('[data-lang]',{element(e){e.setAttribute('aria-pressed',String(e.getAttribute('data-lang')===lang))}});
}
const secure={'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Cache-Control':'no-store'};
const json=(data,status=200)=>Response.json(data,{status,headers:secure});
const deliveryNotice={
 en:['; it does not currently send email notifications.','. Enquiries are also delivered via Gmail to the person responsible so they can respond.'],
 de:['; E-Mail-Benachrichtigungen werden derzeit nicht versendet.','. Anfragen werden auch über Gmail an die verantwortliche Person weitergeleitet, damit sie antworten kann.'],
 uk:[' й наразі не надсилає email-сповіщень.','. Заявки також надсилаються через Gmail відповідальній особі для відповіді.'],
 fr:[' ; il n’envoie actuellement pas de notifications par email.','. Les demandes sont aussi envoyées par e-mail via Gmail à la personne responsable pour qu’elle puisse y répondre.'],
 it:['; attualmente non invia notifiche email.','. Le richieste vengono anche inviate via Gmail alla persona responsabile per consentirle di rispondere.'],
 ru:[' Уведомления о них по почте пока не отправляются.',' Заявки также отправляются через Gmail ответственному лицу для ответа.']
};
function showDeliveryNotice(content){
 for(const [lang,[before,after]] of Object.entries(deliveryNotice)){
  const sections=content.datasets.privacyCopy[lang]?.privacySections;
  for(const section of sections??[])section[1]=section[1].replace(before,after);
 }
}
async function state(env){if(!env.DB)fail('База D1 не подключена',503);return env.DB.prepare('SELECT * FROM cms_state WHERE id=1').first()}
function migrateGalleryImages(content){
 for(const [page,originals] of Object.entries(legacyGalleryImages)){
  const info=content.pages[page],album=page.replace('.html','');
  for(const original of originals){
   const image=info.images.find(item=>item.id===original.id);
   if(!image)continue;
   // A deletion or replacement in the gallery editor takes precedence over the old page slot.
   const photo=content.gallery.find(item=>item.album===album&&item.src===original.src);
   if(!photo)continue;
   const edited=languages.filter(lang=>typeof image.alt[lang]==='string'&&image.alt[lang]!==original.alt[lang]);
   if(image.src!==original.src){
    const fallback=image.alt.ru?.trim()&&edited.includes('ru')?image.alt.ru:edited.map(lang=>image.alt[lang]).find(value=>value.trim())??'';
    photo.src=image.src;
    for(const lang of languages)photo.caption[lang]=edited.includes(lang)?image.alt[lang]:fallback;
   }else{
    const originalPhoto=seed.gallery.find(item=>item.album===album&&item.src===original.src);
    for(const lang of edited)if(photo.caption[lang]===originalPhoto?.caption[lang])photo.caption[lang]=image.alt[lang];
   }
  }
  const retired=new Set(originals.map(image=>image.id));
  info.images=info.images.filter(image=>!retired.has(image.id));
 }
}
function parse(row,{applyEditorial=true}={}){
 if(!row)return structuredClone(seed);
 const content=JSON.parse(row);
 migrateGalleryImages(content);
 const homePage=content.pages['index.html'];
 // Older CMS revisions still contain the removed gallery slot.
 if(homePage.images.some(image=>image.id==='image-1')){
  const byId=new Map(homePage.images.map(image=>[image.id,image]));
  homePage.images=seed.pages['index.html'].images.map(image=>byId.get(image.id)??image);
 }
 if(applyEditorial){
  for(const [path,previous] of editorialChanges){
   const parents=path.slice(0,-1),key=path.at(-1);
   const target=parents.reduce((obj,part)=>obj?.[part],content.datasets);
   if(target?.[key]===previous){
    const updated=path.reduce((obj,part)=>obj[part],seed.datasets);
    target[key]=updated;
    const [dataset,lang,field]=path;
    const page=dataset==='homeCopy'&&field==='heroSub'?'index.html':
     dataset==='pagesCopy'?{collectionIntro:'collection.html',projectsText:'projects.html',linkwoodText:'project-linkwood.html'}[field]:undefined;
    const seo=content.pages[page]?.seo[lang];
    if(seo?.description===previous)seo.description=updated;
   }
  }
 }
 for(const lang of languages){
  const pageCopy=content.datasets.pagesCopy[lang];
  if(pageCopy)pageCopy.collectionTotal??=seed.datasets.pagesCopy[lang].collectionTotal;
 }
 if(Object.hasOwn(content.translations,'ru'))return content;
 const {datasets}=content;
 for(const key of ['copy','pagesCopy','homeCopy','academyContent','authorGalleryCopy','newCollectionCaptions','tastingGalleryCopy','privacyCopy']){
  datasets[key].ru=structuredClone(seed.datasets[key].ru);
 }
 const oldCopy=/(?:2013|13\+)/g;
 function revise(value){
  if(typeof value==='string')return value.replace(oldCopy,match=>match==='2013'?'2012':'14+');
  if(value&&typeof value==='object')for(const key of Object.keys(value))value[key]=revise(value[key]);
  return value;
 }
 for(const lang of languages.filter(lang=>lang!=='ru')){
  for(const key of ['copy','pagesCopy','homeCopy','academyContent'])revise(datasets[key][lang]);
  for(const [page,info] of Object.entries(content.pages)){
   revise(info.seo[lang]);
   info.seo.ru??=seed.pages[page].seo.ru;
   info.images.forEach((image,index)=>{image.alt.ru??=seed.pages[page].images[index]?.alt.ru??image.alt.en});
  }
 }
 const home=datasets.homeCopy.uk;
 if(home.proofs[3][1]==='Де базується OM.')home.proofs[3][1]=seed.datasets.homeCopy.uk.proofs[3][1];
 if(home.founderTitle==='Захоплення колекціонера. Спільні відкриття.')home.founderTitle=seed.datasets.homeCopy.uk.founderTitle;
 datasets.academyContent.uk.tasting.title=datasets.academyContent.uk.tasting.title.replace('Подорож у світ Віскі.','Подорож у світи Віскі.');
 datasets.whiskyTopics.forEach((topic,index)=>{
  topic.ru=seed.datasets.whiskyTopics[index]?.ru??[...topic.uk];
  datasets.academyContent.ru.programs[index]??=[...datasets.academyContent.uk.programs[index]];
  datasets.pagesCopy.ru.themes[index]??=datasets.pagesCopy.uk.themes[index];
 });
 for(const photo of content.gallery)photo.caption.ru=seed.gallery.find(item=>item.src===photo.src)?.caption.ru??photo.caption.en;
 for(const program of content.programs)program.details.ru='';
 content.translations.ru=false;
 return content;
}
async function init(env,user){
 if(!env.DB)fail('База D1 не подключена',503);
 await env.DB.batch([
  env.DB.prepare('INSERT OR IGNORE INTO cms_state(id,revision,draft,published,updated_at,updated_by) VALUES(1,0,?,?,?,?)').bind(JSON.stringify(seed),JSON.stringify(seed),new Date().toISOString(),user),
  env.DB.prepare("INSERT OR IGNORE INTO cms_versions(id,content,created_at,created_by,note) SELECT 'initial',published,updated_at,updated_by,'Исходная версия сайта' FROM cms_state WHERE id=1")
 ]);
}
async function writeContent(request,env,user,action){
 const body=await readJson(request);if(!Number.isInteger(body.revision)||body.revision<0)fail('Требуется версия черновика');
 const content=validateContent(body.content,seed);
 const current=await state(env);
 if(current?.revision!==body.revision)fail('Черновик изменён в другой вкладке. Сначала загрузите актуальную версию.',409);
 const previous=parse(current.draft);
 const mode=body.translationMode==='restore'?'restore':undefined;
 if(!mode)delete content.automaticTranslation;
 const translation=await updateTranslations(content,previous,{language:body.sourceLanguage,apiKey:env.DEEPL_API_KEY,mode});
 validateContent(content,seed);
 const publish=action==='publish'&&!translation?.pending;
 const text=JSON.stringify(content),time=new Date().toISOString();
 let results;
 if(publish){
  results=await env.DB.batch([
   env.DB.prepare('INSERT INTO cms_versions(id,content,created_at,created_by,note) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cms_state WHERE id=1 AND revision=?)').bind(crypto.randomUUID(),text,time,user,String(body.note||'Публикация').slice(0,300),body.revision),
   env.DB.prepare('UPDATE cms_state SET draft=?,published=?,revision=revision+1,updated_at=?,updated_by=? WHERE id=1 AND revision=?').bind(text,text,time,user,body.revision)
  ]);
 }else results=[await env.DB.prepare('UPDATE cms_state SET draft=?,revision=revision+1,updated_at=?,updated_by=? WHERE id=1 AND revision=?').bind(text,time,user,body.revision).run()];
 if(!results.at(-1).meta.changes)fail('Черновик изменён в другой вкладке. Сначала загрузите актуальную версию.',409);
 return json({revision:body.revision+1,updatedAt:time,published:publish,content,translation});
}
async function upload(request,env,user){
 if(!env.MEDIA)fail('Хранилище R2 не подключено',503);
 const length=Number(request.headers.get('Content-Length'));if(!length||length>16000000)fail('Файл должен быть меньше 16 МБ',413);
 const mime=request.headers.get('Content-Type'),ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4'}[mime];if(!ext)fail('Поддерживаются JPEG, PNG, WebP и MP4',415);
 const reader=request.body.getReader(),chunks=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>16000000){await reader.cancel();fail('Файл слишком большой',413)}chunks.push(value)}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
 const signature=String.fromCharCode(...bytes.slice(0,16));
 const valid=ext==='jpg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:ext==='png'?signature.startsWith('\x89PNG\r\n\x1a\n'):ext==='webp'?signature.startsWith('RIFF')&&signature.slice(8,12)==='WEBP':signature.slice(4,8)==='ftyp';
 if(!valid)fail('Содержимое файла не соответствует формату');
 const id=crypto.randomUUID(),key=id+'.'+ext,filename=decodeURIComponent(request.headers.get('X-Filename')||'media').slice(0,200);
 await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:mime,cacheControl:'public,max-age=31536000,immutable'}});
 try{await env.DB.prepare('INSERT INTO media(id,object_key,filename,mime,bytes,created_at,created_by) VALUES(?,?,?,?,?,?,?)').bind(id,key,filename,mime,size,new Date().toISOString(),user).run()}
 catch(error){await env.MEDIA.delete(key);throw error}
 return json({id,src:'/media/'+key,filename,mime,bytes:size},201);
}
const gmailAddress='omwhiskyacademy@gmail.com';
const gmailConfigured=env=>Boolean(env.GMAIL_CLIENT_ID&&env.GMAIL_CLIENT_SECRET&&env.GMAIL_REFRESH_TOKEN);
const base64=value=>btoa(Array.from(new TextEncoder().encode(value),byte=>String.fromCharCode(byte)).join(''));

async function gmailFetch(url,options,stage){
 try{return await fetch(url,options)}catch(error){
  const message=String(error?.message||'');
  const kind=error?.name==='TimeoutError'?'TIMEOUT':/redirect/i.test(message)?'REDIRECT':/network connection lost/i.test(message)?'CONNECTION_LOST':'REQUEST_FAILED';
  throw Object.assign(new Error('Google request failed'),{code:stage+'_'+kind});
 }
}

async function sendEnquiryEmail(env,{name,email,language,interest,message,test=false}){
 const tokenResponse=await gmailFetch('https://oauth2.googleapis.com/token',{
  method:'POST',
  headers:{'Content-Type':'application/x-www-form-urlencoded'},
  redirect:'manual',
  signal:AbortSignal.timeout(6000),
  body:new URLSearchParams({
   client_id:env.GMAIL_CLIENT_ID,
   client_secret:env.GMAIL_CLIENT_SECRET,
   refresh_token:env.GMAIL_REFRESH_TOKEN,
   grant_type:'refresh_token'
  }).toString()
 },'GOOGLE_OAUTH');
 if(!tokenResponse.ok)throw Object.assign(new Error('Google OAuth rejected the request'),{code:'GOOGLE_OAUTH_HTTP_'+tokenResponse.status});
 const {access_token}=await tokenResponse.json().catch(()=>({}));
 if(!access_token)throw Object.assign(new Error('Google did not return an access token'),{code:'GOOGLE_OAUTH_NO_TOKEN'});

 const subject=test?'OM Whisky Academy — тест доставки':'OM Whisky Academy — новая заявка';
 const text=['Имя: '+name,'Email: '+email,'Язык: '+language,'Темы: '+(interest||'—'),'',
  message,'','Копии заявок доступны в админке: https://omwhiskyacademy.com/admin/#enquiries'].join('\r\n');
 const headers=['From: OM Whisky Academy <'+gmailAddress+'>','To: '+gmailAddress];
 if(/^[\w.!#$%&'*+/=?^\x60{|}~-]+@[a-z0-9.-]+$/i.test(email))headers.push('Reply-To: '+email);
 headers.push('Subject: =?UTF-8?B?'+base64(subject)+'?=','MIME-Version: 1.0',
  'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64');
 const mime=[...headers,'',...base64(text).match(/.{1,76}/g)].join('\r\n');
 const raw=base64(mime).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const response=await gmailFetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{
  method:'POST',
  headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},
  redirect:'manual',
  signal:AbortSignal.timeout(6000),
  body:JSON.stringify({raw})
 },'GMAIL');
 if(!response.ok)throw Object.assign(new Error('Gmail rejected the email'),{code:'GMAIL_HTTP_'+response.status});
 const {id:messageId}=await response.json().catch(()=>({}));
 if(!messageId)throw Object.assign(new Error('Gmail did not return a message ID'),{code:'GMAIL_NO_MESSAGE_ID'});
 return messageId;
}
async function enquiry(request,env){
 sameOrigin(request);if(!env.DB||!env.TURNSTILE_SECRET||!env.TURNSTILE_SITE_KEY)fail('Отправка заявок ещё не подключена',503);
 const body=await readJson(request,18000);
 if(body.website)return json({received:true});
 const name=String(body.name||'').trim(),email=String(body.email||'').trim(),message=String(body.message||'').trim();
 const interest=String(body.interest||'').slice(0,200);
 if(!name||name.length>100||!email||email.length>200||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!message||message.length>3000||!languages.includes(body.language)||typeof body.token!=='string'||body.token.length>2048)fail('Проверьте имя, почту и сообщение');
 const check=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:body.token,remoteip:request.headers.get('CF-Connecting-IP')||''})});
 const result=await check.json();if(!result.success||result.hostname!==new URL(request.url).hostname||result.action!=='enquiry')fail('Проверка не пройдена. Повторите отправку.',403);
 const id=crypto.randomUUID();
 await env.DB.prepare('INSERT INTO enquiries(id,created_at,name,email,language,interest,message) VALUES(?,?,?,?,?,?,?)').bind(id,new Date().toISOString(),name,email,body.language,interest,message).run();
 if(gmailConfigured(env)){
  try{
   await sendEnquiryEmail(env,{name,email,language:body.language,interest,message});
  }catch(error){
   console.error('Enquiry email notification failed',error?.code||'unknown');
  }
 }
 return json({received:true},201);
}
async function admin(request,env,path,user){
 await init(env,user);
 if(path==='/api/admin/enquiry-email-test'&&request.method==='POST'){
  sameOrigin(request);
  if(!gmailConfigured(env))fail('Отправка писем пока не подключена: подключите Gmail API через OAuth',503);
  try{
   const messageId=await sendEnquiryEmail(env,{name:'Тест доставки',email:'test@example.com',language:'ru',interest:'Дегустации',message:'Проверка почтовой доставки. Это тестовое письмо.',test:true});
   return json({sent:true,messageId});
  }catch(error){fail('Почтовая служба отклонила письмо: '+(error?.code||'UNKNOWN'),502)}
 }
 if(path==='/api/admin/content'&&request.method==='GET'){const row=await state(env);return json({revision:row.revision,content:parse(row.draft),user,updatedAt:row.updated_at,autoTranslate:!!env.DEEPL_API_KEY})}
 if(path==='/api/admin/translation-check'&&request.method==='GET'){
  if(!env.DEEPL_API_KEY)fail('DeepL не подключён',503);
  const previous=structuredClone(seed),content=structuredClone(seed);
  const language=new URL(request.url).searchParams.get('lang')==='ru'?'ru':'uk';
  content.datasets.homeCopy[language].philosophyTitle=language==='ru'?'Дегустация виски. Новый взгляд':'Дегустація віскі. Новий погляд';
  const result=await updateTranslations(content,previous,{language,apiKey:env.DEEPL_API_KEY});
  return json({ok:result.pending===0&&result.updated===5,...result});
 }
 if(['/api/admin/draft','/api/admin/publish'].includes(path)&&request.method==='PUT'){sameOrigin(request);return writeContent(request,env,user,path.endsWith('publish')?'publish':'draft')}
 if(path==='/api/admin/versions'&&request.method==='GET')return json((await env.DB.prepare('SELECT id,created_at,created_by,note FROM cms_versions ORDER BY created_at DESC LIMIT 100').all()).results);
 if(/^\/api\/admin\/versions\/[a-z0-9-]+$/.test(path)&&request.method==='GET'){const row=await env.DB.prepare('SELECT content FROM cms_versions WHERE id=?').bind(path.split('/').at(-1)).first();if(!row)fail('Версия не найдена',404);return json(parse(row.content,{applyEditorial:false}))}
 if(path==='/api/admin/media'&&request.method==='POST'){sameOrigin(request);return upload(request,env,user)}
 if(path==='/api/admin/media'&&request.method==='GET')return json((await env.DB.prepare('SELECT id,object_key,filename,mime,bytes,created_at FROM media ORDER BY created_at DESC LIMIT 1000').all()).results.map(x=>({...x,src:'/media/'+x.object_key})));
 if(path==='/api/admin/enquiries'&&request.method==='GET'){
  const url=new URL(request.url),cursor=url.searchParams.get('before')||'',status=url.searchParams.get('status')||'';
  if(status&&!['new','active','closed'].includes(status))fail('Неверный статус');
  const [date,id]=cursor.split('|');
  const rows=await env.DB.prepare("SELECT * FROM enquiries WHERE (?='' OR status=?) AND (?='' OR created_at<? OR (created_at=? AND id<?)) ORDER BY created_at DESC,id DESC LIMIT 50").bind(status,status,cursor,date||'',date||'',id||'').all();
  const last=rows.results.at(-1);return json({items:rows.results,next:rows.results.length===50?last.created_at+'|'+last.id:null});
 }
 if(/^\/api\/admin\/enquiries\/[a-z0-9-]+$/.test(path)&&request.method==='PUT'){
  sameOrigin(request);const body=await readJson(request,24000);
  if(!['new','active','closed'].includes(body.status)||typeof body.notes!=='string'||body.notes.length>10000||!Number.isInteger(body.revision))fail('Некорректная заявка');
  const result=await env.DB.prepare('UPDATE enquiries SET status=?,notes=?,revision=revision+1 WHERE id=? AND revision=?').bind(body.status,body.notes,path.split('/').at(-1),body.revision).run();if(!result.meta.changes)fail('Заявка уже изменена. Обновите список.',409);return json({revision:body.revision+1});
 }
 fail('Маршрут не найден',404);
}
export default {async fetch(request,env){try{
 const url=new URL(request.url);
 if(url.protocol==='http:'&&url.hostname==='omwhiskyacademy.com'){url.protocol='https:';return Response.redirect(url,308)}
 let path;try{path=decodeURIComponent(url.pathname)}catch{fail('Некорректный адрес',400)}
 if(path==='/api/config')return json({enquiries:!!(env.DB&&env.TURNSTILE_SECRET&&env.TURNSTILE_SITE_KEY),siteKey:env.TURNSTILE_SITE_KEY||''});
 if(path==='/api/content'&&request.method==='GET'){const row=await state(env);const content=parse(row?.published);delete content.automaticTranslation;if(gmailConfigured(env))showDeliveryNotice(content);return json({content})}
 if(path==='/api/enquiries'&&request.method==='POST')return await enquiry(request,env);
 if(path.startsWith('/api/admin/')||path==='/admin'||path.startsWith('/admin/')){
  const user=await authenticate(request,env);
  if(path.startsWith('/api/'))return await admin(request,env,path,user);
  const response=await env.ASSETS.fetch(new Request(new URL(path==='/admin'?'/admin/':path,url),request));
  const headers=new Headers(response.headers);Object.entries(secure).forEach(([k,v])=>headers.set(k,v));headers.set('X-Frame-Options','DENY');return new Response(response.body,{status:response.status,headers});
 }
 if(/^\/media\/[a-z0-9-]+\.(?:jpg|png|webp|mp4)$/.test(path)){
  if(!['GET','HEAD'].includes(request.method))fail('Метод не разрешён',405);if(!env.MEDIA)fail('Файл не найден',404);
  const object=await env.MEDIA.get(path.slice(7),{range:request.headers});if(!object)fail('Файл не найден',404);
  const headers=new Headers({'X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'});object.writeHttpMetadata(headers);headers.set('ETag',object.httpEtag);
  if(object.range){headers.set('Content-Range',`bytes ${object.range.offset}-${object.range.offset+object.range.length-1}/${object.size}`);headers.set('Content-Length',object.range.length)}else headers.set('Content-Length',object.size);
  return new Response(request.method==='HEAD'?null:object.body,{status:object.range?206:200,headers});
 }
 if(path.startsWith('/api/'))fail('Маршрут не найден',404);
 if(!['GET','HEAD'].includes(request.method))fail('Метод не разрешён',405);
 if(path==='/sitemap.xml')return new Response(request.method==='HEAD'?null:sitemap(),{
  headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=3600'}
 });
 let response=await env.ASSETS.fetch(request);
 // Workers Static Assets can return 200 for a Range request. Safari probes MP4s with byte ranges.
 if(request.method==='GET'&&path.endsWith('.mp4')&&response.status===200&&response.headers.get('Content-Type')?.startsWith('video/mp4')){
  const range=/^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('Range')||'');
  const validator=request.headers.get('If-Range');
  if(range&&(range[1]||range[2])&&(!validator||validator===response.headers.get('ETag'))){
   const bytes=await response.arrayBuffer(),size=bytes.byteLength;
   const start=range[1]?Number(range[1]):Math.max(0,size-Number(range[2]));
   const end=range[1]&&range[2]?Math.min(Number(range[2]),size-1):size-1;
   const headers=new Headers(response.headers);
   headers.set('Accept-Ranges','bytes');
   if(start>=size||end<start){
    headers.set('Content-Range',`bytes */${size}`);
    headers.set('Content-Length','0');
    return new Response(null,{status:416,headers});
   }
   headers.set('Content-Range',`bytes ${start}-${end}/${size}`);
   headers.set('Content-Length',String(end-start+1));
   return new Response(bytes.slice(start,end+1),{status:206,headers});
  }
 }
 if(response.headers.get('Content-Type')?.includes('text/html')&&env.DB){
  const row=await state(env),content=parse(row?.published),pageName=path.replace(/\/$/,'').split('/').pop()||'index.html',page=pageName.includes('.')?pageName:pageName+'.html',lang=languages.includes(url.searchParams.get('lang'))?url.searchParams.get('lang'):'en',seo=content.pages[page]?.seo[lang];
  if(seo&&typeof HTMLRewriter!=='undefined'){
   const tasting=page==='tastings.html';
   const canonical=tasting?tastingUrl(lang):siteOrigin+publicPagePath(page);
   const rewriter=new HTMLRewriter()
    .on('title',{element(e){e.setInnerContent(seo.title)}})
    .on('meta[name="description"]',{element(e){e.setAttribute('content',seo.description)}})
    .on('head',{element(e){
     e.append(`<link rel="canonical" href="${canonical}">`,{html:true});
     if(tasting){
      for(const locale of [...languages,'x-default'])e.append(`<link rel="alternate" hreflang="${locale}" href="${tastingUrl(locale==='x-default'?'en':locale)}">`,{html:true});
     }
     if(seo.image)e.append(`<meta property="og:image" content="${escapeHtml(new URL(seo.image,url.origin).href)}">`,{html:true});
    }});
   if(tasting)renderTastings(rewriter,content,lang);
   const grid=page==='collection.html'?'.new-collection-grid':tasting?'.tasting-photo-grid':null;
   if(grid){
    const album=page.replace('.html',''),label=content.datasets.copy[lang].photoLabel;
    const cards=content.gallery.filter(photo=>photo.album===album).map(photo=>{
     const src=escapeHtml(photo.src),caption=escapeHtml(photo.caption[lang]||'');
     return `<figure><button type="button" class="gallery-item" data-photo="${src}" aria-label="${escapeHtml(label)}"><img src="${src}" alt="${caption}" loading="lazy"></button><figcaption>${caption}</figcaption></figure>`;
    }).join('');
    rewriter.on(grid,{element(e){e.setInnerContent(cards,{html:true})}});
   }
   response=rewriter.transform(response);
  }
 }
 return response;
 }catch(error){return json({error:error.status?error.message:'Ошибка сервера. Изменения не подтверждены.'},error.status||500)}}};
