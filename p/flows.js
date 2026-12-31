FLOWS.coach1=async()=>{const c=await frame("顧問","login=1&welcome=1&empty=1");await c.snap("ひらいた所",0);await c.tap("@[data-auth-go=signup]");await c.snap("新規登録",0);LOG.push(c.text().slice(0,1500))};
(async()=>{await sleep(800);try{await FLOWS[P.f]()}catch(e){LOG.push("★★ 止まった: "+e.message);for(const k in FR)try{SNAP.push(cap("止 "+k,FR[k]))}catch(x){}}
 for(const s of SNAP.slice(P.from||0,(P.from||0)+(P.n||6)))await show(s);document.getElementById("o").textContent=P.nolog?"":LOG.join("\n");document.title="done "+SNAP.length})();
