/* 前後の写真の場面(見本データだけ)。#s=1,2 で開く */
const OPEN = ";let x=p;while(x){if(x.tagName==='DETAILS')x.open=true;x=x.parentElement}";
const SC = {
  1: "await share('12743877');to('.pmatch',190,3)",
  2: "await taikai();await ck('.tk-open',1);await sleep(300);await ck('試合と結果');await sleep(400);to('.lmatch',f==='b'?285:195)",
  3: "await demo('pstats');to('.st-row',150,1)",
  4: "await demo('rounds');const p=$('.prio')" + OPEN + ";to(p,f==='b'?290:195)",
  5: "await demo('rounds');to('.pmatch',f==='b'?290:190,1)",
  6: "await taikai();if(f==='a')await ck('.tk-toc-b')",
  7: "await share('12743877')",
  8: "await taikai();await ck('.tk-open',0);if(f==='a')await ck('[data-action=tk-clear]')",
  9: "await demo('rounds');const q=()=>$$('.pm-lk .score').filter(vis);await typ(q()[0],'20');await sleep(500);await typ(q()[1],'5');await sleep(300);q()[1].blur();await sleep(500);to('.pm-lk .m-scores',f==='b'?330:300,0)",
  10: "await demo('rounds');const e=W.App.ev();e.noDeuce=true;W.App.render();await sleep(300)",
  11: "await demo('rounds');A('coach-open');await sleep(900);const b=$('[data-action=coach-new]');if(b){await ck(b);await sleep(900)}",
  12: "await demo('pstats');to('.school-legend',260)",
  13: { q: "guest=1&welcome=1", js: "" },
  14: "await demo('rounds');await taikai();A('home');await sleep(500);to('.event-card',150)",
  15: "await taikai();to('.tks',150)",
  16: "await taikai();await ck('.tk-open',0);await sleep(300);A('tab',{tab:'bracket'});await sleep(500);to('.lmatch',330,1)",
  17: "await demo('pstats');await ck('[data-view=singles]');to('.st-card',100)",
  22: "await taikai();await ck('[data-action=tk-plan-go]');to('.plan-t',f==='b'?95:165)",
  23: "await demo('players');to('.add-form',150)",
  24: "await share('12743877');d.documentElement.style.fontSize='20px';await sleep(400);to('.pmatch',f==='b'?235:185,3)",
  18: "A('join-code');await sleep(500)",
  20: "await share('55554444');to('.pmatch',190,1)",
  21: { q: "dark=1", js: "await share('12743877');to('.pmatch',190,3)" },
};
function sceneList(h) {
  const out = [];
  for (const k of h.slice(3).split(","))
    for (const f of ["b", "a"]) {
      const c = SC[k];
      out.push({ w: 360, z: 1.64, h: 604, f, js: "const f='" + f + "';" + (typeof c === "string" ? c : c.js), q: c.q });
    }
  return out;
}
SC[30] = "await demo('rounds');to('.pmatch',f==='b'?290:190,1)";
