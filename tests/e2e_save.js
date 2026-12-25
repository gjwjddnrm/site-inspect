/* PDF 저장 · 엑셀 저장 뒤 비우기 · 지난 기록 · 새로고침 버튼 (휴대폰)
   python3 -m http.server 8765 를 켠 뒤: node tests/e2e_save.js [저장 폴더] */
const {chromium,devices}=require('playwright');const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os');
const URL=process.env.URL||'http://localhost:8765/',OUT=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),'sisave-'));let n=0;const ok=m=>{n++;console.log('ok',m);};
const IMG=path.join(__dirname,'sample.jpg');
(async()=>{const b=await chromium.launch({env:{...process.env,LC_ALL:'C.UTF-8'}});const c=await b.newContext({...devices['Galaxy S9+'],acceptDownloads:true});await c.addInitScript(()=>{Reflect.deleteProperty(window,'showDirectoryPicker');window.__sh=[];window.__fail=[];
    navigator.canShare=()=>true;navigator.share=async d=>{window.__sh.push(d.files[0].name);const e=window.__fail.shift();if(e==='hang')return new Promise(()=>{});if(e)throw new DOMException('x',e);};});
  const p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  const unlock=async()=>{await p.fill('#gPw','abcd1234!xy');await p.click('button[type=submit]');await p.waitForSelector('#gate',{state:'hidden',timeout:30000});};
  await p.goto(URL+'#ai');await p.fill('#gSite','을지로3-10지구');await p.fill('#gWho','홍길동');await p.fill('#gPw2','abcd1234!xy');await unlock();await p.waitForSelector('.aihead');assert.equal(await p.inputValue('#aiSite'),'을지로3-10지구');
  const add=async k=>{const [f]=await Promise.all([p.waitForEvent('filechooser'),p.click('.aihead button:has-text("앨범")')]);await f.setFiles(Array(k).fill(IMG));await p.click('.aidlg button:has-text("직접 입력")');await p.waitForSelector('.aidlg',{state:'detached'});};
  const conf=async(i,bad)=>{const k=p.locator('.aicard').nth(i);await k.locator('label.af:has-text("내용") input').first().fill(bad?'용접 구간 방화포 미설치':`소화기 배치 양호 ${i+1}`);await k.locator(bad?'.st-bad':'.st-ok').click();const q=p.locator('.aicard').nth(i);
    if(bad)await q.locator('.aiissue textarea').fill('화기 작업 구간에 방화포가 없음');await q.locator('button:text-is("확인")').click();};
  const save=async(kind,btn,keep)=>{await p.click(`.top button:has-text("${kind} 저장")`);const d=p.locator('.aidlg');await d.waitFor();const t=await d.textContent();const [dl]=await Promise.all([p.waitForEvent('download'),d.locator(`button:has-text("${btn}")`).click()]);const f=path.join(OUT,'out.'+(kind==='PDF'?'pdf':'xlsx'));await dl.saveAs(f);const q=p.locator('.aidlg:has-text("파일을 저장했습니다")');await q.waitFor();const m=await q.textContent();await p.screenshot({path:path.join(OUT,kind+(m.includes('비우지 않았')?'-left':'')+'.png')});if(keep)return{f,t,m,q};await q.locator('button:text-is("닫기")').click();await q.waitFor({state:'detached'});return{f,t,m};};
  await add(3);await conf(0,true);
  let r=await save('엑셀','그래도 저장');await p.waitForFunction(()=>/저장했습니다/.test(document.querySelector('#status').textContent));assert.ok(r.t.includes('비우지 않습니다'));assert.ok(r.m.includes('사진이 2장'),r.m);assert.equal(await p.locator('.aicard').count(),3);ok('미확인 사진이 있으면 엑셀 저장 뒤에도 비우지 않음');
  await conf(1);await conf(2);await p.waitForSelector('.cklist');
  r=await save('PDF','그래도 저장',true);
  {const q=r.q,al=q.locator('.aierr:not([hidden])'),go=()=>q.locator('button.primary').click();await p.evaluate(()=>{window.__fail=['NotAllowedError','NotAllowedError','AbortError',null,'hang'];});
    await go();await al.waitFor();assert.ok((await al.textContent()).includes('[다시 시도]'));await go();await p.waitForFunction(()=>/바로 보내기가 안 됩니다.*다운로드/.test(document.querySelector('.aidlg .aierr').textContent));
    await go();await p.waitForFunction(()=>/취소됐습니다/.test(document.querySelector('.aidlg .aierr').textContent));await p.screenshot({path:path.join(OUT,'share.png')});await go();await al.waitFor({state:'detached'});
    await go();await p.waitForFunction(()=>/안 보이면/.test(document.querySelector('.aidlg .aierr').textContent));
    const nm=await p.evaluate(()=>window.__sh);assert.ok(nm[1].startsWith('site-inspect-')&&nm[1].endsWith('.pdf'),nm.join());await q.locator('button:text-is("닫기")').click();ok('PC로 보내기: 실패·취소·무반응이면 창 안에 안내');}
  const pdf=fs.readFileSync(r.f);assert.equal(pdf.subarray(0,5).toString(),'%PDF-');await p.waitForFunction(()=>/PDF 파일을 저장했습니다/.test(document.querySelector('#status').textContent));
  await p.click('.aitabs button:has-text("사진")');assert.equal(await p.locator('.aicard').count(),3);ok('PDF 저장 (작성 화면은 그대로)');
  /* 미리보기: 보고, 크게 보고, 돌아가고, 거기서 저장 */
  const pv=async()=>{await p.click('.top button:has-text("엑셀 저장")');await p.click('.aidlg button:text-is("미리보기")');await p.waitForSelector('.aidlg.pv .pvpage');};
  await pv();assert.equal(await p.locator('.pvpage').count(),5);assert.equal(await p.locator('.pvbox h4').count(),5);
  await p.waitForFunction(()=>[...document.querySelectorAll('.pvpage img')].every(i=>i.complete&&i.naturalWidth>900));await p.screenshot({path:path.join(OUT,'pv.png')});
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.pvpage')].every(f=>Math.abs(f.clientHeight-f.firstChild.clientHeight)<3)),'쪽이 잘리지 않음');
  const w0=(await p.locator('.pvpage img').first().boundingBox()).width;await p.locator('.pvpage').first().click({position:{x:120,y:60}});assert.ok((await p.locator('.pvpage img').first().boundingBox()).width>w0*2);await p.screenshot({path:path.join(OUT,'pvbig.png')});await p.locator('.pvpage').first().click();
  for(const t of ['고치러 가기','PDF 저장','엑셀 저장']){const x=await p.locator(`.pv button:text-is("${t}")`).boundingBox();assert.ok(x.x>=0&&x.x+x.width<=p.viewportSize().width&&x.y+x.height<=p.viewportSize().height,t);}
  await p.click('.pv button:has-text("고치러 가기")');assert.equal(await p.locator('.aicard').count(),3);ok('미리보기 5쪽, 크게 보기, 돌아가면 그대로');
  {await pv();const [dl]=await Promise.all([p.waitForEvent('download'),p.click('.pv button:text-is("PDF 저장")')]);assert.ok(dl.suggestedFilename().endsWith('.pdf'));await p.click('.aidlg button:text-is("닫기")');assert.equal(await p.locator('.aicard').count(),3);
   await pv();const [x]=await Promise.all([p.waitForEvent('download'),p.click('.pv button:text-is("엑셀 저장")')]);assert.ok(x.suggestedFilename().endsWith('.xlsx'));await p.waitForSelector('.aidlg:has-text("새로 시작합니다")');await p.click('.aidlg button:text-is("닫기")');
   await p.click('.aitabs button:has-text("지난 기록")');await p.click('.pastrow button:text-is("미리보기")');await p.waitForSelector('.pvpage');assert.equal(await p.locator('.pvpage').count(),5);await p.click('.pv button:text-is("닫기")');
   await p.click('.pastrow button:has-text("다시 열기")');await p.waitForSelector('.aicard');ok('미리보기에서 바로 저장, 지난 기록 미리보기');}
  r=await save('엑셀','그래도 저장');assert.ok(r.t.includes('[지난 기록]에 30일'));await p.waitForSelector('.empty:has-text("아직 사진이 없습니다")');assert.equal(await p.locator('.aicard').count(),0);await p.screenshot({path:path.join(OUT,'reset.png')});ok('엑셀 저장 뒤 작성 화면이 비워짐');
  assert.ok(r.m.includes('새로 시작합니다'));assert.ok(r.m.includes('[내 파일]')&&!r.m.includes('PC로 보내기'),r.m);ok('엑셀 창에는 안 되는 공유 버튼 대신 보내는 순서');
  await add(1);assert.equal(await p.locator('.aicard .no').textContent(),'No.1');ok('같은 달·공종으로 새로 시작 (No.1부터)');
  await p.click('.aitabs button:has-text("지난 기록")');await p.screenshot({path:path.join(OUT,'past.png')});
  {const [dl]=await Promise.all([p.waitForEvent('download'),p.click('.pastrow button:has-text("PDF")')]);await dl.saveAs(path.join(OUT,'past.pdf'));await p.locator('.aidlg button:text-is("닫기")').click();assert.ok(await p.locator('.pastrow').isVisible());ok('지난 기록에서 다시 받기');}
  await p.click('.pastrow button:has-text("다시 열기")');assert.ok((await p.textContent('#status')).includes('작성 중인 사진이 있습니다'));
  await p.click('.aitabs button:has-text("사진")');await p.locator('.aicard button:has-text("삭제")').click();await p.click('.aitabs button:has-text("지난 기록")');await p.click('.pastrow button:has-text("다시 열기")');await p.waitForSelector('.aicard');assert.equal(await p.locator('.aicard').count(),3);ok('다시 열기: 작성 중이면 막고, 비어 있으면 복구');
  assert.ok(await p.evaluate(()=>getComputedStyle(document.documentElement).overscrollBehaviorY==='none'));
  await p.locator('.aicard').nth(1).locator('label.af:has-text("위치") input').fill('지하2층 기계실');await Promise.all([p.waitForEvent('load'),p.click('.top .rld')]);await p.waitForSelector('#gPw');await unlock();await p.waitForSelector('.aicard');
  assert.equal(await p.locator('.aicard').nth(1).locator('label.af:has-text("위치") input').inputValue(),'지하2층 기계실');ok('당겨서 새로고침 꺼짐, ↻ 버튼은 저장하고 새로고침');
  /* 30일이 지나면 사진 파일은 지워지고 글은 남음 */
  await p.locator('.aicard').nth(1).locator('button:text-is("확인")').click();await p.waitForSelector('.cklist');await save('엑셀','그래도 저장');await p.waitForSelector('.empty:has-text("아직 사진이 없습니다")');
  const files=()=>p.evaluate(()=>new Promise(res=>{const r=indexedDB.open('site-inspect-sec');r.onsuccess=()=>{const q=r.result.transaction('kv').objectStore('kv').getAllKeys();q.onsuccess=()=>res(q.result.map(String));};}));
  const f0=(await files()).length;await p.clock.install({time:new Date(Date.now()+31*864e5)});await p.reload();await unlock();await p.click('.aitabs button:has-text("지난 기록")');assert.ok((await p.locator('.pastrow').textContent()).includes('사진 지워짐'));assert.equal((await files()).length,f0-3);ok('30일 뒤 사진만 자동으로 지움');
  /* 확인 안 한 사진이 있어도 직접 비울 수 있음 */
  await p.click('.aitabs button:has-text("사진")');await add(1);r=await save('엑셀','사진 없이 저장',true);await r.q.locator('button:has-text("그래도 비우기")').click();await r.q.locator('button:has-text("한 번 더")').click();await p.waitForSelector('.empty:has-text("아직 사진이 없습니다")');ok('그래도 비우기');
  /* 새 버전 알림 */
  await p.route(u=>u.search.startsWith('?t='),async t=>{const x=await t.fetch();await t.fulfill({response:x,body:(await x.text()).replace(/app\.js\?v=[0-9a-f]+/,'app.js?v=0000000000')});});
  await p.clock.fastForward(6e5);await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForSelector('.undo:has-text("새 화면이 나왔습니다")');ok('예전 화면이 떠 있으면 새로고침 안내');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=screen.width));assert.deepEqual(errs,[]);await b.close();console.log(n+' checks passed',OUT);})().catch(e=>{console.error(e);process.exit(1);});
