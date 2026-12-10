// 百日行情 冒烟门：整局机器人 + 不变式。任何一条不满足就退出码 1。
// 跑法：NODE_PATH=/opt/node22/lib/node_modules /opt/node22/bin/node tests/smoke.js
const {chromium}=require('playwright');const path=require('path');
// SIM_FILE=别的副本 可以拿改坏的页面验这道门会不会红
const FILE='file://'+(process.env.SIM_FILE?path.resolve(process.env.SIM_FILE):path.resolve(__dirname,'..','index.html'));
const fails=[];const ok=(c,m)=>{if(!c){fails.push(m);console.log('  ✗ '+m)}};
(async()=>{
 const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844}});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push(e.message+' @ '+(e.stack||'').split('\n')[1]));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
 await p.goto(FILE);await p.waitForTimeout(400);
 ok(await p.isVisible('#scr-title'),'桌面（标题屏）可见');
 // ⑪ 像素字：页面里每个非 ASCII 字都在嵌进去的子集里（covered），或者明说了走后备字体（fallback）；改了文案没重跑 assets/tools/font.py 就红。
 //    还要真的加载成功（data: 字体解码失败时页面照样能跑，只是全退回系统字，肉眼不容易发现）
 {const src=require('fs').readFileSync(FILE.replace(/^file:\/\//,''),'utf8');const blk=/<style id="pxfont"[^>]*>([\s\S]*?)<\/style>/.exec(src);
  const line=k=>{const m=blk&&new RegExp('/\\* '+k+':(.*?) \\*/').exec(blk[1]);return m?m[1]:null};
  const cov=line('covered'),fb=line('fallback');ok(cov!==null&&fb!==null,'嵌了像素字体，带 covered / fallback 两行');
  const rest=src.replace(/<style id="pxfont"[^>]*>[\s\S]*?<\/style>/,'');const known=new Set([...(cov||'')+(fb||'')]);
  const lack=[...new Set([...rest].filter(c=>c.codePointAt(0)>126&&!known.has(c)))];ok(!lack.length,'页面里的字都在像素字子集里（缺 '+lack.join('')+'，重跑 assets/tools/font.py）');
  const ld=await p.evaluate(async()=>{await document.fonts.ready;return[...document.fonts].filter(f=>f.family.replace(/["']/g,'')==='BRI Pixel').map(f=>f.status)});
  ok(ld.length&&ld.every(s=>s==='loaded'),'像素字体加载成功：'+JSON.stringify(ld));
  // ⑭ 声音：代码里按名字放的每个音效（Snd.play('…')、三选一的那种写法、按动作配的声音）都在音效表里；拼错了只会安静，不报错
  const sfx=await p.evaluate(()=>Object.keys(__bri.SFX));const used=new Set([...src.matchAll(/Snd\.play\('(\w+)'/g)].map(m=>m[1]));
  for(const m of src.matchAll(/ACT_SND=\{([^}]*)\}/g))for(const x of m[1].matchAll(/:'(\w+)'/g))used.add(x[1]);
  for(const m of src.matchAll(/Snd\.play\(([^;]*)/g))for(const x of m[1].matchAll(/[?:]'(\w+)'/g))used.add(x[1]);
  const missing=[...used].filter(n=>!sfx.includes(n));ok(used.size>=10&&!missing.length,'音效名都在音效表里（'+used.size+' 个；缺 '+missing.join(' ')+'）')}
 // ⑫ 图集：页面上每个 .spr 都对上了图集里的一格（类名拼错了就是一块透明，不报错）；代码里按名字拼出来的图标也逐个核一遍
 const sprBad=()=>p.evaluate(()=>{const bad=[];for(const e of document.querySelectorAll('.spr')){if(!e.getClientRects().length)continue;if(!getComputedStyle(e).getPropertyValue('--x').trim())bad.push(e.className)}
  const A=__bri.ART,names=[...Object.values(A.ERA_IC).map(n=>'ic-'+n),...A.TOAST_IC.map(n=>'ic-'+n),...Object.values(A.NEWS_IC).map(n=>'ic-'+n),'ic-lens','ic-gavel','ic-speaker','ic-trash',
   ...Object.values(A.END_PET).map(n=>'pt-'+n),...Object.keys(A.PET_SAY).map(n=>'pt-'+n),...A.TITLE_POSE.map(n=>'pt-'+n),'pt-blink','pt-talk',...__bri.RIVALS.map(r=>'hd-'+r.id),'hd-me'];
  const t=document.createElement('i');document.body.appendChild(t);for(const n of names){t.className='spr '+n;if(!getComputedStyle(t).getPropertyValue('--x').trim())bad.push(n)}t.remove();return[...new Set(bad)]});
 {const sb=await sprBad();ok(!sb.length,'图集：桌面和代码里用到的图标都在图集里 '+sb.join(' '))}
 {const fav=await p.getAttribute('#favicon','href');ok(/^data:image\/png;base64,/.test(fav||''),'favicon 是嵌进去的像素头像')}
 // ⑮ 涨跌颜色：默认美股习惯（绿涨红跌），控制面板里能换成红涨绿跌
 const col=await p.evaluate(()=>{const g=v=>{const e=document.createElement('i');e.style.color=`var(${v})`;document.body.appendChild(e);const c=getComputedStyle(e).color;e.remove();return c};
  const a=[g('--up'),g('--green'),g('--dn'),g('--red')];document.documentElement.classList.add('cn');const b=[g('--up'),g('--red')];document.documentElement.classList.remove('cn');return{a,b}});
 ok(col.a[0]===col.a[1]&&col.a[2]===col.a[3],'默认绿涨红跌 '+col.a.join(' '));ok(col.b[0]===col.b[1],'切到 A 股习惯是红涨 '+col.b.join(' '));
 // ① 决定性：同种子同市场
 const det=await p.evaluate(()=>{const B=__bri;const h=M=>{let s=0;for(let i=0;i<=M.N;i++){const a=M.px[i];for(let k=0;k<a.length;k+=7)s=(s*31+Math.round(a[k]*1000))%1e9}return s+':'+M.news.length};
  const out=[];for(const e of B.ERAS){out.push(h(B.genMarket(4242,e.id,'normal'))===h(B.genMarket(4242,e.id,'normal')))}return out});
 ok(det.every(Boolean),'同种子生成的市场完全一致（十个时代）');
 // ② 每个时代：价格有限且为正；没有涨跌停，但 LULD 要守住——一根 5 分钟线里显示价跳 10% 以上，只能发生在暂停结束、恢复交易的那一根；
 //    个股暂停、全市场熔断期间显示价不动；指数盘中跌破 7% 而且在 15:25 以前，那一天一定记了熔断；ETF = 指数 ÷ 10
 // 门里写死美股的规则（个股 10%、指数 7%），不读游戏里的常量：常量被改错了也要红
 const sane=await p.evaluate(()=>{const B=__bri,T=B.T,TT=T+1,bad=[];const LL=Math.log(1.1),late=Math.round((15*60+25-570)/5);
  for(const e of B.ERAS)for(const s of[1,2,3]){const M=B.genMarket(s*1009,e.id,'hard'),N=M.N;
   for(let i=0;i<=N+1;i++)for(let d=1;d<=100;d++)for(let t=0;t<=T;t++){const v=M.px[i][d*TT+t],l=M.lx[i][d*TT+t];if(!(v>0&&Number.isFinite(v)&&l>0&&Number.isFinite(l))){bad.push(e.id+' '+i+' d'+d+' t'+t+' '+v);break}}
   day:for(let d=1;d<=100;d++){const mh=M.mhalt[d]||[],lh=M.lhalt[d]||[];const inM=t=>mh.some(h=>t>=h[0]&&t<h[1]);
    for(let i=0;i<N;i++){if(M.halt[i][d])continue;const inL=t=>lh.some(h=>h[0]===i&&t>=h[1]&&t<h[2]);
     for(let t=1;t<=T;t++){const a=M.px[i][d*TT+t-1],c=M.px[i][d*TT+t];
      if(Math.abs(Math.log(c/a))>=LL&&!inL(t-1)&&!inM(t-1)){bad.push('LULD '+e.id+' '+M.stocks[i].sym+' d'+d+' t'+t+' '+(c/a-1).toFixed(3));break day}
      // 个股暂停：那一根本身就冻住（价格没打出来）；熔断：跌破的那一根已经打出来了，后面几根冻住
      if((inL(t)||mh.some(h=>t>h[0]&&t<h[1]))&&c!==a){bad.push('暂停时价格在动 '+e.id+' '+M.stocks[i].sym+' d'+d+' t'+t);break day}}}
    const pc=M.px[N][(d-1)*TT+T];for(let t=1;t<late;t++){const r=M.px[N][d*TT+t]/pc-1;if(r<=-.07-1e-6&&!mh.length){bad.push('跌破 7% 没熔断 '+e.id+' d'+d+' t'+t+' '+r.toFixed(3));break}}
    for(let t=0;t<=T;t+=13)if(Math.abs(M.px[N+1][d*TT+t]*10/M.px[N][d*TT+t]-1)>1e-5){bad.push('ETF 没跟住指数 '+e.id+' d'+d);break}}}
  return bad.slice(0,5)});
 ok(sane.length===0,'价格有限、为正；LULD 和熔断守住了；ETF 跟住指数：'+sane.join('; '));
 // ⑩ 文案：十个时代 × 8 个种子 × 三档难度，每条新闻的标题（和有正文的正文）都填好了占位符；时代快讯本来就只有标题；每只天鹅都有名字（结算页要用）
 const txt=await p.evaluate(()=>{const B=__bri,bad=[];const badS=v=>typeof v!=='string'||!v.trim()||/[{}]|undefined|NaN|null|\[object/.test(v);
  for(const e of B.ERAS)for(let s=1;s<=8;s++)for(const df of['easy','normal','hard']){const M=B.genMarket(s*7919+3,e.id,df);
   for(const n of M.news){if(badS(n.title))bad.push(e.id+' 标题 '+n.title);if(n.body&&badS(n.body))bad.push(e.id+' 正文 '+n.body)}
   for(const w of M.swans)if(badS(w.name))bad.push(e.id+' 天鹅名 '+JSON.stringify(w.name));
   for(const s of M.stocks)if(!/^[A-Z]{3,4}$/.test(s.sym))bad.push(e.id+' 代码 '+s.sym)}
  return[...new Set(bad)].slice(0,6)});
 ok(txt.length===0,'新闻、天鹅、股票代码都完整：'+txt.join('; '));
 // ③ 开新一局，走界面
 await p.click('.dico[data-act=new]');await p.waitForSelector('#modal.on');await p.click('#modal [data-act=mclose]');
 ok(await p.isVisible('#scr-game'),'进入游戏屏');
 // ④ 美股规则：一股起买、当天能卖（T+0）；卖出超过持仓就是做空；做空要保证金；借不到券的股票空不了；期货超出保证金被拒
 const rules=await p.evaluate(()=>{const B=__bri,G=B.G,M=B.M;let i=0;while(i<M.N&&(B.stHalted(i)||B.noBorrow(i)))i++;
  const r1=B.buyStock(i,1),r2=B.sellStock(i,1),r3=B.sellStock(i,7);const q3=G.st[i]?G.st[i].q:0;const r4=B.buyStock(i,7);
  const big=Math.ceil(B.equity()*6/B.spot(i)),r5=B.sellStock(i,big);
  let j=0;while(j<M.N&&B.stHalted(j))j++;const si=M.stocks[j].si;M.stocks[j].si=.4;const r6=B.sellStock(j,5);M.stocks[j].si=si;
  const e=B.listedFut()[0];const r7=B.tradeFut(e,100000);
  return{r1:r1.ok,r2:r2.ok,r3:r3.ok,q3,r4:r4.ok,left:G.st[i]?G.st[i].q:0,r5:r5.ok,r6:r6.msg,r7:r7.ok}});
 ok(rules.r1===1&&rules.r2===1,'一股起买，当天就能卖');ok(rules.r3===1&&rules.q3===-7,'卖出超过持仓变成做空（'+rules.q3+' 股）');ok(rules.r4===1&&rules.left===0,'买回来平掉空头');
 ok(rules.r5===0,'做空超出保证金被拒');ok(/借不到券/.test(rules.r6),'借不到券的股票空不了：'+rules.r6);ok(rules.r7===0,'超出保证金的期货单被拒');
 // ⑤ 整局机器人：每天随机交易（含做空、ETF、期货、期权）+ 切页面渲染 + 跳到收盘
 const tabs=['market','fut','opt','pf','news'];let day=0,guard=0;
 while(guard++<400){
  const st=await p.evaluate(()=>{const B=__bri;return{over:B.G.over,day:B.G.day,closed:B.G.closed}});if(st.over)break;
  if(await p.isVisible('#modal.on')){const btn=await p.$('#modal [data-act=mclose]');if(btn)await btn.click();else await p.evaluate(()=>document.getElementById('modal').classList.remove('on'))}
  if(!st.closed&&st.day!==day){day=st.day;
   const r=await p.evaluate(()=>{const B=__bri,G=B.G,M=B.M;const rnd=(a)=>a[Math.floor(Math.random()*a.length)];const log=[];
    try{const i=Math.random()<.2?M.E:Math.floor(Math.random()*M.N);
     if(Math.random()<.5)log.push(B.buyStock(i,Math.max(1,Math.floor(B.buyPower()*.08/B.spot(i)))).msg);
     if(Math.random()<.15){const j=Math.floor(Math.random()*M.N);log.push(B.sellStock(j,Math.max(1,Math.floor(B.equity()*.05/B.spot(j)))).msg)}
     const held=Object.keys(G.st);if(held.length&&Math.random()<.4){const j=+rnd(held);log.push(B.tradeStock(j,-G.st[j].q).msg)}
     const fe=B.listedFut();if(Math.random()<.3)log.push(B.tradeFut(rnd(fe),Math.random()<.5?1:-1).msg);
     if(Math.random()<.15){for(const e of Object.keys(G.fut))log.push(B.tradeFut(+e,-G.fut[e].q).msg)}
     const oe=B.listedOpt();if(Math.random()<.35){const u=Math.random()<.5?M.N:Math.floor(Math.random()*M.N);const{ks}=B.strikesFor(u);log.push(B.tradeOpt(u,Math.random()<.5?'C':'P',rnd(ks),rnd(oe),Math.random()<.75?1:-1).msg)}
    }catch(e){return{err:e.message+' '+e.stack}}
    return{eq:B.equity(),log}});
   if(r.err)ok(false,'交易出错 第'+day+'天 '+r.err);
   ok(Number.isFinite(r.eq),'第'+day+'天总资产有限');
   const tab=tabs[day%tabs.length];await p.click(`#tabs [data-tab=${tab}]`).catch(()=>{});
   if(day%17===0){await p.click('#tabs [data-tab=market]');await p.click('table.q tbody tr');await p.waitForTimeout(30);await p.click('[data-act=cmode][data-m=k60]').catch(()=>{});}
   if(day%23===0){await p.click('#tabs [data-tab=market]');await p.click('table.q tbody tr');await p.click('[data-act=obuy]');await p.waitForSelector('#sheet.on');await p.click('[data-act=qfrac][data-f="0.25"]');await p.click('[data-act=sgo]');await p.waitForTimeout(30);if(await p.isVisible('#sheet.on'))await p.click('#veil')}
  }
  await p.evaluate(()=>{const B=__bri;B.skipToClose()});
  const inv=await p.evaluate(()=>{const B=__bri,G=B.G;const bad=[];if(!Number.isFinite(G.cash))bad.push('cash');
   for(const e in G.fut)if(+e<G.day||(+e===G.day&&G.closed))bad.push('过期期货 '+e);for(const k in G.opt)if(G.opt[k].e<G.day||(G.opt[k].e===G.day&&G.closed))bad.push('过期期权 '+k);
   for(const i in G.st)if(!G.st[i].q||!Number.isFinite(G.st[i].avg))bad.push('持仓 '+i);
   if(G.closed&&!Number.isFinite(G.eq[G.day]))bad.push('eq');return bad});
  ok(inv.length===0,'不变式 第'+day+'天：'+inv.join(','));
  if(fails.length>8)break;
 }
 const end=await p.evaluate(()=>{const G=__bri.G;return{over:G.over,day:G.day,res:G.result,trades:G.trades.length,liqs:G.liqs}});
 ok(end.over,'对局结束');ok(end.res&&Number.isFinite(end.res.fin)&&Number.isFinite(end.res.ret),'结算结果有限');
 ok(await p.isVisible('#scr-end'),'结算屏可见');ok(await p.isVisible('.stmt .stamp'),'对账单上盖了评级章');
 {const sb=await sprBad();ok(!sb.length,'图集：结算屏的图都在 '+sb.join(' '))}console.log('  机器人：',end.day,'天',end.trades,'笔成交','收益',end.res&&end.res.ret.toFixed(3),'强平',end.liqs);
 // ⑥ 强平：满仓期货后把现金打掉九成
 const liq=await p.evaluate(()=>{const B=__bri;B.startGame(777,'crisis','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);
  const e=B.listedFut()[0];let n=1;while(B.tradeFut(e,1).ok)n++;const before=B.G.liqs;B.G.cash-=B.G.cash*0.9;B.step();return{n,liq:B.G.liqs-before,over:B.G.over}});
 ok(liq.liq>=1||liq.over,'风险度超限触发强平（开了'+liq.n+'手）');
 // ⑦ 期权到期：指数期权按内在价值现金结算；个股实值认购到期自动行权，账上多出 100 股、现金按行权价付出去
 const ex=await p.evaluate(()=>{const B=__bri;B.SET.pauseMajor=false;B.startGame(888,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);
  const M=B.M,G=B.G,T=B.T,TT=T+1,e=B.listedOpt()[0];const{atm}=B.strikesFor(M.N);const r=B.tradeOpt(M.N,'C',atm,e,1);
  let u=0;while(u<M.N&&B.stHalted(u))u++;const K=B.strikesFor(u).ks[0];const r2=B.tradeOpt(u,'C',K,e,1);
  let g=0;while(!(G.day===e&&G.closed)&&g++<2000)B.skipToClose();
  const S=M.px[M.N][e*TT+T],iv=Math.max(0,S-atm),rec=G.trades.filter(t=>t.k==='exp'&&t.sym===undefined).pop();
  const Su=M.px[u][e*TT+T],rec2=G.trades.filter(t=>t.k==='exp'&&t.sym===u).pop();
  return{ok:r.ok&&r2.ok,left:Object.keys(G.opt).length,amt:rec?rec.amt:NaN,iv,itm:Su>K,sh:G.st[u]?G.st[u].q:0,amt2:rec2?rec2.amt:NaN,K}});
 ok(ex.ok===1&&ex.left===0,'期权到期后持仓清空');ok(Math.abs(ex.amt-ex.iv*100)<1e-6,'指数期权按内在价值入账（'+ex.amt+' vs '+(ex.iv*100)+'）');
 ok(!ex.itm||(ex.sh===100&&Math.abs(ex.amt2+ex.K*100)<1e-6),'个股实值认购自动行权：100 股、付出行权价（'+ex.sh+' 股，'+ex.amt2+'）');
 // ⑯ 盘后：收盘后个股按盘后价成交（发了盘后财报的那晚盘后价已经动了），期权和期货收盘就停
 const ah=await p.evaluate(()=>{const B=__bri;B.SET.pauseMajor=false;
  for(let s=1;s<60;s++){B.startGame(s*31+5,'ai','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);const M=B.M,G=B.G;
   const i=M.stocks.findIndex(x=>x.amc&&x.earn[0]>2&&x.earn[0]<60);if(i<0)continue;const d=M.stocks[i].earn[0]-1;
   let g=0;while(!(G.day===d&&G.closed)&&g++<2000)B.skipToClose();if(B.stHalted(i))continue;
   const close=B.spot(i),a=M.ah[i][d],r=B.buyStock(i,10),px=G.trades[G.trades.length-1];const ro=B.tradeOpt(M.N,'C',B.strikesFor(M.N).atm,B.listedOpt()[0],1),rf=B.tradeFut(B.listedFut()[0],1);
   return{a,ok:r.ok,paid:-px.amt/10,close,fee:M.era.com,ro:ro.msg,rf:rf.msg,hasNews:M.news.some(n=>n.d===d&&n.t>B.T&&n.syms&&n.syms[0]===i)}}return null});
 ok(ah&&ah.ok&&ah.hasNews&&ah.a!==0,'盘后财报那晚：新闻在盘后到，盘后价动了 '+JSON.stringify(ah));
 ok(ah&&Math.abs((ah.paid-ah.fee/10)/(ah.close*Math.exp(ah.a))-1.004)<1e-4,'盘后按盘后价加价差成交');ok(ah&&/收盘/.test(ah.ro)&&/收盘/.test(ah.rf),'收盘后期权、期货不能交易');
 // ⑰ 熔断期间不能下单
 const cb=await p.evaluate(()=>{const B=__bri;B.SET.pauseMajor=false;
  for(let s=1;s<80;s++){const M0=B.genMarket(s*97+1,'pandemic','normal');const d=M0.mhalt.findIndex(x=>x&&x.some(h=>h[1]>h[0]&&h[1]<=B.T));if(d<1)continue;
   B.startGame(s*97+1,'pandemic','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);const G=B.G,M=B.M;
   let g=0;while(G.day<d&&g++<3000)B.skipToClose();if(G.closed)B.skipToClose();const h=M.mhalt[d].find(h=>h[1]>h[0]);while(G.tick<h[0])B.step();
   const r=B.buyStock(M.E,1);return{d,t:G.tick,halted:B.mktHalted(),msg:r.msg}}return null});
 ok(cb&&cb.halted&&/熔断/.test(cb.msg),'熔断期间下单被拒 '+JSON.stringify(cb));
 // ⑧ 存档 → 刷新 → 继续
 const sv=await p.evaluate(()=>{const B=__bri;B.SET.pauseMajor=false;B.startGame(999,'ai','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);
  for(let k=0;k<5;k++){B.skipToClose();B.skipToClose()}B.buyStock(0,3);B.saveGame();return{day:B.G.day,eq:B.equity(),cash:B.G.cash}});
 await p.reload();await p.waitForTimeout(400);
 ok(await p.isVisible('#b-resume'),'桌面出现「继续」图标');await p.click('#b-resume');
 const rs=await p.evaluate(()=>{const B=__bri;return{day:B.G.day,eq:B.equity(),cash:B.G.cash}});
 ok(rs.day===sv.day&&Math.abs(rs.eq-sv.eq)<1e-6&&Math.abs(rs.cash-sv.cash)<1e-6,'读档后状态一致 '+JSON.stringify([sv,rs]));
 // ⑨ 视图 × 下单面板：同一时刻页面上没有重复 id（重复了 getElementById 只认第一个，面板里的格子就永远是空的）；
 //    面板里每个数字格都有内容；个股 / 期货页的买卖钮不用滚动就在屏幕里；跑马灯有字
 const dupIds=()=>p.evaluate(()=>{const m={};for(const e of document.querySelectorAll('[id]'))m[e.id]=(m[e.id]||0)+1;return Object.keys(m).filter(k=>m[k]>1)});
 const emptyCells=()=>p.evaluate(()=>[...document.querySelectorAll('#sheet b[id]')].filter(e=>!e.textContent.trim()).map(e=>e.id));
 const onScreen=sel=>p.$eval(sel,e=>{const a=e.getBoundingClientRect(),t=document.getElementById('tabs').getBoundingClientRect();return a.top>=0&&a.bottom<=t.top+1});
 if(await p.isVisible('#modal.on'))await p.click('#modal [data-act=mclose]');
 await p.click('#tabs [data-tab=market]');if(await p.isVisible('[data-act=back]'))await p.click('[data-act=back]');
 await p.click('table.q tbody tr:nth-child(2)');ok(await onScreen('[data-act=obuy]'),'个股页的买入钮不用滚动就看得到');
 await p.click('[data-act=osell]');await p.waitForSelector('#sheet.on');
 let d=await dupIds(),em=await emptyCells();ok(!d.length,'个股下单：没有重复 id '+d);ok(!em.length,'个股下单：格子都有数 '+em);await p.click('#sheet .x');
 await p.click('#tabs [data-tab=fut]');ok(await onScreen('[data-act=fopen][data-d="1"]'),'期货页的开仓钮不用滚动就看得到');
 await p.click('[data-act=fopen][data-d="1"]');await p.waitForSelector('#sheet.on');
 d=await dupIds();em=await emptyCells();ok(!d.length,'期货下单：没有重复 id '+d);ok(!em.length,'期货下单：格子都有数 '+em);await p.click('#sheet .x');
 await p.click('#tabs [data-tab=opt]');await p.click('.tb tbody tr:nth-child(3) td:first-child button');await p.waitForSelector('#sheet.on');
 d=await dupIds();em=await emptyCells();ok(!d.length,'期权下单：没有重复 id '+d);ok(!em.length,'期权下单：格子都有数 '+em);await p.click('#sheet .x');
 ok(/%/.test(await p.textContent('#ov-s')),'关掉期权面板后，期权链头上的标的涨跌幅还在');
 // ⑬ 桌宠：今天跌 5% 是哭脸、涨 5% 是开心，换表情时冒一句话；结束时别把账户状态弄乱
 const pet=await p.evaluate(()=>{const B=__bri,G=B.G,$=s=>document.querySelector(s);const keep=G.eq[G.day-1],cl=G.closed;G.closed=false;const eq=B.equity();
  G.eq[G.day-1]=eq/0.95;B.UI.tick();const a=$('#g-pet').className,say=$('#g-say').classList.contains('on')&&$('#g-say').textContent.trim().length>0;
  G.eq[G.day-1]=eq/1.05;B.UI.tick();const b=$('#g-pet').className;G.eq[G.day-1]=keep;G.closed=cl;B.UI.tick();return{a,b,say}});
 ok(/\bpt-cry\b/.test(pet.a),'今天跌 5%：桌宠哭脸 '+pet.a);ok(/\bpt-joy\b/.test(pet.b),'今天涨 5%：桌宠开心 '+pet.b);ok(pet.say,'桌宠换表情时说一句话');
 {const sb=await sprBad();ok(!sb.length,'图集：游戏屏的图都在 '+sb.join(' '))}
 const tk=await p.$$eval('#g-ticker i',a=>a.map(e=>e.textContent));ok(tk.length===2&&tk[0]&&tk[0]===tk[1],'跑马灯两份同样的字');
 // ⑭（续）声音真的能出：点过一下以后 AudioContext 建起来了，每个音效都能放、不抛错；静音时总音量是 0
 const snd=await p.evaluate(async()=>{const B=__bri,S=B.Snd;if(!S.ctx)return{ctx:false};const bad=[];for(const n of Object.keys(B.SFX)){try{B.SFX[n](S,0)}catch(e){bad.push(n+' '+e.message)}}
  B.SET.mute=true;S.vol();const g=S.out.gain.value;B.SET.mute=false;S.vol();return{ctx:true,bad,g}});
 // 每个音效离线渲染一遍，峰值得听得见（音量包络写错、增益是 0 这种只会安静，不报错）
 const pk=await p.evaluate(async()=>{const B=__bri,S=B.Snd,out={};const keep=[S.ctx,S.out,S.sfx,S.mus,S.nbuf];
  for(const n of Object.keys(B.SFX)){const c=new OfflineAudioContext(1,44100*3,44100);S.ctx=c;S.out=c.createGain();S.out.connect(c.destination);S.sfx=c.createGain();S.sfx.connect(S.out);S.mus=c.createGain();S.mus.connect(S.out);
   const b=c.createBuffer(1,44100,44100),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;S.nbuf=b;B.SFX[n](S,0);const buf=await c.startRendering();let m=0;for(const v of buf.getChannelData(0))m=Math.max(m,Math.abs(v));out[n]=+m.toFixed(3)}
  [S.ctx,S.out,S.sfx,S.mus,S.nbuf]=keep;return out});
 const quiet=Object.entries(pk).filter(([n,v])=>!(v>=.02)).map(([n,v])=>n+'='+v);ok(!quiet.length,'每个音效渲染出来都听得见：'+quiet.join(' '));
 ok(snd.ctx,'点过以后建了 AudioContext');ok(snd.ctx&&!snd.bad.length,'每个音效都能放 '+(snd.bad||[]).join(' '));ok(snd.g===0,'静音时总音量是 0');
 ok(errs.length===0,'没有页面错误：'+errs.slice(0,5).join(' | '));
 await b.close();
 console.log(fails.length?`红：${fails.length} 条`:'绿：全部通过');process.exit(fails.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
