(()=>{
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const counters=[...document.querySelectorAll('.city-number')];
 const completed=new WeakSet();let visible=false;
 const titleSelector='h1,h2,h3,h4,h5,h6,.theme-name,.programme-subtitle,.topic-subtitle';
 const proseSelector='main p:not(.eyebrow),main blockquote,main figcaption,.programme-excerpt,.hero-proof span,.topic-body p';
 const copySelector=titleSelector+','+proseSelector;
 const whiskyWords=/(?<![\p{L}\p{N}])(?:OM\s+Whisky\s+Academy|(?:Single Malt |Blended Malt |Single Grain |Blended Grain |Blended )?Scotch Whisky|whisky(?:s)?|whiskies|whiskeys?|віскі|виски)(?![\p{L}\p{N}])/giu;
 function formatCopy(element){
  const title=element.matches(titleSelector);
  const german=/^de(?:-|$)/i.test(document.documentElement.lang);
  const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT);let last,prefix='';
  for(let node=walker.nextNode();node;node=walker.nextNode()){
   if(node.parentElement.closest(copySelector)!==element)continue;
   const original=node.data;
   const updated=original.replace(whiskyWords,(word,offset)=>{
    if(/\s/.test(word))return word;
    const lower=word.toLowerCase();
    const leading=(prefix+original.slice(0,offset)).trim().replace(/[«„“"'‘(\[]+$/u,'').trimEnd();
    const sentenceStart=!leading||/[.!?…]$/u.test(leading);
    return title||german||sentenceStart?lower[0].toUpperCase()+lower.slice(1):lower;
   });
   prefix+=original;
   if(updated!==node.data)node.data=updated;
   if(node.data.trim())last=node;
  }
  // Apply ending punctuation to text nodes without replacing emphasis or animation markup.
  if(title&&last&&/(?<!\.)\.\s*$/.test(element.textContent))last.data=last.data.replace(/\.\s*$/,'');
 }
 function formatPage(){document.querySelectorAll(copySelector).forEach(formatCopy)}
 const observer=new MutationObserver(records=>{
  const changed=new Set();
  for(const record of records){
   const element=record.target.nodeType===Node.ELEMENT_NODE?record.target:record.target.parentElement;
   const copy=element?.closest(copySelector);if(copy)changed.add(copy);
   for(const node of record.addedNodes){
    if(node.nodeType!==Node.ELEMENT_NODE)continue;
    if(node.matches(copySelector))changed.add(node);
    node.querySelectorAll(copySelector).forEach(copy=>changed.add(copy));
   }
  }
  changed.forEach(formatCopy);
 });
 observer.observe(document.body,{childList:true,characterData:true,subtree:true});
 function start(){
  if(!visible||document.hidden||document.getElementById('ageGate')?.hidden===false)return;
  counters.forEach(el=>{
   if(completed.has(el)||reduced.matches)return;
   completed.add(el);const value=el.textContent.trim();if(!/^\d+$/.test(value))return;
   el.setAttribute('aria-label',value);el.classList.add('counter-ready');el.textContent='';
   [...value].forEach((digit,i)=>{
    const mask=document.createElement('span'),reel=document.createElement('span');
    mask.className='counter-digit';mask.setAttribute('aria-hidden','true');reel.className='counter-reel';
    const steps=10+Number(digit);
    for(let n=0;n<=steps;n++){const row=document.createElement('span');row.textContent=String(n%10);reel.append(row)}
    mask.append(reel);el.append(mask);
    const target=`translateY(-${steps/(steps+1)*100}%)`;
    const animation=reel.animate([{transform:'translateY(0)'},{transform:target}],{duration:1450+i*220,easing:'cubic-bezier(.2,.65,.25,1)',fill:'forwards'});
    // Retire the reel after settling: adjacent glyph overhangs must not remain visible.
    const settle=()=>{animation.cancel();reel.textContent=digit;reel.style.transform='none'};
    animation.onfinish=settle;
    reduced.addEventListener('change',()=>{if(reduced.matches)settle()},{once:true});
   });
  });
 }
 const section=document.querySelector('#community');
 if(section&&counters.length)new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;start()},{threshold:.25}).observe(section);
 window.addEventListener('wa:age-state',start);document.addEventListener('visibilitychange',start);
 window.addEventListener('wa:language',formatPage);formatPage();
})();
