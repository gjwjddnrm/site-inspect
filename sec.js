/* =====================================================================
   건설현장 점검 플랫폼 보안 코어 (소방안전관리도 WOOMI · MECH-PM 과 같은 방식)
   - 비밀번호 잠금 + 저장 자료 암호화
     자료 키(DEK, 무작위 32바이트, AES-256-GCM)를 비밀번호에서 만든 키(PBKDF2-SHA256 60만 회)로 감싸 보관
     → 비밀번호를 바꿔도 자료는 다시 암호화하지 않음 (도중에 끊겨도 자료 손실 없음)
   - 저장 폴더 안 모든 파일(점검 기록·현장 사진·서명)은 암호문(.enc)으로만 저장
   - 폴더 기능이 없는 브라우저(휴대폰 등)는 브라우저 내부(IndexedDB)에 같은 암호문으로 저장
   - 비밀번호는 어디에도 저장하지 않음. 현장명·담당자 이름도 암호화된 설정 파일 안에만 있음
   - 틀린 비밀번호 5번부터 대기 시간 (화면이 아니라 이 코어가 직접 지킴)
   - 일정 시간 조작이 없으면 자동 잠금, 한 번에 한 창(탭)만
   자료는 이 컴퓨터 안에만 있고, 어떤 서버로도 전송되지 않습니다.
   ===================================================================== */
