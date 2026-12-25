(function(){
'use strict';
/* ======================= 공통 ======================= */
const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const TODAY=iso(new Date());
const isDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'');
const md=s=>isDate(s)?Number(s.slice(5,7))+'/'+Number(s.slice(8,10)):'';
const DOW='일월화수목금토';
const dow=s=>isDate(s)?DOW[new Date(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10)).getDay()]:'';
const rid=()=>{const u=new Uint8Array(6);crypto.getRandomValues(u);return Array.from(u,b=>(b%36).toString(36)).join('')+Date.now().toString(36).slice(-3);};
const clone=o=>JSON.parse(JSON.stringify(o));
const str=(v,n)=>typeof v==='string'?v.slice(0,n||300):(typeof v==='number'?String(v).slice(0,n||300):'');
function h(tag,attrs,...kids){const e=document.createElement(tag);
  if(attrs)for(const [k,v] of Object.entries(attrs)){if(v==null||v===false)continue;
    if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on'))e[k]=v;else if(k==='style')e.style.cssText=v;else if(k in e&&k!=='list'&&k!=='type')e[k]=v;else e.setAttribute(k,v===true?'':v);}
  for(const c of kids.flat()){if(c==null||c===false)continue;e.append(c instanceof Node?c:document.createTextNode(String(c)));}return e;}
const icon=id=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class','i');const u=document.createElementNS('http://www.w3.org/2000/svg','use');u.setAttribute('href','#'+id);s.append(u);return s;};
function sel(opts,val,onchange,attrs){const s=h('select',attrs||null,...opts.map(o=>Array.isArray(o)?h('option',{value:o[0]},o[1]):h('option',{value:o},o)));s.value=val==null?'':String(val);if(onchange)s.onchange=()=>onchange(s.value);return s;}
function armed(btn,label,confirmLabel,fn){btn.onclick=()=>{if(btn.dataset.armed!=='1'){btn.dataset.armed='1';btn.textContent=confirmLabel;setTimeout(()=>{if(btn.dataset.armed==='1'){btn.dataset.armed='';btn.textContent=label;}},3500);return;}btn.dataset.armed='';btn.textContent=label;fn();};return btn;}
let stT=null;function setStatus(msg,ms){const s=$('status');s.textContent=msg||'';s.hidden=!msg;clearTimeout(stT);if(msg&&ms)stT=setTimeout(()=>{if(s.textContent===msg)s.hidden=true;},ms);}
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=h('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
const narrow=()=>matchMedia('(max-width:1100px)').matches;

/* ======================= 저장소 =======================
   모든 읽기·쓰기는 보안 코어(sec.js, window.SSec)를 거쳐 AES-256으로 암호화됩니다.
     보안정보.json                          잠금 정보 (솔트·감싼 자료 키, 비밀번호·실명 없음)
     설정.enc                               현장명·회사·점검자
     양식/양식목록.enc                       왼쪽 메뉴의 점검 양식들
     점검기록/2026/20261203-xxxx.enc         점검 한 건 = 파일 하나 (작성 당시 양식 사본 포함)
     사진/202612/20261203-xxxx.enc           현장 사진·서명 (크기 줄이고 촬영정보 지운 JPEG, 암호화) */
const Sec=window.SSec;
const S={cfg:{},tpls:[],recs:{},cur:{},tab:{},q:'',month:'',pvOpen:false};
const P={cfg:'설정',tpls:'양식/양식목록',rec:id=>`점검기록/${id.slice(0,4)}/${id}`,photo:id=>`사진/${id.slice(0,6)}/${id}`};
const RID=/^\d{8}-[0-9a-z]{6,20}$/;

/* ======================= 기본 양식 =======================
   양식 = { id, name, code, color, icon, rev, sections:[칸…] }
   칸 종류: fields(기본정보) · check(점검표) · photos(사진대지) · text(의견란) · sign(서명란) */
const COLORS=['#f2592a','#dc2626','#e8b41c','#16a34a','#0891b2','#2f6fb5','#7c3aed','#db2777','#475569'];
const ICONS=[['i-clip','점검표'],['i-helmet','안전'],['i-scaf','가설·비계'],['i-bolt','전기'],['i-fire','화재'],['i-truck','장비'],['i-crane','양중'],['i-ruler','품질·검측'],['i-water','설비·누수'],['i-shield','보건·환경'],['i-camera','사진'],['i-doc','문서']];
const SEC_TYPES={fields:'기본정보 칸',check:'점검표',photos:'사진대지',text:'의견란',sign:'서명란'};
const KINDS=[['text','글자'],['date','날짜'],['number','숫자'],['select','선택']];
function guessBad(opts){const i=opts.findIndex(o=>/불량|부적합|미흡|미조치|^x$|×/i.test(o));return i>=0?i:Math.min(1,opts.length-1);}
const L=(...lines)=>lines.map(s=>{const i=s.indexOf('|');return i<0?{id:rid(),cat:'',text:s.trim()}:{id:rid(),cat:s.slice(0,i).trim(),text:s.slice(i+1).trim()};});
const F=(label,kind,opts)=>({id:rid(),label,kind:kind||'text',opts:opts||[]});
const SC={
  fields:(title,fields)=>({id:rid(),type:'fields',title,fields:fields||[F('점검 위치')]}),
  check:(title,items,opts)=>{opts=opts||['양호','불량','해당없음'];return{id:rid(),type:'check',title,opts,bad:guessBad(opts),items:items||[]};},
  photos:(title,per,min)=>({id:rid(),type:'photos',title,per:per||2,min:min==null?4:min}),
  text:title=>({id:rid(),type:'text',title}),
  sign:(title,roles)=>({id:rid(),type:'sign',title,roles:roles||['점검자','확인자']})
};
const T=(name,code,icon,color,desc,sections)=>({name,code,icon,color,desc,sections});
/* 판정 기준이 있는 점검표(받은 엑셀 양식 모양): [분류, 항목, 세부 확인 내용] → 글자 결과 + 조치 전·후 사진대지 */
const XC=rows=>{const c=SC.check('',rows.map(([cat,text,detail])=>({id:rid(),cat,text,detail})));c.style='text';c.psheet='action';return c;};
const PRESETS=[
  ()=>T('현장 화재·전기안전 통합점검 체크리스트','','i-shield','#dc2626','동절기 대비 등 화재·전기안전 통합점검 (판정 기준 · 조치 전·후 사진대지)',[
    SC.fields('점검 정보',[F('점검 구분','select',['동절기 대비 사전점검','하절기 대비 사전점검','정기점검','수시점검','특별점검'])]),
    XC([["전기안전 및 감전 예방 점검", "분전반 및 누전차단기", "• 시험버튼(Test Button) 작동 시 즉각 트립 여부\n• 정격감도전류(30mA 이하, 습기 장소 15mA 이하), 동작시간(0.03초 이내)\n• 차단기 2차측 1차단기-1부하 원칙 준수 여부 (문어발식 체결 금지)"], ["전기안전 및 감전 예방 점검", "임시 수·변전 설비", "• 옥외 특고압/저압 수변전설비 외함 방수·밀폐 상태 및 우수 침투 방지턱 확인\n• 외함 접지저항 기준 적합 여부"], ["전기안전 및 감전 예방 점검", "가설전선 및 배선 상태", "• 피복 손상(눌림, 찍힘, 균열), 중간 접속부 방수형 절연테이핑/조인트박스 처리\n• 바닥 무단 포설 금지\n• 차량 및 장비 이동 구간 케이블 보호관(프로텍터) 설치 여부"], ["전기안전 및 감전 예방 점검", "이동형 전열·난방기구", "• 접지극이 있는 KS 규격 난방기 사용 여부\n• 전도시 자동 소화/전원 차단 장치(Safe Switch) 작동 확인\n• 전기 열풍기·온풍기 단독 회로 구성 및 전용 누전차단기 연결 확인"], ["전기안전 및 감전 예방 점검", "동파방지 열선", "• 가설 용수배관 및 위생배관 열선 피복 겹침 시공(Overlapping) 여부 점검 (과열 방지)\n• 센서 제어기 정상 작동 여부 및 과열 흔적 확인\n• 가연성 단열재(그라스울/스티로폼)와 열선의 직접 접촉 및 절연 마감 상태"], ["전기안전 및 감전 예방 점검", "분전반 타이머 및 야간 전력", "• 모델하우스 경관조명/사인탑, 현장 외등 타이머 적정 설정 여부\n• 작업 종료 및 야간 퇴근 후 불필요 전원(스탠드형 난로, 배터리 충전기 등) 차단"], ["화재 예방 및 소화·경보 설비 점검", "소화기 배치 및 관리", "• 지하주차장, 층별, 현장사무실 20m 이내 보행거리 분산 배치\n• 압력게이지 지침 녹색 범위(정상), 축압가스 누설 흔적 확인\n• 소화기 위치 표지판 시인성 확보 및 동결 우려 장소 보온 조치"], ["화재 예방 및 소화·경보 설비 점검", "임시소방시설 성능 확인", "• 간이소화장치: 방수압력(0.1MPa 이상), 수원 확보, 가압펌프 동파 방지 조치\n• 비상경보장치 / 가설 확성기: 지하주차장 및 각 층 경보 연동 및 음향 청취 확인\n• 간이피난유도선: 상시 점등 및 바닥/벽면 탈락 여부 (길이 10m 이상 연속 설치)"], ["화재 예방 및 소화·경보 설비 점검", "화기작업 안전", "• 화기작업 전 사전 허가제(Hot Work Permit) 승인 여부\n• 작업 반경 11m 이내 가연물 제거 또는 불티방지포 차폐 차단\n• 반경 5m 이내 소화기 2대 배치 및 전담 화기감시자 지정·상주 배치"], ["화재 예방 및 소화·경보 설비 점검", "흡연구역 통제", "• 지정 흡연구역 외 현장 전 구역(계단실, 세대 내부, 지하주차장) 금연 준수\n• 지정 흡연구역 내 금속제 재떨이(물 채움식), 대형 소화기 비치 상태"], ["화재 예방 및 소화·경보 설비 점검", "인화성·폭발성 물질 보관", "• 유류, 우레탄폼, 방수용 도료, LPG 용기 등 옥외 전용 저장소 보관 여부\n• MSDS(물질안전보건자료) 비치 및 '화기엄금' 경고표지판 부착\n• 가스 실린더 전도 방지 체결 및 직사광선/열원 차단 조치"], ["화재 예방 및 소화·경보 설비 점검", "전동 렌탈/지게차 충전구역", "• 지정된 전동 렌탈/지게차 전용 충전구역 준수\n• 전용 충전 구역 내 소화설비 비치"], ["모델하우스 특화 점검 (해당 시 작성)", "유닛 내부 가설 배선·조명", "• 매립형 할로겐·스폿 조명 상부 발열 공간 확보 (천장 단열재/가연재 접촉 금지)\n• 디스플레이 가전/조명용 멀티탭 과부하 체결(정격 소비전력 80% 초과 금지)"], ["모델하우스 특화 점검 (해당 시 작성)", "폐관 후 무인경비 및 야간 전열", "• 야간 폐관 후 유닛 내부 및 상담석 개인 전열기(난로, 방석) 차단 메인 스위치 확인\n• 화재감지기(연기/열) 방재실 수신반 정상 연동 및 야간 무인경비 순찰 동선 확인"], ["모델하우스 특화 점검 (해당 시 작성)", "관람객 피난 동선 및 유도설비", "• 주 관람 동선, 복도, 비상계단 피난 장애물(홍보 배너, 자재 박스) 무단 적치 금지\n• 비상유도등 항시 점등 및 비상조명등 정전 연동 배터리 정상 충전/작동 확인"], ["모델하우스 특화 점검 (해당 시 작성)", "건축/인테리어 마감재 방염 성능", "• 유닛 내부 커튼, 블라인드, 벽지, 패브릭 등 법정 방염필증 및 성능검사 합격 표시 확인\n• 가연성 장식물 및 합판·목재류 방염 도료 도포 상태 확인"], ["모델하우스 특화 점검 (해당 시 작성)", "대형 모형도 및 영상·전시 특수설비", "• 단지 모형도 내부 LED 조명 및 구동 모터 과열 방지 환기구 점검\n• 대형 미디어월(LED 디스플레이) 후면 분전반 통풍 공간 확보 및 먼지 누적 확인"], ["비상대응체계 및 관리적 점검", "비상연락망 및 보고체계", "• 관할 소방서, 경찰서, 지정병원, 본사 종합상황실 최신 연락망 현장 게시\n• 당직자 및 현장관리자 상시 비상대기 통신망(무전기 채널 통일/비상폰) 유지"], ["비상대응체계 및 관리적 점검", "비상대응 훈련 및 안전교육", "• 동절기 대비 화재 비상대피 및 초기 소화 훈련 실시 여부 (일지 및 사진 확인)\n• 외국인 근로자 포함 비상대피로 교육 및 신규·협력업체 특별안전교육 이수 확인"], ["비상대응체계 및 관리적 점검", "소방용수 및 방재장비 동파 방지", "• 임시 소방용수 물탱크 및 가압펌프실 열선/보온재 시공 및 동결 방지 상태\n• 혹한기 소화기 동결 방지(축압식 분말소화기 보온 커버, 보온 박스 관리 상태)"], ["비상대응체계 및 관리적 점검", "외국인 및 취약근로자 피난 안내", "• 다국어(영어, 중국어, 베트남어 등) 화재 비상대피로 안내도 및 행동요령 게시\n• 지하층/밀폐구간 투입 전 안전보건표지 시인성 확보 및 비상 탈출용 손전등 점검"]])]),
  ()=>T('일일 안전점검표','안전 1','i-helmet','#f2592a','추락·낙하·전기·화재·장비 등 매일 하는 순회 점검',[
    SC.fields('기본 정보',[F('점검 구역 / 위치'),F('주요 공종'),F('날씨','select',['맑음','흐림','비','눈','강풍','폭염']),F('작업 인원(명)','number')]),
    SC.check('점검 항목',L('추락 | 개구부·단부에 안전난간 또는 덮개가 설치되어 있는가','추락 | 작업발판·통로가 견고히 고정되고 폭이 적정한가','추락 | 고소작업 시 안전대를 걸고 작업하는가','낙하·비래 | 낙하물 방지망·방호선반이 설치되어 있는가','낙하·비래 | 자재를 단부·개구부 주변에 쌓아두지 않았는가','전기 | 분전반 문이 닫혀 있고 누전차단기가 작동하는가','전기 | 전선 피복 손상·통로 바닥 방치가 없는가','화재 | 화기작업 장소에 소화기·불티 방지포가 비치되어 있는가','장비 | 장비 작업 반경 통제와 유도자 배치가 되어 있는가','보호구 | 근로자가 안전모·안전화 등 보호구를 착용했는가','정리정돈 | 통로·작업장 정리정돈 상태가 양호한가')),
    SC.photos('점검 사진',2,4),SC.text('종합 의견 및 조치 계획'),SC.sign('확인',['점검자','현장대리인'])]),
  ()=>T('비계·작업발판 점검표','가설 1','i-scaf','#2f6fb5','강관·시스템·이동식 비계 등 가설구조물 점검',[
    SC.fields('기본 정보',[F('위치 (동·층·면)'),F('비계 종류','select',['강관비계','시스템비계','이동식비계','달비계','기타']),F('설치 높이(m)','number')]),
    SC.check('점검 항목',L('기초 | 깔판·받침목이 설치되고 지반 침하가 없는가','기초 | 밑둥잡이·잭베이스가 설치되어 있는가','구조 | 벽이음이 규정 간격으로 설치되어 있는가','구조 | 가새·수평재 누락이나 변형이 없는가','구조 | 연결 핀·클램프 체결 상태가 양호한가','작업발판 | 발판 폭 40cm 이상, 틈새 3cm 이하로 고정되어 있는가','작업발판 | 발판 끝 돌출·들뜸이 없는가','안전시설 | 안전난간(상부·중간대)이 설치되어 있는가','안전시설 | 발끝막이판·추락방지망이 설치되어 있는가','통로 | 승강 설비(계단·사다리)가 설치되어 있는가','관리 | 최대 적재하중·점검 표지가 부착되어 있는가')),
    SC.photos('점검 사진',2,4),SC.text('종합 의견'),SC.sign('확인',['점검자','관리감독자'])]),
  ()=>T('임시전기 안전점검표','전기 1','i-bolt','#e8b41c','분전반·배선·전동공구 등 가설 전기 점검',[
    SC.fields('기본 정보',[F('점검 위치'),F('분전반 번호')]),
    SC.check('점검 항목',L('분전반 | 분전반 외함 접지가 되어 있는가','분전반 | 누전차단기 시험 버튼 작동이 정상인가','분전반 | 분전반 문 잠금·위험 표지가 있는가','분전반 | 충전부 노출이 없는가 (보호판 설치)','배선 | 전선 피복 손상·테이프 임시 연결이 없는가','배선 | 통로 바닥 배선이 보호관·덮개로 보호되는가','배선 | 물기 있는 곳에 접속부가 놓여 있지 않은가','기구 | 전동공구 접지형 플러그·외함 상태가 양호한가','기구 | 이동식 콘센트 과부하·문어발 연결이 없는가','조명 | 작업장 조명과 비상조명이 적정한가')),
    SC.photos('점검 사진',2,2),SC.text('종합 의견'),SC.sign('확인',['점검자','전기안전관리자'])]),
  ()=>T('화재예방 점검표','화재 1','i-fire','#dc2626','소화설비·화기작업·가연물·피난 통로 점검',[
    SC.fields('기본 정보',[F('점검 위치'),F('화기작업','select',['있음','없음'])]),
    SC.check('점검 항목',L('소화설비 | 소화기가 작업장 기준에 맞게 비치되어 있는가','소화설비 | 소화기 압력계가 정상 범위인가','화기작업 | 화기작업 허가를 받고 작업하는가','화기작업 | 불티 비산 방지포·방화포가 설치되어 있는가','화기작업 | 화재감시자가 배치되어 있는가','화기작업 | 작업 후 30분 이상 잔불을 확인하는가','가연물 | 단열재 등 가연물이 화기 주변에 없는가','가연물 | 인화성 물질(도료·유류) 보관 장소가 지정되어 있는가','피난 | 피난 통로가 확보되고 유도 표지가 있는가','피난 | 비상 연락망·비상벨 위치가 게시되어 있는가')),
    SC.photos('점검 사진',2,2),SC.text('종합 의견'),SC.sign('확인',['점검자','소방안전관리자'])]),
  ()=>T('건설장비 작업 전 점검표','장비 1','i-truck','#16a34a','굴착기·크레인·고소작업대 등 반입·작업 전 점검',[
    SC.fields('장비 정보',[F('장비 종류','select',['굴착기','이동식크레인','고소작업대','지게차','덤프트럭','펌프카','기타']),F('차량번호 / 규격'),F('운전원'),F('작업 내용')]),
    SC.check('점검 항목',L('서류 | 장비 등록·보험·검사증이 유효한가','서류 | 운전원 면허·자격과 교육 이수가 확인되는가','서류 | 작업계획서가 작성되어 있는가','장비 | 브레이크·조향 장치가 정상인가','장비 | 후방 경보음·경광등·후방 카메라가 작동하는가','장비 | 와이어로프·훅 해지장치 상태가 양호한가','장비 | 유압 호스 누유·타이어 손상이 없는가','작업장 | 지반이 견고하고 아웃트리거를 받쳤는가','작업장 | 작업 반경 출입 통제와 신호수가 배치되었는가','작업장 | 가공 전선과의 이격거리가 확보되었는가')),
    SC.photos('장비 사진',2,2),SC.sign('확인',['점검자','운전원'])]),
  ()=>T('철근 배근 검측 체크리스트','품질 1','i-ruler','#7c3aed','콘크리트 타설 전 철근 배근 검측 (적합/부적합)',[
    SC.fields('검측 정보',[F('검측 위치 (동·층·부위)'),F('부재','select',['기초','기둥','벽체','보','슬래브','계단','기타']),F('도면 번호'),F('타설 예정일','date')]),
    SC.check('검측 항목',L('철근 | 철근 규격·강종이 설계도서와 일치하는가','철근 | 철근 간격·개수가 도면과 일치하는가','철근 | 이음 길이·위치가 기준에 맞는가','철근 | 정착 길이와 갈고리 형상이 적정한가','철근 | 개구부 주위 보강근이 배근되었는가','피복 | 스페이서로 피복 두께가 확보되었는가','결속 | 결속이 견고하고 철근 처짐이 없는가','기타 | 매립 배관·슬리브 위치가 확인되었는가','기타 | 거푸집 내부 이물질이 제거되었는가'),['적합','부적합','해당없음']),
    SC.photos('검측 사진',2,4),SC.text('검측 의견'),SC.sign('확인',['검측자','감리원'])]),
  ()=>T('사진대지','사진','i-camera','#0891b2','점검표 없이 사진과 설명만 모아 출력',[
    SC.fields('기본 정보',[F('공종'),F('위치')]),SC.photos('사진',2,6)])
];
const BLANK=()=>T('새 점검 양식','','i-clip','#475569','',[SC.fields('기본 정보',[F('점검 위치')]),SC.check('점검 항목',[]),SC.photos('점검 사진',2,4)]);
function makeTpl(p){return{id:'t'+rid(),name:p.name,code:p.code,color:p.color,icon:p.icon,rev:1,sections:p.sections};}

/* 양식 정리 (가져온 파일·백업은 믿지 않고 형식을 다시 맞춤) */
const okId=v=>typeof v==='string'&&/^[0-9a-z]{1,24}$/i.test(v)?v:null;
function cleanTpl(o,keepId){
  if(!o||typeof o!=='object'||!Array.isArray(o.sections))throw new Error('양식 파일 형식이 아니에요.');
  const t={id:keepId&&okId(o.id)?o.id:'t'+rid(),name:str(o.name,60).trim()||'이름 없는 양식',code:str(o.code,20),color:COLORS.includes(o.color)?o.color:COLORS[8],icon:ICONS.some(i=>i[0]===o.icon)?o.icon:'i-clip',rev:Number.isInteger(o.rev)&&o.rev>0?o.rev:1,sections:[]};
  if(keepId&&o.hidden)t.hidden=true;
  for(const s of o.sections.slice(0,30)){if(!s||!SEC_TYPES[s.type])continue;
    const n={id:okId(s.id)||rid(),type:s.type,title:str(s.title,60)};
    if(s.type==='fields')n.fields=(Array.isArray(s.fields)?s.fields:[]).slice(0,40).map(f=>({id:okId(f&&f.id)||rid(),label:str(f&&f.label,60),kind:KINDS.some(k=>k[0]===(f&&f.kind))?f.kind:'text',opts:(Array.isArray(f&&f.opts)?f.opts:[]).slice(0,20).map(x=>str(x,30)).filter(Boolean)}));
    if(s.type==='check'){n.opts=(Array.isArray(s.opts)?s.opts:[]).slice(0,6).map(x=>str(x,12).trim()).filter(Boolean);if(n.opts.length<2)n.opts=['양호','불량','해당없음'];
      n.bad=Number.isInteger(s.bad)&&s.bad>=0&&s.bad<n.opts.length?s.bad:guessBad(n.opts);
      n.items=(Array.isArray(s.items)?s.items:[]).slice(0,300).map(i=>{const o={id:okId(i&&i.id)||rid(),cat:str(i&&i.cat,60),text:str(i&&i.text,300)};const d=str(i&&i.detail,1500);if(d)o.detail=d;return o;}).filter(i=>i.text);
      n.style=s.style==='text'?'text':'mark';n.psheet=s.psheet==='action'?'action':'grid';
      if(s.heads&&typeof s.heads==='object'){n.heads={};for(const k of ['item','detail','result','remark'])if(typeof s.heads[k]==='string'&&s.heads[k].trim())n.heads[k]=str(s.heads[k],60);}}
    if(s.type==='photos'){n.per=[1,2,3].includes(s.per)?s.per:2;n.min=Number.isInteger(s.min)?Math.max(0,Math.min(30,s.min)):4;}
    if(s.type==='sign')n.roles=(Array.isArray(s.roles)?s.roles:[]).slice(0,6).map(x=>str(x,12).trim()).filter(Boolean);
    t.sections.push(n);}
  return t;}

/* ======================= 데이터 읽기·쓰기 ======================= */
async function loadAll(){
  S.cfg=(await Sec.readJSON(P.cfg))||{};
  const tl=(await Sec.readJSON(P.tpls))?.items||[];S.tpls=[];for(const t of tl){try{S.tpls.push(cleanTpl(t,true));}catch(e){}}
  S.recs={};for(const p of await Sec.list('점검기록')){const r=await Sec.readJSON(p);const c=cleanRec(r);if(c)S.recs[c.id]=c;}
  await AI.load();
}
function cleanRec(r){
  if(!r||typeof r!=='object'||!RID.test(r.id||'')||!okId(r.tpl))return null;
  let t;try{t=cleanTpl(r.t,true);}catch(e){return null;}
  const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
  const ids=a=>(Array.isArray(a)?a:[]).filter(x=>typeof x==='string'&&RID.test(x)).slice(0,200);
  const o={id:r.id,tpl:r.tpl,t,trev:Number(r.trev)||0,date:isDate(r.date)?r.date:TODAY,site:str(r.site,60),who:str(r.who,80),status:r.status==='done'?'done':'draft',v:{},c:{},ph:{},tx:{},sg:{},created:str(r.created,40),updated:str(r.updated,40)};
  for(const [k,v] of Object.entries(obj(r.v)))if(okId(k))o.v[k]=str(v,300);
  for(const [k,v] of Object.entries(obj(r.c)))if(okId(k)){const c=obj(v);o.c[k]={r:Number.isInteger(c.r)&&c.r>=0&&c.r<6?c.r:null,n:str(c.n,300),ph:ids(c.ph),an:str(c.an,300),aph:ids(c.aph),ad:!!c.ad};}
  for(const [k,v] of Object.entries(obj(r.ph)))if(okId(k))o.ph[k]=(Array.isArray(v)?v:[]).filter(p=>p&&RID.test(p.id||'')).slice(0,200).map(p=>({id:p.id,cap:str(p.cap,200)}));
  for(const [k,v] of Object.entries(obj(r.tx)))if(okId(k))o.tx[k]=str(v,4000);
  for(const [k,v] of Object.entries(obj(r.sg)))if(okId(k)){o.sg[k]={};for(const [role,id] of Object.entries(obj(v)))if(typeof id==='string'&&RID.test(id))o.sg[k][str(role,12)]=id;}
  return o;}
async function guard(fn,okMsg){try{await fn();if(okMsg)setStatus(okMsg,3000);return true;}catch(e){console.error(e);
  setStatus(e.name==='NotAllowedError'?'폴더 쓰기 권한이 없습니다. 잠근 뒤 폴더를 다시 연결하세요.':e.name==='QuotaExceededError'?'저장 공간이 부족합니다. 오래된 기록을 백업 후 지우세요.':'저장하지 못했습니다: '+(e.message||e.name));return false;}}
let tplT=null;
function saveTpls(now){clearTimeout(tplT);const go=()=>guard(()=>Sec.writeJSON(P.tpls,{items:S.tpls,updated:new Date().toISOString()}));if(now)return go();tplT=setTimeout(go,600);}
const recTimers=new Map();
function saveRecNow(r){clearTimeout(recTimers.get(r.id));recTimers.delete(r.id);return guard(()=>Sec.writeJSON(P.rec(r.id),r)).then(ok=>{const s=$('savedInd');if(s&&S.cur[r.tpl]===r.id)s.textContent=ok?'✓ 저장됨 '+new Date().toTimeString().slice(0,5):'⚠ 저장 실패';return ok;});}
function dirty(r){r.updated=new Date().toISOString();const s=$('savedInd');if(s)s.textContent='저장 중…';clearTimeout(recTimers.get(r.id));recTimers.set(r.id,setTimeout(()=>saveRecNow(r),700));schedulePreview();}
async function flushAll(){await AI.flush();for(const id of [...recTimers.keys()]){const r=S.recs[id];if(r)await saveRecNow(r);}if(tplT){clearTimeout(tplT);tplT=null;await saveTpls(true);}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&Sec.isOpen())flushAll();});

