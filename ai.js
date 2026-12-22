/* AI 현장 사진대지 — 화면
   흐름: 현장·점검월·공종 고르기 → 사진 촬영/앨범 → (이 기기에서 1600px로 줄여 암호화 저장) → AI 초안 → 직원이 고치고 [확인] → 체크리스트 집계 → 엑셀
   저장: AI/설정.enc, AI/사진대지/<id>.enc (모두 sec.js로 AES-256 암호화, 이 기기에만)
   지키는 규칙
     1 AI 글은 초안. 직원이 [확인]하기 전에는 체크리스트·엑셀(확정 자료)에 넣지 않음
     2 AI 원본(p.ai)은 직원이 글을 고쳐도 그대로. [다시 쓰기]일 때만 새 결과로 바뀜
     6 AI가 다른 공종으로 보면 자동으로 옮기지 않고 [옮기기] 버튼만 보여줌
     7 AI가 실패해도 사진은 남김. 자동으로 다시 부르지 않음
     8 모든 글은 textContent로만 (HTML로 해석되지 않음)
     9 첫 사용 때 외부 AI 전송 안내·동의. 자료는 이 기기 비밀번호를 아는 사람만 열 수 있음 */
(function(){
'use strict';
window.SIAiInit=function(X){
const {h,icon,sel,armed,setStatus,download,Sec,S,processImage,pimg,delPhoto,viewPhoto,guard,P,rid,TODAY}=X;
const C=window.SIAiCore;const {TRADES,ST,RES}=C;
const A={cfg:null,sheets:{},cur:{site:'',month:TODAY.slice(0,7),trade:'기계'},tab:'photos',busy:new Set(),q:Promise.resolve(),timers:new Map(),undo:null};
const PATH={cfg:'AI/설정',sheet:id=>`AI/사진대지/${id}`};
const RID=/^\d{8}-[0-9a-z]{6,20}$/,IID=/^[0-9a-z]{1,24}$/,YM=/^\d{4}-(0[1-9]|1[0-2])$/,DATE=/^\d{4}-\d{2}-\d{2}$/;
const s=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const nowIso=()=>new Date().toISOString();
const fmt=x=>{const d=new Date(x);if(isNaN(d))return'';const p=n=>String(n).padStart(2,'0');return`${d.getMonth()+1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;};

/* ---------- 설정 ---------- */
function defCfg(){const items={};for(const t of TRADES){const d=C.DEFAULT_ITEMS[t];items[t]={title:d.title,items:d.items.map(x=>({id:x.id,name:x.name,off:false}))};}
  return{consent:'',server:'',code:'',name:'',items,texts:JSON.parse(JSON.stringify(C.DEFAULT_TEXTS))};}
function cleanCfg(o){const d=defCfg();if(!o||typeof o!=='object')return d;
  const c={consent:s(o.consent,40),server:/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(o.server||'')?o.server:'',code:s(o.code,200),name:s(o.name,30),items:{},texts:d.texts};
  for(const t of TRADES){const g=o.items&&o.items[t];if(!g||!Array.isArray(g.items)){c.items[t]=d.items[t];continue;}
    c.items[t]={title:s(g.title,60)||d.items[t].title,items:g.items.filter(x=>x&&IID.test(x.id||'')).slice(0,80).map(x=>({id:x.id,name:s(x.name,80),off:!!x.off}))};}
  const T=o.texts&&typeof o.texts==='object'?o.texts:{};
  for(const k of ['site','policy','goal','task','detail','target','owner','basis'])if(typeof T[k]==='string')c.texts[k]=T[k].slice(0,300);
  if(T.dept&&typeof T.dept==='object')for(const t of TRADES)if(typeof T.dept[t]==='string')c.texts.dept[t]=T.dept[t].slice(0,40);
  if(Array.isArray(T.roles))c.texts.roles=[0,1,2,3].map(i=>s(T.roles[i],12)||d.texts.roles[i]);
  return c;}
const saveCfg=()=>guard(()=>Sec.writeJSON(PATH.cfg,A.cfg));
const itemsOf=t=>A.cfg.items[t].items;
const myName=()=>A.cfg.name||S.cfg.inspector||'';

/* ---------- 사진대지 기록 ---------- */
function cleanAiRec(a,ids){if(!a)return null;const r=C.cleanAi(a,ids);if(!r)return null;r.at=s(a.at,40);r.model=s(a.model,60);return r;}
function cleanPhoto(p,ids){if(!p||!RID.test(p.pid||''))return null;
  return{pid:p.pid,no:Number.isInteger(p.no)&&p.no>0?p.no:0,shot:DATE.test(p.shot||'')?p.shot:'',shotSrc:p.shotSrc==='exif'?'exif':'file',by:s(p.by,30),added:s(p.added,40),
    text:s(p.text,200),place:s(p.place,80),status:ST[p.status]?p.status:null,issue:s(p.issue,800),action:s(p.action,400),item:IID.test(p.item||'')?p.item:'',full:!!p.full,
    ai:cleanAiRec(p.ai,ids),aiErr:s(p.aiErr,200),edited:!!p.edited,conf:p.conf&&p.conf.by?{by:s(p.conf.by,30),at:s(p.conf.at,40)}:null,
    due:DATE.test(p.due||'')?p.due:'',doneAt:DATE.test(p.doneAt||'')?p.doneAt:'',doneBy:s(p.doneBy,30),deleted:p.deleted?s(p.deleted,40):''};}
function cleanSheet(o){if(!o||!RID.test(o.id||'')||!YM.test(o.month||'')||!TRADES.includes(o.trade))return null;
  const ids=new Set(itemsOf(o.trade).map(x=>x.id));
  const sh={id:o.id,site:s(o.site,60),month:o.month,trade:o.trade,seq:Number.isInteger(o.seq)?o.seq:0,photos:[],ck:{},created:s(o.created,40),updated:s(o.updated,40)};
  for(const p of Array.isArray(o.photos)?o.photos.slice(0,500):[]){const c=cleanPhoto(p,ids);if(c)sh.photos.push(c);}
  sh.seq=Math.max(sh.seq,...sh.photos.map(p=>p.no),0);sh.photos.forEach(p=>{if(!p.no)p.no=++sh.seq;});
  if(o.ck&&typeof o.ck==='object')for(const [k,v] of Object.entries(o.ck))if(IID.test(k)&&v&&RES.includes(v.r))sh.ck[k]={r:v.r};
  return sh;}
function saveSheet(sh,now){sh.updated=nowIso();clearTimeout(A.timers.get(sh.id));
  const go=()=>{A.timers.delete(sh.id);return guard(()=>Sec.writeJSON(PATH.sheet(sh.id),sh));};
  if(now)return go();A.timers.set(sh.id,setTimeout(go,500));}
async function flush(){for(const id of [...A.timers.keys()]){const sh=A.sheets[id];if(sh)await saveSheet(sh,true);}}
function sheetFor(site,month,trade,create){
  let sh=Object.values(A.sheets).find(x=>x.site===site&&x.month===month&&x.trade===trade);
  if(!sh&&create){sh={id:TODAY.replace(/-/g,'')+'-'+rid(),site,month,trade,seq:0,photos:[],ck:{},created:nowIso(),updated:nowIso()};A.sheets[sh.id]=sh;}
  return sh||null;}
const curSheet=create=>sheetFor(A.cur.site,A.cur.month,A.cur.trade,create);
const live=sh=>sh?sh.photos.filter(p=>!p.deleted):[];

async function load(){
  A.cfg=cleanCfg(await Sec.readJSON(PATH.cfg));A.sheets={};
  for(const p of await Sec.list('AI/사진대지')){try{const sh=cleanSheet(await Sec.readJSON(p));if(!sh)continue;
      /* 지난번에 '되돌리기' 시간 안에 잠겨 남은 삭제 표시는 여기서 정리 */
      const gone=sh.photos.filter(x=>x.deleted);if(gone.length){for(const g of gone)await delPhoto(g.pid);sh.photos=sh.photos.filter(x=>!x.deleted);await saveSheet(sh,true);}
      A.sheets[sh.id]=sh;}catch(e){console.error(e);}}
  A.cur.site=A.cur.site||S.cfg.site||A.cfg.texts.site;}

/* ---------- 사진 넣기 ---------- */
async function shotDate(file){
  try{const b=new Uint8Array(await file.slice(0,262144).arrayBuffer());const d=C.exifDate(b);if(d)return{shot:d,src:'exif'};}catch(e){}
  const t=new Date(file.lastModified||Date.now());const p=n=>String(n).padStart(2,'0');return{shot:`${t.getFullYear()}-${p(t.getMonth()+1)}-${p(t.getDate())}`,src:'file'};}
function pick(camera){
  if(!A.cur.site.trim()){setStatus('현장명을 먼저 입력하세요.',3000);return;}
  const inp=h('input',{type:'file',accept:'image/*',hidden:true});if(camera)inp.setAttribute('capture','environment');inp.multiple=true;
  inp.onchange=async()=>{const files=[...inp.files];inp.remove();if(!files.length)return;
    const sh=curSheet(true),added=[];
    for(let i=0;i<files.length;i++){setStatus(`사진 저장 중… (${i+1}/${files.length})`);
      try{const sd=await shotDate(files[i]);const pid=await processImage(files[i],'',{stamp:false});
        const p={pid,no:++sh.seq,shot:sd.shot,shotSrc:sd.src,by:myName(),added:nowIso(),text:'',place:'',status:null,issue:'',action:'',item:'',full:false,ai:null,aiErr:'',edited:false,conf:null,due:'',doneAt:'',doneBy:'',deleted:''};
        sh.photos.push(p);added.push(p);}
      catch(e){setStatus(e.message,5000);}}
    await saveSheet(sh,true);setStatus(added.length?`사진 ${added.length}장을 저장했습니다.`:'',2500);render();
    if(added.length)askAi(sh,added,false);};
  document.body.append(inp);inp.click();}

/* ---------- AI 분석 ---------- */
function blobB64(b){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]||'');r.onerror=()=>rej(r.error);r.readAsDataURL(b);});}
async function callAi(trade,pid){
  const blob=await Sec.readBlob(P.photo(pid),'image/jpeg');if(!blob)throw new Error('사진 파일을 찾지 못했습니다.');
  const items=itemsOf(trade).filter(x=>!x.off&&x.name.trim()).map(x=>({id:x.id,name:x.name.trim()}));
  const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),150000);
  let r;try{r=await fetch((A.cfg.server||'')+'/api/analyze',{method:'POST',signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+A.cfg.code},body:JSON.stringify({trade,items,image:await blobB64(blob)})});}
  catch(e){throw new Error(e.name==='AbortError'?'AI 응답이 너무 늦습니다.':'AI 서버에 연결하지 못했습니다.');}
  finally{clearTimeout(tm);}
  let j=null;try{j=await r.json();}catch(e){}
  if(!r.ok||!j||!j.ok)throw new Error((j&&typeof j.error==='string'?j.error:`AI 서버 오류(${r.status})`).slice(0,200));
  const res=C.cleanAi(j.result,new Set(items.map(x=>x.id)));if(!res)throw new Error('AI 응답 모양이 올바르지 않습니다.');   // 규칙 5 (브라우저에서도 다시 검사)
  return{...res,at:s(j.at,40)||nowIso(),model:s(j.model,60)};}
function analyze(sh,p,rewrite){
  if(A.busy.has(p.pid))return A.q;A.busy.add(p.pid);p.aiErr='';updateCard(p);
  A.q=A.q.then(async()=>{
    try{const ai=await callAi(sh.trade,p.pid);
      p.ai=ai;                                        // 규칙 2: AI 원본은 여기서만 바뀜 (처음 분석 · 다시 쓰기)
      if(rewrite||!p.edited){Object.assign(p,{text:ai.text,status:ai.status,issue:ai.issue,action:ai.action,place:ai.place,item:ai.item,full:ai.full,edited:false,conf:null});}
    }catch(e){p.aiErr=e.message||'AI 분석에 실패했습니다.';}   // 규칙 7: 사진은 그대로, 자동 재시도 없음
    finally{A.busy.delete(p.pid);saveSheet(sh);X.menu();if(A.sheets[sh.id]&&sh.photos.includes(p))updateCard(p,true);}});
  return A.q;}
function askAi(sh,list,rewrite){
  if(!A.cfg.consent){consent(ok=>{if(ok)askAi(sh,list,rewrite);});return;}
  if(!A.cfg.code){setStatus('AI 설정에서 팀 접속 코드를 넣으면 AI가 글을 씁니다. 지금은 직접 입력하세요.',6000);return;}
  for(const p of list)analyze(sh,p,rewrite);}

/* ---------- 대화상자 ---------- */
function dlg(title,body,buttons){const d=h('dialog',{class:'aidlg'},h('form',{class:'dlg',method:'dialog'},h('h3',{text:title}),...body,h('div',{class:'flex',style:'justify-content:flex-end'},...buttons)));
  document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return d;}
function consent(cb){let ok=false;
  const d=dlg('사진이 외부 AI로 전송됩니다',[
    h('p',{text:'AI가 글을 쓰려면 사진 1장씩을 외부 AI 서비스(Anthropic사의 Claude)로 보냅니다.'}),
    h('ul',{},h('li',{text:'중계 서버는 사진과 결과를 저장하지 않습니다. Anthropic은 정책에 따라 최대 30일 보관할 수 있습니다.'}),
      h('li',{text:'사람 얼굴이나 개인정보(이름표·차량번호 등)가 크게 나온 사진은 피해 주세요.'}),
      h('li',{text:'사진과 기록은 이 기기에만 암호화되어 저장되고, 이 기기의 비밀번호를 아는 사람(현장 담당자)만 볼 수 있습니다.'}),
      h('li',{text:'AI 글은 초안입니다. 담당자가 확인한 것만 체크리스트·엑셀에 들어갑니다.'}))],
    [h('button',{value:'no',text:'AI 없이 직접 입력'}),h('button',{class:'primary',value:'yes',text:'동의하고 AI 사용',onclick:()=>{ok=true;}})]);
  d.addEventListener('close',async()=>{if(ok){A.cfg.consent=nowIso();await saveCfg();}cb(ok);});}

/* ---------- 삭제 + 되돌리기 ---------- */
function removePhoto(sh,p){
  if(A.undo)A.undo.commit();
  p.deleted=nowIso();saveSheet(sh,true);render();X.menu();
  const bar=h('div',{class:'undo',role:'status'},h('span',{text:`사진 No.${p.no}을 지웠습니다.`}),h('button',{type:'button',text:'되돌리기',onclick:()=>u.revert()}));
  document.body.append(bar);
  const u={commit:async()=>{clearTimeout(u.t);bar.remove();if(A.undo===u)A.undo=null;if(!p.deleted)return;sh.photos=sh.photos.filter(x=>x!==p);await delPhoto(p.pid);await saveSheet(sh,true);},
    revert:()=>{clearTimeout(u.t);bar.remove();if(A.undo===u)A.undo=null;p.deleted='';saveSheet(sh,true);render();X.menu();setStatus(`사진 No.${p.no}을 되살렸습니다.`,2500);}};
  u.t=setTimeout(u.commit,10000);A.undo=u;}

/* ---------- 공종 옮기기 (규칙 6: 버튼을 눌렀을 때만) ---------- */
function moveTo(sh,p,trade){
  const to=sheetFor(sh.site,sh.month,trade,true);
  sh.photos=sh.photos.filter(x=>x!==p);
  Object.assign(p,{no:++to.seq,item:'',full:false,conf:null});to.photos.push(p);
  saveSheet(sh,true);saveSheet(to,true);A.cur.trade=trade;render();X.menu();setStatus(`사진을 ${trade} 공종으로 옮겼습니다. 점검항목을 다시 골라 주세요.`,4000);}

/* ---------- 화면 ---------- */
let root=null;const cards=new Map();
function chips(sum){return h('div',{class:'flex aisum'},
  h('span',{class:'chip c-mute',text:`사진 ${sum.photos}`}),sum.unconfirmed?h('span',{class:'chip c-warn',text:`미확인 ${sum.unconfirmed}`}):null,
  sum.bad?h('span',{class:'chip c-bad',text:`지적 ${sum.bad}`}):null,sum.chk?h('span',{class:'chip c-info',text:`확인 필요 ${sum.chk}`}):null,
  h('span',{class:'chip '+(sum.unchecked?'c-warn':'c-ok'),text:`미점검 항목 ${sum.unchecked}/${sum.items}`}));}
function render(box){if(box)root=box;if(!root)return;cards.clear();const sh=curSheet(false),items=itemsOf(A.cur.trade);
  const sum=sh?C.summary(sh,items):{photos:0,unconfirmed:0,bad:0,chk:0,unchecked:C.sheetItems({photos:[],ck:{}},items).length,items:C.sheetItems({photos:[],ck:{}},items).length,openActs:0};
  const sites=new Set([A.cur.site,S.cfg.site,A.cfg.texts.site,...Object.values(A.sheets).map(x=>x.site)].filter(Boolean));
  const siteIn=h('input',{id:'aiSite',list:'aiSites',value:A.cur.site,maxLength:60,placeholder:'현장명',onchange:e=>{A.cur.site=e.target.value.trim();render();}});
  const monthIn=h('input',{id:'aiMonth',type:'month',value:A.cur.month,onchange:e=>{if(YM.test(e.target.value)){A.cur.month=e.target.value;render();}}});
  const tradeSeg=h('div',{class:'seg',role:'group','aria-label':'공종'},...TRADES.map(t=>{const x=sheetFor(A.cur.site,A.cur.month,t,false);const n=x?live(x).filter(p=>!p.conf).length:0;
    return h('button',{type:'button','aria-pressed':String(A.cur.trade===t),onclick:()=>{A.cur.trade=t;render();}},t,n?h('span',{class:'badge2',title:'미확인',text:n}):null);}));
  const head=h('div',{class:'card aihead'},
    h('div',{class:'aigrid'},h('label',{},h('span',{class:'lb',text:'현장'}),siteIn,h('datalist',{id:'aiSites'},...[...sites].map(x=>h('option',{value:x})))),
      h('label',{},h('span',{class:'lb',text:'점검월'}),monthIn)),
    h('div',{},h('span',{class:'lb',text:'공종'}),tradeSeg),
    h('div',{class:'flex'},h('button',{type:'button',class:'primary cam',onclick:()=>pick(true)},icon('i-camera'),' 촬영'),
      h('button',{type:'button',class:'cam',onclick:()=>pick(false)},icon('i-image'),' 앨범(여러 장)'),
      h('span',{class:'sp'}),h('button',{type:'button',onclick:settings},'AI 설정')),
    h('p',{class:'ainote',text:'📷 사진은 AI 분석을 위해 외부 AI(Anthropic Claude)로 전송됩니다. 사진과 기록은 이 기기에만 암호화되어 남습니다.'+(A.cfg.code?'':' · AI 설정에서 팀 접속 코드를 넣어야 AI가 글을 씁니다.')}),
    chips(sum));
  const tabs=h('div',{class:'tabs aitabs',role:'tablist'},...[['photos',`사진 ${sum.photos}`],['check','체크리스트'],['acts',`조치 ${sum.openActs||''}`.trim()]].map(([k,l])=>
    h('button',{type:'button',role:'tab','aria-selected':String(A.tab===k),onclick:()=>{A.tab=k;render();}},l)));
  const body=h('div',{class:'aibody'});
  if(A.tab==='photos'){const ps=live(sh).slice().sort((a,b)=>b.no-a.no);
    if(!ps.length)body.append(h('div',{class:'empty',text:'아직 사진이 없습니다. [촬영] 또는 [앨범]으로 사진을 넣으세요.'}));
    for(const p of ps)body.append(card(sh,p));}
  else if(A.tab==='check')body.append(checkView(sh,items));
  else body.append(actView(sh));
  root.replaceChildren(head,tabs,body);}

const LBL={ok:'양호',bad:'지적',chk:'확인 필요'};
function badge(p){
  if(A.busy.has(p.pid))return h('span',{class:'chip c-info',text:'AI 분석 중…'});
  if(p.conf)return h('span',{class:'chip c-ok',text:`확인됨 · ${p.conf.by} · ${fmt(p.conf.at)}`});
  if(p.aiErr)return h('span',{class:'chip c-bad',title:p.aiErr,text:'AI 실패 — 직접 입력 또는 다시 쓰기'});
  if(p.ai)return h('span',{class:'chip c-warn',text:p.edited?'수정함 — 확인 전':'AI 초안 — 확인 전'});
  return h('span',{class:'chip c-mute',text:'직접 입력 — 확인 전'});}
function updateCard(p,full){const c=cards.get(p.pid);if(!c)return;
  if(full){const sh=Object.values(A.sheets).find(x=>x.photos.includes(p));if(sh){const n=card(sh,p);c.el.replaceWith(n);}return;}
  c.badge.replaceChildren(badge(p));c.el.classList.toggle('ok',!!p.conf);c.err.textContent=p.aiErr||'';c.err.hidden=!p.aiErr;}
function card(sh,p){
  const items=itemsOf(sh.trade),st=h('span');const err=h('p',{class:'aierr',role:'alert',hidden:!p.aiErr,text:p.aiErr||''});
  const el=h('div',{class:'ci aicard'+(p.conf?' ok':'')+(p.status==='bad'?' bad':'')});
  cards.set(p.pid,{el,badge:st,err});st.append(badge(p));
  const touch=()=>{p.edited=true;if(p.conf){p.conf=null;}saveSheet(sh);updateCard(p);X.menu();};
  const field=(label,key,max,area)=>{const i=h(area?'textarea':'input',{value:p[key]||'',maxLength:max,rows:area?2:null,oninput:e=>{p[key]=e.target.value;touch();}});return h('label',{class:'af'},h('span',{class:'lb',text:label}),i);};
  const seg=h('div',{class:'seg'},...['ok','bad','chk'].map(k=>h('button',{type:'button','aria-pressed':String(p.status===k),class:'st-'+k,onclick:()=>{p.status=k;touch();el.classList.toggle('bad',k==='bad');seg.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('st-'+k))));issueBox.hidden=k==='ok';}},LBL[k])));
  const issueBox=h('div',{class:'aiissue',hidden:p.status==='ok'},field('지적·확인 내용','issue',800,true),field('조치사항','action',400));
  const opts=[['','(점검항목 없음)'],...items.filter(x=>!x.off||x.id===p.item).map(x=>[x.id,x.name])];
  const itemSel=sel(opts,p.item,v=>{p.item=v;if(!v)p.full=false;fullCk.disabled=!v;fullCk.checked=p.full;touch();});
  const fullCk=h('input',{type:'checkbox',checked:p.full,disabled:!p.item,onchange:e=>{p.full=e.target.checked;touch();}});
  const shotIn=h('input',{type:'date',value:p.shot,onchange:e=>{if(DATE.test(e.target.value)){p.shot=e.target.value;p.shotSrc='file';touch();}}});
  const move=p.ai&&p.ai.trade&&p.ai.trade!==sh.trade?h('div',{class:'aimove'},h('span',{text:`AI는 이 사진을 '${p.ai.trade}' 공종으로 봤습니다.`}),h('button',{type:'button',onclick:()=>moveTo(sh,p,p.ai.trade)},`${p.ai.trade}(으)로 옮기기`)):null;
  const confirmBtn=h('button',{type:'button',class:'primary',onclick:()=>{
    if(!p.status){setStatus('판정(양호/지적/확인 필요)을 먼저 고르세요.',3000);return;}
    if(!p.text.trim()){setStatus('내용을 입력하세요.',3000);return;}
    if(!myName()){setStatus('AI 설정에서 "내 이름(확인자)"을 먼저 넣으세요.',4000);settings();return;}
    p.conf={by:myName(),at:nowIso()};saveSheet(sh);updateCard(p);X.menu();}},'확인');
  const rewrite=armed(h('button',{type:'button'},'다시 쓰기'),'다시 쓰기',p.edited||p.conf?'한 번 더: 고친 글이 AI 새 글로 바뀝니다':'한 번 더 누르면 AI가 다시 씁니다',()=>askAi(sh,[p],true));
  const del=h('button',{type:'button',class:'danger',onclick:()=>removePhoto(sh,p)},'삭제');
  const orig=p.ai?h('details',{class:'aiorig'},h('summary',{text:`AI 원본 보기 (${fmt(p.ai.at)} · ${p.ai.model})`}),
    h('dl',{},...[['판정',ST[p.ai.status]],['내용',p.ai.text],['지적·확인',p.ai.issue],['조치 의견',p.ai.action],['위치',p.ai.place],['점검항목',(items.find(x=>x.id===p.ai.item)||{}).name||''],['공종',p.ai.trade]]
      .filter(x=>x[1]).flatMap(([k,v])=>[h('dt',{text:k}),h('dd',{text:v})]))):null;
  el.append(
    h('div',{class:'aiimg'},h('button',{type:'button',class:'img',title:'크게 보기',onclick:()=>viewPhoto(p.pid,`No.${p.no} ${p.text}`)},pimg(p.pid)),h('b',{class:'no',text:'No.'+p.no})),
    h('div',{class:'aiform'},st,err,move,field('내용','text',200),seg,issueBox,
      h('div',{class:'aigrid'},field('위치','place',80),h('label',{class:'af'},h('span',{class:'lb',text:'촬영일'+(p.shotSrc==='exif'?' (사진 정보)':' (파일 날짜)')}),shotIn)),
      h('label',{class:'af'},h('span',{class:'lb',text:'점검항목'}),itemSel),
      h('label',{class:'ck'},fullCk,'이 사진으로 그 항목 전체를 확인할 수 있음'),
      orig,h('div',{class:'flex'},confirmBtn,rewrite,h('span',{class:'sp'}),del)));
  return el;}

function checkView(sh,items){
  const box=h('div',{class:'card'});
  box.append(h('p',{class:'hint',text:'확인된 사진만 집계합니다. 지적 사진이 있으면 "지적", 확인 필요가 있으면 "확인 필요", 모두 양호이고 전체 확인 사진이 있으면 "이상무". 사진이 없는 항목은 비워 둡니다. 직접 고른 값이 우선합니다.'}));
  const rows=C.checklist(sh||{photos:[],ck:{}},items);
  const cls={이상무:'c-ok',지적:'c-bad','확인 필요':'c-info'};
  box.append(h('div',{class:'cklist'},...rows.map((r,i)=>h('div',{class:'ckrow'},h('b',{class:'n',text:i+1}),
    h('div',{class:'nm'},h('div',{text:r.name}),h('small',{text:r.nos.length?'사진 '+r.nos.map(n=>'No.'+n).join(', '):'사진 없음'})),
    r.result?h('span',{class:'chip '+cls[r.result],text:r.result+(r.override?' (직접)':'')}):h('span',{class:'chip c-mute',text:'미점검'}),
    sel([['','자동'],...RES.map(x=>[x,x])],r.override,v=>{const x=curSheet(true);if(v)x.ck[r.id]={r:v};else delete x.ck[r.id];saveSheet(x);render();},{'aria-label':r.name+' 결과 직접 고르기'})))));
  return box;}
function actView(sh){
  const box=h('div',{class:'card'});const ps=live(sh).filter(p=>p.conf&&(p.status==='bad'||p.status==='chk')).sort((a,b)=>a.no-b.no);
  if(!ps.length){box.append(h('div',{class:'empty',text:'확인된 지적·확인 필요 사진이 없습니다.'}));return box;}
  for(const p of ps)box.append(h('div',{class:'actrow'+(p.doneAt?' done':'')},
    h('button',{type:'button',class:'img',onclick:()=>viewPhoto(p.pid,`No.${p.no} ${p.text}`)},pimg(p.pid)),
    h('div',{class:'grow'},h('div',{},h('b',{text:`No.${p.no} `}),h('span',{class:'chip '+(p.status==='bad'?'c-bad':'c-info'),text:ST[p.status]}),' ',h('span',{text:p.issue||p.text})),
      h('small',{text:'조치: '+(p.action||'-')}),
      h('div',{class:'flex'},h('label',{class:'af inl'},h('span',{class:'lb',text:'조치예정일'}),h('input',{type:'date',value:p.due,onchange:e=>{p.due=DATE.test(e.target.value)?e.target.value:'';saveSheet(sh);}})),
        p.doneAt?h('span',{class:'chip c-ok',text:`조치 완료 ${p.doneAt}${p.doneBy?' · '+p.doneBy:''}`}):null,
        p.doneAt?h('button',{type:'button',onclick:()=>{p.doneAt='';p.doneBy='';saveSheet(sh);render();}},'완료 취소')
          :h('button',{type:'button',class:'primary',onclick:()=>{if(!myName()){setStatus('AI 설정에서 "내 이름"을 먼저 넣으세요.',4000);return;}p.doneAt=TODAY;p.doneBy=myName();saveSheet(sh);render();}},'조치 완료')))));
  return box;}

/* ---------- 설정 화면 (서버·이름·문구·점검항목) ---------- */
function settings(){
  const c=A.cfg;let tr=A.cur.trade;const msg=h('p',{class:'hint',role:'status'});
  const srv=h('input',{value:c.server,placeholder:'비우면 이 화면과 같은 주소',maxLength:120});
  const code=h('input',{type:'password',value:c.code,maxLength:200,autocomplete:'off'});
  const name=h('input',{value:c.name||S.cfg.inspector||'',maxLength:30});
  const T=c.texts;const tx={};const tf=(k,l)=>{tx[k]=h('input',{value:T[k]||'',maxLength:300});return h('label',{class:'af'},h('span',{class:'lb',text:l}),tx[k]);};
  const dept=h('input',{value:T.dept[tr]||'',maxLength:40});
  const list=h('div',{class:'itlist'});const titleIn=h('input',{maxLength:60});
  const draft=JSON.parse(JSON.stringify(c.items));
  const drawItems=()=>{titleIn.value=draft[tr].title;dept.value=T.dept[tr]||'';list.replaceChildren(...draft[tr].items.map((it,i)=>h('div',{class:'itrow'+(it.off?' off':'')},
    h('input',{value:it.name,maxLength:80,'aria-label':`점검항목 ${i+1}`,oninput:e=>{it.name=e.target.value;}}),
    h('button',{type:'button',title:it.off?'다시 쓰기':'쓰지 않기 (연결된 사진이 있으면 그대로 남음)',onclick:()=>{it.off=!it.off;drawItems();}},it.off?'켜기':'끄기'))));};
  const trSel=sel(TRADES,tr,v=>{draft[tr].title=titleIn.value;T.dept[tr]=dept.value.trim();tr=v;drawItems();});
  drawItems();
  const ping=h('button',{type:'button',onclick:async()=>{msg.textContent='연결 확인 중…';
    const base=srv.value.trim().replace(/\/+$/,'');if(base&&!/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(base)){msg.textContent='서버 주소는 https://주소 모양이어야 합니다.';return;}
    try{const r=await fetch(base+'/api/ping',{method:'POST',credentials:'omit',headers:{'Authorization':'Bearer '+code.value.trim()}});const j=await r.json().catch(()=>null);
      msg.textContent=r.ok&&j&&j.ok?`연결됨 (모델 ${String(j.model||'').slice(0,40)})`:(j&&typeof j.error==='string'?j.error.slice(0,120):`연결 실패 (${r.status})`);}
    catch(e){msg.textContent='서버에 연결하지 못했습니다.';}}},'연결 확인');
  const d=dlg('AI 설정',[
    h('fieldset',{},h('legend',{text:'AI 서버'}),h('label',{class:'af'},h('span',{class:'lb',text:'서버 주소'}),srv),h('label',{class:'af'},h('span',{class:'lb',text:'팀 접속 코드'}),code),h('div',{class:'flex'},ping),msg),
    h('label',{class:'af'},h('span',{class:'lb',text:'내 이름 (작성자·확인자로 기록)'}),name),
    h('details',{},h('summary',{text:'엑셀 실적표 문구'}),tf('site','기본 현장명'),tf('policy','현장안전보건방침'),tf('goal','안전보건목표'),tf('task','추진과제'),tf('detail','세부항목'),tf('target','목표'),tf('owner','담당'),tf('basis','실시기준')),
    h('fieldset',{},h('legend',{text:'점검항목'}),h('label',{class:'af'},h('span',{class:'lb',text:'공종'}),trSel),h('label',{class:'af'},h('span',{class:'lb',text:'점검 제목'}),titleIn),h('label',{class:'af'},h('span',{class:'lb',text:'부서'}),dept),list,
      h('button',{type:'button',onclick:()=>{draft[tr].items.push({id:'x'+rid(),name:'',off:false});drawItems();list.lastChild.querySelector('input').focus();}},'+ 항목 추가'),
      c.consent?h('p',{class:'hint',text:`외부 AI 전송 동의: ${fmt(c.consent)}`}):null)],
    [h('button',{value:'cancel',text:'닫기'}),h('button',{class:'primary',value:'save',text:'저장',onclick:async e=>{e.preventDefault();
      const base=srv.value.trim().replace(/\/+$/,'');if(base&&!/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(base)){msg.textContent='서버 주소는 https://주소 모양이어야 합니다.';return;}
      draft[tr].title=titleIn.value.trim()||draft[tr].title;T.dept[tr]=dept.value.trim();
      for(const t of TRADES)draft[t].items=draft[t].items.filter(x=>x.name.trim()||x.off).map(x=>({id:x.id,name:x.name.trim(),off:x.off}));
      for(const k of Object.keys(tx))T[k]=tx[k].value.trim();
      Object.assign(c,{server:base,code:code.value.trim(),name:name.value.trim(),items:draft});
      if(await saveCfg()){d.close();render();setStatus('AI 설정을 저장했습니다.',2500);}}})]);}

/* ---------- 엑셀 ---------- */
async function exportXlsx(){
  await flush();const sh=curSheet(false),items=itemsOf(A.cur.trade);
  if(!sh||!live(sh).length){setStatus('이 현장·월·공종에 사진이 없습니다.',3000);return;}
  const sum=C.summary(sh,items);
  const d=dlg('엑셀로 저장',[
    h('p',{text:`${sh.site} · ${sh.trade} · ${sh.month}`}),
    h('ul',{},h('li',{class:sum.unconfirmed?'warn':'',text:`미확인 사진 ${sum.unconfirmed}장`+(sum.unconfirmed?' — 확인 전 사진은 사진대지·체크리스트·조치표에서 빠지고, AI 판별 결과 시트에 "미확인"으로 남습니다.':'')}),
      h('li',{class:sum.unchecked?'warn':'',text:`미점검 항목 ${sum.unchecked}개 / ${sum.items}개`+(sum.unchecked?' — 빈칸으로 저장됩니다.':'')}),
      h('li',{text:`확인된 사진 ${sum.photos-sum.unconfirmed}장 · 지적 ${sum.bad} · 확인 필요 ${sum.chk}`}))],
    [h('button',{value:'cancel',text:'취소'}),h('button',{class:'primary',value:'ok',text:sum.unconfirmed||sum.unchecked?'그래도 저장':'저장',onclick:async e=>{e.preventDefault();d.close();await build(sh,items);}})]);}
async function build(sh,items){
  try{setStatus('엑셀 만드는 중…');const img={};
    for(const p of live(sh).filter(C.confirmed)){const b=await Sec.readBlob(P.photo(p.pid),'image/jpeg').catch(()=>null);if(b)img[p.pid]=new Uint8Array(await b.arrayBuffer());}
    const perf=C.monthly(Object.values(A.sheets).map(x=>({...x,photos:live(x)})),sh.site,sh.trade,sh.month);
    const bytes=C.evidenceBook({sheet:sh,items,group:A.cfg.items[sh.trade].title,texts:A.cfg.texts,perf,img});
    const safe=x=>x.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,40);
    download(`AI사진대지_${safe(sh.site)}_${sh.trade}_${sh.month.replace('-','')}.xlsx`,bytes,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    setStatus('엑셀 파일을 저장했습니다.',3000);}
  catch(e){console.error(e);setStatus('엑셀을 만들지 못했습니다: '+e.message,6000);}}

/* ---------- 앱(app.js)과 연결 ---------- */
return Object.freeze({
  load,flush,render,exportXlsx,
  unconfirmed:()=>Object.values(A.sheets).reduce((n,x)=>n+live(x).filter(p=>!p.conf).length,0),
  sheetCount:()=>Object.keys(A.sheets).length,
  photoIds:()=>Object.values(A.sheets).flatMap(x=>x.photos.map(p=>p.pid)),
  backup:()=>({cfg:A.cfg,sheets:Object.values(A.sheets)}),
  /* 백업에서 되살리기: 검사한 뒤 쓰고, 백업에 없는 예전 기록만 지움. 반환값 = 남길 사진 id */
  async restore(ai){if(A.undo)A.undo.commit();const cfg=cleanCfg(ai&&ai.cfg);A.cfg=cfg;
    const shs=(ai&&Array.isArray(ai.sheets)?ai.sheets:[]).map(cleanSheet).filter(Boolean);
    for(const sh of shs)await Sec.writeJSON(PATH.sheet(sh.id),sh);await Sec.writeJSON(PATH.cfg,cfg);
    const keep=new Set(shs.map(x=>PATH.sheet(x.id)));for(const p of await Sec.list('AI/사진대지'))if(!keep.has(p))await Sec.remove(p);
    return shs.flatMap(x=>x.photos.map(p=>p.pid));}
});};
})();
