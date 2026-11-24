import {test,before} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import fs from 'node:fs/promises';
import worker from '../worker.mjs';import seed from '../seed.mjs';import {validateContent,safeUrl} from '../validation.mjs';
import editorialChanges from '../editorial-nov20.mjs';
let env,token,wrongAudience,expired;const origin='https://omwhiskyacademy.com';
function d1(){const db=new DatabaseSync(':memory:');const wrap=(sql,args=[])=>({bind(...values){return wrap(sql,values)},async first(){return db.prepare(sql).get(...args)||null},async all(){return{results:db.prepare(sql).all(...args)}},async run(){return{meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}});return{db,prepare:wrap,async batch(items){db.exec('BEGIN');try{const results=[];for(const item of items)results.push(await item.run());db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}}}}
const base64=data=>Buffer.from(typeof data==='string'?data:JSON.stringify(data)).toString('base64url');
before(async()=>{
 const DB=d1();DB.db.exec(await fs.readFile(new URL('../migrations/0001_cms.sql',import.meta.url),'utf8'));
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);jwk.kid='test-key';
 async function jwt(overrides={}){const now=Math.floor(Date.now()/1000),a=base64({alg:'RS256',kid:jwk.kid}),b=base64({iss:'https://whisky-test.cloudflareaccess.com',aud:['test-audience'],iat:now,exp:now+3600,email:'editor@example.test',...overrides}),signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(a+'.'+b));return a+'.'+b+'.'+Buffer.from(signature).toString('base64url')}
 token=await jwt();wrongAudience=await jwt({aud:['wrong']});expired=await jwt({exp:1});
 globalThis.fetch=async url=>String(url).includes('/access/certs')?Response.json({keys:[jwk]}):Response.json({success:true,hostname:'omwhiskyacademy.com',action:'enquiry'});
 const media=new Map();env={DB,ACCESS_TEAM_DOMAIN:'whisky-test.cloudflareaccess.com',ACCESS_AUD:'test-audience',TURNSTILE_SECRET:'test-secret',TURNSTILE_SITE_KEY:'test-sitekey',MEDIA:{async put(key,bytes,options){media.set(key,{bytes,options})},async delete(key){media.delete(key)},async get(key){const item=media.get(key);return item?{body:item.bytes,size:item.bytes.length,httpEtag:'"test"',writeHttpMetadata(h){h.set('Content-Type',item.options.httpMetadata.contentType)}}:null}},ASSETS:{fetch:async()=>new Response('asset',{headers:{'Content-Type':'text/plain'}})}};
});
function request(path,method='GET',data,auth=token){const headers={};if(auth)headers['Cf-Access-Jwt-Assertion']=auth;if(method!=='GET'){headers.Origin=origin;headers['Content-Type']='application/json'}return new Request(origin+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data)})}
test('seed and URLs validate',()=>{assert.equal(validateContent(structuredClone(seed),seed).schema,1);assert.equal(safeUrl('javascript:alert(1)'),false);assert.equal(safeUrl('//evil.test'),false);assert.equal(safeUrl('/media/a.webp',{media:true}),true);assert.throws(()=>validateContent({...seed,datasets:{...seed.datasets,evil:{}}},seed))});
test('editorial revisions update known published text and preserve later CMS edits',async()=>{
 const content=structuredClone(seed);
 const oldHero=editorialChanges.find(([path])=>path.join('.')==='homeCopy.en.heroSub')[1];
 content.datasets.homeCopy.en.heroSub=oldHero;
 content.pages['index.html'].seo.en.description=oldHero;
 content.datasets.pagesCopy.en.projectsText='Later editor change';
 const DB={prepare:()=>({first:async()=>({published:JSON.stringify(content)})})};
 const {content:published}=await (await worker.fetch(request('/api/content','GET',undefined,null),{DB})).json();
 assert.equal(published.datasets.homeCopy.en.heroSub,seed.datasets.homeCopy.en.heroSub);
 assert.equal(published.pages['index.html'].seo.en.description,seed.datasets.homeCopy.en.heroSub);
 assert.equal(published.datasets.pagesCopy.en.projectsText,'Later editor change');
});
test('admin requires a valid signed Access token for API and assets',async()=>{
 for(const auth of [null,'forged',wrongAudience,expired])assert.equal((await worker.fetch(request('/api/admin/content','GET',undefined,auth),env)).status,401);
 assert.equal((await worker.fetch(request('/admin/index.html','GET',undefined,null),env)).status,401);
 assert.equal((await worker.fetch(request('/admin/'),env)).status,200);
});
test('draft, optimistic concurrency, publish, history and preview stay separated',async()=>{
 const initial=await (await worker.fetch(request('/api/admin/content'),env)).json();const content=structuredClone(initial.content);content.contact.email='hello@example.test';
 let res=await worker.fetch(request('/api/admin/draft','PUT',{revision:initial.revision,content}),env);assert.equal(res.status,200);const saved=await res.json();
 const publicDraft=await(await worker.fetch(request('/api/content'),env)).json();assert.equal(publicDraft.content.contact.email,'');
 res=await worker.fetch(request('/api/admin/draft','PUT',{revision:initial.revision,content}),env);assert.equal(res.status,409);
 res=await worker.fetch(request('/api/admin/publish','PUT',{revision:saved.revision,content,note:'Test release'}),env);assert.equal(res.status,200);
 const published=await(await worker.fetch(request('/api/content'),env)).json();assert.equal(published.content.contact.email,'hello@example.test');
 const versions=await(await worker.fetch(request('/api/admin/versions'),env)).json();assert.equal(versions.length,2);const snapshot=await(await worker.fetch(request('/api/admin/versions/'+versions.find(v=>v.id!=='initial').id),env)).json();assert.equal(snapshot.contact.email,'hello@example.test');
 const initialSnapshot=await(await worker.fetch(request('/api/admin/versions/initial'),env)).json();assert.equal(initialSnapshot.contact.email,'');
});
test('reject cross-origin mutations and unexpected content without changing published state',async()=>{
 const req=request('/api/admin/draft','PUT',{revision:0,content:seed});req.headers.set('Origin','https://evil.test');assert.equal((await worker.fetch(req,env)).status,403);
 const bad=structuredClone(seed);bad.pages['index.html'].links[0].href='javascript:alert(1)';const state=await(await worker.fetch(request('/api/admin/content'),env)).json();assert.equal((await worker.fetch(request('/api/admin/publish','PUT',{revision:state.revision,content:bad}),env)).status,400);
});
test('upload rejects disguised active content and serves valid media',async()=>{
 const upload=bytes=>new Request(origin+'/api/admin/media',{method:'POST',headers:{Origin:origin,'Cf-Access-Jwt-Assertion':token,'Content-Type':'image/png','Content-Length':String(bytes.length),'X-Filename':'image.png'},body:bytes});
 assert.equal((await worker.fetch(upload(new TextEncoder().encode('<svg>evil</svg>')),env)).status,400);
 const png=Uint8Array.of(137,80,78,71,13,10,26,10,0,0,0,0),response=await worker.fetch(upload(png),env);assert.equal(response.status,201);const item=await response.json();const served=await worker.fetch(request(item.src,'GET',undefined,null),env);assert.equal(served.headers.get('Content-Type'),'image/png');assert.equal(served.headers.get('X-Content-Type-Options'),'nosniff');
});
test('enquiries require origin, field validation and verified challenge; private notes use revision',async()=>{
 const data={name:'Test visitor',email:'visitor@example.test',message:'Test message',language:'en',interest:'Private tasting',token:'test-turnstile'};
 assert.equal((await worker.fetch(request('/api/enquiries','POST',{...data,email:'bad'},null),env)).status,400);
 const notifications=[];
 const emailEnv={...env,GMAIL_CLIENT_ID:'test-client',GMAIL_CLIENT_SECRET:'test-secret',GMAIL_REFRESH_TOKEN:'test-refresh'};
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  if(String(url)==='https://oauth2.googleapis.com/token'){
   assert.equal(new URLSearchParams(options.body).get('grant_type'),'refresh_token');
   assert.equal(new URLSearchParams(options.body).get('refresh_token'),'test-refresh');
   return Response.json({access_token:'test-token'});
  }
  if(String(url)!=='https://gmail.googleapis.com/gmail/v1/users/me/messages/send')return originalFetch(url,options);
  assert.equal(options.headers.Authorization,'Bearer test-token');
  notifications.push(Buffer.from(JSON.parse(options.body).raw,'base64url').toString('utf8'));
  return Response.json({id:'test-email'});
 };
 try{
  assert.equal((await worker.fetch(request('/api/enquiries','POST',data,null),emailEnv)).status,201);
 }finally{globalThis.fetch=originalFetch}
 assert.equal(notifications.length,1);
 const [headers,encodedBody]=notifications[0].split('\r\n\r\n');
 assert.match(headers,/^From: OM Whisky Academy <omwhiskyacademy@gmail\.com>\r\nTo: omwhiskyacademy@gmail\.com\r\n/);
 assert.ok(headers.includes('Reply-To: '+data.email+'\r\n'));
 const body=Buffer.from(encodedBody,'base64').toString('utf8');
 assert.match(body,/\/admin\/#enquiries/);
 for(const value of [data.name,data.email,data.interest,data.message])assert.ok(body.includes(value));
 const result=await(await worker.fetch(request('/api/admin/enquiries'),env)).json(),item=result.items[0];assert.equal(item.email,data.email);
 assert.equal((await worker.fetch(request('/api/admin/enquiries/'+item.id,'PUT',{status:'active',notes:'Call back',revision:0}),env)).status,200);
 assert.equal((await worker.fetch(request('/api/admin/enquiries/'+item.id,'PUT',{status:'closed',notes:'Conflict',revision:0}),env)).status,409);
 assert.equal((await worker.fetch(request('/api/admin/enquiries','GET',undefined,null),env)).status,401);
});

