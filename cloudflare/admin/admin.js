(()=>{
 const $=s=>document.querySelector(s),editor=$('#editor'),status=$('#status');
 const languages={en:'English',de:'Deutsch',uk:'Українська',fr:'Français',it:'Italiano',ru:'Русский'};
 const titles={content:'Тексты и переводы',programs:'Дегустации',media:'Медиатека',gallery:'Коллекция и галереи',layout:'Структура и кнопки',settings:'Контакты и SEO',enquiries:'Заявки',history:'История публикаций'};
 const pages={'index.html':'Главная','author.html':'Об авторе','collection.html':'Коллекция','tastings.html':'Дегустации','projects.html':'Проекты','project-linkwood.html':'Проект Linkwood','contact.html':'Контакты'};
 const labels={heroTitle:'Главный заголовок',heroSub:'Вступительный текст',heroCta:'Кнопка первого экрана',heroCollectionLine:'Строка о коллекции',proofs:'Факты',philosophyLabel:'Подпись блока философии',philosophyTitle:'Заголовок философии',philosophyParagraphs:'Текст философии',philosophyAlt:'Описание фотографии',tastingLabel:'Подпись дегустаций',tastingTitle:'Заголовок дегустаций',tastingParagraphs:'Вступление к дегустациям',formats:'Форматы дегустаций',tastingCta:'Кнопка дегустаций',collectionLabel:'Заголовок коллекции',collectionTitle:'Вступление к коллекции',collectionParagraphs:'Текст коллекции',collectionCaptions:'Подписи к фотографиям',collectionAlts:'Описания фотографий',collectionCta:'Кнопка коллекции',founderLabel:'Подпись блока автора',founderTitle:'Заголовок об авторе',founderParagraphs:'Текст об авторе',founderCta:'Кнопка об авторе',communityLabel:'Подпись сообщества',communityTitle:'Заголовок сообщества',communityParagraphs:'Текст сообщества',communityRole:'Участие автора',communityCta:'Кнопка сообщества',projectLabel:'Подпись проекта',projectTitle:'Заголовок проекта',projectParagraphs:'Описание проекта',projectFacts:'Факты проекта',projectCta:'Кнопка проекта',invitationTitle:'Приглашение — заголовок',invitationText:'Приглашение — текст',invitationClosing:'Приглашение — последняя строка',invitationCta:'Приглашение — кнопка',title:'Заголовок',paragraphs:'Абзацы',intro:'Вступление',author:'Об авторе',authorQuote:'Цитата автора',tasting:'Дегустации',groups:'Группы программ',methods:'Методика',methodTitle:'Заголовок методики',methodIntro:'Вступление к методике',privateTitle:'Заголовок частных дегустаций',privateParagraphs:'Частные дегустации',nav:'Меню',pageNames:'Названия страниц',label:'Подпись',text:'Текст',alts:'Описания фотографий',captions:'Подписи к фотографиям',name:'Название',cta:'Кнопка',closing:'Заключение',tagline:'Подпись академии'};
 let content,autoTranslate=false,revision=0,dirty=false,edits=0,saving=false,view=location.hash==='#enquiries'?'enquiries':'content',language='ru',selectedPage='index.html',area='home',program=0,search='',media=[],nextEnquiry=null;
 function node(tag,text,className){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e}
 const asset=src=>src.startsWith('/')?src:'/'+src;
 function say(text,error=false){status.textContent=text;status.classList.toggle('error',error)}
 function change(){dirty=true;edits++;$('#saveState').textContent='Есть несохранённые изменения'}
 function button(text,action,className){const b=node('button',text,className);b.type='button';b.addEventListener('click',()=>Promise.resolve().then(action).catch(e=>say(e.message,true)));return b}
 function select(options,value,onChange){const s=node('select');for(const [v,t] of Object.entries(options)){const o=node('option',t);o.value=v;o.selected=v===String(value);s.append(o)}s.addEventListener('change',()=>onChange(s.value));return s}
 function field(label,value,onChange,{large=false,type='text'}={}){const wrap=node('label',label),input=node(large?'textarea':'input');if(!large)input.type=type;input.value=value??'';input.addEventListener('input',()=>{onChange(input.value);change()});wrap.append(input);return wrap}
 function check(label,value,onChange){const wrap=node('label',undefined,'check'),input=node('input');input.type='checkbox';input.checked=value;input.addEventListener('change',()=>{onChange(input.checked);change()});wrap.append(input,document.createTextNode(label));return wrap}
 function toolbar({page=false,lang=true}={}){const bar=node('div',undefined,'toolbar');if(lang){const choice=select(languages,language,value=>{language=value;search='';draw()});choice.setAttribute('aria-label','Язык редактирования');bar.append(choice)}if(page)bar.append(select(pages,selectedPage,value=>{selectedPage=value;draw()}));editor.append(bar);return bar}
 async function api(path,options={}){const response=await fetch('/api/admin/'+path,{credentials:'same-origin',cache:'no-store',...options});const data=await response.json().catch(()=>({error:'Сервер вернул неожиданный ответ'}));if(!response.ok)throw Error(data.error||'Не удалось выполнить запрос');return data}
 function syncProgramme(index,selectedLanguages=Object.keys(languages)){
  for(const lang of selectedLanguages){
   const programme=content.datasets.academyContent[lang].programs[index];
   content.datasets.pagesCopy[lang].themes[index]=programme[0];
   content.datasets.whiskyTopics[index]??={};
   content.datasets.whiskyTopics[index][lang]=programme.slice(1);
  }
 }
 async function save(action='draft',note='',translationMode){
  if(saving)throw Error('Сохранение уже выполняется');
  saving=true;editor.inert=true;
  const savedEdits=edits;
  try{
   const result=await api(action,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    revision,content,note,sourceLanguage:language,translationMode
   })});
   revision=result.revision;
   if(result.content&&edits===savedEdits){content=result.content;await draw()}
   dirty=edits!==savedEdits;
   const pending=result.translation?.pending;
   $('#saveState').textContent=dirty?'Есть более новые несохранённые изменения':'Сохранено '+new Date(result.updatedAt).toLocaleString('ru');
   if(pending){
    say('Черновик сохранён. Перевод '+pending+' полей ожидает завершения. Нажмите «Сохранить черновик», чтобы повторить.',true);
   }else if(action==='publish'){
    say('Изменения опубликованы. Предыдущая версия сохранена.');
   }else{
    say(result.translation?.updated?'Черновик и переводы сохранены.':'Черновик сохранён. Сайт для посетителей ещё не изменён.');
   }
   return result;
  }finally{saving=false;editor.inert=false}
 }
 function leaves(value,path=[],result=[]){if(typeof value==='string')result.push({path,value});else if(value&&typeof value==='object')for(const [k,v] of Object.entries(value))leaves(v,[...path,k],result);return result}
 function setAt(root,path,value){let obj=root;for(const k of path.slice(0,-1))obj=obj[k];obj[path.at(-1)]=value}
 function fieldsFor(root,excluded=[]){const box=node('div',undefined,'fields'),entries=leaves(root).filter(item=>!excluded.includes(item.path[0])&&(!search||item.value.toLocaleLowerCase().includes(search)||item.path.join(' ').toLowerCase().includes(search)));let count=0;
  for(const item of entries.slice(0,80)){const name=item.path.map(k=>labels[k]||(/^\d+$/.test(k)?'Элемент '+(Number(k)+1):k.replace(/([a-z])([A-Z])/g,'$1 $2'))).join(' / '),isHero=item.path.at(-1)==='heroTitle',display=isHero?item.value.replace(/<br>/g,'\n').replace(/<\/?em>/g,''):item.value;
   box.append(field(name,display,value=>setAt(root,item.path,isHero?value.replace(/\n/g,'<br>').replace(/Whisky|Віскі|Виски/g,w=>'<em>'+w+'</em>'):value),{large:display.length>100||display.includes('\n')}));count++;
  }editor.append(box);if(entries.length>80)editor.append(node('p','Показаны первые 80 полей. Уточните поиск, чтобы найти остальные.','help'));if(!count)editor.append(node('p','Ничего не найдено.','empty'));
 }
 function contentView(){const bar=toolbar();bar.append(select({home:'Главная страница',author:'Об авторе',tastings:'Страница дегустаций',pages:'Другие страницы и проекты',shared:'Общие надписи и интерфейс',photos:'Подписи фотогалерей',privacy:'Конфиденциальность и cookies'},area,v=>{area=v;search='';draw()}));const find=node('input');find.type='search';find.placeholder='Найти текст на сайте';find.value=search;find.addEventListener('change',()=>{search=find.value.toLowerCase();draw()});bar.append(find);
  const d=content.datasets;const roots={privacy:d.privacyCopy[language],home:d.homeCopy[language],author:{author:d.academyContent[language].author,authorQuote:d.academyContent[language].authorQuote},tastings:d.academyContent[language].tasting,pages:d.pagesCopy[language],shared:d.copy[language],photos:{author:d.authorGalleryCopy[language],collection:d.newCollectionCaptions[language],tastings:d.tastingGalleryCopy[language]}};
  // The quote is a primitive; keep its setter attached to the actual data.
  if(area==='author'){fieldsFor(d.academyContent[language].author);editor.append(field('Цитата автора',d.academyContent[language].authorQuote,v=>d.academyContent[language].authorQuote=v,{large:true}))}else fieldsFor(roots[area],area==='shared'?['heroTitle','heroSub','heroCta']:[]);
  editor.prepend(node('p',autoTranslate?'Правки на русском или украинском переводятся при сохранении. При новой правке исходника переводы обновляются. Правки других языков, сделанные в том же сохранении, сохраняются. Политика конфиденциальности редактируется отдельно.':'Автоперевод не подключён. Сейчас переводы можно редактировать вручную.','help'));
  editor.append(check('Перевод '+languages[language]+' проверен',content.translations[language],v=>content.translations[language]=v),button('Отметить остальные переводы для проверки',()=>{for(const l of Object.keys(languages))if(l!==language)content.translations[l]=false;change();say('Остальные переводы отмечены как требующие проверки.')}));
 }
 function move(array,index,delta){const target=index+delta;if(target<0||target>=array.length)return;[array[index],array[target]]=[array[target],array[index]];change();draw()}
 function programsView(){const bar=toolbar();bar.append(select(Object.fromEntries(content.datasets.academyContent[language].programs.map((p,i)=>[i,p[0]])),program,v=>{program=Number(v);draw()}),button('Новая программа',()=>{if(content.programs.length>=100)throw Error('Достигнут предел 100 программ');const id=content.programs.length;for(const l of Object.keys(languages)){content.datasets.academyContent[l].programs.push(['New programme','Subtitle','Description']);content.translations[l]=false}content.programs.push({id,group:0,hidden:true,details:Object.fromEntries(Object.keys(languages).map(l=>[l,'']))});program=id;syncProgramme(id);change();draw()}));const p=content.datasets.academyContent[language].programs[program];
  editor.append(node('p','Название, подзаголовок и абзацы программы используются на странице дегустаций и в её подробном описании.','help'));
  p.forEach((value,i)=>editor.append(field(i===0?'Название':i===1?'Подзаголовок':'Абзац '+(i-1),value,v=>{p[i]=v;syncProgramme(program,[language])},{large:i>1})));
  const entry=content.programs.find(x=>x.id===program);editor.append(field('Длительность, цена и условия — для выбранного языка',entry.details[language],v=>entry.details[language]=v,{large:true}));
  editor.append(check('Показывать программу на сайте',!entry.hidden,v=>entry.hidden=!v),select({0:'Авторские программы',1:'Исторические и коллекционные',2:'Виски без границ'},entry.group,v=>{entry.group=Number(v);change()}));const list=node('div',undefined,'card');list.append(node('h2','Порядок программ'));
  content.programs.forEach((item,i)=>{const row=node('div',undefined,'row');row.append(node('p',content.datasets.academyContent[language].programs[item.id][0]),button('Выше',()=>move(content.programs,i,-1)),button('Ниже',()=>move(content.programs,i,1)));list.append(row)});editor.append(list);
 }
 async function loadMedia(){media=await api('media');return media}
 async function uploadMedia(file){
  if(file.size>16000000)throw Error('Файл должен быть не больше 16 МБ');
  return api('media',{method:'POST',headers:{'Content-Type':file.type,'X-Filename':encodeURIComponent(file.name)},body:file});
 }
 function mediaSelect(value,callback,type='image/'){const options={'':'Выберите файл из медиатеки'};if(value)options[value]=value;for(const item of media.filter(m=>m.mime.startsWith(type)))options[item.src]=item.filename;return select(options,value,v=>{if(v){callback(v);change();draw()}})}
 async function mediaView(){toolbar({lang:false});const upload=node('input');upload.type='file';upload.accept='image/jpeg,image/png,image/webp,video/mp4';const label=node('label','Загрузить фото или видео (до 16 МБ)');label.append(upload);editor.append(label,node('p','Загрузка добавляет файл в медиатеку. Затем выберите его у нужной фотографии, в галерее или в SEO.','help'));
  upload.addEventListener('change',async()=>{const file=upload.files[0];if(!file)return;upload.disabled=true;try{await uploadMedia(file);say('Файл загружен. Теперь его можно выбрать на сайте.');await draw()}catch(e){say(e.message,true)}finally{upload.disabled=false;upload.value=''}});
  await loadMedia();const grid=node('div',undefined,'media-grid');for(const item of media){const card=node('article',undefined,'card'),img=node(item.mime.startsWith('video/')?'video':'img');img.src=asset(item.src);if(img.tagName==='VIDEO')img.controls=true;else img.alt=item.filename;card.append(img,node('p',item.filename),node('small',(item.bytes/1024/1024).toFixed(2)+' МБ'));grid.append(card)}editor.append(grid);if(!media.length)editor.append(node('p','Здесь появятся загруженные файлы.','empty'));
 }
 let galleryAlbum='collection';
 async function galleryView(){
  toolbar();
  const albums={collection:'Коллекция',tastings:'Дегустации'};
  const controls=node('div',undefined,'toolbar'),album=select(albums,galleryAlbum,v=>galleryAlbum=v);
  album.setAttribute('aria-label','Галерея для новой фотографии');
  const input=node('input'),add=node('button','Добавить фотографию');
  const hasSpace=()=>{if(content.gallery.length<200)return true;say('Достигнут предел в 200 фотографий.',true);return false};
  async function addToGallery(src,target){
   if(!hasSpace())return;
   const index=content.gallery.push({album:target,src,category:'',caption:Object.fromEntries(Object.keys(languages).map(lang=>[lang,'']))})-1;
   change();await draw();
   editor.querySelector(`[data-gallery-index="${index}"] input`)?.focus();
   say('Фото добавлено в черновик. Добавьте подпись и нажмите «Опубликовать».');
  }
  input.type='file';input.accept='image/jpeg,image/png,image/webp';input.hidden=true;
  add.type='button';
  add.addEventListener('click',()=>{if(hasSpace())input.click()});
  input.addEventListener('change',async()=>{
   const file=input.files[0];if(!file)return;
   if(!input.accept.split(',').includes(file.type)){say('Выберите фотографию JPEG, PNG или WebP.',true);input.value='';return}
   const target=album.value;
   add.disabled=true;
   say('Загружаю фотографию…');
   try{
    const uploaded=await uploadMedia(file);
    await addToGallery(uploaded.src,target);
   }catch(error){say(error.message,true)}
   finally{add.disabled=false;input.value=''}
  });
  controls.append(album,add,input);
  editor.append(controls,node('p','Выберите галерею и загрузите фото в формате JPEG, PNG или WebP, до 16 МБ.','help'));
  await loadMedia();
  const library=Object.fromEntries(media.filter(item=>item.mime.startsWith('image/')).map(item=>[item.src,item.filename]));
  if(Object.keys(library).length){
   const existing=select({'':'Добавить из медиатеки',...library},'',src=>{if(src)addToGallery(src,album.value).catch(error=>say(error.message,true))});
   existing.setAttribute('aria-label','Добавить фотографию из медиатеки');
   controls.append(existing);
  }
  for(const [i,item] of content.gallery.entries()){const card=node('article',undefined,'card'),image=node('img',undefined,'image-preview');card.dataset.galleryIndex=i;image.src=asset(item.src);image.alt=item.caption[language];card.append(image,mediaSelect(item.src,v=>item.src=v),select(albums,item.album,v=>{item.album=v;change()}),field('Подпись — '+languages[language],item.caption[language],v=>item.caption[language]=v),field('Категория',item.category,v=>item.category=v));const actions=node('div',undefined,'actions');actions.append(button('Выше',()=>move(content.gallery,i,-1)),button('Ниже',()=>move(content.gallery,i,1)),button('Убрать с сайта',()=>{content.gallery.splice(i,1);change();draw()}));card.append(actions);editor.append(card)}
 }
 async function layoutView(){toolbar({page:true});await loadMedia();const info=content.pages[selectedPage];editor.append(node('h2','Блоки страницы'));
  info.sections.forEach((item,i)=>{const card=node('article',undefined,'card row'),left=node('div');left.append(node('h3',item.label),check('Показывать блок',!item.hidden,v=>item.hidden=!v));const actions=node('div',undefined,'actions');actions.append(button('Выше',()=>move(info.sections,i,-1)),button('Ниже',()=>move(info.sections,i,1)));card.append(left,actions);editor.append(card)});
  editor.append(node('h2','Фотографии страницы'));for(const item of info.images){const card=node('article',undefined,'card'),image=node('img',undefined,'image-preview');image.src=asset(item.src);image.alt=item.alt[language];card.append(image,mediaSelect(item.src,v=>item.src=v),field('Описание фотографии — '+languages[language],item.alt[language],v=>item.alt[language]=v));editor.append(card)}
  if(['collection.html','tastings.html'].includes(selectedPage)){
   editor.append(node('p','Фото и подписи карточек редактируются в разделе «Коллекция и галереи».','help'),
    button('Перейти к галерее',()=>{galleryAlbum=selectedPage.replace('.html','');view='gallery';return draw()}));
  }
  editor.append(node('h2','Видео страницы'));for(const item of info.videos){editor.append(node('p',item.src),mediaSelect(item.src,v=>item.src=v,'video/'))}
  editor.append(node('h2','Кнопки и ссылки'));for(const item of info.links)editor.append(field(item.label||'Ссылка',item.href,v=>item.href=v));
 }
 async function settingsView(){toolbar({page:true});await loadMedia();editor.append(node('h2','SEO — '+pages[selectedPage]));const seo=content.pages[selectedPage].seo[language];editor.append(field('Заголовок страницы в поиске',seo.title,v=>seo.title=v),field('Описание страницы в поиске',seo.description,v=>seo.description=v,{large:true}),node('p','Изображение для превью ссылки','help'),mediaSelect(seo.image,v=>seo.image=v));editor.append(button('Убрать изображение превью',()=>{seo.image='';change();draw()}),node('h2','Контакты — общие для всех языков'));for(const [key,label] of Object.entries({email:'Электронная почта',phone:'Телефон',instagram:'Instagram — ссылка',facebook:'Facebook — ссылка'}))editor.append(field(label,content.contact[key],v=>content.contact[key]=v));
 }
 async function enquiriesView(append=false){
  if(!append){const bar=toolbar({lang:false});bar.append(button('Проверить доставку письма',async()=>{await api('enquiry-email-test',{method:'POST'});say('Почтовая служба приняла тестовое письмо. Проверьте входящие.')}));editor.append(node('p','Статус и заметка сохраняются отдельно от публикации сайта.','help'))}
  const data=await api('enquiries'+(append&&nextEnquiry?'?before='+encodeURIComponent(nextEnquiry):''));nextEnquiry=data.next;
  if(!append&&!data.items.length)editor.append(node('p','Заявок пока нет. Они появятся после подключения формы на новом домене.','empty'));
  for(const item of data.items){const card=node('article',undefined,'card'),head=node('div',undefined,'row');head.append(node('h3',item.name),node('small',new Date(item.created_at).toLocaleString('ru')));card.append(head,node('p',item.email+' · '+item.language+' · '+item.interest),node('p',item.message,'enquiry-message'));const choice=select({new:'Новая',active:'В работе',closed:'Закрыта'},item.status,v=>item.status=v);let notes=item.notes;card.append(choice,field('Внутренняя заметка',notes,v=>notes=v,{large:true}),button('Сохранить статус и заметку',async()=>{const result=await api('enquiries/'+item.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:item.status,notes,revision:item.revision})});item.revision=result.revision;say('Заявка обновлена.')}));editor.append(card)}
  if(nextEnquiry)editor.append(button('Загрузить ещё',async()=>{$('#loadMore')?.remove();await enquiriesView(true)}));
 }
 async function historyView(){toolbar({lang:false});editor.append(node('p','Восстановление создаёт черновик. Посетители увидят его только после публикации.','help'));const versions=await api('versions');if(!versions.length)editor.append(node('p','История появится после первой публикации через панель.','empty'));for(const item of versions){const card=node('article',undefined,'card row'),text=node('div');text.append(node('h3',item.note),node('p',new Date(item.created_at).toLocaleString('ru')+' · '+item.created_by));card.append(text,button('Восстановить в черновик',async()=>{if(dirty&&!confirm('Заменить несохранённые изменения выбранной версией?'))return;content=await api('versions/'+item.id);change();await save('draft','','restore');say('Версия восстановлена в черновик. Проверьте её перед публикацией.')}));editor.append(card)}
 }
 async function draw(){if(!content)return;editor.replaceChildren();$('#viewTitle').textContent=titles[view];document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-current',b.dataset.view===view?'page':'false'));editor.setAttribute('aria-busy','true');try{await ({content:contentView,programs:programsView,media:mediaView,gallery:galleryView,layout:layoutView,settings:settingsView,enquiries:enquiriesView,history:historyView}[view])()}catch(e){say(e.message,true)}finally{editor.setAttribute('aria-busy','false')}}
 document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{view=b.dataset.view;search='';draw()}));
 $('#save').addEventListener('click',()=>save().catch(e=>say(e.message,true)));
 $('#publish').addEventListener('click',()=>$('#publishDialog').showModal());$('#publishDialog').addEventListener('close',()=>{if($('#publishDialog').returnValue==='publish')save('publish',$('#versionNote').value).catch(e=>say(e.message,true))});
 $('#preview').addEventListener('click',async()=>{try{await save();const link=node('a','Открыть предпросмотр');link.href='/'+selectedPage+'?lang='+language+'&cms-preview=1';link.target='_blank';link.rel='noopener';status.replaceChildren(document.createTextNode('Черновик сохранён. '),link)}catch(e){say(e.message,true)}});
 window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
 api('content').then(data=>{content=data.content;autoTranslate=!!data.autoTranslate;revision=data.revision;$('#identity').textContent=data.user;$('#saveState').textContent='Черновик · версия '+revision;for(const id of ['save','preview','publish'])$('#'+id).disabled=false;draw()}).catch(e=>{editor.replaceChildren(node('h2','Не удалось открыть панель'),node('p',e.message),node('p','Проверьте вход Cloudflare Access и подключение базы D1. Данные сайта не изменены.'));editor.setAttribute('aria-busy','false');say(e.message,true)});
})();
