// 화면 테스트 (휴대폰 화면, 가짜 Claude): 규칙 1~9 + 조치 완료 + 엑셀
//   node tests/e2e_ai.js            (python3·playwright 필요, 포트 8790 사용)
'use strict';
const {chromium,devices}=require('playwright');
const {spawn,execFileSync}=require('child_process');
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert');
const ROOT=path.resolve(__dirname,'..'),WORK=fs.mkdtempSync(path.join(os.tmpdir(),'aie2e-')),PORT=8790,URL=`http://127.0.0.1:${PORT}/`;
const replies=a=>fs.writeFileSync(path.join(WORK,'replies.json'),JSON.stringify(a));
const calls=()=>+(fs.existsSync(path.join(WORK,'calls.txt'))?fs.readFileSync(path.join(WORK,'calls.txt'),'utf8'):0);
const R=(o)=>Object.assign({text:'',status:'ok',issue:'',action:'',place:'',item:'',full:false,trade:'기계'},o);
let n=0;const ok=(name)=>{n++;console.log('ok -',name);};

/* EXIF 촬영일(2026-11-24)이 든 JPEG: sample.jpg 앞에 APP1(Exif) 끼워 넣기 */
function withExif(jpg,dt){const le=[];const u16=v=>le.push(v&255,v>>8&255),u32=v=>le.push(v&255,v>>8&255,v>>16&255,v>>>24&255);
  le.push(0x49,0x49);u16(42);u32(8);u16(1);u16(0x8769);u16(4);u32(1);u32(26);u32(0);u16(1);u16(0x9003);u16(2);u32(20);u32(44);u32(0);for(const c of dt)le.push(c.charCodeAt(0));le.push(0);
  const app=[0x45,0x78,0x69,0x66,0,0,...le],len=app.length+2;return Buffer.concat([Buffer.from([0xFF,0xD8,0xFF,0xE1,len>>8,len&255,...app]),jpg.subarray(2)]);}
const sample=fs.readFileSync(path.join(__dirname,'sample.jpg'));
const IMG1=path.join(WORK,'exif.jpg'),IMG2=path.join(WORK,'plain.jpg');
fs.writeFileSync(IMG1,withExif(sample,'2026:11:24 09:15:00'));fs.writeFileSync(IMG2,sample);

