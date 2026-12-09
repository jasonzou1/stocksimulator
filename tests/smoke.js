// 百日行情 冒烟门：整局机器人 + 不变式。任何一条不满足就退出码 1。
// 跑法：NODE_PATH=/opt/node22/lib/node_modules /opt/node22/bin/node stock-sim/tests/smoke.js
const {chromium}=require('playwright');const path=require('path');
// SIM_FILE=别的副本 可以拿改坏的页面验这道门会不会红
const FILE='file://'+(process.env.SIM_FILE?path.resolve(process.env.SIM_FILE):path.resolve(__dirname,'..','index.html'));
const fails=[];const ok=(c,m)=>{if(!c){fails.push(m);console.log('  ✗ '+m)}};
(async()=>{
 const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844}});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push(e.message+' @ '+(e.stack||'').split('\n')[1]));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
 await p.goto(FILE);await p.waitForTimeout(400);
 ok(await p.isVisible('#scr-title'),'标题屏可见');
 // ⑪ 像素字：页面里每个非 ASCII 字都在嵌进去的子集里（covered），或者明说了走后备字体（fallback）；改了文案没重跑 assets/tools/font.py 就红。
 //    还要真的加载成功（data: 字体解码失败时页面照样能跑，只是全退回系统字，肉眼不容易发现）
 {const src=require('fs').readFileSync(FILE.replace(/^file:\/\//,''),'utf8');const blk=/<style id="pxfont"[^>]*>([\s\S]*?)<\/style>/.exec(src);
  const line=k=>{const m=blk&&new RegExp('/\\* '+k+':(.*?) \\*/').exec(blk[1]);return m?m[1]:null};
  const cov=line('covered'),fb=line('fallback');ok(cov!==null&&fb!==null,'嵌了像素字体，带 covered / fallback 两行');
  const rest=src.replace(/<style id="pxfont"[^>]*>[\s\S]*?<\/style>/,'');const known=new Set([...(cov||'')+(fb||'')]);
  const lack=[...new Set([...rest].filter(c=>c.codePointAt(0)>126&&!known.has(c)))];ok(!lack.length,'页面里的字都在像素字子集里（缺 '+lack.join('')+'，重跑 assets/tools/font.py）');
  const ld=await p.evaluate(async()=>{await document.fonts.ready;return[...document.fonts].filter(f=>f.family.replace(/["']/g,'')==='BRI Pixel').map(f=>f.status)});
  ok(ld.length&&ld.every(s=>s==='loaded'),'像素字体加载成功：'+JSON.stringify(ld))}
 // ⑫ 图集：页面上每个 .spr 都对上了图集里的一格（类名拼错了就是一块透明，不报错）；代码里按名字拼出来的图标也逐个核一遍
 const sprBad=()=>p.evaluate(()=>{const bad=[];for(const e of document.querySelectorAll('.spr')){if(!e.getClientRects().length)continue;if(!getComputedStyle(e).getPropertyValue('--x').trim())bad.push(e.className)}
  const A=__bri.ART,names=[...Object.values(A.ERA_IC).map(n=>'ic-'+n),...Object.keys(A.TOAST_T).map(n=>'ic-'+n),...Object.values(A.END_PET).map(n=>'pt-'+n),...Object.keys(A.PET_SAY).map(n=>'pt-'+n),...A.TITLE_POSE.map(n=>'pt-'+n),...__bri.RIVALS.map(r=>'hd-'+r.id),'hd-me'];
  const t=document.createElement('i');document.body.appendChild(t);for(const n of names){t.className='spr '+n;if(!getComputedStyle(t).getPropertyValue('--x').trim())bad.push(n)}t.remove();return[...new Set(bad)]});
 {const sb=await sprBad();ok(!sb.length,'图集：标题屏和代码里用到的图标都在图集里 '+sb.join(' '))}
 {const fav=await p.getAttribute('#favicon','href');ok(/^data:image\/png;base64,/.test(fav||''),'favicon 是嵌进去的像素头像')}
 // ① 决定性：同种子同市场
 const det=await p.evaluate(()=>{const B=__bri;const h=M=>{let s=0;for(let i=0;i<=M.N;i++){const a=M.px[i];for(let k=0;k<a.length;k+=7)s=(s*31+Math.round(a[k]*1000))%1e9}return s+':'+M.news.length};
  const out=[];for(const e of B.ERAS){out.push(h(B.genMarket(4242,e.id,'normal'))===h(B.genMarket(4242,e.id,'normal')))}return out});
 ok(det.every(Boolean),'同种子生成的市场完全一致（十个时代）');
 // ② 每个时代：价格有限且为正，指数由成分股算出
 const sane=await p.evaluate(()=>{const B=__bri,bad=[];for(const e of B.ERAS)for(const s of[1,2,3]){const M=B.genMarket(s*1009,e.id,'hard');
  for(let i=0;i<=M.N;i++)for(let d=1;d<=100;d++)for(let t=0;t<=48;t++){const v=M.px[i][d*49+t],l=M.lx[i][d*49+t];if(!(v>0&&Number.isFinite(v)&&l>0&&Number.isFinite(l))){bad.push(e.id+' '+i+' d'+d+' t'+t+' '+v);break}}
  for(let i=0;i<M.N;i++){const s=M.stocks[i];for(let d=1;d<=100;d++){const pc=M.px[i][(d-1)*49+48];for(let t=0;t<=48;t++){const r=M.px[i][d*49+t]/pc-1;if(r>s.lim+1e-4||r<-s.lim-1e-4){bad.push('limit '+e.id+' '+s.name+' d'+d+' '+r.toFixed(4));d=999;break}}}}}
  return bad.slice(0,5)});
 ok(sane.length===0,'价格有限、为正、不越过涨跌停：'+sane.join('; '));
 // ⑩ 文案：十个时代 × 8 个种子 × 三档难度，每条新闻的标题（和有正文的正文）都填好了占位符；时代快讯本来就只有标题；每只天鹅都有名字（结算页要用）
 const txt=await p.evaluate(()=>{const B=__bri,bad=[];const badS=v=>typeof v!=='string'||!v.trim()||/[{}]|undefined|NaN|null|\[object/.test(v);
  for(const e of B.ERAS)for(let s=1;s<=8;s++)for(const df of['easy','normal','hard']){const M=B.genMarket(s*7919+3,e.id,df);
   for(const n of M.news){if(badS(n.title))bad.push(e.id+' 标题 '+n.title);if(n.body&&badS(n.body))bad.push(e.id+' 正文 '+n.body)}
   for(const w of M.swans)if(badS(w.name))bad.push(e.id+' 天鹅名 '+JSON.stringify(w.name))}
  return[...new Set(bad)].slice(0,6)});
 ok(txt.length===0,'新闻与天鹅文案完整：'+txt.join('; '));
 // ③ 开新一局，走 UI
 await p.click('[data-act=new]');await p.waitForSelector('#modal.on');await p.click('#modal [data-act=mclose]');
 ok(await p.isVisible('#scr-game'),'进入游戏屏');
 // ④ T+1 与资金约束
 const rules=await p.evaluate(()=>{const B=__bri,G=B.G,M=B.M;let i=0;while(i<M.N&&(B.stHalted(i)||B.lockState(i)))i++;
  const r1=B.buyStock(i,100),r2=B.sellStock(i,100),r3=B.buyStock(i,150);const e=B.listedFut()[0];const r4=B.tradeFut(e,100000);
  return{r1:r1.ok,r2:r2.msg,r3:r3.ok,r4:r4.ok}});
 ok(rules.r1===1,'能买入 100 股');ok(/T\+1/.test(rules.r2),'当天买入的不能卖（T+1）：'+rules.r2);ok(rules.r3===0,'非整百股被拒');ok(rules.r4===0,'超出保证金的期货单被拒');
 // ⑤ 整局机器人：每天随机交易 + 切页面渲染 + 跳到收盘
 const tabs=['market','fut','opt','pf','news'];let day=0,guard=0;
 while(guard++<400){
  const st=await p.evaluate(()=>{const B=__bri;return{over:B.G.over,day:B.G.day,closed:B.G.closed}});if(st.over)break;
  // 关掉弹窗
  if(await p.isVisible('#modal.on')){const btn=await p.$('#modal [data-act=mclose]');if(btn)await btn.click();else await p.evaluate(()=>document.getElementById('modal').classList.remove('on'))}
  if(!st.closed&&st.day!==day){day=st.day;
   const r=await p.evaluate((d)=>{const B=__bri,G=B.G,M=B.M;const rnd=(a)=>a[Math.floor(Math.random()*a.length)];const log=[];
    try{const i=Math.floor(Math.random()*M.N);
     if(Math.random()<.5)log.push(B.buyStock(i,Math.max(100,Math.floor(B.avail()*.1/B.spot(i)/100)*100)).msg);
     const held=Object.keys(G.st);if(held.length&&Math.random()<.4){const j=+rnd(held);const q=G.st[j].q-G.st[j].today;if(q>0)log.push(B.sellStock(j,q).msg)}
     const fe=B.listedFut();if(Math.random()<.3)log.push(B.tradeFut(rnd(fe),Math.random()<.5?1:-1).msg);
     if(Math.random()<.15){for(const e of Object.keys(G.fut))log.push(B.tradeFut(+e,-G.fut[e].q).msg)}
     const oe=B.listedOpt();if(Math.random()<.35){const u=Math.random()<.5?M.N:Math.floor(Math.random()*M.N);const{ks}=B.strikesFor(u);log.push(B.tradeOpt(u,Math.random()<.5?'C':'P',rnd(ks),rnd(oe),Math.random()<.75?1:-1).msg)}
    }catch(e){return{err:e.message+' '+e.stack}}
    const eq=B.equity();return{eq,log}},day);
   if(r.err)ok(false,'交易出错 第'+day+'天 '+r.err);
   ok(Number.isFinite(r.eq),'第'+day+'天总资产有限');
   const tab=tabs[day%tabs.length];await p.click(`#tabs [data-tab=${tab}]`).catch(()=>{});
   if(day%17===0){await p.click('#tabs [data-tab=market]');await p.click('table.q tbody tr');await p.waitForTimeout(30);await p.click('[data-act=cmode][data-m=k60]').catch(()=>{});}
   if(day%23===0){await p.click('#tabs [data-tab=market]');await p.click('table.q tbody tr');await p.click('[data-act=obuy]');await p.waitForSelector('#sheet.on');await p.click('[data-act=qfrac][data-f="0.25"]');await p.click('[data-act=sgo]');await p.waitForTimeout(30);if(await p.isVisible('#sheet.on'))await p.click('#veil')}
  }
  await p.evaluate(()=>{const B=__bri;B.skipToClose()});
  const inv=await p.evaluate(()=>{const B=__bri,G=B.G;const bad=[];if(!Number.isFinite(G.cash))bad.push('cash');
   for(const e in G.fut)if(+e<G.day||(+e===G.day&&G.closed))bad.push('过期期货 '+e);for(const k in G.opt)if(G.opt[k].e<G.day||(G.opt[k].e===G.day&&G.closed))bad.push('过期期权 '+k);
   if(G.closed&&!Number.isFinite(G.eq[G.day]))bad.push('eq');return bad});
  ok(inv.length===0,'不变式 第'+day+'天：'+inv.join(','));
  if(fails.length>8)break;
 }
 const end=await p.evaluate(()=>{const G=__bri.G;return{over:G.over,day:G.day,res:G.result,trades:G.trades.length,liqs:G.liqs}});
 ok(end.over,'对局结束');ok(end.res&&Number.isFinite(end.res.fin)&&Number.isFinite(end.res.ret),'结算结果有限');
 ok(await p.isVisible('#scr-end'),'结算屏可见');
 {const sb=await sprBad();ok(!sb.length,'图集：结算屏的图都在 '+sb.join(' '))}console.log('  机器人：',end.day,'天',end.trades,'笔成交','收益',end.res&&end.res.ret.toFixed(3),'强平',end.liqs);
 // ⑥ 强平：满仓期货后把现金打穿
 const liq=await p.evaluate(()=>{const B=__bri;B.startGame(777,'crisis','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);
  const e=B.listedFut()[0];let n=1;while(B.tradeFut(e,1).ok)n++;const before=B.G.liqs;B.G.cash-=B.G.cash*0.9;B.step();return{n,liq:B.G.liqs-before,rr:B.riskRatio(),over:B.G.over}});
 ok(liq.liq>=1||liq.over,'风险度超限触发强平（开了'+liq.n+'手）');
 // ⑦ 期权到期结算：买一张平值认购，跳到到期日
 const ex=await p.evaluate(()=>{const B=__bri;B.startGame(888,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);
  const M=B.M,G=B.G,u=M.N,e=B.listedOpt()[0],{atm}=B.strikesFor(u);const r=B.tradeOpt(u,'C',atm,e,1);const cash0=G.cash;
  B.SET.pauseMajor=false;let g=0;while(!(G.day===e&&G.closed)&&g++<2000)B.skipToClose();
  const S=M.px[u][e*49+48];const iv=Math.max(0,S-atm);const rec=G.trades.filter(t=>t.k==='exp').pop();return{ok:r.ok,left:Object.keys(G.opt).length,amt:rec?rec.amt:NaN,iv,day:G.day}});
 ok(ex.ok===1&&ex.left===0,'期权到期后持仓清空');ok(Math.abs(ex.amt-ex.iv*100)<1e-6,'到期按内在价值入账（'+ex.amt+' vs '+(ex.iv*100)+'）');
 // ⑧ 存档 → 刷新 → 继续
 const sv=await p.evaluate(()=>{const B=__bri;B.SET.pauseMajor=false;B.startGame(999,'ai','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);
  for(let k=0;k<5;k++){B.skipToClose();B.skipToClose()}B.buyStock(0,100);B.saveGame();return{day:B.G.day,eq:B.equity(),cash:B.G.cash}});
 await p.reload();await p.waitForTimeout(400);
 ok(await p.isVisible('#b-resume'),'首页出现「继续上一局」');await p.click('#b-resume');
 const rs=await p.evaluate(()=>{const B=__bri;return{day:B.G.day,eq:B.equity(),cash:B.G.cash}});
 ok(rs.day===sv.day&&Math.abs(rs.eq-sv.eq)<1e-6&&Math.abs(rs.cash-sv.cash)<1e-6,'读档后状态一致 '+JSON.stringify([sv,rs]));
 // ⑨ 视图 × 下单面板：同一时刻页面上没有重复 id（重复了 getElementById 只认第一个，面板里的格子就永远是空的）；
 //    面板里每个数字格都有内容；个股 / 期货页的买卖钮不用滚动就在屏幕里；跑马灯有字
 const dupIds=()=>p.evaluate(()=>{const m={};for(const e of document.querySelectorAll('[id]'))m[e.id]=(m[e.id]||0)+1;return Object.keys(m).filter(k=>m[k]>1)});
 const emptyCells=()=>p.evaluate(()=>[...document.querySelectorAll('#sheet b[id]')].filter(e=>!e.textContent.trim()).map(e=>e.id));
 const onScreen=sel=>p.$eval(sel,e=>{const a=e.getBoundingClientRect(),t=document.getElementById('tabs').getBoundingClientRect();return a.top>=0&&a.bottom<=t.top+1});
 await p.click('#tabs [data-tab=market]');if(await p.isVisible('[data-act=back]'))await p.click('[data-act=back]');
 await p.click('table.q tbody tr');ok(await onScreen('[data-act=obuy]'),'个股页的买入钮不用滚动就看得到');
 await p.click('[data-act=obuy]');await p.waitForSelector('#sheet.on');
 let d=await dupIds(),em=await emptyCells();ok(!d.length,'个股下单：没有重复 id '+d);ok(!em.length,'个股下单：格子都有数 '+em);await p.click('#sheet .x');
 await p.click('#tabs [data-tab=fut]');ok(await onScreen('[data-act=fopen][data-d="1"]'),'期货页的开仓钮不用滚动就看得到');
 await p.click('[data-act=fopen][data-d="1"]');await p.waitForSelector('#sheet.on');
 d=await dupIds();em=await emptyCells();ok(!d.length,'期货下单：没有重复 id '+d);ok(!em.length,'期货下单：格子都有数 '+em);await p.click('#sheet .x');
 await p.click('#tabs [data-tab=opt]');await p.click('.tb tbody tr:nth-child(3) td:first-child button');await p.waitForSelector('#sheet.on');
 d=await dupIds();em=await emptyCells();ok(!d.length,'期权下单：没有重复 id '+d);ok(!em.length,'期权下单：格子都有数 '+em);await p.click('#sheet .x');
 ok(/%/.test(await p.textContent('#ov-s')),'关掉期权面板后，T 型报价头上的标的涨跌幅还在');
// ⑬ 桌宠：今天跌 4% 是哭脸、涨 4% 是开心，换表情时冒一句话；结束时别把账户状态弄乱
 const pet=await p.evaluate(()=>{const B=__bri,G=B.G,$=s=>document.querySelector(s);const keep=G.eq[G.day-1],cl=G.closed;G.closed=false;const eq=B.equity();
  G.eq[G.day-1]=eq/0.95;B.UI.tick();const a=$('#g-pet').className,say=$('#g-say').classList.contains('on')&&$('#g-say').textContent.trim().length>0;
  G.eq[G.day-1]=eq/1.05;B.UI.tick();const b=$('#g-pet').className;G.eq[G.day-1]=keep;G.closed=cl;B.UI.tick();return{a,b,say}});
 ok(/\bpt-cry\b/.test(pet.a),'今天跌 5%：桌宠哭脸 '+pet.a);ok(/\bpt-joy\b/.test(pet.b),'今天涨 5%：桌宠开心 '+pet.b);ok(pet.say,'桌宠换表情时说一句话');
 {const sb=await sprBad();ok(!sb.length,'图集：游戏屏的图都在 '+sb.join(' '))}
 const tk=await p.$$eval('#g-ticker i',a=>a.map(e=>e.textContent));ok(tk.length===2&&tk[0]&&tk[0]===tk[1],'跑马灯两份同样的字');
 ok(errs.length===0,'没有页面错误：'+errs.slice(0,5).join(' | '));
 await b.close();
 console.log(fails.length?`红：${fails.length} 条`:'绿：全部通过');process.exit(fails.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
