/* 確認用ページを並べて動かす(偽のデータだけ)。# のうしろに [{f,w,h,z,y,q,js}] の JSON */
const sleep=(m)=>new Promise(r=>setTimeout(r,m));
addEventListener("hashchange",()=>location.reload());
const HELP=(W)=>{const d=W.document;const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&W.getComputedStyle(e).visibility!=="hidden"};
const H={sleep,W,d,$:s=>d.querySelector(s),$$:s=>[...d.querySelectorAll(s)],vis,
 A:(n,ds)=>W.App.A[n]({dataset:ds||{},closest:()=>null,classList:{contains:()=>false,toggle(){}},getBoundingClientRect:()=>({top:0,height:0})}),
 async ck(s,i){let e=typeof s==="string"?null:s;if(!e){try{e=[...d.querySelectorAll(s)].filter(vis)[i||0]}catch(x){}}if(!e&&typeof s==="string")e=[...d.querySelectorAll("button,a,summary,label,[data-action]")].filter(x=>vis(x)&&x.textContent.replace(/\s+/g," ").trim().includes(s))[i||0];if(!e)throw new Error("ない: "+s);e.click();await sleep(350);return e},
 to(s,off,i){const e=typeof s==="string"?[...d.querySelectorAll(s)].filter(vis)[i||0]:s;if(!e)throw new Error("ない: "+s);const y=e.getBoundingClientRect().top+W.scrollY-(off==null?60:off);W.scrollTo(0,y);return e},
 async typ(s,v,i){const e=typeof s==="string"?[...d.querySelectorAll(s)].filter(vis)[i||0]:s;if(!e)throw new Error("ない: "+s);e.focus();const P=e.tagName==="TEXTAREA"?W.HTMLTextAreaElement:e.tagName==="SELECT"?W.HTMLSelectElement:W.HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,"value").set.call(e,v);e.dispatchEvent(new W.Event("input",{bubbles:true}));e.dispatchEvent(new W.Event("change",{bubbles:true}));await sleep(80)},
 async demo(tab){W.__seed();H.A("sample",{type:"demo"});await sleep(700);if(tab){H.A("tab",{tab});await sleep(500)}},
 async taikai(){W.__seed();H.A("sample-taikai",{});await sleep(1200)},
 async share(c){W.Share.open(c);await sleep(1500)},
 audit:(root)=>AUD(W,root),aud:()=>AUD(W).split('\n').filter(l=>/^幅|はみ出し|字切れ|ボタン・見出し|次の行|短い字/.test(l)).map(l=>l.slice(0,190)).join('\n')};return H};
