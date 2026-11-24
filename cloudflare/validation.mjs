export const languages=['en','de','uk','fr','it','ru'];
export function fail(message,status=400){throw Object.assign(Error(message),{status})}
export function safeUrl(value,{media=false}={}){
 if(typeof value!=='string'||value.length>2000||/[\u0000-\u0020\\<>"']/.test(value))return false;
 if(media)return /^\/media\/[a-z0-9-]+\.(?:jpg|png|webp|mp4)$/.test(value)||/^[a-zA-Z0-9_.-]+\.(?:jpg|jpeg|png|webp|mp4)$/.test(value);
 return /^(?:https:\/\/[^/]+|mailto:[^@]+@[^@]+|tel:\+?[\d()-]+|#[\w-]+|(?:\/|[\w-]+\.html)(?!\/))/.test(value)&&!value.startsWith('//');
}
export function validateContent(content,seed){
 if(!content||typeof content!=='object'||content.schema!==1)fail('Неверный формат содержимого');
 function walk(value,base,path=''){
  if(typeof base==='string'){
   if(typeof value!=='string'||value.length>30000||/[\u0000-\u0008]/.test(value))fail('Некорректное поле '+path);
   return;
  }
  if(Array.isArray(base)){
   if(/\.academyContent\.(en|de|uk|fr|it|ru)\.programs$/.test(path)){
    if(!Array.isArray(value)||value.length<1||value.length>100||value.some(p=>!Array.isArray(p)||p.length<3||p.length>30||p.some(x=>typeof x!=='string'||x.length>30000)))fail('Неверная программа');return;
   }
   if(path==='datasets.whiskyTopics'){
    if(!Array.isArray(value)||value.length<1||value.length>100||value.some(p=>!languages.every(l=>Array.isArray(p[l])&&p[l].length>=2&&p[l].length<=29&&p[l].every(x=>typeof x==='string'&&x.length<=30000))))fail('Неверное описание программы');return;
   }
   if(/\.pagesCopy\.(en|de|uk|fr|it|ru)\.themes$/.test(path)){
    if(!Array.isArray(value)||value.length<1||value.length>100||value.some(x=>typeof x!=='string'||x.length>500))fail('Неверные названия программ');return;
   }
   if(!Array.isArray(value)||value.length!==base.length)fail('Нельзя менять структуру переводов: '+path);
   return base.forEach((v,i)=>walk(value[i],v,path+'.'+i));
  }
  if(!value||typeof value!=='object'||Object.keys(value).sort().join()!==Object.keys(base).sort().join())fail('Неверные поля '+path);
  for(const key of Object.keys(base))walk(value[key],base[key],path+'.'+key);
 }
 walk(content.datasets,seed.datasets,'datasets');
 if(!content.pages||Object.keys(content.pages).sort().join()!==Object.keys(seed.pages).sort().join())fail('Неверный список страниц');
 for(const [page,info] of Object.entries(content.pages)){
  const original=seed.pages[page];
  if(!Array.isArray(info.sections)||info.sections.length!==original.sections.length||new Set(info.sections.map(s=>s.id)).size!==original.sections.length)fail('Неверная структура страницы');
  for(const section of info.sections)if(!original.sections.some(s=>s.id===section.id)||typeof section.hidden!=='boolean')fail('Неизвестный блок');
  for(const lang of languages){const seo=info.seo?.[lang];if(!seo||typeof seo.title!=='string'||seo.title.length>160||typeof seo.description!=='string'||seo.description.length>500||seo.image&&!safeUrl(seo.image,{media:true}))fail('Неверные SEO-поля')}
  if(!Array.isArray(info.images)||info.images.length!==original.images.length)fail('Неверный список изображений');
  for(let i=0;i<info.images.length;i++){const image=info.images[i];if(image.id!==original.images[i].id||!safeUrl(image.src,{media:true})||!languages.every(l=>typeof image.alt?.[l]==='string'&&image.alt[l].length<=500))fail('Неверное изображение')}
  if(!Array.isArray(info.links)||info.links.length!==original.links.length)fail('Неверный список ссылок');
  if(!Array.isArray(info.videos)||info.videos.length!==original.videos.length||info.videos.some((v,i)=>v.id!==original.videos[i].id||!safeUrl(v.src,{media:true})||!v.src.endsWith('.mp4')))fail('Неверное видео');
  for(let i=0;i<info.links.length;i++)if(info.links[i].id!==original.links[i].id||!safeUrl(info.links[i].href))fail('Недопустимая ссылка');
 }
 if(!Array.isArray(content.gallery)||content.gallery.length>200)fail('Слишком большая галерея');
 for(const photo of content.gallery)if(!['collection','tastings'].includes(photo.album)||!safeUrl(photo.src,{media:true})||!languages.every(l=>typeof photo.caption?.[l]==='string'&&photo.caption[l].length<=500)||typeof photo.category!=='string'||photo.category.length>100)fail('Неверная карточка коллекции');
 const count=content.datasets.academyContent.en.programs.length;
 if(!Array.isArray(content.programs)||content.programs.length!==count||new Set(content.programs.map(p=>p.id)).size!==count||content.programs.some(p=>!Number.isInteger(p.id)||p.id<0||p.id>=count||![0,1,2].includes(p.group)||typeof p.hidden!=='boolean'||!languages.every(l=>typeof p.details?.[l]==='string'&&p.details[l].length<=1000)))fail('Неверный список программ');
 if(content.datasets.whiskyTopics.length!==count||!languages.every(l=>content.datasets.academyContent[l].programs.length===count&&content.datasets.pagesCopy[l].themes.length===count))fail('Число программ должно совпадать во всех языках');
 if(!content.translations||!languages.every(l=>typeof content.translations[l]==='boolean'))fail('Неверный статус переводов');
 if(!content.contact||!['email','phone','instagram','facebook'].every(k=>typeof content.contact[k]==='string'&&content.contact[k].length<500))fail('Неверные контакты');
 if(content.contact.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(content.contact.email))fail('Некорректная почта');
 if(content.contact.phone&&!/^\+?[\d ()-]{5,40}$/.test(content.contact.phone))fail('Некорректный телефон');
 for(const key of ['instagram','facebook'])if(content.contact[key]&&!/^https:\/\//.test(content.contact[key]))fail('Ссылка должна начинаться с https://');
 if(JSON.stringify(content).length>1500000)fail('Слишком большой объём содержимого',413);
 return content;
}
export async function readJson(request,limit=1600000){
 if(!request.headers.get('Content-Type')?.includes('application/json'))fail('Ожидается JSON',415);
 const reader=request.body?.getReader();if(!reader)fail('Пустой запрос');let bytes=0;const chunks=[];
 while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>limit){await reader.cancel();fail('Слишком большой запрос',413)}chunks.push(value)}
 const body=new Uint8Array(bytes);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.length}
 try{return JSON.parse(new TextDecoder().decode(body))}catch{fail('Неверный JSON')}
}
