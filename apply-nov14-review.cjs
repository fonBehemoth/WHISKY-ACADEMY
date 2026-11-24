const fs=require('node:fs');
const dir='github-pages/';
for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.html'))){
 let h=fs.readFileSync(dir+file,'utf8');
 if(file==='index.html'){
  const gallery=h.match(/<section\b[^>]*id="author-moments"[\s\S]*?<\/section>/)?.[0];
  if(!gallery)throw Error('Author gallery missing');
  h=h.replace(gallery,'').replace(/(<section\b[^>]*id="experiences"[\s\S]*?<\/section>)/,'$1'+gallery);
 }
 if(file==='collection.html')h=h.replace(/<figure>[\s\S]*?<\/figure>/g,figure=>/collection-new-(?:01|05|07|11|12|15|17|18|19)\.webp/.test(figure)?'':figure);
 h=h.replace(/(<h[1-6]\b[^>]*>)([\s\S]*?)(<\/h[1-6]>)/g,(_,a,b,c)=>a+b.replace(/(?<!\d)\.(?=\s|<|$)/g,'')+c);
 if(!h.includes('review-nov14.js'))h=h.replace('</head>','<link rel="stylesheet" href="review-nov14.css"><script src="review-nov14.js" defer></script></head>');
 fs.writeFileSync(dir+file,h);
}
console.log('Applied November 14 review');
