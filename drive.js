// 確認用: 架空の名簿で画面を開く(?n=人数&show=bracket|players&time=1)
(async()=>{const P=new URLSearchParams(location.search),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const FAM=["佐藤","鈴木","高橋","伊藤","渡辺","山本","中村","小林","加藤","吉田","山田","佐々木","斎藤","松本","井上","木村","林","清水","池田","橋本","石川","前田","藤田","岡田"],GIV=["大翔","蓮","悠真","陽太","湊","樹","颯","蒼","陸","海斗","律","奏太","健","翼","拓海","優斗","新","朝陽","智也","駿","涼","修","晴","誠"];
const SCH=["桜ヶ丘","青葉台","若葉","緑ヶ丘","白樺","朝日ヶ丘","若松","千歳","星見","風の森","夕凪","花園"],SFX=["高","東高","西高","南高","北高","第二高"];
window.NICO_FAKE={FAM,GIV,SCH,SFX};
window.mkBig=(n)=>{const C=Core,tid="T"+n,base=x=>Object.assign({id:"E"+Math.random().toString(36).slice(2,8),date:C.today(),taikai:{id:tid,name:"見本 大きい大会",venue:"中央総合体育館"},createdAt:Date.now()},x);
 const sh=C.blankEvent(base({mode:"league",type:"singles",name:"見本 大きい大会",tkShell:true,cat:""}));
 const e=C.blankEvent(base({mode:"tournament",type:"singles",name:"見本 男子シングルス",cat:"男子シングルス",catOrder:1,games:3,points:15}));
 const S=Math.max(4,Math.ceil(n/8));
 for(let i=0;i<n;i++){const s=i%S;e.players.push({id:"p"+i,name:FAM[i%24]+" "+GIV[(i*7+Math.floor(i/24)*5)%24],kana:"",school:SCH[s%12]+SFX[Math.floor(s/12)%6],level:1+(i*7)%5,pref:["山形県","宮城県","秋田県"][s%3],block:"",grade:4})}
 for(let i=0;i<8&&i<n/4;i++)e.seeds["p"+i*3]=i+1;
 [sh,e].forEach(x=>{App.events()[x.id]=x;App.Store.save(x)});return e};
window.openBig=(e,tab)=>{App.setCurrent(e.id);Object.assign(App.ui,{view:"event",tab:tab||"bracket"});App.render()};
window.timeBig=async(n)=>{const e=mkBig(n);openBig(e,"bracket");await sleep(300);const b=document.querySelector('[data-action="build"]');const t=performance.now();b.click();const t1=performance.now();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const t2=performance.now();const t3=performance.now();const c=JSON.parse(JSON.stringify(e));App.makeBracket(c);const calc=performance.now()-t3;return {n,calc:Math.round(calc),click:Math.round(t1-t),paint:Math.round(t2-t)}};
await sleep(900);
if(P.get("time")){const o=document.createElement("pre");o.id="out";o.style.cssText="position:fixed;left:0;right:0;bottom:0;z-index:999999;background:#fff;color:#000;padding:10px;font-size:15px;max-height:60vh;overflow:auto";document.body.append(o);for(const n of P.get("time").split(",")){o.textContent+=JSON.stringify(await timeBig(+n))+"\n";await sleep(200)}o.textContent+="DONE"}
else if(P.get("n")){const e=mkBig(+P.get("n"));App.makeBracket(e);openBig(e,P.get("show")||"bracket");window.E=e}
if(window.moreDrive)window.moreDrive(P)})();
;(async()=>{const P=new URLSearchParams(location.search);if(!P.get("y"))return;for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,150));const w=document.querySelector(".bracket-wrap");if(w&&window.E){const c=w.closest(".card");window.scrollTo(0,c.getBoundingClientRect().top+scrollY-(document.querySelector("nav.nav")||{offsetHeight:0}).offsetHeight-10);await new Promise(r=>setTimeout(r,400));return}}})();
;window.mkTeam=(fmt,sub,full)=>{const C=Core,{FAM,GIV}=NICO_FAKE,tid="TM",base=x=>Object.assign({id:"E"+Math.random().toString(36).slice(2,8),date:"2027-01-10",taikai:{id:tid,name:"見本 冬季学校対抗戦",venue:"中央総合体育館"},createdAt:Date.now()},x);
 const sh=C.blankEvent(base({mode:"league",type:"singles",name:"見本 冬季学校対抗戦",tkShell:true,cat:""}));
 const e=C.blankEvent(base({mode:"tournament",type:"team",name:"男子団体",cat:"男子団体",catOrder:1,games:3,points:15,teamFmt:fmt||"2d3s",subGames:sub||3,teamOrd:2}));
 ["桜ヶ丘高","青葉台高","若葉高","緑ヶ丘高","白樺高","朝日ヶ丘高","若松高","千歳高"].forEach((s,i)=>{for(let k=0;k<7;k++)e.players.push({id:`t${i}_${k}`,name:FAM[(i*7+k)%24]+" "+GIV[(i*5+k*3)%24],kana:"",school:s,level:4,grade:4})});
 C.buildBracket(e,3);const ms=C.bracketMatches(C.bracketState(e)).filter(n=>n.a!=="?"&&n.b!=="?"),em=C.entryMap(e);
 const order=(n)=>[n.a,n.b].forEach((t,sd)=>{const m=em[t].members;C.teamOrder(e).forEach((k,i)=>C.tieSetPlayers(e,n.a,n.b,i,sd,k[0]==="D"?(k==="D1"?[m[0],m[1]]:[m[2],m[3]]):[k==="S1"?m[4]:k==="S2"?m[0]:m[2]]))});
 if(full){const n=ms[0];order(n);const R=[[[15,11],[15,9]],[[12,15],[15,13],[11,15]],[[15,7],[16,14]],[[15,12],[13,15],[15,10]]];R.forEach((g,i)=>g.forEach((x,gi)=>{C.tieSetScore(e,n.a,n.b,i,gi,0,x[0]);C.tieSetScore(e,n.a,n.b,i,gi,1,x[1])}));C.tieSyncAny(e,n.a,n.b);e.ct={["b:"+n.mid]:"3"};order(ms[1])}
 [sh,e].forEach(x=>{App.events()[x.id]=x;App.Store.save(x)});return e};
