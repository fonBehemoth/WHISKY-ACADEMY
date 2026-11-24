import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import vm from 'node:vm';import {JSDOM} from 'jsdom';import seed from '../seed.mjs';
const root=new URL('../public/',import.meta.url);
async function load(file,content=structuredClone(seed),pathname=file){
 const html=await fs.readFile(new URL(file,root),'utf8');
 const dom=new JSDOM(html,{url:'https://omwhiskyacademy.com/'+pathname+'?lang=en',runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window;
 w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};w.ResizeObserver=class{observe(){}};
 w.HTMLElement.prototype.animate=()=>({cancel(){},finished:Promise.resolve()});w.HTMLMediaElement.prototype.load=()=>{};w.HTMLMediaElement.prototype.play=()=>Promise.resolve();w.HTMLMediaElement.prototype.pause=()=>{};
 w.fetch=async url=>({ok:true,json:async()=>String(url).includes('/api/content')?{content}:{enquiries:false}});
 const ctx=dom.getInternalVMContext();
 for(const tag of w.document.querySelectorAll('script[src]')){const src=tag.getAttribute('src').split('?')[0].replace(/^\//,'');if(['editorial-reveal.js','silk-field.js'].includes(src))continue;new vm.Script(await fs.readFile(new URL(src,root),'utf8'),{filename:src}).runInContext(ctx)}
 await new Promise(r=>setTimeout(r,20));return dom;
}
test('CMS seeds every page without errors, preserves translations and galleries',async()=>{
 for(const file of Object.keys(seed.pages)){const dom=await load(file);try{const doc=dom.window.document;assert.equal(doc.querySelectorAll('main [data-cms-section]').length,seed.pages[file].sections.length,file);if(file==='collection.html')assert.equal(doc.querySelectorAll('.new-collection-grid figure').length,10);if(file==='tastings.html')assert.equal(doc.querySelectorAll('.tasting-photo-grid figure').length,5);assert.equal(doc.title,seed.pages[file].seo.en.title)}finally{dom.window.close()}}
});
test('Cloudflare extensionless URLs apply CMS SEO and collection galleries',async()=>{
 for(const pathname of ['collection','collection/']){const content=structuredClone(seed);content.pages['collection.html'].seo.en.title='CMS collection title';const dom=await load('collection.html',content,pathname);try{assert.equal(dom.window.document.title,'CMS collection title');assert.equal(dom.window.document.querySelectorAll('.new-collection-grid figure').length,10)}finally{dom.window.close()}}
});

test('the homepage renders the edited hero title from its CMS fields',async()=>{
 const content=structuredClone(seed);
 content.datasets.homeCopy.de.heroTitle='Die Kunst,<br><em>Whisky</em> zu<br>verstehen';
 content.datasets.copy.de.heroTitle='Die Kunst,<br><em>Whisky</em> zu<br>Verstehen';
 const dom=await load('index.html',content);
 try{
  const doc=dom.window.document;
  doc.querySelector('header [data-lang="de"]').click();
  assert.equal(doc.querySelector('h1[data-t="heroTitle"]').innerHTML,content.datasets.homeCopy.de.heroTitle);
 }finally{dom.window.close()}
});
test('published headings keep internal dots and omit the final full stop in all languages',async()=>{
 const dom=await load('index.html');
 try{
  const doc=dom.window.document;
  for(const lang of Object.keys(seed.datasets.homeCopy)){
   doc.querySelector(`header [data-lang="${lang}"]`).click();
   const text=doc.querySelector('#homeFounderCopy h2').textContent;
   assert.equal(text,seed.datasets.homeCopy[lang].founderTitle.replace(/\.$/,''));
   const philosophy=seed.datasets.homeCopy[lang].philosophyTitle;
   assert.equal(doc.querySelector('#homePhilosophyCopy h2').textContent,philosophy.replace(/\.$/,''));
  }
  const heading=doc.createElement('h3');
  heading.innerHTML='Первое предложение про виски. <em>Второе про виски.</em>';
  const paragraph=doc.createElement('p');
  paragraph.innerHTML='<em>виски</em> изучают в OM Whisky Academy. Виски сравнивают с другими <em>Виски</em>.';
  doc.querySelector('main').append(heading,paragraph);
  await Promise.resolve();
  assert.equal(heading.innerHTML,'Первое предложение про Виски. <em>Второе про Виски</em>');
  assert.equal(paragraph.innerHTML,'<em>Виски</em> изучают в OM Whisky Academy. Виски сравнивают с другими <em>виски</em>.');
 }finally{dom.window.close()}
});

test('edited CTA survives re-render and language switch; section order and fact strip remain stable',async()=>{
 const content=structuredClone(seed),page=content.pages['index.html'];const heroLink=page.links.find(l=>l.label==='Explore tasting experiences');assert.ok(heroLink);heroLink.href='contact.html#enquiry';
 [page.sections[2],page.sections[3]]=[page.sections[3],page.sections[2]];
 content.datasets.homeCopy.en.founderTitle='Edited founder';content.datasets.homeCopy.uk.founderTitle='Змінений заголовок';
 const dom=await load('index.html',content);try{const w=dom.window,doc=w.document;assert.equal(doc.querySelector('[data-t="heroCta"]').getAttribute('href'),'contact.html#enquiry');assert.equal(doc.querySelector('#homeFounderCopy h2').textContent,'Edited founder');
 assert.equal(doc.querySelector('main').children[1].id,'homeCredentials');assert.deepEqual([...doc.querySelectorAll('main>[data-cms-section]')].map(e=>e.dataset.cmsSection),page.sections.map(s=>s.id));
 vm.runInContext('render("uk")',dom.getInternalVMContext());assert.equal(doc.querySelector('#homeFounderCopy h2').textContent,'Змінений заголовок');assert.equal(doc.querySelector('[data-t="heroCta"]').getAttribute('href'),'/contact.html?lang=uk#enquiry');
 }finally{dom.window.close()}
});
test('the contact form keeps multiple selected topics when switching to Russian',async()=>{
 const dom=await load('contact.html');
 try{
  const doc=dom.window.document;
  doc.querySelector('[data-choice="education"]').click();
  doc.querySelector('header [data-lang="ru"]').click();
  assert.equal(doc.documentElement.lang,'ru');
  assert.deepEqual([...doc.querySelectorAll('[data-choice][aria-pressed="true"]')].map(el=>el.textContent),['Обучение','Дегустации']);
  assert.match(doc.querySelector('.footer-nav a').search,/lang=ru/);
  doc.querySelector('[data-choice="education"]').click();
  assert.deepEqual(vm.runInContext('selectedInterestLabels().join(", ")',dom.getInternalVMContext()),'Дегустации');
 }finally{dom.window.close()}
});
test('published contact form can connect to its API and never downloads a draft',async()=>{
 const dom=await load('contact.html');
 try{
  const w=dom.window,doc=w.document,form=doc.getElementById('enquiry');
  const csp=doc.querySelector('meta[http-equiv="Content-Security-Policy"]').content;
  assert.match(csp,/connect-src 'self' https:\/\/challenges\.cloudflare\.com;/);
  assert.equal(form.hasAttribute('data-hosted-enquiry'),true);
  assert.equal(form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true})),false);
  assert.equal(doc.getElementById('formStatus').textContent,'Sending failed. Please try again.');
 }finally{dom.window.close()}
});
test('swiping a photo opened from the CMS gallery displays the next photo',async()=>{
 const dom=await load('collection.html');
 try{
  const w=dom.window,doc=w.document,dialog=doc.getElementById('lightbox');
  dialog.showModal=()=>{dialog.open=true};
  const photos=doc.querySelectorAll('.new-collection-grid [data-photo]');
  photos[0].click();
  const point=(type,x)=>{const event=new w.Event(type,{bubbles:true});Object.assign(event,{pointerType:'touch',clientX:x,clientY:70});dialog.dispatchEvent(event)};
  point('pointerdown',200);point('pointerup',100);
  assert.equal(dialog.querySelector('img').getAttribute('src'),photos[1].dataset.photo);
 }finally{dom.window.close()}
});
test('new hidden programme and existing descriptions render from CMS data',async()=>{
 const content=structuredClone(seed),id=16;content.programs.push({id,group:1,hidden:true,details:Object.fromEntries(['en','de','uk','fr','it','ru'].map(l=>[l,'90 minutes']))});
 for(const l of ['en','de','uk','fr','it','ru']){content.datasets.academyContent[l].programs.push(['New programme','New subtitle','New description']);content.datasets.pagesCopy[l].themes.push('New programme')}content.datasets.whiskyTopics.push(Object.fromEntries(['en','de','uk','fr','it','ru'].map(l=>[l,['New subtitle','New description']])));
 const dom=await load('tastings.html',content);try{const button=dom.window.document.querySelector('[data-theme="16"]');assert.ok(button);assert.equal(button.hidden,true);assert.ok(button.closest('#programme-group-2'));assert.ok(button.textContent.includes('90 minutes'))}finally{dom.window.close()}
});
test('the collection heading switches the count with the selected language',async()=>{
 const dom=await load('collection.html');
 try{
  const doc=dom.window.document;
  const counts={en:'Over 2,000',de:'Über 2.000',fr:'Plus de 2\u00a0000',it:'Oltre 2.000',uk:'Понад 2\u00a0000',ru:'Более 2\u00a0000'};
  for(const [lang,count] of Object.entries(counts)){
   doc.querySelector(`header [data-lang="${lang}"]`).click();
   assert.equal(doc.querySelector('h1 [data-n="collectionTotal"]').textContent,count);
  }
 }finally{dom.window.close()}
});
test('programme descriptions are present in the cards and the existing modal opens',async()=>{
 const dom=await load('tastings.html');
 try{
  const d=dom.window.document,trigger=d.querySelector('[data-theme="0"]');
  const description=seed.datasets.whiskyTopics[0].en[1].toLowerCase();
  assert.equal(trigger.tagName,'SUMMARY');
  assert.ok(trigger.parentElement.querySelector('.programme-description').textContent.toLowerCase().includes(description));
  d.querySelector('#ageGate').hidden=true;
  const dialog=d.querySelector('#topicDialog');
  dialog.showModal=()=>dialog.setAttribute('open','');
  trigger.click();
  assert.ok(dialog.open);
  assert.ok(dialog.querySelector('.topic-body').textContent.toLowerCase().includes(description));
 }finally{dom.window.close()}
});
