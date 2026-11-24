const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync('github-pages/'+n,'utf8');
const home=read('index.html');
const sections=[...home.matchAll(/<section\b[^>]*id="([^"]+)"/g)].map(m=>m[1]);
assert.equal(sections[sections.indexOf('experiences')+1],'author-moments');
const collection=read('collection.html');
const images=[...collection.matchAll(/<img[^>]+src="(collection-new-[^"]+)"/g)].map(m=>m[1]);
assert.equal(images.length,11);assert.equal(new Set(images).size,11);
for(const n of ['01','05','07','11','12','15','17','19'])assert.ok(!images.includes(`collection-new-${n}.webp`));
const code=read('review-nov14.js');
function run({reduce=false,gate=false}={}){
 const events={},nodes=[],animations=[];let callback;
 const el=text=>({textContent:text,style:{},classList:{add(){}},setAttribute(){},append(...items){nodes.push(...items)},animate(frames,options){const animation={cancel(){this.cancelled=true}};animations.push({frames,options,animation,reel:this});return animation}});
 const counters=['01','02','01'].map(el);
 const doc={hidden:false,querySelectorAll:s=>s==='.city-number'?counters:[],querySelector:()=>({}),getElementById:()=>({hidden:!gate}),addEventListener:(k,f)=>events[k]=f,createElement:()=>el('')};
 vm.runInNewContext(code,{document:doc,window:{addEventListener:(k,f)=>events[k]=f},NodeFilter:{SHOW_TEXT:4},matchMedia:()=>({matches:reduce,addEventListener(){}}),IntersectionObserver:class{constructor(cb){callback=cb}observe(){}}});
 callback([{isIntersecting:true}]);callback([{isIntersecting:true}]);
 assert.equal(animations.length,reduce||gate?0:6);
 if(animations.length)assert.ok(animations.every(a=>a.options.duration>=1450&&a.frames[1].transform.startsWith('translateY(-')));
 animations.forEach(({animation,reel},i)=>{animation.onfinish();assert.equal(reel.textContent,'010201'[i]);assert.equal(reel.style.transform,'none');assert.equal(animation.cancelled,true)});
}
run();run({reduce:true});run({gate:true});
for(const name of ['index','author','collection','tastings','projects','project-linkwood','contact'])assert.ok(read(name+'.html').includes('review-nov14.js'));
console.log('PASS: section order, unique whisky selection, six digit reels, one-shot entry, reduced-motion, age guard, all seven pages');