/* ======================= 사진 =======================
   찍거나 고른 사진 → 이 기기 안에서 가로 최대 1600px로 줄이고 다시 그려(EXIF·GPS 제거) → (선택) 날짜·항목 글자 → 암호화 저장 */
const URLS=new Map(),URLOK=new Map();
function purl(id){if(!URLS.has(id))URLS.set(id,Sec.readBlob(P.photo(id),'image/jpeg').then(b=>{if(!b)return null;const u=URL.createObjectURL(b);URLOK.set(id,u);return u;}).catch(()=>null));return URLS.get(id);}
function pimg(id,alt){const im=h('img',{alt:alt||'',decoding:'async'});const ok=URLOK.get(id);if(ok)im.src=ok;else purl(id).then(u=>{if(u)im.src=u;});return im;}
async function delPhoto(id){const u=URLOK.get(id);if(u)URL.revokeObjectURL(u);URLS.delete(id);URLOK.delete(id);try{await Sec.remove(P.photo(id));}catch(e){console.error(e);}}
function newPid(){return TODAY.replace(/-/g,'')+'-'+rid();}
function loadImage(file){
  if(window.createImageBitmap)return createImageBitmap(file,{imageOrientation:'from-image'}).catch(()=>viaImg());
  return viaImg();
  function viaImg(){return new Promise((res,rej)=>{const u=URL.createObjectURL(file);const im=new Image();im.onload=()=>{URL.revokeObjectURL(u);res(im);};im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('사진을 읽지 못했어요. (JPG·PNG 사진만 가능)'));};im.src=u;});}
}
async function processImage(file,label,opts){
  if(!/^image\//.test(file.type||'image/'))throw new Error('사진 파일이 아니에요.');
  if(file.size>40*1024*1024)throw new Error('사진이 너무 커요. (40MB 이하)');
  const bmp=await loadImage(file);const W0=bmp.width,H0=bmp.height,k=Math.min(1,1600/Math.max(W0,H0));
  const W=Math.max(1,Math.round(W0*k)),H=Math.max(1,Math.round(H0*k));
  const c=h('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);g.drawImage(bmp,0,0,W,H);if(bmp.close)bmp.close();
  if(S.cfg.stamp!==false&&!(opts&&opts.stamp===false)){const now=new Date();
    const lines=[S.cfg.site||'',`${iso(now)} (${DOW[now.getDay()]}) ${pad(now.getHours())}:${pad(now.getMinutes())}`,label||''].map(s=>s.trim()).filter(Boolean);
    const fs=Math.max(13,Math.round(Math.min(W,H)*0.035)),lh=Math.round(fs*1.35),padd=Math.round(fs*.55);
    g.font=`600 ${fs}px "Malgun Gothic","Apple SD Gothic Neo",sans-serif`;g.textBaseline='top';
    const cut=s=>{let t=s;while(t.length>4&&g.measureText(t).width>W-padd*4)t=t.slice(0,-2);return t===s?s:t+'…';};
    const ls=lines.map(cut),bw=Math.min(W-padd*2,Math.max(...ls.map(s=>g.measureText(s).width))+padd*2),bh=ls.length*lh+padd*1.4;
    g.fillStyle='rgba(0,0,0,.58)';g.fillRect(padd,H-bh-padd,bw,bh);g.fillStyle='#fff';ls.forEach((s,i)=>g.fillText(s,padd*2,H-bh-padd+padd*.7+i*lh));}
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',0.82));if(!blob)throw new Error('사진을 저장하지 못했어요.');
  const id=newPid();await Sec.writeBlob(P.photo(id),blob);const u=URL.createObjectURL(blob);URLOK.set(id,u);URLS.set(id,Promise.resolve(u));return id;}
/* 카메라(휴대폰은 바로 촬영 화면) 또는 앨범에서 여러 장 */
function pickPhotos(camera,label,onIds){
  const inp=h('input',{type:'file',accept:'image/*',hidden:true});if(camera)inp.setAttribute('capture','environment');else inp.multiple=true;
  inp.onchange=async()=>{const files=[...inp.files];inp.remove();if(!files.length)return;const ids=[];
    for(let i=0;i<files.length;i++){setStatus(`사진 저장 중… (${i+1}/${files.length})`);try{ids.push(await processImage(files[i],label));}catch(e){setStatus(e.message,5000);}}
    if(ids.length){await onIds(ids);setStatus(`사진 ${ids.length}장을 넣었습니다.`,2500);}};
  document.body.append(inp);inp.click();}
function photoButtons(label,onIds,small){
  return [h('button',{type:'button',class:'cam'+(small?' sm':''),title:'카메라로 찍기',onclick:()=>pickPhotos(true,label,onIds)},icon('i-camera'),small?'':' 촬영'),
    h('button',{type:'button',class:'cam'+(small?' sm':''),title:'앨범·파일에서 고르기',onclick:()=>pickPhotos(false,label,onIds)},icon('i-image'),small?'':' 앨범')];}
function viewPhoto(id,cap){const v=$('vImg');v.removeAttribute('src');purl(id).then(u=>{if(u)v.src=u;});$('vCap').textContent=cap||'';$('dView').showModal();}
function thumbs(list,rec,label,onChange){
  return h('div',{class:'thumbs'},...list.map((id,i)=>h('div',{class:'th'},h('button',{type:'button',class:'img',title:'크게 보기',onclick:()=>viewPhoto(id,label)},pimg(id)),
    armed(h('button',{type:'button',class:'x',title:'사진 지우기'},'✕'),'✕','?',async()=>{list.splice(i,1);await delPhoto(id);dirty(rec);onChange();}))));}

/* ======================= 점검 기록 ======================= */
const tplOf=id=>S.tpls.find(t=>t.id===id);
const recsOf=tid=>Object.values(S.recs).filter(r=>r.tpl===tid).sort((a,b)=>(b.date+b.created).localeCompare(a.date+a.created));
function curRec(tpl){const r=S.recs[S.cur[tpl.id]];if(!r)return null;
  if(r.status==='draft'&&r.trev!==tpl.rev){r.t=clone(tpl);r.trev=tpl.rev;dirty(r);}   // 작성 중인 기록은 고친 양식을 따라감
  return r;}
async function newRecord(tpl){const now=new Date();const id=TODAY.replace(/-/g,'')+'-'+rid();
  const last=recsOf(tpl.id)[0];
  const r={id,tpl:tpl.id,t:clone(tpl),trev:tpl.rev,date:TODAY,site:(last&&last.site)||S.cfg.site||'',who:(last&&last.who)||S.cfg.inspector||'',status:'draft',v:{},c:{},ph:{},tx:{},sg:{},created:now.toISOString(),updated:now.toISOString()};
  S.recs[id]=r;S.cur[tpl.id]=id;S.tab[tpl.id]='write';await saveRecNow(r);refresh();window.scrollTo(0,0);}
function recPhotoIds(r){const a=[];for(const c of Object.values(r.c))a.push(...(c.ph||[]),...(c.aph||[]));for(const l of Object.values(r.ph))a.push(...l.map(p=>p.id));for(const o of Object.values(r.sg))a.push(...Object.values(o));return a;}
async function deleteRecord(r){await flushAll();for(const id of recPhotoIds(r))await delPhoto(id);await guard(()=>Sec.remove(P.rec(r.id)));delete S.recs[r.id];if(S.cur[r.tpl]===r.id)delete S.cur[r.tpl];}
function recStats(r){let bad=0,open=0,set=0,tot=0,ph=0;
  for(const s of r.t.sections){if(s.type==='check')for(const it of s.items){tot++;const c=r.c[it.id];if(!c)continue;if(c.r!=null)set++;if(c.r===s.bad){bad++;if(!c.ad)open++;}ph+=c.ph.length+c.aph.length;}
    else if(s.type==='photos')ph+=(r.ph[s.id]||[]).length;}
  return{bad,open,set,tot,ph};}
const kd=s=>isDate(s)?`${s.slice(0,4)}. ${+s.slice(5,7)}. ${+s.slice(8,10)}.`:'';
function nums(s){const hasCat=s.items.some(i=>i.cat);let ci=0,k=0,cat=null;return s.items.map((it,i)=>{if(!hasCat)return String(i+1);if(it.cat!==cat){cat=it.cat;ci++;k=0;}k++;return ci+'-'+k;});}
function allSites(){const a=new Set();if(S.cfg.site)a.add(S.cfg.site);for(const r of Object.values(S.recs))if(r.site)a.add(r.site);return[...a];}
function recLabel(r){const s=r.t.sections.find(x=>x.type==='fields');if(!s)return'';return s.fields.map(f=>r.v[f.id]).filter(Boolean).slice(0,2).join(' · ');}
function statusChips(r){const st=recStats(r);return[r.status==='done'?h('span',{class:'chip c-ok',text:'완료'}):h('span',{class:'chip c-warn',text:'작성 중'}),
  st.bad?h('span',{class:'chip '+(st.open?'c-bad':'c-info'),text:st.open?`지적 ${st.bad} · 미조치 ${st.open}`:`지적 ${st.bad} · 조치완료`}):null,
  st.ph?h('span',{class:'chip c-mute',text:`사진 ${st.ph}`}):null];}

/* ======================= AI 현장 사진대지 (ai.js · ai-core.js) ======================= */
const AI=window.SIAiInit({h,icon,sel,armed,setStatus,download,Sec,S,processImage,pimg,delPhoto,viewPhoto,guard,P,rid,TODAY,menu:()=>renderMenu()});
try{delete window.SIAiInit;}catch(e){}

/* ======================= 화면 뼈대 ======================= */
const AI_TITLE='안전보건목표 추진과제 성과측정표',AI_COLOR='#2f5fd0';
const route=()=>{if(location.hash==='#ai')return{page:'ai'};const m=location.hash.match(/^#f-(t[0-9a-z]+)$/i);const t=m&&tplOf(m[1]);return t?{page:'tpl',tpl:t}:{page:'home'};};
function go(hash){if(location.hash===hash)refresh();else location.hash=hash;}
function renderMenu(){const nav=$('menu');nav.replaceChildren();const r=route();
  nav.append(h('div',{class:'grp',text:'점검 양식'}));
  const un=AI.unconfirmed();nav.append(h('a',{href:'#ai','aria-current':r.page==='ai'?'page':null,title:AI_TITLE},h('i',{class:'dotc',style:'background:'+AI_COLOR}),h('span',{class:'t wrap',text:AI_TITLE}),un?h('span',{class:'badge',title:'확인 전 사진',text:un}):null));
  for(const t of S.tpls){if(t.hidden)continue;const n=recsOf(t.id).filter(x=>x.status==='draft').length;
    nav.append(h('a',{href:'#f-'+t.id,'aria-current':r.tpl===t?'page':null,title:t.name},h('i',{class:'dotc',style:`background:${t.color}`}),h('span',{class:'t',text:t.name}),n?h('span',{class:'badge',title:'작성 중',text:n}):null));}
  nav.append(h('button',{type:'button',class:'add',onclick:openAdd},icon('i-plus'),'양식 추가'));
  const hid=S.tpls.filter(t=>t.hidden);if(hid.length){nav.append(h('div',{class:'grp',text:'숨긴 양식'}));for(const t of hid)nav.append(h('a',{href:'#f-'+t.id,'aria-current':r.tpl===t?'page':null,style:'opacity:.55'},h('i',{class:'dotc',style:`background:${t.color}`}),h('span',{class:'t',text:t.name})));}}
function renderChrome(){const r=route();
  $('sbSite').textContent=S.cfg.site||'현장명 미입력';$('sbWho').textContent=[S.cfg.company,S.cfg.inspector].filter(Boolean).join(' · ');
  const f=$('sbFolder');f.replaceChildren(h('i',{class:Sec.mode()==='fs'?'':'off'}),h('span',{text:Sec.mode()==='fs'?`🔒 암호화 저장 · 폴더 ${Sec.folderName()}`:'🔒 암호화 저장 · 이 브라우저 안 (백업 필요)'}));
  const acts=[];
  $('btnBack').hidden=r.page==='home';
  if(r.page==='home'){$('topTitle').textContent=S.cfg.site||'건설현장 점검';$('topSub').textContent='점검할 양식을 고르세요';$('topIcon').setAttribute('href','#i-helmet');$('topIc').style.background='';
    acts.push(h('button',{class:'phone',onclick:()=>$('btnLock').click()},'🔒 잠그기'));}
  else if(r.page==='ai'){$('topTitle').textContent=AI_TITLE;$('topSub').textContent='사진 → AI 초안 → 확인 → 엑셀';$('topIcon').setAttribute('href','#i-camera');$('topIc').style.background=AI_COLOR;
    acts.push(h('button',{class:'primary',onclick:()=>AI.exportFile('xlsx')},icon('i-doc'),'엑셀 저장'),h('button',{onclick:()=>AI.exportFile('pdf')},icon('i-doc'),'PDF 저장'));}
  else{const t=r.tpl,rec=curRec(t);$('topTitle').textContent=t.name;$('topSub').textContent=[t.code,`점검 ${recsOf(t.id).length}건`,rec?`${rec.date} 기록 ${rec.status==='done'?'(완료)':'(작성 중)'}`:''].filter(Boolean).join(' · ');
    $('topIcon').setAttribute('href','#'+t.icon);$('topIc').style.background=t.color;
    if(rec||S.tab[t.id]==='list')acts.push(h('button',{class:'primary',onclick:()=>newRecord(t)},icon('i-plus'),'새 점검'));
    acts.push(h('button',{onclick:printNow},icon('i-print'),rec?'인쇄 / PDF':'빈 양식 인쇄'));}
  acts.push(h('button',{class:'rld',title:'새로고침','aria-label':'새로고침',onclick:reloadNow},'↻'));
  $('topActs').replaceChildren(...acts);}
/* 새로고침은 이 버튼으로만 (당겨서 새로고침은 index.html에서 끔). 쓰던 내용을 먼저 저장 */
async function reloadNow(){if(AI.busy()){setStatus('AI가 글을 쓰고 있습니다. 끝난 뒤 새로고침하세요.',4000);return;}setStatus('저장하고 새로고침합니다…');await flushAll();location.reload();}
function refresh(){const a=document.activeElement;const fid=a&&a.id&&$('panes').contains(a)?a.id:null;
  renderMenu();renderChrome();const r=route();$('mainBody').hidden=r.page!=='tpl';$('home').hidden=r.page==='tpl';
  if(r.page==='home')renderHome($('home'));else if(r.page==='ai')AI.render($('home'));else{renderWork(r.tpl);renderPreviewOnly();}
  if(fid){const n=$(fid);if(n)n.focus();}}
function rerenderPane(){const y=window.scrollY;const r=route();if(r.page!=='tpl')return;renderWork(r.tpl);renderPreviewOnly();window.scrollTo(0,y);}
window.addEventListener('hashchange',()=>{if(Sec.isOpen()){refresh();window.scrollTo(0,0);}});
let pvT=null;function schedulePreview(){clearTimeout(pvT);pvT=setTimeout(renderPreviewOnly,250);}

/* ======================= 휴대폰 앱처럼 설치 (바탕화면 아이콘) ======================= */
let instEv=null;
const isApp=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();instEv=e;});
window.addEventListener('appinstalled',()=>{instEv=null;setStatus('설치했습니다. 바탕화면의 [현장점검] 아이콘으로 여세요.',6000);});
async function install(){
  if(instEv){const e=instEv;instEv=null;e.prompt();return;}
  const ua=navigator.userAgent,ios=/iPhone|iPad|iPod/.test(ua),inapp=/KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|; wv\)/i.test(ua);
  const steps=inapp?['지금은 카카오톡 같은 다른 앱 안에서 열려 있어 설치할 수 없어요.',`화면의 메뉴(⋮ 또는 공유)에서 [다른 브라우저로 열기]를 누르세요.`,`${ios?'사파리':'크롬'}에서 열리면 이 버튼을 다시 누르세요.`]
    :ios?['사파리 화면의 공유 버튼(네모에 위 화살표)을 누르세요.','[홈 화면에 추가]를 누르세요.','오른쪽 위 [추가]를 누르세요.']
    :/SamsungBrowser/.test(ua)?['화면 아래 메뉴(≡)를 누르세요.','[현재 페이지 추가] → [홈 화면]을 누르세요.','[추가]를 누르세요.']
    :['크롬 오른쪽 위 점 세 개(⋮)를 누르세요.','[홈 화면에 추가] 또는 [앱 설치]를 누르세요.','[설치]를 누르세요.'];
  $('instSteps').replaceChildren(...steps.map(t=>h('li',{text:t})));
  $('instNote').textContent=ios||inapp?'주의: 새로 연 곳에는 지금까지의 기록이 보이지 않을 수 있어요. 기록이 있으면 먼저 [보안 설정·백업]에서 백업을 만들고, 새로 연 곳에서 복원하세요. 복원을 확인하기 전에는 여기 기록을 지우지 마세요.':'지금 쓰는 브라우저에서 설치하면 기록이 그대로 이어집니다.';
  $('dInst').showModal();}

/* ======================= 첫 화면: 양식 고르기 (휴대폰 기준) ======================= */
function renderHome(box){box.replaceChildren();
  const all=Object.values(S.recs),drafts=all.filter(r=>r.status==='draft').sort((a,b)=>b.updated.localeCompare(a.updated)),opens=[];
  for(const r of all){for(const s of r.t.sections)if(s.type==='check')for(const it of s.items){const c=r.c[it.id];if(c&&c.r===s.bad&&!c.ad)opens.push({r,it,c});}}
  const open=r=>{S.cur[r.tpl]=r.id;S.tab[r.tpl]='write';go('#f-'+r.tpl);};
  const start=t=>{const c=curRec(t);if(c&&c.status==='done')delete S.cur[t.id];S.tab[t.id]='write';go('#f-'+t.id);};
  const pick=(name,sub,ic,color,n,on)=>h('button',{type:'button',class:'pick',onclick:on},h('span',{class:'ti',style:'background:'+color},icon(ic)),h('span',{class:'pk'},h('b',{text:name}),h('small',{text:sub})),n?h('span',{class:'chip c-warn',text:n}):null,h('span',{class:'go','aria-hidden':'true',text:'›'}));
  const un=AI.unconfirmed(),row=t=>{const rs=recsOf(t.id),d=rs.filter(r=>r.status==='draft').length;return pick(t.name,rs.length?`최근 ${md(rs[0].date)} · ${rs.length}건`:'아직 기록 없음',t.icon,t.color,d?`작성 중 ${d}`:'',()=>start(t));};
  const hid=S.tpls.filter(t=>t.hidden);
  box.append(h('div',{class:'picks'},pick(AI_TITLE,'사진을 찍으면 AI가 글 초안을 써요','i-camera',AI_COLOR,un?`미확인 ${un}`:'',()=>go('#ai')),
    ...S.tpls.filter(t=>!t.hidden).map(row),h('button',{type:'button',class:'pick addt',onclick:openAdd},icon('i-plus'),'양식 추가')));
  if(hid.length)box.append(h('details',{class:'det'},h('summary',null,`숨긴 양식 ${hid.length}개`),h('div',{class:'picks'},...hid.map(row))));
  const link=(r,tx,chip)=>h('li',null,h('a',{href:'#f-'+r.tpl,onclick:e=>{e.preventDefault();open(r);}},h('span',{class:'dt',text:md(r.date)}),h('span',{class:'tx',text:tx}),chip));
  const list=(title,items)=>h('div',{class:'hcard'},h('div',{class:'hh'},h('h3',null,title)),h('ul',{class:'hlist'},...items));
  if(drafts.length)box.append(list('이어서 하기',drafts.slice(0,5).map(r=>{const t=tplOf(r.tpl);return link(r,(t?t.name:r.t.name)+(recLabel(r)?' — '+recLabel(r):''),h('span',{class:'chip c-warn',text:'작성 중'}));})));
  if(opens.length)box.append(list(`미조치 지적사항 ${opens.length}건`,opens.slice(0,12).map(o=>link(o.r,o.it.text+(o.c.n?' — '+o.c.n:''),h('span',{class:'chip c-bad',text:'미조치'})))));
  if(!isApp())box.append(h('button',{type:'button',class:'phone',onclick:install},'📲 휴대폰 앱으로 설치'));
  box.append(h('div',{class:'row2 phone hset'},h('button',{type:'button',onclick:()=>$('btnCfg').click()},'현장 정보'),h('button',{type:'button',onclick:()=>$('btnSec').click()},'보안 설정·백업')),
    h('div',{class:'small',text:Sec.mode()==='fs'?`🔒 저장 폴더 "${Sec.folderName()}"에 암호화해 저장합니다.`:'🔒 이 기기 안에만 암호화해 저장합니다. 기기를 바꾸거나 브라우저 기록을 지우면 사라지니 백업을 자주 해 주세요.'}));}

/* ======================= 양식 화면 (작성 · 기록 · 양식 편집) ======================= */
function renderWork(tpl){const tabId=S.tab[tpl.id]||'write';const tabs=$('tabs');tabs.replaceChildren();
  const n=recsOf(tpl.id).length;
  for(const [id,label] of [['write','작성'],['list',`기록 (${n})`],['edit','양식 편집']])tabs.append(h('button',{role:'tab','aria-selected':String(id===tabId),onclick:()=>{S.tab[tpl.id]=id;refresh();}},label));
  const pane=h('div',{class:'pane'});
  if(tabId==='write')renderWrite(pane,tpl);else if(tabId==='list')renderList(pane,tpl);else renderEdit(pane,tpl);
  $('panes').replaceChildren(pane);}

/* ---------- 작성 ---------- */
function renderWrite(pane,tpl){const rec=curRec(tpl);
  if(!rec){const rs=recsOf(tpl.id),dr=rs.filter(r=>r.status==='draft');
    pane.append(h('div',{class:'card'},h('h3',null,'새 점검'),h('button',{class:'primary block ib',style:'padding:14px',onclick:()=>newRecord(tpl)},icon('i-plus'),'새 점검 시작')));
    if(dr.length)pane.append(h('div',{class:'card'},h('h3',null,'작성 중인 점검'),recList(dr.slice(0,8),tpl)));
    else if(rs.length)pane.append(h('div',{class:'card'},h('h3',null,'최근 점검'),recList(rs.slice(0,5),tpl)));
    return;}
  const done=rec.status==='done';
  const head=h('div',{class:'card'},h('h3',null,h('span',null,'점검 정보'),h('span',{class:'r'},...statusChips(rec))),
    h('div',{class:'row2'},h('label',{class:'f'},'현장명',h('input',{id:'rSite',value:rec.site,maxLength:60,list:'siteList',placeholder:'예: 고양창릉',oninput:e=>{rec.site=e.target.value;dirty(rec);}})),
      h('label',{class:'f'},'점검일',h('input',{type:'date',id:'rDate',value:rec.date,onchange:e=>{if(isDate(e.target.value)){rec.date=e.target.value;dirty(rec);renderChrome();}}}))),
    h('datalist',{id:'siteList'},...allSites().map(v=>h('option',{value:v}))),
    h('label',{class:'f'},'점검자 (여러 명이면 쉼표로)',h('input',{id:'rWho',value:rec.who,maxLength:80,placeholder:'예: 부장 이형준, 부장 최민석',oninput:e=>{rec.who=e.target.value;dirty(rec);}})),
    h('div',{class:'flex'},h('button',{class:done?'':'primary',onclick:async()=>{rec.status=done?'draft':'done';if(rec.status==='draft'){rec.t=clone(tpl);rec.trev=tpl.rev;}await saveRecNow(rec);refresh();setStatus(done?'다시 작성 중으로 바꿨습니다.':'점검을 완료로 표시했습니다.',3000);}},done?'작성 중으로 되돌리기':'✓ 점검 완료'),
      h('button',{onclick:()=>{delete S.cur[tpl.id];refresh();}},'닫기'),h('span',{class:'sp'}),h('span',{class:'saved',id:'savedInd',text:'✓ 저장됨'}),
      armed(h('button',{class:'danger sm'},'삭제'),'삭제','한 번 더 누르면 삭제',async()=>{await deleteRecord(rec);refresh();setStatus('점검 기록과 사진을 삭제했습니다.',3000);})),
    done?h('div',{class:'small',text:'완료된 점검입니다. 고치면 바로 저장되고, 양식을 바꿔도 이 기록은 작성 당시 양식 그대로 남아요.'}):null);
  pane.append(head);
  for(const s of rec.t.sections)pane.append(secWrite(s,rec));}
function recList(list,tpl){const cur=S.cur[tpl.id];
  return h('ul',{class:'recs'},...list.map(r=>h('li',{class:r.id===cur?'on':'',onclick:()=>{S.cur[tpl.id]=r.id;S.tab[tpl.id]='write';refresh();window.scrollTo(0,0);}},
    h('div',{style:'min-width:0'},h('b',{text:`${r.date} (${dow(r.date)})`}),h('span',{class:'s',text:[r.site,r.who,recLabel(r)].filter(Boolean).join(' · ')||' '})),h('div',{class:'chips'},...statusChips(r)))));}
function secWrite(s,rec){const card=h('div',{class:'card'});const title=s.title||SEC_TYPES[s.type];
  if(s.type==='fields'){card.append(h('h3',null,title));const g=h('div',{class:'row2'});
    for(const f of s.fields){const v=rec.v[f.id]||'',set=x=>{rec.v[f.id]=x;dirty(rec);};let inp;
      if(f.kind==='select'){inp=sel([['','선택'],...f.opts.map(o=>[o,o])],v,set);if(v&&!f.opts.includes(v))inp.append(h('option',{value:v},v)),inp.value=v;}
      else inp=h('input',{type:f.kind==='date'?'date':'text',inputMode:f.kind==='number'?'decimal':null,value:v,maxLength:300,oninput:e=>set(e.target.value)});
      inp.id='v_'+f.id;g.append(h('label',{class:'f'},f.label||'(이름 없음)',inp));}
    card.append(s.fields.length?g:h('div',{class:'empty',text:'칸이 없어요. [양식 편집]에서 추가하세요.'}));return card;}
  if(s.type==='check'){const unset=s.items.filter(it=>!rec.c[it.id]||rec.c[it.id].r==null);
    card.append(h('h3',null,h('span',null,title),h('span',{class:'r'},h('span',{class:'small',text:`${s.items.length-unset.length}/${s.items.length}`}),
      h('button',{class:'sm',onclick:()=>{let n=0;for(const it of s.items){const c=cget(rec,it.id);if(c.r==null){c.r=0;n++;}}if(n){dirty(rec);rerenderPane();}setStatus(n?`${n}개 항목을 '${s.opts[0]}'(으)로 표시했습니다.`:'남은 항목이 없어요.',2500);}},`남은 항목 모두 '${s.opts[0]}'`))));
    if(!s.items.length){card.append(h('div',{class:'empty',text:'점검 항목이 없어요. [양식 편집]에서 항목을 넣으세요.'}));return card;}
    const no=nums(s);let cat=null,ci=0;s.items.forEach((it,i)=>{if(it.cat&&it.cat!==cat){cat=it.cat;ci++;card.append(h('div',{class:'cat',text:ci+'. '+cat}));}card.append(checkItem(s,it,no[i],rec));});return card;}
  if(s.type==='photos'){const list=rec.ph[s.id]||(rec.ph[s.id]=[]);const grid=h('div',{class:'pgrid'});
    const draw=()=>{grid.replaceChildren(...list.map((p,i)=>h('div',{class:'pc'},h('button',{type:'button',class:'img',onclick:()=>viewPhoto(p.id,p.cap)},pimg(p.id)),
      h('div',{class:'bar'},h('input',{value:p.cap,id:'cap_'+p.id,placeholder:'사진 설명',maxLength:200,oninput:e=>{p.cap=e.target.value;dirty(rec);}}),
        h('button',{type:'button',title:'앞으로',disabled:i===0,onclick:()=>{list.splice(i-1,0,list.splice(i,1)[0]);dirty(rec);draw();}},'◀'),
        armed(h('button',{type:'button',class:'danger',title:'지우기'},'✕'),'✕','삭제?',async()=>{list.splice(i,1);await delPhoto(p.id);dirty(rec);draw();})))));
      cnt.textContent=list.length+'장';};
    const cnt=h('span',{class:'small'});
    card.append(h('h3',null,h('span',null,title),cnt),h('div',{class:'row2'},...photoButtons(title,async ids=>{for(const id of ids)list.push({id,cap:''});dirty(rec);draw();})),grid);draw();return card;}
  if(s.type==='text'){card.append(h('h3',null,title),h('textarea',{id:'tx_'+s.id,rows:4,maxLength:4000,value:rec.tx[s.id]||'',placeholder:'내용을 입력하세요',oninput:e=>{rec.tx[s.id]=e.target.value;dirty(rec);}}));return card;}
  if(s.type==='sign'){const o=rec.sg[s.id]||(rec.sg[s.id]={});card.append(h('h3',null,title),h('div',{class:'signs'},...s.roles.map(role=>h('button',{type:'button',class:'sgb',onclick:()=>openSign(role,async id=>{if(o[role])await delPhoto(o[role]);if(id)o[role]=id;else delete o[role];dirty(rec);rerenderPane();})},
    h('span',{text:role}),h('i',null,o[role]?pimg(o[role],role+' 서명'):'눌러서 서명')))));return card;}
  return card;}
function cget(rec,id){return rec.c[id]||(rec.c[id]={r:null,n:'',ph:[],an:'',aph:[],ad:false});}
function checkItem(s,it,i,rec){const c=rec.c[it.id]||{r:null,n:'',ph:[],an:'',aph:[],ad:false};
  const box=h('div',{class:'ci'+(c.r===s.bad?' bad':'')});
  const draw=()=>{const c=rec.c[it.id]||{r:null,n:'',ph:[],an:'',aph:[],ad:false};box.className='ci'+(c.r===s.bad?' bad':'');box.replaceChildren(...[
    h('div',{class:'q'},h('b',{text:i}),h('span',{text:it.text})),
    it.detail?h('details',{class:'det'},h('summary',null,s.heads&&s.heads.detail?s.heads.detail.replace(/\s+/g,' '):'판정 기준 보기'),h('div',{text:it.detail})):null,
    h('div',{class:'seg'},...s.opts.map((o,k)=>h('button',{type:'button',class:k===s.bad?'b':(/해당|N\/?A/i.test(o)?'na':''),'aria-pressed':String(c.r===k),onclick:()=>{const cc=cget(rec,it.id);cc.r=cc.r===k?null:k;dirty(rec);draw();}},o))),
    h('div',{class:'flex'},h('input',{id:'n_'+it.id,value:c.n,maxLength:300,placeholder:c.r===s.bad?'부적합 내용 (무엇이 문제인지)':(s.psheet==='action'?'사진 설명 (예: 소화기 배치 상태 양호)':'비고'),style:'flex:1;min-width:140px',oninput:e=>{cget(rec,it.id).n=e.target.value;dirty(rec);}}),
      ...photoButtons(it.text,async ids=>{cget(rec,it.id).ph.push(...ids);dirty(rec);draw();},true)),
    c.ph.length?thumbs(c.ph,rec,it.text,draw):null,
    c.r===s.bad?h('div',{class:'act'},h('div',{class:'flex'},h('span',{class:'lab',text:'조치'}),h('span',{class:'sp'}),h('label',{class:'ck'},h('input',{type:'checkbox',checked:c.ad,onchange:e=>{cget(rec,it.id).ad=e.target.checked;dirty(rec);renderMenu();}}),'조치 완료')),
      h('div',{class:'flex'},h('input',{id:'an_'+it.id,value:c.an,maxLength:300,placeholder:'조치 내용',style:'flex:1;min-width:140px',oninput:e=>{cget(rec,it.id).an=e.target.value;dirty(rec);}}),
        ...photoButtons('[조치] '+it.text,async ids=>{cget(rec,it.id).aph.push(...ids);dirty(rec);draw();},true)),
      c.aph.length?thumbs(c.aph,rec,'[조치] '+it.text,draw):null):null].filter(Boolean));};
  draw();return box;}

/* ---------- 기록 ---------- */
function renderList(pane,tpl){
  const all=recsOf(tpl.id),q=S.q.trim().toLowerCase();
  const list=all.filter(r=>(!S.month||r.date.startsWith(S.month))&&(!q||[r.date,r.site,r.who,recLabel(r),...Object.values(r.tx)].join(' ').toLowerCase().includes(q)));
  pane.append(h('div',{class:'card'},h('h3',null,'점검 기록'),
    h('div',{class:'row2'},h('label',{class:'f'},'월',h('input',{type:'month',id:'lMonth',value:S.month,onchange:e=>{S.month=e.target.value;rerenderPane();}})),
      h('label',{class:'f'},'검색',h('input',{id:'lQ',value:S.q,placeholder:'현장·점검자·위치',oninput:e=>{S.q=e.target.value;clearTimeout(renderList.t);renderList.t=setTimeout(()=>{rerenderPane();const n=$('lQ');if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length);}},250);}}))),
    list.length?recList(list,tpl):h('div',{class:'empty',text:all.length?'조건에 맞는 기록이 없어요.':'아직 기록이 없어요. [새 점검]으로 시작하세요.'}),
    h('div',{class:'small',text:`전체 ${all.length}건 · 작성 중 ${all.filter(r=>r.status==='draft').length}건`})));}

