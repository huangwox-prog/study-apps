const NAMES="名前\t学校\n佐藤 大翔\t桜ヶ丘中\n鈴木 蓮\t桜ヶ丘中\n高橋 湊\t桜ヶ丘中\n田中 樹\t桜ヶ丘中\n伊藤 悠真\t若葉中\n渡辺 陽斗\t若葉中\n山本 颯太\t若葉中\n中村 律\t若葉中\n小林 蒼\t青葉台中\n加藤 朝陽\t青葉台中\n吉田 海斗\t青葉台中\n山田 奏太\t青葉台中";
FLOWS.coach1=async()=>{const c=await frame("顧問","login=1&welcome=1&empty=1");await c.snap("ひらいた所",0);await c.tap("@[data-auth-go=signup]");await c.type("[name=nickname]","青木");await c.type("[name=email]","aoki@example.com");await c.type("[name=password]","password1");await c.snap("新規登録",0);await c.tap("登録する");await sleep(900);await c.snap("登録したあと",0);c.btns();
 const l=c;await Promise.resolve();const c2=await frame("顧問(メールのあと)","welcome=1&empty=1");await go1(c2)};
const go1=async(c)=>{await c.snap("メールの確認のあと",0);c.btns();
 if(c.find("@[data-mode=practice]")){await c.tap("@[data-mode=practice]");await c.snap("練習試合を作る",0);c.btns();const f=c.all("form [type=submit],form .btn-primary")[0];if(f){await c.tap(f);await sleep(500)}await c.snap("作ったあと",0);c.btns()}};
(async()=>{await sleep(800);try{await FLOWS[P.f]()}catch(e){LOG.push("★★ 止まった: "+e.message);for(const k in FR){FR[k].btns();try{SNAP.push(cap("止 "+k,FR[k]))}catch(x){}}}
 for(const s of SNAP.slice(P.from||0,(P.from||0)+(P.n||6)))await show(s);document.getElementById("o").textContent=P.nolog?"":LOG.join("\n");document.title="done "+SNAP.length})();
