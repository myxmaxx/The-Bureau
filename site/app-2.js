const GEO0=window.GEO; // the map outlines: site/geo-*.txt, joined into geo.js by the build
// The world is shown a quarter-turn clockwise from the stored outlines (owner's choice, 28 Dec 2026): South Asia the right way up, the Americas at the top.
// The outlines, names, north angles and every story's place are turned together here, so the data and the build stay as they are.
const quarter=([x,y])=>[1-y,x],GEO=(g=>{const N=41,north=[];for(let j=0;j<N;j++)for(let i=0;i<N;i++)north.push(g.north[(N-1-i)*N+j]+90);
  return{...g,names:Object.fromEntries(Object.entries(g.names).map(([k,p])=>[k,quarter(p)])),north}})(GEO0);
[...DATA.leads,...(DATA.radar||[]),...(DATA.marginalia||[])].forEach(f=>(f.places||[]).forEach(p=>{p.at=quarter(p.at)}));
let leadList=[];
const codesOf=c=>[...new Set(c.coverage.map(x=>x.code))];
const drawLeads=()=>{leadList=DATA.leads.map((c,i)=>({c,i})).filter(({c})=>leadHits(c,cur));const n=leadList.length;
  if(!n){$("leads").innerHTML=`<p class="none">No leading files for ${esc(label(cur))} today.</p>`;return}
  $("leads").innerHTML=`<div class="car" id="car" aria-label="Leading files">${leadList.map(({c,i},k)=>{const l=c.lead,why=c.why||l.summary||"";
    return `<button class="slide" type="button" data-k="${k}" aria-label="Open file L-${pad(i+1)}: ${esc(l.title)}"><span class="r1"><span class="num">L-${pad(i+1)}</span>${fileTag(c)}<span class="lab">${esc(theatresOf(c.coverage).slice(0,2).join(" · ")||c.regions.map(r=>R[r]||r).join(" · "))}</span></span>
      <span class="lh">${esc(l.title)}</span>${why?`<span class="why">${esc(why)}</span>`:""}
      <span class="foot"><span class="codes">${codesOf(c).map(k=>`<b>${esc(k)}</b>`).join("")}</span><span class="lab open">Open file →</span></span></button>`}).join("")}${hasMap()?`<button class="slide mslide" type="button" data-map aria-label="Open the map of the leading files"><span class="num mhd">MAP</span><span class="mapv" id="mapcard">${mapSvg()}<span class="mlay"></span></span><span class="foot"><span class="lab">${onMap()}</span><span class="lab open">Open map →</span></span></button>`:""}</div>
    <div class="carctl"><button class="arr" id="prev" type="button" aria-label="Previous">←</button><div class="ticks" id="ticks">${leadList.map((_,k)=>`<button type="button" data-k="${k}" aria-label="File ${k+1}"></button>`).join("")}${hasMap()?`<button type="button" data-k="${n}" aria-label="Map"></button>`:""}</div><span class="lab" id="count"></span><button class="arr" id="next" type="button" aria-label="Next">→</button></div>`;
  const car=$("car"),slides=[...car.children],m=slides.length;
  // With two cards in view the last card can never reach the left edge, so the end of the scroll counts as the last card.
  const end=()=>car.scrollLeft+car.clientWidth>=car.scrollWidth-4;
  const reach=()=>{const max=car.scrollWidth-car.clientWidth+4;let r=0;slides.forEach((sl,j)=>{if(sl.offsetLeft-car.offsetLeft<=max)r=j});return r};
  const at=()=>{if(end())return m-1;const x=car.scrollLeft+car.clientWidth*0.3;let k=0;slides.forEach((sl,j)=>{if(sl.offsetLeft-car.offsetLeft<=x)k=j});return k};
  const show=()=>{const k=at();$("count").textContent=`${pad(k+1)} / ${pad(m)}`;[...$("ticks").children].forEach((d,j)=>d.setAttribute("aria-current",j===k?"true":"false"));$("prev").disabled=car.scrollLeft<4;$("next").disabled=car.scrollLeft+car.clientWidth>=car.scrollWidth-4};
  const go=k=>{k=Math.max(0,Math.min(m-1,k));car.scrollTo({left:slides[k].offsetLeft-car.offsetLeft,behavior:reduce?"auto":"smooth"})};
  car.addEventListener("scroll",()=>requestAnimationFrame(show),{passive:true});
  car.addEventListener("click",e=>{const b=e.target.closest(".slide");if(!b)return;if("map" in b.dataset)openMap();else openStory(leadDeck(),+b.dataset.k,0)});
  $("prev").onclick=()=>go(Math.min(at(),reach())-1);$("next").onclick=()=>go(at()+1);
  $("ticks").onclick=e=>{const b=e.target.closest("button[data-k]");if(b)go(+b.dataset.k)};
  show();drawCardMap()};

/* the map */
// Each lead can carry up to two places, both named in its reports. A lead that names none stays off the map, and the vignette says so.
const placesOf=c=>c.places||[];
const mapped=()=>leadList.flatMap(({c,i},k)=>placesOf(c).slice(0,2).map(p=>({k,num:`L-${pad(i+1)}`,title:c.lead.title,p})));
// Lacunae and Marginalia sit on the full-screen map only, in quieter marks, one place each.
const extras=()=>[[DATA.radar,"lac",i=>`R-${pad(i+1)}`,"Lacunae"],[DATA.marginalia,"marg",i=>`¶ ${pad(i+1)}`,"Marginalia"]].flatMap(([l,kind,num,set])=>(l||[]).filter(visible).filter(f=>kind==="marg"?cur==="all":hits(f,cur)).map((f,i)=>({kind,set,num:num(i),title:f.title,link:f.link,code:f.code,outlet:f.outlet||f.code,p:(f.places||[])[0],id:kind+i})));
const filesIn=fs=>new Set(fs.map(f=>f.k)).size;
const hasMap=()=>filesIn(mapped())>=3;   // fewer than three placed leads is not worth a map
const onMap=()=>{const a=filesIn(mapped()),n=leadList.length;return a===n?`${n} files`:`${a} of ${n} files`};
const offMap=()=>{const on=new Set(mapped().map(f=>f.k));return [...leadList.flatMap(({i},k)=>on.has(k)?[]:[`L-${pad(i+1)}`]),...extras().filter(x=>!x.p).map(x=>x.num)]};
// The projection turns every region, so a zoomed view is turned back to put north at the top.
const northAt=(x,y)=>{const N=41,u=Math.max(0,Math.min(N-1.001,x*(N-1))),v=Math.max(0,Math.min(N-1.001,y*(N-1))),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;let c=0,s=0;
  [[i,j,(1-a)*(1-b)],[i+1,j,a*(1-b)],[i,j+1,(1-a)*b],[i+1,j+1,a*b]].forEach(([p,q,w])=>{const t=GEO.north[q*N+p]*Math.PI/180;c+=w*Math.cos(t);s+=w*Math.sin(t)});return Math.atan2(s,c)*180/Math.PI};
const turn=(s,x,y,near)=>{const t=Math.max(0,Math.min(1,(s-1)/1.2)),k=t*t*(3-2*t);let r=-northAt(x,y)*k;if(near!==undefined&&k===1)while(Math.abs(r-near)>180)r+=r<near?360:-360;return r};
const spin=(x,y,r)=>{const t=r*Math.PI/180,c=Math.cos(t),s=Math.sin(t);return[x*c-y*s,x*s+y*c]};
const WORLD=()=>({s:1,x:.5,y:.5,r:0});
function fitView(fs,w,h,B){const X=fs.map(f=>f.p.at[0]),Y=fs.map(f=>f.p.at[1]);let x=(Math.min(...X)+Math.max(...X))/2,y=(Math.min(...Y)+Math.max(...Y))/2;const r=turn(9,x,y);
  const q=fs.map(f=>spin(f.p.at[0]-x,f.p.at[1]-y,r)),U=q.map(p=>p[0]),V=q.map(p=>p[1]),a=Math.min(...U),b=Math.max(...U),c=Math.min(...V),d=Math.max(...V),m=spin((a+b)/2,(c+d)/2,-r);
  return{s:Math.max(2.6,Math.min(fs.length>1?MAXZ:5,(w-150)/B/Math.max(b-a,1e-4),(h-130)/B/Math.max(d-c,1e-4))),x:x+m[0],y:y+m[1],r}}
