import {languages} from './validation.mjs';

const sourceLanguages=new Set(['ru','uk']);
const apiLanguages={en:'EN-GB',de:'DE',uk:'UK',fr:'FR',it:'IT',ru:'RU'};
const excludedDatasets=new Set(['privacyCopy','whiskyTopics']);
const own=(value,key)=>value!=null&&Object.hasOwn(value,key);

function fields(content){
 const result=new Map();
 function localized(path,byLanguage){
  function visit(parts){
   let leaf=byLanguage[languages[0]];
   for(const part of parts)leaf=leaf?.[part];
   if(typeof leaf==='string'){
    if(path==='datasets.homeCopy'&&parts[0]==='formats'&&parts[2]==='2')return;
    if(path==='datasets.pagesCopy'&&parts[0]==='themes')return;
    const refs={};
    for(const lang of languages){
     let parent=byLanguage,key=lang;
     for(const part of parts){parent=parent?.[key];key=part}
     if(!own(parent,key)||typeof parent[key]!=='string')return;
     refs[lang]={parent,key,value:parent[key]};
    }
    const maxLength=path.startsWith('seo.')?path.endsWith('.title')?160:500:/^(alt|caption)\./.test(path)?500:path.startsWith('details.')?1000:30000;
    result.set(JSON.stringify([path,...parts]),{refs,maxLength});
   }else if(leaf&&typeof leaf==='object'){
    for(const key of Object.keys(leaf))visit([...parts,key]);
   }
  }
  if(byLanguage)visit([]);
 }
 for(const [name,values] of Object.entries(content.datasets)){
  if(excludedDatasets.has(name))continue;
  localized('datasets.'+name,values);
 }
 for(const [name,page] of Object.entries(content.pages)){
  for(const field of ['title','description']){
   const values=Object.fromEntries(languages.map(lang=>[lang,page.seo[lang][field]]));
   localized('seo.'+name+'.'+field,values);
   const refs=result.get(JSON.stringify(['seo.'+name+'.'+field]))?.refs;
   if(refs)for(const lang of languages)Object.assign(refs[lang],{parent:page.seo[lang],key:field});
  }
  for(const image of page.images)localized('alt.'+name+'.'+image.id,image.alt);
 }
 const occurrences=new Map();
 for(const photo of content.gallery){
  const key=JSON.stringify([photo.album,photo.src]);
  const occurrence=occurrences.get(key)??0;
  occurrences.set(key,occurrence+1);
  localized('caption.'+key+'.'+occurrence,photo.caption);
 }
 for(const program of content.programs)localized('details.'+program.id,program.details);
 return result;
}

