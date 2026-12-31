/* 全画面と窓を順に開いて測る(見本データだけ)。#{"set":"p1","w":360,"fs":16,"q":"","mode":"base|act","cmp":1} */
const sleep=m=>new Promise(r=>setTimeout(r,m));
const LONG=["ヴァンデンブルック まりあんぬ","長谷川 ヴィクトリア小百合","勅使河原 龍之介","小比類巻 かほる"],LSCH="県立北桜ヶ丘総合工業高校";
const HLP=W=>{const d=W.document,vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&W.getComputedStyle(e).visibility!=="hidden"};
 const A=(n,ds)=>W.App.A[n]({dataset:ds||{},closest:()=>null,classList:{contains:()=>false,toggle(){}},getBoundingClientRect:()=>({top:0,height:0})});
 const all=(s,r)=>[...(r||d).querySelectorAll(s)].filter(vis);
 const ck=async(s,i)=>{const e=all(s)[i||0];if(!e)throw new Error("ない:"+s);e.click();await sleep(350)};
 const ev=()=>W.App.ev(),R=async()=>{W.App.render();await sleep(250)};
 const demo=async t=>{W.__seed();A("sample",{type:"demo"});await sleep(500);const e=ev();e.practice.rounds=e.practice.rounds.slice(-4);e.practice.rounds.forEach(r=>r.matches=r.matches.slice(0,5));if(t)W.App.ui.tab=t;await R()};
 const tk=async()=>{W.__seed();A("sample-taikai",{});await sleep(900)};
 const kid=async(i,t)=>{await tk();await ck(".tk-open",i);if(t){W.App.ui.tab=t;await R()}};
 const long=async()=>{const e=ev();(e.players||[]).forEach((p,i)=>{if(i%2===0){p.name=LONG[i/2%4];p.kana="";}if(i%3===0)p.school=LSCH});(e.pairs||[]).forEach(p=>{});await R()};
 const share=async c=>{W.Share.open(c);await sleep(1300)};
 return{sleep,W,d,A,all,ck,ev,R,demo,tk,kid,long,share,vis}};
/* 画面の一覧 */
const SETS={
 home:{q:"",s:{"ホーム(ログイン中)":"","ホーム(未ログイン)":["guest=1",""],"ホーム(はじめて)":["guest=1&welcome=1",""],"ログイン":["login=1",""],"マイ選手(0人)":"A('roster-open');await sleep(400)","選手用コードの入力":"A('join-code');await sleep(400)","顧問・コーチ用コードの入力":"A('coach-join-open');await sleep(400)","新規大会":"await ck('.make-card',1)","新規練習試合":"await ck('.make-card',0)"}},
 prac:{s:{"練習・選手90人":"await demo('players')","練習・対戦":"await demo('rounds')","練習・成績":"await demo('pstats')","練習・選手 長い名前":"await demo('players');await long()","練習・対戦 長い名前":"await demo('rounds');await long()","練習・成績 長い名前":"await demo('pstats');await long()","練習・対戦 0回転":"await demo('rounds');ev().practice.rounds=[];await R()","練習・選手0人":"await demo('players');const e=ev();e.practice.rounds=[];e.players=[];e.pairs=[];await R()","練習・成績0試合":"await demo('pstats');ev().practice.rounds=[];await R()","練習・試合1つ":"await demo('rounds');const e=ev();e.practice.rounds=e.practice.rounds.slice(0,1);e.practice.rounds[0].matches=e.practice.rounds[0].matches.slice(0,1);await R()"}},
 taik:{s:{"大会":"await tk()","大会 長い名前":"await tk();const c=W.App.ui;await ck('.tk-open',0);await long();A('open-taikai',{id:ev().taikai.id});await sleep(300)","T・選手":"await kid(0,'players')","T・トーナメント":"await kid(0,'bracket')","T・トーナメント 長い名前":"await kid(0,'bracket');await long()","L・ペア":"await kid(1,'players')","L・リーグ分け":"await kid(1,'leagues')","L・試合":"await kid(1,'matches')","L・試合 長い名前":"await kid(1,'matches');await long()","L・順位":"await kid(1,'overview')","L・順位 長い名前":"await kid(1,'overview');await long()","L・全員同じ成績":"await kid(1,'overview');const e=ev();const l=e.leagues[0];Object.keys(e.results).forEach(k=>delete e.results[k]);await R()","団体・チーム":"await kid(2,'players')","団体・試合":"await kid(2,'bracket')"}},
 play:{s:{"選手・対戦":"await share('12743877')","選手・結果の表":"await share('12743877');await ck('.sh-views button',1)","選手・勝率":"await share('12743877');await ck('.sh-views button',2)","選手・勝率グラフ":"await share('12743877');await ck('.sh-views button',3)","選手・点数入力":"await share('12743877');await ck('.pmatch .pm-mid',4)","選手・大会":"await share('55554444')","選手・大会2":"await share('55554444');await ck('.tk-tabs .tab',1)","選手・大会3":"await share('55554444');await ck('.tk-tabs .tab',2)","選手・大会4":"await share('55554444');await ck('.tk-tabs .tab',3)"}}};