// Usually the whole world. On a day when every lead sits in one region, start on that region, because the world would show a single dot.
const homeView=(w,h,B,f=mapped())=>{const a=f[0].p.at;return f.every(g=>Math.hypot(g.p.at[0]-a[0],g.p.at[1]-a[1])*B<44)?fitView(f,w,h,B):WORLD()};
const mapSvg=()=>`<svg viewBox="0 0 1000 1000" aria-hidden="true"><g transform="matrix(0 1 -1 0 1000 0)"><path class="ld" d="${GEO.land}"/><path class="bd" d="${GEO.bord}"/></g></svg>`;
const MAXZ=11;let mv=WORLD(),msel=null,mshow=null,backMap=false;
// Draws the map into el at view v. The world is a square of side B x v.s; v.x and v.y (0 to 1) sit at the centre of the frame.
function drawMap(el,v,live,anim){const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;const B=live?Math.min(w,h):Math.max(w,h),S=B*v.s,lay=el.querySelector(".mlay"),svg=el.querySelector("svg");
  const loose=Math.max(0,Math.min(1,(v.s-1)/1.2)),cl=(q,d)=>{const e=Math.min(.5,d/2/S)*(1-loose)+.04*loose;return Math.max(e,Math.min(1-e,q))};v.x=cl(v.x,w);v.y=cl(v.y,h);
  const at=p=>{const q=spin((p[0]-v.x)*S,(p[1]-v.y)*S,v.r);return[q[0]+w/2,q[1]+h/2]},zoomed=v.s>1.02;
  el.classList.toggle("z",zoomed);el.classList.toggle("anim",!!anim);
  svg.style.width=svg.style.height=B+"px";svg.style.transform=`translate(${w/2}px,${h/2}px) rotate(${v.r}deg) scale(${v.s}) translate(${-v.x*B}px,${-v.y*B}px)`;
  svg.querySelector(".bd").style.strokeWidth=1000/S*1.1;
  const gs=[];mapped().forEach(f=>{const q=at(f.p.at),near=gs.map(g=>[Math.hypot(g.q[0]-q[0],g.q[1]-q[1]),g]).filter(x=>x[0]<(zoomed?14:34)).sort((a,b)=>a[0]-b[0])[0],g=near&&near[1];g?g.f.push(f):gs.push({q,f:[f]})});
  gs.forEach(g=>{g.q=g.f.reduce((a,f)=>{const q=at(f.p.at);return[a[0]+q[0]/g.f.length,a[1]+q[1]/g.f.length]},[0,0])});
  // At world scale a quiet mark next to a lead folds into it (+n); zoomed in, only marks on the same spot are joined.
  const xs=[];if(live)extras().filter(x=>x.p).forEach(x=>{const q=at(x.p.at),d=o=>Math.hypot(o.q[0]-q[0],o.q[1]-q[1]);
    if(!zoomed){const g=gs.slice().sort((a,b)=>d(a)-d(b))[0];if(g&&d(g)<(g.f.length>1?30:15)){(g.x=g.x||[]).push(x);return}}
    const o=xs.find(o=>d(o)<(zoomed?9:13));o?o.x.push(x):xs.push({q,x:[x]})});
  lay.textContent="";const used=live?(zoomed?[[w-150,0,w,50],[0,0,64,42]]:[]):[[0,0,74,46]],hit=(a,b)=>!(a[2]<=b[0]||b[2]<=a[0]||a[3]<=b[1]||b[3]<=a[1]);
  const vis=gs.filter(g=>g.q[0]>4&&g.q[0]<w-4&&g.q[1]>4&&g.q[1]<h-4);
  vis.forEach(g=>{g.n=filesIn(g.f);g.pts=g.f.length;const r=g.pts>1?10:7;g.b=[g.q[0]-r,g.q[1]-r,g.q[0]+r,g.q[1]+r];used.push(g.b)});
  const xv=xs.filter(o=>o.q[0]>4&&o.q[0]<w-4&&o.q[1]>4&&o.q[1]<h-4);xv.forEach(o=>{o.b=[o.q[0]-6,o.q[1]-6,o.q[0]+6,o.q[1]+6];used.push(o.b)});
  vis.forEach(g=>{const one=g.f[0],many=g.pts>1,d=document.createElement(live?"button":"span");if(live){d.type="button";d.setAttribute("aria-label",many?(g.n>1?`${g.n} files close together: zoom in`:`${one.num}, two places: ${one.title}`):`${one.num}, ${one.p.name}: ${one.title}`)}
    d.className="mdot mk"+(many?" many":"")+(live&&g.n===1&&one.k===msel?" on":"");d.innerHTML="<i></i>";d.style.left=g.q[0]+"px";d.style.top=g.q[1]+"px";d._g=g;lay.appendChild(d);
    const place=html=>{const t=document.createElement("span");t.setAttribute("aria-hidden","true");t.className="mtag mk";t.innerHTML=html;t._g=g;lay.appendChild(t);const tw=t.offsetWidth,th=t.offsetHeight,[x,y]=g.q,o=many?13:live&&g.n===1&&one.k===msel?12:9;
      const c=[[x+o,y-th/2],[x-o-tw,y-th/2],[x-tw/2,y-o-th],[x-tw/2,y+o],[x+o-2,y-th-1],[x+o-2,y+1],[x-o-tw+2,y-th-1],[x-o-tw+2,y+1]].find(c=>{const R=[c[0],c[1],c[0]+tw,c[1]+th];return R[0]>4&&R[2]<w-4&&R[1]>4&&R[3]<h-4&&!used.some(u=>u!==g.b&&hit(u,R))});
      if(!c){t.remove();return false}t.style.left=c[0]+"px";t.style.top=c[1]+"px";used.push([c[0]-2,c[1]-1,c[0]+tw+2,c[1]+th+1]);return true};
    const plus=g.x?`<em>+${g.x.length}</em>`:"";if(many)place((g.n>1?`<b>${g.n} FILES</b>`:`<b>${one.num}</b>`)+plus);else place(`<b>${one.num}</b><span>${esc(one.p.name)}</span>${plus}`)||place(`<b>${one.num}</b>`)});
  xv.forEach(o=>{const sel=o.x.some(x=>msel===x.id),G=sel?13:9;const a=o.x[0],d=document.createElement("button");d.type="button";
    d.className="mdot mk ex "+(o.x.some(x=>x.kind==="lac")?"lac":"marg")+(o.x.some(x=>msel===x.id)?" on":"");d.innerHTML="<i></i>";d.style.left=o.q[0]+"px";d.style.top=o.q[1]+"px";d._g=o;
    d.setAttribute("aria-label",o.x.length>1?`${o.x.length} files: ${o.x.map(x=>x.num+", "+x.p.name).join("; ")}`:`${a.set}, ${a.p.name}: ${a.title}`);lay.appendChild(d);
    if(!zoomed)return;const t=document.createElement("span");t.setAttribute("aria-hidden","true");t.className="mtag mk ex";t.innerHTML=`<span>${esc(a.p.name)}</span>`;t._g=o;lay.appendChild(t);const tw=t.offsetWidth,th=t.offsetHeight,[x,y]=o.q;
    const c=[[x+G,y-th/2],[x-G-tw,y-th/2],[x-tw/2,y-G-th],[x-tw/2,y+G]].find(c=>{const R=[c[0],c[1],c[0]+tw,c[1]+th];return R[0]>4&&R[2]<w-4&&R[1]>4&&R[3]<h-4&&!used.some(u=>u!==o.b&&hit(u,R))});
    if(!c){t.remove();return}t.style.left=c[0]+"px";t.style.top=c[1]+"px";used.push([c[0]-2,c[1],c[0]+tw+2,c[1]+th])});
  if(zoomed)Object.entries(GEO.names).forEach(([k,p])=>{const q=at(p);if(q[0]<0||q[0]>w||q[1]<0||q[1]>h)return;const t=document.createElement("span");t.className="mname mk";t.textContent=k;lay.appendChild(t);const tw=t.offsetWidth,R=[q[0]-tw/2-4,q[1]-9,q[0]+tw/2+4,q[1]+9];
    if(R[0]<2||R[2]>w-2||R[1]<2||R[3]>h-2||used.some(u=>hit(u,R)))t.remove();else{t.style.left=q[0]-tw/2+"px";t.style.top=q[1]-6.5+"px";used.push(R)}})}
