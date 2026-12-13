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
 function searchInput(value){
  const raw=String(value||'').trim(),link=raw.match(/https?:\/\/[^\s<>"']+/i)?.[0];if(!link)return {term:raw,isLink:false};
  let url;try{url=new URL(link)}catch{return {isLink:true,error:'リンクを確認して、もう一度貼り付けてください。'}}
  const amazon=/^(?:[a-z0-9-]+\.)*amazon\.(?:co\.jp|com|co\.uk|de|fr|it|es|ca|com\.au|in)$/i.test(url.hostname);
  if(!amazon)return {isLink:true,error:/^(?:amzn\.(?:to|asia)|a\.co)$/i.test(url.hostname)?'短縮リンクからは本を特定できませんでした。Amazonの商品ページを開き、アドレス欄のURLを貼り付けるか、書名で検索してください。':'Amazonの商品ページのURL、または書名で検索してください。'};
  const match=url.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10,13})(?:\/|$)/i),id=match?.[1].toUpperCase();
  if(id&&/^\d{9}[\dX]$/.test(id)&&[...id].reduce((sum,n,i)=>sum+(n==='X'?10:Number(n))*(10-i),0)%11===0)return {term:isbn13(id),isLink:true};
  if(id&&/^(?:978|979)\d{10}$/.test(id)&&[...id].reduce((sum,n,i)=>sum+Number(n)*(i%2?3:1),0)%10===0)return {term:id,isLink:true};
  let title='';try{const prefix=match?url.pathname.slice(0,match.index):'';title=decodeURIComponent(prefix.split('/').filter(Boolean).at(-1)||'').replace(/[-_]+/g,' ').trim()}catch{}
  if(title&&!/^(?:gp|product|books|kindle|ebook)$/i.test(title))return {term:title,isLink:true};
  return {isLink:true,error:'このリンクだけでは本を特定できませんでした。書名で検索するか、書名を手入力して追加してください。'};
 }
 function mergeBooks(groups){const merged=[];for(const b of groups.flat()){
  const existing=merged.find(x=>x.isbn&&b.isbn?x.isbn===b.isbn:normalize(x.title)===normalize(b.title)&&normalize(x.author)===normalize(b.author));
  if(!existing){merged.push({...b,providers:b.providers?[...b.providers]:[b.provider]});continue}
  for(const field of ['image','summary','isbn','source'])if(!existing[field]&&b[field])existing[field]=b[field];for(const provider of b.providers||[b.provider])if(!existing.providers.includes(provider))existing.providers.push(provider);
 }return merged}
 function openBdBooks(data,requested){return (Array.isArray(data)?data:[]).flatMap((record,i)=>{const b=record?.summary;if(!b?.title)return [];const isbn=isbn13(b.isbn||requested[i]);if(!requested.includes(isbn))return [];return [{title:b.title,author:b.author||'',image:https(b.cover),summary:plain((record.onix?.CollateralDetail?.TextContent||[]).map(x=>x.Text||'').join('\n')),isbn,source:'',provider:'openBD'}]})}
 function relevantBooks(books,term){
  const isbn=isbn13(String(term).replace(/^ISBN(?:-1[03])?\s*:?\s*/i,''));if(isbn)return books.filter(b=>b.isbn===isbn);
  const query=normalize(term),tokens=String(term).normalize('NFKC').trim().split(/\s+/).map(normalize).filter(Boolean);if(!tokens.length)return [];
  const score=b=>{const title=normalize(b.title),author=normalize(b.author);return title===query?100:author===query?95:author.includes(query)?90:title.includes(query)?80:tokens.every(t=>(title+author).includes(t))?50:0};
  return books.map((book,index)=>({book,index,score:score(book)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.book);
 }
 function ndlBooks(text){const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror')||!doc.querySelector('rss'))throw Error('NDL response');return [...doc.querySelectorAll('item')].flatMap(item=>{
  const isbn=isbn13([...item.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/','identifier')].find(e=>(e.getAttributeNS('http://www.w3.org/2001/XMLSchema-instance','type')||'').endsWith(':ISBN'))?.textContent);
  if(!isbn)return [];const title=item.querySelector('title')?.textContent||'';const authors=[...item.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/','creator')].map(e=>{let s=e.textContent.replace(/[,，]?\s*\d{4}[-－–].*$/,'').trim();return /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\s,，、]+$/u.test(s)?s.replace(/[\s,，、]/g,''):s.replace(/[,，]\s*/g,' ')});
  return title?[{title,author:[...new Set(authors)].join(' / '),image:'',summary:'',isbn,source:https(item.querySelector('link')?.textContent),provider:'国立国会図書館'}]:[];
 })}
 async function search(term,{signal,onUpdate}={}){
  async function load(url,format='json',timeout=6500){const controller=new AbortController(),abort=()=>controller.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,timeout);try{const r=await fetch(url,{signal:controller.signal});if(!r.ok)throw Error('search '+r.status);return format==='text'?await r.text():await r.json()}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}}
  const apple=new URL('https://itunes.apple.com/search');apple.search=new URLSearchParams({term,country:'jp',entity:'ebook',limit:'20'});
  const google=new URL('https://www.googleapis.com/books/v1/volumes');google.search=new URLSearchParams({q:term,printType:'books',maxResults:'20',orderBy:'relevance'});
  const providers=['Apple Books','Google Books'];
  const partial=[];const results=await Promise.allSettled([
   load(apple).then(d=>(d.results||[]).filter(b=>b.trackName).map(b=>({title:b.trackName,author:b.artistName||'',image:cover(https(b.artworkUrl100)),source:https(b.trackViewUrl),summary:plain(b.description),isbn:'',provider:providers[0]}))),
   load(google).then(d=>(d.items||[]).filter(b=>b.volumeInfo?.title).map(({volumeInfo:b})=>({title:b.title+(b.subtitle?'：'+b.subtitle:''),author:(b.authors||[]).join(' / '),image:https(b.imageLinks?.thumbnail||b.imageLinks?.smallThumbnail),source:https(b.infoLink||b.canonicalVolumeLink),summary:plain(b.description),isbn:isbn13((b.industryIdentifiers||[]).find(x=>x.type==='ISBN_13')?.identifier||(b.industryIdentifiers||[]).find(x=>x.type==='ISBN_10')?.identifier),provider:providers[1]}))),
   (async()=>{const candidate=isbn13(term.replace(/^ISBN(?:-1[03])?\s*:?\s*/i,''));const direct=/^\d{13}$/.test(candidate);providers.push(direct?'openBD':'国立国会図書館');if(direct)return openBdBooks(await load('https://api.openbd.jp/v1/get?isbn='+candidate),[candidate]);
    const ndl=new URL('https://ndlsearch.ndl.go.jp/api/opensearch');ndl.search=new URLSearchParams({title:term,dpid:'iss-ndl-opac-national',cnt:'10'});return ndlBooks(await load(ndl,'text',9000));})()
  ].map((job,i)=>job.then(books=>{partial[i]=books;if(!signal?.aborted&&onUpdate)onUpdate(relevantBooks(mergeBooks(partial.filter(Boolean)),term));return books})));
  if(signal?.aborted)throw new DOMException('検索を中止しました','AbortError');
  let books=mergeBooks(results.map(r=>r.status==='fulfilled'?r.value:[]));const failed=providers.filter((_,i)=>results[i].status==='rejected');
  const isbns=[...new Set(books.filter(b=>b.isbn&&!b.providers.includes('openBD')).map(b=>b.isbn))].slice(0,20);
  if(isbns.length){if(!providers.includes('openBD'))providers.push('openBD');try{const extra=openBdBooks(await load('https://api.openbd.jp/v1/get?isbn='+isbns.join(','),'json',2500),isbns);books=mergeBooks([books,extra])}catch{if(!failed.includes('openBD'))failed.push('openBD')}}
  if(signal?.aborted)throw new DOMException('検索を中止しました','AbortError');
  return {books:relevantBooks(books,term),failed,unavailable:results.every(r=>r.status==='rejected')};
 }
 return {plain,cover,summary,search,searchInput};
})();