/* ---------- 양식 편집 ---------- */
function tplChanged(tpl,full){tpl.rev=(tpl.rev||1)+1;saveTpls();if(full)rerenderPane();else{schedulePreview();renderMenu();renderChrome();}}
function renderEdit(pane,tpl){
  const nRec=recsOf(tpl.id).length;
  pane.append(h('div',{class:'hint',text:'여기서 고친 양식은 새 점검과 작성 중인 점검에 바로 적용됩니다. 완료된 점검은 작성 당시 양식 그대로 남아요. 오른쪽 미리보기로 인쇄 모양을 확인하세요.'}));
  const idx=S.tpls.indexOf(tpl);
  const mv=d=>{const j=idx+d;if(j<0||j>=S.tpls.length)return;S.tpls.splice(idx,1);S.tpls.splice(j,0,tpl);saveTpls();refresh();};
  pane.append(h('div',{class:'card'},h('h3',null,'양식 정보'),
    h('label',{class:'f'},'양식 이름 (목록·문서 제목)',h('input',{id:'eName',value:tpl.name,maxLength:60,oninput:e=>{tpl.name=e.target.value.trim()||'이름 없는 양식';tplChanged(tpl);}})),
    h('div',{class:'row2'},h('label',{class:'f'},'양식 번호 (문서 왼쪽 위 칸)',h('input',{id:'eCode',value:tpl.code,maxLength:20,placeholder:'예: 별지 1',oninput:e=>{tpl.code=e.target.value;tplChanged(tpl);}})),
      h('label',{class:'f'},'아이콘',sel(ICONS.map(i=>[i[0],i[1]]),tpl.icon,v=>{tpl.icon=v;tplChanged(tpl);}))),
    h('div',{class:'pal',role:'group','aria-label':'색'},...COLORS.map(c=>h('button',{type:'button',style:`background:${c}`,'aria-pressed':String(tpl.color===c),'aria-label':c,onclick:()=>{tpl.color=c;tplChanged(tpl,true);}}))),
    h('div',{class:'flex'},h('span',{class:'small'},'메뉴 순서'),h('button',{class:'sm',disabled:idx===0,onclick:()=>mv(-1)},'▲ 위로'),h('button',{class:'sm',disabled:idx===S.tpls.length-1,onclick:()=>mv(1)},'▼ 아래로'),h('span',{class:'sp'}),
      h('label',{class:'ck'},h('input',{type:'checkbox',checked:!!tpl.hidden,onchange:e=>{if(e.target.checked)tpl.hidden=true;else delete tpl.hidden;saveTpls();refresh();}}),'메뉴에서 숨기기'))));
  const secs=tpl.sections;
  secs.forEach((s,i)=>{const ed=h('div',{class:'sec-ed'});
    ed.append(h('div',{class:'hd'},h('span',{class:'ty',text:SEC_TYPES[s.type]}),h('input',{id:'st_'+s.id,value:s.title,maxLength:60,placeholder:SEC_TYPES[s.type]+' 제목',oninput:e=>{s.title=e.target.value;tplChanged(tpl);}}),
      h('button',{class:'sm',title:'위로',disabled:i===0,onclick:()=>{secs.splice(i-1,0,secs.splice(i,1)[0]);tplChanged(tpl,true);}},'▲'),
      h('button',{class:'sm',title:'아래로',disabled:i===secs.length-1,onclick:()=>{secs.splice(i+1,0,secs.splice(i,1)[0]);tplChanged(tpl,true);}},'▼'),
      armed(h('button',{class:'sm danger',title:'이 칸 빼기'},'✕'),'✕','빼기?',()=>{secs.splice(i,1);tplChanged(tpl,true);})));
    if(s.type==='fields'){for(const [j,f] of s.fields.entries()){const row=h('div',{class:'fld'},h('input',{id:'fl_'+f.id,value:f.label,maxLength:60,placeholder:'칸 이름 (예: 위치)',oninput:e=>{f.label=e.target.value;tplChanged(tpl);}}),
        sel(KINDS,f.kind,v=>{f.kind=v;tplChanged(tpl,true);}),armed(h('button',{class:'sm danger'},'✕'),'✕','?',()=>{s.fields.splice(j,1);tplChanged(tpl,true);}));
        if(f.kind==='select')row.append(h('input',{class:'opt',id:'fo_'+f.id,value:f.opts.join(', '),placeholder:'선택지를 쉼표로 (예: 맑음, 흐림, 비)',onchange:e=>{f.opts=e.target.value.split(',').map(x=>x.trim().slice(0,30)).filter(Boolean).slice(0,20);tplChanged(tpl);}}));
        ed.append(row);}
      ed.append(h('button',{class:'sm',onclick:()=>{if(s.fields.length>=40)return;s.fields.push(F(''));tplChanged(tpl,true);setTimeout(()=>{const n=$('fl_'+s.fields[s.fields.length-1].id);if(n)n.focus();},0);}},'+ 칸 추가'));}
    if(s.type==='check'){
      ed.append(h('div',{class:'row2'},h('label',{class:'f'},'결과 선택지 (쉼표로)',h('input',{id:'co_'+s.id,value:s.opts.join(', '),onchange:e=>{const o=e.target.value.split(',').map(x=>x.trim().slice(0,12)).filter(Boolean).slice(0,6);if(o.length<2){e.target.value=s.opts.join(', ');setStatus('선택지는 2개 이상이어야 해요.',3000);return;}s.opts=o;s.bad=guessBad(o);tplChanged(tpl,true);}})),
        h('label',{class:'f'},'지적(불량)으로 볼 선택지',sel(s.opts.map((o,k)=>[String(k),o]),String(s.bad),v=>{s.bad=Number(v);tplChanged(tpl);}))));
      ed.append(h('div',{class:'row2'},h('label',{class:'f'},'인쇄 모양',sel([['mark','결과마다 칸 (○ 표시)'],['text','결과를 글자로 한 칸 + 판정 기준']],s.style,v=>{s.style=v;tplChanged(tpl);})),
        h('label',{class:'f'},'항목 사진 인쇄',sel([['grid','사진 모음 (2장씩)'],['action','사진대지: 지적사항 | 조치 후 | 조치 내용']],s.psheet,v=>{s.psheet=v;tplChanged(tpl);}))));
      const line=it=>{const d=(it.detail||'').split('\n').map(x=>x.trim()).filter(Boolean).join(' // ');return d?`${it.cat} | ${it.text} | ${d}`:(it.cat?it.cat+' | ':'')+it.text;};
      const ta=h('textarea',{id:'ci_'+s.id,rows:Math.min(18,Math.max(5,s.items.length+1)),style:'font-size:13px;line-height:1.6;white-space:pre;overflow-x:auto',wrap:'off',value:s.items.map(line).join('\n'),placeholder:'추락 | 개구부에 덮개가 설치되어 있는가\n전기 | 분전반 및 누전차단기 | • 시험버튼 작동 시 즉각 트립 // • 정격감도전류 30mA 이하\n…',
        onchange:e=>{const old=s.items;const used=new Set();s.items=e.target.value.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,300).map(ln=>{const ps=ln.split('|');let cat='',text,detail='';
            if(ps.length===1)text=ps[0];else if(ps.length===2){cat=ps[0];text=ps[1];}else{cat=ps[0];text=ps[1];detail=ps.slice(2).join('|');}
            cat=cat.trim().slice(0,60);text=text.trim().slice(0,300);detail=detail.split('//').map(x=>x.trim()).filter(Boolean).join('\n').slice(0,1500);
            const same=old.find(o=>!used.has(o.id)&&o.text===text&&o.cat===cat)||old.find(o=>!used.has(o.id)&&o.text===text);const id=same?same.id:rid();used.add(id);const o={id,cat,text};if(detail)o.detail=detail;return o;}).filter(x=>x.text);tplChanged(tpl,true);}});
      ed.append(h('label',{class:'f'},`점검 항목 — 한 줄에 한 항목 (${s.items.length}개)`,ta),h('div',{class:'small',text:"'분류 | 점검 항목'으로 쓰면 분류별로 묶여요(번호 1-1, 1-2…). 판정 기준까지 넣으려면 '분류 | 항목 | 기준1 // 기준2'. 엑셀 양식은 [양식 추가 → 파일 가져오기]로 통째로 읽어 올 수 있어요. 칸 밖을 누르면 적용돼요."}));}
    if(s.type==='photos')ed.append(h('div',{class:'row2'},h('label',{class:'f'},'한 줄에 사진',sel([['1','1장 (크게)'],['2','2장'],['3','3장']],String(s.per),v=>{s.per=Number(v);tplChanged(tpl);})),
      h('label',{class:'f'},'인쇄 때 최소 칸 수',h('input',{type:'number',min:0,max:30,value:s.min,onchange:e=>{s.min=Math.max(0,Math.min(30,parseInt(e.target.value,10)||0));tplChanged(tpl);}}))));
    if(s.type==='sign')ed.append(h('label',{class:'f'},'서명 칸 (쉼표로)',h('input',{id:'sr_'+s.id,value:s.roles.join(', '),placeholder:'점검자, 확인자',onchange:e=>{s.roles=e.target.value.split(',').map(x=>x.trim().slice(0,12)).filter(Boolean).slice(0,6);tplChanged(tpl);}})));
    if(s.type==='text')ed.append(h('div',{class:'small',text:'자유롭게 쓰는 칸입니다. (예: 종합 의견, 지시 사항, 특기 사항)'}));
    pane.append(ed);});
  pane.append(h('div',{class:'card'},h('h3',null,'칸 추가'),h('div',{class:'addsec'},
    ...Object.entries(SEC_TYPES).map(([k,v])=>h('button',{class:'sm',onclick:()=>{if(secs.length>=30)return;secs.push(k==='fields'?SC.fields('기본 정보',[]):k==='check'?SC.check('점검 항목',[]):k==='photos'?SC.photos('사진대지',2,4):k==='text'?SC.text('의견'):SC.sign('확인'));tplChanged(tpl,true);setTimeout(()=>window.scrollTo(0,document.body.scrollHeight),0);}},'+ '+v)))));
  pane.append(h('div',{class:'card'},h('h3',null,'양식 관리'),
    h('div',{class:'flex'},h('button',{onclick:()=>exportTpl(tpl)},'양식 내보내기 (.json)'),
      h('button',{onclick:async()=>{const c=cleanTpl(clone(tpl));c.name=tpl.name+' (복사)';delete c.hidden;S.tpls.splice(idx+1,0,c);await saveTpls(true);S.tab[c.id]='edit';go('#f-'+c.id);setStatus('양식을 복사했습니다.',3000);}},'복사해서 새 양식')),
    h('div',{class:'small',text:'내보낸 양식 파일에는 양식 칸만 들어 있고 점검 기록·사진·현장명은 들어가지 않아요. 다른 현장에 보내 [양식 추가 → 양식 파일 가져오기]로 쓸 수 있습니다.'}),
    armed(h('button',{class:'danger'},'이 양식 삭제'),'이 양식 삭제',nRec?`한 번 더 누르면 양식과 기록 ${nRec}건·사진까지 삭제`:'한 번 더 누르면 삭제',async()=>{
      for(const r of recsOf(tpl.id))await deleteRecord(r);S.tpls=S.tpls.filter(t=>t!==tpl);await saveTpls(true);go('#home');setStatus('양식을 삭제했습니다.',3000);})));}