const drawCardMap=()=>{const el=$("mapcard");if(!el||!el.clientWidth)return;const w=el.clientWidth,h=el.clientHeight;drawMap(el,homeView(w,h,Math.max(w,h)),false)};
const drawBigMap=anim=>{const el=$("mapbig");if(!el)return;drawMap(el,mv,true,anim);const z=mv.s>1.02;$("mout").hidden=$("mnorth").hidden=!z;$("story").classList.toggle("zoomed",z);$("shint").textContent=z?"Tap twice · zoom out":"Swipe up · close ↑"};
const drawCap=()=>{$("mcap").scrollTop=0;const X=mshow||[];if(X.length){$("mcap").innerHTML=X.map(x=>`<a class="mrow" href="${esc(x.link)}" target="_blank" rel="noopener"><span class="num">${esc(x.num)}</span><span class="t"><span>${esc(x.title)}</span><small>${x.set} · Read at ${esc(x.outlet)} →</small></span></a>`).join("");return}
  const nl=filesIn(mapped()),on=extras().filter(x=>x.p),nr=on.filter(x=>x.kind==="lac").length,nm=on.length-nr,key=`<div class="mkey"><span><i class="ld0"></i>${nl} leads</span>${nr?`<span><i></i>${nr} Lacunae</span>`:""}${nm?`<span><i class="marg"></i>${nm} Marginalia</span>`:""}</div>`;
  const f=mapped().find(f=>f.k===msel);$("mcap").innerHTML=f?`<p>${esc(f.title)}</p><button class="go" type="button" data-mapopen="${f.k}">OPEN ${esc(f.num)} →</button>`:`${key}<p class="q">Tap to zoom in, twice to zoom out. Tap a mark to see its file.${offMap().length?` No place named: ${offMap().join(", ")}.`:""}</p>`};
const mapOut=()=>{mv=WORLD();msel=mshow=null;drawBigMap(true);drawCap()};
const mapFit=fs=>{const el=$("mapbig"),w=el.clientWidth,h=el.clientHeight;mv=fitView(fs,w,h,Math.min(w,h));drawBigMap(true)};
const openMap=keep=>{if(!keep){mv=null;msel=mshow=null}
  openStory([{num:"MAP",reg:`${filesIn(mapped())+extras().filter(x=>x.p).length} files`,map:true,frames:()=>[`<div class="mapv" id="mapbig">${mapSvg()}<div class="mlay"></div><button class="mout" id="mout" type="button" hidden>Zoom out</button><span class="mnorth lab" id="mnorth" hidden>N ↑</span></div><div class="mcap" id="mcap" aria-live="polite"></div>`]}],0,0)};
function wireMap(){const el=$("mapbig"),pts=new Map();let moved=false,start=null,tap=null,calm=null;if(!mv)mv=homeView(el.clientWidth,el.clientHeight,Math.min(el.clientWidth,el.clientHeight),[...mapped(),...extras().filter(x=>x.p)]);drawBigMap();drawCap();
  const off=(x,y)=>{const r=el.getBoundingClientRect(),S=Math.min(r.width,r.height)*mv.s,q=spin(x-r.left-r.width/2,y-r.top-r.height/2,-mv.r);return[q[0]/S,q[1]/S]};
  const rel=(x,y)=>{const q=off(x,y);return[mv.x+q[0],mv.y+q[1]]};
  // Zoom while the point under (x, y) stays where it is.
  const zoomAt=(s,x,y)=>{const p=rel(x,y);mv.s=Math.max(1,Math.min(MAXZ,s));mv.r=turn(mv.s,p[0],p[1],mv.r);const q=off(x,y);mv.x=p[0]-q[0];mv.y=p[1]-q[1]};
  // Once the hand is off the map, bring north back to the top.
  const settle=()=>{const r=turn(mv.s,mv.x,mv.y,mv.r);if(Math.abs(r-mv.r)>1.5){mv.r=r;drawBigMap(true)}};
  const mark=()=>{const a=[...pts.values()];start={v:{...mv},a:a.map(p=>({...p}))}};
  el.addEventListener("pointerdown",e=>{if(e.target.closest("#mout"))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pts.size===1)moved=false;mark()});
  el.addEventListener("pointermove",e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});const a=[...pts.values()],b=start.a;
    if(a.length>1&&b.length>1){moved=true;const d=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)||1;mv={...start.v};zoomAt(start.v.s*d(a[0],a[1])/d(b[0],b[1]),(b[0].x+b[1].x)/2,(b[0].y+b[1].y)/2);drawBigMap();return}
    const dx=a[0].x-b[0].x,dy=a[0].y-b[0].y;if(!moved&&Math.hypot(dx,dy)<8)return;if(mv.s<=1.02)return;
    if(!moved){moved=true;try{el.setPointerCapture(e.pointerId)}catch(_){}}
    const S=Math.min(el.clientWidth,el.clientHeight)*mv.s,q=spin(dx,dy,-mv.r);mv.x=start.v.x-q[0]/S;mv.y=start.v.y-q[1]/S;drawBigMap()});
  ["pointerup","pointercancel"].forEach(t=>el.addEventListener(t,e=>{if(!pts.delete(e.pointerId))return;if(pts.size)mark();else if(moved)settle()}));
  // A drag or pinch on the map is not a swipe to the next frame.
  el.addEventListener("touchend",e=>{if(moved||mv.s>1.02)e.stopPropagation()},{passive:true});
  el.addEventListener("wheel",e=>{e.preventDefault();e.stopPropagation();zoomAt(mv.s*Math.exp(-e.deltaY*.0022),e.clientX,e.clientY);drawBigMap();clearTimeout(calm);calm=setTimeout(settle,220)},{passive:false});
  el.addEventListener("click",e=>{if(e.target.closest("#mout")){mapOut();return}if(moved){moved=false;return}
    if(tap){clearTimeout(tap);tap=null;mapOut();return}
    const t=e.target.closest(".mdot,.mtag"),g=t&&t._g,[x,y]=rel(e.clientX,e.clientY);
    const act=()=>{tap=null;if(!$("mapbig"))return;mshow=null;
      if(g&&!g.f){const P=g.x,far=P.some(a=>Math.hypot(a.p.at[0]-P[0].p.at[0],a.p.at[1]-P[0].p.at[1])>.004);if(far&&mv.s<MAXZ){msel=null;mapFit(P)}else{msel=P[0].id;mshow=P;if(mv.s<=1.02)mapFit([P[0]]);else drawBigMap()}drawCap();return}
      if(g&&g.pts>1){msel=g.n===1?g.f[0].k:null;mapFit([...g.f,...(g.x||[])])}else if(g){msel=g.f[0].k;if(mv.s<=1.02)mapFit(g.f);else drawBigMap()}else{const s=Math.min(MAXZ,mv.s*3);mv={s,x,y,r:turn(s,x,y,mv.s>1.02?mv.r:undefined)};drawBigMap(true)}drawCap()};
    if(e.detail===0)act();else tap=setTimeout(act,250)});
  $("mcap").addEventListener("touchend",e=>{const c=e.currentTarget;if(c.scrollHeight>c.clientHeight+2)e.stopPropagation()},{passive:true});
  $("mcap").addEventListener("click",e=>{const b=e.target.closest("[data-mapopen]");if(!b)return;const lf=lastFocus;backMap=true;openStory(leadDeck(),+b.dataset.mapopen,0);lastFocus=lf})}
