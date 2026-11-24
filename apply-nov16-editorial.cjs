const fs=require('node:fs'),vm=require('node:vm');const dir='github-pages/';
const c={pagesCopy:{en:{},de:{},uk:{},fr:{},it:{}}};vm.runInNewContext(fs.readFileSync(dir+'academy-data.js','utf8')+';globalThis.data=academyContent',c);
const proper=/\b(whisky|whiskys|whiskies|om|linkwood|scotland|ireland|japan|india|taiwan|israel|europe|switzerland|rotary)\b/gi;
const normal=s=>s===s.toLocaleUpperCase()&&/[A-ZА-ЯІЇЄ]/u.test(s)?s.toLocaleLowerCase().replace(/^\p{L}/u,x=>x.toLocaleUpperCase()).replace(proper,w=>w.toLowerCase()==='om'?'OM':w[0].toUpperCase()+w.slice(1).toLowerCase()).replace(/віскі/giu,'Віскі'):s;
function walk(v){if(typeof v==='string')return normal(v);if(Array.isArray(v))return v.map(walk);if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,walk(x)]));return v}
const data=walk(c.data);data.en.tasting.title='More Than a Tasting. A Journey into the World of Whisky.';fs.writeFileSync(dir+'academy-data.js','// Editorial case; CMS seed source.\nconst academyContent='+JSON.stringify(data)+';\nfor(const lang of ["en","de","uk","fr","it"])pagesCopy[lang].themes=academyContent[lang].programs.map(p=>p[0]);\n');
const b={pagesCopy:{en:{},de:{},uk:{},fr:{},it:{}}};vm.runInNewContext(fs.readFileSync(dir+'academy-data.js','utf8')+fs.readFileSync(dir+'academy-render.js','utf8')+';globalThis.f=academyFragments("en")',b);
let h=fs.readFileSync(dir+'tastings.html','utf8');h=h.replace(/(<section[^>]*id="academy-tasting-intro"[^>]*>)[\s\S]*?(<\/section>)/,'$1'+b.f.tastingIntro+'$2');fs.writeFileSync(dir+'tastings.html',h);
console.log('Normalised academy titles and pre-rendered tasting introduction');