window.showPaper=(html)=>{let out="";for(const sh of document.styleSheets){let r;try{r=sh.cssRules}catch(x){continue}for(const q of r)if(q.media&&/print/.test(q.media.mediaText))for(const x of q.cssRules)if(!(x instanceof CSSPageRule))out+=x.cssText+"\n"}
 const st=document.createElement("style");st.textContent=out+"\nhtml,body{background:#8a8a8a!important}body>*:not(#print-area){display:none!important}#print-area{display:flex!important;flex-wrap:wrap;gap:10px;padding:10px;background:#8a8a8a!important}.ss-wrap{display:flex;gap:12px;flex-wrap:wrap}.ss-page{outline:9mm solid #fff;margin:9mm;background:#fff}";document.head.append(st);document.body.classList.add("has-print","print-ss");document.getElementById("print-area").innerHTML=html};
(async()=>{const P=new URLSearchParams(location.search);if(!P.get("paper")&&!P.get("team"))return;await new Promise(r=>setTimeout(r,1100));const k=(P.get("paper")||P.get("team")).split(",");const e=mkTeam(k[0],+k[1]||3,true);App.setCurrent(e.id);Object.assign(App.ui,{view:"event",tab:"bracket"});App.render();
 if(P.get("paper")){const all=Core.bracketMatches(Core.bracketState(e)).filter(n=>n.a!=="?"&&n.b!=="?").map(n=>"b:"+n.mid);showPaper('<div class="ss-wrap">'+(k[2]||"0,1").split("-").map(i=>App.tieSheetsHTML(e,all[+i])).join("")+"</div>");document.title=[...document.querySelectorAll(".ss-page")].map(p=>{const k=p.lastElementChild.getBoundingClientRect(),q=p.getBoundingClientRect();return Math.round((q.bottom-k.bottom)*25.4/96*10)/10+"mm/"+p.scrollHeight+"/"+p.clientHeight+"/"+[...p.querySelectorAll("b,span,th")].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.textContent).join("|")}).join("  ")}
 else{const w=document.querySelector(".bm-cards");if(w)scrollTo(0,w.closest(".card").getBoundingClientRect().top+scrollY-70)}})();
