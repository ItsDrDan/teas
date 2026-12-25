/* TEAS read-aloud voices (used by index.html and practice.html).
   Heart and Michael are recordings made ahead of time with Kokoro-82M (Apache 2.0); nothing is generated on the phone.
   The recordings are in their own repo, teas-voices: <voice>/<unit>.mp4 holds many short lines; <voice>/<section>.json says where each line starts and how long it is.
   Listen streams only the unit it needs. "Download" saves a section in IndexedDB so it plays with no internet.
   The device's own voice is the backup: no recording (new-numbers questions), wording changed since recording, or no connection.
   Recordings are made by "TEAS voices.nosync" (record-all.sh, check.mjs, pack-units.sh). */
(function(){
"use strict";
const BASE=window.TEAS_VOICE_BASE||"../teas-voices/", KEY="teas_voice_v1", SECN={rd:"Reading",ma:"Math",sc:"Science",en:"English"};
const VOICES=[["heart","Heart","A woman's voice"],["michael","Michael","A man's voice"],["device","Device voice","The voice built into your phone or computer. Always works offline."]];
const nameOf=v=>VOICES.find(x=>x[0]===v)[1], hasTTS="speechSynthesis" in window, muted=/[?&]mute=1(&|#|$)/.test(location.search);
let set={v:"heart",rate:1}; try{ const o=JSON.parse(localStorage.getItem(KEY)); if(o&&VOICES.some(x=>x[0]===o.v)) set={v:o.v,rate:[.8,1,1.25,1.5].includes(o.rate)?o.rate:1}; }catch(e){}
const keep=()=>{ try{ localStorage.setItem(KEY,JSON.stringify(set)); }catch(e){} };
const mb=n=>(n/1e6<10?(n/1e6).toFixed(1):Math.round(n/1e6))+" MB";
// same fingerprint as pack-units.mjs: tells whether the words on the page are the words that were recorded
const fp=s=>{ let h=5381; s=String(s); for(let i=0;i<s.length;i++) h=(h*33^s.charCodeAt(i))>>>0; return h.toString(36); };
const plain=t=>String(t).replace(/<\/(p|div|li|h\d|tr|td|th|caption)>|<br\s*\/?>/g,". ").replace(/<[^>]+>/g," ").replace(/_{2,}/g," blank ").replace(/\s+/g," ").replace(/([.?!:;,])(\s*\.)+/g,"$1").trim();
const wait=ms=>new Promise(r=>setTimeout(r,ms));

/* ---------- Saved files (IndexedDB) ---------- */
let dbp=null;
const db=()=>dbp||(dbp=new Promise((ok,no)=>{ const r=indexedDB.open("teas-voices",2);
  r.onupgradeneeded=()=>{ if(!r.result.objectStoreNames.contains("files")) r.result.createObjectStore("files"); };
  r.onsuccess=()=>{ r.result.onclose=r.result.onversionchange=()=>{ try{r.result.close();}catch(e){} dbp=null; }; ok(r.result); }; r.onerror=()=>no(r.error); r.onblocked=()=>no(new Error("storage is busy")); }).catch(e=>{ dbp=null; throw e; }));
const tx=async(mode,f)=>{ const d=await db(); return new Promise((ok,no)=>{ const t=d.transaction("files",mode), q=f(t.objectStore("files")); t.oncomplete=()=>ok(q&&q.result); t.onerror=t.onabort=()=>no(t.error||new Error("storage error")); }); };
const fkey=(v,f,ver)=>`${v}/${f}@${ver}`;
let have=new Set(); const refresh=async()=>{ try{ have=new Set(await tx("readonly",s=>s.getAllKeys())); }catch(e){ have=new Set(); } };
const ready=refresh();

/* ---------- Index: newest from the site, or the saved one when offline ---------- */
const IX={};
function index(v,sec){ const k=v+"/"+sec; return IX[k]||(IX[k]=(async()=>{
    try{ const c=new AbortController(), t=setTimeout(()=>c.abort(),8000); const r=await fetch(BASE+k+".json",{signal:c.signal,cache:"no-cache"}); if(!r.ok) throw new Error("HTTP "+r.status); const j=await r.json(); clearTimeout(t); return j; }
    catch(e){ const s=await tx("readonly",st=>st.get("ix/"+k)).catch(()=>null); if(s) return s; throw e; }
  })().catch(e=>{ delete IX[k]; throw e; })); }

/* ---------- Player ---------- */
const au=new Audio(); au.preload="auto"; au.setAttribute("playsinline","");
const SIL="data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQIAAAAAAA==";
let run=0, loaded="", url="", job=null;   // job: {lines, i, me, btn, label, mode, paused, skip}
const bar=document.createElement("div"); bar.id="vbar"; bar.hidden=true; bar.setAttribute("role","region"); bar.setAttribute("aria-label","Read-aloud player");
bar.innerHTML='<span class="vnow" aria-live="polite"></span><span class="vb"><button type="button" data-vb="skip">Skip to the question</button><button type="button" data-vb="pause">Pause</button><button type="button" data-vb="stop">Stop</button></span>';
function paint(){
  const j=job; bar.hidden=!j; document.documentElement.classList.toggle("vplaying",!!j); if(!j) return;
  const l=j.lines[j.i]||{}; const now=`${j.mode==="device"?"Device voice":nameOf(j.v)}${j.loading?": loading…":l.pass?": the passage":""}${j.note?" · "+j.note:""}`;
  const n=bar.querySelector(".vnow"); if(n.textContent!==now) n.textContent=now;
  bar.querySelector('[data-vb="skip"]').hidden=!(l.pass&&j.lines.some((x,k)=>k>j.i&&!x.pass));
  const p=bar.querySelector('[data-vb="pause"]'); p.hidden=j.mode==="device"||j.loading; p.textContent=j.paused?"Resume":"Pause";
}
const unmark=()=>document.querySelectorAll(".vsay").forEach(e=>e.classList.remove("vsay"));
function mark(l){ unmark(); if(l.el&&l.el.isConnected) l.el.classList.add("vsay"); }
function stop(){
  run++; const j=job; job=null; au.pause(); try{ if(hasTTS) speechSynthesis.cancel(); }catch(e){}
  unmark(); if(j&&j.btn){ j.btn.textContent=j.text; j.btn.classList.remove("von"); } paint();
}
const live=j=>job===j&&j.me===run&&(!j.btn||j.btn.isConnected||(stop(),false));
async function load(j,f){
  const ix=j.ix, ver=ix.files[f][1], k=fkey(j.v,f,ver); if(loaded===k&&!au.error) return; loaded="";
  await ready; let src=`${BASE}${j.v}/${f}.mp4?v=${ver}`; const old=url; url="";
  if(have.has(k)){ const b=await tx("readonly",s=>s.get(k)).catch(()=>null); if(b) src=url=URL.createObjectURL(new Blob([b],{type:"audio/mp4"})); }
  if(!live(j)) return;
  await new Promise((ok,no)=>{ const t=setTimeout(()=>done(no,new Error("slow connection")),15000), done=(g,x)=>{ clearTimeout(t); au.onloadedmetadata=au.onerror=null; g(x); };
    au.onloadedmetadata=()=>done(ok); au.onerror=()=>done(no,new Error("could not load")); au.src=src; au.load(); });
  if(old) URL.revokeObjectURL(old); loaded=k;
}
// play one line: jump to its start, end in the silence after it (timeupdate keeps this working while the screen is locked)
function line(j,s,len,gap){ return new Promise((ok,no)=>{
  const end=s+len+gap; let last=-1, still=Date.now(), done=false, begun=false;
  const fin=(g,x)=>{ if(done) return; done=true; clearInterval(t); au.removeEventListener("timeupdate",look); au.removeEventListener("error",bad); g(x); };
  const bad=()=>fin(no,new Error("could not play"));
  const look=()=>{ if(!live(j)||j.skip) return fin(ok); const c=au.currentTime; if(j.paused||c!==last){ last=c; still=Date.now(); } if(!begun) return;
    if(c>=end||au.ended) return fin(ok); if(Date.now()-still>15000) fin(no,new Error("slow connection")); };
  const t=setInterval(look,30); au.addEventListener("timeupdate",look); au.addEventListener("error",bad);
  au.playbackRate=au.defaultPlaybackRate=set.rate; if("preservesPitch" in au) au.preservesPitch=true;
  au.currentTime=Math.max(0,s-.05); begun=true;
  if(!j.paused) au.play().catch(e=>{ if(live(j)&&!j.paused) fin(no,e); });
}); }
const afterSkip=j=>{ j.skip=false; for(;j.i<j.lines.length&&j.lines[j.i].pass;) j.i++; };
async function recorded(j){
  const ix=j.ix=await index(j.v,j.sec); if(!live(j)) return;
  for(const l of j.lines){ const e=ix.ids[l.id]; if(!e||(l.raw!=null&&e[3]!==fp(l.raw))){ const x=new Error("not recorded"); x.quiet=true; throw x; } }
  while(j.i<j.lines.length){
    const l=j.lines[j.i], [f,s,len]=ix.ids[l.id]; j.loading=loaded!==fkey(j.v,f,ix.files[f][1]); paint();
    await load(j,f); if(!live(j)) return; j.loading=false; paint(); mark(l);
    if(l.let){ const e=ix.ids[f+":"+l.let]; await line(j,e[1],e[2],.12); if(!live(j)) return; }
    await line(j,s,len,.3); if(!live(j)) return;
    const wasP=l.pass; if(j.skip) afterSkip(j); else j.i++;
    if(wasP&&(j.i>=j.lines.length||!j.lines[j.i].pass)&&j.onPassage) j.onPassage();
  }
}
let vlist=null; const pickVoice=()=>{ try{ vlist=speechSynthesis.getVoices(); }catch(e){ vlist=[]; } return vlist.find(v=>v.lang==="en-US"&&v.default)||vlist.find(v=>v.lang==="en-US"&&v.localService)||vlist.find(v=>/^en/.test(v.lang))||null; };
async function device(j){
  if(!hasTTS) throw new Error("this browser has no built-in voice"); const ss=speechSynthesis; j.mode="device"; j.loading=false; au.pause(); ss.cancel(); await wait(60);
  while(j.i<j.lines.length){
    if(!live(j)) return; const l=j.lines[j.i]; paint(); mark(l);
    // short pieces: some browsers cut off or stall on one very long piece of speech
    const parts=((l.let?l.let+". ":"")+plain(l.raw==null?l.el&&l.el.textContent||"":l.raw)).match(/[\s\S]{1,220}(?:[.?!;:]["”’)]*(?=\s|$)|\s|$)/g)||[];
    for(const p of parts){ if(!live(j)) return; if(j.skip) break; if(!p.trim()) continue;
      await new Promise(ok=>{ const u=j.u=new SpeechSynthesisUtterance(p.trim()); u.lang="en-US"; u.rate=.95*set.rate; if(muted) u.volume=0; const v=pickVoice(); if(v) u.voice=v; let begun=false; const t0=Date.now();
        const t=setInterval(()=>{ if(!live(j)||j.skip||(!begun&&Date.now()-t0>6000)||Date.now()-t0>60000){ if(live(j)&&!begun&&!j.skip) j.silent=true; end(); } },80), end=()=>{ clearInterval(t); ok(); };
        u.onstart=()=>{ begun=true; }; u.onend=end; u.onerror=end; ss.speak(u); });
      if(j.silent) throw new Error("the device voice did not start"); }
    if(!live(j)) return; if(j.skip) ss.cancel();
    const wasP=l.pass; if(j.skip) afterSkip(j); else j.i++;
    if(wasP&&(j.i>=j.lines.length||!j.lines[j.i].pass)&&j.onPassage) j.onPassage();
  }
}
/* lines: [{id, raw (the text on the page), el (what to highlight), let ("A"), pass (true for a passage)}] */
async function play({sec,lines,btn,onPassage,voice}){
  const same=job&&job.btn===btn&&btn; stop(); if(same||!lines.length) return;
  const j=job={sec,lines,btn,onPassage,v:voice||set.v,i:0,me:run,mode:"",loading:true,paused:false,text:btn?btn.textContent:""};
  if(btn){ btn.textContent="■ Stop"; btn.classList.add("von"); }
  if(j.v==="device"){ j.mode="device"; j.loading=false; }
  else{ loaded=loaded&&au.src&&!au.error?loaded:""; if(!loaded){ au.src=SIL; } au.play().catch(()=>{}); if(loaded) au.pause();   // inside the tap, so phones allow sound once the file has loaded
    if(hasTTS){ try{ const u=new SpeechSynthesisUtterance(" "); u.volume=0; speechSynthesis.speak(u); }catch(e){} } }   // same for the backup voice
  paint();
  try{
    if(j.v==="device") await device(j);
    else try{ await recorded(j); }
    catch(e){ if(!live(j)) return; if(e&&e.name==="NotAllowedError") throw new Error("the browser blocked the sound. Tap Listen again");
      if(!hasTTS) throw e; j.note=e.quiet?"no recording for this one":`${nameOf(j.v)} couldn't load`; await device(j); }
    if(live(j)) stop();
  }catch(e){ if(!live(j)) return; stop(); if(btn){ btn.title="Couldn't play: "+(e&&e.message||e); btn.textContent="Try again"; setTimeout(()=>{ if(btn.textContent==="Try again") btn.textContent=j.text; },4000); } }
}
bar.addEventListener("click",e=>{ const b=e.target.closest("[data-vb]"); if(!b||!job) return; const k=b.dataset.vb;
  if(k==="stop") stop();
  else if(k==="skip"){ const l=job.lines.find((x,n)=>n>job.i&&!x.pass); job.skip=true; if(l&&l.el&&window.ddView&&ddView.reveal) ddView.reveal(l.el); if(job.paused){ job.paused=false; au.play().catch(()=>{}); } }
  else if(job.paused){ job.paused=false; au.play().catch(()=>{}); paint(); } else { job.paused=true; au.pause(); paint(); } });

/* ---------- Downloads, one section at a time ---------- */
const dl={};   // "heart/ma": {got, all, stop, err}
async function sizes(v,sec){ const ix=await index(v,sec); const fs=Object.entries(ix.files); const left=fs.filter(([f,[,ver]])=>!have.has(fkey(v,f,ver)));
  return {ix,left,total:fs.reduce((n,x)=>n+x[1][0],0),need:left.reduce((n,x)=>n+x[1][0],0)}; }
async function download(v,sec){
  const k=v+"/"+sec; if(dl[k]&&!dl[k].err) return; const d=dl[k]={got:0,all:1,err:""}; rows();
  try{
    await refresh(); const {ix,left,total,need}=await sizes(v,sec); d.all=total; d.got=total-need;
    if(navigator.storage&&navigator.storage.estimate){ const e=await navigator.storage.estimate().catch(()=>({})); if(e.quota&&e.quota-e.usage<need*1.1) throw new Error(`this device has only ${mb(Math.max(0,e.quota-e.usage))} of space left for this site`); }
    if(navigator.storage&&navigator.storage.persist) navigator.storage.persist().catch(()=>{});
    await tx("readwrite",s=>s.put(ix,"ix/"+k));
    const work=left.slice(), one=async()=>{ while(work.length&&!d.stop&&!d.fail){ const [f,[size,ver]]=work.shift(); let got=0;
      for(let tries=0;;tries++) try{ d.got-=got; got=0; const c=new AbortController(); d.ab=(d.ab||new Set()).add(c); let idle=setTimeout(()=>c.abort(),20000);
          const r=await fetch(`${BASE}${v}/${f}.mp4?v=${ver}`,{signal:c.signal}); if(!r.ok) throw new Error("HTTP "+r.status);
          let buf; if(r.body&&r.body.getReader){ const rd=r.body.getReader(), out=new Uint8Array(size); for(;;){ const {done,value}=await rd.read(); if(done) break; if(got+value.length>size) throw new Error("wrong file size"); out.set(value,got); got+=value.length; d.got+=value.length; clearTimeout(idle); idle=setTimeout(()=>c.abort(),20000); tick(k); } buf=out.buffer; }
          else { buf=await r.arrayBuffer(); got=buf.byteLength; d.got+=got; }
          clearTimeout(idle); d.ab.delete(c); if(got!==size) throw new Error("incomplete file");
          await tx("readwrite",s=>s.put(buf,fkey(v,f,ver))); have.add(fkey(v,f,ver)); break;
        }catch(e){ if(d.stop) return; if(tries>=1){ d.fail=e; return; } await wait(800); } } };
    await Promise.all([one(),one(),one()]); if(d.stop){ delete dl[k]; await refresh(); return rows(); } if(d.fail) throw d.fail;
    // drop older versions of these files
    await refresh(); const old=[...have].filter(x=>{ const m=/^([a-z]+)\/(([a-z]{2})-[^@]+)@(.+)$/.exec(x); return m&&m[1]===v&&m[3]===sec&&(!ix.files[m[2]]||ix.files[m[2]][1]!==m[4]); });
    if(old.length) await tx("readwrite",s=>{ old.forEach(x=>s.delete(x)); }); delete dl[k]; await refresh();
  }catch(e){ await refresh(); d.err=e&&e.name==="QuotaExceededError"?"This device is out of space for this site.":navigator.onLine===false?"You're offline. Connect, then tap to finish.":"Stopped: "+(e&&e.name==="AbortError"?"slow connection":e&&e.message||"unknown problem")+". Tap to finish."; }
  rows();
}
function cancel(v,sec){ const d=dl[v+"/"+sec]; if(d){ d.stop=true; (d.ab||[]).forEach(c=>c.abort()); } }
async function remove(v,sec){ cancel(v,sec); await refresh(); const ks=[...have].filter(k=>k.startsWith(`${v}/${sec}-`)||k===`ix/${v}/${sec}`); await tx("readwrite",s=>{ ks.forEach(k=>s.delete(k)); }).catch(()=>{});
  if(loaded.startsWith(`${v}/${sec}-`)){ stop(); loaded=""; } await refresh(); rows(); }

/* ---------- Voice panel ---------- */
let dlg=null;
function panel(){
  if(!dlg){ dlg=document.createElement("dialog"); dlg.id="vdlg"; dlg.setAttribute("aria-labelledby","vttl");
    dlg.innerHTML=`<div class="vh"><h2 id="vttl">Read-aloud voice</h2><button type="button" class="vx" aria-label="Close">×</button></div>
      <fieldset><legend>Pick a voice</legend><div class="vs">${VOICES.map(([k,n,d])=>`<div class="vr"><label><input type="radio" name="vv" value="${k}"><span><b>${n}</b><small>${d}</small></span></label><button type="button" class="vtry" data-try="${k}" aria-label="Hear ${n}">▶ Hear it</button></div>`).join("")}</div></fieldset>
      <div class="vsp"><label for="vrate"><b>Speed</b></label><select id="vrate"><option value="0.8">Slower</option><option value="1">Normal</option><option value="1.25">Faster</option><option value="1.5">Fastest</option></select></div>
      <div id="vdl"></div>`;
    document.body.appendChild(dlg);
    dlg.querySelector(".vx").onclick=shut; dlg.addEventListener("click",e=>{ if(e.target===dlg) shut(); }); dlg.addEventListener("close",()=>stop());
    dlg.querySelectorAll("[name=vv]").forEach(r=>r.onchange=()=>{ stop(); set.v=r.value; keep(); label(); rows(true); });
    dlg.querySelector("#vrate").onchange=e=>{ set.rate=+e.target.value; keep(); au.playbackRate=set.rate; };
    dlg.addEventListener("click",e=>{ const b=e.target.closest("button"); if(!b) return;
      if(b.dataset.try) play({sec:"sc",voice:b.dataset.try,btn:b,lines:[{id:"L-sc3/0",raw:null,el:{isConnected:false,textContent:"Air path: nose and mouth, to pharynx, to larynx, or voice box, to trachea, to bronchi, to bronchioles, to alveoli."}}]});
      if(b.dataset.dl) b.dataset.dl==="all"?all():download(set.v,b.dataset.dl); if(b.dataset.stop) cancel(set.v,b.dataset.stop); if(b.dataset.rm) remove(set.v,b.dataset.rm); }); }
  stop(); dlg.querySelectorAll("[name=vv]").forEach(r=>{ r.checked=r.value===set.v; }); dlg.querySelector("#vrate").value=String(set.rate);
  if(dlg.showModal){ if(!dlg.open) dlg.showModal(); const c=dlg.querySelector("[name=vv]:checked"); if(c) c.focus({preventScroll:true}); } else dlg.setAttribute("open",""); refresh().then(()=>rows(true)); rows(true);
}
const shut=()=>{ if(dlg.close) dlg.close(); else { dlg.removeAttribute("open"); stop(); } };
async function all(){ const v=set.v; for(const s of Object.keys(SECN)){ const z=await sizes(v,s).catch(()=>null); if(z&&!z.left.length) continue; await download(v,s); if(!dl[v+"/"+s]) continue; if(dl[v+"/"+s].err) break; } }
let rq=0;
async function rows(clear){
  if(!dlg) return; const box=dlg.querySelector("#vdl"), v=set.v, me=++rq;
  if(v==="device"){ box.innerHTML='<p class="vmini">Nothing to download. Questions sound different on each phone, and hard science words may be misread.</p>'; return; }
  if(clear===true&&box.dataset.v!==v){ box.innerHTML='<p class="vmini">Checking what is saved…</p>'; box.dataset.v=v; }
  const got=await Promise.all(Object.keys(SECN).map(s=>sizes(v,s).then(z=>({s,...z}),()=>({s,off:true})))); if(me!==rq) return;
  const need=got.reduce((n,g)=>n+(g.need||0),0), busy=got.some(g=>dl[v+"/"+g.s]&&!dl[v+"/"+g.s].err), focus=document.activeElement&&box.contains(document.activeElement)?document.activeElement.dataset.sec:"";
  box.innerHTML=`<h3>Save ${nameOf(v)} on this device</h3><p class="vmini">Optional. Listen works without saving, using about 1 MB for every 4 minutes. Saved sections play with no internet and use no data. Wi-Fi is best for downloading.</p><ul class="vd">${got.map(g=>{ const d=dl[v+"/"+g.s], part=!g.off&&g.need<g.total&&g.need>0; let a="", m="";
      if(d&&!d.err){ m=`<progress max="${d.all}" value="${d.got}" aria-label="Downloading ${SECN[g.s]}"></progress>`; a=`<button type="button" data-stop="${g.s}" data-sec="${g.s}">Cancel</button>`; }
      else if(g.off){ m="Connect to the internet to see this"; }
      else if(!g.left.length){ m=`✓ Saved · ${mb(g.total)}`; a=`<button type="button" class="vq" data-rm="${g.s}" data-sec="${g.s}" aria-label="Remove ${SECN[g.s]} from this device">Remove</button>`; }
      else { m=d&&d.err?`<span class="verr">${d.err.replace(/</g,"&lt;")}</span>`:part?`Partly saved · ${mb(g.need)} left`:mb(g.total); a=`<button type="button" data-dl="${g.s}" data-sec="${g.s}" aria-label="${part?"Finish":"Download"} ${SECN[g.s]}, ${mb(g.need)}">${part?"Finish":"Download"}</button>`; }
      return `<li data-row="${v}/${g.s}"><span><b>${SECN[g.s]}</b><small>${m}</small></span>${a}</li>`; }).join("")}</ul>
    ${need&&!busy?`<button type="button" class="vall" data-dl="all">Download ${need===got.reduce((n,g)=>n+(g.total||0),0)?"all four sections":"the rest"} · ${mb(need)}</button>`:""}
    <p class="vmini">On an iPhone, Safari can clear saved voices if you don't open this site for a week. Adding it to your Home Screen (Share, then Add to Home Screen) before you download keeps them.</p>`;
  if(focus){ const b=box.querySelector(`[data-sec="${focus}"]`); if(b) b.focus(); }
}
const tick=k=>{ const p=dlg&&dlg.querySelector(`[data-row="${k}"] progress`); if(p){ p.max=dl[k].all; p.value=dl[k].got; } };
const label=()=>document.querySelectorAll(".voicepick").forEach(b=>{ b.textContent="🎙 "+(set.v==="device"?"Device":nameOf(set.v)); });
document.addEventListener("click",e=>{ const b=e.target.closest("[data-voices]"); if(!b) return; e.preventDefault(); e.stopPropagation(); panel(); },true);

const css=document.createElement("style"); css.textContent=`
#vbar{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom));z-index:60;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between;width:min(560px,calc(100% - 20px));box-sizing:border-box;background:#0b4b4d;color:#fff;border-radius:16px;padding:8px 10px 8px 16px;box-shadow:0 6px 22px #0004;font-weight:800;font-size:15px}
#vbar[hidden],#vbar [hidden]{display:none}#vbar .vb{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto}#vbar button{font:inherit;min-height:44px;padding:4px 14px;border:0;border-radius:11px;background:#fff;color:#0b4b4d;cursor:pointer}
#vdlg button:focus-visible,#vbar button:focus-visible,#vdlg select:focus-visible{outline:3px solid #f5b921;outline-offset:2px}
.vplaying body{padding-bottom:110px}
.vsay{background:#ffe9a8!important;border-radius:12px;box-shadow:0 0 0 4px #ffe9a8}.vsay>.pick{background:#ffe9a8!important}.passage.vsay{background:#fff6d8!important;border-color:#e3b93a;box-shadow:0 0 0 2px #e3b93a}
.voicepick{white-space:nowrap}
#vdlg{border:0;border-radius:20px;padding:18px;width:min(520px,calc(100% - 24px));box-sizing:border-box;max-height:calc(100dvh - 24px);overflow:auto;color:#24324a;background:#fff;font-size:16px;line-height:1.45}#vdlg::backdrop{background:#10202faa}
#vdlg h2{font-size:24px;margin:0}#vdlg h3{font-size:18px;margin:18px 0 2px}.vh{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
#vdlg button{font:inherit;font-weight:800;min-height:44px;border:0;border-radius:12px;padding:6px 14px;background:#dff5f4;color:#0b5557;cursor:pointer;white-space:nowrap}#vdlg .vx{font-size:26px;width:44px;padding:0;line-height:1}
#vdlg fieldset{border:0;padding:0;margin:0}#vdlg legend{font-weight:800;padding:0;margin-bottom:6px}
.vr,.vd li{display:flex;gap:10px;align-items:center;justify-content:space-between;border:2px solid #dbe5ea;border-radius:14px;padding:6px 8px 6px 12px;margin-bottom:8px}.vr:has(input:checked){border-color:#0f8b8d;background:#f2fbfa}
.vr label{display:flex;gap:10px;align-items:center;flex:1;min-height:44px;cursor:pointer}.vr input{width:20px;height:20px;accent-color:#0b6e70;flex:none}#vdlg small{display:block;font-size:14px;color:#55617a;font-weight:600}
.vsp{display:flex;gap:12px;align-items:center;margin-top:4px}#vdlg select{font:inherit;min-height:44px;border:2px solid #dbe5ea;border-radius:12px;padding:4px 10px;background:#fff;color:inherit}
.vd{list-style:none;margin:10px 0 0;padding:0}.vd li>span{flex:1;min-width:0}.vd progress{width:100%;height:12px;accent-color:#0b6e70}#vdlg .vq{background:#fff;text-decoration:underline}#vdlg .vall{width:100%;background:#0b6e70;color:#fff;margin:2px 0 4px}
.vmini{font-size:14.5px;color:#55617a;margin:4px 0}.verr{color:#a3282f}`;
document.head.appendChild(css); (document.body?Promise.resolve():new Promise(r=>addEventListener("DOMContentLoaded",r))).then(()=>document.body.appendChild(bar));
window.addEventListener("pagehide",stop);
window.teasVoice={play,stop,panel,download,remove,get:()=>({...set}),state:()=>job?{i:job.i,n:job.lines.length,id:job.lines[job.i]&&job.lines[job.i].id,mode:job.mode||job.v,loading:job.loading,paused:job.paused,note:job.note||"",t:au.currentTime}:null,
  chip:cls=>`<button type="button" class="${cls} voicepick" data-voices title="Choose a voice, or download one" aria-label="Voice: ${nameOf(set.v)}. Choose or download a voice">🎙 ${set.v==="device"?"Device":nameOf(set.v)}</button>`};
})();