const SKIP=/^(home|theme|logout|go-login|sample|sample-taikai|print|undo)|csv|xl|print|-yes$|^tab$|copy|open-event|dl|line-/;
function AUDIT(W,opt){const d=W.document,vw=W.innerWidth,vh=W.innerHeight,out=new Map(),cs=e=>W.getComputedStyle(e);
 const nm=e=>e.tagName.toLowerCase()+(typeof e.className==="string"&&e.className?"."+e.className.trim().split(/\s+/)[0]:"")+(e.dataset&&e.dataset.action?"["+e.dataset.action+"]":"");
 const T=e=>(e.innerText||e.value||e.placeholder||e.getAttribute("aria-label")||"").replace(/\s+/g," ").trim().slice(0,22);
 const add=(k,e,x)=>{const key=k+"|"+nm(e);const o=out.get(key)||{n:0,x};o.n++;out.set(key,o)};
 const over=d.scrollingElement.scrollWidth-vw;if(over>1)out.set("横はみ出し|page",{n:1,x:over+"px"});
 const root=opt&&opt.root||d.body;let mid=0;
 const scr=e=>{for(let p=e.parentElement;p&&p!==d.body;p=p.parentElement)if(/auto|scroll|hidden|clip/.test(cs(p).overflowX))return 1;return 0};
 for(const e of root.querySelectorAll("*")){if(e.closest("svg")||e.closest(".bg-glow,.bg-ring,.lockup,.acct,.tk-toc-l,[hidden],#print-area,#toast,.sr-only,option"))continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;const c=cs(e);if(c.visibility==="hidden"||c.opacity==="0")continue;
  if((r.right>vw+1||r.left<-1)&&!scr(e))add("外に出る",e,Math.round(r.right-vw)+"px "+T(e));
  if(/hidden|clip/.test(c.overflowX)&&e.scrollWidth>e.clientWidth+1&&T(e)&&!/SELECT|INPUT|TEXTAREA/.test(e.tagName)&&e.clientWidth>0&&!e.matches(".sh-page,body,main,.hero"))add("字が切れる",e,e.scrollWidth+">"+e.clientWidth+" "+T(e));
  if(e.tagName==="INPUT"&&/^(text|search|tel|date|number)$/.test(e.type)){const cv=(W.__cv=W.__cv||d.createElement("canvas").getContext("2d"));cv.font=c.fontWeight+" "+c.fontSize+" "+c.fontFamily;const t=e.value||e.placeholder;const m=cv.measureText(t).width+(parseFloat(c.letterSpacing)||0)*t.length,a=e.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight);if(t&&e.type!=="date"&&m>a+2)add("欄の字が切れる",e,Math.round(m)+">"+Math.round(a)+" "+t)}
  if(e.matches("button,a[href],select,summary,input:not([type=hidden]),label.check,label.rd")&&!e.matches("label input")){const h=Math.min(r.height,r.width);if(h<30)add("押す所30px未満",e,Math.round(r.width)+"x"+Math.round(r.height)+" "+T(e));else if(h<44)mid++}
  const tn=[...e.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim());if(tn.length===1&&tn[0].textContent.trim().length<=40){const g=d.createRange(),s=tn[0].textContent;const ls=[];let lt=null;for(let i=0;i<s.length;i++){if(!s[i].trim())continue;g.setStart(tn[0],i);g.setEnd(tn[0],i+1);const q=g.getClientRects()[0];if(!q)continue;if(lt==null||q.top-lt>q.height*.6)ls.push("");ls[ls.length-1]+=s[i];lt=q.top}
   if(ls.length>1){const L=ls[ls.length-1].length,n=ls.join("").length,btn=!!e.closest("button,th,.chip,label,h1,h2,h3,.tab,summary");if(L<=1||(btn&&(n<=8||L<=2))||ls.some(x=>x.length===1))add("半端な折り返し",e,ls.join("｜").slice(0,40))}}}
 const fx=[...d.querySelectorAll("body *")].filter(e=>/fixed|sticky/.test(cs(e).position)&&e.getBoundingClientRect().height>0&&!e.closest(".p-scroll,.modal-bg"));
 return{out,mid,err:(W.__errs||[]).slice(0,2),fx}}