(async()=>{
replies([]);
const server=spawn('python3',[path.join(__dirname,'fake_ai_server.py'),String(PORT),WORK],{stdio:['ignore','pipe','inherit']});
await new Promise(r=>server.stdout.once('data',r));
const b=await chromium.launch();
try{
const ctx=await b.newContext({...devices['Pixel 7'],acceptDownloads:true});
await ctx.addInitScript(()=>{Reflect.deleteProperty(window,'showDirectoryPicker');});
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>{errs.push('DIALOG '+d.message());d.dismiss();});
await p.goto(URL);
await p.fill('#gSite','을지로3-10 오피스');await p.fill('#gWho','홍길동');
await p.fill('#gPw','abcd1234!xy');await p.fill('#gPw2','abcd1234!xy');await p.click('button[type=submit]');
await p.waitForSelector('#gate',{state:'hidden',timeout:120000});
await p.goto(URL+'#ai');await p.waitForSelector('.aihead');
assert.equal(await p.inputValue('#aiSite'),'을지로3-10 오피스');
// 설정: 팀 코드
await p.click('button:has-text("AI 설정")');await p.locator('.aidlg select').first().selectOption('server');await p.fill('.aidlg input[type=password]','e2e-team-code-1');
await p.click('.aidlg button:has-text("연결 확인")');await p.waitForSelector('.aidlg p:has-text("연결됨")');
await p.click('.aidlg button:has-text("저장")');await p.waitForSelector('.aidlg',{state:'detached'});

// 사진 2장 (No.1: 지적 + AI는 전기 공종으로 봄, No.2: 양호·full)
replies([R({text:'분전반 주변 가연물 방치',status:'bad',issue:'분전반 앞에 목재가 쌓여 있음',action:'가연물 치우기',item:'m02',trade:'전기'}),
  R({text:'컨테이너 소화기 배치 양호',item:'m01',full:true,alts:{ok:{text:'x',issue:'',action:''},bad:{text:'소화기 앞 자재 적치, 정리 필요',issue:'소화기 앞에 자재가 있음',action:'자재 이동'},chk:{text:'',issue:'',action:''}}})]);
let [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('button:has-text("앨범")')]);await fc.setFiles([IMG1,IMG2]);
// 규칙 9: 첫 사용 때 외부 AI 전송 안내 → 동의 전에는 호출 없음
await p.waitForSelector('.aidlg:has-text("외부 AI로 전송")');assert.equal(calls(),0);
assert.ok(await p.isVisible('.aidlg li:has-text("비밀번호를 아는 사람")'));
await p.click('.aidlg button:has-text("동의하고 AI 사용")');ok('규칙9: 외부 AI 전송 안내·동의 후에만 AI 호출');
const card=k=>p.locator(`.aicard:has(b.no:text-is("No.${k}"))`);
await card(1).locator('.chip:has-text("AI 초안")').waitFor({timeout:20000});await card(2).locator('.chip:has-text("AI 초안")').waitFor({timeout:20000});
assert.equal(calls(),2);
assert.ok(fs.readFileSync(path.join(WORK,'last_prompt.txt'),'utf8').includes('- m01: 컨테이너 소화기 압력 상태'));
assert.ok((await card(1).textContent()).includes('촬영일 (사진 정보)'));assert.equal(await card(1).locator('input[type=date]').first().inputValue(),'2026-11-24');
assert.ok((await card(2).textContent()).includes('(파일 날짜)'));ok('촬영일: EXIF 우선, 없으면 파일 날짜');

// 규칙 1: 확인 전에는 체크리스트에 안 들어감
await p.click('.aitabs button:has-text("체크리스트")');
assert.equal(await p.locator('.ckrow:has-text("컨테이너 소화기 압력 상태") .chip').textContent(),'미점검');
await p.click('.aitabs button:has-text("사진")');ok('규칙1: 확인 전 AI 초안은 체크리스트에 반영 안 됨');

// 확인한 사진이 없으면 엑셀 저장 전에 크게 알리고 확인할 사진으로 보냄
await p.click('.top button:has-text("엑셀 저장")');{const x=p.locator('.aidlg:has-text("엑셀에 들어갈 사진이 없습니다")');await x.waitFor();
assert.ok(await x.locator('.aierr:has-text("사진 2장 모두")').isVisible());await p.screenshot({path:path.join(WORK,'nophoto.png')});
await x.locator('button:has-text("확인 안 한 사진 보기")').click();await x.waitFor({state:'detached'});assert.ok(await card(2).isVisible());}ok('엑셀: 확인한 사진이 없으면 알리고 확인할 사진으로 이동');

{const y=async t=>{const b=await p.locator(`.aihead button:has-text("${t}")`).boundingBox();return Math.round(b.y+b.height/2);};const a=await y('촬영');assert.ok(Math.abs(await y('앨범')-a)<4&&Math.abs(await y('AI 설정')-a)<4);await p.screenshot({path:path.join(WORK,'head.png')});ok('촬영·앨범·AI 설정이 한 줄');}
// 규칙 6: AI가 다른 공종을 답해도 무시 (공종은 담당자가 고름)
assert.ok(!(await card(1).textContent()).includes('공종으로 봤습니다'));assert.equal(await card(1).locator('label.af:has-text("공종") select').inputValue(),'기계');
assert.equal(await p.locator('.aihead .seg button[aria-pressed="true"]').textContent().then(t=>t.trim().slice(0,2)),'기계');ok('규칙6: AI는 공종을 판단하지 않음');

// 규칙 2: 직원이 고쳐도 AI 원본은 그대로
const t1=card(1).locator('label.af:has-text("내용") input');await t1.fill('분전반 앞 목재 적치, 즉시 정리');
await card(1).locator('summary').click();
assert.ok((await card(1).locator('.aiorig').textContent()).includes('분전반 주변 가연물 방치'));
assert.ok(await card(1).locator('.chip:has-text("수정함")').isVisible());ok('규칙2: 글을 고쳐도 AI 원본 유지');

// 판정별 글: 누르면 바뀌고, 고친 글은 되돌아와도 남고, AI를 다시 부르지 않음
{const c=card(2),txt=c.locator('label.af:has-text("내용") input').first(),b=k=>c.locator('.st-'+k);
await b('bad').click();assert.equal(await txt.inputValue(),'소화기 앞 자재 적치, 정리 필요');
assert.equal(await c.locator('.aiissue textarea').inputValue(),'소화기 앞에 자재가 있음');assert.equal(await c.locator('.aiissue input').inputValue(),'자재 이동');
assert.ok(await c.locator(`.hint:has-text("AI 판정은 '양호'")`).isVisible());
await txt.fill('직접 고친 지적 글');await b('chk').click();assert.equal(await txt.inputValue(),'');assert.ok(await c.locator('.hint:has-text("직접 입력하세요")').isVisible());
await p.screenshot({path:path.join(WORK,'alts.png')});
await b('bad').click();assert.equal(await txt.inputValue(),'직접 고친 지적 글');
await b('ok').click();assert.equal(await txt.inputValue(),'컨테이너 소화기 배치 양호');assert.ok(await c.locator('.aiissue').isHidden());
// 판정별 글이 없는 기록은 글을 지우지 않음
const t=card(1).locator('label.af:has-text("내용") input').first();await card(1).locator('.st-chk').click();assert.equal(await t.inputValue(),'분전반 앞 목재 적치, 즉시 정리');await card(1).locator('.st-bad').click();
assert.equal(calls(),2);ok('판정별 글: 양호·지적·확인 필요를 누르면 글이 바뀜 (추가 AI 호출 없음)');}

// 확인 → 체크리스트·조치
await card(2).locator('button:text-is("확인")').click();await card(2).locator('.chip:has-text("확인됨 · 홍길동")').waitFor();
assert.equal(await p.locator('.aitabs [aria-selected="true"]').textContent().then(t=>t.slice(0,2)),'사진');
await card(1).locator('button:text-is("확인")').click();await p.locator('.aitabs button[aria-selected="true"]:has-text("체크리스트")').waitFor();
assert.ok((await p.textContent('#status')).includes('사진 2장을 모두 확인'));ok('사진을 모두 확인하면 체크리스트로 넘어감 (하나라도 남으면 그대로)');
assert.equal(await p.locator('.ckrow:has-text("컨테이너 소화기 압력 상태") .chip').textContent(),'이상무');
assert.equal(await p.locator('.ckrow:has-text("냉장고 및 정수기") .chip').textContent(),'지적');
assert.equal(await p.locator('.ckrow:has-text("화기 작업 구간 소화기") .chip').textContent(),'미점검');ok('규칙3·4: 확인 후 이상무/지적 집계, 사진 없는 항목은 비움');
await p.locator('.ckrow:has-text("냉장고 및 정수기") select').selectOption('확인 필요');
assert.equal(await p.locator('.ckrow:has-text("냉장고 및 정수기") .chip').textContent(),'확인 필요 (직접)');ok('규칙4: 직원이 고른 값 우선');
await p.locator('.ckrow:has-text("냉장고 및 정수기") select').selectOption('');

// 조치 완료
await p.click('.aitabs button:has-text("조치")');await p.click('.actrow button:has-text("조치 완료")');
await p.waitForSelector('.actrow .chip:has-text("조치 완료")');await p.click('.aitabs button:has-text("사진")');ok('조치 완료 처리');

// 다시 쓰기 → AI 원본이 새 결과로 바뀌고 확인이 풀림 (규칙 1·2)
replies([R({text:'분전반 앞 목재 적치 — 새 글',status:'bad',issue:'다시 본 결과',action:'정리',item:'m02',trade:'전기'})]);
const rw=card(1).locator('button:has-text("다시 쓰기")');await rw.click();await card(1).locator('button:has-text("한 번 더")').click();
await card(1).locator('.chip:has-text("AI 초안")').waitFor({timeout:20000});
await card(1).locator('summary').click();assert.ok((await card(1).locator('.aiorig').textContent()).includes('새 글'));
assert.equal(await card(1).locator('label.af:has-text("내용") input').inputValue(),'분전반 앞 목재 적치 — 새 글');ok('규칙2: 다시 쓰기 때만 AI 원본이 바뀜 (확인도 다시)');

// 규칙 7: 실패해도 사진은 남고, 자동으로 다시 부르지 않음
replies(['REFUSE']);const before=calls();
[fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('button:has-text("앨범")')]);await fc.setFiles([IMG2]);
await card(3).locator('.chip:has-text("AI 실패")').waitFor({timeout:20000});await p.waitForTimeout(2500);
assert.equal(calls(),before+1);assert.ok(await card(3).locator('img').isVisible());
await card(3).locator('label.af:has-text("내용") input').fill('직접 입력한 내용');ok('규칙7: AI 실패 → 사진 남음, 직접 입력 가능, 자동 재호출 없음');