const protectedText=/<[^<>]+>|https?:\/\/[^\s<>]+|[\w.+-]+@[\w.-]+\.\w+|OM Whisky Academy|Oleksandr Martynov|Александр Мартынов|Олександр Мартинов|\d+(?:[ ,.'’\u00a0\u202f/-]\d+)*(?:\+|\s?%)?/giu;
const escapeXml=text=>text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

function prepare(text,target){
 const values=[];
 let last=0,xml='<body>';
 for(const match of text.matchAll(protectedText)){
  xml+=escapeXml(text.slice(last,match.index));
  const index=values.push(match[0])-1;
  xml+='<keep>'+index+'</keep>';
  last=match.index+match[0].length;
 }
 xml+=escapeXml(text.slice(last))+'</body>';
 return {xml,restore(response){
  const seen=new Set();
  const output=response.replace(/^<body>|<\/body>$/g,'').replace(/<keep>(\d+)<\/keep>/g,(_,key)=>{
   const index=Number(key);
   if(!own(values,index)||seen.has(index))throw Error('Invalid translation placeholders');
   seen.add(index);
   return values[index];
  });
  if(seen.size!==values.length)throw Error('Incomplete translation placeholders');
  const decoded=output.replace(/&(amp|lt|gt|quot|apos);/g,(_,key)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[key]));
  return target==='ru'?decoded.replace(/(?<!\p{L})виски(?!\p{L})/giu,'Виски'):decoded;
 }};
}

export async function updateTranslations(content,previous,{language,apiKey,mode}){
 if(mode==='restore'){
  content.automaticTranslation={pending:{},locked:{}};
  return {pending:0,updated:0};
 }
 const oldFields=fields(previous);
 const nextFields=fields(content);
 const oldState=previous.automaticTranslation??{};
 const pending={};
 const locked={};
 const groups=new Map();
 let updated=0;
 for(const [id,{refs,maxLength}] of nextFields){
  const old=oldFields.get(id)?.refs;
  const changed=languages.filter(lang=>refs[lang].value!==(old?.[lang].value??''));
  const sourceEdits=changed.filter(lang=>sourceLanguages.has(lang));
  const newSource=sourceEdits.includes(language)?language:sourceEdits[0];
  const source=newSource??oldState.pending?.[id]?.source;
  // A new source revision supersedes manual translations of the previous revision.
  const manual=new Set(newSource?[]:oldState.locked?.[id]??[]);
  if(old)for(const lang of changed)if(lang!==source)manual.add(lang);
  if(newSource)manual.delete(source);
  if(manual.size)locked[id]=[...manual];
  if(!source)continue;
  const candidates=newSource?languages:oldState.pending[id].targets;
  const targets=candidates.filter(lang=>lang!==source&&!manual.has(lang)&&!changed.includes(lang));
  if(!targets.length)continue;
  if(!refs[source].value.trim()){
   for(const target of targets){refs[target].parent[refs[target].key]='';updated++}
   continue;
  }
  pending[id]={source,targets};
  for(const target of targets){
   const key=source+':'+target;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push({id,ref:refs[target],text:refs[source].value,maxLength});
  }
 }
 if(apiKey){
  let requests=0;
  const deadline=Date.now()+12000;
  for(const [pair,jobs] of groups){
   const [source,target]=pair.split(':');
   for(let index=0;index<jobs.length;){
    const batch=[];let bytes=0;
    while(index<jobs.length&&batch.length<50){
     const job=jobs[index],prepared=prepare(job.text,target);
     const size=new TextEncoder().encode(JSON.stringify(prepared.xml)).length;
     if(batch.length&&bytes+size>105000)break;
     batch.push({...job,prepared});bytes+=size;index++;
    }
    const remaining=deadline-Date.now();
    if(++requests>30||remaining<=0)break;
    try{
     const response=await fetch('https://api-free.deepl.com/v2/translate',{
      method:'POST',headers:{Authorization:'DeepL-Auth-Key '+apiKey,'Content-Type':'application/json'},
      body:JSON.stringify({text:batch.map(job=>job.prepared.xml),source_lang:source.toUpperCase(),target_lang:apiLanguages[target],tag_handling:'xml',ignore_tags:['keep']}),
      signal:AbortSignal.timeout(Math.min(3000,remaining))
     });
     if(!response.ok)continue;
     const {translations}=await response.json();
     if(translations?.length!==batch.length)continue;
     batch.forEach((job,i)=>{
      try{
       const output=job.prepared.restore(translations[i].text);
       if(!output.trim()||output.length>job.maxLength)return;
       job.ref.parent[job.ref.key]=output;
       pending[job.id].targets=pending[job.id].targets.filter(lang=>lang!==target);
       updated++;
      }catch{}
     });
    }catch{}
   }
  }
 }
 for(const [id,job] of Object.entries(pending))if(!job.targets.length)delete pending[id];
 for(const lang of languages){
  const programmes=content.datasets.academyContent[lang].programs;
  programmes.forEach((program,index)=>{
   if(JSON.stringify(program)===JSON.stringify(previous.datasets.academyContent[lang].programs[index]))return;
   content.datasets.pagesCopy[lang].themes[index]=program[0];
   content.datasets.whiskyTopics[index][lang]=program.slice(1);
  });
 }
 content.automaticTranslation={pending,locked};
 return {pending:Object.keys(pending).length,updated};
}
