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
 function https(value){try{const u=new URL(value);if(!['http:','https:'].includes(u.protocol))return '';u.protocol='https:';return u.href}catch{return ''}}
 function isbn13(value){const s=String(value||'').replace(/[-\s]/g,'').toUpperCase();if(/^\d{13}$/.test(s))return s;if(!/^\d{9}[\dX]$/.test(s))return '';const base='978'+s.slice(0,9);return base+(10-[...base].reduce((a,n,i)=>a+Number(n)*(i%2?3:1),0)%10)%10}
 function mergeBooks(groups){const merged=[];for(const b of groups.flat()){
  const existing=merged.find(x=>x.isbn&&b.isbn?x.isbn===b.isbn:normalize(x.title)===normalize(b.title)&&normalize(x.author)===normalize(b.author));
  if(!existing){merged.push({...b,providers:[b.provider]});continue}
  for(const field of ['image','summary','isbn','source'])if(!existing[field]&&b[field])existing[field]=b[field];if(!existing.providers.includes(b.provider))existing.providers.push(b.provider);
 }return merged}
 async function search(term,{signal}={}){
  async function load(url){const controller=new AbortController(),abort=()=>controller.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,6500);try{const r=await fetch(url,{signal:controller.signal});if(!r.ok)throw Error('search '+r.status);return await r.json()}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}}
  const apple=new URL('https://itunes.apple.com/search');apple.search=new URLSearchParams({term,country:'jp',entity:'ebook',limit:'20'});
  const google=new URL('https://www.googleapis.com/books/v1/volumes');google.search=new URLSearchParams({q:term,printType:'books',maxResults:'20',orderBy:'relevance'});
  const providers=['Apple Books','Google Books'];
  const results=await Promise.allSettled([
   load(apple).then(d=>(d.results||[]).filter(b=>b.trackName).map(b=>({title:b.trackName,author:b.artistName||'',image:cover(https(b.artworkUrl100)),source:https(b.trackViewUrl),summary:plain(b.description),isbn:'',provider:providers[0]}))),
   load(google).then(d=>(d.items||[]).filter(b=>b.volumeInfo?.title).map(({volumeInfo:b})=>({title:b.title+(b.subtitle?'：'+b.subtitle:''),author:(b.authors||[]).join(' / '),image:https(b.imageLinks?.thumbnail||b.imageLinks?.smallThumbnail),source:https(b.infoLink||b.canonicalVolumeLink),summary:plain(b.description),isbn:isbn13((b.industryIdentifiers||[]).find(x=>x.type==='ISBN_13')?.identifier||(b.industryIdentifiers||[]).find(x=>x.type==='ISBN_10')?.identifier),provider:providers[1]})))
  ]);
  if(signal?.aborted)throw new DOMException('検索を中止しました','AbortError');
  return {books:mergeBooks(results.map(r=>r.status==='fulfilled'?r.value:[])),failed:providers.filter((_,i)=>results[i].status==='rejected')};
 }
 return {plain,cover,summary,search};
})();