// 규칙 8: AI 글이 HTML이어도 글자로만
replies([R({text:'<img src=x onerror=alert(1)>',status:'chk',issue:'<b>굵게</b>',item:'m01'})]);
await card(3).locator('button:has-text("다시 쓰기")').click();await card(3).locator('button:has-text("한 번 더")').click();
await card(3).locator('.chip:has-text("AI 초안")').waitFor({timeout:20000});
assert.equal(await card(3).locator('label.af:has-text("내용") input').inputValue(),'<img src=x onerror=alert(1)>');
assert.equal(await p.locator('img[src="x"]').count(),0);assert.equal(await p.locator('.aicard b:text-is("굵게")').count(),0);ok('규칙8: AI 글·입력은 HTML로 해석되지 않음');

// 규칙 6: 담당자가 공종을 바꾸면 옮겨짐
await card(1).locator('label.af:has-text("공종") select').selectOption('전기');
await p.waitForSelector('.aihead .seg button[aria-pressed="true"]:has-text("전기")');
assert.ok(await p.locator('.aicard').first().textContent().then(t=>t.includes('새 글')));
await p.click('.aihead .seg button:has-text("기계")');ok('규칙6: 담당자가 고를 때만 공종 이동');

// 삭제 + 되돌리기
const nBefore=await p.locator('.aicard').count();
await card(3).locator('button:has-text("삭제")').click();assert.equal(await p.locator('.aicard').count(),nBefore-1);
await p.click('.undo button:has-text("되돌리기")');assert.equal(await p.locator('.aicard').count(),nBefore);ok('삭제 되돌리기');