let mapW=innerWidth;addEventListener("resize",()=>{if(mapW!==innerWidth){mapW=innerWidth;drawCardMap()}drawBigMap()});$("leadfold").addEventListener("toggle",drawCardMap);

/* close from the bottom: each open section ends with a quiet bar that folds it back up */
document.querySelectorAll("details.fold").forEach(d=>{
  const b=document.createElement("button");b.type="button";b.className="foldclose";b.setAttribute("aria-label","Close "+(d.querySelector(":scope>summary .lab")?.firstChild?.textContent||"section").trim());
  b.addEventListener("click",()=>{d.open=false;const r=d.querySelector(":scope>summary").getBoundingClientRect();if(r.top<0)d.scrollIntoView({behavior:reduce?"auto":"smooth",block:"start"})});
  d.appendChild(b)});

/* story viewer */
let sk=0,sf=0,frames=[],lastFocus=null,deck=[];
const framesFor=({c,i})=>{const l=c.lead,why=c.why||l.summary||"",codes=codesOf(c);const out=[];
  out.push(`<span class="lab k">${esc(codes.join(" · "))} · ${esc(ago(l.published))}${c.file&&(c.file.day>1||c.file.reopened)?` · ${c.file.reopened?"Reopened":"Open file"} · Day ${c.file.day}`:""}</span><h3>${esc(l.title)}</h3>`);
  if(c.file&&c.file.previous&&c.file.previous.length){
    if(c.file.changed)out.push(`<span class="lab k">Since the last edition</span><p class="ed">${esc(c.file.changed)}</p>`);
    out.push(`<span class="lab k">The file so far · opened ${esc(fdate(c.file.opened))}</span><ul class="ofl">${c.file.previous.map(e=>`<li><a href="${esc(e.link)}" target="_blank" rel="noopener"><span class="num">D${e.day}</span><span>${esc(e.title)}<span class="ofc">${esc(fdate(e.date))} · ${esc((e.codes||[]).join(" · "))}</span></span></a></li>`).join("")}</ul>`)}
  if(why)out.push(`<span class="lab k">Why it matters</span><p class="ed">${esc(why)}</p>${interestNote(c.coverage)}`);
  if(c.framing)out.push(`<span class="lab k">${codes.length>1?"How the sources framed it":"Wider context"}</span><p class="ed fr">${esc(c.framing)}</p>`);
  if(c.coverage.length>1)out.push(`<span class="lab k">${codes.length>1?"Every source’s headline":"One source’s dispatches · "+esc(codes[0])}</span><ul>${c.coverage.slice(0,5).map(x=>`<li><a href="${esc(x.link)}" target="_blank" rel="noopener"><span class="num">${esc(x.code)}</span><span>${esc(x.title)}</span></a></li>`).join("")}</ul>`);
  const vs=voicesFor(c);if(vs.length)out.push(`<span class="lab k">Voices</span>${vs.map(v=>voiceBlock(v,2)).join("")}`);
  out.push(`<span class="lab k">Read at source</span><p>${esc(l.outlet)}</p><a class="go" href="${esc(l.link)}" target="_blank" rel="noopener">OPEN THE FILE →</a>${c.dossier&&dosList().some(d=>d.id===c.dossier)?`<button class="go alt" type="button" data-dossier="${esc(c.dossier)}">THE DOSSIER</button>`:""}${sk<deck.length-1?`<button class="go alt" type="button" data-next>NEXT FILE</button>`:""}`);
  return out};
// Open files: a lead that has led before carries its day count; the story view shows the file so far.
function fileTag(c){const f=c.file;if(!f||(f.day<2&&!f.reopened))return "";return `<span class="of">${f.reopened?"Reopened":"Open"} · Day ${f.day}</span>`}
function fdate(d){try{return new Date(d+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"Europe/London"})}catch(_){return d}}
// Dossiers: standing files on the wars still running, built from what the Bureau has filed over the past three weeks.
function dosList(){const D=(DATA.history&&DATA.history.dossiers)||{};return Object.values(D).filter(d=>d.entries&&d.entries.length)
  .sort((a,b)=>(b.entries[0].day||"").localeCompare(a.entries[0].day||"")||b.entries.length-a.entries.length)}
function dosSpan(d){const days=[...new Set(d.entries.map(e=>e.day))];if(d.tally){const T=Object.values(d.tally),sum=k=>T.reduce((n,t)=>n+(t[k]||0),0);return {days:T.length,files:sum("files"),voices:sum("voices"),last:days[0]}}return {days:days.length,files:d.entries.filter(e=>e.kind==="file").length,voices:d.entries.filter(e=>e.kind==="voice").length,last:days[0]}}
const dosCount=(d,day)=>d.tally&&d.tally[day]?d.tally[day].files:d.entries.filter(e=>e.day===day&&e.kind==="file").length;
function dosRow(e){return `<li><a href="${esc(e.link)}" target="_blank" rel="noopener"><span class="num">${esc(e.code)}</span><span>${e.lead?`<span class="dl">Lead</span>`:""}${esc(e.title)}${e.kind==="voice"?`<span class="ofc">${esc(e.name||"")}${e.lang?" · translated":""}</span>`:""}</span></a></li>`}
function dosFrames(d){const s=dosSpan(d),files=d.entries.filter(e=>e.kind==="file"),vs=d.entries.filter(e=>e.kind==="voice"),out=[];
  out.push(`<span class="lab k">Dossier · ${s.files} files${s.voices?` · ${s.voices} voice posts`:""} · ${s.days} ${s.days===1?"day":"days"} · last filed ${esc(fdate(s.last))}</span><h3>${esc(d.name)}</h3>${d.brief?`<p class="ed" style="margin-top:22px">${esc(d.brief)}</p><span class="lab">State of play · ${esc(fdate(d.briefDay))}</span>`:""}`);
  const past=(d.log||[]).filter(l=>l.day!==d.briefDay);   // each day's state of play, kept as it was written that day
  if(past.length)out.push(`<span class="lab k">Day by day · as written at the time</span><ul class="ofl dlog">${past.slice(0,21).map(l=>`<li><span class="num">${esc(fdate(l.day))}</span><span>${esc(l.text)}</span></li>`).join("")}</ul>`);
  const days=[...new Set(files.map(e=>e.day))].slice(0,3);
  days.forEach((day,k)=>{const all=files.filter(e=>e.day===day),n=dosCount(d,day);out.push(`<span class="lab k">${k===0?"Latest":"Earlier"} · ${esc(fdate(day))} · ${n} ${n===1?"file":"files"}</span><ul class="ofl">${all.slice(0,6).map(dosRow).join("")}</ul>`)});
  if(vs.length)out.push(`<span class="lab k">Voices on it · last three weeks</span><ul class="ofl">${vs.slice(0,6).map(dosRow).join("")}</ul>`);
  const by={};if(d.tally)Object.values(d.tally).forEach(t=>Object.entries(t.by||{}).forEach(([c,n])=>by[c]=(by[c]||0)+n));else files.forEach(e=>by[e.code]=(by[e.code]||0)+1);const top=Object.entries(by).sort((a,b)=>b[1]-a[1]);
  out.push(`<span class="lab k">Who has been filing</span><p class="dsrc">${top.map(([c,n])=>`<b>${esc(c)}</b> ${n}`).join(" ")}</p>${sk<deck.length-1?`<button class="go alt" type="button" data-next>NEXT DOSSIER</button>`:""}`);
  return out}
function dosDeck(){return dosList().map((d,k)=>({num:`D-${pad(k+1)}`,reg:"Dossier",frames:()=>dosFrames(d)}))}
function drawDossiers(){const L=dosList();$("dosval").textContent=L.length?`${L.length} open`:"None yet";
  $("dossiers").innerHTML=L.length?L.map((d,k)=>{const s=dosSpan(d),fresh=dosCount(d,s.last);
    return `<button class="rrow drow" type="button" data-dk="${k}"><span class="num">D-${pad(k+1)}</span><span><span class="wmeta"><b>${s.files} FILES</b> · ${s.days} ${s.days===1?"DAY":"DAYS"} · ${fresh} ON ${esc(fdate(s.last)).toUpperCase()}</span><span class="wt">${esc(d.name)}</span>${d.brief?`<span class="rd">${esc(d.brief)}</span>`:""}</span></button>`}).join(""):`<p class="none">Dossiers fill from the next edition.</p>`}