function exportTpl(tpl){const o={siteInspectTemplate:1,tpl:{name:tpl.name,code:tpl.code,color:tpl.color,icon:tpl.icon,sections:tpl.sections}};
  download(`양식_${tpl.name.replace(/[\\/:*?"<>|]/g,'_')}.json`,JSON.stringify(o,null,1),'application/json');}

/* ======================= A4 미리보기 ======================= */
function renderPreviewOnly(){const r=route();if(r.page!=='tpl')return;const tpl=r.tpl,box=$('preview');
  const editing=(S.tab[tpl.id]||'write')==='edit',rec=editing?null:curRec(tpl);box.replaceChildren();
  const head=h('div',{class:'pv-head'},h('div',{class:'l'},h('b',null,'A4 미리보기'),rec?` · ${rec.date}`:' · 빈 양식'));
  if(narrow()&&!S.pvOpen){head.append(h('button',{onclick:()=>{S.pvOpen=true;renderPreviewOnly();}},'📄 미리보기 열기'));box.append(head);return;}
  head.append(h('div',{class:'flex'},narrow()?h('button',{onclick:()=>{S.pvOpen=false;renderPreviewOnly();}},'접기'):null,h('button',{onclick:printNow},icon('i-print'),' 인쇄 / PDF')));
  box.append(head,h('div',{class:'paper-wrap'},paper(rec?rec.t:tpl,rec)));}
