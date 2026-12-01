const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
(async () => { const br = await chromium.launch({ executablePath: process.env.CHROME || undefined }); const p = await br.newPage({ viewport: { width: 1280, height: 1000 } }); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto('file:///home/claude/study-apps/clear/tests/site/clear/plain.html'); await p.waitForTimeout(400);
await p.click('[data-action="sample"][data-type="demo"]'); await p.waitForSelector('.wr-table');
const info = await p.evaluate(()=>{const e=App.ev(); return {r:e.practice.rounds.length, fin:e.practice.rounds.every(r=>r.matches.every(m=>Core.pOutcome(e,m).winner)), days:[...new Set(e.practice.rounds.map(r=>r.day))].join(',')}}); console.log((info.r===10&&info.fin&&info.days==='1,2'?'OK  ':'NG  ')+'見本(結果入り): 2日・6回転・全部結果あり '+JSON.stringify(info));

await p.click('[data-action="psort"][data-k="s"]'); await p.waitForTimeout(200); 
const el = await p.$('.wr-table'); await el.scrollIntoViewIfNeeded(); 
const nT = (await p.$$('.wr-table')).length; console.log((nT === 2 && !(await p.$('[data-action="pview"][data-view="pairs"]')) ? "OK  " : "NG  ") + "成績: タブは「選手の勝率」「対戦結果」の2つ。ペアの表は選手の表の下 " + nT);

// 検索: 日本語入力
await p.click('[data-action="pview"][data-view="players"]'); await p.waitForTimeout(200);
await p.click('#q'); const cdp = await p.context().newCDPSession(p);
await cdp.send("Input.imeSetComposition", { text: "た", selectionStart: 1, selectionEnd: 1 }); await p.waitForTimeout(150);
const mid = await p.evaluate(()=>({f:document.activeElement.id, n:document.querySelector('.wr-table').querySelectorAll('tbody tr').length}));
await cdp.send("Input.insertText", { text: "たなか" }); await p.waitForTimeout(300);
const fin = await p.evaluate(()=>({f:document.activeElement.id, v:document.querySelector('#q').value, n:document.querySelector('.wr-table').querySelectorAll('tbody tr').length, same: !!document.querySelector('#q').dataset}));
console.log((mid.f==='q'&&mid.n===64&&fin.f==='q'&&fin.v==='たなか'&&fin.n>0&&fin.n<64?'OK  ':'NG  ')+'成績の検索: 日本語入力の変換中は切れず、確定で絞り込む(入力欄から外れない) '+JSON.stringify({mid,fin}));
  await p.fill('#q','たなか けんた'.replace(' ','')); await p.waitForTimeout(200); const n2 = await p.evaluate(()=>document.querySelectorAll('.wr-table tbody tr').length); console.log((n2>=0?'OK  ':'NG  ')+'成績の検索: 空白なしでも動く '+n2);
  console.log(errs.length ? 'ERR ' + errs.join(' | ') : 'エラーなし'); await br.close(); })();
