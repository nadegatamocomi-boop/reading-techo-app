/* Real application views. The existing storage key and reading engine are retained. */
let heroPage=0, addDestination='shelf', stockListMode=false;
const baseShelf=shelf,baseAdd=add,baseConfirmScan=confirmScan,baseRegister=register,baseRender=render,baseMoveView=moveView;
const nav=document.createElement('nav');nav.className='bottomNav';nav.setAttribute('aria-label','メインメニュー');
nav.innerHTML=['ホーム','本棚','積読ストック','メニュー'].map((label,i)=>'<button type="button" data-root="'+['home','shelf','stock','menu'][i]+'"><b class="navIcon navIcon'+(i+1)+'" aria-hidden="true"></b><span>'+label+'</span></button>').join('');
document.querySelector('.app').append(nav);
// Keep the stock viewport flush with the navigation, including iPhone safe areas.
const syncStockNavHeight=()=>document.querySelector('.app').style.setProperty('--bottom-nav-height',nav.getBoundingClientRect().height+'px');
syncStockNavHeight();
new ResizeObserver(syncStockNavHeight).observe(nav);
const refreshStockViewport=()=>ui.querySelector('.stockFrame')?.contentWindow?.postMessage({type:'reading-stock-viewport'},location.origin);
window.addEventListener('resize',refreshStockViewport);
window.visualViewport?.addEventListener('resize',refreshStockViewport);
window.visualViewport?.addEventListener('scroll',refreshStockViewport);
document.body.insertAdjacentHTML('beforeend','<svg width="0" height="0" aria-hidden="true" style="position:absolute"><filter id="icon-clean" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncA type="discrete" tableValues="0 0 0 0 0 0 0 0 0 0 0 0 1 1 1 1"/></feComponentTransfer></filter></svg><dialog id="triviaSheet"><button type="button" class="back" id="closeTrivia">閉じる</button><div id="triviaContent"></div></dialog>');
document.querySelector('#closeTrivia').onclick=()=>document.querySelector('#triviaSheet').close();
nav.onclick=e=>{const b=e.target.closest('[data-root]');if(!b)return;if(b.dataset.root==='stock'&&view==='stock'){const toggle=ui.querySelector('.stockFrame')?.contentDocument?.querySelector('#toggle');if(toggle)toggle.click();else stockListMode=!stockListMode;return}edit=false;moving=null;coverTarget=null;scanCoverBook=null;addDestination='shelf';moveView(b.dataset.root)};
function updateChrome(){
 const root=['home','shelf','stock','menu'].includes(view)?view:view==='backup'?'menu':addDestination==='stock'&&['add','confirmScan'].includes(view)?'stock':'shelf';
 nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-current',b.dataset.root===root?'page':'false'));
 document.querySelector('.app').classList.toggle('stockView',view==='stock');
 document.querySelector('.app').classList.toggle('shelfView',view==='shelf');
 document.documentElement.classList.toggle('fixedLibraryView',view==='shelf'||view==='stock');
 document.querySelector('.app').classList.toggle('homeView',view==='home');
 document.querySelector('.mast .tag').textContent='';
 let resume=document.querySelector('#resumeReading');if(resume)resume.remove();
 if(state.timer&&view!=='timer'&&view!=='endReading'){resume=document.createElement('button');resume.id='resumeReading';resume.className='resumeReading';resume.textContent='計測中の本に戻る →';resume.onclick=()=>{active=state.timer.book;moveView(state.timer.stoppedAt?'endReading':'timer')};document.querySelector('.mast').after(resume)}
}
moveView=function(v){if(v==='timer'&&state.timer)active=state.timer.book;baseMoveView(v);updateChrome()};
render=function(){if(view==='stock')stock();else if(view==='menu')menu();else baseRender();updateChrome()};