async function stick(W){const d=W.document;W.scrollTo(0,Math.max(0,d.scrollingElement.scrollHeight/2));await sleep(150);const vh=W.innerHeight,vw=W.innerWidth;let cover=0;for(let y=2;y<vh;y+=6){const e=d.elementFromPoint(vw/2,y);if(e){for(let p=e;p&&p!==d.body;p=p.parentElement)if(/fixed|sticky/.test(W.getComputedStyle(p).position)&&!p.matches(".modal-bg,th,td")){cover++;break}}}
 W.scrollTo(0,1e7);await sleep(150);const bs=[...d.querySelectorAll("button,a[href]")].filter(e=>{const r=e.getBoundingClientRect();return r.height>0&&r.top>vh*.5&&r.bottom<=vh+2&&W.getComputedStyle(e).position!=="fixed"&&!e.closest(".p-bnav,.modal-bg,.chat-fab,.p-scroll")});let hid=[];for(const b of bs){const r=b.getBoundingClientRect(),t=d.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(t&&t!==b&&!b.contains(t)&&!t.contains(b))hid.push((b.innerText||"").slice(0,12))}
 return{pc:Math.round(cover*6/vh*100),hid}}
async function open(f,q,w,h,fs,js){const fr=document.createElement("iframe");fr.style.cssText=`width:${w}px;height:${h}px;border:0;position:absolute;left:0;top:0;background:#fff`;fr.src=f+".html?"+(q||"");document.getElementById("w").appendChild(fr);await new Promise(r=>fr.onload=r);const W=fr.contentWindow;for(let i=0;i<60&&!(W.App&&W.App.render);i++)await sleep(80);await sleep(350);const H=HLP(W);let er="";
 if(fs&&fs!==16){W.document.documentElement.style.fontSize=fs+"px"}
 try{await new (Object.getPrototypeOf(async()=>{}).constructor)(...Object.keys(H),js||"")(...Object.values(H))}catch(e){er="ERR "+e.message}
 await sleep(200);return{fr,W,H,er}}