;(async()=>{const P=new URLSearchParams(location.search);if(!P.get("plan"))return;const z=ms=>new Promise(r=>setTimeout(r,ms));await z(1100);const C=Core,{FAM,GIV}=NICO_FAKE,SC=["桜ヶ丘高","青葉台高","若葉高","緑ヶ丘高","白樺高","朝日ヶ丘高","若松高","千歳高"];
 Object.values(App.events()).filter(x=>x.taikai&&x.taikai.id==="TP").forEach(x=>delete App.events()[x.id]);
 const base=x=>C.blankEvent(Object.assign({date:"2027-01-10",taikai:{id:"TP",name:"見本 新人戦",venue:"中央総合体育館"},createdAt:Date.now()},x));
 const sh=base({id:"PSH",mode:"league",type:"singles",name:"見本 新人戦",tkShell:true,plan:{start:"09:00",courts:4,matchMin:20,teamMin:60,lunch:"",lunchMin:45}});App.events().PSH=sh;
 [["男子シングルス",16],["女子シングルス",12]].forEach(([c,n],g)=>{const e=base({id:"P"+g,mode:"tournament",type:"singles",name:c,cat:c,catOrder:g+1,games:3,points:15});for(let i=0;i<n;i++)e.players.push({id:`q${g}_${i}`,name:FAM[(i*5+g*11)%24]+" "+GIV[(i*7+g*3)%24],kana:"",school:SC[i%8],level:3,grade:4});C.buildBracket(e,3);App.events()[e.id]=e});
 Object.assign(App.ui,{view:"taikai",taikaiId:"TP",tkPlanOpen:true});App.render();await z(300);
 const st=P.get("plan").split(",");
 const btn=()=>{const d=document.querySelector("details[data-plan]");return [...(d?d.querySelectorAll(".pl-pen"):[])]};
 {const b=document.querySelector('[data-action="tk-sec"][data-sec="plan"]');if(b&&innerWidth>799){b.click();await z(400)}}
 if(st[0]>=1){btn()[+st[1]||5].click();await z(300)}
 if(st[0]>=2){document.querySelector("#pl-t").value=st[2];document.querySelector("#pl-c").value=st[3];document.querySelector('[data-action="plan-move"]').click();await z(300)}
 if(st[0]>=3){btn()[+st[1]||5].click();await z(300)}
 const t=document.querySelector(st[4]||".plan-t");scrollTo(0,t.getBoundingClientRect().top+scrollY-(+st[5]||120));await z(200);const w=document.documentElement;document.title=btn().length+"/"+(w.scrollWidth-w.clientWidth)+"/"+[...document.querySelectorAll(".plan-t")].map(x=>x.scrollWidth-x.parentElement.clientWidth)})();
;window.mkFrame=(done,type)=>{const C=Core,{FAM,GIV}=NICO_FAKE,SC=["桜ヶ丘高","青葉台高","若葉高","緑ヶ丘高","白樺高"];Object.values(App.events()).filter(x=>x.taikai&&x.taikai.id==="TF").forEach(x=>delete App.events()[x.id]);
 const base=x=>C.blankEvent(Object.assign({date:C.today(),taikai:{id:"TF",name:"見本 冬のリーグ大会",venue:"中央総合体育館"},createdAt:Date.now()},x));
 App.events().FSH=base({id:"FSH",mode:"league",type:"singles",name:"見本 冬のリーグ大会",tkShell:true,plan:{start:"09:00",courts:4,matchMin:20,teamMin:60,lunch:"",lunchMin:45}});
 const e=base({id:"FL",mode:"league",type:"singles",name:"男子シングルス",cat:"男子シングルス",catOrder:1,games:1,points:21});for(let i=0;i<12;i++)e.players.push({id:"f"+i,name:FAM[(i*5)%24]+" "+GIV[(i*7)%24],kana:"",school:SC[i%5],level:3,grade:4});
 e.leagues=[0,1,2,3].map(g=>({id:"g"+g,ids:e.players.filter((_,i)=>i%4===g).map(p=>p.id)}));App.events().FL=e;App.setCurrent("FL");Object.assign(App.ui,{view:"event",tab:"overview",taikaiId:"TF",finTop:2,finAsk:null});
 {const dn=Date.now;Date.now=()=>1234567;App.A["make-finals"]();Date.now=dn}const f=Object.values(App.events()).find(x=>x.fromLeague==="FL");
 for(let li=0;li<done;li++){const ids=e.leagues[li].ids;ids.forEach((a,i)=>ids.slice(i+1).forEach((b,j)=>C.setScore?0:0));ids.forEach((a,i)=>ids.slice(i+1).forEach(b=>C.setWin(e,a,b,a)))}
 return f};
(async()=>{const P=new URLSearchParams(location.search);if(!P.get("frame"))return;const z=ms=>new Promise(r=>setTimeout(r,ms));await z(1100);const [d,what]=P.get("frame").split(",");const f=mkFrame(+d);
 let t;if(what==="plan"){Object.assign(App.ui,{view:"taikai",taikaiId:"TF",tkPlanOpen:true});App.render();await z(300);const b=document.querySelector('[data-action="tk-sec"][data-sec="plan"]');if(b&&innerWidth>799){b.click();await z(400)}const r=[...document.querySelectorAll(".plan-t tbody tr")].find(x=>/決勝T/.test(x.textContent));t=r}
 else if(what==="make"){App.setCurrent("FL");delete App.events()[f.id];Object.assign(App.ui,{view:"event",tab:"overview",finAsk:P.get("ask")?false:null});App.render();await z(300);t=document.querySelector('[data-action="make-finals"]').closest("section")}
 else{App.setCurrent(f.id);Object.assign(App.ui,{view:"event",tab:"bracket"});App.render();await z(300);t=document.querySelector(".bracket-wrap")}
 if(t)scrollTo(0,t.getBoundingClientRect().top+scrollY-(+P.get("up")||260));await z(200);document.title=(t?"ok":"NG")+"/"+(document.documentElement.scrollWidth-document.documentElement.clientWidth)})();
