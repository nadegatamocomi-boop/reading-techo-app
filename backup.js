/* Portable backups contain reading data only. Connection settings stay on this device. */
const backupKey=key+'-github-v1';
let connection;
try { connection=JSON.parse(localStorage.getItem(backupKey)) } catch { connection=null }
let backupBusy=false, retryTimer, retryDelay=1500, backupMessage='';
if(connection && connection.pathVersion!==2){connection.sha=null;connection.digest=null;connection.needsRestore=true;connection.pathVersion=2;localStorage.setItem(backupKey,JSON.stringify(connection));}
const snapshot=()=>JSON.stringify({format:'reading-pocket',version:2,books:state.books,logs:state.logs,recent:state.recent,goal:state.goal,stock:state.stock||[]});
function parseBackup(raw){
  const d=JSON.parse(raw), validInt=v=>Number.isSafeInteger(v)&&v>=0;
  function check(condition){if(!condition)throw Error('読書手帖の有効なバックアップを選んでください。')}
  check(d?.format==='reading-pocket'&&[1,2].includes(d.version)&&Array.isArray(d.books)&&Array.isArray(d.logs));
  const ids=new Set();
  for(const b of d.books){
    check(b&&typeof b.id==='string'&&/^[\w-]+$/.test(b.id)&&!ids.has(b.id)&&typeof b.title==='string'&&typeof b.author==='string'&&validInt(b.color)&&typeof b.done==='boolean');
    check(!b.image || (typeof b.image==='string'&&/^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/i.test(b.image)));
    check(!b.source || (typeof b.source==='string'&&b.source.startsWith('https://')));
    ids.add(b.id);
  }
  check(((d.books.length===0 && d.recent===null) || ids.has(d.recent)) && validInt(d.goal)&&d.goal>0&&d.goal<=1440);
  for(const l of d.logs)check(l&&ids.has(l.book)&&/^\d{4}-\d{2}-\d{2}$/.test(l.day)&&Number.isFinite(l.ms)&&l.ms>=0&&validInt(l.goal)&&[l.endPage,l.pages].every(v=>v==null||validInt(v)));
  const stock=d.stock??[];check(Array.isArray(stock));const stockIds=new Set();for(const b of stock){check(b&&typeof b.id==='string'&&/^[\w-]+$/.test(b.id)&&!stockIds.has(b.id)&&typeof b.title==='string'&&b.title.trim()&&typeof b.author==='string'&&validInt(b.color)&&Array.isArray(b.tags)&&b.tags.every(t=>typeof t==='string')&&typeof (b.summary??'')==='string');check(!b.image||(typeof b.image==='string'&&/^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/i.test(b.image)));check(!b.source||(typeof b.source==='string'&&b.source.startsWith('https://')));check(b.addedAt==null||validInt(b.addedAt));check(b.manualRank==null||Number.isFinite(b.manualRank));stockIds.add(b.id)}return {books:d.books,logs:d.logs,recent:d.recent,goal:d.goal,stock,timer:null};
}
function backupStatus(msg){backupMessage=msg;const el=document.getElementById('backupStatus');if(el)el.textContent=msg}
function exportBackup(event){
  event?.stopPropagation?.();
  const url=URL.createObjectURL(new Blob([snapshot()],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='読書手帖-'+dateKey(today())+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  note.textContent='記録ファイルの書き出しを開始しました。ブラウザのダウンロードを確認してください。';
}
function restoreSnapshot(raw){
  const restored=parseBackup(raw);
  if(state.timer)throw Error('計測を保存してから復元してください。');
  if(!confirm('本棚'+restored.books.length+'冊と読書ログ'+restored.logs.length+'件、積読ストック'+restored.stock.length+'冊で、この端末のデータを置き換えますか？'))return false;
  localStorage.setItem(key,JSON.stringify(restored));state=restored;active=null;moveView('home');return true;
}
function backupPanel(){
  ui.innerHTML='<button class="back" data-act="home">‹ 読書の記録</button><h1>バックアップ</h1><h2>ファイルで引き継ぐ</h2><p>本棚・表紙・読書ログ・積読ストックとタグをまとめて保存します。</p><button class="secondary" id="exportData">ファイルに書き出す</button><label>ファイルから復元<input id="importData" type="file" accept=".json,application/json"></label><section class="section" style="padding:12px"><h2>非公開GitHubに自動保存</h2><p class="meta">非公開リポジトリの 06_inputs/reading-app に保存します。アクセストークンはそのリポジトリだけに Contents の読み書きを許可し、このiPhoneのブラウザに保存します。</p><form id="connectGit"><label>所有者 / リポジトリ<input id="repoName" placeholder="owner/reading-backup" required></label><label>Fine-grained token<input id="repoToken" type="password" autocomplete="off" required></label><button class="primary">接続してバックアップを確認</button></form><div id="connectedGit" hidden><p id="repoLabel"></p><button class="secondary" id="pushGit">今すぐバックアップ</button><button class="secondary" id="pullGit">GitHubから復元</button><button class="secondary" id="unlinkGit">この端末の接続を解除</button></div><p id="backupStatus" role="status"></p></section>';
  const el=id=>document.getElementById(id);
  for(const id of ['repoName','repoToken']){el(id).addEventListener('focus',()=>{setTimeout(()=>{if(document.activeElement===el(id))el(id).scrollIntoView({block:'center',behavior:'smooth'})},350)})}
  el('exportData').onclick=exportBackup;
  el('importData').onchange=async e=>{try{if(backupBusy)throw Error('同期の完了をお待ちください。');if(restoreSnapshot(await e.target.files[0].text()))scheduleBackup()}catch(err){backupStatus(err.message)}};
  el('connectGit').hidden=!!connection;el('connectedGit').hidden=!connection;
  if(connection)el('repoLabel').textContent=connection.repo;
  backupStatus(backupMessage||(connection?.last?'最終保存 '+new Date(connection.last).toLocaleString('ja-JP'):''));
  el('connectGit').onsubmit=async e=>{
    e.preventDefault();if(backupBusy)return;
    const repo=el('repoName').value.trim(), token=el('repoToken').value.trim();
    if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||repo.split('/').some(p=>/^\.+$/.test(p))){backupStatus('所有者/リポジトリの形式で指定してください。');return}
    await withBackup(async()=>{
      const next={repo,token,sha:null,last:null,digest:null,pathVersion:2};
      await ensurePrivate(next);
      const meta=await remoteMeta(next);
      next.needsRestore=!!meta;
      localStorage.setItem(backupKey,JSON.stringify(next));connection=next;
      backupPanel();
      if(meta)backupStatus('既存の記録があります。「GitHubから復元」で引き継げます。');
      else{await pushBackup();backupStatus('初回バックアップを保存しました。')}
    });
  };
  el('pushGit').onclick=()=>withBackup(pushBackup);
  el('pullGit').onclick=()=>withBackup(async()=>{
    await ensurePrivate(connection);
    const meta=await remoteMeta(connection);if(!meta)throw Error('保存済みのバックアップがありません。');
    const response=await gitRequest(connection,backupPath,{headers:{Accept:'application/vnd.github.raw+json'}});
    const raw=await response.text();const latest=await remoteMeta(connection);if(latest?.sha!==meta.sha)throw Error("取得中にバックアップが更新されました。もう一度復元してください。");if(!restoreSnapshot(raw))return;
    connection.sha=meta.sha;connection.digest=await fingerprint(snapshot());connection.needsRestore=false;connection.last=Date.now();saveConnection();
    note.textContent='GitHubから本棚と読書記録を復元しました。';
  });
  el('unlinkGit').onclick=()=>{if(backupBusy)return;clearTimeout(retryTimer);connection=null;localStorage.removeItem(backupKey);backupMessage='';backupPanel()};
}
const backupPath='/contents/06_inputs/reading-app/reading-pocket.json';
async function gitRequest(c,path,options={}){
  const response=await fetch('https://api.github.com/repos/'+c.repo+path,{...options,cache:'no-store',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+c.token,...options.headers}});
  if(response.ok || (response.status===404 && options.allowMissing))return response;
  if([409,422].includes(response.status))throw Error('別の更新と競合しました。端末の記録を書き出してから、GitHub側の記録を確認してください。');
  throw Error('GitHubに接続できません（'+response.status+'）。リポジトリとトークンの権限・期限を確認してください。');
}
async function ensurePrivate(c){const repo=await (await gitRequest(c,'')).json();if(repo.private!==true)throw Error('保存先には非公開リポジトリを指定してください。')}
async function remoteMeta(c){const r=await gitRequest(c,backupPath,{allowMissing:true});return r.status===404?null:r.json()}
function saveConnection(){localStorage.setItem(backupKey,JSON.stringify(connection))}
function base64(bytes){
  let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s);
}
async function fingerprint(raw){return base64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))))}
async function pushBackup(){
  if(!connection || connection.needsRestore)throw Error('先に既存のバックアップを復元してください。');
  const raw=snapshot(), digest=await fingerprint(raw);
  if(digest===connection.digest){backupStatus('端末の記録は保存済みです。');return}
  await ensurePrivate(connection);
  const body={message:'読書記録を保存',content:base64(new TextEncoder().encode(raw))};
  if(connection.sha)body.sha=connection.sha;
  const result=await (await gitRequest(connection,backupPath,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).json();
  connection.sha=result.content.sha;connection.digest=digest;connection.last=Date.now();saveConnection();retryDelay=1500;
  backupStatus('最終保存 '+new Date(connection.last).toLocaleString('ja-JP'));
  if(raw!==snapshot())scheduleBackup();
}
async function withBackup(fn){
  if(backupBusy)return;
  backupBusy=true;
  try{await fn()}catch(e){backupStatus(e.message||'保存に失敗しました。端末内に記録が残っています。');
    if(e instanceof TypeError && connection){retryDelay=Math.min(60000,retryDelay*2);scheduleBackup(retryDelay)}
  }finally{backupBusy=false}
}
function scheduleBackup(delay=1500){if(!connection||connection.needsRestore)return;clearTimeout(retryTimer);retryTimer=setTimeout(()=>{if(backupBusy)scheduleBackup();else withBackup(pushBackup)},delay)}
window.addEventListener('online',()=>scheduleBackup());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleBackup()});
scheduleBackup();