function AUD(W,root){const d=W.document,vw=W.innerWidth,out={};const add=(k,e,x)=>{const n=e.tagName.toLowerCase()+(e.className&&typeof e.className==="string"?"."+e.className.trim().split(/\s+/).slice(0,3).join("."):"")+(e.dataset&&e.dataset.action?"["+e.dataset.action+"]":"");const key=k+" "+n;(out[key]=out[key]||{n:0,x:[]}).n++;if(out[key].x.length<2)out[key].x.push(x)};
 const sw=d.scrollingElement.scrollWidth;const T=e=>e.textContent.replace(/\s+/g," ").trim().slice(0,26);
 const scr=(e)=>{for(let p=e.parentElement;p&&p!==d.body;p=p.parentElement){const o=W.getComputedStyle(p).overflowX;if(/auto|scroll|hidden|clip/.test(o))return p}return null};
 for(const e of (root||d.body).querySelectorAll("*")){if(e.closest("svg")&&e.tagName!=="svg")continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;const cs=W.getComputedStyle(e);if(cs.visibility==="hidden"||cs.opacity==="0"||e.classList.contains("sr-only")||e.closest(".sr-only,[hidden],#print-area,#toast"))continue;
  const txt=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
  if((r.right>vw+1||r.left<-1)&&!scr(e)&&cs.position!=="fixed")add("はみ出し",e,Math.round(r.left)+"〜"+Math.round(r.right)+" "+T(e));
  if(/hidden|clip/.test(cs.overflowX)&&e.scrollWidth>e.clientWidth+1&&e.clientWidth>0&&T(e))add("切れ",e,e.scrollWidth+"/"+e.clientWidth+" "+T(e));
  if(/auto|scroll/.test(cs.overflowX)&&e.scrollWidth>e.clientWidth+1&&!["TEXTAREA"].includes(e.tagName))add("横ずらし",e,e.scrollWidth+"/"+e.clientWidth+" "+T(e));
  if(e.tagName==="INPUT"&&/text|search|tel|number|date|/.test(e.type)&&e.scrollWidth>e.clientWidth+1&&e.clientWidth>20&&e.value)add("欄の字切れ",e,e.scrollWidth+"/"+e.clientWidth+" "+e.value);
  if(e.tagName==="INPUT"&&e.placeholder&&!e.value&&e.clientWidth>30&&!/checkbox|radio|file/.test(e.type)){const c=(W.__cv=W.__cv||d.createElement("canvas").getContext("2d"));c.font=cs.fontSize+" "+cs.fontFamily;const m=c.measureText(e.placeholder).width,a=e.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);if(m>a+2)add("見本の字切れ",e,Math.round(m)+"/"+Math.round(a)+" "+e.placeholder)}
  if(e.tagName==="SELECT"){const c=(W.__cv=W.__cv||d.createElement("canvas").getContext("2d"));c.font=cs.fontSize+" "+cs.fontFamily;const t=(e.selectedOptions[0]||{}).textContent||"";const m=c.measureText(t).width,a=e.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);if(m>a+3)add("選ぶ欄の字切れ",e,Math.round(m)+"/"+Math.round(a)+" "+t)}
  if(txt){const fs=parseFloat(cs.fontSize);if(fs<10.5)add("字小"+fs.toFixed(1),e,T(e));
   const g=d.createRange();const ls=[];for(const n of e.childNodes)if(n.nodeType===3&&n.textContent.trim()){const s=n.textContent;let last=null;for(let i=0;i<s.length;i++){if(!s[i].trim())continue;g.setStart(n,i);g.setEnd(n,i+1);const q=g.getClientRects()[0];if(!q)continue;if(last&&Math.abs(q.top-last.top)>q.height*.6){ls.push({t:"",top:q.top})}else if(!ls.length)ls.push({t:"",top:q.top});ls[ls.length-1].t+=s[i];last=q}}
   if(ls.length>1){const L=ls[ls.length-1].t.length,all=ls.reduce((a,x)=>a+x.t.length,0);if(/BUTTON|A|SUMMARY/.test(e.tagName)||e.closest("button,th,.chip")||cs.display.includes("inline-flex"))add("ボタン・見出し"+ls.length+"行",e,ls.map(x=>x.t).join("｜").slice(0,50));else if(L<=2&&all<60)add("1〜2字だけ次の行",e,ls.map(x=>x.t).join("｜").slice(0,60));else if(all<=14)add("短い字が"+ls.length+"行",e,ls.map(x=>x.t).join("｜").slice(0,60))}
   if(all0(e)>=70)add("長い説明",e,all0(e)+"字 "+e.textContent.replace(/\s+/g," ").trim().slice(0,140))}
  if((e.tagName==="BUTTON"||e.tagName==="A"||e.tagName==="SELECT"||e.tagName==="SUMMARY"||(e.tagName==="INPUT"&&!/hidden/.test(e.type)))&&(r.height<32||r.width<28)&&cs.pointerEvents!=="none")add("小さいボタン",e,Math.round(r.width)+"x"+Math.round(r.height)+" "+(T(e)||e.getAttribute("aria-label")||""));
 }
 // 重なり: 字を持つ要素どうし
 const tx=[...(root||d.body).querySelectorAll("*")].filter(e=>!e.closest("svg,[hidden],#print-area,#toast,.sr-only")&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())).slice(0,2500).map(e=>{const g=d.createRange();g.selectNodeContents(e);const r=g.getBoundingClientRect();return{e,r}}).filter(x=>x.r.width&&x.r.height&&W.getComputedStyle(x.e).visibility!=="hidden"&&!fixed(x.e));
 function fixed(e){for(let p=e;p&&p!==d.body;p=p.parentElement){const s=W.getComputedStyle(p).position;if(s==="fixed"||s==="sticky")return true}return false}
 tx.sort((a,b)=>a.r.top-b.r.top);for(let i=0;i<tx.length;i++)for(let j=i+1;j<tx.length&&tx[j].r.top<tx[i].r.bottom;j++){const a=tx[i],b=tx[j];if(a.e.contains(b.e)||b.e.contains(a.e))continue;const ox=Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left),oy=Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top);if(ox>3&&oy>4)add("字の重なり",b.e,T(a.e)+" × "+T(b.e)+" ("+Math.round(ox)+"x"+Math.round(oy)+")")}
 function all0(e){return e.children.length>6?0:e.textContent.replace(/\s+/g," ").trim().length}
 return "幅"+vw+(sw>vw+1?" ★ページが横に"+(sw-vw)+"px はみ出す":"")+" 高さ"+d.scrollingElement.scrollHeight+(W.__errs.length?" エラー:"+W.__errs.slice(0,3).join("/"):"")+"\n"+Object.entries(out).sort().map(([k,v])=>k+" x"+v.n+": "+v.x.join(" / ")).join("\n")}
(async()=>{const o=document.getElementById("o"),w=document.getElementById("w"),ok=document.getElementById("ok");let P;try{P=location.hash.startsWith("#s=")?sceneList(location.hash):JSON.parse(decodeURIComponent(location.hash.slice(1)))}catch(e){o.hidden=false;o.textContent="hash? "+e;ok.textContent="done";return}
 const F=async()=>{};let text="";await sleep(2500);
 await Promise.all(P.map(async(p)=>{const z=p.z||1,W0=p.w||390,H0=p.h||Math.floor(980/z);const box=document.createElement("div");box.className="p";box.style.cssText=`width:${W0*z}px;height:${H0*z}px`+(p.txt?";position:absolute;left:-5000px":"");const f=document.createElement("iframe");f.style.cssText=`width:${W0}px;height:${p.fh||H0}px;transform:translateY(${-(p.y||0)*z}px) scale(${z})`;f.src=(p.f||"b")+".html?"+(p.q||"");box.appendChild(f);w.appendChild(box);p.box=box;
  await new Promise(r=>f.onload=r);const W=f.contentWindow;for(let i=0;i<40&&!(W.App&&W.App.ui&&W.App.render);i++)await sleep(100);await sleep(700);const h=HELP(W);
  try{const fn=new (Object.getPrototypeOf(F).constructor)(...Object.keys(h),p.js||"");const r=await fn(...Object.values(h));if(r!=null)p.r=typeof r==="string"?r:JSON.stringify(r,null,1)}catch(e){p.r="ERR "+e.message}
  await sleep(300)}));
 for(const p of P)if(p.r!=null)text+="### "+(p.n||p.js||"").slice(0,60)+" "+(p.f||"b")+" "+(p.w||390)+"\n"+p.r+"\n\n";
 if(text){o.hidden=false;o.textContent=text;if(P.every(p=>p.txt))w.remove()}
 ok.textContent="done"})();