function paper(t,rec){if(t.sections.some(x=>x.type==='check'&&x.style==='text'))return xlPaper(t,rec);
  const p=h('div',{class:'paper'});const c=S.cfg,site=rec?(rec.site||c.site||''):'';
  if(t.code)p.append(h('div',{class:'doc-title'},h('div',{class:'no',text:t.code}),h('div',{class:'nm'},h('span',{text:t.name}),rec&&rec.status!=='done'?h('small',{text:'작성 중'}):null)));
  else p.append(h('div',{class:'doc-h',text:t.name}));
  p.append(h('table',{class:'form hd4'},h('tbody',null,
    h('tr',null,h('th',{text:'점검일시'}),h('td',{class:'c',text:rec?kd(rec.date):''}),h('th',{text:'현 장 명'}),h('td',{class:'c',text:site})),
    h('tr',null,h('th',{text:'회사 / 부서'}),h('td',{class:'c',text:c.company||''}),h('th',{text:'점 검 자'}),h('td',{class:'c',text:rec?rec.who:''})))));
  const photoTable=(cells,per)=>{const rows=[];for(let i=0;i<cells.length;i+=per)rows.push(cells.slice(i,i+per));
    return h('table',{class:'photos'},h('tbody',null,...rows.map(r=>h('tr',null,...r.map(x=>h('td',{style:`width:${100/per}%`},h('div',{class:'ph'},x.id?pimg(x.id,x.cap):h('span',null,'사진')),h('div',{class:'cap'},x.tag?h('b',{class:x.tag==='조치'?'g':'',text:`[${x.tag}]`}):null,x.cap||''))),...Array(per-r.length).fill(0).map(()=>h('td',{style:`width:${100/per}%;border:0`}))))));};
  const sheets=[];
  for(const s of t.sections){const title=s.title||SEC_TYPES[s.type];
    if(s.type==='fields'){if(!s.fields.length)continue;p.append(h('div',{class:'p-sec',text:title}));const tb=h('tbody');
      for(let i=0;i<s.fields.length;i+=2){const tr=h('tr');for(const f of s.fields.slice(i,i+2))tr.append(h('th',{text:f.label,style:'width:120px'}),h('td',{text:rec?(rec.v[f.id]||''):'',colSpan:s.fields.length-i===1?3:1}));tb.append(tr);}
      p.append(h('table',{class:'form'},tb));}
    if(s.type==='check'){const no=nums(s),hasCat=s.items.some(i=>i.cat),hd=s.heads||{},issues=[],extra=[],acts=[];
      s.items.forEach((it,i)=>{const cc=rec&&rec.c[it.id];if(!cc)return;const bad=cc.r===s.bad;
        if(bad)issues.push({no:no[i],it,cc});
        for(const id of cc.ph)extra.push({id,cap:`${no[i]}. ${it.text}${cc.n?' — '+cc.n:''}`,tag:bad?'지적':''});for(const id of cc.aph)extra.push({id,cap:`${no[i]}. ${cc.an||it.text}`,tag:'조치'});
        if(cc.ph.length||cc.aph.length)acts.push({no:no[i],it,cc,bad,res:cc.r!=null?s.opts[cc.r]:''});});
      if(s.style==='text'){
        if(!hasCat&&title)p.append(h('div',{class:'p-sec',text:title}));
        const groups=[];s.items.forEach((it,i)=>{const g=groups[groups.length-1];if(!g||g.cat!==it.cat)groups.push({cat:it.cat,list:[]});groups[groups.length-1].list.push([it,i]);});
        groups.forEach((g,gi)=>{if(hasCat)p.append(h('div',{class:'catbar',text:`${gi+1}. ${g.cat||'기타'}`}));
          p.append(h('table',{class:'form ck'},h('colgroup',null,h('col',{style:'width:7%'}),h('col',{style:'width:17%'}),h('col',{style:'width:42%'}),h('col',{style:'width:12%'}),h('col',{style:'width:22%'})),
            h('thead',null,h('tr',null,h('th',{text:'No.'}),h('th',{text:hd.item||'점 검 항 목'}),h('th',{text:hd.detail||'세부 확인 내용 및 판정 기준'}),h('th',{class:'pre',text:hd.result||`점검결과\n(${s.opts.join('/')})`}),h('th',{text:hd.remark||'부적합 내용 및 조치계획'}))),
            h('tbody',null,...g.list.map(([it,i])=>{const cc=rec&&rec.c[it.id],bad=cc&&cc.r===s.bad;
              return h('tr',null,h('td',{class:'c',text:no[i]}),h('td',{class:'c b',text:it.text}),h('td',{class:'det',text:it.detail||''}),h('td',{class:'c'+(bad?' red':''),text:cc&&cc.r!=null?s.opts[cc.r]:''}),
                h('td',{class:'det',text:bad?[cc.n,cc.an?'→ 조치: '+cc.an:''].filter(Boolean).join('\n'):''}));}))));});}
      else{p.append(h('div',{class:'p-sec',text:title}));const tb=h('tbody');let cat=null,ci=0;
        s.items.forEach((it,i)=>{const cc=rec&&rec.c[it.id];
          if(hasCat&&it.cat!==cat){cat=it.cat;ci++;tb.append(h('tr',{class:'catrow'},h('td',{colSpan:3+s.opts.length,text:`${ci}. ${cat||'기타'}`})));}
          tb.append(h('tr',null,h('td',{class:'c',text:no[i],style:'width:40px'}),h('td',null,it.text,it.detail?h('div',{class:'det',style:'color:#555c6b;margin-top:2px',text:it.detail}):null),...s.opts.map((o,k)=>h('td',{class:'o'+(k===s.bad?' b':''),text:cc&&cc.r===k?'○':''})),h('td',{text:cc?cc.n:'',style:'width:150px;font-size:11.5px'})));});
        p.append(h('table',{class:'form'},h('thead',null,h('tr',null,h('th',{text:'No',style:'width:40px;padding:6px 2px'}),h('th',{text:hd.item||'점검 내용'}),...s.opts.map(o=>h('th',{class:'o',text:o})),h('th',{text:'비고',style:'width:150px'}))),tb));
        if(issues.length){p.append(h('div',{class:'p-sec',text:'지적사항 및 조치'}),h('table',{class:'form'},h('thead',null,h('tr',null,h('th',{text:'No',style:'width:40px;padding:6px 2px'}),h('th',{text:'점검 항목'}),h('th',{text:'지적 내용'}),h('th',{text:'조치 내용'}),h('th',{text:'조치',style:'width:60px'}))),
          h('tbody',null,...issues.map(x=>h('tr',null,h('td',{class:'c',text:x.no}),h('td',{text:x.it.text,style:'font-size:11.5px'}),h('td',{text:x.cc.n}),h('td',{text:x.cc.an}),h('td',{class:'c',text:x.cc.ad?'완료':'미조치',style:x.cc.ad?'':'color:#c8372d;font-weight:700'}))))));}}
      if(s.psheet==='action')sheets.push({t,rec,acts});
      else if(extra.length)p.append(h('div',{class:'p-sec',text:title+' 사진'}),photoTable(extra,2));}
    if(s.type==='photos'){const list=rec?(rec.ph[s.id]||[]):[];if(!list.length&&!s.min&&rec)continue;
      const cells=list.map(x=>({id:x.id,cap:x.cap}));while(cells.length<s.min)cells.push({});
      p.append(h('div',{class:'p-sec',text:title}),cells.length?photoTable(cells,s.per):h('div',{class:'p-empty',text:'사진 없음'}));}
    if(s.type==='text'){p.append(h('div',{class:'p-sec',text:title}),h('table',{class:'form'},h('tbody',null,h('tr',null,h('td',{class:'pre',text:rec?(rec.tx[s.id]||''):''})))));}
    if(s.type==='sign'&&s.roles.length){const o=rec&&rec.sg[s.id]||{};p.append(h('div',{class:'sign'},...s.roles.map(r=>h('div',null,h('span',{text:r}),h('i',null,o[r]?pimg(o[r],r+' 서명'):null)))));}}
  for(const sh of sheets)p.append(actionSheet(sh));
  return p;}