function currentFact(ms,daily){
 const all=daily?dailyFacts:readingFacts,unit=daily?60000:3600000,unlocked=all.filter(f=>ms>=f[0]*unit),last=unlocked.at(-1),next=all.find(f=>ms<f[0]*unit);
 let fact=last;if(daily&&last){const group=unlocked.filter(f=>f[0]===last[0]);fact=group[Number(dateKey(today()).replaceAll('-',''))%group.length]}
 const start=last?last[0]*unit:0,progress=next?Math.max(0,Math.min(100,(ms-start)/(next[0]*unit-start)*100)):100;
 return {fact,unlocked,next,progress,remaining:next?timeRemaining(next[0]*unit-ms):''};
}
function summaryCard(ms,daily){
 const f=currentFact(ms,daily),mins=Math.floor(ms/60000),hours=Math.floor(mins/60),rest=mins%60;
 const number=daily?'<strong>'+mins+'</strong><small>分</small>':'<strong>'+hours+'</strong><small>時間</small><strong>'+rest+'</strong><small>分</small>';
 return '<section class="summaryCard" aria-label="'+(daily?'今日の読書時間':'累計読書時間')+'"><div class="summaryMeta">'+(daily?'今日の読書時間':'累計読書時間')+(daily&&streak()>=2?'<span class="streak">'+streak()+'日連続</span>':'')+'</div><div class="summaryNumber">'+number+'</div><div class="summaryTrivia"><span class="summaryMilestone">'+(f.fact?(daily?f.fact[0]+'分':milestoneLabel(f.fact[0]))+'達成':'')+'</span><button class="factText" data-trivia="'+(daily?'daily':'total')+'">'+safe(f.fact?f.fact[2]:(daily?'今日10分読むと、最初の豆知識が見られます。':'累計45分で、最初の豆知識が見られます。'))+'</button><progress value="'+f.progress+'" max="100" aria-label="次の豆知識までの進み具合"></progress><p class="nextFact">'+(f.next?'次の豆知識まで、あと '+f.remaining:'すべての豆知識に到達しました！')+'</p></div><button class="summaryNext" data-switch-summary aria-label="今日と累計を切り替え">›</button></section>';
}
home=function(){
 const now=today(),todayRows=state.logs.filter(l=>l.day===dateKey(now)),selected=state.logs.map((l,i)=>({l,i})).filter(x=>x.l.day===day),dates=new Set(state.logs.map(l=>l.day));
 let cells=[...'日月火水木金土'].map(w=>'<span>'+w+'</span>').join('')+'<span></span>'.repeat(month.getDay());
 for(let n=1;n<=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();n++){const k=dateKey(new Date(month.getFullYear(),month.getMonth(),n));cells+='<button data-day="'+k+'" class="day '+(dates.has(k)?'read ':'')+(k===day?'picked':'')+'" aria-label="'+k+(dates.has(k)?' 読書記録あり':'')+'" aria-pressed="'+(k===day)+'">'+n+'</button>'}
 const recent=book(state.recent),entries=selected.slice().reverse().map(({l,i})=>logRow(i,'div','entry','<div><strong>'+safe(book(l.book)?.title||'削除した本')+'</strong></div><span class="logSummary"><span class="logDuration">'+duration(l.ms)+'</span>'+(l.endPage!=null?'<span class="logPage">'+l.endPage+'ページまで</span>':'')+shortfall(l.ms,l.goal)+'</span>')).join('');
 ui.innerHTML='<div class="summaryRail" tabindex="0" aria-label="今日と累計の読書時間。左右にスワイプ">'+summaryCard(total(todayRows),true)+summaryCard(total(state.logs),false)+'</div>'+(recent?'<div class="recentCard"><div><small>最近読んだ本</small><strong>'+safe(recent.title)+'</strong></div><button data-book="'+safe(recent.id)+'">続きを読む　→</button></div>':'<button class="recentCard emptyRecent" data-act="shelf">本棚へ移動　→</button>')+'<section class="calendarFrame" aria-label="読書カレンダー"><div class="row calendarHeader"><h2>'+month.getFullYear()+'年 '+(month.getMonth()+1)+'月</h2><div class="month"><button aria-label="前の月" data-act="prevMonth">‹</button><button aria-label="次の月" data-act="nextMonth">›</button></div></div><div class="cal">'+cells+'</div><div class="recordHeading"><h2>'+Number(day.slice(5,7))+'月'+Number(day.slice(-2))+'日の記録</h2><small>計 '+duration(total(selected.map(x=>x.l)))+'</small></div><div class="dailyEntries">'+(entries||'<p class="meta">この日の記録はまだありません。</p>')+'</div></section>';
 const rail=ui.querySelector('.summaryRail');rail.scrollLeft=heroPage*rail.clientWidth;rail.onscroll=()=>{heroPage=Math.round(rail.scrollLeft/rail.clientWidth)||0};rail.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();rail.scrollTo({left:(e.key==='ArrowRight'?1:0)*rail.clientWidth,behavior:'smooth'})}};
 const monthControls=ui.querySelector('.calendarHeader .month'),todayButton=document.createElement('button');todayButton.type='button';todayButton.className='calendarToday';todayButton.textContent='今日';todayButton.setAttribute('aria-label','今日に戻る');todayButton.onclick=()=>{const now=today();day=dateKey(now);month=new Date(now.getFullYear(),now.getMonth(),1);home()};monthControls.prepend(todayButton);
};
shelf=function(){baseShelf();ui.querySelector('.shelfTop')?.remove();const rail=ui.querySelector('.books');rail.setAttribute('aria-label','９冊ごとの本棚');if(!edit){const pages=[...rail.querySelectorAll('.page')];pages.forEach(p=>p.querySelectorAll('[data-book]').forEach((b,i)=>b.style.setProperty('--enter-delay',i*55+'ms')));rail.classList.add('shelfRevealReady');const reveal=()=>{const width=rail.clientWidth;if(!width){pages[page]?.classList.add('shelfEntered');return}const first=Math.max(0,Math.floor(rail.scrollLeft/width)),last=Math.min(pages.length-1,Math.ceil((rail.scrollLeft+width)/width)-1);for(let i=first;i<=last;i++)pages[i]?.classList.add('shelfEntered')};const update=rail.onscroll;rail.onscroll=e=>{update?.(e);reveal()};reveal()}updateChrome()};
function menu(){
 ui.innerHTML='<section class="menuPage"><h1>メニュー</h1><h2>バックアップ</h2><p class="meta">'+(connection?.last?'最終保存 '+new Date(connection.last).toLocaleString('ja-JP'):'端末内に保存しています。')+'</p><button class="menuLink" data-act="backup">保存・復元の設定　→</button><button class="menuLink" id="exportFromMenu">記録を書き出す　→</button><h2>記録の整理</h2><button class="menuLink" id="manageReadingLogs">読書記録を選んで削除　→</button></section>';
 document.querySelector('#exportFromMenu').onclick=exportBackup;document.querySelector('#manageReadingLogs').onclick=()=>{moveView('home');ui.querySelectorAll('.dailyEntries .entry').forEach((row,i)=>{const log=row.querySelector('[data-log]')||row;const index=Number(log.dataset.log);if(Number.isInteger(index))row.insertAdjacentHTML('afterbegin','<input class="logSelect" type="checkbox" value="'+index+'" aria-label="記録を選択">')});ui.querySelector('.dailyEntries').insertAdjacentHTML('beforeend','<button class="secondary" data-act="deleteLogs">選択した記録を削除</button>')};
 const erase=document.createElement('button');erase.type='button';erase.id='eraseAllData';erase.className='menuLink danger';erase.textContent='この端末の全データを削除';erase.onclick=e=>{e.stopPropagation();eraseAllLocalData()};ui.querySelector('.menuPage').append(erase);
}
function confirmAction(title,message,acceptLabel,onAccept){
 let dialog=document.getElementById('actionConfirm');if(!dialog){dialog=document.createElement('dialog');dialog.id='actionConfirm';dialog.setAttribute('aria-labelledby','actionConfirmTitle');dialog.setAttribute('aria-describedby','actionConfirmText');dialog.innerHTML='<h2 id="actionConfirmTitle"></h2><p id="actionConfirmText"></p><div class="confirmActions"><button type="button" id="actionCancel">戻る</button><button type="button" class="danger" id="actionAccept"></button></div>';document.body.append(dialog)}
 if(dialog.open)return;dialog.querySelector('h2').textContent=title;dialog.querySelector('p').textContent=message;const accept=dialog.querySelector('#actionAccept');accept.textContent=acceptLabel;dialog.querySelector('#actionCancel').onclick=()=>dialog.close();accept.onclick=()=>{dialog.close();onAccept()};dialog.showModal();dialog.querySelector('#actionCancel').focus();
}
function eraseAllLocalData(confirmed=false){
 if(backupBusy){note.textContent='バックアップが完了してから、もう一度お試しください。';return}
 if(!confirmed){confirmAction('この端末の全データを削除','本 '+state.books.length+'冊・読書記録 '+state.logs.length+'件・ストック '+state.stock.length+'冊、計測中のタイマーと設定を削除します。\n\n自動バックアップの接続も解除します。GitHub上のバックアップや書き出したファイルは残ります。\n\n取り消せないため、必要な記録は先に書き出してください。','全データを削除',()=>eraseAllLocalData(true));return}
 const uiKey=ReadingStockBridge.uiKey,keys=Object.keys(localStorage).filter(k=>k===key||k.startsWith(key+'-')||k===uiKey||k.startsWith(uiKey+'-')),previous=keys.map(k=>[k,localStorage.getItem(k)]),empty={books:[],logs:[],stock:[],recent:null,timer:null,goal:10};
 try{keys.forEach(k=>localStorage.removeItem(k));localStorage.setItem(key,JSON.stringify(empty))}catch{try{previous.forEach(([k,v])=>localStorage.setItem(k,v))}catch{}note.textContent='削除できませんでした。ブラウザの保存設定をご確認ください。';return}
 clearTimeout(retryTimer);connection=null;backupMessage='';state=empty;stopBarcode();request?.abort();active=null;page=0;heroPage=0;stockListMode=false;edit=false;moving=null;coverTarget=null;scanCoverBook=null;addDestination='shelf';day=dateKey(today());month=new Date(today().getFullYear(),today().getMonth(),1);moveView('home');note.textContent='この端末のデータを削除しました。';
}
function stock(){ui.innerHTML='<iframe class="stockFrame" title="積読ストック" src="./stock.html?v=20261213-review-polish1"></iframe>'}
window.ReadingStockBridge={
 reportLayout:child=>{if(!new URLSearchParams(location.search).has('layoutcheck'))return;const frame=ui.querySelector('.stockFrame');if(!frame)return;let panel=document.querySelector('#layoutCheck');if(!panel){panel=document.createElement('pre');panel.id='layoutCheck';panel.setAttribute('aria-label','表示範囲の診断');panel.style.cssText='position:fixed;z-index:100;top:max(8px,env(safe-area-inset-top));right:8px;margin:0;padding:8px;background:#fffef5ee;border:1px solid #285848;border-radius:6px;color:#232720;font:11px/1.4 monospace;pointer-events:none;white-space:pre-wrap;max-width:260px';document.body.append(panel)}const f=frame.getBoundingClientRect(),n=nav.getBoundingClientRect(),v=window.visualViewport,round=x=>Math.round(x*100)/100;panel.textContent='表示診断 v3（記録は変更しません）\n'+JSON.stringify({screen:round(innerHeight),visual:v?[round(v.height),round(v.offsetTop)]:null,frame:[round(f.top),round(f.bottom),frame.clientHeight],nav:[round(n.top),round(n.height)],...child},null,1)},
 visibleFlowHeight:top=>{const frame=ui.querySelector('.stockFrame');if(!frame)return null;const r=frame.getBoundingClientRect(),v=window.visualViewport,visibleBottom=v?v.offsetTop+v.height:window.innerHeight;return Math.max(0,Math.min(r.bottom,nav.getBoundingClientRect().top,visibleBottom)-r.top-top)},
 read:()=>JSON.parse(JSON.stringify(state.stock)),
 save:items=>{const before=state.stock;state.stock=items;if(!persist()){state.stock=before;return false}return true},
 getListMode:()=>stockListMode,setListMode:v=>{stockListMode=v},
 uiKey:key==='reading-pocket-prototype-v1'?'reading-techo-stock-ui-v2':key+'-stock-ui',
 readImage:file=>readImage(file),
 add:()=>{addDestination='stock';coverTarget=null;scanCoverBook=null;moveView('add')},
 shelve:id=>{const item=state.stock.find(x=>x.id===id);if(!item)return false;const before=JSON.stringify(state);let target=state.books.find(b=>(item.isbn&&item.isbn===b.isbn)||(b.title===item.title&&b.author===item.author));if(!target){target={...item,id:crypto.randomUUID(),done:false,status:'unread'};state.books.push(target)}state.stock=state.stock.filter(x=>x.id!==id);if(!persist()){state=JSON.parse(before);return false}active=target.id;shownStatuses.add(statusOf(target));page=Math.floor(state.books.filter(b=>shownStatuses.has(statusOf(b))).findIndex(b=>b.id===target.id)/9);addDestination='shelf';moveView('shelf');note.textContent='本棚に追加しました。';return true}
};
add=function(){baseAdd();const back=ui.querySelector('.back');if(!coverTarget&&!scanCoverBook){back.dataset.act=addDestination==='stock'?'stock':'shelf';back.textContent=addDestination==='stock'?'‹ 積読ストックに戻る':'‹ 本棚に戻る';ui.querySelector('h1').textContent=addDestination==='stock'?'ストックに追加':'本を追加';const titleField=ui.querySelector('#title');titleField.insertAdjacentHTML('afterend','<label for="manualAuthor">著者名（任意）</label><input id="manualAuthor" maxlength="180">');ui.querySelector('#manual').onsubmit=async e=>{e.preventDefault();const title=titleField.value.trim();if(!title){titleField.focus();return}try{const f=ui.querySelector('#img').files[0];register(title,ui.querySelector('#manualAuthor').value.trim(),f?await readImage(f):'','',false,addDestination)}catch{note.textContent='画像を読み込めませんでした。'}}}updateChrome()};
confirmScan=function(){baseConfirmScan();if(addDestination==='stock'){ui.querySelector('[data-act=confirmScanBook]').textContent='ストックに追加';ui.querySelector('[data-act=readScannedBook]')?.parentElement.remove();const b=found[0];if(b&&state.stock.some(x=>x.title===b.title&&x.author===b.author))ui.querySelector('.center').insertAdjacentHTML('beforeend','<p class="meta">この本はストックに追加済みです。</p>')}updateChrome()};
register=function(title,author,image,source,keepScanning=false,destination='timer'){
 const hit=found.find(x=>x.title===title&&x.author===author)||{};
 if(addDestination==='stock'){
  const before=JSON.stringify(state.stock);let item=state.stock.find(b=>(hit.isbn&&b.isbn===hit.isbn)||(b.title===title&&b.author===author));
  if(!item){item={id:crypto.randomUUID(),title,author,image:image||'',source:source||'',isbn:hit.isbn||'',summary:hit.summary||'',tags:[],color:state.stock.length%6,addedAt:Date.now(),manualRank:Math.min(0,...state.stock.map(b=>b.manualRank||0))-1};state.stock.unshift(item)}else if(!item.image&&image)item.image=image;
  if(!persist()){state.stock=JSON.parse(before);return}if(keepScanning){moveView('add');startBarcode()}else{moveView('stock');note.textContent=''}return;
 }
 baseRegister(title,author,image,source,keepScanning,destination);const b=book(active);if(b){if(hit.isbn)b.isbn=hit.isbn;if(hit.summary)b.summary=hit.summary;persist()}
};
const originalSelectBook=selectBook;selectBook=function(id){if(state.timer&&!edit){active=state.timer.book;moveView(state.timer.stoppedAt?'endReading':'timer');return}originalSelectBook(id)};
document.body.insertAdjacentHTML('beforeend','<dialog id="bookTextEditor"><form><h2 id="bookTextHeading"></h2><label for="bookTextValue" id="bookTextLabel"></label><input id="bookTextValue" maxlength="180" autocomplete="off"><p id="bookTextError" role="status"></p><button class="primary" type="submit">保存</button><button class="back" type="button" id="cancelBookText">キャンセル</button></form></dialog>');
const bookTextDialog=document.querySelector('#bookTextEditor');
document.querySelector('#cancelBookText').onclick=()=>bookTextDialog.close();
function editBookText(target){
 if(view!=='timer'||state.timer)return;
 const field=target.hasAttribute('data-edit-title')?'title':'author',b=book(active),input=document.querySelector('#bookTextValue');
 document.querySelector('#bookTextHeading').textContent=field==='title'?'書名を修正':'著者名を修正';document.querySelector('#bookTextLabel').textContent=field==='title'?'書名':'著者名';input.value=field==='title'?b.title:displayAuthor(b.author);input.required=field==='title';document.querySelector('#bookTextError').textContent='';
 bookTextDialog.querySelector('form').onsubmit=e=>{e.preventDefault();const value=input.value.trim();if(field==='title'&&!value){document.querySelector('#bookTextError').textContent='書名を入力してください。';return}const previous=b[field];b[field]=value;if(!persist()){b[field]=previous;document.querySelector('#bookTextError').textContent='保存できませんでした。端末の空き容量をご確認ください。';return}bookTextDialog.close();timer()};bookTextDialog.showModal();input.focus();
}
ui.addEventListener('dblclick',e=>{const target=e.target.closest('[data-edit-title],[data-edit-author]');if(!target)return;e.stopImmediatePropagation();editBookText(target)},true);
ui.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.act==='discardTimer'){e.stopImmediatePropagation();if(!state.timer)return;confirmAction('計測を取り消す','この計測は読書記録に残しません。取り消しますか？','計測を取り消す',()=>{const previous=state.timer;active=previous.book;state.timer=null;if(persist())moveView('timer');else state.timer=previous});return}
 if(b.hasAttribute('data-switch-summary')){const rail=ui.querySelector('.summaryRail');rail.scrollTo({left:(heroPage?0:1)*rail.clientWidth,behavior:'smooth'});return}
 if(b.dataset.trivia){const daily=b.dataset.trivia==='daily',ms=total(daily?state.logs.filter(l=>l.day===dateKey(today())):state.logs),f=currentFact(ms,daily);document.querySelector('#triviaContent').innerHTML='<h2>'+(daily?'今日':'累計')+'の豆知識</h2>'+(!f.unlocked.length?'<p>あと'+safe(f.remaining)+'で最初の豆知識が見られます。</p>':'')+f.unlocked.slice().reverse().map(x=>'<article><b>'+(daily?x[0]+'分':milestoneLabel(x[0]))+'達成 · '+safe(x[1])+'</b><p>'+safe(x[2])+'</p>'+(x[3]?'<a target="_blank" rel="noopener noreferrer" href="'+safe(x[3])+'">出典を見る ↗</a>':'')+'</article>').join('');document.querySelector('#triviaSheet').showModal();return}
 if(b.dataset.act==='stock'){e.stopImmediatePropagation();moveView('stock')}
},true);