// 엑셀: 저장 전 미확인·미점검 수 안내
await p.click('.top button:has-text("엑셀 저장")');const dl=p.locator('.aidlg:has-text("엑셀로 저장")');await dl.waitFor();
const dtxt=await dl.textContent();assert.ok(dtxt.includes('미확인 사진 1장'),dtxt);assert.ok(/미점검 항목 9개/.test(dtxt),dtxt);
const [down]=await Promise.all([p.waitForEvent('download'),dl.locator('button:has-text("그래도 저장")').click()]);
const xf=path.join(WORK,'out.xlsx');await down.saveAs(xf);await p.locator('.aidlg:has-text("비우지 않았습니다") button:text-is("닫기")').click();/* 헤드리스 브라우저는 한글 파일 이름을 'download'로 보고함 (실제 크롬은 한글 이름 유지) */
const chk=execFileSync('python3',['-c',`import openpyxl,sys;wb=openpyxl.load_workbook(sys.argv[1]);print('|'.join(wb.sheetnames));ws=wb['5. AI 판별 결과'];print([c.value for c in ws[5]][8]);print(len(wb['2. 사진대지']._images))`,xf]).toString();
assert.ok(chk.includes('1. 홍길동|2. 사진대지|3. 예방점검 체크리스트|4. 지적사항 조치표|5. AI 판별 결과'),chk);ok('엑셀 5시트 저장: '+chk.trim().split('\n').join(' / '));

