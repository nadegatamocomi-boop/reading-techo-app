/* Shared book metadata. Never replace a book with a loosely matching search result. */
window.BookMetadata=(()=>{
 const normalize=s=>String(s||'').normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase();
 function plain(value){const doc=new DOMParser().parseFromString(String(value||''),'text/html');doc.querySelectorAll('script,style').forEach(e=>e.remove());doc.querySelectorAll('br').forEach(e=>e.replaceWith('\n'));doc.querySelectorAll('p').forEach(e=>e.append('\n'));return doc.body.textContent.replace(/\n{3,}/g,'\n\n').trim()}
 function cover(value){try{const u=new URL(value);if(u.hostname.endsWith('.mzstatic.com'))u.pathname=u.pathname.replace(/\/\d+x\d+([^/]*)$/,'/600x600$1');return u.href}catch{return value||''}}
 async function json(url){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);try{const r=await fetch(url,{signal:controller.signal});if(!r.ok)throw Error('metadata '+r.status);return await r.json()}finally{clearTimeout(timer)}}
 function matches(title,authors,b){return normalize(title)===normalize(b.title)&&(!b.author||!authors?.length||authors.some(a=>normalize(a)===normalize(b.author)))}
 async function summary(b){
  const jobs=[];let appleId='';try{const u=new URL(b.source);if(u.hostname==='books.apple.com')appleId=u.pathname.match(/\/id(\d+)/)?.[1]||''}catch{}
  if(appleId)jobs.push(async()=>{const d=await json('https://itunes.apple.com/lookup?id='+appleId+'&country=jp&entity=ebook');return d.results?.find(x=>String(x.trackId)===appleId)?.description});
  if(b.isbn)jobs.push(async()=>{const d=await json('https://api.openbd.jp/v1/get?isbn='+encodeURIComponent(b.isbn));return d?.[0]?.onix?.CollateralDetail?.TextContent?.map(x=>x.Text||'').join('\n')});
  jobs.push(async()=>{const u=new URL('https://itunes.apple.com/search');u.search=new URLSearchParams({term:b.title,country:'jp',entity:'ebook',limit:'25'});const d=await json(u);return d.results?.find(x=>matches(x.trackName,[x.artistName],b)&&x.description)?.description});
  jobs.push(async()=>{const q=b.isbn?'isbn:'+b.isbn:'intitle:'+b.title;const d=await json('https://www.googleapis.com/books/v1/volumes?q='+encodeURIComponent(q)+'&maxResults=10');return d.items?.map(x=>x.volumeInfo).find(x=>b.isbn?x.industryIdentifiers?.some(k=>k.identifier===b.isbn):matches(x.title,x.authors,b))?.description});
  let failures=0;for(const job of jobs){try{const text=plain(await job());if(text)return {text}}catch{failures++}}return {text:'',unavailable:failures===jobs.length};
 }
 return {plain,cover,summary};
})();