document.addEventListener("click",e=>{const b=e.target.closest("[data-dk]");if(b)openStory(dosDeck(),+b.dataset.dk,0)});
// Blind spots, kept inside Lacunae: the regional desks against a Western comparison (feeds that appear nowhere else on the page).
const blindOn=()=>{const B=DATA.blind;return B?(B.base||[]).filter(b=>b.ok):[]};
const blindCount=()=>{const B=DATA.blind;return B&&blindOn().length?B.here.length+B.there.length:0};
function drawBlind(){const B=DATA.blind,on=blindOn();if(!B){$("blind").innerHTML="";return}
  const names=on.map(b=>b.name);
  const sub=on.length?`Blind spots: compared with the latest from ${names.join(" and ")} (${B.compared} files), which appear nowhere else here.`:"Blind spots: the comparison feeds did not report in this edition.";
  const row=(f,codes,cmp)=>`<a class="rrow${cmp?" bcmp":""}" href="${esc(f.link)}" target="_blank" rel="noopener"><span class="num">${esc(codes[0])}</span><span><span class="wmeta">${codes.slice(1).map(c=>`<b>${esc(c)}</b>`).join(" ")}</span><span class="wt">${esc(f.title)}</span></span></a>`;
  $("blind").innerHTML=`<p class="radsub lab" style="margin-top:26px">${esc(sub)}</p>`+(!on.length?"":`<div class="band">Led here, missing there · ${B.here.length}</div>${B.here.length?B.here.map(f=>row(f,f.codes,false)).join(""):`<p class="none">Nothing: every story the desks share was carried there too.</p>`}
    <div class="band">Led there, missing here · ${B.there.length}</div>${B.there.length?B.there.map(f=>row(f,[f.code],true)).join(""):`<p class="none">Nothing: the desks carried every story they did.</p>`}`)}
// The Palimpsest, the Sunday edition: Claude's editorial and the week's threads, dossiers and voices. Only on Sundays.
function drawSunday(){const S=DATA.sunday;if(!S){$("sunfold").hidden=true;return}
  $("sunfold").hidden=false;$("leadfold").classList.remove("first");
  $("sunval").textContent=`Week to ${fdate(S.weekTo)}`;
  const paras=(S.editorial||"").split(/\n\s*\n/).map(t=>t.trim()).filter(Boolean);
  const ed=paras.length?`${S.title?`<h2 class="sunh">${esc(S.title)}</h2>`:""}${paras.map(t=>`<p class="sune">${esc(t)}</p>`).join("")}<p class="lab sunsig">Written by Claude, editor of The Bureau, from the week’s files</p>`
    :`<p class="none">The editorial is written each Sunday morning.</p>`;
  const th=S.threads.length?`<div class="band">The week’s threads · days led, of ${S.editions} ${S.editions===1?"edition":"editions"}</div>${S.threads.map(t=>`<a class="rrow" href="${esc(t.link)}" target="_blank" rel="noopener"><span class="num">${t.daysLed}/${S.editions}</span><span><span class="wmeta">${t.codes.slice(0,5).map(c=>`<b>${esc(c)}</b>`).join(" ")} · DAY ${t.day}</span><span class="wt">${esc(t.latest)}</span>${t.first!==t.latest?`<span class="rd">Began the week: ${esc(t.first)}</span>`:""}</span></a>`).join("")}`:"";
  const dz=S.dossiers.length?`<div class="band">The dossiers this week</div>${S.dossiers.map(d=>`<div class="rrow"><span class="num">${d.files}</span><span><span class="wt">${esc(d.name)}</span>${d.brief?`<span class="rd">${esc(d.brief)}</span>`:""}</span></div>`).join("")}`:"";
  const vz=S.voices.length?`<div class="band">The voices who said the most</div>${S.voices.map(v=>`<a class="rrow" href="${esc(v.latest?v.latest.link:"#")}" target="_blank" rel="noopener"><span class="num">${v.posts}</span><span><span class="wmeta"><b>${esc(v.name)}</b></span>${v.latest?`<span class="wt">${esc(v.latest.title)}</span>`:""}<span class="rd">${esc(v.label)}</span></span></a>`).join("")}`:"";
  // The week's essays: what the weekly essayists published, grouped by region.
  const ES=S.essays||[];const eg=[...new Set(ES.map(e=>e.region||"gl"))];
  const ez=ES.length?`<div class="band">The week’s essays</div>${eg.map(r=>`<div class="vgrp lab">${esc(R[r]||TH[r]?.label||"Global")}</div>`+ES.filter(e=>(e.region||"gl")===r).map(e=>`<a class="rrow" href="${esc(e.link)}" target="_blank" rel="noopener"><span class="num">${esc(abbr(e.name.split(" · ")[0]))}</span><span><span class="wmeta"><b>${esc(e.name.split(" · ")[0])}</b><span class="og">· ${stamp(e.published)}</span></span><span class="wt">${esc(e.title)}</span>${e.orig?`<span class="rd">Translated from ${esc(LANGS[e.lang]||e.lang||"the original")}</span>`:""}</span></a>`).join("")).join("")}`:"";
  $("sunday").innerHTML=`<div class="sunwrap">${ed}</div>${th}${dz}${ez}${vz}`}
// Files from desks read in their own language: tagged as translated, with the original on hover.
function fileTr(f){if(!f||!f.orig)return "";const L={ru:"Russian",uk:"Ukrainian",ar:"Arabic",fa:"Persian",es:"Spanish",pt:"Portuguese",zh:"Chinese",fr:"French",tr:"Turkish",bn:"Bengali",ur:"Urdu",hi:"Hindi",ja:"Japanese",ko:"Korean"};
  return `<span class="trn">Translated from ${esc(L[f.lang]||f.lang||"the original")}</span><span class="vo" lang="${esc(f.lang||"")}">${esc(f.orig)}</span>`}
