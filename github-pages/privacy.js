(()=>{
 const key='wa-privacy-v1',period=183*86400000,languages=['en','de','uk','fr','it','ru'];let choices={preferences:false,video:false},decided=false,returnFocus=null,pendingVideo=null;
 try{const saved=JSON.parse(localStorage.getItem(key));if(saved?.version===1&&saved.expires>Date.now()&&saved.expires<=Date.now()+period){choices={preferences:saved.preferences===true,video:saved.video===true};decided=true}}catch{}
 if(!choices.preferences)try{localStorage.removeItem('wa-language')}catch{}
 const language=()=>languages.includes(document.documentElement.lang)?document.documentElement.lang:'en',t=()=>privacyCopy[language()];
 const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el};
 const button=(text,action)=>{const el=node('button',text);el.type='button';el.className='privacy-button';el.addEventListener('click',action);return el};
 const link=(text,href)=>{const el=node('a',text);el.href=href;return el};
 let banner,dialog,videoOriginal;
 function persist(next){choices={preferences:!!next.preferences,video:!!next.video};decided=true;try{localStorage.setItem(key,JSON.stringify({...choices,version:1,expires:Date.now()+period}));if(choices.preferences)localStorage.setItem('wa-language',language());else localStorage.removeItem('wa-language')}catch{}
  if(!choices.video){const shell=document.getElementById('linkwoodFilmPlayer');if(shell?.querySelector('iframe')&&videoOriginal){shell.replaceChildren(videoOriginal.cloneNode(true));window.dispatchEvent(new Event('wa:video-reset'))}}
  banner?.remove();banner=null;window.dispatchEvent(new CustomEvent('wa:privacy',{detail:{...choices}}));
 }
 window.waPrivacy={get preferences(){return choices.preferences},get video(){return choices.video},open:()=>openSettings()};
 function finish(next){const play=pendingVideo;pendingVideo=null;persist(next);dialog.close();if(play&&choices.video)play.click()}
 function openSettings(){returnFocus=document.activeElement;const text=t();dialog.replaceChildren();dialog.append(node('h2',text.settings),node('p',text.essential));
  const fields={};for(const name of ['preferences','video']){const label=node('label'),input=node('input');input.type='checkbox';input.checked=choices[name];fields[name]=input;label.append(input,document.createTextNode(text[name]));dialog.append(label);if(name==='video')dialog.append(node('p',text.videoNote))}
  const actions=node('div');actions.className='privacy-actions';actions.append(button(text.necessary,()=>finish({})),button(text.all,()=>finish({preferences:true,video:true})),button(text.save,()=>finish({preferences:fields.preferences.checked,video:fields.video.checked})),button(text.close,()=>dialog.close()));dialog.append(actions,link(text.cookies,'/cookies.html?lang='+language()));dialog.showModal();dialog.querySelector('input').focus();
 }
 function legalPage(){const kind=document.body.dataset.legal;if(!kind)return;const text=t(),main=document.getElementById('legalContent');main.replaceChildren(node('h1',text[kind==='privacy'?'privacy':'cookies']),node('p',text.updated));
  const sections=kind==='privacy'?text.privacySections:text.cookieSections;for(const [heading,body]of sections){const section=node('section');section.append(node('h2',heading),node('p',body));main.append(section)}
  const links=node('p');for(const [label,href]of [['Cloudflare','https://www.cloudflare.com/privacypolicy/'],['Turnstile','https://www.cloudflare.com/turnstile-privacy-policy/'],['Google / YouTube','https://policies.google.com/privacy'],['FDPIC / EDÖB','https://www.edoeb.admin.ch/']]){links.append(link(label,href),document.createTextNode(' · '))}main.append(links,link('omwhiskyacademy@gmail.com','mailto:omwhiskyacademy@gmail.com'));document.title=text[kind==='privacy'?'privacy':'cookies']+' | OM Whisky Academy';
 }
 function render(){const text=t();document.querySelectorAll('[data-privacy-links]').forEach(el=>{el.replaceChildren(link(text.privacy,'/privacy.html?lang='+language()),link(text.cookies,'/cookies.html?lang='+language()),button(text.settings,openSettings))});
  document.querySelectorAll('[data-privacy-form]').forEach(el=>{el.replaceChildren(document.createTextNode(text.form+' '),link(text.privacy,'/privacy.html?lang='+language()))});
  document.querySelector('[data-legal-home]')?.replaceChildren(document.createTextNode(text.home));legalPage();
  if(banner){banner.replaceChildren(node('p',text.notice));const actions=node('div');actions.className='privacy-actions';actions.append(button(text.necessary,()=>persist({})),button(text.all,()=>persist({preferences:true,video:true})),button(text.settings,openSettings));banner.append(actions,link(text.cookies,'/cookies.html?lang='+language()))}
 }
 document.addEventListener('click',event=>{const play=event.target.closest?.('.linkwood-film-play');if(!play||document.getElementById('ageGate')?.hidden===false)return;if(!choices.video){event.preventDefault();event.stopImmediatePropagation();pendingVideo=play;openSettings()}},true);
 function init(){dialog=node('dialog');dialog.className='privacy-dialog';dialog.setAttribute('aria-label',t().settings);document.body.append(dialog);dialog.addEventListener('close',()=>{pendingVideo=null;returnFocus?.focus?.()});
  const shell=document.getElementById('linkwoodFilmPlayer');videoOriginal=shell?.querySelector('.linkwood-film-play')?.cloneNode(true);
  const footer=document.querySelector('footer');if(footer&&!footer.querySelector('[data-privacy-links]')){const nav=node('nav');nav.dataset.privacyLinks='';nav.className='privacy-links';nav.setAttribute('aria-label','Privacy');footer.append(nav)}
  const gate=document.querySelector('.age-content');if(gate){const links=node('p');links.className='privacy-links';links.append(link(t().privacy,'/privacy.html?lang='+language()),link(t().cookies,'/cookies.html?lang='+language()));gate.append(links)}
  const form=document.getElementById('enquiry');if(form){const note=node('p');note.dataset.privacyForm='';note.className='privacy-form-note';form.append(note)}
  if(!decided){banner=node('aside');banner.className='privacy-banner';banner.setAttribute('aria-label',t().settings);document.body.append(banner)}render();
  fetch('/api/content').then(r=>r.ok?r.json():null).then(data=>{if(data?.content?.datasets?.privacyCopy){for(const l of languages)if(data.content.datasets.privacyCopy[l])privacyCopy[l]=data.content.datasets.privacyCopy[l];render()}}).catch(()=>{});
 }
 window.addEventListener('wa:language',render);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
