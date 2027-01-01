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