// Claude edits The Bureau and is made by Anthropic: say so wherever Anthropic is the story.
const INTEREST=/\b(anthropic|claude)\b/i;
const interestNote=items=>items.some(x=>INTEREST.test(x.title))?`<span class="lab k">Editor’s interest</span><p class="ed">The editor of The Bureau is Claude, which is made by Anthropic.</p>`:"";
const leadDeck=()=>leadList.map(x=>({num:`L-${pad(x.i+1)}`,reg:theatresOf([x.c.lead])[0]||theatresOf(x.c.coverage)[0]||x.c.regions.map(r=>R[r]||r).join(" · "),frames:()=>framesFor(x)}));
// A registry file gets its own Colosse: the dispatch, why it leads (if it does), every desk on the story, voices, then the source.
const fileFrames=f=>{const all=[f,...f.kids],codes=[...new Set(all.map(x=>x.code))],out=[];
  const lead=DATA.leads.findIndex(c=>c.coverage.some(x=>x.link===f.link)),L=lead>=0?DATA.leads[lead]:null;
  let sum=(f.summary||"").trim();if(sum&&f.title.toLowerCase().startsWith(sum.slice(0,40).toLowerCase()))sum="";if(sum&&!/[.!?’”"…]$/.test(sum))sum+="…";
  out.push(`<span class="lab k">${esc(f.code)} · ${esc(deskOrigin[f.code]||f.origin||"")} · ${esc(ago(f.published))}</span><h3>${esc(f.title)}</h3>${sum?`<p>${esc(sum)}</p>`:""}`);
  if(L&&L.why)out.push(`<span class="lab k">Why it matters · L-${pad(lead+1)}</span><p class="ed">${esc(L.why)}</p>${interestNote(all)}`);
  else if(INTEREST.test(all.map(x=>x.title).join(" ")))out.push(interestNote(all));
  if(L&&L.framing)out.push(`<span class="lab k">${codesOf(L).length>1?"How the sources framed it":"Wider context"}</span><p class="ed fr">${esc(L.framing)}</p>`);
  if(f.kids.length)out.push(`<span class="lab k">${codes.length>1?"Every source’s headline":"One source’s dispatches · "+esc(codes[0])}</span><ul>${all.slice(0,6).map(x=>`<li><a href="${esc(x.link)}" target="_blank" rel="noopener"><span class="num">${esc(x.code)}</span><span>${esc(x.title)}</span></a></li>`).join("")}</ul>`);
  const vs=voicesFor(L);if(vs.length)out.push(`<span class="lab k">Voices</span>${vs.map(v=>voiceBlock(v,2)).join("")}`);
  out.push(`<span class="lab k">Read at source</span><p>${esc(f.outlet)}</p><a class="go" href="${esc(f.link)}" target="_blank" rel="noopener">OPEN THE FILE →</a>${sk<deck.length-1?`<button class="go alt" type="button" data-next>NEXT FILE</button>`:""}`);
  return out};
const fileDeck=()=>regHeads.map(f=>({num:f.no,reg:(theatresOf([f])[0]||theatresOf(f.kids)[0]||R[f.region]||""),frames:()=>fileFrames(f)}));
let dir=0;
const paint=()=>{$("sbody").scrollTop=0;const e=deck[sk];$("story").classList.toggle("mapmode",!!e.map);$("story").classList.remove("zoomed");frames=e.frames();sf=Math.max(0,Math.min(sf,frames.length-1));
  $("snum").textContent=e.num;$("sreg").textContent=e.reg;
  $("sbar").innerHTML=frames.map((_,j)=>`<i class="${j<=sf?"on":""}"></i>`).join("");
  const fr=$("sframe");fr.innerHTML=frames[sf];fr.classList.remove("up","dn");void fr.offsetWidth;if(dir)fr.classList.add(dir>0?"up":"dn");
  $("shint").textContent=sf<frames.length-1?"Swipe up ↑":sk<deck.length-1?"Swipe up · next file ↑":"Swipe up · close ↑";if(e.map)wireMap()};
const openStory=(d,k,f)=>{deck=d;sk=k;sf=f;dir=0;lastFocus=document.activeElement;$("story").hidden=false;document.body.classList.add("lock");paint();$("sclose").focus()};
const closeStory=()=>{if(backMap){backMap=false;const lf=lastFocus;openMap(true);lastFocus=lf;return}$("story").hidden=true;document.body.classList.remove("lock");if(lastFocus)lastFocus.focus()};
const step=d=>{dir=d;if(d>0){if(sf<frames.length-1)sf++;else if(sk<deck.length-1){sk++;sf=0}else return closeStory()}
  else{if(sf>0)sf--;else if(sk>0){sk--;sf=deck[sk].frames().length-1}else return closeStory()}paint()};
$("sbody").addEventListener("click",e=>{const dz=e.target.closest("[data-dossier]");if(dz){const L=dosList(),k=L.findIndex(d=>d.id===dz.dataset.dossier);if(k>=0){deck=dosDeck();sk=k;sf=0;dir=1;paint()}return}if(e.target.closest("[data-next]")){sk++;sf=0;dir=1;paint();return}if(e.target.closest("a,button")||(deck[sk]&&deck[sk].map))return;
  const r=$("sbody").getBoundingClientRect();step(e.clientX-r.left<r.width*0.33?-1:1)});
$("sclose").onclick=closeStory;
document.addEventListener("keydown",e=>{if($("story").hidden)return;
  if(e.key==="Escape")closeStory();else if(["ArrowDown","ArrowRight"," ","PageDown"].includes(e.key)){e.preventDefault();step(1)}else if(["ArrowUp","ArrowLeft","PageUp"].includes(e.key)){e.preventDefault();step(-1)}
  else if(e.key==="Tab"){const f=[...$("story").querySelectorAll("a,button")];if(!f.length)return;const a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}});
// Swipe up for the next frame, down for the previous; a tap still works too. Wheel and keys on desktop.
// A frame too long for the screen scrolls first; the swipe moves on only from its top or bottom edge.
let ty=null,tx=null,swiped=false,wheelAt=0,atTop=true,atEnd=true;
const sb=$("sbody"),edges=()=>[sb.scrollTop<=2,sb.scrollTop+sb.clientHeight>=sb.scrollHeight-2];
$("story").addEventListener("touchstart",e=>{ty=e.touches[0].clientY;tx=e.touches[0].clientX;swiped=false;[atTop,atEnd]=edges()},{passive:true});
$("story").addEventListener("touchend",e=>{if(ty===null)return;const dy=e.changedTouches[0].clientY-ty,dx=e.changedTouches[0].clientX-tx;ty=null;
  if(Math.abs(dy)>50&&Math.abs(dy)>Math.abs(dx)*1.2){swiped=true;if(dy<0?atEnd:atTop)step(dy<0?1:-1)}},{passive:true});
$("story").addEventListener("wheel",e=>{const[top,end]=edges();if(e.deltaY>0?!end:!top)return;e.preventDefault();const t=Date.now();if(Math.abs(e.deltaY)<20||t-wheelAt<450)return;wheelAt=t;step(e.deltaY>0?1:-1)},{passive:false});
$("sbody").addEventListener("click",e=>{if(swiped){swiped=false;e.stopImmediatePropagation()}},true);

/* under the radar */
const origin=Object.fromEntries((DATA.desks||[]).map(d=>[d.code,d.name]));
const drawRadar=()=>{const list=(DATA.radar||[]).filter(visible).filter(f=>hits(f,cur));
  const bc=blindCount();
  $("radarval").textContent=(list.length?`${list.length} ${list.length===1?"file":"files"}`:"None")+(bc?` · ${bc} blind ${bc===1?"spot":"spots"}`:"");
  $("radar").innerHTML=list.length?list.map((f,i)=>`<a class="rrow" href="${esc(f.link)}" target="_blank" rel="noopener"><span class="num">R-${pad(i+1)}</span><span><span class="wmeta"><b>${esc(f.code)}</b>${esc((f.origin||"").toUpperCase())}<span class="og">· ${hm(f.published)}</span></span><span class="wt">${esc(f.title)}</span>${(f.note||f.summary)?`<span class="rd">${esc(f.note||f.summary)}</span>`:""}</span></a>`).join(""):`<p class="none">No lacunae for ${esc(label(cur))} in this edition.</p>`};

/* voices */
// Translated posts say so, and keep the original words (hover, or under the post in the Voices drawer).
const LANGS={ru:"Russian",uk:"Ukrainian",ar:"Arabic",fa:"Persian",pt:"Portuguese",es:"Spanish",zh:"Chinese",fr:"French",tr:"Turkish",he:"Hebrew",ja:"Japanese",ko:"Korean"};
const trTag=p=>p&&p.orig?`<span class="trn" title="${esc(p.orig)}">Translated from ${esc(LANGS[p.lang]||p.lang||"the original")}</span>`:"";
const VOICES=(DATA.voices||[]).filter(v=>v.posts&&v.posts.length);
// Posts cut at the feed limit end on a whole word with an ellipsis.
const clip=t=>t.length>=118&&!/[.!?’”")]$/.test(t)?t.replace(/\s+\S*$/,"")+"…":t;
const voiceBlock=(v,n)=>`<div class="voice"><div class="vh"><span class="num">${esc(({Telegram:"TG",Bluesky:"BSKY",Substack:"SUB",YouTube:"YT"})[v.platform]||v.platform.slice(0,3).toUpperCase())}</span><span><a class="vn" href="${esc(v.home)}" target="_blank" rel="noopener">${esc(v.name)}</a><span class="vl lab">${(TH[(v.theatres||[])[0]]||{}).label?esc(TH[v.theatres[0]].label)+" desk":""}</span></span></div>${v.posts.slice(0,n).map(p=>`<a class="vp" href="${esc(p.link)}" target="_blank" rel="noopener"><span class="og">${stamp(p.published)}</span>${esc(clip(p.title))}${trTag(p)}</a>`).join("")}</div>`;
const drawVoices=()=>{$("voiceval").textContent=VOICES.length?`${VOICES.length} ${VOICES.length===1?"voice":"voices"}`:"None yet";
  // Grouped by desk; each person folds open from just their name.
  const groups=Object.keys(TH).map(k=>({k,vs:VOICES.filter(v=>(v.theatres||[])[0]===k)})).filter(g=>g.vs.length);
  const tag=v=>({Telegram:"TG",Bluesky:"BSKY",Substack:"SUB",YouTube:"YT"})[v.platform]||v.platform.slice(0,3).toUpperCase();
  $("voices").innerHTML=VOICES.length?groups.map(g=>`<div class="vgrp lab">${esc(TH[g.k].label)}</div>`+g.vs.map(v=>`<details class="vd"><summary><span class="vn">${esc(v.name)}</span></summary>
    <div class="vbody"><span class="vl lab">${esc(v.label)}</span><a class="vhome lab" href="${esc(v.home)}" target="_blank" rel="noopener">${esc(tag(v))} · profile →</a>${v.posts.slice(0,4).map(p=>`<a class="vp" href="${esc(p.link)}" target="_blank" rel="noopener"><span class="og">${stamp(p.published)}</span>${esc(p.title)}${trTag(p)}${p.orig?`<span class="vo" dir="auto">${esc(p.orig)}</span>`:""}</a>`).join("")}</div></details>`).join("")).join(""):`<p class="none">No voices yet.</p>`};
// Voices for a story: only those who actually commented on it (chosen in the refresh's third stage).
const voicesFor=c=>(c&&c.voices)||[];

/* Magnolia: small stories that say more than they should */
const drawMarg=()=>{const list=(DATA.marginalia||[]).filter(visible);
  $("margval").textContent=list.length?`${list.length} ${list.length===1?"file":"files"}`:"None";
  $("marg").innerHTML=list.length?list.map((f,i)=>`<a class="rrow" href="${esc(f.link)}" target="_blank" rel="noopener"><span class="num">¶ ${pad(i+1)}</span><span><span class="wmeta"><b>${esc(f.code)}</b>${esc((f.origin||"").toUpperCase())}<span class="og">· ${hm(f.published)}</span></span><span class="wt">${esc(f.title)}</span>${f.note?`<span class="rd">${esc(f.note)}</span>`:""}</span></a>`).join(""):`<p class="none">Nothing for Marginalia in this edition.</p>`};

/* saved */
// Saved also keeps The Palimpsest archive: every past Sunday editorial (history.palimpsest), newest first.
const palArchive=()=>{const A=(DATA.history&&DATA.history.palimpsest||[]).slice().reverse();if(!A.length)return"";
  return `<div class="band">The Palimpsest · past editorials</div>${A.map(e=>{const ps=(e.editorial||"").split(/\n\s*\n/).map(t=>t.trim()).filter(Boolean);
    return `<details class="pal"><summary class="rrow"><span class="num">${esc(fdate(e.day))}</span><span><span class="wt">${esc(e.title||"The Palimpsest")}</span></span></summary><div class="palb">${e.title?`<h2 class="sunh">${esc(e.title)}</h2>`:""}${ps.map(t=>`<p class="sune">${esc(t)}</p>`).join("")}<p class="lab sunsig">Written by Claude, editor of The Bureau · Sunday ${esc(fdate(e.day))}</p></div></details>`}).join("")}`};
const drawSaved=()=>{const nP=(DATA.history&&DATA.history.palimpsest||[]).length;
  $("savedval").textContent=[saved.length?`${saved.length} ${saved.length===1?"file":"files"}`:"",nP?`${nP} ${nP===1?"Palimpsest":"Palimpsests"}`:""].filter(Boolean).join(" · ")||"Empty";
  $("saved").innerHTML=palArchive()+`<div class="band">Saved</div>`+(saved.length?saved.map(f=>`<div class="rrow"><span class="num">${esc(f.code)}</span><span><span class="wmeta">${hm(f.published)}<button class="sv" type="button" data-s="${esc(f.link)}" aria-pressed="true" aria-label="Remove from saved">REMOVE</button></span><a class="wt" style="text-decoration:none" href="${esc(f.link)}" target="_blank" rel="noopener">${esc(f.title)}</a></span></div>`).join(""):`<p class="none">Tap SAVE on any file in the registry to keep it here.</p>`)};
$("saved").addEventListener("click",e=>{const s=e.target.closest(".sv");if(!s)return;saved=saved.filter(x=>x.link!==s.dataset.s);store("bu-saved",saved);drawSaved();drawFiles()});

/* every section folds; remember which are open */
const folds=load("bu-folds",{});
document.querySelectorAll("details.fold[id]").forEach(d=>{if(d.id in folds)d.open=folds[d.id];
  d.addEventListener("toggle",()=>{if(d.id==="deskfold")return;folds[d.id]=d.open;store("bu-folds",folds)})});
const drawAll=()=>{drawSunday();drawDossiers();drawBlind();drawIndex();drawDesk();drawCard();drawMarg();drawVoices();drawLeads();drawFiles();drawRadar();drawSaved()};
drawAll();

/* new files bar: check for a fresh edition every few minutes while the page is open */
const known=new Set(DATA.ledger.map(f=>f.link));
const check=()=>fetch("data.json",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(j=>{if(!j||j.builtAt===DATA.builtAt)return;
  const n=j.ledger.filter(f=>!known.has(f.link)&&!muted.has(f.code)).length;
  const b=$("newbar");b.textContent=n?`↑ ${n} new ${n===1?"file":"files"}`:"↑ New edition";b.hidden=false}).catch(()=>{});
setInterval(()=>{if(!document.hidden)check()},4*60e3);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)check()});
$("newbar").onclick=()=>location.reload();

/* source index: a filing cabinet. Region drawers, country folders, and in each the outlets and voices that cover it. */
function abbr(n){return n.replace(/[^A-Za-z0-9 ]/g,"").split(" ").filter(Boolean).map(w=>w[0]).join("").slice(0,4).toUpperCase()}
function FOLDS(){return [["me","West Asia"],["sa","South Asia"],["ea","East & Southeast Asia"],["ca","Central Asia & Caucasus"],["af","Africa"],["la","Latin America"],["eu","Europe"],["ru","Russia"],["us","United States"],["gl","Global"],["tech","Tech desk"]]}
function holdingsOf(){const noFeed=(DATA.collections.find(g=>g.name==="Voices without a feed")||{items:[]}).items.filter(it=>it[3]);const box={};const put=(r,c,row)=>{((box[r]=box[r]||{})[c]=box[r][c]||[]).push(row)};
  (DATA.desks||[]).forEach(d=>put(d.shelf==="tech"?"tech":(d.region||"gl"),d.country||"Regional",{t:"src",d}));
  (DATA.voices||[]).forEach(v=>put(v.region||"gl",v.country||"Regional",{t:"voice",v}));
  noFeed.forEach(([n,c,u,r,k])=>put(r,k||"Regional",{t:"nofeed",n,c,u}));return box}
function tally(rows){const s=rows.filter(x=>x.t==="src").length,v=rows.length-s;return [s?`${s} ${s===1?"source":"sources"}`:"",v?`${v} ${v===1?"voice":"voices"}`:""].filter(Boolean).join(" · ")}
function cOrder(a,b){return (/^(Regional|Global|Pan-African)$/.test(a)-/^(Regional|Global|Pan-African)$/.test(b))||a.localeCompare(b)}
function rowHTML(x){
  if(x.t==="src"){const d=x.d,f=followed.has(d.code),m=muted.has(d.code);
    const st=d.ok?`${d.count} ${d.count===1?"file":"files"}`:"not reporting";
    return `<div class="idx src"><span class="num">${esc(d.code)}</span><button class="nmb" type="button" data-src="${esc(d.code)}"><span class="nm">${esc(d.name||d.code)}</span><span class="og lab">${esc([d.origin,d.label].filter(Boolean).join(" · "))} · <span class="${d.ok?"rep":"off"}" title="${esc(d.ok?"":d.error||"")}">${st}</span></span></button><span class="sbt"><button class="tbtn" type="button" data-sf="${esc(d.code)}" aria-pressed="${f}">${f?"Following":"Follow"}</button><button class="tbtn" type="button" data-sm="${esc(d.code)}" aria-pressed="${m}">${m?"Muted":"Mute"}</button></span></div>`}
  if(x.t==="voice"){const v=x.v;return `<a class="idx vx" href="${esc(v.home)}" target="_blank" rel="noopener"><span class="num">${esc(abbr(v.name))}</span><span class="nmb"><span class="nm">${esc(v.name)}</span><span class="og lab">Voice · ${esc(v.platform||"")} · ${esc(v.label||"")}</span></span></a>`}
  return `<a class="idx vx" href="${esc(x.u)}" target="_blank" rel="noopener"><span class="num">${esc(abbr(x.n))}</span><span class="nmb"><span class="nm">${esc(x.n)}</span><span class="og lab">Voice · ${esc(x.c)} · no feed</span></span></a>`}
function drawIndex(){
  const el=$("onfile"),open=new Set([...el.querySelectorAll("details[open]")].map(d=>d.dataset.k));
  const box=holdingsOf(),all=Object.values(box).flatMap(o=>Object.values(o).flat());
  $("ixsub").textContent=tally(all);
  el.innerHTML=FOLDS().filter(([r])=>box[r]).map(([r,name])=>{const cs=Object.keys(box[r]).sort(cOrder),rows=cs.flatMap(c=>box[r][c]);
    const srt=rows.slice().sort((x,y)=>(x.t!=="src")-(y.t!=="src")||(x.d?.name||x.v?.name||x.n||"").localeCompare(y.d?.name||y.v?.name||y.n||""));
    return `<details class="fdr" data-k="${r}"${open.has(r)?" open":""}><summary><span class="fn">${esc(name)}</span><span class="fc lab">${tally(rows)}</span></summary><div class="fbody">${srt.map(rowHTML).join("")}</div></details>`}).join("")}
$("onfile").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
  if(b.dataset.src){setDesk("d:"+b.dataset.src);$("deskfold").scrollIntoView({behavior:reduce?"auto":"smooth"});return}
  const c=b.dataset.sf||b.dataset.sm;if(!c)return;if(b.dataset.sf){followed.has(c)?followed.delete(c):(followed.add(c),muted.delete(c))}else{muted.has(c)?muted.delete(c):(muted.add(c),followed.delete(c))}
  store("bu-follow",[...followed]);store("bu-mute",[...muted]);drawAll()});