const fmt=(m,ex)=>[...m].filter(([k])=>!ex||!ex.has(k)).map(([k,v])=>k+(v.n>1?" x"+v.n:"")+" 〔"+v.x+"〕");
(async()=>{await sleep(4000);const P=JSON.parse(decodeURIComponent(location.hash.slice(1))),o=document.getElementById("o"),w=P.w||360,h=P.h||740,lines=[];const S=SETS[P.set];let names=Object.keys(S.s);if(P.part)names=names.filter((_,i)=>i%P.part[1]===P.part[0]);if(P.only)names=names.filter(n=>P.only.some(x=>n.includes(x)));
 const jobs=[];const run=async(list,n)=>{const q=list.slice();await Promise.all(Array.from({length:n},async()=>{while(q.length)await q.shift()()}))};
 const get=n=>{const v=S.s[n];return Array.isArray(v)?v:["",v]};const res={};
 for(const n of names)for(const f of(P.cmp===0?["a"]:["b","a"]))jobs.push(async()=>{const[q,js]=get(n);const x=await open(f,q+(P.dark?"&dark=1":""),w,h,P.fs,js);const a=AUDIT(x.W);const st=await stick(x.W);res[f+n]={a,st,er:x.er};
   if(P.mode==="act"&&f==="a"&&!x.er){x.W.scrollTo(0,0);const seen=new Map();for(const b of x.H.all("[data-action],[data-sh]")){const k=b.dataset.action||b.dataset.sh;if(SKIP.test(k)||seen.has(k)||b.disabled||/INPUT|SELECT/.test(b.tagName))continue;seen.set(k,1)}res["k"+n]=[...seen.keys()]}
   x.fr.remove()});
 await run(jobs,P.n||5);
 if(P.mode==="act"){const j2=[];for(const n of names)for(const k of res["k"+n]||[])j2.push(async()=>{const[q,js]=get(n);const x=await open("a",q,w,h,P.fs,js);const before=x.W.document.getElementById("app").innerText;const b=x.H.all(`[data-action="${k}"],[data-sh="${k}"]`)[0];if(b){b.click();await sleep(450)}const m=x.W.document.querySelector(".modal-bg,.share-full,.acct-pop,.bell-pop"),ch=before!==x.W.document.getElementById("app").innerText;const a=AUDIT(x.W,m?{root:m}:null);const news=fmt(a.out,res["a"+n].a.out);(res["r"+n]=res["r"+n]||[]).push(k+(m?"〈窓〉":ch?"〈変〉":"〈—〉")+(a.err.length?" ★エラー "+a.err:"")+(news.length?" : "+news.slice(0,6).join(" ／ "):" ok"));x.fr.remove()});await run(j2,P.n||6)}
 for(const n of names){const A=res["a"+n],B=res["b"+n];lines.push("■"+n+(A.er?" "+A.er:"")+" 固定"+(B?B.st.pc+"→":"")+A.st.pc+"%"+(A.st.hid.length?" 下に隠れる:"+A.st.hid:"")+" 30〜43px"+(B?B.a.mid+"→":"")+A.a.mid+(A.a.err.length?" ★"+A.a.err:""));
  if(P.mode!=="act"){const nw=B?fmt(A.a.out,B.a.out):[];const still=fmt(new Map([...A.a.out].filter(([k])=>!B||B.a.out.has(k))));if(nw.length)lines.push("  新しく: "+nw.join(" ／ "));if(still.length)lines.push("  残り: "+still.join(" ／ "));if(B)lines.push("  直った: "+fmt(B.a.out,A.a.out).length+"種類")}
  else{const r=res["r"+n]||[],ok=r.filter(x=>x.endsWith(" ok")),ng=r.filter(x=>!x.endsWith(" ok"));lines.push("  ok("+ok.length+"): "+ok.map(x=>x.replace(" ok","")).join(" "));ng.forEach(x=>lines.push("  ▲"+x))}}
 o.textContent=lines.join("\n");document.getElementById("w").remove();window.__out=lines.join("\n");document.title="done"})().catch(e=>{document.getElementById("o").textContent="FAIL "+e.stack;document.title="done"});
