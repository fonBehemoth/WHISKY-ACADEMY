import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import vm from 'node:vm';import {JSDOM} from 'jsdom';import seed from '../seed.mjs';import {validateContent} from '../validation.mjs';
const flush=()=>new Promise(r=>setTimeout(r,15));
test('admin edits data, adds a hidden programme and separates draft save from publication',async()=>{
 const html=await fs.readFile(new URL('../admin/index.html',import.meta.url),'utf8'),script=await fs.readFile(new URL('../admin/admin.js',import.meta.url),'utf8'),dom=new JSDOM(html,{url:'https://omwhiskyacademy.com/admin/',runScripts:'outside-only'}),w=dom.window,doc=w.document;
 let lastDraft=null,published=null,revision=0;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.fetch=async(url,options={})=>{
  const path=String(url).split('/api/admin/')[1];let data;
  if(path==='content')data={content:structuredClone(seed),revision,user:'Local test editor'};
  else if(path==='media'&&options.method==='POST'){
   assert.equal(options.body.name,'new-photo.webp');assert.equal(options.headers['Content-Type'],'image/webp');
   data={src:'/media/abcdef.webp'};
  }
  else if(path==='media')data=[];
  else if(path==='draft'||path==='publish'){const body=JSON.parse(options.body);validateContent(body.content,seed);assert.equal(body.revision,revision);revision++;if(path==='draft')lastDraft=body.content;else published=body.content;data={revision,updatedAt:new Date().toISOString()}}
  else if(path==='enquiries')data={items:[],next:null};else if(path==='versions')data=[];else throw Error(path);
  return{ok:true,json:async()=>data};
 };
 try{
  new vm.Script(script).runInContext(dom.getInternalVMContext());await flush();assert.equal(doc.querySelector('#save').disabled,false);
  assert.equal(doc.querySelector('[aria-label="Язык редактирования"]').value,'ru');
  const title=[...doc.querySelectorAll('#editor label')].find(l=>l.firstChild.textContent==='Главный заголовок').querySelector('input,textarea');title.value='Изучаем Виски';title.dispatchEvent(new w.Event('input',{bubbles:true}));
  doc.querySelector('#save').click();await flush();assert.equal(lastDraft.datasets.homeCopy.ru.heroTitle,'Изучаем <em>Виски</em>');assert.equal(lastDraft.datasets.homeCopy.en.heroTitle,seed.datasets.homeCopy.en.heroTitle);assert.deepEqual(lastDraft.datasets.whiskyTopics[0].ru,seed.datasets.whiskyTopics[0].ru);assert.equal(published,null);
  for(const view of ['programs','media','gallery','layout','settings','enquiries','history']){doc.querySelector(`[data-view="${view}"]`).click();await flush();assert.equal(doc.querySelector('#status').classList.contains('error'),false,view)}
  doc.querySelector('[data-view="gallery"]').click();await flush();
  const album=doc.querySelector('[aria-label="Галерея для новой фотографии"]');
  album.value='tastings';album.dispatchEvent(new w.Event('change'));
  const upload=doc.querySelector('#editor input[type=file]');
  let pickerOpened=false;upload.addEventListener('click',()=>{pickerOpened=true});
  [...doc.querySelectorAll('#editor button')].find(b=>b.textContent==='Добавить фотографию').click();
  assert.equal(pickerOpened,true);
  Object.defineProperty(upload,'files',{value:[new w.File(['test'],'new-photo.webp',{type:'image/webp'})]});
  upload.dispatchEvent(new w.Event('change'));await flush();
  assert.match(doc.querySelector('#status').textContent,/Фото добавлено/);
  doc.querySelector('#save').click();await flush();
  assert.equal(lastDraft.gallery.at(-1).album,'tastings');assert.equal(lastDraft.gallery.at(-1).src,'/media/abcdef.webp');
  doc.querySelector('[data-view="programs"]').click();await flush();[...doc.querySelectorAll('#editor button')].find(b=>b.textContent==='Новая программа').click();await flush();doc.querySelector('#save').click();await flush();assert.equal(lastDraft.programs.length,17);assert.equal(lastDraft.programs.at(-1).hidden,true);
  doc.querySelector('#publish').click();assert.equal(doc.querySelector('#publishDialog').open,true);assert.equal(published,null);
  doc.querySelector('#publishDialog').returnValue='publish';doc.querySelector('#publishDialog').dispatchEvent(new w.Event('close'));await flush();assert.equal(published.programs.length,17);
 }finally{w.close()}
});
