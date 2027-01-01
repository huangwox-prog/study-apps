const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(f,ms=15000){const t=Date.now();while(Date.now()-t<ms){let x;try{x=f()}catch(e){}if(x)return x;await sleep(50)}throw new Error("timeout "+f)}
async function openApp(host,{v,kind="plain",w=390,h=760,dark=0,type="demo"}){
  const f=document.createElement("iframe");f.style.cssText=`width:${w}px;height:${h}px;border:0;display:block;background:#fff`;
  try{Object.keys(localStorage).forEach(k=>localStorage.removeItem(k));if(dark)localStorage.setItem("arca-league-theme",dark?"dark":"light")}catch(e){}
  f.src=`${v}-${kind}.html`;host.setAttribute("aria-hidden","true");host.appendChild(f);await new Promise(r=>f.onload=r);
  const W=f.contentWindow;f.errs=[];W.addEventListener("error",e=>f.errs.push(e.message));
  await until(()=>W.App&&W.App.A&&W.document.querySelector("#app .nav"));
  if(kind==="cloud"){W.Cloud.goLogin();await until(()=>W.document.querySelector("#auth-form"));const q=s=>W.document.querySelector(s);q("input[name=email]").value="t@example.com";q("input[name=password]").value="password1";q("#auth-form button[type=submit]").click();await until(()=>q(".nav .acct-on"));}
  if(dark){W.document.documentElement.dataset.theme="dark";}
  if(type){W.App.A.sample({dataset:{type}});await until(()=>W.document.querySelector(".pr-shell"),20000);await sleep(type==="demo"?900:400)}
  return f}
const D=f=>f.contentWindow.document,Q=(f,s)=>D(f).querySelector(s),R=(f,s)=>{const n=typeof s==="string"?Q(f,s):s;return n&&n.getBoundingClientRect()};
const vis=n=>n&&n.getClientRects().length>0;
function tab(f,k){const pb=Q(f,`[data-action=p-bnav][data-tab=${k}]`);if(vis(pb))return pb.click();const b=[...D(f).querySelectorAll(`[data-action=p-bnav][data-tab=${k}],[data-action=tab][data-tab=${k}]`)].find(vis);b.click()}
