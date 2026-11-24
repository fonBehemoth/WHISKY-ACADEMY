(()=>{
 const datasets={copy,pagesCopy,homeCopy,academyContent,authorGalleryCopy,newCollectionCaptions,tastingGalleryCopy,whiskyTopics,privacyCopy};
 const pageName=location.pathname.replace(/\/$/,'').split('/').pop()||'index.html',file=pageName.includes('.')?pageName:pageName+'.html',preview=new URLSearchParams(location.search).get('cms-preview')==='1';
 let content=null,applying=false;
 const lang=()=>document.documentElement.lang;
 function apply(){
  if(!content||applying)return;applying=true;
  try{
   const info=content.pages[file];if(!info)return;
   const links=[...document.querySelectorAll('a[href]')].filter(a=>(a.hasAttribute('data-cms-link')||!a.getAttribute('href').startsWith('#'))&&!a.matches('.wordmark,.skip')&&!a.closest('#cmsContacts,.privacy-links,.privacy-banner,.privacy-dialog,.privacy-form-note'));
   links.forEach((a,i)=>{if(!a.hasAttribute('data-cms-link'))a.dataset.cmsLink='link-'+i});
   const main=document.querySelector('main');
   const slots=main?[...main.children].filter(el=>el.hasAttribute('data-cms-section')):[],ordered=info.sections.map(section=>{const el=slots.find(e=>e.dataset.cmsSection===section.id);if(el)el.hidden=section.hidden;return el}).filter(Boolean);
   // Preserve non-section content such as the fact strip between its neighbouring blocks.
   const markers=slots.map(el=>{const marker=document.createComment('cms-section');el.before(marker);return marker});
   ordered.forEach((el,i)=>markers[i].replaceWith(el));
   info.images.forEach(image=>{const el=document.querySelector(`[data-cms-media="${image.id}"]`);if(el){el.src=image.src;el.alt=image.alt[lang()]||'';const button=el.closest('[data-photo]');if(button)button.dataset.photo=image.src}});
   info.links.forEach(link=>{
    const el=document.querySelector(`[data-cms-link="${link.id}"]`);if(!el)return;
    const url=new URL(link.href,location.href),name=url.pathname.replace(/\/$/,'').split('/').pop()||'index';
    if(url.origin===location.origin&&content.pages[name.endsWith('.html')?name:name+'.html']&&lang()!=='en'){
     url.searchParams.set('lang',lang());el.href=url.pathname+url.search+url.hash;
    }else el.href=link.href;
   });
   info.videos.forEach(video=>{const el=document.querySelector(`[data-cms-video="${video.id}"]`);if(el&&el.dataset.cmsSrc!==video.src){el.dataset.cmsSrc=video.src;const source=el.querySelector('source');if(source){source.dataset.src=video.src;if(source.hasAttribute('src')){source.src=video.src;el.load()}}else if(el.hasAttribute('src')){el.src=video.src;el.load()}}});
   document.querySelectorAll('[data-cms-extra]').forEach(el=>el.remove());
   const grid=document.querySelector('.new-collection-grid,.tasting-photo-grid');
   const album=file==='collection.html'?'collection':file==='tastings.html'?'tastings':null;
   if(grid&&album)grid.replaceChildren();
   if(grid&&album)for(const photo of content.gallery.filter(p=>p.album===album)){
    const figure=document.createElement('figure'),button=document.createElement('button'),image=document.createElement('img'),caption=document.createElement('figcaption');
    figure.dataset.cmsExtra='true';figure.dataset.category=photo.category;button.type='button';button.className='gallery-item';button.dataset.photo=photo.src;image.src=photo.src;image.alt=photo.caption[lang()]||'';image.loading='lazy';caption.textContent=photo.caption[lang()]||'';
    button.append(image);figure.append(button,caption);grid.append(figure);
    button.addEventListener('click',()=>{const dialog=document.getElementById('lightbox');if(dialog){const img=dialog.querySelector('img');img.src=photo.src;img.alt=image.alt;dialog.showModal()}});
   }
   if(grid&&album){let filter=document.getElementById('cmsCategory');if(filter)filter.remove();const categories=[...new Set(content.gallery.filter(p=>p.album===album).map(p=>p.category).filter(Boolean))];if(categories.length){filter=document.createElement('select');filter.id='cmsCategory';const all=document.createElement('option');all.value='';all.textContent={en:'All categories',de:'Alle Kategorien',uk:'Усі категорії',fr:'Toutes les catégories',it:'Tutte le categorie',ru:'Все категории'}[lang()];filter.append(all);for(const category of categories){const option=document.createElement('option');option.value=category;option.textContent=category;filter.append(option)}filter.setAttribute('aria-label',all.textContent);filter.addEventListener('change',()=>{grid.querySelectorAll('figure').forEach(f=>f.hidden=!!filter.value&&f.dataset.category!==filter.value)});grid.before(filter)}}
   const seo=info.seo[lang()];if(seo){document.title=seo.title;document.querySelector('meta[name="description"]')?.setAttribute('content',seo.description)}
   if(file==='contact.html'&&Object.values(content.contact).some(Boolean)){
    let contacts=document.getElementById('cmsContacts');if(!contacts){contacts=document.createElement('div');contacts.id='cmsContacts';document.querySelector('#enquiry')?.before(contacts)}contacts.replaceChildren();
    for(const [key,value] of Object.entries(content.contact)){if(!value)continue;const a=document.createElement('a');a.className='text-link';a.textContent=value;a.href=key==='email'?'mailto:'+value:key==='phone'?'tel:'+value.replace(/\s/g,''):value;contacts.append(a,document.createElement('br'))}
   }
  }finally{applying=false}
 }
 fetch(preview?'/api/admin/content':'/api/content',{credentials:'same-origin',cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{
  content=data.content;window.cmsPrograms=content.programs;
  for(const [name,value] of Object.entries(content.datasets)){const target=datasets[name];if(Array.isArray(target))target.splice(0,target.length,...value);else Object.assign(target,value)}
  render(lang());apply();
  if(preview){const banner=document.createElement('p');banner.textContent='Предпросмотр сохранённого черновика — изменения ещё не опубликованы';banner.setAttribute('role','status');banner.className='cms-preview-banner';document.body.append(banner)}
 }).catch(()=>{if(preview){const p=document.createElement('p');p.textContent='Предпросмотр недоступен: войдите в панель и сохраните черновик.';document.body.prepend(p)}});
 window.addEventListener('wa:language',apply);
 const form=document.getElementById('enquiry');if(!form)return;
 const messages={ru:['Отправить запрос','Ваш запрос получен.','Отправить запрос не удалось. Попробуйте ещё раз.','Ваше сообщение будет отправлено OM Whisky Academy.'],en:['Send enquiry','Your enquiry has been received.','Sending failed. Please try again.','Your message will be sent to OM Whisky Academy.'],de:['Anfrage senden','Ihre Anfrage ist eingegangen.','Senden fehlgeschlagen. Bitte erneut versuchen.','Ihre Nachricht wird an OM Whisky Academy gesendet.'],uk:['Надіслати запит','Ваш запит отримано.','Не вдалося надіслати. Спробуйте ще раз.','Ваше повідомлення буде надіслано OM Whisky Academy.'],fr:['Envoyer la demande','Votre demande a été reçue.','Échec de l’envoi. Veuillez réessayer.','Votre message sera envoyé à OM Whisky Academy.'],it:['Invia richiesta','La richiesta è stata ricevuta.','Invio non riuscito. Riprova.','Il messaggio sarà inviato a OM Whisky Academy.']};
 const submit=form.querySelector('[type="submit"]');
 const status=document.getElementById('formStatus');
 const label=()=>{const t=messages[lang()]||messages.en;submit.textContent=t[0];const note=document.querySelector('[data-t="formNote"]');if(note)note.textContent=t[3]};
 label();window.addEventListener('wa:language',label);
 const unavailable=()=>{status.textContent=(messages[lang()]||messages.en)[2]};
 form.addEventListener('submit',event=>{event.preventDefault();unavailable()});
 fetch('/api/config').then(r=>{if(!r.ok)throw Error();return r.json()}).then(config=>{
  if(!config.enquiries){unavailable();return}
  let widget=null,busy=false;
  const mount=document.createElement('div');form.append(mount);const honeypot=document.createElement('input');honeypot.name='website';honeypot.tabIndex=-1;honeypot.autocomplete='off';honeypot.hidden=true;form.append(honeypot);
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.onload=()=>{widget=turnstile.render(mount,{sitekey:config.siteKey,action:'enquiry'})};document.head.append(script);
  form.addEventListener('submit',async event=>{
   event.preventDefault();event.stopImmediatePropagation();if(busy)return;
   const t=messages[lang()]||messages.en,status=document.getElementById('formStatus'),token=widget!==null?turnstile.getResponse(widget):'';
   if(!token){status.textContent=t[2];return}busy=true;const submit=form.querySelector('[type="submit"]');submit.disabled=true;
   try{const fields=new FormData(form),response=await fetch('/api/enquiries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:fields.get('name'),email:fields.get('email'),message:fields.get('message'),website:fields.get('website'),language:lang(),interest:selectedInterestLabels().join(', '),token})});if(!response.ok)throw Error();status.textContent=t[1];form.reset()}catch{status.textContent=t[2]}finally{busy=false;submit.disabled=false;turnstile.reset(widget)}
  },true);
 }).catch(unavailable);
})();
