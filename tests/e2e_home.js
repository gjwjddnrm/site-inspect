/* 첫 화면(양식 고르기) — 휴대폰·PC
   python3 -m http.server 8765 를 켠 뒤: node tests/e2e_home.js [화면 저장 폴더] */
const {chromium,devices}=require('playwright');const assert=require('assert');
const URL=process.env.URL||'http://localhost:8765/',OUT=process.argv[2];let n=0;const ok=m=>{n++;console.log('ok',m);};
(async()=>{const b=await chromium.launch();
for(const [k,o] of [['phone',devices['Galaxy S9+']],['pc',{viewport:{width:1500,height:800}}]]){
  const c=await b.newContext(o);await c.addInitScript(()=>{Reflect.deleteProperty(window,'showDirectoryPicker');});
  const p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  const shot=async x=>{if(OUT)await p.screenshot({path:`${OUT}/${k}_${x}.png`});};
  const fits=async x=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth&&innerWidth<=screen.width),k+' 가로 넘침: '+x);
  await p.goto(URL);await p.fill('#gSite','을지로3-10지구');await p.fill('#gWho','홍길동');await p.fill('#gPw','abcd1234!xy');await p.fill('#gPw2','abcd1234!xy');await p.click('button[type=submit]');
  await p.waitForSelector('.pick',{timeout:30000});await shot('1_home');await fits('첫 화면');
  const names=await p.$$eval('.pick b',a=>a.map(x=>x.textContent));assert.equal(names[0],'안전보건목표 추진과제 성과측정표');assert.ok(names.includes('일일 안전점검표'));ok(k+': 열면 바로 양식 고르기, 성과측정표도 양식 중 하나');
  assert.equal(await p.locator('#menu a:has-text("홈")').count(),0);assert.equal(await p.locator('.sb').isVisible(),k==='pc');ok(k+': 홈 메뉴 없음');
  await p.click('.pick:has-text("성과측정표")');await p.waitForSelector('.aihead');await shot('2_ai');await fits('성과측정표');
  assert.ok((await p.locator('#aiSite').boundingBox()).width>110);
  const back=async()=>{if(k==='phone')await p.click('#btnBack');else{assert.equal(await p.locator('#btnBack').isVisible(),false);await p.click('a.brand');}await p.waitForSelector('.pick');};
  await back();ok(k+': 성과측정표 열기 → 목록으로 돌아오기');
  await p.click('.pick:has-text("일일 안전점검표")');await shot('3_start');await p.click('button:has-text("새 점검 시작")');await p.waitForSelector('.ci');await shot('4_write');await fits('작성');
  await p.locator('.ci').first().locator('.seg button').nth(1).click();await p.fill('.ci.bad input[id^=n_]','난간 누락');await p.waitForTimeout(1200);
  await back();await shot('5_home_draft');await fits('기록 있는 첫 화면');
  assert.ok(await p.locator('.hcard:has-text("이어서 하기") a').count()===1&&await p.locator('.hcard:has-text("미조치 지적사항 1건") a').count()===1);
  await p.click('.hcard:has-text("이어서 하기") a');await p.waitForSelector('.ci.bad');assert.equal(await p.inputValue('.ci.bad input[id^=n_]'),'난간 누락');ok(k+': 이어서 하기·미조치 바로 열기');
  await back();if(k==='phone'){await p.click('button:has-text("현장 정보"):visible');await p.waitForSelector('#dCfg[open]');await p.keyboard.press('Escape');await p.click('button:has-text("보안 설정·백업"):visible');await p.waitForSelector('#dSec[open]');await p.click('#dSec [data-close]');}
  await p.click('button:has-text("잠그기"):visible');await p.waitForSelector('#gPw');ok(k+': 현장 정보·보안 설정·잠그기');
  assert.deepEqual(errs,[]);await c.close();}
await b.close();console.log(n+' checks passed');})().catch(e=>{console.error(e);process.exit(1);});