/* 그림이 칸을 넘지 않는지: 두 모서리가 같은 합친 칸 안 + 증빙 예시는 플랫폼 화면 */
const fit=execFileSync('python3',[path.join(__dirname,'check_pics.py'),xf,path.join(WORK,'screen.jpg')]).toString();
assert.ok(/^OK 2 screen=1860x1239/m.test(fit),fit);ok('엑셀: 사진이 칸 안에 들어감, 증빙 예시에 점검 플랫폼 화면');

// 규칙 9: 기기 저장소에는 암호문만 (글자가 그대로 보이지 않음)
await p.waitForTimeout(1000);
const leak=await p.evaluate(()=>new Promise(res=>{const r=indexedDB.open('site-inspect-sec');r.onsuccess=()=>{const tx=r.result.transaction('kv');const st=tx.objectStore('kv');const out=[];
  st.openCursor().onsuccess=e=>{const c=e.target.result;if(!c){res(out);return;}const v=c.value;const s=v instanceof Uint8Array||v instanceof ArrayBuffer?new TextDecoder().decode(v):JSON.stringify(v);if(/컨테이너 소화기|직접 입력한 내용|홍길동/.test(s))out.push(String(c.key));c.continue();};};}));
assert.deepEqual(leak.filter(k=>k.includes('AI/')),[]);ok('규칙9: AI 기록은 암호화되어 저장 (평문 없음)');

// 다시 열어도 남아 있음
await p.reload();await p.fill('#gPw','abcd1234!xy');await p.click('button[type=submit]');await p.waitForSelector('#gate',{state:'hidden',timeout:120000});
await p.goto(URL+'#ai');await p.waitForSelector('.aicard');assert.equal(await p.locator('.aicard').count(),2);ok('잠금 후 다시 열어도 기록 유지');
await p.screenshot({path:path.join(WORK,'phone.png'),fullPage:false});

