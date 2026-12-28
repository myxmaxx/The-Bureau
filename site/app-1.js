const INLINE = null;   // the edition is loaded from data.json beside this page
const boot = DATA => {
const $=id=>document.getElementById(id);
const R={me:"West Asia",sa:"South Asia",ea:"East & Southeast Asia",af:"Africa",la:"Latin America",ca:"Central Asia & Caucasus",eu:"Europe",ru:"Russia",us:"United States",gl:"Global"};
// Topic desks match by outlet or by words in the headline, summary and web address.
const T={
  bd:{label:"Bangladesh",codes:[],re:/\b(bangladesh|bangladeshi|dhaka|sylhet|chittagong|chattogram|rohingyas?|cox.s bazar|ncp|bnp|awami)\b/i}
};
// Theatres: how geopolitics is actually followed. A file can sit in more than one.
const TH={
  tech:{label:"Tech",re:/\b(nvidia|tsmc|asml|huawei|smic|sk hynix|samsung|micron|amd|intel|qualcomm|cambricon|openai|anthropic|claude|deepseek|qwen|alibaba|tencent|baidu|bytedance|chips?|chipmakers?|semiconductor\w*|foundr(?:y|ies)|wafers?|euv|gpus?|hbm|dram|nand|export (?:controls?|rules?|curbs?)|chip curbs?|data cent(?:re|er)s?|ai|artificial intelligence|ai models?|llms?|cyber\w*|hack\w*|breach\w*|ransomware|data leaks?|spyware)\b/i},
  gi:{label:"Iran",re:/\b(iran\w*|tehran|irgc|khamenei|araghchi|pezeshkian|hormuz)\b/i},
  ip:{label:"Palestine",re:/\b(israel\w*|gaza|west bank|palestin\w*|hamas|hezbollah|lebanon|lebanese|syria\w*)\b/i},
  wa:{label:"West Asia & North Africa",re:/\b(saudi\w*|riyadh|uae|emirat\w*|abu dhabi|dubai|qatar\w*|doha|bahrain\w*|oman\w*|kuwait\w*|yemen\w*|houthis?|iraq\w*|baghdad|kurd\w*|kata.ib|syria\w*|damascus|lebanon|lebanese|hezbollah|beirut|jordan\w*|egypt\w*|cairo|libya\w*|tunisia\w*|algeria\w*|morocc\w*|turkey|turkiye|türkiye|erdogan|ankara|gulf)\b/i},
  ru:{label:"Russia",re:/\b(russia\w*|kremlin|moscow|putin|lavrov|peskov|belarus\w*|lukashenko|chechn\w*|ingush\w*)\b/i},
  eu:{label:"Europe",re:/\b(europe\w*|eu|brussels|nato|ukrain\w*|kyiv|zelensky\w*|britain|british|uk|london|starmer|france|paris|macron|germany|berlin|merz|poland|warsaw|italy|meloni|spain|madrid|balkans?|serbia\w*|kosovo|bosnia\w*|hungar\w*|orban|estonia\w*|latvia\w*|lithuania\w*|baltic\w*|moldova\w*|romania\w*|greece|netherlands|sweden|finland|norway|denmark|ireland)\b/i},
  cn:{label:"China",re:/\b(china|chinese|beijing|xi|hong kong|xinjiang|tibet\w*|uyghurs?|shanghai|shenzhen|south china sea)\b/i},
  eas:{label:"East Asia",re:/\b(japan\w*|tokyo|korea\w*|seoul|pyongyang|kim jong\w*|taiwan\w*|taipei|mongolia\w*)\b/i},
  sea:{label:"ASEAN",re:/\b(asean|southeast asia\w*|indonesia\w*|jakarta|prabowo|malaysia\w*|singapore\w*|thai\w*|bangkok|vietnam\w*|hanoi|philippin\w*|filipino|manila|myanmar|burm\w*|cambodia\w*|laos|brunei|timor\w*)\b/i},
  sa:{label:"South Asia",re:/\b(india\w*|pakistan\w*|bangladesh\w*|nepal\w*|sri lanka\w*|afghan\w*|taliban|kashmir\w*|kohat|dhaka|karachi|rohingyas?|myanmar)\b/i},
  af:{label:"Africa",region:"af",re:/\b(africa\w*|sudan\w*|sahel|nigeria\w*|ethiopia\w*|somalia\w*|kenya\w*|uganda\w*|congo\w*|mali|niger|ghana\w*|guinea\w*)\b/i},
  la:{label:"Latin America",region:"la",re:/\b(brazil\w*|argentin\w*|mexic\w*|ecuador\w*|venezuela\w*|colombia\w*|chile\w*|peru\w*|haiti\w*|cuba\w*|amazon|milei|lula|sheinbaum)\b/i},
  dc:{label:"United States",re:/\b(trump|washington|vance|white house|pentagon|bessent|rubio|us president|united states|congress|fbi|cia|nsa)\b/i},
  ec:{label:"Trade & Energy",re:/\b(tariffs?|trade|oil|gas|lng|energy|shipping|vessels?|tankers?|blockade|mining|seabed|copper|minerals?|rare earths?|debt|central bank|currency|sanctions?|cop31|climate|fossil)\b/i}
};
// Saved on this device: desks you follow or mute, files you save.
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}};
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(_){return d}};
let followed=new Set(load("bu-follow",[])),muted=new Set(load("bu-mute",[])),saved=load("bu-saved",[]);
const deskName=Object.fromEntries((DATA.desks||[]).map(d=>[d.code,d.name]));
const deskOrigin={};DATA.ledger.forEach(f=>{if(f.origin)deskOrigin[f.code]=f.origin});
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const hits=(f,k)=>{if(k==="all")return true;if(R[k])return f.region===k;if(k==="fol")return followed.has(f.code);
  if(k.startsWith("d:"))return f.code===k.slice(2);
  if(k.startsWith("q:"))return new RegExp("\\b"+reEsc(k.slice(2))+"\\b","i").test(f.title+" "+(f.summary||f.kw||""));
  if(T[k])return T[k].codes.includes(f.code)||T[k].re.test(f.title+" "+(f.summary||f.kw||"")+" "+(f.link||"").replace(/[-_]/g," "));
  if(TH[k])return (TH[k].region&&f.region===TH[k].region)||TH[k].re.test(f.title+" "+(f.summary||f.kw||""));return true};