/* ======================= 엑셀 양식과 같은 치수로 출력 =======================
   받은 '현장 화재·전기안전 통합점검' 엑셀의 인쇄 설정을 그대로 씀
   · 체크리스트: A4 가로, 여백 좌우 0.236in · 위아래 0.748in, 100%, 바닥글 '페이지 N'
     열 너비(엑셀 문자 폭 × 8px) A 8.89 · B 21.66 · C 54.78 · D 15.78 · E 29.89 → mm, 행 높이(pt) 그대로
   · 사진대지: A4 세로, 93% 배율, 가운데 정렬, 첫 장 4칸 · 다음 장부터 5칸 (한 칸 = 26.1pt × 6줄) */
const XW=[8.88671875,21.6640625,54.77734375,15.77734375,29.88671875].map(w=>w*8*25.4/96);   // mm
function xlPaper(t,rec){const doc=h('div',{class:'xdoc'}),c=S.cfg,site=rec?(rec.site||c.site||''):'';
  const L=h('div',{class:'xs land'});doc.append(L);
  const W=(a,b)=>XW.slice(a,b+1).reduce((x,y)=>x+y,0).toFixed(2)+'mm';
  const row=(hpt,...cells)=>h('div',{class:'xr','data-h':hpt,style:`height:${hpt}pt`},...cells),top=r=>(r.classList.add('xtop'),r);
  const cell=(a,b,cls,text)=>h('div',{class:'xc '+(cls||''),style:`width:${W(a,b)}`},h('span',{text:text==null?'':String(text)}));
  // 1. 제목
  L.append(row(39.95,cell(0,4,'ttl',t.name)),row(15));
  // 2. 머리 정보: 점검일시 | 값 | 현장명 | 값 / 점검 구분 | 값 | 점검자 | 값 (기본정보 칸은 여기에 들어감)
  const fs=[];for(const s of t.sections)if(s.type==='fields')for(const f of s.fields)fs.push([f.label,rec?(rec.v[f.id]||''):'']);
  const pairs=[['점검일시',rec?kd(rec.date):''],['현 장 명',site]];
  if(fs.length){pairs.push(fs[0],['점 검 자',rec?rec.who:'']);for(const f of fs.slice(1))pairs.push(f);}else pairs.push(['점 검 자',rec?rec.who:''],['','']);
  for(let i=0;i<pairs.length;i+=2){const a=pairs[i],b=pairs[i+1]||['',''];L.append((i?x=>x:top)(row(24.95,cell(0,0,'lab bd',a[0]),cell(1,1,'val bd',a[1]),cell(2,2,'lab bd',b[0]),cell(3,4,'val bd',b[1]))));}
  L.append(row(15));
  // 3. 분류마다: 남색 띠 · 머리글 · 항목 (행 사이 빈 줄 15pt)
  const acts=[];
  t.sections.filter(x=>x.type==='check').forEach(s=>{const no=nums(s),hd=s.heads||{};const groups=[];
    s.items.forEach((it,i)=>{const g=groups[groups.length-1];if(!g||g.cat!==it.cat)groups.push({cat:it.cat,list:[]});groups[groups.length-1].list.push([it,i]);
      const cc=rec&&rec.c[it.id];if(cc&&(cc.ph.length||cc.aph.length))acts.push({it,cc,bad:cc.r===s.bad,res:cc.r!=null?s.opts[cc.r]:''});});
    groups.forEach((g,gi)=>{if(gi)L.append(row(15));
      L.append(top(row(24.95,cell(0,4,'bar bd',`${gi+1}. ${g.cat||s.title||'점검 항목'}`))),
        row(30,cell(0,0,'hd bd','No.'),cell(1,1,'hd bd',hd.item||'점 검 항 목'),cell(2,2,'hd bd',hd.detail||'세부 확인 내용 및 판정 기준'),cell(3,3,'hd bd',hd.result||`점검결과\n(${s.opts.join('/')})`),cell(4,4,'hd bd',hd.remark||'부적합 내용 및 조치계획')));
      for(const [it,i] of g.list){const cc=rec&&rec.c[it.id],bad=cc&&cc.r===s.bad;
        L.append(row(50.1,cell(0,0,'no bd',no[i]),cell(1,1,'it bd',it.text),cell(2,2,'tx bd',it.detail||''),cell(3,3,'rs bd',cc&&cc.r!=null?s.opts[cc.r]:''),cell(4,4,'tx bd',bad?cc.n:'')));}});
    L.append(row(15));});
  for(const s of t.sections){
    if(s.type==='text'){L.append(top(row(24.95,cell(0,4,'bar bd',s.title||'의견'))),h('div',{class:'xr auto','data-h':50.1},h('div',{class:'xc tx bd',style:`width:${W(0,4)};min-height:50.1pt`},h('span',{text:rec?(rec.tx[s.id]||''):''}))),row(15));}
    if(s.type==='photos'&&rec)for(const p of rec.ph[s.id]||[])acts.push({it:{text:s.title||'사진'},cc:{ph:[p.id],aph:[],n:p.cap},bad:false,res:'양호',one:true});}
  // 엑셀처럼 쪽 나누기: 행 높이를 더해 인쇄 영역(가로 A4 210mm − 위아래 여백 0.748in×2 ≈ 487.2pt)을 넘는 행부터 다음 쪽
  {let acc=0;for(const r of L.children){const hh=+r.dataset.h||0;if(acc&&acc+hh>487.2){r.classList.add('pbrk');acc=0;}acc+=hh;}}
  // 4. 사진대지
  const rows=[];
  for(const a of acts){const cc=a.cc;
    if(a.bad){const n=Math.max(cc.ph.length,cc.aph.length,1);for(let k=0;k<n;k++)rows.push([cc.ph[k],cc.aph[k],k?'':`▷조치 전\n- ${cc.n||a.it.text}\n\n▶조치 후\n- ${cc.an||(cc.ad?'조치 완료':'(조치 예정)')}`]);}
    else{const txt=`▷${a.res||'확인'}\n- ${cc.n||a.it.text}`;for(let k=0;k<cc.ph.length;k+=2)rows.push([cc.ph[k],cc.ph[k+1],k?'':txt]);}}
  if(!rec)for(let k=0;k<4;k++)rows.push([null,null,'']);
  if(rows.length){const name=t.name.replace(/\s*(체크\s*리스트|표)\s*$/,'').trim()||t.name;
    const pages=[rows.slice(0,4)];for(let k=4;k<rows.length;k+=5)pages.push(rows.slice(k,k+5));
    const PW=[61.02,61.02,44.62];   // mm (엑셀 열 3개·3개·2개 × 93%)
    pages.forEach((pg,pi)=>{const P=h('div',{class:'xs port'});const box=h('div',{class:'pbox'});P.append(box);
      if(pi===0)box.append(h('div',{class:'pt',text:name+' 사진대지'}),h('div',{class:'pd',text:rec?`(${rec.date.slice(2,4)}. ${+rec.date.slice(5,7)}. ${+rec.date.slice(8,10)})`:'(    .    .    )'}),h('div',{style:'height:15.35pt'}));
      box.append(h('div',{class:'pr ph'},...['지 적 사 항','조 치 후','조 치 내 용'].map((x,k)=>h('div',{class:'xpc',style:`width:${PW[k]}mm`},h('span',{text:x})))));
      for(const r of pg)box.append(h('div',{class:'pr pb'},h('div',{class:'xpc img',style:`width:${PW[0]}mm`},r[0]?pimg(r[0]):null),h('div',{class:'xpc img',style:`width:${PW[1]}mm`},r[1]?pimg(r[1]):null),
        h('div',{class:'xpc ptx',style:`width:${PW[2]}mm`},...String(r[2]||'').split('\n').map(l=>h('div',{class:/^\s*-/.test(l)?'hl':'',text:l||' '})))));
      if(pi===0&&pages.length>1)box.append(h('div',{style:'height:11.86pt'}));
      doc.append(P);});}
  return doc;}
/* 사진대지: [지적사항 사진 | 조치 후 사진 | 조치 내용] — 받은 통합점검 양식과 같은 모양 */
function actionSheet({t,rec,acts}){const box=h('div',{class:'psheet'});
  const name=t.name.replace(/\s*(체크\s*리스트|표)\s*$/,'').trim()||t.name;
  box.append(h('div',{class:'doc-h u',text:name+' 사진대지'}),h('div',{class:'ps-date',text:rec?`(${rec.date.slice(2,4)}. ${+rec.date.slice(5,7)}. ${+rec.date.slice(8,10)})`:'(    .    .    )'}));
  const rows=[];
  for(const a of acts){const cc=a.cc;
    if(a.bad){const n=Math.max(cc.ph.length,cc.aph.length,1);
      for(let k=0;k<n;k++)rows.push([cc.ph[k],cc.aph[k],k?'':`▷조치 전\n- ${cc.n||a.it.text}\n\n▶조치 후\n- ${cc.an||(cc.ad?'조치 완료':'(조치 예정)')}`]);}
    else{const txt=`▷${a.res||'확인'}\n- ${cc.n||a.it.text}`;for(let k=0;k<cc.ph.length;k+=2)rows.push([cc.ph[k],cc.ph[k+1],k?'':txt]);}}
  if(!rec)for(let k=0;k<4;k++)rows.push([null,null,'']);
  if(!rows.length)rows.push([null,null,'사진이 없어요. 항목마다 📷로 사진을 넣으면 여기에 정리됩니다.']);
  const cell=id=>h('td',{class:'ph2'},h('div',{class:'ph'},id?pimg(id):null));
  box.append(h('table',{class:'ps'},h('colgroup',null,h('col',{style:'width:37%'}),h('col',{style:'width:37%'}),h('col',{style:'width:26%'})),
    h('thead',null,h('tr',null,h('th',{text:'지 적 사 항'}),h('th',{text:'조 치 후'}),h('th',{text:'조 치 내 용'}))),
    h('tbody',null,...rows.map(r=>h('tr',null,cell(r[0]),cell(r[1]),h('td',{class:'tx',text:r[2]}))))));
  return box;}
async function printNow(){const r=route();if(r.page!=='tpl')return;await flushAll();S.pvOpen=true;renderPreviewOnly();
  const imgs=[...$('preview').querySelectorAll('img')];setStatus('인쇄 준비 중…');
  await Promise.all([...URLS.values()]);await new Promise(res=>setTimeout(res,50));
  await Promise.all(imgs.map(im=>im.src?(im.decode?im.decode().catch(()=>{}):null):null));setStatus('');
  window.print();}

/* ======================= 양식 추가 ======================= */
function openAdd(){const box=$('presetList');box.replaceChildren();$('addMsg').textContent='';$('tplFile').value='';
  const add=async p=>{const t=makeTpl(p);S.tpls.push(t);if(!await saveTpls(true)){S.tpls.pop();return;}$('dAdd').close();S.tab[t.id]=p===blank?'edit':'write';go('#f-'+t.id);setStatus(`"${t.name}" 양식을 추가했습니다.`,4000);};
  const blank=BLANK();
  box.append(h('button',{type:'button',onclick:()=>add(blank)},h('span',{class:'ti',style:'background:#475569'},icon('i-plus')),h('b',null,'빈 양식에서 직접 만들기'),h('small',null,'칸 이름·점검 항목·사진 칸을 직접 정합니다. 받은 양식 항목을 붙여넣기 쉬워요.')));
  for(const f of PRESETS){const p=f();box.append(h('button',{type:'button',onclick:()=>add(p)},h('span',{class:'ti',style:`background:${p.color}`},icon(p.icon)),h('b',{text:p.name}),h('small',{text:p.desc})));}
  $('dAdd').showModal();}
$('tplFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;const m=$('addMsg');m.textContent='';
  try{let t;
    if(/\.xlsx$/i.test(f.name)){if(f.size>40*1024*1024)throw new Error('엑셀 파일이 너무 커요. (40MB 이하)');m.style.color='var(--muted)';m.textContent='엑셀을 읽는 중…';t=xlsxToTpl(await readXlsx(await f.arrayBuffer()),f.name);m.style.color='';}
    else{if(f.size>2*1024*1024)throw new Error('양식 파일이 너무 커요.');const o=JSON.parse(await f.text());if(!o||o.siteInspectTemplate!==1)throw new Error('이 플랫폼의 양식 파일이 아니에요.');t=cleanTpl(o.tpl);}
    S.tpls.push(t);if(!await saveTpls(true)){S.tpls.pop();return;}$('dAdd').close();S.tab[t.id]='edit';go('#f-'+t.id);
    const ck=t.sections.find(x=>x.type==='check');setStatus(`"${t.name}" 양식을 만들었습니다${ck?` (분류 ${new Set(ck.items.map(i=>i.cat)).size}개 · 항목 ${ck.items.length}개)`:''}. 내용을 확인하세요.`,6000);}
  catch(err){console.error(err);m.style.color='';m.textContent=err instanceof SyntaxError?'양식 파일을 읽지 못했어요.':err.message;}};

/* ======================= 엑셀(.xlsx) 양식 읽기 =======================
   .xlsx = zip 안의 XML. 이 기기 안에서 풀어(DecompressionStream) 글자만 읽음. 매크로·그림·수식은 실행하거나 가져오지 않음 */