;(async()=>{const P=new URLSearchParams(location.search);if(!P.get("day"))return;const z=ms=>new Promise(r=>setTimeout(r,ms));await z(1000);const C=Core,{FAM,GIV}=NICO_FAKE,SC=["桜ヶ丘高","青葉台高","若葉高","緑ヶ丘高","白樺高","朝日ヶ丘高"];
 const RD=Date,tgt=new RD();tgt.setHours(11,12,0,0);const off=tgt-RD.now();window.Date=class extends RD{constructor(...a){a.length?super(...a):super(RD.now()+off)}static now(){return RD.now()+off}};
 Object.keys(App.events()).forEach(k=>delete App.events()[k]);const base=x=>C.blankEvent(Object.assign({date:C.today(),taikai:{id:"TD",name:"見本 新人戦",venue:"中央総合体育館"},createdAt:Date.now(),games:1,points:21},x));const E=App.events();
 const courts=+(P.get("c")||6);E.DSH=base({id:"DSH",mode:"league",type:"singles",name:"見本 新人戦",tkShell:true,restMin:10,plan:{start:"09:30",courts,matchMin:20,teamMin:60,lunch:"12:00",lunchMin:40}});
 const pl=(e,n,o)=>{for(let i=0;i<n;i++)e.players.push({id:e.id+"_"+i,name:FAM[(i*5+o)%24]+" "+GIV[(i*7+o*3)%24],kana:"",school:SC[i%6],level:3,grade:4})};
 const a=base({id:"DA",mode:"tournament",type:"singles",name:"男子シングルス",cat:"男子シングルス",catOrder:1,tThird:true});pl(a,24,0);C.buildBracket(a,5);
 const b=base({id:"DB",mode:"league",type:"singles",name:"女子シングルス",cat:"女子シングルス",catOrder:2});pl(b,12,7);b.leagues=[0,1,2,3].map(g=>({id:"g"+g,ids:b.players.filter((_,i)=>i%4===g).map(p=>p.id)}));
 const d=base({id:"DD",mode:"tournament",type:"doubles",name:"男子ダブルス",cat:"男子ダブルス",catOrder:3});for(let i=0;i<16;i++)d.players.push({id:"DD_"+i,name:FAM[(i*7+3)%24]+" "+GIV[(i*11+5)%24],kana:"",school:SC[(i>>1)%6],level:3,grade:4});for(let i=0;i<8;i++)d.pairs.push({id:"dp"+i,a:"DD_"+2*i,b:"DD_"+(2*i+1)});C.buildBracket(d,2);
 [a,b,d].forEach(e=>{e.fin={};e.lv={};e.ct={};E[e.id]=e});App.setCurrent("DB");App.ui.taikaiId="TD";App.ui.finTop=2;App.A["make-finals"]();
 const lag={1:0,2:0,3:25,4:0,5:0,6:0};const items=App.tkPlanOf("TD",E.DSH.plan).sort((x,y)=>x.start-y.start);const now=Date.now();
 for(const it of items){const e=it.e,l=(lag[it.court]||0)*60000,k=it.key,S=it.start+l,F=it.end+l-120000;if(S>now)continue;let x,y,n;if(k[0]==="b"){n=C.findNode(C.bracketState(e),k.slice(2));x=n.a;y=n.b;if(!x||x==="?"||!y||y==="?")continue}else[x,y]=k.slice(2).split("__");e.ct[k]=String(it.court);
  if(F<=now){const s1=[[21,13+it.num.toString().length]];if(n){C.setBScore(e,n,0,0,21);C.setBScore(e,n,0,1,15)}else{C.setScore(e,x,y,0,0,21);C.setScore(e,x,y,0,1,12+x.length%5)}e.fin[k]=F}else e.lv[k]=true}
 Object.assign(App.ui,{view:"taikai",taikaiId:"TD",tkPlanOpen:true});if(P.get("dark"))document.documentElement.dataset.theme="dark";App.render();await z(300);App.A["grid-open"]();await z(500);const g=document.querySelector(".pg-wrap");scrollTo(0,g.getBoundingClientRect().top+scrollY-(+P.get("up")||150));await z(200);document.title=[document.querySelectorAll(".pg-c").length,document.documentElement.scrollWidth-document.documentElement.clientWidth,g.scrollHeight,g.clientHeight,App.ui.tkPlanTab].join("/")})();