// Theatres a set of files belongs to, the most-covered first.
const theatresOf=items=>Object.keys(TH).map((k,i)=>({k,i,n:items.filter(f=>hits(f,k)).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n||a.i-b.i).map(x=>TH[x.k].label);
const leadHits=(c,k)=>k==="all"||hits(c.lead,k)||c.coverage.some(x=>hits(x,k));
const label=k=>k==="all"?"All":k==="fol"?"Following":k.startsWith("d:")?(deskName[k.slice(2)]||k.slice(2)):k.startsWith("q:")?"“"+k.slice(2)+"”":TH[k]?.label||R[k]||T[k]?.label||"";   // a theatre keeps its own name (Europe), even where a region shares its key
const visible=f=>!muted.has(f.code);
const LEDGER=()=>DATA.ledger.filter(visible);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad=n=>String(n).padStart(2,"0");
const hm=t=>{const d=new Date(t);return pad(d.getUTCHours())+pad(d.getUTCMinutes())+"Z"};
// Older posts show their date instead of a clock time.
const stamp=t=>Date.now()-new Date(t)<864e5?hm(t):new Date(t).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"}).toUpperCase();
const ago=t=>{const m=Math.round((Date.now()-new Date(t))/6e4);return m<60?m+" min ago":m<2880?Math.round(m/60)+"h ago":Math.round(m/1440)+" days ago"};
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;

$("dateline").textContent=new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Europe/London"});

/* the wire: a ticker tape running right to left.
   URGENT = a leading story carried by two or more desks in the last 12 hours; those come round more often and flash.
   Tap the line to stop on a dispatch and open it. */
const ESC=/\b(strikes?|airstrikes?|attack\w*|missiles?|drones?|killed|kill|shelling|explosions?|intercept\w*|troops|mobilis\w*|invasion|ceasefire|blockade|sanctions?|coup|clashes?)\b/i;
const urgentLinks=new Set(),margLinks=new Set((DATA.marginalia||[]).map(f=>f.link));
(DATA.leads||[]).forEach(c=>{const d=new Set(c.coverage.map(x=>x.code)),fresh=Date.now()-new Date(c.lead.published)<12*36e5;
  if(c.urgent||(fresh&&d.size>=2&&c.coverage.some(x=>ESC.test(x.title))))c.coverage.forEach(x=>urgentLinks.add(x.link))});
let wq=[];
const buildWire=()=>{const recent=LEDGER().slice(0,24),urgent=recent.filter(f=>urgentLinks.has(f.link)),rest=recent.filter(f=>!urgentLinks.has(f.link));
  const marg=(DATA.marginalia||[]).filter(visible);
  wq=[];rest.forEach((f,k)=>{if(urgent.length&&k%3===0)wq.push(urgent[(k/3)%urgent.length]);if(marg.length&&k%5===4)wq.push(marg[Math.floor(k/5)%marg.length]);wq.push(f)});if(!wq.length)wq=urgent};
// One pass of the queue, laid twice end to end so the loop is seamless; speed is constant whatever the length.
const drawTape=()=>{if(!wq.length){$("tape").hidden=true;return}
  const item=f=>{const u=urgentLinks.has(f.link),m=margLinks.has(f.link);
    return `<a class="ti${u?" urg":m?" marg":""}" href="${esc(f.link)}" target="_blank" rel="noopener" tabindex="-1">${u?'<span class="pri">URGENT</span>':m?'<span class="pil">¶</span>':""}<i>${esc(f.code)}</i><em>${hm(f.published)}</em><b>${esc(f.title)}</b></a>`};
  const one=wq.map(item).join("");$("tkrun").innerHTML=one+one;
  requestAnimationFrame(()=>{const w=$("tkrun").scrollWidth/2;$("tkrun").style.setProperty("--dur",Math.round(w/62)+"s")})};
let tPaused=false;
$("tape").addEventListener("click",e=>{const a=e.target.closest(".ti");
  if(!tPaused){e.preventDefault();tPaused=true;$("tape").classList.add("paused");$("tstate").hidden=false;return}
  if(!a){tPaused=false;$("tape").classList.remove("paused");$("tstate").hidden=true}});
// Leaving it stopped too long is easy; it starts again on its own after 20 seconds.
let tIdle=null;$("tape").addEventListener("click",()=>{clearTimeout(tIdle);if(tPaused)tIdle=setTimeout(()=>{tPaused=false;$("tape").classList.remove("paused");$("tstate").hidden=true},20000)});
buildWire();drawTape();

/* the coded line: the first leading file's headline in the International Telegraph Alphabet No. 2, five holes to a letter.
   Tracks run 1, 2, drive hole, 3, 4, 5 from the top. Figures and stops share the letters' codes after a shift. */
const ITA={A:"11000",B:"10011",C:"01110",D:"10010",E:"10000",F:"10110",G:"01011",H:"00101",I:"01100",J:"11010",K:"11110",L:"01001",M:"00111",N:"00110",O:"00011",P:"01101",Q:"11101",R:"01010",S:"10100",T:"00001",U:"11100",V:"01111",W:"11001",X:"10111",Y:"10101",Z:"10001"};
const FIGS={1:"Q",2:"W",3:"E",4:"R",5:"T",6:"Y",7:"U",8:"I",9:"O",0:"P","-":"A","?":"B",":":"C","(":"K",")":"L",".":"M",",":"N","'":"S","/":"X","+":"Z","=":"V"};
const plain=t=>t.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[\u2018\u2019\u201c\u201d"`]/g,"'").replace(/[\u2010-\u2015]/g,"-").replace(/\u2026/g,"...").replace(/&/g," and ").replace(/%/g," pct").replace(/\$/g,"usd ").replace(/\u00a3/g,"gbp ").replace(/\u20ac/g,"eur ").toUpperCase().replace(/[;!]/g,".").split("").filter(k=>k===" "||ITA[k]||FIGS[k]).join("").replace(/\s+/g," ").trim();
const punch=t=>{const o=[{b:"11111",n:0}];let fig=false;[...t].forEach((k,i)=>{const f=!!FIGS[k];if(k!==" "&&f!==fig){o.push({b:f?"11011":"11111",n:i});fig=f}o.push({b:k===" "?"00100":ITA[f?FIGS[k]:k],n:i+1})});return o};
(()=>{const c=(DATA.leads||[]).find(c=>visible(c.lead));if(!c)return;const msg=plain(c.lead.title),cols=punch(msg);if(!msg)return;
  const ROW=[1.2,2.2,4.1,5.1,6.1],LEAD=160,n=cols.length,el=$("punch"),hole=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`;
  const drive=Array.from({length:n+2*LEAD},(_,i)=>hole(i+.5,3.15,.13)).join(""),each=(a,b)=>cols.slice(a,b).map((c,i)=>[...c.b].map((q,t)=>q==="1"?hole(LEAD+a+i+.5,ROW[t],.38):"").join("")).join("");
  // The whole headline fits the screen, so a longer one is punched smaller.
  const size=()=>{const p=Math.max(3.4,Math.min(8,innerWidth/(n+4))),s=el.firstChild;s.setAttribute("width",(n+2*LEAD)*p);s.setAttribute("height",7.3*p);s.style.marginBlock=Math.max(5,(44-7.3*p)/2)+"px"};
  el.innerHTML=`<svg viewBox="0 0 ${n+2*LEAD} 7.3" aria-hidden="true"><path d="${drive}"/><path d="${each(0,n)}"/><path class="done" d=""/></svg>`;
  const done=el.querySelector(".done"),out=$("punchtext"),box=$("punchout");let run=0;
  const show=k=>{done.setAttribute("d",each(0,k));const at=k?cols[k-1].n:0;out.firstChild.textContent=msg.slice(0,at);out.lastChild.textContent=msg.slice(at)};
  el.addEventListener("click",()=>{cancelAnimationFrame(run);const open=box.hidden;box.hidden=!open;el.setAttribute("aria-expanded",open);
    show(0);if(!open)return;box.scrollIntoView({block:"end",behavior:reduce?"auto":"smooth"});if(matchMedia("(prefers-reduced-motion: reduce)").matches){show(n);return}
    const t0=performance.now(),ms=Math.min(2600,n*30),step=t=>{const k=Math.max(0,Math.min(n,Math.floor((t-t0)/ms*n)));show(k);if(k<n)run=requestAnimationFrame(step)};run=requestAnimationFrame(step)});
  size();addEventListener("resize",size);el.hidden=false})();

let cur="all",limit=20;
try{const s=localStorage.getItem("bu-desk");if(s&&(s==="all"||R[s]||T[s]||TH[s]||s.startsWith("d:")||s.startsWith("q:")||(s==="fol"&&followed.size)))cur=s;if(R[cur])cur="all"}catch(_){}

/* desk form */
const deskList=()=>{const topics=Object.keys(T).filter(k=>DATA.ledger.some(f=>hits(f,k)));
  const regions=Object.keys(TH).filter(k=>DATA.ledger.some(f=>hits(f,k)));
  return {topics,regions}};
const drawDesk=()=>{const {topics,regions}=deskList();
  const opt=(k,extra="")=>`<li><button class="opt" type="button" role="radio" data-r="${k}" aria-checked="${k===cur}"><span class="box"></span><span class="t">${esc(label(k))}${extra}</span><span class="c">${(muted.has(k.slice(2))?DATA.ledger:LEDGER()).filter(f=>hits(f,k)).length}</span></button></li>`;
  $("opts").innerHTML=opt("all")+(followed.size?opt("fol"):"")+topics.map(k=>opt(k)).join("")+regions.map(k=>opt(k)).join("");
  $("deskval").textContent=label(cur)};
const drawCard=()=>{const el=$("deskcard");
  if(cur.startsWith("d:")){const c=cur.slice(2),n=DATA.ledger.filter(f=>f.code===c).length;
    el.innerHTML=`<span class="num">${esc(c)}</span><span class="grow"><span class="dn">${esc(deskName[c]||c)}</span><br><span class="lab">${esc(deskOrigin[c]||"")} · ${n} ${n===1?"file":"files"} in this edition</span></span><button class="tbtn" type="button" data-act="follow" aria-pressed="${followed.has(c)}">${followed.has(c)?"Following":"Follow"}</button><button class="tbtn" type="button" data-act="mute" aria-pressed="${muted.has(c)}">${muted.has(c)?"Muted":"Mute"}</button><button class="tbtn" type="button" data-act="clear">All</button>`;el.hidden=false}
  else if(cur.startsWith("q:")||cur==="fol"){el.innerHTML=`<span class="grow"><span class="dn">${esc(label(cur))}</span><br><span class="lab">${cur==="fol"?[...followed].map(c=>deskName[c]||c).join(" · "):"Files mentioning this word"}</span></span><button class="tbtn" type="button" data-act="clear">All</button>`;el.hidden=false}
  else{el.hidden=true;el.innerHTML=""}};
const setDesk=k=>{cur=k;limit=20;try{localStorage.setItem("bu-desk",cur)}catch(_){}drawAll()};
$("opts").addEventListener("click",e=>{const b=e.target.closest(".opt");if(!b)return;$("deskfold").open=false;setDesk(b.dataset.r)});
$("deskcard").addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(!b)return;const c=cur.slice(2);
  if(b.dataset.act==="clear")return setDesk("all");
  if(b.dataset.act==="follow"){followed.has(c)?followed.delete(c):(followed.add(c),muted.delete(c))}
  if(b.dataset.act==="mute"){muted.has(c)?muted.delete(c):(muted.add(c),followed.delete(c))}
  store("bu-follow",[...followed]);store("bu-mute",[...muted]);drawAll()});


/* wire */
let seenBefore=0;try{seenBefore=+localStorage.getItem("bu-seen")||0}catch(_){}
const newest=Math.max(0,...DATA.ledger.map(f=>+new Date(f.published)));
setTimeout(()=>{try{localStorage.setItem("bu-seen",String(newest))}catch(_){}},4000);
// Keep the wire varied: within six hours, a dispatch from another desk may move ahead of a third in a row from one desk.
const mix=items=>{const q=items.slice(),out=[];while(q.length){const last=out.slice(-2).map(x=>x.code);let k=0;
  if(last.length===2&&last[0]===last[1]&&q[0].code===last[0]){const lim=+new Date(q[0].published)-6*36e5;const j=q.findIndex(x=>x.code!==last[0]&&+new Date(x.published)>=lim);if(j>0)k=j}
  out.push(q.splice(k,1)[0])}return out};
const isSaved=l=>saved.some(s=>s.link===l);
const openThreads=new Set();let regHeads=[];
// A headline that quotes someone gives up its quoted words as a pull-quote.
const pullQuote=t=>{const m=t.match(/(?:^|[\s(])[‘'“"]([^‘’'“”"]{8,70})[’'”"](?=[\s,.:;!?)]|$)/);return m&&m[1].trim().split(/\s+/).length>=2?m[1].trim():null};
// The summary shows only when it says something the headline doesn't.
const lede=f=>{let s=(f.summary||"").replace(/\s+/g," ").trim();if(s.length<50)return "";
  const tw=new Set(f.title.toLowerCase().match(/[a-z]{4,}/g)||[]),sw=s.toLowerCase().match(/[a-z]{4,}/g)||[];
  const fresh=sw.filter(w=>!tw.has(w)).length/Math.max(1,sw.length);if(fresh<.45)return "";
  if(s.length>170)s=s.slice(0,170).replace(/\s\S*$/,"");if(!/[.!?’”"…]$/.test(s))s+="…";return s};
const drawFiles=()=>{const src=cur.startsWith("d:")?DATA.ledger:LEDGER();const pool=src.filter(f=>hits(f,cur)),isNew=f=>seenBefore>0&&+new Date(f.published)>seenBefore;
  const list=[...mix(pool.filter(isNew)),...mix(pool.filter(f=>!isNew(f)))].map((f,i,a)=>({...f,no:String(a.length-i).padStart(3,"0"),isNew:isNew(f)}));
  // Threads: later files on the same story fold under the first one shown.
  const heads=[],byCluster=new Map();
  list.forEach(f=>{const h=f.cluster!=null?byCluster.get(f.cluster):null;if(h){h.kids.push(f);return}const node={...f,kids:[]};heads.push(node);if(f.cluster!=null)byCluster.set(f.cluster,node)});
  const leadNo=new Map();(DATA.leads||[]).forEach((c,i)=>c.coverage.forEach(x=>{if(!leadNo.has(x.link))leadNo.set(x.link,i)}));
  const rich=f=>f.kids.length>0||leadNo.has(f.link);
  regHeads=heads.filter(rich);const richIx=new Map(regHeads.map((f,i)=>[f.link,i]));
  const fresh=list.filter(f=>f.isNew).length;
  $("wsub").textContent=`${list.length} filed${fresh?` · ${fresh} new`:""}`;
  let marked=false;
  const meta=f=>`<span class="wmeta">${leadNo.has(f.link)?`<span class="ltag">L-${pad(leadNo.get(f.link)+1)}</span>`:""}<button class="dk" type="button" data-d="${esc(f.code)}" aria-label="Open source ${esc(deskName[f.code]||f.code)}">${esc(f.code)}</button>${hm(f.published)}<button class="sv" type="button" data-s="${esc(f.link)}" aria-pressed="${isSaved(f.link)}" aria-label="${isSaved(f.link)?"Remove from saved":"Save"}">${isSaved(f.link)?"SAVED":"SAVE"}</button></span>`;
  // Mixed stream: voices, Magnolia and time dividers fall in among the files by time, never bunched.
  const showMarg=cur==="all",extras=[];
  // Voices in the stream: in All, one recent post each (last four days); on a desk, up to two from the past fortnight.
  const vAge=cur==="all"?4*864e5:14*864e5,vMax=cur==="all"?1:2;
  (DATA.voices||[]).forEach(v=>{if(cur==="all"||v.theatres.includes(cur))(v.posts||[]).filter(p=>Date.now()-new Date(p.published)<vAge).slice(0,vMax).forEach(p=>extras.push({kind:"voice",v,p,t:+new Date(p.published)}))});
  if(showMarg)(DATA.marginalia||[]).forEach(m=>extras.push({kind:"marg",m,t:+new Date(m.published)}));
  extras.sort((a,b)=>b.t-a.t);
  let sinceExtra=2,sinceQuote=4,band=null;
  const bandOf=t=>{const d=new Date(t),b=new Date(DATA.builtAt),day=Math.round((Date.UTC(b.getUTCFullYear(),b.getUTCMonth(),b.getUTCDate())-Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()))/864e5),h=d.getUTCHours();
    const part=h<6?"Overnight":h<12?"Morning":h<18?"Afternoon":"Evening",rng=h<6?"0000–0600Z":h<12?"0600–1200Z":h<18?"1200–1800Z":"1800–2400Z";
    return (day===0?(h<6?"Overnight":"This "+part.toLowerCase()):day===1?(h<6?"Overnight, yesterday":"Yesterday "+part.toLowerCase()):part+", "+d.toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"}))+" · "+rng};
  const extraHTML=x=>x.kind==="voice"?`<a class="xrow xv" href="${esc(x.p.link)}" target="_blank" rel="noopener"><span class="num">${esc(({Telegram:"TG",Bluesky:"BSKY",Substack:"SUB",YouTube:"YT"})[x.v.platform]||"VOX")}</span><span><span class="wmeta"><b>${esc(x.v.code)}</b>${stamp(x.p.published)}<em>Voice</em></span><span class="xt" dir="auto">${esc(x.p.title)}</span>${trTag(x.p)}</span></a>`
    :`<a class="xrow xm" href="${esc(x.m.link)}" target="_blank" rel="noopener"><span class="num">¶</span><span><span class="wmeta"><b>${esc(x.m.code)}</b>${hm(x.m.published)}<em>Marginalia</em></span><span class="xt">${esc(x.m.title)}</span></span></a>`;
  const extrasBefore=f=>{const t=+new Date(f.published);let out="";const b=bandOf(t);
    const bk=Math.floor(t/216e5);if(band===null||bk<band){band=bk;out+=`<div class="band lab">${esc(b)}</div>`}
    if(extras.length&&extras[0].t>=t&&sinceExtra>=3){out+=extraHTML(extras.shift());sinceExtra=0}else sinceExtra++;
    return out};
  $("files").innerHTML=heads.length?heads.slice(0,limit).map((f,hi)=>{let pre="";if(fresh&&!f.isNew&&!marked){marked=true;pre=`<div class="seen lab">You were last here ${ago(seenBefore)}</div>`}
    const desks=new Set(f.kids.map(k=>k.code));desks.delete(f.code);const open=openThreads.has(f.cluster);
    // Like a quoted post: other desks' reports on the story sit clipped inside the file; a quiet count row carries the weight.
    const kidCard=k=>`<a class="qkid" href="${esc(k.link)}" target="_blank" rel="noopener"><span class="wmeta"><b>${esc(k.code)}</b>${hm(k.published)}</span><span class="t">${esc(k.title)}</span></a>`;
    const span=f.kids.length?Math.max(1,Math.round((Math.max(...[f,...f.kids].map(x=>+new Date(x.published)))-Math.min(...[f,...f.kids].map(x=>+new Date(x.published))))/36e5)):0;
    const thread=f.kids.length?`<div class="quote">${(open?f.kids:f.kids.slice(0,1)).map(kidCard).join("")}</div><button class="tally" type="button" data-t="${f.cluster}" aria-expanded="${open}">${desks.size+1} ${desks.size?"sources":"source"} · ${f.kids.length+1} files · ${span}h${f.kids.length>1?`<span class="tg">${open?"less":"all"}</span>`:""}</button>`:"";
    const q=!f.kids.length&&sinceQuote>=4?pullQuote(f.title):null;sinceQuote=q?0:sinceQuote+1;
    const sum=!q&&!f.kids.length?lede(f):"";
    const body=q?(richIx.has(f.link)?`<button class="pq" type="button" data-o="${richIx.get(f.link)}">`:`<a class="pq" href="${esc(f.link)}" target="_blank" rel="noopener">`)+`<span class="pqt">${esc(q)}</span><span class="pqh">${esc(f.title)}</span>`+(richIx.has(f.link)?`</button>`:`</a>`)
      :(richIx.has(f.link)?`<button class="wt" type="button" data-o="${richIx.get(f.link)}">${esc(f.title)}</button>`:`<a class="wt" href="${esc(f.link)}" target="_blank" rel="noopener">${esc(f.title)}</a>`)+`${sum?`<span class="ws">${esc(sum)}</span>`:""}${fileTr(f)}`;
    return extrasBefore(f)+pre+`<div class="wrow${f.isNew?" new":""}${q?" isq":""}"><span class="num">${f.no}</span><span>${meta(f)}${body}${thread}</span></div>`}).join(""):`<p class="none">Nothing filed for ${esc(label(cur))}.</p>`;
  $("more").hidden=heads.length<=limit};
$("more").addEventListener("click",()=>{limit+=30;drawFiles()});
// Endless scroll: load older files as the button comes into view.
if("IntersectionObserver" in window){const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)&&!$("more").hidden){limit+=30;drawFiles()}},{rootMargin:"300px"});io.observe($("more"))}
const toggleSave=l=>{const f=DATA.ledger.find(x=>x.link===l)||(DATA.radar||[]).find(x=>x.link===l);if(!f)return;
  saved=isSaved(l)?saved.filter(s=>s.link!==l):[{link:f.link,title:f.title,code:f.code,published:f.published,at:Date.now()},...saved];store("bu-saved",saved)};
$("files").addEventListener("click",e=>{const d=e.target.closest(".dk"),s=e.target.closest(".sv"),t=e.target.closest(".tally"),o=e.target.closest("[data-o]");
  if(o){e.preventDefault();openStory(fileDeck(),+o.dataset.o,0);return}
  if(d){setDesk("d:"+d.dataset.d);$("deskfold").scrollIntoView({behavior:reduce?"auto":"smooth"});return}
  if(s){toggleSave(s.dataset.s);drawFiles();drawSaved();return}
  if(t){const c=+t.dataset.t;openThreads.has(c)?openThreads.delete(c):openThreads.add(c);drawFiles()}});

/* leading files */
const built=new Date(DATA.builtAt);
$("ltsub").textContent=`updated ${built.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/London"})}`;