// Search stays usable for books that are not in the provider's catalogue.
const stockBaseAdd=add,stockBaseSearch=search;
add=function(){stockBaseAdd();const field=ui.querySelector('#search');if(!field)return;field.addEventListener('input',()=>{request?.abort();found=[];ui.querySelector('#hits')?.replaceChildren();ui.querySelector('#hits')?.setAttribute('aria-busy','false')});if(addDestination!=='stock')return;
 ui.querySelector('label[for="search"]').textContent='書名・著者・ISBN・AmazonのURLで検索';field.placeholder='書名やAmazonのURLを貼り付け';
 const wrap=document.createElement('div');wrap.className='bookSearchField';field.before(wrap);wrap.append(field);
 const clear=document.createElement('button');clear.type='button';clear.className='clearBookSearch';clear.setAttribute('aria-label','検索文を消去');clear.textContent='×';wrap.append(clear);
 const sync=()=>{clear.hidden=!field.value;ui.querySelector('#useSearchTitle')?.remove()};field.addEventListener('input',sync);clear.hidden=!field.value;
 clear.onclick=()=>{request?.abort();found=[];field.value='';ui.querySelector('#hits').replaceChildren();sync();field.focus()};
};
search=async function(){const field=ui.querySelector('#search'),term=field?.value.trim();await stockBaseSearch();
 if(addDestination!=='stock'||coverTarget||scanCoverBook||!term||ui.querySelector('#search')!==field||field.value.trim()!==term)return;
 const hits=ui.querySelector('#hits');if(!hits)return;ui.querySelector('#useSearchTitle')?.remove();
 if(BookMetadata.searchInput(term).isLink)return;
 const fallback=document.createElement('button');fallback.id='useSearchTitle';fallback.type='button';fallback.className='secondary searchTitleFallback';
 const label=document.createElement('span');label.textContent='探している本がないとき';const title=document.createElement('strong');title.textContent='「'+term+'」で追加する';fallback.append(label,title);
 fallback.onclick=()=>{found=[{title:term,author:'',image:'',source:'',summary:''}];moveView('confirmScan')};hits.after(fallback);
};
