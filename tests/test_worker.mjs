// Gemini 중계(worker/gemini-worker.mjs) 검사 — Gemini 대신 가짜 응답으로
import assert from 'node:assert';import {createRequire} from 'node:module';import fs from 'node:fs';
const require=createRequire(import.meta.url);const C=require('../ai-core.js');
const W=await import('../worker/gemini-worker.mjs');const worker=W.default;
let n=0;const t=async(name,fn)=>{await fn();n++;console.log('ok -',name);};
const items=[{id:'m01',name:'소화기 배치'},{id:'m02',name:'피난유도선'}];
const jpg=fs.readFileSync(new URL('./sample.jpg',import.meta.url)).toString('base64');
const ORIGIN='https://gjwjddnrm.github.io',env={GEMINI_API_KEY:'k-test',TEAM_CODES:'team-code-2026'};
const req=(path,body,h={})=>new Request('https://w.example'+path,{method:'POST',headers:{Origin:ORIGIN,'Content-Type':'application/json',Authorization:'Bearer team-code-2026',...h},body:body&&JSON.stringify(body)});
await t('질문 글이 화면(ai-core.js)과 같음',()=>{assert.strictEqual(W.buildPrompt('기계',items.map(x=>[x.id,x.name])),C.buildPrompt('기계',items));});
await t('주소·코드·화면 주소 검사',async()=>{
  assert.strictEqual((await worker.fetch(req('/api/ping',{},{Authorization:'Bearer wrong-code-xx'}),env)).status,401);
  assert.strictEqual((await worker.fetch(req('/api/ping',{},{Origin:'https://evil.example'}),env)).status,403);
  assert.strictEqual((await worker.fetch(req('/x',{}),env)).status,404);
  assert.strictEqual((await worker.fetch(req('/api/ping',{}),{TEAM_CODES:'team-code-2026'})).status,503);
  const r=await worker.fetch(req('/api/ping',{}),env);assert.strictEqual(r.status,200);assert.strictEqual(r.headers.get('Access-Control-Allow-Origin'),ORIGIN);
  assert.strictEqual((await r.json()).provider,'Google Gemini');});
await t('사진·항목 검사 (JPEG만, 이상한 글자 거부)',async()=>{
  for(const body of [{trade:'기계',items,image:'iVBORw0KGgo='},{trade:'기계',items,image:'/9j/"}],"x'},{trade:'x',items,image:jpg},{trade:'기계',items:[{id:'A B',name:'x'}],image:jpg}])
    assert.strictEqual((await worker.fetch(req('/api/analyze',body),env)).status,400);});
await t('Gemini 응답 검사 (규칙 5: 모르는 status→chk, 없는 항목 버림)',async()=>{
  let sent;const fake=async(url,o)=>{sent={url,o};return new Response(JSON.stringify({modelVersion:'gemini-x',candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({text:' 소화기 배치 양호 ',status:'weird',issue:'',action:'',place:'',item:'zz9',full:true,trade:'우주'})}]}}]}),{status:200});};
  const out=await W.analyze(env,W.parseBody({trade:'기계',items,image:jpg}),fake);
  assert.deepStrictEqual(out.result,{text:'소화기 배치 양호',status:'chk',issue:'',action:'',place:'',item:'',full:false,trade:''});
  assert.strictEqual(sent.o.headers['x-goog-api-key'],'k-test');assert.ok(!sent.url.includes('k-test'));      // 키는 주소에 안 넣음
  const b=JSON.parse(sent.o.body);assert.strictEqual(b.contents[0].parts[0].inline_data.data,jpg);assert.ok(b.contents[0].parts[1].text.includes('m02: 피난유도선'));});
await t('거절·한도·끊김은 오류 문구로 (자동 재시도 없음)',async()=>{
  const q=W.parseBody({trade:'기계',items,image:jpg});let calls=0;
  const mk=(st,obj)=>async()=>{calls++;return new Response(JSON.stringify(obj),{status:st});};
  await assert.rejects(W.analyze(env,q,mk(400,{error:{message:'API key not valid'}})),/400: API key not valid/);
  await assert.rejects(W.analyze(env,q,mk(200,{promptFeedback:{blockReason:'SAFETY'}})),/거절/);
  await assert.rejects(W.analyze(env,q,mk(200,{candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:'{'}]}}]})),/끝내지/);
  assert.strictEqual(calls,3);});
await t('기본 모델이 없거나 바쁘면 쓸 수 있는 다른 Flash 모델로 (최대 2개, 같은 모델 재시도 안 함)',async()=>{
  const q=W.parseBody({trade:'기계',items,image:jpg});const seen=[];
  const ok=JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({text:'양호',status:'ok',issue:'',action:'',place:'',item:'m01',full:false,trade:'기계'})}]}}]});
  const list={models:[{name:'models/gemini-9-flash',supportedGenerationMethods:['generateContent']},{name:'models/gemini-9-flash-image',supportedGenerationMethods:['generateContent']},
    {name:'models/gemini-8-flash',supportedGenerationMethods:['generateContent']},{name:'models/gemini-9-pro',supportedGenerationMethods:['generateContent']}]};
  const fake=async(url,o)=>{if(url.includes('models?'))return new Response(JSON.stringify(list));const m=url.match(/models\/([^:]+):/)[1];seen.push(m);
    return m==='gemini-8-flash'?new Response(ok):new Response(JSON.stringify({error:{message:'overloaded'}}),{status:503});};
  const out=await W.analyze(env,q,fake);assert.deepStrictEqual(seen,['gemini-flash-latest','gemini-9-flash','gemini-8-flash']);assert.strictEqual(out.model,'gemini-8-flash');
  seen.length=0;await assert.rejects(W.analyze(env,q,async(url)=>url.includes('models?')?new Response(JSON.stringify(list)):(seen.push(1),new Response('{}',{status:503}))),/바쁩니다/);
  assert.strictEqual(seen.length,3);});
await t('사고 수준 낮춤 · 모르는 모델이면 설정 없이 · 늦으면 다음 모델',async()=>{
  const q=W.parseBody({trade:'기계',items,image:jpg});const bodies=[];
  const ok=JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({text:'양호',status:'ok',issue:'',action:'',place:'',item:'',full:false,trade:''})}]}}]});
  await W.analyze(env,q,async(u,o)=>{const b=JSON.parse(o.body);bodies.push(b.generationConfig.thinkingConfig);
    return b.generationConfig.thinkingConfig?new Response(JSON.stringify({error:{message:'thinking_level is not supported'}}),{status:400}):new Response(ok);});
  assert.deepStrictEqual(bodies,[{thinkingLevel:'low'},undefined]);
  const list={models:[{name:'models/gemini-8-flash',supportedGenerationMethods:['generateContent']}]};const seen=[];
  const slow=(u,o)=>new Promise((res,rej)=>{if(u.includes('models?'))return res(new Response(JSON.stringify(list)));const m=u.match(/models\/([^:]+):/)[1];seen.push(m);
    if(m==='gemini-8-flash')return res(new Response(ok));o.signal.addEventListener('abort',()=>{const e=new Error('x');e.name='AbortError';rej(e);});});
  const real=globalThis.setTimeout;globalThis.setTimeout=(f,ms)=>real(f,ms>=40000?10:ms);   // 40초를 짧게
  try{const out=await W.analyze(env,q,slow);assert.strictEqual(out.model,'gemini-8-flash');assert.deepStrictEqual(seen,['gemini-flash-latest','gemini-8-flash']);}
  finally{globalThis.setTimeout=real;}});
console.log(`\n${n} worker tests passed`);