(function(){
  "use strict";
  if(window.SSec) return;

  var MAGIC = [0x53, 0x49, 0x43, 0x31];       // "SIC1" : 암호 파일 표시
  var ITER = 600000, ITER_MIN = 100000, ITER_MAX = 2000000;
  var MIN_PW = 10;
  var META = "보안정보.json";                   // 솔트·반복 횟수·감싼 자료 키·검증값 (비밀번호·실명 없음)
  var TRY_KEY = "sic_sec_tries_v1", IDLE_KEY = "sic_sec_idle_min";
  var TAB_LOCK = "site-inspect-tab";
  var te = new TextEncoder(), td = new TextDecoder();
  var subtle = window.crypto && window.crypto.subtle;
  var canFS = "showDirectoryPicker" in window;
  /* 휴대폰(앱 안 브라우저 포함)은 폴더 쓰기 권한이 불안정 → 폴더 대신 이 기기 브라우저 안에 암호화 저장 */
  var MOBILE = navigator.userAgentData ? !!navigator.userAgentData.mobile : /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  var hasFS = canFS && !MOBILE;

  var KEY = null;            // 메모리에만 있는 자료 키 (추출 불가)
  var mode = "none";         // "fs" = 내 PC 폴더, "idb" = 브라우저 내부(폴더 기능이 없는 브라우저)
  var dir = null;            // 저장 폴더 핸들
  var BROKEN = false;        // 풀지 못한 파일이 있으면 덮어쓰기 방지를 위해 저장 중지
  var pending = 0;
  var beforeLock = null, onBroken = null;

  /* ---------------- 암호 유틸 ---------------- */
  function b64(u8){ var s = "", C = 0x8000; for(var i = 0; i < u8.length; i += C) s += String.fromCharCode.apply(null, u8.subarray(i, i + C)); return btoa(s); }
  function unb64(s){ var b = atob(s), u = new Uint8Array(b.length); for(var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function rnd(n){ var u = new Uint8Array(n); crypto.getRandomValues(u); return u; }
  function safeIter(n){ n = Number(n); if(!(n >= ITER_MIN && n <= ITER_MAX) || Math.floor(n) !== n) throw new Error("파일 형식이 올바르지 않아요."); return n; }
  async function deriveKey(pw, salt, iter){
    iter = safeIter(iter);
    var base = await subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveKey"]);
    return subtle.deriveKey({ name:"PBKDF2", hash:"SHA-256", salt:salt, iterations:iter }, base, { name:"AES-GCM", length:256 }, false, ["encrypt", "decrypt"]);
  }
  function importDek(raw){ return subtle.importKey("raw", raw, { name:"AES-GCM" }, false, ["encrypt", "decrypt"]); }
  async function seal(key, bytes){            // MAGIC(4) + IV(12) + 암호문
    var iv = rnd(12), ct = new Uint8Array(await subtle.encrypt({ name:"AES-GCM", iv:iv }, key, bytes));
    var out = new Uint8Array(16 + ct.length); out.set(MAGIC, 0); out.set(iv, 4); out.set(ct, 16); return out;
  }
  function isSealed(b){ return b && b.length > 16 && b[0] === MAGIC[0] && b[1] === MAGIC[1] && b[2] === MAGIC[2] && b[3] === MAGIC[3]; }
  async function open_(key, b){
    if(!isSealed(b)) throw new Error("암호 파일이 아니에요.");
    return new Uint8Array(await subtle.decrypt({ name:"AES-GCM", iv:b.subarray(4, 16) }, key, b.subarray(16)));
  }
  async function sealStr(key, s){ return b64(await seal(key, te.encode(s))); }
  async function openStr(key, s){ return td.decode(await open_(key, unb64(s))); }

  /* ---------------- 작은 키-값 저장소 (폴더 핸들, 폴더 기능 없는 브라우저의 자료) ---------------- */
  var IDB = { db:null,
    open:function(){ return this.db || (this.db = new Promise(function(res, rej){ var r = indexedDB.open("site-inspect-sec", 1); r.onupgradeneeded = function(){ r.result.createObjectStore("kv"); }; r.onsuccess = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); }; })); },
    req:async function(m, fn){ var d = await this.open(); return new Promise(function(res, rej){ var t = d.transaction("kv", m), st = t.objectStore("kv"), r = fn(st), out; if(r) r.onsuccess = function(){ out = r.result; }; t.oncomplete = function(){ res(out); }; t.onerror = t.onabort = function(){ rej(t.error); }; }); },
    get:function(k){ return this.req("readonly", function(s){ return s.get(k); }); },
    set:function(k, v){ return this.req("readwrite", function(s){ s.put(v, k); }); },
    del:function(k){ return this.req("readwrite", function(s){ s.delete(k); }); },
    keys:function(){ return this.req("readonly", function(s){ return s.getAllKeys(); }); }
  };

  /* ---------------- 실제 파일 읽기·쓰기 ---------------- */
  function okPath(p){ if(typeof p !== "string" || !p || /(^|\/)\.\.?(\/|$)|\\|^\/|[\u0000-\u001f:*?"<>|]/.test(p)) throw new Error("잘못된 경로: " + p); return p; }
  async function dirFor(path, create){ var parts = path.split("/"); parts.pop(); var d = dir; for(var i = 0; i < parts.length; i++) d = await d.getDirectoryHandle(parts[i], { create:create }); return d; }
  async function physRead(path){
    okPath(path);
    if(mode === "fs"){
      try{ var d = await dirFor(path, false); var f = await (await d.getFileHandle(path.split("/").pop())).getFile(); return new Uint8Array(await f.arrayBuffer()); }
      catch(e){ if(e.name === "NotFoundError" || e.name === "TypeMismatchError") return null; throw e; }
    }
    var v = await IDB.get("f:" + path); return v ? new Uint8Array(v) : null;
  }
  async function physWrite(path, bytes){
    okPath(path); pending++;
    try{
      if(mode === "fs"){ var d = await dirFor(path, true); var fh = await d.getFileHandle(path.split("/").pop(), { create:true }); var w = await fh.createWritable(); await w.write(bytes); await w.close(); return; }
      await IDB.set("f:" + path, bytes);
    }finally{ pending--; }
  }
  async function physRemove(path){
    okPath(path);
    if(mode === "fs"){ try{ var d = await dirFor(path, false); await d.removeEntry(path.split("/").pop()); }catch(e){ if(e.name !== "NotFoundError") throw e; } return; }
    await IDB.del("f:" + path);
  }
  async function physList(dirPath){
    okPath(dirPath);
    if(mode === "fs"){
      var out = [], d = dir;
      try{ var ps = dirPath.split("/"); for(var i = 0; i < ps.length; i++) d = await d.getDirectoryHandle(ps[i]); }catch(e){ return out; }
      var walk = async function(dh, pre){ for await (var ent of dh.entries()){ if(ent[1].kind === "directory") await walk(ent[1], pre + ent[0] + "/"); else out.push(pre + ent[0]); } };
      await walk(d, dirPath + "/"); return out;
    }
    return (await IDB.keys()).filter(function(k){ return String(k).indexOf("f:" + dirPath + "/") === 0; }).map(function(k){ return String(k).slice(2); });
  }

  /* ---------------- 저장 폴더 연결 ---------------- */
  async function connect(){
    if(!subtle) return "unsupported";
    var hd = canFS ? await IDB.get("dirHandle").catch(function(){ return null; }) : null;
    if(MOBILE && hd) hasFS = true;          // 예전에 휴대폰에서 폴더를 골라 쓰던 경우는 그대로
    if(!hasFS){ mode = "idb"; persist(); return "ready"; }
    if(!hd) return "nofolder";
    dir = hd;
    if(await hd.queryPermission({ mode:"readwrite" }) === "granted"){ mode = "fs"; return "ready"; }
    return "ask";
  }
  async function reconnect(){ if(!dir) return false; if(await dir.requestPermission({ mode:"readwrite" }) !== "granted") return false; mode = "fs"; return true; }
  async function pickFolder(){
    var hd = await window.showDirectoryPicker({ id:"site-inspect", mode:"readwrite", startIn:"documents" });
    if(await hd.requestPermission({ mode:"readwrite" }) !== "granted") throw new Error("denied");
    if(KEY){ KEY = null; }   // 다른 폴더 = 다른 비밀번호
    await IDB.set("dirHandle", hd); dir = hd; mode = "fs";
  }

  /* ---------------- 잠금 정보 ---------------- */
  async function getMeta(){
    var b = await physRead(META); if(!b) return null;
    try{ var m = JSON.parse(td.decode(b)); return m && m.salt && m.wk && m.check ? m : { bad:true }; }catch(e){ return { bad:true }; }
  }
  function metaOk(m){
    try{ if(m.bad || unb64(m.salt).length !== 16) return false; safeIter(m.iter); return typeof m.wk === "string" && typeof m.check === "string"; }catch(e){ return false; }
  }
  function corrupt(){ var e = new Error("잠금 정보(보안정보.json)가 손상됐어요. 암호화 백업으로 복원해 주세요."); e.code = "meta-corrupt"; return e; }

  /* 비밀번호 대입 막기 */
  function ls(){ try{ return window.localStorage; }catch(e){ return null; } }
  function tries(){ try{ var t = JSON.parse(ls().getItem(TRY_KEY) || "{}"); return { f:+t.f || 0, w:+t.w || 0 }; }catch(e){ return { f:0, w:0 }; } }
  function waitSeconds(){ var w = tries().w - Date.now(); return w > 0 ? Math.ceil(w / 1000) : 0; }
  function failed(){ var t = tries(); t.f++; if(t.f >= 5) t.w = Date.now() + Math.min(900, 15 * Math.pow(2, t.f - 5)) * 1000; try{ ls().setItem(TRY_KEY, JSON.stringify(t)); }catch(e){} }
  function passed(){ try{ ls().removeItem(TRY_KEY); }catch(e){} }
  function tooSoon(){ var s = waitSeconds(); if(s){ var e = new Error("잠시 후 다시 시도해 주세요. (" + s + "초)"); e.code = "wait"; e.wait = s; throw e; } }

  async function openRaw(m, pw){
    var kek = await deriveKey(pw, unb64(m.salt), m.iter);
    try{ return unb64(await openStr(kek, m.wk)); }catch(e){ return null; }
  }
  async function checkPw(m, pw){
    if(!m || !metaOk(m)) throw corrupt();
    tooSoon();
    var r = await openRaw(m, pw);
    if(!r){ failed(); return null; }
    passed(); return r;
  }
  async function wrapMeta(rawDek, pw, base){
    var salt = rnd(16), kek = await deriveKey(pw, salt, ITER);
    var m = { app:"site-inspect", v:1, salt:b64(salt), iter:ITER, wk:await sealStr(kek, b64(rawDek)), check:base.check, created:base.created || new Date().toISOString() };
    if(base.changed) m.changed = base.changed;
    return m;
  }

  var WEAK = ["password", "passwd", "qwer", "asdf", "zxcv", "123456", "234567", "345678", "456789", "987654", "abcdef", "iloveyou", "admin", "woomi", "mech", "site", "inspect", "1q2w3e", "q1w2e3"];
  function pwProblem(pw){
    pw = String(pw || "");
    if(pw.length < MIN_PW) return "비밀번호는 " + MIN_PW + "자 이상이어야 해요.";
    var kinds = (/[a-zA-Z]/.test(pw) ? 1 : 0) + (/[0-9]/.test(pw) ? 1 : 0) + (/[^a-zA-Z0-9]/.test(pw) ? 1 : 0);
    if(kinds < 2 && pw.length < 16) return "영문·숫자·특수문자 중 2가지 이상을 섞어 주세요. (16자 이상이면 한 가지도 괜찮아요)";
    if(/^(.)\1+$/.test(pw)) return "같은 글자만 반복한 비밀번호는 쓸 수 없어요.";
    var low = pw.toLowerCase();
    for(var i = 0; i < WEAK.length; i++) if(low.indexOf(WEAK[i]) >= 0) return "\"" + WEAK[i] + "\"처럼 흔한 글자가 들어간 비밀번호는 쓸 수 없어요.";
    return "";
  }

  async function hasMeta(){ return !!(await getMeta()); }
  /* 이 폴더의 잠금 정보가 다른 프로그램(예: 공사 관리 플랫폼) 것이면 true — 남의 폴더에 섞어 쓰지 않기 위해 */
  async function foreignMeta(){ var b = await physRead(META); if(!b) return false;
    try{ var m = JSON.parse(td.decode(b)); return !!(m && typeof m === "object" && m.app !== "site-inspect"); }catch(e){ return false; } }
  async function setup(pw){
    var bad = pwProblem(pw); if(bad) throw new Error(bad);
    if(await getMeta()) throw new Error("이 폴더에는 이미 비밀번호가 설정되어 있어요.");
    if(!(await tabReady())) throw new Error("다른 창(탭)에 열려 있어요.");
    var r = rnd(32); var k = await importDek(r);
    var meta = await wrapMeta(r, pw, { check:await sealStr(k, "sic-ok") });
    r.fill(0);
    await physWrite(META, te.encode(JSON.stringify(meta, null, 1)));
    KEY = k; BROKEN = false;
  }
  async function unlock(pw){
    var m = await getMeta(); if(!m) throw new Error("no-meta");
    if(!(await tabReady())) throw new Error("다른 창(탭)에 열려 있어요.");
    var r = await checkPw(m, pw); if(!r) return false;
    var k = await importDek(r); r.fill(0);
    try{ if(await openStr(k, m.check) !== "sic-ok") throw 0; }catch(e){ throw corrupt(); }
    KEY = k; BROKEN = false; return true;
  }
  async function changePassword(oldPw, newPw){
    var bad = pwProblem(newPw); if(bad) throw new Error(bad);
    var m = await getMeta(); var r = await checkPw(m, oldPw); if(!r) return false;
    var nm = await wrapMeta(r, newPw, { check:m.check, created:m.created, changed:new Date().toISOString() });
    r.fill(0);
    await physWrite(META, te.encode(JSON.stringify(nm, null, 1)));
    return true;
  }

  /* ---------------- 암호화 파일 API (앱은 이것만 씀) ----------------
     경로는 확장자 없이 받고, 실제 파일은 "<경로>.enc" 로 저장 */
  function need(){ if(!KEY) throw new Error("잠금 상태에서는 읽거나 저장할 수 없어요."); }
  function guardWrite(){ need(); if(BROKEN) throw new Error("일부 자료를 열지 못해 저장을 멈췄어요. 화면을 다시 불러오거나 백업으로 복원해 주세요."); }
  function markBroken(p){ if(BROKEN) return; BROKEN = true; console.error("[보안] 파일을 풀지 못했어요:", p); if(onBroken) try{ onBroken(p); }catch(e){} }
  async function readJSON(p){
    need();
    var b = await physRead(p + ".enc");
    if(b){ try{ return JSON.parse(td.decode(await open_(KEY, b))); }catch(e){ markBroken(p); throw new Error("파일을 열지 못했어요: " + p); } }
    return null;
  }
  async function writeJSON(p, obj){ guardWrite(); await physWrite(p + ".enc", await seal(KEY, te.encode(JSON.stringify(obj)))); }
  async function readBlob(p, type){
    need(); var b = await physRead(p + ".enc"); if(!b) return null;
    try{ return new Blob([await open_(KEY, b)], { type:type || "application/octet-stream" }); }catch(e){ markBroken(p); throw new Error("파일을 열지 못했어요: " + p); }
  }
  async function writeBlob(p, blob){ guardWrite(); await physWrite(p + ".enc", await seal(KEY, new Uint8Array(await blob.arrayBuffer()))); }
  async function remove(p){ guardWrite(); await physRemove(p + ".enc"); }
  async function list(d){
    need(); var seen = {}, out = [];
    (await physList(d)).forEach(function(f){ var m = f.match(/^(.*)\.enc$/); if(m && !seen[m[1]]){ seen[m[1]] = 1; out.push(m[1]); } });
    return out;
  }
  /* ---------------- 암호화 백업 ----------------
     앱이 묶은 바이트(기록 + 사진)를 백업 비밀번호(= 지금 비밀번호)로 따로 암호화 */
  async function exportBackup(pw, bytes){
    var r0 = await checkPw(await getMeta(), pw); if(!r0) return false; r0.fill(0);
    var salt = rnd(16), bk = await deriveKey(pw, salt, ITER);
    var body = await seal(bk, bytes);
    var head = JSON.stringify({ sicBackup:1, salt:b64(salt), iter:ITER });
    var d = new Date(), p = function(n){ return String(n).padStart(2, "0"); };
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([head, "\n", body], { type:"application/octet-stream" }));
    a.download = "현장점검_암호화백업_" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "_" + p(d.getHours()) + p(d.getMinutes()) + ".sibak";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(a.href); }, 60000);
    return true;
  }
  async function importBackup(file, pw){
    var buf = new Uint8Array(await file.arrayBuffer()), nl = buf.indexOf(10);
    if(nl < 0 || nl > 400) throw new Error("백업 파일 형식이 아니에요.");
    var head; try{ head = JSON.parse(td.decode(buf.subarray(0, nl))); }catch(e){ throw new Error("백업 파일 형식이 아니에요."); }
    if(!head || !head.sicBackup || typeof head.salt !== "string") throw new Error("백업 파일 형식이 아니에요.");
    tooSoon();
    var bk = await deriveKey(pw, unb64(head.salt), head.iter), out;
    try{ out = await open_(bk, buf.subarray(nl + 1)); }catch(e){ failed(); return false; }
    passed(); BROKEN = false;
    return out;
  }

  /* 휴대폰 등 브라우저 내부 저장일 때: 브라우저가 공간 정리로 지우지 않게 요청 */
  function persist(){ try{ if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function(){}); }catch(e){} }
  async function usage(){ try{ var e = await navigator.storage.estimate(); return { used:e.usage || 0, quota:e.quota || 0 }; }catch(e){ return null; } }

  /* ---------------- 한 번에 한 창(탭)만 ---------------- */
  var tabHeld = null, tabWaiter = null, bc = null;
  try{ bc = new BroadcastChannel("site-inspect-tab"); bc.onmessage = function(ev){ if(ev.data === "takeover" && tabHeld) lock(); }; }catch(e){}
  function holdTab(wait){
    if(!(navigator.locks && navigator.locks.request)) return Promise.resolve(true);
    if(tabHeld) return tabHeld;
    var ctl = window.AbortController ? new AbortController() : null;
    var got = new Promise(function(res){
      navigator.locks.request(TAB_LOCK, ctl ? { signal:ctl.signal } : {}, function(){ res(true); return new Promise(function(){}); }).catch(function(){ res(false); });
      if(ctl) setTimeout(function(){ ctl.abort(); }, wait);
    });
    return got.then(function(ok){ if(ok) tabHeld = Promise.resolve(true); return ok; });
  }
  function tabReady(){ return tabHeld || (tabWaiter = tabWaiter || holdTab(2500).then(function(ok){ tabWaiter = null; return ok; })); }
  function takeover(){ try{ if(bc) bc.postMessage("takeover"); }catch(e){} return holdTab(20000); }

  /* ---------------- 자동 잠금 ---------------- */
  var lastAct = Date.now();
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach(function(ev){ window.addEventListener(ev, function(){ lastAct = Date.now(); }, { passive:true, capture:true }); });
  function idleMinutes(){ var m = 30; try{ m = parseInt(ls().getItem(IDLE_KEY), 10); }catch(e){} return [5, 10, 30, 60, 120].indexOf(m) >= 0 ? m : 30; }
  function setIdle(m){ if([5, 10, 30, 60, 120].indexOf(+m) < 0) return; try{ ls().setItem(IDLE_KEY, String(+m)); }catch(e){} }
  setInterval(function(){ if(KEY && Date.now() - lastAct > idleMinutes() * 60000) lock(); }, 20000);

  var locking = false;
  async function lock(){
    if(locking) return; locking = true;
    if(KEY && beforeLock){ try{ await beforeLock(); }catch(e){ console.error(e); } }
    for(var i = 0; i < 100 && pending > 0; i++) await new Promise(function(r){ setTimeout(r, 50); });
    KEY = null;
    location.reload();
  }
  window.addEventListener("beforeunload", function(e){ if(!locking && pending > 0){ e.preventDefault(); e.returnValue = ""; } });

  window.SSec = Object.freeze({
    supported: !!subtle, get hasFS(){ return hasFS; },
    mode: function(){ return mode; }, folderName: function(){ return dir ? dir.name : ""; },
    isOpen: function(){ return !!KEY; },
    connect: connect, reconnect: reconnect, pickFolder: pickFolder,
    hasMeta: hasMeta, foreignMeta: foreignMeta, setup: setup, unlock: unlock, lock: lock, changePassword: changePassword,
    pwProblem: pwProblem, waitSeconds: waitSeconds, minLength: MIN_PW,
    readJSON: readJSON, writeJSON: writeJSON, readBlob: readBlob, writeBlob: writeBlob, remove: remove, list: list,
    exportBackup: exportBackup, importBackup: importBackup, usage: usage,
    tabReady: tabReady, takeover: takeover,
    idleMinutes: idleMinutes, setIdle: setIdle,
    onBeforeLock: function(fn){ beforeLock = fn; }, onBroken: function(fn){ onBroken = fn; }
  });
})();