async function readXlsx(buf){const td=new TextDecoder();
  const u8=new Uint8Array(buf),dv=new DataView(buf);let e=-1;
  for(let i=u8.length-22;i>=Math.max(0,u8.length-70000);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break;}
  if(e<0)throw new Error('엑셀(.xlsx) 파일이 아니에요. (예전 .xls는 엑셀에서 .xlsx로 다시 저장해 주세요)');
  const files=new Map();let p=dv.getUint32(e+16,true);const n=dv.getUint16(e+10,true);
  for(let k=0;k<n;k++){if(p+46>u8.length||dv.getUint32(p,true)!==0x02014b50)throw new Error('엑셀 파일이 손상됐어요.');
    const meth=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),us=dv.getUint32(p+24,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
    const name=td.decode(u8.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;
    if(!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name))continue;
    if(us>50*1024*1024)throw new Error('엑셀 안의 표가 너무 커요.');
    const st=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true),raw=u8.subarray(st,st+cs);let out;
    if(meth===0)out=raw;else if(meth===8){if(!window.DecompressionStream)throw new Error('이 브라우저는 엑셀 읽기를 지원하지 않아요. 크롬·엣지 최신 버전에서 열어 주세요.');
      out=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());}
    else throw new Error('지원하지 않는 엑셀 압축 방식이에요.');
    files.set(name,out);}
  const X=name=>{const b=files.get(name);if(!b)return null;const d=new DOMParser().parseFromString(td.decode(b),'application/xml');if(d.getElementsByTagName('parsererror').length)throw new Error('엑셀 내용을 읽지 못했어요.');return d;};
  const T=(n,tag)=>[...n.getElementsByTagNameNS('*',tag)];
  const wb=X('xl/workbook.xml');if(!wb)throw new Error('엑셀(.xlsx) 파일이 아니에요.');
  const rels={};const rd=X('xl/_rels/workbook.xml.rels');if(rd)for(const r of T(rd,'Relationship'))rels[r.getAttribute('Id')]=r.getAttribute('Target')||'';
  const ss=[];const sd=X('xl/sharedStrings.xml');if(sd)for(const si of T(sd,'si'))ss.push(T(si,'t').filter(t=>!t.parentNode||t.parentNode.localName!=='rPh').map(t=>t.textContent).join(''));
  const col=r=>{let c=0;for(const ch of r.replace(/\d+/g,''))c=c*26+ch.charCodeAt(0)-64;return c-1;};
  const sheets=[];
  for(const sh of T(wb,'sheet')){const rid=sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sh.getAttribute('r:id');
    let tg=rels[rid]||'';tg=tg.replace(/^\/?xl\//,'');const d=X('xl/'+tg.replace(/^\//,''));if(!d)continue;
    const rows=[];for(const row of T(d,'row')){const rn=+row.getAttribute('r')-1;if(!(rn>=0)||rn>5000)continue;const cells=rows[rn]=[];
      for(const c of T(row,'c')){const ref=c.getAttribute('r')||'';const ci=col(ref);if(ci<0||ci>60)continue;const ty=c.getAttribute('t');const v=T(c,'v')[0];let tx='';
        if(ty==='s')tx=ss[+(v&&v.textContent)]||'';else if(ty==='inlineStr')tx=T(c,'t').map(t=>t.textContent).join('');else tx=v?v.textContent:'';
        cells[ci]=String(tx).replace(/\r/g,'').trim();}}
    sheets.push({name:sh.getAttribute('name')||'',rows:rows.map(r=>r||[])});}
  if(!sheets.length)throw new Error('엑셀에서 시트를 찾지 못했어요.');
  return sheets;}
function xlsxToTpl(sheets,fileName){
  const sp=t=>String(t||'').replace(/\s+/g,'');
  const tidy=t=>{t=String(t||'').trim();return /^(\S\s)+\S$/.test(t)?t.replace(/\s/g,''):t.replace(/\s*\n\s*/g,' ');};   // '점 검 구 분' → '점검구분'
  const isItem=t=>/^(점검)?항목(명)?$|^점검내용$|^확인항목$|^점검사항$/.test(sp(t)),isDet=t=>/세부|판정기준|확인내용|점검방법|점검기준|^기준$/.test(sp(t)),
    isRes=t=>/^(점검)?결과|^판정|^평가|^적합여부/.test(sp(t))&&!isDet(t),isRem=t=>/비고|부적합|조치|지적/.test(sp(t))&&!isRes(t),isNo=t=>/^(no\.?|번호|순번|연번)$/i.test(sp(t));
  let best=null;
  for(const sh of sheets){for(let r=0;r<sh.rows.length;r++){const row=sh.rows[r];const ic=row.findIndex(isItem);if(ic<0)continue;
    const cols={no:row.findIndex(isNo),item:ic,det:row.findIndex(isDet),res:row.findIndex(isRes),rem:row.findIndex(isRem)};if(cols.det<0&&cols.res<0)continue;best={sh,r,cols,row};break;}if(best)break;}
  if(!best)throw new Error("엑셀에서 점검표 머리글('점검 항목'과 '점검결과' 또는 '세부 내용' 칸)을 찾지 못했어요. 빈 양식에서 항목을 붙여넣어 주세요.");
  const {sh,cols}=best,rows=sh.rows;
  const nonEmpty=row=>row.map((v,i)=>[i,v]).filter(x=>x[1]);
  // 제목: 머리글 위에서 처음 나오는 한 칸짜리 글
  let name='';for(let r=0;r<best.r;r++){const ne=nonEmpty(rows[r]);if(ne.length===1&&!/^\d+\s*[.)]/.test(ne[0][1])){name=tidy(ne[0][1]);break;}}
  if(!name)name=fileName.replace(/\.xlsx$/i,'').replace(/[_\d]+$/,'').trim()||'엑셀 점검표';
  // 머리 정보(점검일시·현장명·점검자는 기본 칸이라 빼고 나머지만 칸으로)
  const fields=[];
  for(let r=0;r<best.r;r++){const ne=nonEmpty(rows[r]);if(ne.length<2)continue;
    for(let k=0;k<ne.length-1;k+=2){const lab=tidy(ne[k][1]);if(lab.length>20||/^\d+\s*[.)]/.test(lab))continue;
      if(/현장|일시|일자|날짜|점검자|작성자|성명|서명/.test(sp(lab)))continue;fields.push(F(lab.replace(/^(점검)(구분|대상|종류)$/,'$1 $2')));}}
  // 결과 선택지: 머리글 괄호 안 '(양호/불량/해당없음)'
  let opts=['양호','불량','해당없음'];const rh=cols.res>=0?best.row[cols.res]:'';const mm=rh.match(/\(([^)]+)\)/);
  if(mm){const o=mm[1].split(/[\/,·]/).map(x=>sp(x)).filter(Boolean).slice(0,6);if(o.length>=2)opts=o;}
  // 분류 줄과 항목 줄
  const items=[];let cat='';
  const catOf=t=>tidy(t).replace(/^\s*\d+\s*[.)]\s*/,'').trim().slice(0,60);
  for(let r=0;r<rows.length&&items.length<300;r++){const row=rows[r];const ne=nonEmpty(row);if(!ne.length)continue;
    if(isItem(row[cols.item]||''))continue;                         // 머리글 반복
    const it=row[cols.item]||'',dt=cols.det>=0?row[cols.det]||'':'';
    if(ne.length===1&&ne[0][0]!==cols.item&&ne[0][0]!==cols.det){if(r>best.r||/^\s*\d+\s*[.)]/.test(ne[0][1]))cat=catOf(ne[0][1]);continue;}
    if(r<best.r)continue;
    if(!it&&!dt)continue;
    const text=tidy(it||dt.split('\n')[0]).slice(0,300);if(!text)continue;
    const o={id:rid(),cat,text};const d=(it?dt:'').split('\n').map(x=>x.trim()).filter(Boolean).join('\n').slice(0,1500);if(d)o.detail=d;items.push(o);}
  if(!items.length)throw new Error('엑셀에서 점검 항목을 찾지 못했어요.');
  const hasPhoto=sheets.some(x=>/사진/.test(x.name)||x.rows.slice(0,3).some(r=>r.some(v=>/사진대지/.test(v||''))));
  const ck=SC.check('',items,opts);ck.style='text';ck.psheet=hasPhoto?'action':'grid';
  ck.heads={item:tidy(best.row[cols.item]).slice(0,60)};if(cols.det>=0)ck.heads.detail=tidy(best.row[cols.det]).slice(0,60);if(cols.res>=0)ck.heads.result=String(best.row[cols.res]).trim().slice(0,60);if(cols.rem>=0)ck.heads.remark=tidy(best.row[cols.rem]).slice(0,60);
  const secs=[];if(fields.length)secs.push(SC.fields('점검 정보',fields.slice(0,10)));secs.push(ck);
  return cleanTpl({name:name.slice(0,60),code:'',color:'#dc2626',icon:'i-shield',sections:secs});}

/* ======================= 서명 ======================= */
let signCb=null,strokes=0;
function openSign(role,cb){signCb=cb;$('sgTitle').textContent=role+' 서명';$('dSign').showModal();const c=$('pad');const r=c.getBoundingClientRect(),k=window.devicePixelRatio||1;
  c.width=Math.round(r.width*k);c.height=Math.round(r.height*k);const g=c.getContext('2d');g.setTransform(k,0,0,k,0,0);g.lineWidth=2.6;g.lineCap='round';g.lineJoin='round';g.strokeStyle='#111';strokes=0;}
(()=>{const c=$('pad');let down=false,last=null;const pt=e=>{const r=c.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top];};
  c.onpointerdown=e=>{down=true;last=pt(e);c.setPointerCapture(e.pointerId);e.preventDefault();};
  c.onpointermove=e=>{if(!down)return;const g=c.getContext('2d'),p=pt(e);g.beginPath();g.moveTo(last[0],last[1]);g.lineTo(p[0],p[1]);g.stroke();last=p;strokes++;e.preventDefault();};
  c.onpointerup=c.onpointercancel=()=>{down=false;};})();
$('sgClear').onclick=()=>{const c=$('pad');c.getContext('2d').clearRect(0,0,c.width,c.height);strokes=0;};
$('sgOk').onclick=async()=>{const cb=signCb;signCb=null;$('dSign').close();if(!cb)return;
  if(!strokes){await cb(null);return;}
  const c=$('pad'),o=h('canvas');o.width=c.width;o.height=c.height;const g=o.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,o.width,o.height);g.drawImage(c,0,0);
  const blob=await new Promise(r=>o.toBlob(r,'image/jpeg',0.9));const id=newPid();if(await guard(()=>Sec.writeBlob(P.photo(id),blob)))await cb(id);};

/* ======================= 현장 정보 ======================= */
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('btnCfg').onclick=()=>{const c=S.cfg;$('cSite').value=c.site||'';$('cCompany').value=c.company||'';$('cInspector').value=c.inspector||'';$('cStamp').checked=c.stamp!==false;$('dCfg').showModal();};
$('fCfg').onsubmit=async e=>{e.preventDefault();$('dCfg').close();const c={site:$('cSite').value.trim().slice(0,60),company:$('cCompany').value.trim().slice(0,40),inspector:$('cInspector').value.trim().slice(0,30),stamp:$('cStamp').checked};
  if(await guard(()=>Sec.writeJSON(P.cfg,c),'현장 정보를 저장했습니다.'))S.cfg=c;refresh();};

/* ======================= 보안 설정 · 백업 ======================= */
function secMsg(t,bad){const m=$('secMsg');m.textContent=t||'';m.style.color=bad?'var(--bad)':'var(--ok)';}
function clearPw(){['secOld','secNew','secNew2','secBkPw','secImpPw'].forEach(id=>{$(id).value='';});}
$('btnSec').onclick=()=>{$('secIdle').value=String(Sec.idleMinutes());clearPw();secMsg('');
  $('secWhere').textContent=(Sec.mode()==='fs'?`저장 폴더 "${Sec.folderName()}"`:'이 브라우저 안')+` · 양식 ${S.tpls.length}개 · 점검 기록 ${Object.keys(S.recs).length}건 · AI 사진대지 ${AI.sheetCount()}건 (모두 AES-256 암호화)`;
  $('btnChangeDir').hidden=!Sec.hasFS;$('dSec').showModal();};
$('secIdle').onchange=e=>{Sec.setIdle(e.target.value);secMsg(`${e.target.value}분 동안 조작이 없으면 자동으로 잠급니다.`);};
$('btnLock').onclick=()=>Sec.lock();$('secLockNow').onclick=()=>Sec.lock();
$('secChange').onclick=async()=>{const o=$('secOld').value,n=$('secNew').value,n2=$('secNew2').value;
  if(n!==n2){secMsg('새 비밀번호 두 칸이 서로 달라요.',1);return;}
  const b=$('secChange');b.disabled=true;secMsg('확인하는 중…');
  try{const ok=await Sec.changePassword(o,n);ok?secMsg('비밀번호를 바꿨습니다. 다음 잠금 해제부터 새 비밀번호를 쓰세요.'):secMsg('현재 비밀번호가 맞지 않아요.',1);}
  catch(e){secMsg(e.message,1);}finally{b.disabled=false;clearPw();}};
/* 백업 묶음: "SIBK" + JSON 길이(4) + JSON + [사진 id 길이(1) + id + 크기(4) + 바이트]… → 통째로 암호화 */
const te=new TextEncoder(),td=new TextDecoder();
async function packBackup(withPhotos){await flushAll();
  const json=te.encode(JSON.stringify({app:'site-inspect',v:1,at:new Date().toISOString(),cfg:S.cfg,tpls:S.tpls,recs:Object.values(S.recs),ai:AI.backup(),photos:withPhotos}));
  const parts=[te.encode('SIBK'),u32(json.length),json];let n=0;
  if(withPhotos){const ids=new Set(AI.photoIds());for(const r of Object.values(S.recs))recPhotoIds(r).forEach(i=>ids.add(i));
    for(const id of ids){const b=await Sec.readBlob(P.photo(id)).catch(()=>null);if(!b)continue;const by=new Uint8Array(await b.arrayBuffer()),ib=te.encode(id);parts.push(new Uint8Array([ib.length]),ib,u32(by.length),by);n++;if(n%20===0)secMsg(`사진 묶는 중… ${n}/${ids.size}`);}}
  let len=0;for(const p of parts)len+=p.length;const out=new Uint8Array(len);let o=0;for(const p of parts){out.set(p,o);o+=p.length;}return out;
  function u32(x){const a=new Uint8Array(4);new DataView(a.buffer).setUint32(0,x);return a;}}
function unpackBackup(b){const dv=new DataView(b.buffer,b.byteOffset,b.byteLength);
  if(b.length<8||td.decode(b.subarray(0,4))!=='SIBK')throw new Error('백업 파일 형식이 아니에요.');
  const jl=dv.getUint32(4);if(8+jl>b.length)throw new Error('백업 파일이 손상됐어요.');const data=JSON.parse(td.decode(b.subarray(8,8+jl)));
  if(!data||data.app!=='site-inspect')throw new Error('백업 파일 형식이 아니에요.');
  const photos=new Map();let o=8+jl;while(o<b.length){const il=b[o];o++;const id=td.decode(b.subarray(o,o+il));o+=il;if(o+4>b.length)break;const n=dv.getUint32(o);o+=4;if(o+n>b.length)throw new Error('백업 파일이 손상됐어요.');if(RID.test(id))photos.set(id,b.subarray(o,o+n));o+=n;}
  return{data,photos};}
$('secExport').onclick=async()=>{const b=$('secExport');b.disabled=true;secMsg('묶는 중…');
  try{const bytes=await packBackup($('secBkPhotos').checked);secMsg('암호화하는 중…');const ok=await Sec.exportBackup($('secBkPw').value,bytes);
    ok?secMsg(`암호화 백업 파일(.sibak, ${(bytes.length/1048576).toFixed(1)}MB)을 저장했습니다.`):secMsg('비밀번호가 맞지 않아요.',1);}
  catch(e){secMsg(e.message,1);}finally{b.disabled=false;clearPw();}};