test('automatic translation preserves manual edits and retries pending fields before publication',async()=>{
 const originalFetch=globalThis.fetch;
 const requests=[];
 let outage=true;
 globalThis.fetch=async(url,options)=>{
  if(String(url)!=='https://api-free.deepl.com/v2/translate')return originalFetch(url,options);
  const body=JSON.parse(options.body);requests.push(body);
  if(outage&&body.target_lang==='FR')return new Response(null,{status:503});
  return Response.json({translations:body.text.map(text=>({text:text.replace('Новий текст',body.target_lang==='RU'?'новый виски':'Translation '+body.target_lang)}))});
 };
 try{
  const configured={...env,DEEPL_API_KEY:'local-test'};
  const {content,revision,autoTranslate}=await(await worker.fetch(request('/api/admin/content'),configured)).json();
  assert.equal(autoTranslate,true);
  const originalFrench=content.datasets.homeCopy.fr.heroTitle;
  content.datasets.homeCopy.uk.heroTitle='Новий текст <em>OM Whisky Academy</em> & 2012';
  content.datasets.homeCopy.it.heroTitle='Manuale';
  let response=await worker.fetch(request('/api/admin/publish','PUT',{revision,content,sourceLanguage:'uk'}),configured);
  assert.equal(response.status,200);
  const queued=await response.json();
  assert.equal(queued.published,false);
  assert.deepEqual(queued.translation,{pending:1,updated:3});
  assert.equal(queued.content.datasets.homeCopy.ru.heroTitle,'новый Виски <em>OM Whisky Academy</em> & 2012');
  assert.equal(queued.content.datasets.homeCopy.it.heroTitle,'Manuale');
  assert.equal(queued.content.datasets.homeCopy.fr.heroTitle,originalFrench);
  assert.equal(requests.length,4);
  assert.ok(requests.every(call=>call.text.length===1&&!call.text[0].includes('OM Whisky Academy')));
  outage=false;requests.length=0;
  response=await worker.fetch(request('/api/admin/publish','PUT',{revision:queued.revision,content:queued.content,sourceLanguage:'uk'}),configured);
  assert.equal(response.status,200);
  const published=await response.json();
  assert.equal(published.published,true);
  assert.deepEqual(published.translation,{pending:0,updated:1});
  assert.deepEqual(requests.map(x=>x.target_lang),['FR']);
  assert.equal(published.content.datasets.homeCopy.it.heroTitle,'Manuale');
  const current=await(await worker.fetch(request('/api/content'),configured)).json();
  assert.equal(current.content.datasets.homeCopy.fr.heroTitle,'Translation FR <em>OM Whisky Academy</em> & 2012');
  assert.equal(current.content.automaticTranslation,undefined);
  const edited=published.content;
  edited.datasets.homeCopy.ru.heroTitle='Новий текст';
  edited.datasets.pagesCopy.ru.projectsText='Новий текст';
  const saved=await(await worker.fetch(request('/api/admin/draft','PUT',{
   revision:published.revision,content:edited,sourceLanguage:'ru'
  }),configured)).json();
  assert.deepEqual(saved.translation,{pending:0,updated:10});
  assert.equal(saved.content.datasets.homeCopy.it.heroTitle,'Translation IT');
  assert.equal(saved.content.datasets.pagesCopy.en.projectsText,'Translation EN-GB');
 }finally{globalThis.fetch=originalFetch}
});
test('sitemap lists public pages and six tasting locales',async()=>{
 const response=await worker.fetch(request('/sitemap.xml','GET',undefined,null),env);
 assert.equal(response.status,200);
 assert.match(response.headers.get('content-type'),/^application\/xml/);
 const urls=[...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]);
 assert.ok(urls.includes(origin+'/'));
 assert.equal(urls.filter(url=>url.startsWith(origin+'/tastings')).length,6);
 assert.ok(urls.includes(origin+'/tastings?lang=de'));
 assert.ok(urls.every(url=>!url.includes('/admin')&&!url.includes('.html')));
});
test('legacy page image changes migrate to the gallery while gallery edits take precedence',async()=>{
 const {legacyGalleryImages}=await import('../seed.mjs');
 const content=structuredClone(seed),page=content.pages['collection.html'];
 const [first,second]=legacyGalleryImages['collection.html'];
 const replaced=structuredClone(first);
 replaced.src='/media/example-photo.jpg';
 replaced.alt.ru='Подпись к новому фото';
 page.images.push(replaced,{...second,src:'/media/ignored-photo.jpg'});
 const existing=content.gallery.find(photo=>photo.album==='collection'&&photo.src===second.src);
 existing.src='/media/gallery-edit.jpg';
 const DB={prepare:()=>({first:async()=>({published:JSON.stringify(content)})})};
 const response=await worker.fetch(request('/api/content','GET',undefined,null),{DB});
 const {content:published}=await response.json();
 const newPhoto=published.gallery.find(photo=>photo.src===replaced.src);
 assert.ok(newPhoto);
 assert.equal(newPhoto.caption.ru,'Подпись к новому фото');
 assert.ok(published.gallery.some(photo=>photo.src==='/media/gallery-edit.jpg'));
 assert.ok(!published.gallery.some(photo=>photo.src==='/media/ignored-photo.jpg'));
 assert.deepEqual(published.pages['collection.html'].images,seed.pages['collection.html'].images);
 assert.equal(validateContent(published,seed).schema,1);
});
