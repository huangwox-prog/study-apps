// 計算部のテスト(src/test.html)を、ブラウザなしで Node で動かす: node tests/core.cjs  → 「○ 通過 / 0 失敗」なら合格
const fs=require("fs"),vm=require("vm"),path=require("path");
const dir=process.argv[2]||path.join(__dirname,"..","src");
const html=fs.readFileSync(path.join(dir,"test.html"),"utf8");
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const out={textContent:""};
const ctx={console,document:{getElementById:()=>out,title:""},window:{},setTimeout,Date,Math,JSON};
ctx.window=ctx; ctx.self=ctx; ctx.globalThis=ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(dir,"core.js"),"utf8"),ctx,{filename:"core.js"});
for(const s of scripts) vm.runInContext(s,ctx,{filename:"test.html"});
console.log(out.textContent.split("\n").filter(l=>!l.startsWith("✓")).join("\n"));
if(!/ 0 失敗/.test(out.textContent)) process.exitCode=1; // NG があれば終了コード 1