/* ===== Claude 앱 방식 (구독, 서버·API 키 없음): 질문 글 → 답 붙여넣기 ===== */
{const c2=await b.newContext({...devices['Pixel 7']});await c2.addInitScript(()=>{Reflect.deleteProperty(window,'showDirectoryPicker');});
const q=await c2.newPage();q.on('pageerror',e=>errs.push(e.message));q.on('dialog',d=>{errs.push('DIALOG '+d.message());d.dismiss();});
await q.goto(URL);await q.fill('#gSite','고양창릉');await q.fill('#gWho','이형준');
await q.fill('#gPw','abcd1234!xy');await q.fill('#gPw2','abcd1234!xy');await q.click('button[type=submit]');await q.waitForSelector('#gate',{state:'hidden',timeout:120000});
await q.goto(URL+'#ai');await q.waitForSelector('.aihead');const before=calls();
[fc]=await Promise.all([q.waitForEvent('filechooser'),q.click('button:has-text("앨범")')]);await fc.setFiles([IMG1,IMG2]);
await q.waitForSelector('.aidlg:has-text("Claude 앱으로 보냅니다")');assert.ok(await q.isVisible('.aidlg li:has-text("Claude 개선 돕기")'));
await q.click('.aidlg button:has-text("알겠습니다")');
const dl=q.locator('.aidlg:has-text("Claude로 글 쓰기")');await dl.waitFor();
assert.ok((await dl.textContent()).includes('1번째 · No.1'));
const prompt=await dl.locator('pre.aiprompt').textContent();assert.ok(prompt.includes('사진 2장을 한 장씩'));assert.ok(prompt.includes('- m01: 컨테이너 소화기 압력 상태'));ok('Claude 앱 방식: 사진 순서·질문 글 표시');
// 답 수가 틀리면 넣지 않음
await dl.locator('textarea').fill('[{"photo":1,"text":"a","status":"ok"}]');await dl.locator('button:has-text("넣기")').click();
assert.ok((await dl.locator('.aierr').textContent()).includes('2장인데'));ok('Claude 앱 방식: 사진 수와 답 수가 다르면 거부');
// 코드 블록 섞인 답, photo 순서 뒤바뀜, HTML 글, 모르는 status → 검사 후 저장
await dl.locator('textarea').fill('다음은 결과입니다.\n```json\n[{"photo":2,"text":"<b>굵게</b> 소화기 양호","status":"ok","issue":"","action":"","place":"","item":"m01","full":true,"trade":"기계"},{"photo":1,"text":"방화포 미설치","status":"매우나쁨","issue":"용접 구간 방화포 없음","action":"방화포 설치","place":"","item":"m04","full":false,"trade":"기계"}]\n```');
await dl.locator('button:has-text("넣기")').click();await q.waitForSelector('.aidlg',{state:'detached'});
const k=n=>q.locator(`.aicard:has(b.no:text-is("No.${n}"))`);
assert.equal(await k(1).locator('label.af:has-text("내용") input').inputValue(),'방화포 미설치');
assert.equal(await k(1).locator('.seg button[aria-pressed="true"]').textContent(),'확인 필요');
assert.equal(await k(2).locator('label.af:has-text("내용") input').inputValue(),'<b>굵게</b> 소화기 양호');assert.equal(await q.locator('.aicard b:text-is("굵게")').count(),0);
await k(2).locator('summary').click();assert.ok((await k(2).locator('.aiorig').textContent()).includes('Claude (직접 붙여넣기)'));
assert.equal(calls(),before);ok('Claude 앱 방식: 답 검사(규칙5·8) 후 AI 초안 저장, 서버 호출 없음');
// 다시 쓰기 = 그 사진만 질문 글
await k(1).locator('button:has-text("다시 쓰기")').click();await k(1).locator('button:has-text("한 번 더")').click();
const d1=q.locator('.aidlg:has-text("Claude로 글 쓰기 — 사진 1장")');await d1.waitFor();
await d1.locator('textarea').fill('{"text":"방화포 설치 필요","status":"bad","issue":"방화포 없음","action":"설치","place":"","item":"m04","full":true,"trade":"전기"}');
await d1.locator('button:has-text("넣기")').click();await q.waitForSelector('.aidlg',{state:'detached'});
assert.equal(await k(1).locator('.seg button[aria-pressed="true"]').textContent(),'지적');ok('Claude 앱 방식: 다시 쓰기(1장)');
// 직원마다 다른 AI: ChatGPT로 바꾸면 안내·버튼·기록 이름이 ChatGPT로
await q.click('button:has-text("AI 설정")');await q.locator('.aidlg select[aria-label="내가 쓰는 AI"]').selectOption('ChatGPT');
await q.click('.aidlg button:has-text("저장")');await q.waitForSelector('.aidlg',{state:'detached'});
assert.ok(await q.isVisible('button:has-text("ChatGPT로 쓰기")'));
[fc]=await Promise.all([q.waitForEvent('filechooser'),q.click('button:has-text("앨범")')]);await fc.setFiles([IMG1]);
await q.waitForSelector('.aidlg:has-text("ChatGPT 앱으로 보냅니다")');assert.ok(await q.isVisible('.aidlg li:has-text("모두를 위한 모델 개선")'));
await q.click('.aidlg button:has-text("알겠습니다")');
const d3=q.locator('.aidlg:has-text("ChatGPT로 글 쓰기 — 사진 1장")');await d3.waitFor();
assert.equal(await d3.locator('a.btnlink').getAttribute('href'),'https://chatgpt.com/');
await d3.locator('textarea').fill('{"text":"소화기 비치 양호","status":"ok","issue":"","action":"","place":"","item":"m01","full":true,"trade":"기계"}');
await d3.locator('button:has-text("넣기")').click();await q.waitForSelector('.aidlg',{state:'detached'});
await k(3).locator('summary').click();assert.ok((await k(3).locator('.aiorig').textContent()).includes('ChatGPT (직접 붙여넣기)'));
ok('직원마다 쓰는 AI 선택(ChatGPT): 안내·웹 링크·AI 원본에 이름 기록');
await q.screenshot({path:path.join(WORK,'phone-app.png')});await c2.close();}

assert.deepEqual(errs,[]);console.log(`\n${n} checks passed (screens: ${WORK})`);
}finally{await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exit(1);});