$('secImport').onclick=async()=>{const f=$('secImpFile').files[0];if(!f){secMsg('백업 파일(.sibak)을 고르세요.',1);return;}
  const b=$('secImport');
  if(b.dataset.armed!=='1'){b.dataset.armed='1';b.textContent='한 번 더 누르면 지금 자료를 백업 내용으로 바꿉니다';setTimeout(()=>{b.dataset.armed='';b.textContent='백업으로 복원';},4000);return;}
  b.dataset.armed='';b.textContent='백업으로 복원';b.disabled=true;secMsg('복원하는 중…');
  try{const bytes=await Sec.importBackup(f,$('secImpPw').value);if(bytes===false){secMsg('백업할 때 쓴 비밀번호가 맞지 않아요.',1);return;}
    await restore(unpackBackup(bytes));secMsg('백업으로 복원했습니다.');}
  catch(e){console.error(e);secMsg(e instanceof SyntaxError?'백업 파일이 손상됐어요.':e.message,1);}finally{b.disabled=false;clearPw();$('secImpFile').value='';}};
async function restore({data,photos}){
  const tpls=[];for(const t of Array.isArray(data.tpls)?data.tpls:[]){try{tpls.push(cleanTpl(t,true));}catch(e){}}
  const recs=(Array.isArray(data.recs)?data.recs:[]).map(cleanRec).filter(Boolean);
  const cfg=data.cfg&&typeof data.cfg==='object'?{site:str(data.cfg.site,60),company:str(data.cfg.company,40),inspector:str(data.cfg.inspector,30),stamp:data.cfg.stamp!==false}:{};
  // 새 자료를 먼저 다 쓰고 → 백업에 없는 예전 파일만 지움 (도중에 끊겨도 자료가 비지 않게)
  let i=0;for(const [id,by] of photos){await Sec.writeBlob(P.photo(id),new Blob([by]));if(++i%20===0)secMsg(`사진 복원 중… ${i}/${photos.size}`);}
  for(const r of recs)await Sec.writeJSON(P.rec(r.id),r);
  await Sec.writeJSON(P.tpls,{items:tpls});await Sec.writeJSON(P.cfg,cfg);const aiKeep=await AI.restore(data.ai);
  const keepR=new Set(recs.map(r=>P.rec(r.id)));for(const p of await Sec.list('점검기록'))if(!keepR.has(p))await Sec.remove(p);
  if(data.photos){const keepP=new Set(aiKeep.map(id=>P.photo(id)));recs.forEach(r=>recPhotoIds(r).forEach(id=>keepP.add(P.photo(id))));for(const p of await Sec.list('사진'))if(!keepP.has(p))await Sec.remove(p);}
  URLS.clear();URLOK.forEach(u=>URL.revokeObjectURL(u));URLOK.clear();S.cur={};
  await loadAll();refresh();}
$('btnChangeDir').onclick=async()=>{try{await flushAll();await Sec.pickFolder();location.reload();}catch(e){if(e.name!=='AbortError')secMsg('폴더를 바꾸지 못했습니다.',1);}};
Sec.onBeforeLock(flushAll);
Sec.onBroken(()=>setStatus('⚠ 저장된 파일 일부를 열지 못해 저장을 멈췄습니다. 다시 열어도 같으면 암호화 백업으로 복원하세요.'));

/* ======================= 잠금 화면 ======================= */
function gate(kind,note){
  const box=$('gateBox');box.replaceChildren();$('gate').hidden=false;
  const brand=h('div',{class:'brand',style:'border:0;padding:0'},h('div',{class:'logo'},icon('i-helmet')),h('div',null,h('b',null,'건설현장 점검'),h('span',null,'양식 · 현장 사진 · 점검 기록')));
  const msg=h('p',{class:'gmsg',role:'status','aria-live':'polite',text:note||''});
  const foot=h('p',{class:'gfoot',text:'🔒 모든 자료는 이 기기 안에만 암호화(AES-256)되어 저장되고, 외부 서버로 전송되지 않아요.'});
  const busy=(btn,on,label)=>{btn.disabled=on;if(label)btn.textContent=label;};
  const pwInput=(id,ac)=>h('input',{type:'password',id,autocomplete:ac,required:true,maxLength:128});
  if(kind==='unsupported'){box.append(brand,h('h2',null,'이 브라우저에서는 열 수 없어요'),h('p',null,'암호화 기능을 쓸 수 없는 환경입니다. 엣지·크롬·사파리 최신 버전에서 https 주소로 열어 주세요.'),foot);return;}
  if(kind==='folder'){const b=h('button',{class:'primary'},'저장 폴더 선택');
    b.onclick=async()=>{try{await Sec.pickFolder();afterFolder();}catch(e){if(e.name!=='AbortError')msg.textContent='폴더에 쓰기 권한을 받지 못했습니다. 다시 눌러 주세요.';}};
    box.append(brand,h('h2',null,'저장 폴더를 선택하세요'),h('p',null,'점검 양식·기록·현장 사진이 고른 폴더 안에 암호화된 파일로 쌓입니다.'),
      h('ol',null,h('li',null,'예: ',h('code',null,'D:\\현장점검'),' 처럼 빈 폴더를 하나 만들어 두세요.'),h('li',null,'아래 버튼으로 그 폴더를 고르고, 브라우저가 묻는 ',h('b',null,'파일 수정 허용'),'을 눌러 주세요.'),h('li',null,'다음 화면에서 비밀번호를 정합니다.')),
      h('div',{class:'btns'},b),msg,foot);return;}
  if(kind==='reconnect'){const b=h('button',{class:'primary'},'폴더 다시 연결'),o=h('button',{class:'sub'},'다른 폴더 선택');
    b.onclick=async()=>{try{if(await Sec.reconnect())afterFolder();else msg.textContent='허용해야 기록을 읽고 쓸 수 있습니다.';}catch(e){msg.textContent='연결하지 못했습니다. [다른 폴더 선택]으로 폴더를 다시 골라 주세요.';}};
    o.onclick=async()=>{try{await Sec.pickFolder();afterFolder();}catch(e){}};
    box.append(brand,h('h2',null,'저장 폴더 다시 연결'),h('p',null,`지난번에 쓰던 폴더 "${Sec.folderName()}"에 다시 연결합니다. 브라우저가 묻는 "파일 수정 허용"을 눌러 주세요.`),h('div',{class:'btns'},b,o),msg,foot);return;}
  if(kind==='tab'){const b=h('button',{class:'primary'},'이 창에서 열기');
    b.onclick=async()=>{busy(b,true,'다른 창을 잠그는 중…');if(await Sec.takeover())afterFolder();else{busy(b,false,'이 창에서 열기');msg.textContent='다른 창이 응답하지 않습니다. 다른 창을 닫고 다시 눌러 주세요.';}};
    box.append(brand,h('h2',null,'다른 창에서 열려 있어요'),h('p',null,'두 창에서 같이 고치면 나중에 저장한 쪽이 다른 쪽 기록을 덮어쓸 수 있어서, 한 번에 한 창에서만 열립니다. 이 창에서 열면 다른 창은 작성 내용을 저장하고 잠깁니다.'),h('div',{class:'btns'},b),msg,foot);return;}
  if(kind==='setup'){
    const site=h('input',{type:'text',id:'gSite',maxLength:60,placeholder:'예) ○○아파트 신축공사'}),who=h('input',{type:'text',id:'gWho',maxLength:30,placeholder:'예) 홍길동'});
    const pw=pwInput('gPw','new-password'),pw2=pwInput('gPw2','new-password'),go_=h('button',{class:'primary',type:'submit'},'시작하기');
    const base=`비밀번호: ${Sec.minLength}자 이상, 영문·숫자·특수문자 중 2가지 이상`,hint=h('p',{class:'ghint',text:base});
    pw.oninput=()=>{const p=Sec.pwProblem(pw.value);hint.textContent=pw.value?(p||'사용할 수 있는 비밀번호예요.'):base;hint.style.color=pw.value&&!p?'#4cc38a':'';};
    const f=h('form',{autocomplete:'off',onsubmit:async e=>{e.preventDefault();
      const p=Sec.pwProblem(pw.value);if(p){msg.textContent=p;return;}if(pw.value!==pw2.value){msg.textContent='비밀번호 두 칸이 서로 달라요.';return;}
      busy(go_,true,'암호화 열쇠를 만드는 중…');
      try{await Sec.setup(pw.value);pw.value=pw2.value='';await loadAll();
        const c={...S.cfg,stamp:true};if(site.value.trim())c.site=site.value.trim().slice(0,60);if(who.value.trim())c.inspector=who.value.trim().slice(0,30);
        await Sec.writeJSON(P.cfg,c);S.cfg=c;
        if(!S.tpls.length){S.tpls=[makeTpl(PRESETS[0]()),makeTpl(PRESETS[1]()),makeTpl(PRESETS[7]())];await saveTpls(true);}   // 처음엔 기본 양식 2개로 시작
        await enter();}
      catch(err){msg.textContent=err.message;busy(go_,false,'시작하기');}}},
      h('input',{type:'text',name:'username',value:'SITE-INSPECT',autocomplete:'username',hidden:true}),
      h('div',{class:'g2'},h('label',null,'현장명',site),h('label',null,'점검자',who)),
      h('label',null,'비밀번호',pw),hint,h('label',null,'비밀번호 확인',pw2),
      h('p',{class:'gwarn'},'⚠️ 비밀번호를 잊으면 자료를 ',h('b',null,'복구할 수 없어요'),'. 비밀번호는 현장 담당자만 알고, 주기적으로 ',h('b',null,'암호화 백업'),'을 만들어 두세요.'),go_);
    box.append(brand,h('h2',null,'처음 설정'),h('p',null,Sec.mode()==='fs'?`저장 폴더 "${Sec.folderName()}"에 쓸 비밀번호를 정합니다. 현장명과 점검자 이름도 암호화해서 보관합니다.`:'이 브라우저(휴대폰) 안에 암호화해서 저장합니다. 비밀번호를 정하세요. 현장명과 점검자 이름도 암호화해서 보관합니다.'),f,msg,foot);
    setTimeout(()=>site.focus(),50);return;}
  if(kind==='unlock'){
    const pw=pwInput('gPw','current-password'),go_=h('button',{class:'primary',type:'submit'},'잠금 해제');
    const f=h('form',{autocomplete:'off',onsubmit:async e=>{e.preventDefault();busy(go_,true,'확인하는 중…');
      try{const ok=await Sec.unlock(pw.value);pw.value='';if(ok){await enter();return;}
        const w=Sec.waitSeconds();msg.textContent=w?`비밀번호가 맞지 않아요. ${w}초 뒤에 다시 시도할 수 있어요.`:'비밀번호가 맞지 않아요.';}
      catch(err){msg.textContent=err.message;}
      busy(go_,false,'잠금 해제');pw.focus();}},
      h('input',{type:'text',name:'username',value:'SITE-INSPECT',autocomplete:'username',hidden:true}),h('label',null,'비밀번호',pw),go_);
    const forgot=h('button',{type:'button',class:'link'},'비밀번호를 잊었어요');forgot.onclick=()=>gate('forgot');
    const other=Sec.mode()==='fs'?h('button',{type:'button',class:'link'},'다른 폴더 고르기'):null;if(other)other.onclick=async()=>{try{await Sec.pickFolder();afterFolder();}catch(e){}};
    box.append(brand,h('h2',null,'잠금 해제'),h('p',null,Sec.mode()==='fs'?`저장 폴더: ${Sec.folderName()}`:'이 브라우저 안에 저장된 자료'),f,msg,h('p',{class:'gforgot'},other,other?' · ':null,forgot),foot);
    setTimeout(()=>pw.focus(),50);return;}
  if(kind==='foreign'){const b=h('button',{class:'primary'},'새 빈 폴더 고르기');
    b.onclick=async()=>{try{await Sec.pickFolder();afterFolder();}catch(e){if(e.name!=='AbortError')msg.textContent='폴더에 쓰기 권한을 받지 못했습니다. 다시 눌러 주세요.';}};
    box.append(brand,h('h2',null,'다른 프로그램의 폴더예요'),h('p',null,`고른 폴더 "${Sec.folderName()}"에는 다른 프로그램(예: 공사 관리 플랫폼)의 암호화 자료가 들어 있어요. 섞이지 않도록 이 폴더는 쓰지 않습니다. 그 자료는 건드리지 않았어요.`),
      h('ol',null,h('li',null,'폴더 고르는 화면에서 ',h('b',null,'새 폴더 만들기'),'로 ',h('code',null,'현장점검'),' 같은 빈 폴더를 만드세요.'),h('li',null,'그 빈 폴더를 고르고 ',h('b',null,'허용'),'을 누르세요.')),
      h('div',{class:'btns'},b),msg,foot);return;}
  if(kind==='forgot'){const back=h('button',{class:'sub'},'돌아가기');back.onclick=()=>gate('unlock');const btns=h('div',{class:'btns'});
    if(Sec.hasFS){const nb=h('button',{class:'primary'},'다른 빈 폴더로 새로 시작');nb.onclick=async()=>{try{await Sec.pickFolder();location.reload();}catch(e){}};btns.append(nb);}
    btns.append(back);
    box.append(brand,h('h2',null,'비밀번호를 잊었을 때'),h('p',null,'자료는 비밀번호로만 풀리도록 암호화되어 있어서, 비밀번호 없이는 누구도(만든 사람도) 열 수 없습니다.'),
      h('ol',null,h('li',null,'지금 자료는 ',h('b',null,'지우지 않고 그대로 둡니다'),'. 비밀번호가 생각나면 다시 열면 됩니다.'),
        h('li',null,'암호화 백업(.sibak)이 있으면 새로 시작한 뒤 [보안 설정 → 백업 가져오기]에서 ',h('b',null,'백업할 때의 비밀번호'),'로 되살릴 수 있습니다.'),
        h('li',null,Sec.hasFS?'새로 시작하려면 다른 빈 폴더를 고르고 새 비밀번호를 정하세요.':'휴대폰에서 새로 시작하려면 브라우저 설정에서 이 사이트 데이터를 지워야 합니다. (지우면 되돌릴 수 없어요)')),btns,foot);return;}
}
async function afterFolder(){if(Sec.mode()==='fs'&&await Sec.foreignMeta()){gate('foreign');return;}if(!(await Sec.tabReady())){gate('tab');return;}gate(await Sec.hasMeta()?'unlock':'setup');}
/* 사이트에 새 화면이 올라왔는데 예전 화면이 떠 있으면 알림 (스크립트 주소의 v= 값 비교) */
let verAt=0,verBar=null;
async function checkVersion(){if(verBar||Date.now()-verAt<3e5||!Sec.isOpen())return;verAt=Date.now();
  try{const vs=t=>[...t.matchAll(/<script src="([\w.-]+\?v=[0-9a-f]+)"/g)].map(m=>m[1]).join();const r=await fetch(location.pathname+'?t='+Date.now(),{cache:'no-store',credentials:'omit'});if(!r.ok)return;
    const now=[...document.querySelectorAll('script[src]')].map(x=>x.getAttribute('src')).join(),next=vs(await r.text());if(!next||next===now)return;
    verBar=h('div',{class:'undo',role:'status'},h('span',{text:'새 화면이 나왔습니다.'}),h('button',{type:'button',text:'새로고침',onclick:reloadNow}));document.body.append(verBar);}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkVersion();});
async function enter(){try{await loadAll();}catch(e){setStatus(e.message);}$('gate').hidden=true;refresh();checkVersion();}
async function boot(){
  if(!Sec||!Sec.supported){gate('unsupported');return;}
  try{const c=await Sec.connect();
    if(c==='unsupported'){gate('unsupported');return;}if(c==='nofolder'){gate('folder');return;}if(c==='ask'){gate('reconnect');return;}
    await afterFolder();}
  catch(e){gate('folder','저장 폴더를 열지 못했습니다: '+e.message);}}
window.addEventListener('resize',()=>{clearTimeout(window.__rz);window.__rz=setTimeout(()=>{if(Sec.isOpen()&&route().page==='tpl')renderPreviewOnly();},200);});
boot();
})();
