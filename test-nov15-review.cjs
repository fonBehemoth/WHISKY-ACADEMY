const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict');
const read=f=>fs.readFileSync('github-pages/'+f,'utf8'),c={};
vm.runInNewContext(read('locale-data.js')+read('page-data.js')+read('home-data.js')+read('home-render.js')+';globalThis.data=homeCopy;globalThis.fragments=homeFragments;',c);
for(const lang of ['en','de','uk','fr','it']){
 a.ok(c.data[lang].proofs[3][1].includes('OM'));
 a.ok(!/Oleksandr|Олександр/.test(c.data[lang].proofs[3][1]));
 const f=c.fragments(lang);
 a.equal((f.philosophy.match(/class="philosophy-phrase"/g)||[]).length,2);
 a.equal((f.invitation.match(/class="accent-whisky"/g)||[]).length,2);
}
const h=read('index.html');a.ok(h.includes('Where OM is based.'));a.ok(h.includes('class="philosophy-phrase"'));
const css=read('review-nov14.css');a.ok(!css.includes('color:#fff!important}\nbody .button'));a.ok(css.includes('color:inherit'));a.ok(css.includes('.city-number,.accent-whisky'));a.ok(css.includes('background:var(--gold)'));a.ok(css.includes('clamp(32px,3vw,56px)'));
console.log('PASS: five OM base translations, semantic philosophy phrases, two gold Whisky accents per language, static HTML and scoped colour rules');
