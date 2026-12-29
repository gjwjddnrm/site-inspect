/* AI 현장 사진대지 — 화면
   흐름: 현장·점검월·공종 고르기 → 사진 촬영/앨범 → (이 기기에서 1600px로 줄여 암호화 저장) → AI 초안 → 직원이 고치고 [확인] → 체크리스트 집계 → 엑셀
   저장: AI/설정.enc, AI/사진대지/<id>.enc (모두 sec.js로 AES-256 암호화, 이 기기에만)
   지키는 규칙
     1 AI 글은 초안. 직원이 [확인]하기 전에는 체크리스트·엑셀(확정 자료)에 넣지 않음
     2 AI 원본(p.ai)은 직원이 글을 고쳐도 그대로. [다시 쓰기]일 때만 새 결과로 바뀜
     6 공종은 담당자가 고름. AI는 공종을 판단하지 않음
     7 AI가 실패해도 사진은 남김. 자동으로 다시 부르지 않음
     8 모든 글은 textContent로만 (HTML로 해석되지 않음)
     9 첫 사용 때 외부 AI 전송 안내·동의. 자료는 이 기기 비밀번호를 아는 사람만 열 수 있음 */
(function(){
'use strict';
window.SIAiInit=function(X){
const {h,icon,sel,armed,setStatus,download,Sec,S,processImage,pimg,delPhoto,viewPhoto,guard,P,rid,TODAY}=X;
const C=window.SIAiCore;const {TRADES,ST,RES}=C;
const A={cfg:null,sheets:{},cur:{site:'',month:TODAY.slice(0,7),trade:'기계'},tab:'photos',busy:new Set(),q:Promise.resolve(),timers:new Map(),undo:null,lastCall:0};
const PATH={cfg:'AI/설정',sheet:id=>`AI/사진대지/${id}`};
const RID=/^\d{8}-[0-9a-z]{6,20}$/,IID=/^[0-9a-z]{1,24}$/,YM=/^\d{4}-(0[1-9]|1[0-2])$/,DATE=/^\d{4}-\d{2}-\d{2}$/;
const s=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const nowIso=()=>new Date().toISOString();
const fmt=x=>{const d=new Date(x);if(isNaN(d))return'';const p=n=>String(n).padStart(2,'0');return`${d.getMonth()+1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;};

/* ---------- 설정 ---------- */
/* 직원마다 쓰는 AI 앱 (질문 글 + 사진 → 답 붙여넣기 방식이라 어느 AI든 가능) */
const AIS={
  Claude:{web:'https://claude.ai/new',tip:'Claude 설정 → 개인정보 보호에서 대화를 모델 학습에 쓰는 설정("Claude 개선 돕기")을 꺼 두세요.'},
  ChatGPT:{web:'https://chatgpt.com/',tip:'ChatGPT 설정 → 데이터 제어에서 "모두를 위한 모델 개선"을 꺼 두세요.'},
  Gemini:{web:'https://gemini.google.com/app',tip:'Gemini의 활동 기록(대화를 저장해 학습·개선에 쓰는 설정)을 꺼 두세요.'},
  기타:{web:'',tip:'쓰는 AI에 대화를 학습에 쓰는 설정이 있으면 꺼 두세요.'}};
const aiLabel=()=>A.cfg.ai==='기타'?(A.cfg.aiName||'내 AI'):A.cfg.ai;
/* 팀 AI 중계 기본 주소 (Cloudflare Worker, Claude 또는 Gemini). 설정의 서버 주소를 비우면 이 주소 */
const DEFAULT_SERVER='https://site-inspect-ai.gjwjddrm.workers.dev';
const ON_PAGES=/\.github\.io$/.test(location.hostname);   // 회사 PC 서버에서 열면 비운 주소 = 같은 주소
const srvBase=()=>A.cfg.server||(ON_PAGES?DEFAULT_SERVER:'');
const PROVIDERS={'Google Gemini':{name:'Google Gemini',keep:'무료 사용분은 Google이 사진과 글을 서비스 개선(AI 학습)에 쓰고, 사람이 검토할 수 있습니다.'},
  'Anthropic Claude':{name:'Anthropic사의 Claude',keep:'Anthropic은 정책에 따라 최대 30일 보관할 수 있고, 학습에는 쓰지 않습니다.'}};
const prov=()=>PROVIDERS[A.cfg.provider]||PROVIDERS['Google Gemini'];
const modeKey=()=>A.cfg.mode==='server'?'server:'+(A.cfg.provider||'Google Gemini'):'app:'+aiLabel();
function defCfg(){const items={};for(const t of TRADES){const d=C.DEFAULT_ITEMS[t];items[t]={title:d.title,items:d.items.map(x=>({id:x.id,name:x.name,off:false}))};}
  return{mode:ON_PAGES?'server':'app',ai:'Claude',aiName:'',consent:'',consentMode:'',server:'',code:'',name:'',items,texts:JSON.parse(JSON.stringify(C.DEFAULT_TEXTS))};}
function cleanCfg(o){const d=defCfg();if(!o||typeof o!=='object')return d;
  const c={mode:o.mode==='server'?'server':'app',ai:AIS[o.ai]?o.ai:'Claude',aiName:s(o.aiName,20),consent:s(o.consent,40),consentMode:s(o.consentMode,60),server:/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(o.server||'')?o.server:'',provider:PROVIDERS[o.provider]?o.provider:'',code:s(o.code,200),name:s(o.name,30),items:{},texts:defCfg().texts};
  for(const t of TRADES){const g=o.items&&o.items[t];if(!g||!Array.isArray(g.items)){c.items[t]=d.items[t];continue;}
    c.items[t]={title:s(g.title,60)||d.items[t].title,items:g.items.filter(x=>x&&IID.test(x.id||'')).slice(0,80).map(x=>({id:x.id,name:s(x.name,80),off:!!x.off}))};}
  const T=o.texts&&typeof o.texts==='object'?o.texts:{};
  for(const k of ['site','policy','goal','task','detail','target','owner','basis','goalNo','taskNo','detailNo'])if(typeof T[k]==='string')c.texts[k]=T[k].slice(0,300);
  /* 예전 기본 문구를 그대로 쓰던 기기는 새 회사 양식 문구로 (직접 고친 글은 그대로 둠) */
  const OLD={site:'을지로3-10 오피스',goal:'스마트한 안전문화 정착',basis:'-  AI 활용한 현장 화재 관련 지적사항 판별 및 교육\n전파 (1회/월)'};
  for(const k in OLD)if(c.texts[k]===OLD[k])c.texts[k]=d.texts[k];
  if(c.texts.basis==='월 1회 이상 현장 사진을 AI로 판별하고, 지적사항을 조치한 뒤 결과를 교육함')c.texts.basis=d.texts.basis;   // 예전 기본 문구 → 회사 양식 문구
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
  const sh={id:o.id,site:s(o.site,60),month:o.month,trade:o.trade,seq:Number.isInteger(o.seq)?o.seq:0,photos:[],ck:{},created:s(o.created,40),updated:s(o.updated,40),arch:s(o.arch,40),purged:!!o.purged};
  for(const p of Array.isArray(o.photos)?o.photos.slice(0,500):[]){const c=cleanPhoto(p,ids);if(c)sh.photos.push(c);}
  sh.seq=Math.max(sh.seq,...sh.photos.map(p=>p.no),0);sh.photos.forEach(p=>{if(!p.no)p.no=++sh.seq;});
  if(o.ck&&typeof o.ck==='object')for(const [k,v] of Object.entries(o.ck))if(IID.test(k)&&v&&RES.includes(v.r))sh.ck[k]={r:v.r};
  return sh;}
function saveSheet(sh,now){sh.updated=nowIso();clearTimeout(A.timers.get(sh.id));
  const go=()=>{A.timers.delete(sh.id);return guard(()=>Sec.writeJSON(PATH.sheet(sh.id),sh));};
  if(now)return go();A.timers.set(sh.id,setTimeout(go,500));}
async function flush(){for(const id of [...A.timers.keys()]){const sh=A.sheets[id];if(sh)await saveSheet(sh,true);}}
function sheetFor(site,month,trade,create){
  let sh=Object.values(A.sheets).find(x=>!x.arch&&C.sameSite(x.site,site)&&x.month===month&&x.trade===trade);
  if(!sh&&create){sh={id:TODAY.replace(/-/g,'')+'-'+rid(),site,month,trade,seq:0,photos:[],ck:{},created:nowIso(),updated:nowIso(),arch:'',purged:false};A.sheets[sh.id]=sh;}
  return sh||null;}
const curSheet=create=>A.force&&!create?A.force:sheetFor(A.cur.site,A.cur.month,A.cur.trade,create);
const live=sh=>sh?sh.photos.filter(p=>!p.deleted):[];

/* ---------- 지난 기록 (엑셀 저장 뒤 비운 것) ----------
   엑셀을 저장하면 작성 화면을 비우고 '지난 기록'으로 옮김. 파일이 잘못됐을 때 다시 꺼낼 수 있게 사진은 30일 뒤에 지움.
   글·확인 기록은 월별 실적 계산에 필요해서 남김 */
const KEEP_DAYS=30;
async function purge(sh){for(const p of sh.photos)await delPhoto(p.pid);sh.purged=true;await saveSheet(sh,true);}
async function archive(sh){if(A.undo)await A.undo.commit();sh.arch=nowIso();await saveSheet(sh,true);A.tab='photos';render();X.menu();window.scrollTo(0,0);}
async function reopen(sh){
  const cur=sheetFor(sh.site,sh.month,sh.trade,false);
  if(cur&&live(cur).length){setStatus(`${sh.site} · ${sh.month} · ${sh.trade}에 작성 중인 사진이 있습니다. 먼저 엑셀로 저장하거나 지운 뒤 다시 여세요.`,6000);return;}
  if(cur){clearTimeout(A.timers.get(cur.id));A.timers.delete(cur.id);delete A.sheets[cur.id];await guard(()=>Sec.remove(PATH.sheet(cur.id)));}
  sh.arch='';await saveSheet(sh,true);Object.assign(A.cur,{site:sh.site,month:sh.month,trade:sh.trade});A.tab='photos';render();X.menu();window.scrollTo(0,0);setStatus('다시 열었습니다. 고친 뒤 엑셀을 다시 저장하세요.',4000);}
function pastView(){const box=h('div',{class:'card'});const list=Object.values(A.sheets).filter(x=>x.arch).sort((a,b)=>b.arch.localeCompare(a.arch));
  box.append(h('p',{class:'hint',text:`엑셀로 저장한 기록입니다. 사진은 저장하고 ${KEEP_DAYS}일 뒤 자동으로 지워지고, 월별 실적 계산에 필요한 글만 남습니다.`}));
  for(const x of list){const ps=live(x),open=ps.filter(p=>(p.status==='bad'||p.status==='chk')&&!p.doneAt).length,d=new Date(new Date(x.arch).getTime()+KEEP_DAYS*864e5);
    box.append(h('div',{class:'pastrow'},h('b',{text:`${x.month.replace('-','년 ')}월 · ${x.trade} · 사진 ${ps.length}장`}),
      h('small',{text:`${x.site} · 저장 ${fmt(x.arch)} · ${x.purged?'사진 지워짐':`사진은 ${d.getMonth()+1}/${d.getDate()}에 지워짐`}`+(open?` · 조치 안 된 것 ${open}건`:'')}),
      x.purged?null:h('div',{class:'flex'},h('button',{type:'button',onclick:()=>preview(x,itemsOf(x.trade),'xlsx')},'미리보기'),h('button',{type:'button',onclick:()=>build(x,itemsOf(x.trade),'xlsx')},'엑셀'),h('button',{type:'button',onclick:()=>build(x,itemsOf(x.trade),'pdf')},'PDF'),h('button',{type:'button',onclick:()=>reopen(x)},'다시 열기'),h('span',{class:'sp'}),
        armed(h('button',{type:'button',class:'danger'},'사진 지우기'),'사진 지우기','한 번 더 누르면 지움',async()=>{await purge(x);render();setStatus('사진을 지웠습니다.',2500);}))));}
  return box;}

async function load(){
  A.cfg=cleanCfg(await Sec.readJSON(PATH.cfg));A.sheets={};
  for(const p of await Sec.list('AI/사진대지')){try{const sh=cleanSheet(await Sec.readJSON(p));if(!sh)continue;
      /* 지난번에 '되돌리기' 시간 안에 잠겨 남은 삭제 표시는 여기서 정리 */
      const gone=sh.photos.filter(x=>x.deleted);if(gone.length){for(const g of gone)await delPhoto(g.pid);sh.photos=sh.photos.filter(x=>!x.deleted);await saveSheet(sh,true);}
      A.sheets[sh.id]=sh;
      if(sh.arch&&!sh.purged&&Date.now()-new Date(sh.arch)>KEEP_DAYS*864e5)await purge(sh);}catch(e){console.error(e);}}
  if(!A.picked)A.cur.site=S.cfg.site||A.cfg.texts.site;}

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
  let r;try{r=await fetch(srvBase()+'/api/analyze',{method:'POST',signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+A.cfg.code},body:JSON.stringify({trade,items,image:await blobB64(blob)})});}
  catch(e){throw new Error(e.name==='AbortError'?'AI 응답이 너무 늦습니다.':'AI 서버에 연결하지 못했습니다.');}
  finally{clearTimeout(tm);}
  let j=null;try{j=await r.json();}catch(e){}
  if(!r.ok||!j||!j.ok)throw new Error((j&&typeof j.error==='string'?j.error:`AI 서버 오류(${r.status})`).slice(0,400));
  if(PROVIDERS[j.provider]&&j.provider!==A.cfg.provider){A.cfg.provider=j.provider;saveCfg();}
  const res=C.cleanAi(j.result,new Set(items.map(x=>x.id)));if(!res)throw new Error('AI 응답 모양이 올바르지 않습니다.');   // 규칙 5 (브라우저에서도 다시 검사)
  return{...res,at:s(j.at,40)||nowIso(),model:s(j.model,60)};}
/* 판정(양호·지적·확인 필요)을 누르면 AI가 그 판정으로 써 둔 글로 바꿈. 직접 고친 글은 판정별로 기억해 두었다가 되돌아오면 다시 보여 줌 (화면을 닫을 때까지) */
const DRAFT=new WeakMap();
function pickStatus(p,k){
  if(p.status===k)return false;
  const mem=DRAFT.get(p)||{};if(p.status)mem[p.status]={text:p.text,issue:p.issue,action:p.action};DRAFT.set(p,mem);
  p.status=k;const v=mem[k]||(p.ai&&p.ai.alts&&p.ai.alts[k]);
  if(v)Object.assign(p,{text:v.text,issue:v.issue,action:v.action});
  else if(p.ai)setStatus('이 사진은 판정별 글이 없습니다. [다시 쓰기]를 누르면 세 가지 글이 준비됩니다.',4000);
  return true;}
function applyAi(sh,p,ai,rewrite){
  if(rewrite||!p.edited)DRAFT.delete(p);
  p.ai=ai;p.aiErr='';                                // 규칙 2: AI 원본은 여기서만 바뀜 (처음 분석 · 다시 쓰기)
  if(rewrite||!p.edited)Object.assign(p,{text:ai.text,status:ai.status,issue:ai.issue,action:ai.action,place:ai.place,item:ai.item,full:ai.full,edited:false,conf:null});}
const GAP_MS=7000;
function analyze(sh,p,rewrite){
  if(A.busy.has(p.pid))return A.q;A.busy.add(p.pid);p.aiErr='';updateCard(p);
  A.q=A.q.then(async()=>{
    if((A.cfg.provider||'Google Gemini')==='Google Gemini'){const gap=GAP_MS-(Date.now()-A.lastCall);if(gap>0)await new Promise(r=>setTimeout(r,gap));}   // 무료 분당 한도를 넘지 않게 한 장씩 간격
    A.lastCall=Date.now();
    try{applyAi(sh,p,await callAi(sh.trade,p.pid),rewrite);}catch(e){p.aiErr=e.message||'AI 분석에 실패했습니다.';}   // 규칙 7: 사진은 그대로, 자동 재시도 없음
    finally{A.busy.delete(p.pid);saveSheet(sh);X.menu();if(A.sheets[sh.id]&&sh.photos.includes(p))updateCard(p,true);}});
  return A.q;}
/* 중계가 지금 어떤 AI(Claude·Gemini)를 쓰는지 페이지를 연 뒤 한 번 확인 → 동의 문구를 그 AI에 맞춤 */
async function syncProv(){try{const r=await fetch(srvBase()+'/api/ping',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Authorization':'Bearer '+A.cfg.code}});
  const j=await r.json().catch(()=>null);if(j&&j.ok&&PROVIDERS[j.provider]&&j.provider!==A.cfg.provider){A.cfg.provider=j.provider;saveCfg();}}catch(e){}}
function askAi(sh,list,rewrite){
  if(A.cfg.mode==='server'&&!A.provOk){A.provOk=true;syncProv().finally(()=>askAi(sh,list,rewrite));return;}
  if(!A.cfg.consent||A.cfg.consentMode!==modeKey()){consent(ok=>{if(ok)askAi(sh,list,rewrite);});return;}
  if(A.cfg.mode==='app'){appDlg(sh,list,rewrite);return;}
  if(!A.cfg.code){setStatus('AI 설정에서 팀 접속 코드를 넣으면 AI가 글을 씁니다. 지금은 직접 입력하세요.',6000);return;}
  for(const p of list)analyze(sh,p,rewrite);}

/* ---------- 대화상자 ---------- */
function dlg(title,body,buttons){const d=h('dialog',{class:'aidlg'},h('form',{class:'dlg',method:'dialog'},h('h3',{text:title}),...body,h('div',{class:'flex',style:'justify-content:flex-end'},...buttons)));
  document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return d;}
function consent(cb){let ok=false;
  const d=A.cfg.mode==='app'?dlg(`사진을 ${aiLabel()} 앱으로 보냅니다`,[
    h('p',{text:`AI 글을 받으려면 사진을 내 ${aiLabel()}(내 계정)에 직접 올립니다. 이 플랫폼이 사진을 다른 곳으로 보내지는 않습니다.`}),
    h('ul',{},h('li',{text:AIS[A.cfg.ai].tip}),
      h('li',{text:'사람 얼굴이나 개인정보(이름표·차량번호 등)가 크게 나온 사진은 피해 주세요.'}),
      h('li',{text:'사진과 기록은 이 기기에만 암호화되어 저장되고, 이 기기의 비밀번호를 아는 사람(현장 담당자)만 볼 수 있습니다.'}),
      h('li',{text:'AI 글은 초안입니다. 담당자가 확인한 것만 체크리스트·엑셀에 들어갑니다.'}))],
    [h('button',{value:'no',text:'AI 없이 직접 입력'}),h('button',{class:'primary',value:'yes',text:'알겠습니다',onclick:()=>{ok=true;}})])
  :dlg('사진이 외부 AI로 전송됩니다',[
    h('p',{text:`AI가 글을 쓰려면 사진 1장씩을 외부 AI 서비스(${prov().name})로 보냅니다.`}),
    h('ul',{},h('li',{text:'팀 AI 중계는 사진과 결과를 저장하지 않습니다. '+prov().keep}),
      h('li',{text:'사람 얼굴이나 개인정보(이름표·차량번호 등)가 크게 나온 사진은 피해 주세요.'}),
      h('li',{text:'사진과 기록은 이 기기에만 암호화되어 저장되고, 이 기기의 비밀번호를 아는 사람(현장 담당자)만 볼 수 있습니다.'}),
      h('li',{text:'AI 글은 초안입니다. 담당자가 확인한 것만 체크리스트·엑셀에 들어갑니다.'}))],
    [h('button',{value:'no',text:'AI 없이 직접 입력'}),h('button',{class:'primary',value:'yes',text:'동의하고 AI 사용',onclick:()=>{ok=true;}})]);
  d.addEventListener('close',async()=>{if(ok){A.cfg.consent=nowIso();A.cfg.consentMode=modeKey();await saveCfg();}cb(ok);});}

/* ---------- 내 AI 앱으로 글 쓰기 (Claude·ChatGPT·Gemini 등 각자 쓰는 AI, API 키·서버 없음) ----------
   사진(번호 순서) + 질문 글을 휴대폰 공유로 내 AI 앱에 보냄 → AI 답(JSON)을 붙여 넣음 → 검사(규칙 5) 후 AI 원본으로 저장 */
const MAX_BATCH=10;
function appDlg(sh,list,rewrite){
  list=list.filter(p=>sh.photos.includes(p)&&!p.deleted).sort((a,b)=>a.no-b.no);if(!list.length)return;
  const rest=list.length-MAX_BATCH;list=list.slice(0,MAX_BATCH);
  const items=itemsOf(sh.trade).filter(x=>!x.off&&x.name.trim()).map(x=>({id:x.id,name:x.name.trim()}));
  const prompt=C.batchPrompt(sh.trade,items,list.length);
  const msg=h('p',{class:'aierr',role:'alert'});
  const ta=h('textarea',{rows:5,maxLength:60000,placeholder:'AI의 답을 여기에 붙여 넣으세요','aria-label':'AI 답 붙여넣기'});
  const pv=h('details',{},h('summary',{text:'질문 글 보기'}),h('pre',{class:'aiprompt',text:prompt}));
  const files=()=>Promise.all(list.map(async(p,i)=>{const b=await Sec.readBlob(P.photo(p.pid),'image/jpeg');if(!b)throw new Error(`No.${p.no} 사진을 찾지 못했습니다.`);return new File([b],`${i+1}_No${p.no}.jpg`,{type:'image/jpeg'});}));
  const copy=async()=>{try{await navigator.clipboard.writeText(prompt);setStatus('질문 글을 복사했습니다.',2500);return true;}
    catch(e){pv.open=true;msg.textContent='자동 복사가 안 됩니다. "질문 글 보기"의 글을 길게 눌러 복사하세요.';return false;}};
  const mobile=navigator.userAgentData?navigator.userAgentData.mobile:/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const canShare=mobile&&!!(navigator.share&&navigator.canShare);   // PC는 윈도 공유 창 대신 [한 번에 준비]
  const ai=aiLabel(),web=AIS[A.cfg.ai].web;
  const share=h('button',{type:'button',class:'primary',hidden:!canShare,onclick:async()=>{msg.textContent='';
    try{const fs=await files();await copy();
      if(!navigator.canShare({files:fs})){msg.textContent=`이 기기는 사진 공유를 지원하지 않습니다. [사진 저장] 후 ${ai}에 직접 첨부하세요.`;return;}
      await navigator.share({files:fs,text:prompt});}
    catch(e){if(e.name!=='AbortError')msg.textContent='공유하지 못했습니다: '+(e.message||e.name);}}},`${ai} 앱으로 보내기`);
  const save=h('button',{type:'button',onclick:async()=>{try{for(const f of await files())download(f.name,f,'image/jpeg');}catch(e){msg.textContent=e.message;}}},'사진 저장');
  /* PC: 질문 글 복사 + 사진 저장(다운로드 폴더) + AI 웹 새 탭을 한 번에 */
  const prep=h('button',{type:'button',class:'primary',hidden:canShare||!web,onclick:async()=>{msg.textContent='';
    try{const fs=await files();await copy();window.open(web,'_blank','noopener,noreferrer');for(const f of fs)download(f.name,f,'image/jpeg');
      setStatus(`질문 글 복사 · 사진 ${fs.length}장 저장 · ${ai} 열기 완료`,4000);}
    catch(e){msg.textContent=e.message||String(e);}}},`${ai}로 보내기 (한 번에 준비)`);
  const d=dlg(`${ai}로 글 쓰기 — 사진 ${list.length}장`,[
    h('ol',{class:'aisteps'},
      h('li',{text:canShare?`[${ai} 앱으로 보내기] → 공유 목록에서 ${ai} 선택 → 보내기. (질문 글이 안 붙어 있으면 입력칸을 길게 눌러 붙여넣기 — 이미 복사됨)`
        :web?`[${ai}로 보내기]를 누르면 질문 글이 복사되고, 사진이 다운로드 폴더에 저장되고, ${ai}가 새 탭으로 열립니다. ${ai} 입력칸에 사진을 1번부터 끌어다 놓고 Ctrl+V → 보내기.`
        :`[질문 글 복사] + [사진 저장] → ${ai}에 사진을 아래 번호 순서대로 첨부하고 질문 글을 붙여 넣어 보냅니다.`}),
      h('li',{text:`${ai}의 답(JSON)을 전체 복사합니다.`}),
      h('li',{text:'아래 칸에 붙여 넣고 [넣기]를 누릅니다.'})),
    h('div',{class:'aiorder'},...list.map((p,i)=>h('figure',{},pimg(p.pid),h('figcaption',{text:`${i+1}번째 · No.${p.no}`})))),
    rest>0?h('p',{class:'hint',text:`한 번에 ${MAX_BATCH}장까지 보냅니다. 남은 ${rest}장은 넣은 뒤 이어서 보냅니다.`}):null,
    h('div',{class:'flex'},share,prep,h('button',{type:'button',onclick:copy},'질문 글 복사'),save,web?h('a',{class:'btnlink',href:web,target:'_blank',rel:'noopener noreferrer'},`${ai} 웹 열기`):null),pv,ta,msg],
    [h('button',{value:'cancel',text:'나중에'}),h('button',{class:'primary',value:'ok',text:'넣기',onclick:e=>{e.preventDefault();
      try{const res=C.alignResults(C.parsePasted(ta.value),list.length,new Set(items.map(x=>x.id)));const at=nowIso();
        list.forEach((p,i)=>applyAi(sh,p,{...res[i],at,model:`${ai} (직접 붙여넣기)`},rewrite));
        saveSheet(sh,true);d.close();render();X.menu();setStatus(`사진 ${list.length}장에 ${ai} 글을 넣었습니다. 내용을 보고 [확인]을 누르세요.`,5000);
        if(rest>0){const left=live(sh).filter(p=>!p.ai&&!p.conf);if(left.length)setTimeout(()=>appDlg(sh,left,false),300);}}
      catch(err){msg.textContent=err.message;}}})]);}

/* ---------- 삭제 + 되돌리기 ---------- */
function removePhoto(sh,p){
  if(A.undo)A.undo.commit();
  p.deleted=nowIso();saveSheet(sh,true);render();X.menu();
  const bar=h('div',{class:'undo',role:'status'},h('span',{text:`사진 No.${p.no}을 지웠습니다.`}),h('button',{type:'button',text:'되돌리기',onclick:()=>u.revert()}));
  document.body.append(bar);
  const u={commit:async()=>{clearTimeout(u.t);bar.remove();if(A.undo===u)A.undo=null;if(!p.deleted)return;sh.photos=sh.photos.filter(x=>x!==p);await delPhoto(p.pid);await saveSheet(sh,true);},
    revert:()=>{clearTimeout(u.t);bar.remove();if(A.undo===u)A.undo=null;p.deleted='';saveSheet(sh,true);render();X.menu();setStatus(`사진 No.${p.no}을 되살렸습니다.`,2500);}};
  u.t=setTimeout(u.commit,10000);A.undo=u;}

/* ---------- 공종 옮기기 (규칙 6: 담당자가 카드에서 공종을 바꿨을 때만) ---------- */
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
  const siteIn=h('input',{id:'aiSite',list:'aiSites',value:A.cur.site,maxLength:60,placeholder:'현장명',onchange:e=>{A.cur.site=e.target.value.trim();A.picked=true;render();}});
  const monthIn=h('input',{id:'aiMonth',type:'month',value:A.cur.month,onchange:e=>{if(YM.test(e.target.value)){A.cur.month=e.target.value;render();}}});
  const tradeSeg=h('div',{class:'seg',role:'group','aria-label':'공종'},...TRADES.map(t=>{const x=sheetFor(A.cur.site,A.cur.month,t,false);const n=x?live(x).filter(p=>!p.conf).length:0;
    return h('button',{type:'button','aria-pressed':String(A.cur.trade===t),onclick:()=>{A.cur.trade=t;render();}},t,n?h('span',{class:'badge2',title:'미확인',text:n}):null);}));
  const head=h('div',{class:'card aihead'},
    h('div',{class:'aigrid'},h('label',{},h('span',{class:'lb',text:'현장'}),siteIn,h('datalist',{id:'aiSites'},...[...sites].map(x=>h('option',{value:x})))),
      h('label',{},h('span',{class:'lb',text:'점검월'}),monthIn)),
    h('div',{},h('span',{class:'lb',text:'공종'}),tradeSeg),
    h('div',{class:'flex'},h('button',{type:'button',class:'primary cam',onclick:()=>pick(true)},icon('i-camera'),' 촬영'),
      h('button',{type:'button',class:'cam',title:'여러 장을 한 번에 고를 수 있음',onclick:()=>pick(false)},icon('i-image'),' 앨범'),
      A.cfg.mode==='app'?h('button',{type:'button',onclick:()=>{const x=curSheet(false);const l=live(x).filter(p=>!p.ai&&!p.conf);if(!l.length){setStatus('AI 글이 없는 사진이 없습니다.',2500);return;}askAi(x,l,false);}},`${aiLabel()}로 쓰기`):null,
      h('span',{class:'sp'}),h('button',{type:'button',onclick:settings},'AI 설정')),
    h('p',{class:'ainote',text:A.cfg.mode==='app'?`📷 AI 글은 내 ${aiLabel()} 앱에 사진을 보내 받습니다(추가 비용 없음). 사진과 기록은 이 기기에만 암호화되어 남습니다.`
      :`📷 사진은 AI 분석을 위해 외부 AI(${prov().name})로 전송됩니다.`+' 사진과 기록은 이 기기에만 암호화되어 남습니다.'+(A.cfg.code?'':' · AI 설정에서 팀 접속 코드를 넣어야 AI가 글을 씁니다.')}),
    chips(sum));
  const tabs=h('div',{class:'tabs aitabs',role:'tablist'},...[['photos',`사진 ${sum.photos}`],['check','체크리스트'],['acts',`조치 ${sum.openActs||''}`.trim()],...(Object.values(A.sheets).some(x=>x.arch)?[['past','지난 기록']]:[])].map(([k,l])=>
    h('button',{type:'button',role:'tab','aria-selected':String(A.tab===k),onclick:()=>{A.tab=k;render();}},l)));
  const body=h('div',{class:'aibody'});
  if(A.tab==='photos'){const ps=live(sh).slice().sort((a,b)=>b.no-a.no);
    if(!ps.length)body.append(h('div',{class:'empty',text:'아직 사진이 없습니다. [촬영] 또는 [앨범]으로 사진을 넣으세요.'}));
    for(const p of ps)body.append(card(sh,p));}
  else if(A.tab==='check')body.append(checkView(sh,items));
  else if(A.tab==='past')body.append(pastView());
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
  const seg=h('div',{class:'seg'},...['ok','bad','chk'].map(k=>h('button',{type:'button','aria-pressed':String(p.status===k),class:'st-'+k,onclick:()=>{if(!pickStatus(p,k))return;touch();updateCard(p,true);const c=cards.get(p.pid);const b=c&&c.el.querySelector('.st-'+k);if(b)b.focus({preventScroll:true});}},LBL[k])));
  const alt=p.ai&&p.ai.alts,diff=p.ai&&p.status&&p.status!==p.ai.status;
  const note=alt||diff?h('p',{class:'hint',text:diff?`AI 판정은 '${LBL[p.ai.status]}'입니다. 현장과 맞는지 확인하세요.`+(alt&&!p.text?` 사진에서 '${LBL[p.status]}'(으)로 쓸 내용을 찾지 못했으니 직접 입력하세요.`:''):'판정을 누르면 그에 맞는 AI 글로 바뀝니다.'}):null;
  const issueBox=h('div',{class:'aiissue',hidden:p.status==='ok'},field('지적·확인 내용','issue',800,true),field('조치사항','action',400));
  const opts=[['','(점검항목 없음)'],...items.filter(x=>!x.off||x.id===p.item).map(x=>[x.id,x.name])];
  const itemSel=sel(opts,p.item,v=>{p.item=v;if(!v)p.full=false;fullCk.disabled=!v;fullCk.checked=p.full;touch();});
  const fullCk=h('input',{type:'checkbox',checked:p.full,disabled:!p.item,onchange:e=>{p.full=e.target.checked;touch();}});
  const shotIn=h('input',{type:'date',value:p.shot,onchange:e=>{if(DATE.test(e.target.value)){p.shot=e.target.value;p.shotSrc='file';touch();}}});
  const tradeSel=sel(TRADES.map(t=>[t,t]),sh.trade,v=>{if(v!==sh.trade)moveTo(sh,p,v);});
  const confirmBtn=h('button',{type:'button',class:'primary',onclick:()=>{
    if(!p.status){setStatus('판정(양호/지적/확인 필요)을 먼저 고르세요.',3000);return;}
    if(!p.text.trim()){setStatus('내용을 입력하세요.',3000);return;}
    if(!myName()){setStatus('AI 설정에서 "내 이름(확인자)"을 먼저 넣으세요.',4000);settings();return;}
    p.conf={by:myName(),at:nowIso()};saveSheet(sh);updateCard(p);X.menu();
    /* 이 공종의 사진을 모두 확인하면 체크리스트로 */
    const all=live(sh);if(sh===curSheet(false)&&all.every(C.confirmed)){A.tab='check';render();const t=root.querySelector('.aitabs');if(t)t.scrollIntoView({block:'center'});
      setStatus(`사진 ${all.length}장을 모두 확인했습니다. 체크리스트를 확인하세요.`,5000);}}},'확인');
  const rewrite=armed(h('button',{type:'button'},'다시 쓰기'),'다시 쓰기',p.edited||p.conf?'한 번 더: 고친 글이 AI 새 글로 바뀝니다':'한 번 더 누르면 AI가 다시 씁니다',()=>askAi(sh,[p],true));
  const del=h('button',{type:'button',class:'danger',onclick:()=>removePhoto(sh,p)},'삭제');
  const orig=p.ai?h('details',{class:'aiorig'},h('summary',{text:`AI 원본 보기 (${fmt(p.ai.at)} · ${p.ai.model})`}),
    h('dl',{},...[['판정',ST[p.ai.status]],['내용',p.ai.text],['지적·확인',p.ai.issue],['조치 의견',p.ai.action],['위치',p.ai.place],['점검항목',(items.find(x=>x.id===p.ai.item)||{}).name||'']]
      .filter(x=>x[1]).flatMap(([k,v])=>[h('dt',{text:k}),h('dd',{text:v})]))):null;
  el.append(
    h('div',{class:'aiimg'},h('button',{type:'button',class:'img',title:'크게 보기',onclick:()=>viewPhoto(p.pid,`No.${p.no} ${p.text}`)},pimg(p.pid)),h('b',{class:'no',text:'No.'+p.no})),
    h('div',{class:'aiform'},st,err,field('내용','text',200),seg,note,issueBox,
      h('div',{class:'aigrid'},field('위치','place',80),h('label',{class:'af'},h('span',{class:'lb',text:'촬영일'+(p.shotSrc==='exif'?' (사진 정보)':' (파일 날짜)')}),shotIn)),
      h('div',{class:'aigrid it'},h('label',{class:'af'},h('span',{class:'lb',text:'공종'}),tradeSel),h('label',{class:'af'},h('span',{class:'lb',text:'점검항목'}),itemSel)),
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
  const modeSel=sel([['app','내 AI 앱에 직접 보내기 (추가 비용 없음)'],['server','AI 자동 — 팀 AI 중계 (Claude 또는 Gemini, 팀 접속 코드 필요)']],c.mode,v=>{srvBox.hidden=v!=='server';appBox.hidden=v==='server';});
  const aiName=h('input',{value:c.aiName,maxLength:20,placeholder:'예: Copilot, 뤼튼',hidden:c.ai!=='기타','aria-label':'AI 이름'});
  const aiSel=sel(Object.keys(AIS).map(k=>[k,k==='기타'?'기타 (이름 직접 입력)':k]),c.ai,v=>{aiName.hidden=v!=='기타';},{'aria-label':'내가 쓰는 AI'});
  const appBox=h('label',{class:'af',hidden:c.mode==='server'},h('span',{class:'lb',text:'내가 쓰는 AI (기기마다 따로 저장)'}),h('div',{class:'flex'},aiSel,aiName));
  const srv=h('input',{value:c.server,placeholder:ON_PAGES?'비우면 팀 기본 중계 주소':'비우면 이 화면과 같은 주소',maxLength:120});
  const code=h('input',{type:'password',value:c.code,maxLength:200,autocomplete:'new-password',spellcheck:false,'aria-label':'팀 접속 코드'});   // new-password: 브라우저가 저장된 비밀번호를 자동으로 채우지 않게
  const show=h('button',{type:'button',onclick:()=>{const on=code.type==='password';code.type=on?'text':'password';show.textContent=on?'숨기기':'보기';}},'보기');
  const name=h('input',{value:c.name||S.cfg.inspector||'',maxLength:30});
  const T=c.texts;const tx={};const tf=(k,l)=>{tx[k]=k==='basis'?h('textarea',{rows:2,maxLength:300}):h('input',{value:T[k]||'',maxLength:300});if(k==='basis')tx[k].value=T[k]||'';return h('label',{class:'af'},h('span',{class:'lb',text:l}),tx[k]);};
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
    try{const r=await fetch((base||(ON_PAGES?DEFAULT_SERVER:''))+'/api/ping',{method:'POST',credentials:'omit',headers:{'Authorization':'Bearer '+code.value.trim()}});const j=await r.json().catch(()=>null);
      if(r.ok&&j&&PROVIDERS[j.provider])c.provider=j.provider;
      msg.textContent=r.ok&&j&&j.ok?`연결됨 (${PROVIDERS[j.provider]?j.provider+' · ':''}모델 ${String(j.model||'').slice(0,40)})`:(j&&typeof j.error==='string'?j.error.slice(0,120):`연결 실패 (${r.status})`);}
    catch(e){msg.textContent='서버에 연결하지 못했습니다.';}}},'연결 확인');
  const srvBox=h('fieldset',{hidden:c.mode!=='server'},h('legend',{text:'AI 서버'}),h('label',{class:'af'},h('span',{class:'lb',text:'서버 주소'}),srv),h('label',{class:'af'},h('span',{class:'lb',text:'팀 접속 코드'}),h('div',{class:'flex'},code,show)),h('div',{class:'flex'},ping),msg);
  const d=dlg('AI 설정',[
    h('label',{class:'af'},h('span',{class:'lb',text:'AI 사용 방식'}),modeSel),appBox,srvBox,
    h('label',{class:'af'},h('span',{class:'lb',text:'내 이름 (작성자·확인자로 기록)'}),name),
    h('details',{},h('summary',{text:'엑셀 실적표 문구'}),tf('site','기본 현장명'),tf('policy','현장안전보건방침'),tf('goal','안전보건목표'),tf('goalNo','안전보건목표 번호'),tf('task','추진과제'),tf('taskNo','추진과제 번호'),tf('detail','세부항목'),tf('detailNo','세부항목 번호'),tf('target','목표'),tf('owner','담당'),tf('basis','실시기준')),
    h('fieldset',{},h('legend',{text:'점검항목'}),h('label',{class:'af'},h('span',{class:'lb',text:'공종'}),trSel),h('label',{class:'af'},h('span',{class:'lb',text:'점검 제목'}),titleIn),h('label',{class:'af'},h('span',{class:'lb',text:'부서'}),dept),list,
      h('button',{type:'button',onclick:()=>{draft[tr].items.push({id:'x'+rid(),name:'',off:false});drawItems();list.lastChild.querySelector('input').focus();}},'+ 항목 추가'),
      c.consent?h('p',{class:'hint',text:`외부 AI 전송 동의: ${fmt(c.consent)}`}):null)],
    [h('button',{value:'cancel',text:'닫기'}),h('button',{class:'primary',value:'save',text:'저장',onclick:async e=>{e.preventDefault();
      const base=srv.value.trim().replace(/\/+$/,'');if(base&&!/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(base)){msg.textContent='서버 주소는 https://주소 모양이어야 합니다.';return;}
      draft[tr].title=titleIn.value.trim()||draft[tr].title;T.dept[tr]=dept.value.trim();
      for(const t of TRADES)draft[t].items=draft[t].items.filter(x=>x.name.trim()||x.off).map(x=>({id:x.id,name:x.name.trim(),off:x.off}));
      for(const k of Object.keys(tx))T[k]=tx[k].value.trim();
      Object.assign(c,{mode:modeSel.value==='server'?'server':'app',ai:AIS[aiSel.value]?aiSel.value:'Claude',aiName:aiName.value.trim().slice(0,20),server:base,code:code.value.trim(),name:name.value.trim(),items:draft});
      if(await saveCfg()){d.close();render();setStatus('AI 설정을 저장했습니다.',2500);}}})]);}

/* ---------- 엑셀 ---------- */
async function exportFile(kind){
  const pdf=kind==='pdf',word=pdf?'PDF':'엑셀';
  await flush();const sh=curSheet(false),items=itemsOf(A.cur.trade);
  if(!sh||!live(sh).length){setStatus('이 현장·월·공종에 작성 중인 사진이 없습니다.'+(Object.values(A.sheets).some(x=>x.arch&&!x.purged)?' 이미 저장한 것은 [지난 기록]에서 다시 받을 수 있습니다.':''),5000);return;}
  const sum=C.summary(sh,items),okN=sum.photos-sum.unconfirmed;
  const others=Object.values(A.sheets).filter(x=>x!==sh&&!x.arch&&C.sameSite(x.site,sh.site)&&x.month===sh.month).map(x=>[x.trade,live(x).length]).filter(x=>x[1]);
  /* 확인 안 한 첫 사진으로 이동 (규칙 1: 확인은 직원이 사진마다 직접) */
  const go=()=>{d.close();A.tab='photos';render();const p=live(sh).filter(x=>!x.conf).sort((a,b)=>b.no-a.no)[0],c=p&&cards.get(p.pid);if(c)c.el.scrollIntoView({block:'start'});
    setStatus('사진마다 내용을 보고 [확인]을 누른 뒤 다시 ['+word+' 저장]을 누르세요.',6000);};
  const d=dlg(okN?word+'로 저장':word+'에 들어갈 사진이 없습니다',[
    h('p',{text:`${sh.site} · ${sh.trade} · ${sh.month}`}),
    okN?null:h('p',{class:'aierr',role:'alert',text:`사진 ${sum.photos}장 모두 [확인]을 누르지 않았습니다. 확인한 사진만 ${word}에 들어갑니다.`}),
    others.length?h('p',{class:'hint',text:`이 파일에는 '${sh.trade}' 공종만 들어갑니다. 다른 공종 사진: ${others.map(x=>`${x[0]} ${x[1]}장`).join(', ')} (공종을 바꿔 따로 저장)`}):null,
    h('ul',{},h('li',{class:sum.unconfirmed?'warn':'',text:`미확인 사진 ${sum.unconfirmed}장`+(sum.unconfirmed?' — 확인 전 사진은 사진대지·체크리스트·조치표에서 빠지고, AI 판별 결과 시트에 "미확인"으로 남습니다.':'')}),
      h('li',{class:sum.unchecked?'warn':'',text:`미점검 항목 ${sum.unchecked}개 / ${sum.items}개`+(sum.unchecked?' — 빈칸으로 저장됩니다.':'')}),
      h('li',{text:`확인된 사진 ${okN}장 · 지적 ${sum.bad} · 확인 필요 ${sum.chk}`})),
    okN&&!pdf?h('p',{class:'hint',text:sum.unconfirmed?'미확인 사진이 있어서 저장한 뒤에도 작성 화면을 비우지 않습니다.':`저장하면 작성 화면이 비워지고 새로 시작합니다. 저장한 사진은 [지난 기록]에 ${KEEP_DAYS}일 동안 남습니다.`}):null],
    [h('button',{value:'cancel',text:'취소'}),sum.unconfirmed?h('button',{type:'button',class:okN?'':'primary',onclick:go},'확인 안 한 사진 보기'):null,
      h('button',{class:'',value:'ok',text:!okN?'사진 없이 저장':sum.unconfirmed||sum.unchecked?'그래도 저장':'저장',onclick:async e=>{e.preventDefault();d.close();await build(sh,items,kind);}}),
      okN?h('button',{type:'button',class:'primary',onclick:()=>{d.close();preview(sh,items,kind);}},'미리보기'):null]);}
/* 증빙 예시에 넣을 점검 플랫폼 화면(PC 모양). 지금 화면의 요소를 그대로 복제해 이 기기 안에서 그림으로 만듦 — 확인한 사진만 */
const dataUrl=u8=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(r.error);r.readAsDataURL(new Blob([u8],{type:'image/jpeg'}));});
async function screenShot(sh,img){
  const W=1240,H=826,K=1.5,ps=live(sh).filter(p=>C.confirmed(p)&&img[p.pid]);if(!ps.length)return null;
  const show=ps.filter(p=>p.status==='bad').concat(ps.filter(p=>p.status!=='bad')).slice(0,2);
  /* 지난 기록이면 잠깐 그 기록을 연 모습으로 그려 복제 (기다림 없이 바로 되돌림) */
  const was={cur:{...A.cur},tab:A.tab};if(sh.arch){A.force=sh;Object.assign(A.cur,{site:sh.site,month:sh.month,trade:sh.trade});A.tab='photos';render();}
  const app=document.querySelector('.app').cloneNode(true),body=app.querySelector('.aibody');
  const live0=app.querySelectorAll('input,select,textarea'),orig=document.querySelectorAll('.app input,.app select,.app textarea');
  const fix=(from,to)=>{if(to.tagName==='SELECT')[...to.options].forEach((o,i)=>o.toggleAttribute('selected',i===from.selectedIndex));
    else if(to.tagName==='TEXTAREA')to.textContent=from.value;else if(to.type==='checkbox')to.toggleAttribute('checked',from.checked);else to.setAttribute('value',from.value);};
  live0.forEach((x,i)=>fix(orig[i],x));
  if(sh.arch){A.force=null;Object.assign(A.cur,was.cur);A.tab=was.tab;render();}
  if(!body)return null;body.replaceChildren();
  for(const p of show){const keep=cards.get(p.pid),el=card(sh,p);if(keep)cards.set(p.pid,keep);else cards.delete(p.pid);
    el.querySelectorAll('input,select,textarea').forEach(x=>fix(x,x));
    const im=el.querySelector('.aiimg img'),n=document.createElement('img');n.src=await dataUrl(img[p.pid]);if(im)im.replaceWith(n);body.append(el);}
  app.querySelectorAll('.aitabs button').forEach((b,i)=>b.setAttribute('aria-selected',String(i===0)));
  app.querySelectorAll('#status,datalist').forEach(x=>x.remove());
  const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg'),fo=document.createElementNS(NS,'foreignObject'),b=document.createElement('body'),st=document.createElement('style');
  for(const [k,v] of [['width',W],['height',H]]){svg.setAttribute(k,v);fo.setAttribute(k,v);}
  st.textContent=[...document.querySelectorAll('style')].map(x=>x.textContent).join('\n').replace(/\(prefers-color-scheme:\s*dark\)/g,'(max-width:1px)');
  b.style.cssText=`margin:0;width:${W}px;height:${H}px;overflow:hidden`;
  const sym=document.querySelector('body>svg');b.append(st,...(sym?[sym.cloneNode(true)]:[]),app);fo.append(b);svg.append(fo);
  const pic=new Image();pic.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await pic.decode();await new Promise(r=>setTimeout(r,150));
  const cv=document.createElement('canvas');cv.width=W*K;cv.height=H*K;const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.drawImage(pic,0,0,cv.width,cv.height);
  const bl=await new Promise(r=>cv.toBlob(r,'image/jpeg',.88));return bl?new Uint8Array(await bl.arrayBuffer()):null;}
/* 파일에 들어갈 내용 모으기 (미리보기와 저장이 같은 것을 씀) */
async function gather(sh,items){const img={},lost=[];
    for(const p of live(sh).filter(C.confirmed)){const b=await Sec.readBlob(P.photo(p.pid),'image/jpeg').catch(()=>null);if(b)img[p.pid]=new Uint8Array(await b.arrayBuffer());else lost.push('No.'+p.no);}
    let screen=null;try{screen=await screenShot(sh,img);}catch(e){console.warn('화면 그림 실패',e);}
    const noShot=!screen&&Object.keys(img).length;
    const perf=C.monthly(Object.values(A.sheets).map(x=>({...x,photos:live(x)})),sh.site,sh.trade,sh.month);
    const data={sheet:sh,items,group:A.cfg.items[sh.trade].title,texts:A.cfg.texts,owner:myName(),perf,img,screen};
    const safe=x=>x.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,40);
    const name=`${sh.month.slice(2,4)}년${+sh.month.slice(5,7)}월_${safe(sh.site)}_${sh.trade}_안전보건목표_추진과제_성과측정표`;
    return{data,name,img,lost,noShot};}
/* 저장 전 최종 확인: 엑셀과 같은 시트를 쪽마다 그림으로 보여줌. 여기서 저장하면 본 것과 같은 내용으로 저장 */
async function preview(sh,items,kind){
  if(A.prev)return;A.prev=true;const urls=[];
  try{setStatus('미리보기 만드는 중…');const pre=await gather(sh,items),pages=await pagesOf(C.evidenceSheets(pre.data),150);
    const box=h('div',{class:'pvbox'});let sheet='';
    pages.forEach((p,i)=>{const u=URL.createObjectURL(new Blob([p.jpg],{type:'image/jpeg'}));urls.push(u);
      if(p.name!==sheet){sheet=p.name;box.append(h('h4',{text:p.name}));}
      const f=h('button',{type:'button',class:'pvpage','aria-label':`${p.name} ${i+1}쪽 크게 보기`},h('img',{src:u,alt:`${p.name} ${i+1}쪽`,width:p.w,height:p.h}));
      /* 누른 곳을 가운데로 크게 / 다시 누르면 원래 크기 */
      f.onclick=e=>{const r=f.getBoundingClientRect(),x=e.detail?(e.clientX-r.left)/r.width:.5,y=e.detail?(e.clientY-r.top)/r.height:.5,big=f.classList.toggle('big');
        const n=f.firstChild.getBoundingClientRect(),b=box.getBoundingClientRect();f.scrollLeft=big?n.width*x-f.clientWidth/2:0;box.scrollTop+=n.top+n.height*y-(b.top+b.height/2);};
      box.append(f);});
    const n=Object.keys(pre.img).length,wait=live(sh).filter(p=>!C.confirmed(p)).length;
    const save=k=>async()=>{d.close();await build(sh,items,k,pre);};
    const x=h('button',{type:'button',class:kind==='xlsx'?'primary':'',onclick:save('xlsx')},'엑셀 저장'),q=h('button',{type:'button',class:kind==='pdf'?'primary':'',onclick:save('pdf')},'PDF 저장');
    const d=dlg('미리보기',[h('p',{class:wait||pre.lost.length?'aierr':'hint',text:`사진 ${n}장 · ${pages.length}쪽`+(wait?` · 미확인 ${wait}장은 빠짐`:'')+(pre.lost.length?` · 읽지 못한 사진 ${pre.lost.join(', ')}`:'')+' · 쪽을 누르면 크게 보입니다.'}),box],
      [h('button',{value:'cancel',text:sh.arch?'닫기':'고치러 가기'}),...(kind==='pdf'?[x,q]:[q,x])]);
    d.classList.add('pv');d.addEventListener('close',()=>urls.forEach(u=>URL.revokeObjectURL(u)));setStatus('',1);}
  catch(e){console.error(e);urls.forEach(u=>URL.revokeObjectURL(u));setStatus('미리보기를 만들지 못했습니다: '+e.message,6000);}
  finally{A.prev=false;}}
async function build(sh,items,kind,pre){
  const isPdf=kind==='pdf',word=isPdf?'PDF':'엑셀';
  try{setStatus(word+' 만드는 중…');const {data,name,img,lost,noShot}=pre||await gather(sh,items);
    const type=isPdf?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',fname=name+(isPdf?'.pdf':'.xlsx');
    const bytes=isPdf?await pdfBytes(C.evidenceSheets(data),name):C.evidenceBook(data);download(fname,bytes,type);
    const cnt=Object.keys(img).length;
    /* 엑셀까지 저장했고 빠진 사진이 없을 때만 작성 화면을 비움 */
    const wait=live(sh).filter(p=>!C.confirmed(p)||A.busy.has(p.pid)).length,mine=!isPdf&&!sh.arch,reset=mine&&cnt>0&&!lost.length&&!wait;
    if(reset)await archive(sh);
    if(lost.length)setStatus(`${word} 파일을 저장했지만 사진 파일을 읽지 못해 빠진 사진이 있습니다: ${lost.join(', ')}`,10000);
    else setStatus(`${word} 파일을 저장했습니다. (사진 ${cnt}장)`+(reset?' 작성 화면을 비웠습니다. 저장한 사진은 [지난 기록]에 있습니다.':'')+(noShot?' 이 브라우저에서는 플랫폼 화면을 만들지 못해 증빙 예시에 현장 사진을 넣었습니다.':''),noShot||reset?9000:4000);
    savedDlg({sh,word,isPdf,file:new File([bytes],fname,{type}),reset,why:!mine||reset?'':lost.length?`읽지 못해 빠진 사진이 있습니다 (${lost.join(', ')}).`:wait?`[확인]을 누르지 않은 사진이 ${wait}장 있습니다.`:'확인한 사진이 없습니다.'});}
  catch(e){console.error(e);setStatus(`${word} 파일을 만들지 못했습니다: `+e.message,6000);}}

/* 저장 결과: 비웠는지·안 비운 까닭, PC로 보내기 */
const PHONE=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
function savedDlg({sh,word,isPdf,file,reset,why}){
  /* 크롬은 .xlsx 공유를 막음(canShare는 된다고 하지만 share에서 NotAllowedError). PDF만 바로 보내기 */
  let can=false;try{can=isPdf&&PHONE&&!!navigator.canShare&&navigator.canShare({files:[file]});}catch(e){}
  /* 공유 결과는 이 창 안에 보여줌. 실패하면 영문 파일 이름으로 다시 시도 (한글 이름을 못 받는 앱 대비) */
  const say=h('p',{class:'aierr',role:'alert',hidden:true}),tell=t=>{say.textContent=t;say.hidden=!t;};let plain=false;
  const HAND=`휴대폰의 [내 파일 → 다운로드]에서 파일을 길게 눌러 [공유]를 누르세요. 파일은 이미 저장되어 있습니다.`;
  const share=can?h('button',{type:'button',class:'primary',onclick:async()=>{tell('');
    const f=plain?new File([file],`site-inspect-${sh.month}.${isPdf?'pdf':'xlsx'}`,{type:file.type}):file;
    const slow=setTimeout(()=>{if(document.visibilityState==='visible'&&document.hasFocus())tell('공유 창이 안 보이면: '+HAND);},3000);
    try{await navigator.share({files:[f]});clearTimeout(slow);tell('');}
    catch(e){clearTimeout(slow);
      if(e.name==='AbortError')tell('공유가 취소됐습니다. 취소하지 않았다면: '+HAND);
      else if(!plain){plain=true;share.textContent='다시 시도';tell(`공유 창을 열지 못했습니다 (${e.name}). [다시 시도]를 눌러 보세요.`);}
      else tell(`이 휴대폰에서는 바로 보내기가 안 됩니다 (${e.name}). `+HAND);}}},'PC로 보내기 (공유)'):null;
  const left=why?h('p',{class:'aierr',role:'alert',text:`작성 화면을 비우지 않았습니다: ${why}`}):null;
  const force=why&&!A.busy.size?armed(h('button',{type:'button',class:'danger'},'그래도 비우기'),'그래도 비우기','한 번 더 누르면 비움',async()=>{d.close();await archive(sh);setStatus('작성 화면을 비웠습니다. [지난 기록]에서 다시 열 수 있습니다.',5000);}):null;
  const d=dlg(`${word} 파일을 저장했습니다`,[
    reset?h('p',{class:'hint',text:`작성 화면을 비우고 새로 시작합니다. 저장한 사진은 [지난 기록]에 ${KEEP_DAYS}일 동안 남습니다.`}):null,left,
    PHONE?h('p',{text:can?'PC로 보내려면 [PC로 보내기]를 누르고 Quick Share, 드라이브, 카카오톡(나와의 채팅) 중에서 고르세요.'
      :`${word} 파일을 PC로 보내려면`}):h('p',{text:'파일은 이 컴퓨터의 [다운로드] 폴더에 있습니다.'}),
    PHONE&&!can?h('ol',{class:'aisteps'},...['휴대폰의 [내 파일] 앱 → [다운로드]를 엽니다.','맨 위의 방금 저장한 파일을 길게 누릅니다.','[공유] → 카카오톡(나와의 채팅), Quick Share, 드라이브 중에서 고릅니다.'].map(t=>h('li',{text:t}))):null,
    PHONE&&!isPdf?h('p',{class:'hint',text:'엑셀은 브라우저가 바로 보내기를 막아 두어서 이 방법만 됩니다.'}):null,say],
    [force,share,h('button',{value:'ok',class:share?'':'primary',text:'닫기'})]);}

/* ---------- PDF: 엑셀과 같은 시트를 A4 그림으로 그림 (이 기기 안에서) ---------- */
const FONT=n=>`"${n}",${/굴림|Gulim/.test(n)?'Gulim,GulimChe,':''}"맑은 고딕","Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",sans-serif`;
async function pdfBytes(sheets,title){return C.pdf(await pagesOf(sheets,200),title);}
async function pagesOf(sheets,DPI){
  const PX=.75,pages=[];                       // 단위 pt, 엑셀 px × 0.75
  const cv=document.createElement('canvas'),g=cv.getContext('2d');
  for(const S of sheets){
    const cells=[...S.cells.values()];let maxR=0,maxC=0;for(const x of cells){maxR=Math.max(maxR,x.r);maxC=Math.max(maxC,x.c);}
    const X0=[0],Y0=[0];for(let c=0;c<=Math.max(maxC,S.cols.length-1);c++)X0.push(X0[c]+S.colPx(c)*PX);for(let r=0;r<=maxR;r++)Y0.push(Y0[r]+S.rowPx(r)*PX);
    const inM=new Map();for(const m of S.merges){const q=m.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/),cn=t=>[...t].reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1;const b={r1:q[2]-1,c1:cn(q[1]),r2:q[4]-1,c2:cn(q[3])};for(let r=b.r1;r<=b.r2;r++)for(let c=b.c1;c<=b.c2;c++)inM.set(r*1000+c,b);}
    const [W,H]=S.landscape?[841.89,595.28]:[595.28,841.89],[ml,mr,mt,mb]=S.margins.map(v=>v*72),pw=W-ml-mr,ph=H-mt-mb,tw=X0[maxC+1];
    let k=Math.min(1,pw/tw);if(S.fit==='page')k=Math.min(k,ph/Y0[maxR+1]);
    const cut=[];let a=0;for(let r=0;r<=maxR;r++){if(r>a&&(Y0[r+1]-Y0[a])*k>ph+1){cut.push([a,r-1]);a=r;}if(S.breaks.includes(r)&&r<maxR){cut.push([a,r]);a=r+1;}}if(a<=maxR)cut.push([a,maxR]);
    const pics=[];for(const m of S.images)pics.push({m,b:await createImageBitmap(new Blob([m.data],{type:'image/jpeg'}))});
    for(let pi=0;pi<cut.length;pi++){const [ra,rb]=cut[pi];
      cv.width=Math.round(W*DPI/72);cv.height=Math.round(H*DPI/72);g.setTransform(1,0,0,1,0,0);g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);
      const z=DPI/72;g.setTransform(z*k,0,0,z*k,z*(ml+(pw-tw*k)/2),z*(mt-Y0[ra]*k));
      const on=cells.filter(x=>x.r>=ra&&x.r<=rb).map(x=>({x,o:C.spec(x.st),m:inM.get(x.r*1000+x.c)||{r1:x.r,c1:x.c,r2:x.r,c2:x.c}}));
      for(const {x,o} of on)if(o.fill){g.fillStyle='#'+o.fill.slice(2);g.fillRect(X0[x.c],Y0[x.r],X0[x.c+1]-X0[x.c],Y0[x.r+1]-Y0[x.r]);}
      for(const {m,b} of pics)if(m.y*PX>=Y0[ra]-1&&m.y*PX<Y0[rb+1])g.drawImage(b,m.x*PX,m.y*PX,m.w*PX,m.h*PX);
      for(const {x,o,m} of on)if(!(x.v===''||x.v==null)&&x.r===m.r1&&x.c===m.c1)cellText(g,x.v,o,X0[m.c1],Y0[m.r1],X0[m.c2+1]-X0[m.c1],Y0[m.r2+1]-Y0[m.r1],m.c2>m.c1||m.r2>m.r1);
      const ln=(st,x1,y1,x2,y2)=>{if(!st)return;g.strokeStyle=st==='hair'?'#777':'#000';g.lineWidth={hair:.35,thin:.7,medium:1.5,double:.6}[st]||.7;const v=x1===x2;
        for(const d of st==='double'?[-1,1]:[0]){g.beginPath();g.moveTo(x1+(v?d:0),y1+(v?0:d));g.lineTo(x2+(v?d:0),y2+(v?0:d));g.stroke();}};
      for(const {x,o,m} of on){const b=o.bd;if(!b)continue;const l=X0[x.c],r=X0[x.c+1],t=Y0[x.r],u=Y0[x.r+1];
        if(x.c===m.c1)ln(b.l,l,t,l,u);if(x.c===m.c2)ln(b.r,r,t,r,u);if(x.r===m.r1)ln(b.t,l,t,r,t);if(x.r===m.r2)ln(b.b,l,u,r,u);}
      if(S.footer){g.setTransform(z,0,0,z,0,0);g.fillStyle='#000';g.font='10px '+FONT('맑은 고딕');g.textAlign='center';g.textBaseline='alphabetic';g.fillText(`${pi+1} / ${cut.length}`,W/2,H-(S.margins[5]==null?.3:S.margins[5])*72);}
      const bl=await new Promise(r=>cv.toBlob(r,'image/jpeg',.9));if(!bl)throw new Error('그림을 만들지 못했습니다.');
      pages.push({jpg:new Uint8Array(await bl.arrayBuffer()),w:cv.width,h:cv.height,land:S.landscape,name:S.name});}
    pics.forEach(x=>x.b.close());}
  cv.width=cv.height=1;return pages;}
/* 칸 하나의 글: 줄바꿈·정렬·균등 분할·밑줄·일부만 굵게. 칸보다 크면 글자를 줄임 */
function cellText(g,v,o,x,y,w,hh,merged){
  const f={n:'맑은 고딕',s:10,...(o.f||{})},pad=2+(o.ind||0)*7,iw=w-pad*2,runs=Array.isArray(v)?v:null;
  const font=(r,q)=>`${r.b?'bold ':''}${(r.s||f.s)*q}px ${FONT(r.n||f.n)}`;let q=1,lines;g.textBaseline='middle';
  const wrap=t=>{const out=[];for(const para of String(t).split('\n')){let cur='';for(const ch of para){if(cur&&g.measureText(cur+ch).width>iw){const i=cur.lastIndexOf(' ');if(ch!==' '&&i>cur.length*.5){out.push(cur.slice(0,i));cur=cur.slice(i+1)+ch;}else{out.push(cur);cur=ch===' '?'':ch;}}else cur+=ch;}out.push(cur);}return out;};
  for(;;q*=.94){if(runs){let t=0;for(const r of runs){g.font=font(r,q);t+=g.measureText(r.t).width;}if(t<=iw||q<.5)break;}
    else{g.font=font(f,q);lines=o.wrap?wrap(v):String(v).split('\n');const wide=(o.wrap||merged)&&lines.some(t=>g.measureText(t).width>iw+1);if((lines.length*f.s*q*1.28<=hh+1&&!wide)||q<.5)break;}}
  g.save();if(o.wrap||merged){g.beginPath();g.rect(x,y,w,hh);g.clip();}
  const lh=f.s*q*1.28,n=runs?1:lines.length,top=o.va==='top'?y+2:o.va==='center'?y+(hh-lh*n)/2:y+hh-lh*n-1;g.textAlign='left';
  if(runs){let cx=x+pad;for(const r of runs){g.font=font(r,q);g.fillStyle=r.c?'#'+r.c.slice(2):'#000';g.fillText(r.t,cx,top+lh/2);cx+=g.measureText(r.t).width;}}
  else{g.fillStyle=f.c?'#'+f.c.slice(2):'#000';lines.forEach((t,i)=>{const cy=top+lh*(i+.5),tw=g.measureText(t).width;
    if(o.ha==='distributed'){const cs=[...t].filter(c=>c!==' ');if(cs.length>1){const ws=cs.map(c=>g.measureText(c).width),gap=(iw-ws.reduce((a,b)=>a+b,0))/(cs.length-1);let cx=x+pad;cs.forEach((c,j)=>{g.fillText(c,cx,cy);cx+=ws[j]+gap;});return;}}
    const cx=o.ha==='center'||o.ha==='distributed'?x+(w-tw)/2:o.ha==='right'?x+w-pad-tw:x+pad;g.fillText(t,cx,cy);
    if(f.u)g.fillRect(cx,cy+f.s*q*.52,tw,f.s*q*.06);});}
  g.restore();}

/* ---------- 앱(app.js)과 연결 ---------- */
return Object.freeze({
  load,flush,render,exportFile,busy:()=>A.busy.size,
  unconfirmed:()=>Object.values(A.sheets).filter(x=>!x.arch).reduce((n,x)=>n+live(x).filter(p=>!p.conf).length,0),
  sheetCount:()=>Object.keys(A.sheets).length,
  photoIds:()=>Object.values(A.sheets).filter(x=>!x.purged).flatMap(x=>x.photos.map(p=>p.pid)),
  backup:()=>({cfg:A.cfg,sheets:Object.values(A.sheets)}),
  /* 백업에서 되살리기: 검사한 뒤 쓰고, 백업에 없는 예전 기록만 지움. 반환값 = 남길 사진 id */
  async restore(ai){if(A.undo)A.undo.commit();const cfg=cleanCfg(ai&&ai.cfg);A.cfg=cfg;
    const shs=(ai&&Array.isArray(ai.sheets)?ai.sheets:[]).map(cleanSheet).filter(Boolean);
    for(const sh of shs)await Sec.writeJSON(PATH.sheet(sh.id),sh);await Sec.writeJSON(PATH.cfg,cfg);
    const keep=new Set(shs.map(x=>PATH.sheet(x.id)));for(const p of await Sec.list('AI/사진대지'))if(!keep.has(p))await Sec.remove(p);
    return shs.flatMap(x=>x.photos.map(p=>p.pid));}
});};
})();