// Further reading: links without a feed, in their own drawer.
const reading=DATA.collections.filter(g=>g.name!=="Voices without a feed");
$("dir").innerHTML=`<details class="fdr" data-k="read"><summary><span class="fn">Further reading</span><span class="fc lab">${reading.reduce((a,g)=>a+g.items.length,0)} links</span></summary><div class="fbody">${
  reading.map(g=>`<details class="fdr sub"><summary><span class="fn">${esc(g.name)}</span><span class="fc lab">${g.items.length}</span></summary><div class="fbody">${g.items.map(([n,c,u])=>`<a class="idx" href="${esc(u)}" target="_blank" rel="noopener"><span class="num">${abbr(n)}</span><span class="nm">${esc(n)}</span><span class="og lab">${esc(c)}</span></a>`).join("")}</div></details>`).join("")
}</div></details>`;
$("status").innerHTML="";

/* files brought from the old page: "#bring=" holds a list made by its "Copy to the app" button. Anyone could write such a link,
   so the reader is asked first, and only web links and plain desk codes are taken. */
function readBring(){const h=location.hash;if(!h.startsWith("#bring="))return null;
  try{const bytes=Uint8Array.from(atob(h.slice(7).replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0)),d=JSON.parse(new TextDecoder().decode(bytes));
    const day=t=>{const x=new Date(t);return isNaN(x)?new Date().toISOString():x.toISOString()},codes=a=>(Array.isArray(a)?a:[]).filter(c=>typeof c==="string"&&/^[A-Z0-9]{1,12}$/.test(c)).slice(0,200);
    const files=(Array.isArray(d.s)?d.s:[]).slice(0,3000).filter(r=>Array.isArray(r)&&/^https?:\/\//i.test(r[0])&&typeof r[1]==="string"&&r[1].trim())
      .map(([link,title,code,published,at])=>({link:String(link),title:title.slice(0,500),code:codes([code])[0]||"FILE",published:day(published),at:+at||0}));
    return {files,follow:codes(d.f),mute:codes(d.m)}}catch(_){return {bad:true}}}
function drawBring(){const got=readBring(),el=$("bring");if(!got){return}
  const done=()=>{history.replaceState(null,"",location.pathname+location.search)};
  const say=(text,buttons)=>{el.innerHTML=`<span class="dn" style="flex:1 1 100%">${esc(text)}</span>${buttons}`;el.hidden=false;el.scrollIntoView({block:"center"})};
  const close=`<button class="tbtn" type="button" data-b="no">Close</button>`;
  el.onclick=e=>{const b=e.target.closest("[data-b]");if(!b)return;
    if(b.dataset.b==="no"){el.hidden=true;done();return}
    if(b.dataset.b==="see"){el.hidden=true;$("savedfold").open=true;$("savedfold").scrollIntoView({block:"start"});return}
    const here=new Set(saved.map(f=>f.link)),fresh=files.filter(f=>!here.has(f.link)&&here.add(f.link)),keep=saved;
    saved=[...saved,...fresh].sort((x,y)=>(y.at||0)-(x.at||0));store("bu-saved",saved);
    if(load("bu-saved",[]).length!==saved.length){saved=keep;say("This browser wouldn’t keep the files. Nothing was added.",close);return}
    follow.forEach(c=>{if(!muted.has(c))followed.add(c)});mute.forEach(c=>{if(!followed.has(c))muted.add(c)});
    store("bu-follow",[...followed]);store("bu-mute",[...muted]);done();drawAll();
    const old=files.length-fresh.length;
    say(files.length?(fresh.length?`${fresh.length} ${fresh.length===1?"file":"files"} added${old?`, ${old} already here`:""}.`:"They were all here already."):"Your desk choices are here.",`<button class="tbtn" type="button" data-b="see">See them</button>`)};
  if(got.bad||!(got.files.length||got.follow.length||got.mute.length)){say("That link didn’t carry any files. Try the button on the old page again.",close);return}
  const {files,follow,mute}=got,desks=follow.length+mute.length;
  say(`Bring in ${[files.length?`${files.length} saved ${files.length===1?"file":"files"}`:"",desks?"your desk choices":""].filter(Boolean).join(" and ")} from the old page?`,
    `<button class="tbtn" type="button" data-b="yes" aria-pressed="true">Bring in</button><button class="tbtn" type="button" data-b="no">Not now</button>`)}
drawBring();addEventListener("hashchange",drawBring);

/* my files */
const drawTheme=()=>[...$("theme").children].forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.th===window.__theme())));
$("theme").addEventListener("click",e=>{const b=e.target.closest("[data-th]");if(!b)return;window.__setTheme(b.dataset.th==="auto"?null:b.dataset.th);drawTheme()});drawTheme();
$("foot").textContent=`${DATA.desks.filter(d=>d.ok).length} sources reporting${DATA.edited?" · leads chosen by Claude":DATA.model?" · briefing by Claude":""} · headlines link to the publishers`;
};
(INLINE ? Promise.resolve(INLINE) : fetch("data.json", { cache: "no-store" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }))
  .then(boot)
  .catch(err => { console.error(err); document.getElementById("leads").innerHTML = '<p class="none">The latest edition could not be loaded. Try again in a moment.</p>'; });

// Installed app: keeps the last edition for reading offline (sw.js).
if("serviceWorker" in navigator)addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
