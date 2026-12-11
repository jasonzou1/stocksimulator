// 百日行情 冒烟门：整局机器人（代客理财模式）+ 不变式 + 评级规则、周任务、技能、挂单、速度、内幕消息、随机事件、客户资金、商场。任何一条不满足就退出码 1。
// 跑法：NODE_PATH=/opt/node22/lib/node_modules /opt/node22/bin/node tests/smoke.js
const {chromium}=require('playwright');const path=require('path');
// SIM_FILE=别的副本 可以拿改坏的页面验这道门会不会红
const FILE='file://'+(process.env.SIM_FILE?path.resolve(process.env.SIM_FILE):path.resolve(__dirname,'..','index.html'));
const fails=[];const ok=(c,m)=>{if(!c){fails.push(m);console.log('  ✗ '+m)}};
// 关掉还开着的窗口（周报、技能、事件……）：点 ×，回调按默认选项走
let closeAll=async()=>{};
(async()=>{
 const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844}});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push(e.message+' @ '+(e.stack||'').split('\n')[1]));p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
 closeAll=async()=>{for(let k=0;k<8;k++){await p.waitForTimeout(30);if(!await p.isVisible('#modal.on'))return;await p.click('#modal .wt [data-act=mclose]')}};
 await p.goto(FILE);await p.waitForTimeout(400);
 // 局外养成：别的门都按「全解锁」量（不然新存档的技能池、事件池小了，播种的随机数错开，现有的门会莫名其妙地变）；㉘ 自己摆新存档量锁
 const FULL={v:1,rep:2500,runs:0,st:{stops:99,tips:99,liqs:9,streak:9,swans:99,optBest:1e9,aumBest:9}};
 await p.evaluate(f=>localStorage.setItem('bri-meta-v1',JSON.stringify(f)),FULL);
 // ㉒ 速度：四档，0.5× 在最前面、比 1× 慢一倍；老设置里存的速度档往后挪一格（原来存的 0 是 1×，读进来还是 1×）
 await p.evaluate(()=>localStorage.setItem('bri-set-v1',JSON.stringify({speed:0,cn:false})));await p.reload();await p.waitForTimeout(300);
 {const sp=await p.evaluate(()=>({names:__bri.SPEEDS.map(s=>s.n),ms:__bri.SPEEDS.map(s=>s.ms),cur:__bri.SET.speed}));
  ok(sp.names.join(',')==='0.5×,1×,2×,4×'&&sp.ms[0]===2*sp.ms[1],'速度四档，0.5× 比 1× 慢一倍 '+sp.names+' '+sp.ms);ok(sp.cur===1,'老设置里的 1×（存的是 0）读进来还是 1×：'+sp.cur)}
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
 // ①b 市场指纹：读档是拿种子重建市场的，市场生成一变，进行中的老存档读回来就是另一个市场（持仓的价钱全变）。
 //    三个种子的价格指纹（每 37 个点取一个、按分取整）录在这里。故意改了市场生成就手改这三个数，并在 README「量出来改过的几处」写明老存档会换市场；
 //    没改市场却红了，先想想是不是换了浏览器（Math.exp 之类的末位）
 const fp=await p.evaluate(()=>{const B=__bri;return[[12345,'consumer','normal'],[777,'crisis','hard'],[2026,'ai','easy']].map(([s,e,d])=>{const M=B.genMarket(s,e,d);let h=0;
  for(let i=0;i<=M.N;i++){const a=M.px[i];for(let k=0;k<a.length;k+=37)h=(h*31+Math.round(a[k]*100))%2147483647}return h})});
 ok(fp.join()==='164121405,615166610,664836529','市场生成没变（老存档读回来还是同一个市场）：'+fp.join());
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
 // ③ 开新一局，走界面：开局窗里给三个第一周的任务，点一张就开盘，这周的任务就是那一张
 await p.click('.dico[data-act=new]');await p.waitForSelector('#modal.on');
 await p.click('[data-act=setmode][data-k=client]');ok(await p.evaluate(()=>__bri.G.client===1&&__bri.SET.mode==='client'),'开局窗里切到代客理财');
 {const ids=await p.$$eval('#modal .misc',a=>a.map(e=>e.dataset.id));ok(ids.length===3,'开局窗给三个第一周的任务 '+ids);
  if(ids.length===3)await p.click(`#modal .misc[data-id=${ids[2]}]`);else await p.click('#modal [data-act=mclose]');
  const s=await p.evaluate(()=>{const G=__bri.G;return{id:G.wm&&G.wm.id,day:G.day,closed:G.closed,on:document.getElementById('modal').classList.contains('on')}});
  ok(s.id===ids[2]&&s.day===1&&!s.closed&&!s.on,'点一张任务卡就开盘，任务就是那一张 '+JSON.stringify(s))}
 ok(await p.isVisible('#scr-game'),'进入游戏屏');
 {await p.evaluate(()=>{__bri.SET.speed=0});const lab=[];for(let k=0;k<4;k++){await p.click('#b-speed');lab.push((await p.textContent('#b-speed')).trim())}
  ok(lab.join(',')==='1×,2×,4×,0.5×','速度按钮一圈：0.5× → 1× → 2× → 4× → 0.5×（'+lab+'）')}
 // ⑱ 风控条：回撤、三个小方块（三道风控线）、杠杆、这周的任务。比大盘多回撤过了线的方块变空，盘中快过线的闪；
 //    小方块不许被别的样式撑大（第一版用了类名 x，撞上按钮那条 .x，变成三个大按钮）
 const hud=await p.evaluate(()=>{const B=__bri,G=B.G,$=s=>document.querySelector(s),pips=()=>[...document.querySelectorAll('#g-pips i')];
  const sz=()=>Math.max(...pips().map(e=>{const r=e.getBoundingClientRect();return Math.max(r.width,r.height)})),cl=()=>pips().map(e=>e.className).join(',');
  const a={dd:$('#g-dd').textContent,lev:$('#g-lev').textContent,mis:$('#g-mis').textContent,n:pips().length,c0:cl(),s0:sz()};
  const k=[G.mdd,G.immdd,G.peak];G.mdd=.3;G.immdd=.05;B.UI.tick(true);a.c1=cl();a.s1=sz();
  G.mdd=.1;G.immdd=0;G.peak=B.equity()/.6;B.UI.tick(true);a.c2=cl();a.s2=sz();
  [G.mdd,G.immdd,G.peak]=k;B.UI.tick(true);a.c3=cl();const h=$('.hud').getBoundingClientRect();a.h=h.height;a.in=h.right<=innerWidth+1;return a});
 ok(/^\d+\.\d%$/.test(hud.dd)&&/^\d+\.\d$/.test(hud.lev),'风控条有回撤和杠杆 '+hud.dd+' '+hud.lev);ok(hud.mis.length>2,'风控条写着这周的任务：'+hud.mis);
 ok(hud.n===3&&hud.c0===',,'&&hud.c3===',,','开局三道风控线都在 '+hud.c0+' / '+hud.c3);ok(hud.c1==='lost,lost,','比大盘多回撤 25 个点：过了两道线 '+hud.c1);
 ok(hud.c2==='lost,near,near','盘中回撤 40%：第一道已过，后两道在闪 '+hud.c2);ok(Math.max(hud.s0,hud.s1,hud.s2)<=16,'风控条的小方块没被撑大（最大 '+Math.max(hud.s0,hud.s1,hud.s2)+'px）');
 ok(hud.h>0&&hud.h<=30&&hud.in,'风控条一行放得下（高 '+hud.h+'）');
 await p.click('.hud');await p.waitForSelector('#modal.on');
 ok(/风控/.test(await p.textContent('#modal .wt'))&&/按现在算/.test(await p.textContent('#modal .wb')),'点风控条能看评级怎么算');await p.click('#modal [data-act=mclose]');
 // ⑲ 评级：先按收益率定档，回撤比大盘多 5 / 15 / 30 个点各降一档，强平降一档；回撤不到大盘一半又跑赢大盘升一档；
 //    周任务每 8 颗星升一档，最多两档；风控豁免少算一道线；归零是 F。门里写死这套规则，不读游戏里的常量
 const gr=await p.evaluate(()=>{const f=o=>__bri.gradeFinal(Object.assign({ret:0,mdd:.1,mmdd:.1,iret:0,stars:0,liqs:0,broke:false},o)).g[1];
  return[[f({ret:.6,mdd:.41}),'B','SS 底，多回撤 31 个点降三档'],[f({ret:.6,mdd:.24}),'S','多回撤 14 个点降一档'],[f({ret:.6,mdd:.26}),'A','多回撤 16 个点降两档'],
   [f({ret:.6,mdd:.41,shield:1}),'A','风控豁免少算一道线'],[f({ret:.12,mdd:.04,iret:.05}),'S','A 底，回撤不到大盘一半还跑赢，升一档'],[f({ret:.12,mdd:.04,iret:.2}),'A','没跑赢大盘不升'],
   [f({ret:.12,mdd:.04,mmdd:.03,iret:0}),'A','大盘几乎没回撤时不算「不到一半」'],[f({ret:.12,liqs:1}),'B','强平降一档'],[f({ret:.12,stars:16}),'SS','16 颗星升两档'],[f({ret:.12,stars:7}),'A','7 颗星不升'],
   [f({ret:.12,stars:99}),'SS','星星最多升两档'],[f({ret:2,mdd:.9,broke:true}),'F','账户归零是 F'],[f({ret:2,mdd:.02,iret:.05,stars:16}),'SSS','最高就是 SSS'],[f({ret:-.3,mdd:.6}),'F','E 底再降三档，最低就是 F']]});
 for(const[g,want,why]of gr)ok(g===want,'评级：'+why+'（'+g+'，应为 '+want+'）');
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
  await closeAll();if(await p.isVisible('#modal.on'))await p.evaluate(()=>document.getElementById('modal').classList.remove('on'));
  if(!st.closed&&st.day!==day){day=st.day;
   const r=await p.evaluate(()=>{const B=__bri,G=B.G,M=B.M;const rnd=(a)=>a[Math.floor(Math.random()*a.length)];const log=[];
    try{const i=Math.random()<.2?M.E:Math.floor(Math.random()*M.N);
     if(Math.random()<.5)log.push(B.buyStock(i,Math.max(1,Math.floor(B.buyPower()*.08/B.spot(i)))).msg);
     if(Math.random()<.15){const j=Math.floor(Math.random()*M.N);log.push(B.sellStock(j,Math.max(1,Math.floor(B.equity()*.05/B.spot(j)))).msg)}
     const held=Object.keys(G.st);if(held.length&&Math.random()<.4){const j=+rnd(held);log.push(B.tradeStock(j,-G.st[j].q).msg)}
     const fe=B.listedFut();if(Math.random()<.3)log.push(B.tradeFut(rnd(fe),Math.random()<.5?1:-1).msg);
     if(Math.random()<.15){for(const e of Object.keys(G.fut))log.push(B.tradeFut(+e,-G.fut[e].q).msg)}
     if(Math.random()<.3){const j=Math.floor(Math.random()*M.N),t=Math.random()<.5?'lmt':'stp',sd=Math.random()<.5?1:-1,dn=(t==='lmt')===(sd>0);log.push(B.placeOrder({k:'s',i:j,side:sd,q:1+Math.floor(Math.random()*60),type:t,px:+(B.spot(j)*(dn?.97:1.03)).toFixed(2)}).msg)}
     if(Math.random()<.15){const e=rnd(fe),t=Math.random()<.5?'lmt':'stp',sd=Math.random()<.5?1:-1,dn=(t==='lmt')===(sd>0);log.push(B.placeOrder({k:'f',e,side:sd,q:1,type:t,px:Math.round(B.futPx(e)*(dn?.985:1.015)*4)/4}).msg)}
     if(G.orders.length&&Math.random()<.2)log.push(B.cancelOrder(rnd(G.orders).id).msg);
     if(Math.random()<.06){const id=rnd(['tip','ticket','value','insure','risk','quant','lawyer']);log.push(B.buyItem(id,id==='value'?Math.floor(Math.random()*M.N):undefined).msg)}
     if(G.gear.quant&&!(G.bot&&G.bot.on)&&Math.random()<.2)log.push(B.startBot({prog:Math.random()<.5?'grid':'dca',i:Math.random()<.5?M.E:Math.floor(Math.random()*M.N),cap:.1,pre:Math.floor(Math.random()*3)}).msg);
     const oe=B.listedOpt();if(Math.random()<.35){const u=Math.random()<.5?M.N:Math.floor(Math.random()*M.N);const{ks}=B.strikesFor(u);log.push(B.tradeOpt(u,Math.random()<.5?'C':'P',rnd(ks),rnd(oe),Math.random()<.75?1:-1).msg)}
    }catch(e){return{err:e.message+' '+e.stack}}
    return{eq:B.equity(),log}});
   if(r.err)ok(false,'交易出错 第'+day+'天 '+r.err);
   ok(Number.isFinite(r.eq),'第'+day+'天总资产有限');
   await closeAll();const tab=tabs[day%tabs.length];await p.click(`#tabs [data-tab=${tab}]`,{timeout:5000}).catch(()=>{});
   if(day%17===0){await closeAll();await p.click('#tabs [data-tab=market]');await p.click('table.q tbody tr');await p.waitForTimeout(30);await p.click('[data-act=cmode][data-m=k60]').catch(()=>{});}
   if(day%23===0){await closeAll();await p.click('#tabs [data-tab=market]');await p.click('table.q tbody tr');await p.click('[data-act=obuy]');await p.waitForSelector('#sheet.on');await p.click('[data-act=qfrac][data-f="0.25"]');await p.click('[data-act=sgo]');await p.waitForTimeout(30);await closeAll();if(await p.isVisible('#sheet.on'))await p.click('#veil',{timeout:3000}).catch(()=>p.evaluate(()=>document.getElementById('veil').click()))}
  }
  await p.evaluate(()=>{const B=__bri;B.skipToClose()});
  const inv=await p.evaluate(()=>{const B=__bri,G=B.G;const bad=[];if(!Number.isFinite(G.cash))bad.push('cash');
   for(const e in G.fut)if(+e<G.day||(+e===G.day&&G.closed))bad.push('过期期货 '+e);for(const k in G.opt)if(G.opt[k].e<G.day||(G.opt[k].e===G.day&&G.closed))bad.push('过期期权 '+k);
   for(const i in G.st)if(!G.st[i].q||!Number.isFinite(G.st[i].avg))bad.push('持仓 '+i);
   if(G.bot&&!(G.bot.cost<=G.bot.cap*1.02+1&&G.bot.q>=0))bad.push('量化机超出了分给它的钱 '+JSON.stringify({cost:G.bot.cost,cap:G.bot.cap,q:G.bot.q}));if(!(G.cash>-1e9))bad.push('现金');
   for(const o of G.orders){if(!(o.q>0&&o.px>0))bad.push('挂单 '+JSON.stringify(o));if(o.k==='f'&&(o.e<G.day||(o.e===G.day&&G.closed)))bad.push('过期合约的挂单 '+o.e)}
   if(G.closed&&!Number.isFinite(G.eq[G.day]))bad.push('eq');if(!(G.units>0)||!Number.isFinite(B.perfEq()))bad.push('份额 / 净值');if(G.closed&&!Number.isFinite(G.aum[G.day]))bad.push('规模');return bad});
  ok(inv.length===0,'不变式 第'+day+'天：'+inv.join(','));
  if(fails.length>8)break;
 }
 const end=await p.evaluate(()=>{const G=__bri.G;return{over:G.over,day:G.day,res:G.result,trades:G.trades.length,liqs:G.liqs}});
 ok(end.over,'对局结束');ok(end.res&&Number.isFinite(end.res.fin)&&Number.isFinite(end.res.ret),'结算结果有限');
 ok(await p.isVisible('#scr-end'),'结算屏可见');ok(await p.isVisible('.stmt .stamp'),'对账单上盖了评级章');
 {const cl=await p.evaluate(()=>{const r=__bri.G.result||{},b=document.getElementById('end-body').textContent;return{client:r.client,ret:r.ret,fin:r.fin,nav:r.nav,flows:__bri.G.flows.length,b:/期末规模/.test(b)&&/规模增长/.test(b)&&/净值收益/.test(b)&&/按规模增长/.test(b)}});
  ok(cl.client===1&&cl.b&&Math.abs(cl.ret-(cl.fin/1e6-1))<1e-9&&cl.flows>0,'代客理财的对账单：期末规模、规模增长、净值收益，评级按规模增长 '+JSON.stringify(cl))}
 {const sp=await p.evaluate(()=>({spent:__bri.G.shop.spent,line:/商场消费/.test(document.getElementById('end-body').textContent)}));ok(!sp.spent||sp.line,'机器人在商场花了钱，对账单上有「商场消费」 '+JSON.stringify(sp))}
 await p.evaluate(()=>{__bri.SET.mode='self';localStorage.setItem('bri-set-v1',JSON.stringify(Object.assign({},__bri.SET,{mode:'self'})))});
 // ㉑ 对账单：评级拆开写（最终那一行就是结果里的评级），章上盖交易风格，风格图画出来了；结算屏上不许挂着周报 / 技能窗
 await p.waitForTimeout(200);
 const stm=await p.evaluate(()=>{const r=__bri.G.result,$=s=>document.querySelector(s),c=$('#cv-sty');let px=0;if(c){const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;for(let i=3;i<d.length;i+=4)if(d[i])px++}
  return{g:r.g,style:r.style,steps:(r.steps||[]).length,rows:document.querySelectorAll('.st-g>div').length,fin:($('.st-g .fin')||{}).textContent||'',stamp:($('.stmt .stamp span')||{}).textContent||'',px,modal:$('#modal').classList.contains('on')}});
 ok(stm.g&&stm.fin.includes(stm.g)&&stm.rows===stm.steps+2,'对账单把评级拆开写，最后一行是最终评级 '+JSON.stringify(stm));ok(stm.style&&stm.stamp===stm.style,'章上盖的是交易风格 '+stm.stamp);
 ok(stm.px>500,'风格图画出来了（'+stm.px+' 个像素）');ok(!stm.modal,'结算屏上没有挂着的窗口');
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
 // ⑳ 周任务和技能，走真入口：只拿现金的一周「现金为王」完成、给 1 颗星；什么都不拿「鸡蛋分篮」没完成、不给星；
 //    周五收盘弹周报，点哪张卡下周就是哪个任务（从下周一算），点 × 就是第一张；攒到 5 颗星，周报关了接着弹技能，挑了就生效
 const wk1=await p.evaluate(()=>{const B=__bri;B.SET.pauseMajor=false;B.SET.events=false;B.startGame(5151,'consumer','normal',false);document.getElementById('modal').classList.remove('on');
  B.setMission('cash');B.openDay(1);const G=B.G;let g=0;while(G.misLog.length<1&&g++<30)B.skipToClose();return{log:G.misLog[0],stars:G.stars,closed:G.closed,wm:G.wm}});
 ok(wk1.log&&wk1.log.id==='cash'&&wk1.log.ok&&wk1.stars===1,'只拿现金的一周：现金为王完成，得 1 颗星 '+JSON.stringify(wk1.log)+' ★'+wk1.stars);ok(wk1.closed&&!wk1.wm,'周五收盘这周的任务结算掉了');
 await p.waitForSelector('#modal.on');ok(/周报/.test(await p.textContent('#modal .wt')),'周五收盘弹周报');
 let mids=await p.$$eval('#modal .misc',a=>a.map(e=>e.dataset.id));ok(mids.length===3,'周报给三个下周的任务 '+mids);
 if(mids.length===3)await p.click(`#modal .misc[data-id=${mids[1]}]`);
 const wk2=await p.evaluate(()=>{const G=__bri.G;return{wm:G.wm,day:G.day,on:document.getElementById('modal').classList.contains('on')}});
 ok(wk2.wm&&wk2.wm.id===mids[1]&&wk2.wm.d0===wk2.day+1&&!wk2.on,'点哪张卡下周就是哪个任务 '+JSON.stringify(wk2));
 const wk3=await p.evaluate(()=>{const B=__bri,G=B.G;B.setMission('diverse');const s0=G.stars;let g=0;while(G.misLog.length<2&&g++<30)B.skipToClose();return{log:G.misLog[1],s0,stars:G.stars}});
 ok(wk3.log&&wk3.log.id==='diverse'&&!wk3.log.ok&&wk3.stars===wk3.s0,'什么都不拿：鸡蛋分篮没完成、不给星 '+JSON.stringify(wk3));
 await p.waitForSelector('#modal.on');mids=await p.$$eval('#modal .misc',a=>a.map(e=>e.dataset.id));await p.click('#modal .wt [data-act=mclose]');
 ok(await p.evaluate(()=>__bri.G.wm&&__bri.G.wm.id)===mids[0],'点 × 关掉周报，下周就是第一张');
 const pk1=await p.evaluate(()=>{const B=__bri,G=B.G;G.stars=4;B.setMission('cash');const n=G.misLog.length;let g=0;while(G.misLog.length<n+1&&g++<30)B.skipToClose();return{stars:G.stars,pend:G.perkPend}});
 ok(pk1.stars===5&&pk1.pend===1,'攒到 5 颗星，攒下一个技能 '+JSON.stringify(pk1));
 await p.waitForSelector('#modal.on');await p.click('#modal .misc');
 ok(await p.isVisible('#modal.on')&&/技能/.test(await p.textContent('#modal .wt')),'周报关掉接着弹技能');
 {const pid=await p.$eval('#modal .misc',e=>e.dataset.id).catch(()=>null);if(pid)await p.click('#modal .misc');
  const pk2=await p.evaluate(pid=>{const G=__bri.G;return{has:G.perks[pid]===1,pend:G.perkPend,on:document.getElementById('modal').classList.contains('on')}},pid);
  ok(pid&&pk2.has&&pk2.pend===0&&!pk2.on,'挑了的技能生效，窗口关掉 '+pid+' '+JSON.stringify(pk2))}
 // 技能的效果写死成「减半」；「现金为王」不认卖空拿到的钱（不然做空就能凑够三成现金）
 const pe=await p.evaluate(()=>{const B=__bri,G=B.G,M=B.M,keep=G.perks;let i=0;while(i<M.N&&B.stHalted(i))i++;
  const e=B.listedOpt()[1],K=B.strikesFor(M.N).atm;G.perks={};const f0=B.feeMul(),b0=B.borrowRate(i),q0=B.optQuote(M.N,'C',K,e,G.day,40);
  G.perks={vip:1,cheap:1,mm:1};const f1=B.feeMul(),b1=B.borrowRate(i),q1=B.optQuote(M.N,'C',K,e,G.day,40);G.perks=keep;
  B.startGame(6161,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);let a=0;while(B.stHalted(a)||B.noBorrow(a))a++;let c=a+1;while(B.stHalted(c)||B.noBorrow(c))c++;
  B.buyStock(a,Math.floor(B.equity()*.8/B.spot(a)));B.sellStock(c,Math.floor(B.equity()*.2/B.spot(c)));
  return{f:f1/f0,b:b1/b0,s0:q0.ask-q0.bid,s1:q1.ask-q1.bid,cash:B.holdings().cash,short:B.G.st[c]&&B.G.st[c].q}});
 ok(Math.abs(pe.f-.5)<1e-9&&Math.abs(pe.b-.5)<1e-9,'技能：佣金、借券费减半 '+JSON.stringify(pe));ok(pe.s1<pe.s0*.8,'技能：期权价差变窄 '+pe.s0+' → '+pe.s1);
 ok(pe.short<0&&pe.cash<.3,'八成仓位再卖空两成：现金还是两成，不够「现金为王」（'+pe.cash.toFixed(2)+'）');
 // 周报开着、还攒着一个技能的时候一局结束了：对账单上面不许弹出技能窗
 const eq=await p.evaluate(()=>{const B=__bri;B.G.perkPend=1;B.UI.weekly({def:B.MIS[0],ok:false,w:{ret:0,iret:0}});const a=document.getElementById('modal').classList.contains('on');
  B.endGame();return{a,b:document.getElementById('modal').classList.contains('on'),end:document.getElementById('scr-end').classList.contains('on')}});
 ok(eq.a&&eq.end&&!eq.b,'周报开着时一局结束：结算屏上不弹技能窗 '+JSON.stringify(eq));
 // ㉔ 肉鸽那一层。每周三个任务里正好一个附送内幕；完成它（加「情报网」再多一张）拿到内幕；拆开的内幕指向接下来几天真要发生的公司大事，
 //    方向和那条新闻的冲击一致，行情列表挂「内幕利好 / 利空」，事情发生了就摘掉；换一批花 1 颗星（「人脉广」每周第一次免费）；
 //    技能池按稀有度抽、不给已有的；技能效果（复利、期权专精、线人、对赌、逆向、止损纪律、保险丝、天鹅雷达）；七件事件的每个选项；
 //    周报关了接着弹事件，× 是默认选项
 const rg=await p.evaluate(()=>{const B=__bri,T=B.T,TT=T+1,o={};B.SET.pauseMajor=false;B.SET.events=false;
  const fresh=(seed,era)=>{B.startGame(seed,era||'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.setMission('cash');B.openDay(1);return B.G};
  const toFri=G=>{let g=0;do{B.skipToClose()}while(!(G.closed&&(G.day>=B.DAYS||B.dOf(G.day+1).wk!==B.dOf(G.day).wk))&&g++<50)};
  let G=fresh(8181);o.offers=[];for(let w=0;w<6;w++){const wk=B.dOf(1).wk+w,off=B.misOffer(wk);o.offers.push(off.filter(m=>m.intel).length)}
  // 完成一个带内幕的任务：挑「现金为王」那张带内幕的周，只拿现金
  let wk=B.dOf(1).wk,k=0;G.wm=null;for(;k<20;k++){const off=B.misOffer(wk+k);if(off.some(m=>m.id==='cash'&&m.intel))break}
  o.intelWeek=k<20;let gg=0;while(B.dOf(G.closed?G.day+1:G.day).wk<wk+k&&gg++<200)B.skipToClose();G.perks.intelnet=1;B.setMission('cash');o.wmIntel=G.wm.intel;const i0=G.intel;toFri(G);
  o.gotIntel=G.intel-i0;delete G.perks.intelnet;
  // 拆开一张
  G.intel=1;const seen=G.seen,h0=G.heat,tip=B.openIntel(),n=tip&&!tip.none?B.M.news[tip.k]:null;
  o.tip=n?{fut:tip.k>seen,win:tip.d>=G.day&&tip.d<=G.day+15,dir:Math.sign(n.j)===tip.dir,sym:n.syms[0]===tip.i,left:G.intel,heat:G.heat-h0,kind:n.kind}:{none:1};o.tipI=n?tip.i:-1;o.tipK=n?tip.k:1e9;
  // 换一批
  const wk2=B.dOf(G.day+1).wk;B.UI.offerWk=wk2;B.UI.offer=B.misOffer(wk2);const before=B.UI.offer.map(m=>m.id).join();G.stars=3;const r1=B.rerollMis();
  o.rr={ok:r1,stars:G.stars,changed:B.UI.offer.map(m=>m.id).join()!==before,cnt:G.rr[wk2]};G.stars=0;o.rr.broke=B.rerollMis();G.perks.network=1;o.rr.free=B.rerollMis();o.rr.free2=B.rerollMis();delete G.perks.network;
  // 技能池：不给已有的；传说比普通少见
  let r3=0,r1c=0,owned=0;for(let s2=1;s2<=300;s2++){G.seed=s2*7+1;G.perks={vip:1,disc:1};for(const p of B.perkOffer()){if(G.perks[p.id])owned++;if(p.r===3)r3++;if(p.r===1)r1c++}}o.pool={r3,r1c,owned};G.perks={};
  // 技能效果
  G.intel=0;B.gainPerk('mole');o.mole=G.intel;const st0=G.stars;B.gainPerk('gambler');o.gamb=G.stars-st0;
  return o});
 ok(rg.offers.every(x=>x===1),'每周三个任务里正好一个附送内幕 '+rg.offers);
 ok(rg.intelWeek&&rg.wmIntel===1&&rg.gotIntel===2,'完成带内幕的任务拿到内幕，情报网再多一张（'+rg.gotIntel+'）');
 ok(rg.tip.fut&&rg.tip.win&&rg.tip.dir&&rg.tip.sym&&rg.tip.left===0&&rg.tip.heat===0,'拆开的内幕指向还没发生的公司大事，方向对得上；拆开内幕不加关注 '+JSON.stringify(rg.tip));
 ok(rg.rr.ok&&rg.rr.stars===2&&rg.rr.changed&&rg.rr.cnt===1&&!rg.rr.broke&&rg.rr.free&&!rg.rr.free2,'换一批：花 1 颗星；没星换不了；人脉广每周第一次免费 '+JSON.stringify(rg.rr));
 ok(rg.pool.owned===0&&rg.pool.r3>0&&rg.pool.r3*2.5<rg.pool.r1c/9,'技能池不给已有的，传说远比普通少见（三百次里传说 '+rg.pool.r3+' 次，九张普通平均 '+(rg.pool.r1c/9).toFixed(0)+' 次）');
 ok(rg.mole===2&&rg.gamb===4,'线人马上两张内幕，对赌协议马上 4 颗星 '+rg.mole+' '+rg.gamb);
 // 内幕的小牌：行情列表上挂着，事情发生了就摘掉
 await closeAll();await p.click('#tabs [data-tab=market]');if(await p.isVisible('[data-act=back]'))await p.click('[data-act=back]');
 {const f1=await p.evaluate(i=>(document.getElementById('q-f'+i)||{}).textContent||'',rg.tipI);
  await p.evaluate(k=>{const B=__bri;let g=0;while(B.G.seen<k&&!B.G.over&&g++<400)B.skipToClose()},rg.tipK);await closeAll();await p.click('#tabs [data-tab=pf]');await p.click('#tabs [data-tab=market]');
  const f2=await p.evaluate(i=>(document.getElementById('q-f'+i)||{}).textContent||'',rg.tipI);ok(/内幕利[好空]/.test(f1)&&!/内幕/.test(f2),'行情列表挂着内幕小牌，事情发生了就摘掉：「'+f1+'」→「'+f2+'」')}
 const rg2=await p.evaluate(()=>{const B=__bri,T=B.T,o={};B.SET.pauseMajor=false;B.SET.events=false;
  const fresh=(seed,era)=>{B.startGame(seed,era||'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.setMission('cash');B.openDay(1);return B.G};
  const toFri=G=>{let g=0;do{B.skipToClose()}while(!(G.closed&&(G.day>=B.DAYS||B.dOf(G.day+1).wk!==B.dOf(G.day).wk))&&g++<50)};
  // 复利：同一个种子、全拿现金，一天的利息翻倍
  let G=fresh(9191);B.skipToClose();const a=G.cash-1e6;G=fresh(9191);G.perks.compound=1;B.skipToClose();o.comp=(G.cash-1e6)/a;
  // 期权专精：买一张期权不收佣金
  const e=B.listedOpt()[0],K=B.strikesFor(B.M.N).atm;B.openDay(G.day+1);const q=B.optQuote(B.M.N,'C',K,e);G.perks.optpro=1;B.tradeOpt(B.M.N,'C',K,e,1);o.optFee=-G.trades[G.trades.length-1].amt-q.ask*100;
  // 对赌：没完成扣 1 颗星；逆向：两头下注完成多给 1 颗
  G=fresh(9292);G.perks.gambler=1;G.stars=3;G.starHi=3;B.setMission('diverse');toFri(G);o.gambFail=G.misLog[G.misLog.length-1].s;
  G=fresh(9393);G.perks.contrarian=1;let x=0;while(B.stHalted(x)||B.noBorrow(x))x++;let y=x+1;while(B.stHalted(y)||B.noBorrow(y))y++;B.buyStock(x,10);B.sellStock(y,10);B.setMission('hedge');toFri(G);o.contra=G.misLog[G.misLog.length-1];
  // 止损纪律：盘中穿过按触发价成交
  G=fresh(7373);G.perks.disc=1;let sI=-1,px=0;for(let i=0;i<B.M.N&&sI<0;i++){if(B.stHalted(i))continue;const p0=B.spot(i);let mn=1e9;for(let t=1;t<=T;t++)mn=Math.min(mn,B.M.px[i][1*(T+1)+t]);if(mn<p0*.99){sI=i;px=Math.round((p0+mn)/2*100)/100}}
  B.buyStock(sI,50);B.placeOrder({k:'s',i:sI,side:-1,q:50,type:'stp',px});while(!G.closed&&G.orders.length)B.step();o.disc={px,fill:G.trades[G.trades.length-1].px};
  // 保险丝：满仓期货、现金打掉九成 —— 这一下不强平、改成追保；第二天 10:30 还没降下来再强平
  G=fresh(777,'crisis');G.perks.fuse=1;const fe=B.listedFut()[0];while(B.tradeFut(fe,1).ok);G.cash-=G.cash*.9;const l0=G.liqs;B.step();o.fuse={liq:G.liqs-l0,used:G.fuseUsed,mcall:!!G.mcall,over:G.over};
  let gg=0;while(!G.over&&G.liqs===l0&&gg++<400)B.step();o.fuse.later=G.liqs-l0||G.over?1:0;o.fuse.day=G.day;
  // 天鹅雷达：前一天收盘收到预警
  for(let s2=1;s2<80&&!o.radar;s2++){const M0=B.genMarket(s2*53+9,'crisis','normal');const w=M0.swans.find(z=>z.d>=4&&z.d<=40);if(!w)continue;
   G=fresh(s2*53+9,'crisis');G.perks.radar=1;let g3=0;while(!(G.day===w.d-1&&G.closed)&&!G.over&&g3++<200)B.skipToClose();o.radar={toast:document.getElementById('toasts').textContent,d:w.d,day:G.day}}
  return o});
 await closeAll();
 ok(Math.abs(rg2.comp-2)<1e-6,'复利：现金利息翻倍（'+rg2.comp+'）');ok(Math.abs(rg2.optFee)<1e-9,'期权专精：买期权不收佣金（'+rg2.optFee+'）');
 ok(rg2.gambFail===-1,'对赌协议：没完成的周任务扣 1 颗星（'+rg2.gambFail+'）');ok(rg2.contra&&rg2.contra.ok&&rg2.contra.s===3,'逆向投资者：两头下注完成多给 1 颗星 '+JSON.stringify(rg2.contra));
 ok(Math.abs(rg2.disc.fill-rg2.disc.px)<1e-9,'止损纪律：盘中穿过按触发价成交 '+JSON.stringify(rg2.disc));
 ok(rg2.fuse.liq===0&&rg2.fuse.used===1&&rg2.fuse.mcall&&rg2.fuse.later===1,'保险丝：第一次不强平、改成追保，过了期限照样强平 '+JSON.stringify(rg2.fuse));
 ok(rg2.radar&&/天鹅雷达/.test(rg2.radar.toast),'天鹅雷达：前一天收盘收到预警 '+JSON.stringify(rg2.radar));
 // 六件事件的每个选项（都在一个周五收盘、给下周用）；证交会的问询函也在这一个周五收盘
 const ev=await p.evaluate(()=>{const B=__bri,o={};B.SET.pauseMajor=false;B.SET.events=false;B.startGame(4141,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.setMission('cash');B.openDay(1);
  const G=B.G;let g=0;while(!(G.closed&&B.dOf(G.day+1).wk!==B.dOf(G.day).wk)&&g++<50)B.skipToClose();const nw=B.dOf(G.day+1).wk,E=id=>B.EVENTS.find(e=>e.id===id);
  const run=(id,k)=>{G.evPend={id,wk:nw};const c0=G.cash,i0=G.intel,h0=G.heat,s0=G.stars,p0=Object.keys(G.perks).length;const msg=B.applyEvent(E(id),k);
   return{cash:Math.round(G.cash-c0),intel:G.intel-i0,heat:G.heat-h0,stars:G.stars-s0,perks:Object.keys(G.perks).length-p0,pend:G.evPend,msg}};
  o.dinner=run('dinner',0);o.dinner1=run('dinner',1);o.product=run('product',0);o.tv=run('tv',0);o.server=run('server',0);o.server1=run('server',1);o.tipster=run('tipster',0);o.mentor=run('mentor',0);
  G.heat=4;G.secPend={k:'inq',wk:nw,r:.3};o.inq0=B.applySec(0);o.inqHeat=G.heat;o.fx=JSON.parse(JSON.stringify(G.fx));o.nw=nw;
  const f0=B.feeMul();B.skipToClose();o.feeX=B.feeMul()/(G.fx.feeWk===B.dOf(G.day).wk?1:NaN);const keep=G.fx.feeWk;G.fx.feeWk=null;o.feeRatio=o.feeX/B.feeMul();G.fx.feeWk=keep;
  o.block=B.buyStock(0,1).msg;
  while(G.tick<B.T&&B.buyStock(0,1).ok===0&&G.tick<12)B.step();o.unblockTick=G.tick;const e=B.listedOpt()[0];o.noOpt=B.tradeOpt(B.M.N,'C',B.strikesFor(B.M.N).atm,e,1).msg;return o});
 await closeAll();
 ok(ev.dinner.intel===1&&ev.dinner.heat===1&&ev.dinner1.intel===0&&ev.dinner.pend===null,'饭局：听他说 = 一张内幕、关注 +1；只叙旧什么都不发生');
 ok(ev.product.cash===-20000&&ev.product.perks===1,'结构化产品：花 $20,000 拿一个技能 '+JSON.stringify(ev.product));
 ok(ev.tv.stars===2&&ev.fx.feeWk===ev.nw&&Math.abs(ev.feeRatio-2)<1e-9,'财经节目：马上 2 颗星，下周佣金翻倍（'+ev.feeRatio+'）');
 ok(ev.server1.cash===-3000&&/系统升级/.test(ev.block)&&ev.unblockTick>=12,'系统升级：下周一 10:30 前下不了单（或者花 $3,000）'+ev.block+' '+ev.unblockTick);
 ok(ev.tipster.cash===-5000&&ev.mentor.cash===-2000&&ev.fx.bonusWk===ev.nw,'神秘网友 $5,000、老前辈 $2,000 换下周多一颗星');
 ok(ev.inqHeat===2&&ev.fx.noOptWk===ev.nw&&/证交会/.test(ev.noOpt),'证交会问询函：配合调查，下周不能碰期权、关注 −2 '+ev.noOpt);
 // 界面：周报关了接着弹事件，× 是默认选项
 {await closeAll();const sd=await p.evaluate(()=>{const B=__bri;B.SET.events=true;for(let s2=1;s2<200;s2++){B.startGame(s2*17+3,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.setMission('cash');B.openDay(1);
   const G=B.G;let g=0;while(!(G.closed&&B.dOf(G.day+1).wk!==B.dOf(G.day).wk)&&g++<50)B.skipToClose();if(G.evPend)return{id:G.evPend.id,seed:s2*17+3};}return null});
  ok(!!sd,'找得到第一周末尾就有事件的种子');
  if(sd){await p.waitForSelector('#modal.on');await p.click('#modal .misc');await p.waitForTimeout(60);const t=await p.isVisible('#modal.on')?(await p.textContent('#modal .wt')):'';const has=!!(await p.$('[data-act=pickev]'));
   if(await p.isVisible('#modal.on'))await p.click('#modal .wt [data-act=mclose]');const r=await p.evaluate(()=>{const G=__bri.G,l=G.evLog[G.evLog.length-1]||{};return{l,pend:G.evPend,def:(__bri.EVENTS.find(e=>e.id===l.id)||{}).def}});
   ok(has&&/\.txt/.test(t)&&r.l&&r.l.id===sd.id&&r.l.k===r.def&&r.pend===null,'周报关了接着弹事件，× 就是默认选项 '+t+' '+JSON.stringify(r))}}
 await closeAll();
 // ㉕ 客户资金（代客理财）。规则写死在门里：近四周跑赢大盘 10 个点 → 加 5%（封顶）；回撤比大盘多 23 个点 → 赎回 12%（封顶）；
 //    跑输大盘 10 个点 → 赎回 3%；一周比大盘差 5 个点 → 再走 2%；跟大盘一模一样 → 不进不出。
 //    账按份额记：申购不改净值；赎回现金不够就卖股票（成交记录写「赎回」），净值只差一点滑点；大盘一样跌的时候客户不走；
 //    之后每天收盘记的是净值口径（不是规模）；自营模式里净值口径就是总资产
 const cf=await p.evaluate(()=>{const B=__bri,o={},F=(a,b,c)=>{const r=B.flowRate(a,b,c,.5);return[+r.x.toFixed(4),r.why]};
  o.rate=[F(.1,0,0),F(0,.23,0),F(-.1,0,0),F(0,0,-.05),F(0,0,0)];
  B.SET.pauseMajor=false;B.SET.events=false;B.startGame(6464,'consumer','normal',false);document.getElementById('modal').classList.remove('on');const G=B.G;G.client=1;B.setMission('cash');B.openDay(1);
  o.self=null;let g=0;while(!(G.closed&&B.dOf(G.day+1).wk!==B.dOf(G.day).wk&&G.day>=10)&&g++<80)B.skipToClose();const d=G.day,nav=()=>B.equity()/G.units;
  // 申购：近四周净值涨 10%、大盘不动，回撤都是 0
  G.peak=G.eq[d];G.ipeak=G.idx[d];G.eq[d-5]=G.eq[d];G.idx[d-5]=G.idx[d];G.wkEnd=d-5;const k4=Math.max(0,d-20);G.eq[k4]=G.eq[d]/1.1;G.idx[k4]=G.idx[d];
  const n0=nav(),a0=B.equity(),f1=B.clientFlow(d);o.inflow={amt:f1&&f1.amt,why:f1&&f1.why,navd:nav()-n0,aum:B.equity()-a0};
  // 赎回：九成仓位买股票，净值从高点回撤 23%、大盘没回撤 —— 现金不够付赎回，要卖股票
  for(let i=0;i<6;i++){if(!B.stHalted(i))B.buyStock(i,Math.floor(B.equity()*.15/B.spot(i)))}G.eq[d]=B.perfEq();G.peak=G.eq[d]/(1-.23);G.ipeak=G.idx[d];G.eq[k4]=G.eq[d];G.eq[d-5]=G.eq[d];
  const n1=nav(),c1=G.cash,nt=G.trades.length,f2=B.clientFlow(d);o.out={amt:f2&&f2.amt,cash0:Math.round(c1),cash:Math.round(G.cash),navd:(nav()-n1)/n1,sold:G.trades.slice(nt).filter(x=>/^赎回/.test(x.desc)).length};
  // 大盘一样跌：两边都回撤 23%，客户不走
  G.ipeak=G.idx[d]/(1-.23);G.eq[k4]=G.eq[d];G.idx[k4]=G.idx[d];const f3=B.clientFlow(d);o.same=f3?f3.amt:0;o.sameAum=B.equity();
  // 之后每天收盘记的是净值口径
  B.skipToClose();B.skipToClose();o.series=Math.abs(G.eq[G.day]-B.perfEq())<1e-6&&Math.abs(B.perfEq()-B.equity())>1;
  B.startGame(6565,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);B.buyStock(0,10);o.self=B.perfEq()===B.equity()&&B.G.client===0;
  return o});
 const want=[[.05,'跑赢大盘'],[-.12,'回撤比大盘大太多'],[-.03,'跑输大盘太多'],[-.02,'这周比大盘差太多'],[0,null]];
 cf.rate.forEach((r,k)=>ok(Math.abs(r[0]-want[k][0])<1e-9&&(!want[k][1]||r[1]===want[k][1]),'客户进出的规则 #'+(k+1)+'：'+r.join(' ')+'（应为 '+want[k].join(' ')+'）'));
 ok(cf.inflow.amt>0&&cf.inflow.why==='跑赢大盘'&&Math.abs(cf.inflow.navd)<1e-12&&Math.abs(cf.inflow.aum-cf.inflow.amt)<1e-6,'申购：规模多了这笔钱，净值一点不变 '+JSON.stringify(cf.inflow));
 ok(cf.out.amt<0&&cf.out.sold>0&&cf.out.cash>=-1&&cf.out.cash0< -cf.out.amt&&Math.abs(cf.out.navd)<.003,'赎回：现金不够就卖股票，净值只差一点滑点 '+JSON.stringify(cf.out));
 ok(Math.abs(cf.same)<=.0051*cf.sameAum,'大盘一样跌的时候客户不走（只剩每周那一点随机的进出，不超过规模的 0.5%）：'+cf.same);ok(cf.series,'代客理财每天收盘记的是净值口径，不是规模');ok(cf.self,'自营模式里净值口径就是总资产');
 await closeAll();
 // ㉖ 商场。能花的钱是现金和可用保证金里小的那个；买东西扣现金、算进收益，但不算回撤（风控线不动）；内幕每周限两张、第二张翻倍、下周重置；
 //    分析师报告和「研究所的朋友」一个口径；估值报告的数就是市场里记的那一份；换任务券先于星星用；律师打点只在被盯着时卖；猎头每次贵一半；
 //    保证金保险挡一次盘中强平、一次只能有一张；借券优先权让借不到券的股票能空；风控软件 Lv1 仓位跟一笔 -8% 的止损、数量跟着变、平掉就撤；
 //    Lv2 杠杆超过 2.5 倍按比例减到 2 倍左右；量化交易机的网格买在格子上、涨回上一格卖（每一圈都赚）、不超出分给它的钱、跌穿最低一格就停；定投每周一份、买完就停
 const sh=await p.evaluate(()=>{const B=__bri,o={};B.SET.pauseMajor=false;B.SET.events=false;
  const fresh=(seed,era)=>{B.startGame(seed,era||'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.setMission('cash');B.openDay(1);return B.G};
  // 能花的钱：空到保证金用光（现金很多、可用保证金几乎没有），能花的是小的那个，比它贵、比现金便宜得多的东西也买不了；
  // 反过来只买不借（可用保证金比现金多），能花的就是现金
  let G=fresh(3130);{const H=B.htbList();let i=0;while(H.includes(i)||B.stHalted(i))i++;B.sellStock(i,Math.floor(B.equity()*1.9/B.spot(i)));let k=0;while(B.sellStock(i,10).ok&&k++<4000);
   const sp=B.spendable(),cash=G.cash,av=B.avail(),r=B.buyItem('tip');o.sp={eq:sp===Math.min(cash,av),lt:sp<cash/10,sp,cash,buy:r.ok}}
  G=fresh(3134);{let j=0;while(B.stHalted(j))j++;B.buyStock(j,Math.floor(B.equity()*.5/B.spot(j)));o.sp2={sp:B.spendable(),cash:G.cash,av:B.avail()}}
  G=fresh(3131);const c0=G.cash;
  const r1=B.buyItem('tip'),r2=B.buyItem('tip'),r3=B.buyItem('tip');o.tip={p1:r1.price,p2:r2.price,ok3:r3.ok,msg3:r3.msg,intel:G.intel,paid:c0-G.cash};o.rk=B.riskNow().dd;
  B.skipToClose();o.dd={mdd:G.mdd,gap:G.eqx[G.day]-G.eq[G.day],hit:G.ddHit};
  let g=0;const w1=B.dOf(G.day).wk;while((G.closed||B.dOf(G.day).wk===w1)&&g++<30)B.skipToClose();o.tipNext=B.buyItem('tip').price;
  const L=B.reportList();o.repWin={win:L.every(j=>B.nextEarn(j).rd-G.day<=B.RPT_DAYS),far:[...Array(B.M.N).keys()].filter(j=>{const ne=B.nextEarn(j);return ne&&ne.rd-G.day>B.RPT_DAYS}).length};
  if(L.length){const i=L[0],rf=B.reportFor(i),r=B.buyItem('report',i);o.rep={ok:r.ok,good:(G.tips[i+':'+rf.d]||{}).good,want:B.tipGood(i,rf.d),again:B.reportList().includes(i)}}else o.rep={none:1};
  {const i=2,d=G.closed?G.day:G.day-1,r=B.buyItem('value',i);o.val={ok:r.ok,g:G.vals[i]&&G.vals[i].g,want:Math.exp(B.M.fvg[i][d])-1}}
  G.stars=3;B.buyItem('ticket');const wk=B.dOf(G.closed?G.day+1:G.day).wk;B.UI.offerWk=wk;B.UI.offer=B.misOffer(wk);o.tix={ok:B.rerollMis(),tix:G.rrTix,stars:G.stars};
  G.heat=0;o.law0=B.buyItem('lawyer').ok;G.heat=2;o.law1=B.buyItem('lawyer').ok;o.heat=G.heat;
  const h1=B.buyItem('hunter');o.huntModal=document.getElementById('modal').classList.contains('on')&&/猎头/.test(document.querySelector('#modal .wt').textContent);document.getElementById('modal').classList.remove('on');G.perkPend=0;
  const h2=B.buyItem('hunter');document.getElementById('modal').classList.remove('on');G.perkPend=0;o.hunt={p1:h1.price,p2:h2.price};
  G.cash=1000;o.poor=B.buyItem('tip').msg;
  // 估值报告开盘时买：今天还没收盘，用的是昨天收盘的那一份
  G=fresh(3133);{const i=3,r=B.buyItem('value',i);o.val0={ok:r.ok,closed:G.closed,d:G.vals[i]&&G.vals[i].d,g:G.vals[i]&&G.vals[i].g,want:Math.exp(B.M.fvg[i][G.day-1])-1}}
  B.skipToClose();{const i=4,r=B.buyItem('value',i);o.val1={ok:r.ok,closed:G.closed,d:G.vals[i]&&G.vals[i].d,day:G.day,g:G.vals[i]&&G.vals[i].g,want:Math.exp(B.M.fvg[i][G.day])-1}}
  // 代客理财：商场的钱是基金的费用，按净值口径记（客户加了一倍钱，买 $12,000 的东西净值只少一半那么多），也不算回撤
  G=fresh(3132);G.client=1;G.cash+=B.START_CASH;G.units+=B.START_CASH;B.buyItem('tip');o.cl={pe:B.perfEq(),ps:G.shop.pspent,dd:B.riskNow().dd,S:B.START_CASH};
  // 分析师报告 / 研究所说的「几成准」：拿十个市场里每一次财报的真实结果对一遍
  {let n=0,hit=0;for(let s=0;s<10;s++){B.startGame(4400+s*7,['consumer','ai','crisis'][s%3],'normal',false);document.getElementById('modal').classList.remove('on');const M=B.M;
   for(let i=0;i<M.N;i++)for(const gd of M.stocks[i].earn){n++;hit+=B.tipGood(i,gd)===(((M.stocks[i].esur||{})[gd]||0)>=0)}}o.acc={n,r:hit/n,want:B.TIP_ACC}}
  return o});
 ok(sh.sp.eq&&sh.sp.lt&&sh.sp.sp<12000&&!sh.sp.buy,'能花的钱 = 现金和可用保证金里小的那个：空到保证金用光，现金很多也买不了内幕消息 '+JSON.stringify(sh.sp));
 ok(sh.sp2.sp===sh.sp2.cash&&sh.sp2.cash<sh.sp2.av,'能花的钱 = 现金和可用保证金里小的那个：只买不借，能花的就是现金 '+JSON.stringify(sh.sp2));
 ok(sh.rk===0,'商场花的钱当场也不算回撤（风控条）：'+sh.rk);
 ok(sh.tip.p1===12000&&sh.tip.p2===24000&&!sh.tip.ok3&&/卖完/.test(sh.tip.msg3)&&sh.tip.intel===2&&sh.tip.paid===36000,'内幕消息：$12,000、第二张 $24,000、第三张这周卖完了 '+JSON.stringify(sh.tip));
 ok(sh.dd.mdd===0&&sh.dd.hit===0&&Math.abs(sh.dd.gap-36000)<1e-6,'商场花的钱不算回撤，风控线不动 '+JSON.stringify(sh.dd));ok(sh.tipNext===12000,'内幕消息下周恢复原价');
 ok(sh.rep.none||(sh.rep.ok&&sh.rep.good===sh.rep.want&&!sh.rep.again),'分析师报告和研究所一个口径，同一只同一次财报不卖第二份 '+JSON.stringify(sh.rep));
 ok(sh.repWin.win&&sh.repWin.far>0,'分析师报告只卖最近几个交易日内要发财报的 '+JSON.stringify(sh.repWin));
 ok(sh.acc.n>=150&&Math.abs(sh.acc.r-sh.acc.want)<.1,'分析师报告 / 研究所说的准确率和真实结果对得上 '+JSON.stringify(sh.acc));
 ok(sh.val0.ok&&!sh.val0.closed&&sh.val0.d===0&&Math.abs(sh.val0.g-sh.val0.want)<1e-9,'估值报告不偷看今天的收盘：开盘时买到的是昨天收盘的数 '+JSON.stringify(sh.val0));
 ok(sh.val1.ok&&sh.val1.closed&&sh.val1.d===sh.val1.day&&Math.abs(sh.val1.g-sh.val1.want)<1e-9,'估值报告收盘以后买：用的是今天收盘的数 '+JSON.stringify(sh.val1));
 ok(Math.abs(sh.cl.pe+sh.cl.ps-sh.cl.S)<1e-6&&Math.abs(sh.cl.ps-6000)<1e-6&&sh.cl.dd===0,'代客理财：商场的钱按净值口径记、不算回撤 '+JSON.stringify(sh.cl));
 ok(sh.val.ok&&Math.abs(sh.val.g-sh.val.want)<1e-6,'估值报告的数就是市场里记的那一份 '+JSON.stringify(sh.val));
 ok(sh.tix.ok&&sh.tix.tix===0&&sh.tix.stars===3,'换任务券先于星星用 '+JSON.stringify(sh.tix));ok(!sh.law0&&sh.law1&&sh.heat===1,'律师打点：没被盯着不卖，买了关注 -1');
 ok(sh.hunt.p1===40000&&sh.hunt.p2===60000&&sh.huntModal,'猎头 $40,000、下一次 $60,000，弹的是猎头的窗 '+JSON.stringify(sh.hunt));ok(/不够/.test(sh.poor),'钱不够买不了：'+sh.poor);
 const sh2=await p.evaluate(()=>{const B=__bri,o={};B.SET.pauseMajor=false;B.SET.events=false;
  B.startGame(777,'crisis','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);let G=B.G;
  o.ins=B.buyItem('insure').ok;o.ins2=B.buyItem('insure').ok;const fe=B.listedFut()[0];while(B.tradeFut(fe,1).ok);G.cash-=G.cash*.9;const l0=G.liqs;B.step();o.insr={liq:G.liqs-l0,ins:G.ins,mcall:!!G.mcall};
  for(let s2=1;s2<300&&!o.borrow;s2++){B.startGame(s2*41+3,'ai','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);G=B.G;const L=B.htbList();if(!L.length)continue;
   const i=L[0],before=B.sellStock(i,5).ok,r=B.buyItem('borrow',i),after=B.sellStock(i,5).ok;o.borrow={before,ok:r.ok,after}}
  B.startGame(5252,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);G=B.G;
  B.buyItem('risk');let a=0;while(B.stHalted(a))a++;B.buyStock(a,100);const so=()=>G.orders.filter(x=>x.auto&&x.i===a),s1=so()[0];
  o.r1={n:so().length,q:s1&&s1.q,px:s1&&s1.px,want:Math.round(Math.min(G.st[a].avg*(1-B.AUTO_STOP),B.spot(a)*.99)*100)/100,side:s1&&s1.side,type:s1&&s1.type};
  B.sellStock(a,40);o.r2=so()[0]&&so()[0].q;B.sellStock(a,60);o.r3=so().length;
  B.buyItem('risk');const e=B.listedFut()[0];let k=0;while(B.grossLev()<3.2&&k++<300)B.tradeFut(e,1);o.lev0=B.grossLev();B.step();o.lev1=B.grossLev();
  return o});
 ok(sh2.ins&&!sh2.ins2&&sh2.insr.liq===0&&sh2.insr.ins===0&&sh2.insr.mcall,'保证金保险：一次一张，挡住一次盘中强平、改成追保 '+JSON.stringify(sh2.insr));
 ok(sh2.borrow&&!sh2.borrow.before&&sh2.borrow.ok&&sh2.borrow.after,'借券优先权：借不到券的股票买了就能空 '+JSON.stringify(sh2.borrow));
 ok(sh2.r1.n===1&&sh2.r1.q===100&&sh2.r1.side===-1&&sh2.r1.type==='stp'&&Math.abs(sh2.r1.px-sh2.r1.want)<1e-9,'风控软件 Lv1：买了股票就跟一笔成本下方 8% 的止损 '+JSON.stringify(sh2.r1));
 ok(sh2.r2===60&&sh2.r3===0,'风控软件 Lv1：卖掉一部分止损跟着变，全卖了就撤 '+sh2.r2+' '+sh2.r3);
 ok(sh2.lev0>2.5&&sh2.lev1<=2.3&&sh2.lev1>=1.6,'风控软件 Lv2：杠杆超过 2.5 倍按比例减到 2 倍左右 '+sh2.lev0.toFixed(2)+' → '+sh2.lev1.toFixed(2));
 const qb=await p.evaluate(()=>{const B=__bri,o={};B.SET.pauseMajor=false;B.SET.events=false;let G;
  // 网格：在几只股票上各开一台，跑 40 天，找一台买卖都有的
  for(let i=0;i<12&&!o.grid;i++){B.startGame(6363,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);G=B.G;B.buyItem('quant');
   const r=B.startBot({prog:'grid',i,cap:.1,pre:2});if(!r.ok)continue;const base=G.bot.base,st=B.BOT_PRE.grid[2];let g=0;while(G.day<40&&g++<200)B.skipToClose();
   const tr=G.trades.filter(t=>/^量化/.test(t.desc)),buys=tr.filter(t=>/买入/.test(t.desc)),sells=tr.filter(t=>/卖出/.test(t.desc));if(!sells.length)continue;
   o.grid={i,n:tr.length,buys:buys.length,sells:sells.length,real:G.bot.real,cost:G.bot.cost,cap:G.bot.cap,okTag:tr.every(t=>t.sym===i)}}
  // 网格的格子：把基准挪到现价附近，手动跑一步（标准档，一格 2%）
  B.startGame(6767,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);G=B.G;B.buyItem('quant');
  {let i=0;while(B.stHalted(i)||B.luld(i))i++;B.startBot({prog:'grid',i,cap:.1,pre:1});const b=G.bot,st=B.BOT_PRE.grid[1],p=B.spot(i),lv=()=>b.lv.map((x,k)=>x?k:0).filter(Boolean).join('');
   b.base=p/(1-st)*.999;B.botStep();const a1=lv();          // 现价比第 1 格高一点点：不买
   b.base=p/(1-st)*1.001;B.botStep();const a2=lv();         // 现价比第 1 格低一点点：买第 1 格，只买这一格
   b.base=p/(1-2*st)*1.001;B.botStep();const a3=lv();       // 跌过第 2 格：再买第 2 格
   b.base=p*1.001;B.botStep();const a4=lv();               // 现价比基准低一点点：第 1 格还没涨回基准，不卖；第 2 格涨回第 1 格了，卖掉
   b.base=p*.999;B.botStep();const a5=lv();                // 涨过基准：第 1 格也卖掉
   o.lv={a1,a2,a3,a4,a5,q:b.q,cost:Math.round(b.cost),n:b.n};
   b.base=p/(1-2*st)*1.001;B.botStep();const q0=b.q;B.sellStock(i,(G.st[i]||{q:0}).q);b.base=p*.5;B.botStep();   // 买了两格，你全卖了；基准挪远，这一步不会再买
   o.sync={q0,q:b.q,cost:b.cost,lv:lv(),log:b.log.slice(0,3).join(' | ')}}
  // 定投：你自己卖掉一半，机器的账也只剩一半
  B.startGame(6868,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);G=B.G;B.buyItem('quant');
  {let i=0;while(B.stHalted(i)||B.luld(i))i++;B.startBot({prog:'dca',i,cap:.1,pre:1});B.botStep();const q0=G.bot.q,c0=G.bot.cost,h=Math.floor(q0/2);B.sellStock(i,q0-h);B.botStep();o.dsync={q0,h,q:G.bot.q,c0,cost:G.bot.cost}}
  // 跌穿最低一格就停
  B.startGame(6464,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);G=B.G;B.buyItem('quant');B.startBot({prog:'grid',i:B.M.E,cap:.1,pre:1});G.bot.base=B.spot(B.M.E)*1.3;
  while(G.tick<B.BOT_EVERY)B.step();o.stop={on:G.bot.on,cost:G.bot.cost,cap:G.bot.cap};
  // 定投：激进档三周买完
  B.startGame(6565,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);G=B.G;B.buyItem('quant');B.startBot({prog:'dca',i:B.M.E,cap:.1,pre:2});
  let g=0;while(G.day<30&&g++<200)B.skipToClose();const dc=G.trades.filter(t=>/^量化/.test(t.desc));o.dca={n:dc.length,on:G.bot.on,cost:G.bot.cost,cap:G.bot.cap,wks:new Set(dc.map(t=>B.dOf(t.d).wk)).size};
  o.noGear=(B.startGame(6666,'consumer','normal',false),document.getElementById('modal').classList.remove('on'),B.openDay(1),B.startBot({prog:'grid',i:0,cap:.1,pre:1}).ok);
  return o});
 ok(qb.grid&&qb.grid.okTag&&qb.grid.buys>0&&qb.grid.sells>0&&qb.grid.real>0&&qb.grid.cost<=qb.grid.cap*1.02,'量化机网格：跌一格买、涨回上一格卖，每一圈都赚，不超出分给它的钱 '+JSON.stringify(qb.grid));
 ok(qb.stop.on===0&&qb.stop.cost<=qb.stop.cap*1.02,'量化机网格：跌穿最低一格就停手 '+JSON.stringify(qb.stop));
 ok(qb.lv.a1===''&&qb.lv.a2==='1'&&qb.lv.a3==='12'&&qb.lv.a4==='1'&&qb.lv.a5===''&&qb.lv.q===0&&qb.lv.cost===0&&qb.lv.n===4,'量化机网格的格子：往下一格才买第一份、跌两格买两份、涨回上一格才卖 '+JSON.stringify(qb.lv));
 ok(qb.sync.q0>0&&qb.sync.q===0&&Math.abs(qb.sync.cost)<1e-6&&qb.sync.lv===''&&/你自己卖掉了 \d+ 股/.test(qb.sync.log),'量化机网格：你自己卖掉机器买的股票，机器的账跟着清掉 '+JSON.stringify(qb.sync));
 ok(qb.dsync.q0>1&&qb.dsync.q===qb.dsync.h&&Math.abs(qb.dsync.cost-qb.dsync.c0*qb.dsync.h/qb.dsync.q0)<1e-6,'量化机定投：你自己卖掉一半，机器的账也只剩一半 '+JSON.stringify(qb.dsync));
 ok(qb.dca.n===3&&qb.dca.wks===3&&qb.dca.on===0&&qb.dca.cost<=qb.dca.cap*1.01&&qb.dca.cost>=qb.dca.cap*.95,'量化机定投：激进档三周三笔、钱用完就停 '+JSON.stringify(qb.dca));
 ok(qb.noGear===0,'没买量化交易机开不了机');
 // 界面：商场三个分类都画得出来；挑股票的窗；买了量化机能在设备页里点启动
 await closeAll();await p.click('#tabs [data-tab=shop]');
 {const cats=[];for(const k of['info','svc','gear']){await p.click(`[data-act=shopcat][data-k=${k}]`);cats.push(await p.$$eval('#sh-list .pos.shop',a=>a.length))}
  ok(cats.join(',')==='3,5,2','商场三类：情报 3、服务 5、设备 2（'+cats+'）');
  await p.evaluate(()=>{__bri.G.cash=5e5});await p.click('[data-act=shopcat][data-k=info]');await p.click('[data-act=shoppick][data-id=value]');await p.waitForSelector('#modal.on');
  const n=await p.$$eval('#modal [data-act=pickbuy]',a=>a.length);await p.click('#modal [data-act=pickbuy]');await p.waitForTimeout(60);const txt=await p.isVisible('#modal.on')?await p.textContent('#modal .wb'):'';
  ok(n>0&&/比合理价/.test(txt),'估值报告：先挑一只、再出结果（'+n+' 只可挑）');await closeAll();
  await p.click('[data-act=shopcat][data-k=gear]');const qbtn=await p.$('[data-act=buy][data-id=quant]');if(qbtn&&!(await qbtn.isDisabled()))await qbtn.click();await closeAll();
  const go=await p.$('[data-act=botgo]');if(go)await go.click();ok(await p.evaluate(()=>!!(__bri.G.bot&&__bri.G.bot.on)),'设备页里点启动，量化机就跑起来了');
  {const dd=await p.evaluate(()=>{const m={};for(const e of document.querySelectorAll('[id]'))m[e.id]=(m[e.id]||0)+1;return Object.keys(m).filter(k=>m[k]>1)});ok(!dd.length,'商场页没有重复 id '+dd)}
  {const sb=await sprBad();ok(!sb.length,'图集：商场的图都在 '+sb.join(' '))}}
 await closeAll();
 // ㉗ 证交会。拆开内幕不加关注；消息出来那一刻，比拆开时多出来、和消息同方向的仓位到总资产 3% / 10% / 25%，关注 +1 / +2 / +3，加的仓里有期权再 +1；
 //    拆开之前就有的仓位不算、反方向的不算；获利按消息的方向算；一整周没抢跑关注 −1；关注到 3 起周五可能来问询函（越高越常来）、到 6 直接立案；
 //    问询函三个选项；立案和解 = 退还获利 + 1 倍（至少 $25,000）、降一档；打官司赢了只付律师费、输了退还 + 3 倍降两档；赢面看证据；
 //    再犯：和解 3 倍降两档、打官司输了终身禁入（这一局结束、F、章上「内幕交易」）；最后一周抢跑到立案那一档的，结算前按和解算，对账单上有「证交会」；
 //    抢跑三次没被立案给「全身而退」；界面：风控条上挂「证交会 N」，问询函、立案的窗点得动，立案的窗列出案底
 const sc=await p.evaluate(()=>{const B=__bri,o={};B.SET.pauseMajor=false;B.SET.events=false;let G;
  const fresh=s=>{B.startGame(s,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.setMission('cash');B.openDay(1);G=B.G;return G};
  const run=tp=>{let g=0;while(G.seen<tp.k&&g++<40){B.skipToClose();document.getElementById('modal').classList.remove('on')}};
  const tipOf=want=>{for(let s=5101;s<5600;s+=7){fresh(s);G.intel=1;const tp=B.openIntel();if(tp&&!tp.none&&tp.dir===want&&!B.stHalted(tp.i)&&!B.htbList().includes(tp.i))return{s,i:tp.i}}return null};
  const up=tipOf(1),dn=tipOf(-1);o.found=!!(up&&dn);if(!o.found)return o;
  o.open=(fresh(up.s),G.intel=1,B.openIntel(),G.heat);
  const front=(frac,how)=>{fresh(up.s);G.intel=1;let tp;const i=up.i,eq=B.equity();
   if(how==='pre'){B.buyStock(i,Math.floor(eq*frac/B.spot(i)));tp=B.openIntel()}
   else{tp=B.openIntel();
    if(how==='opt'){const e=B.listedOpt().find(x=>x>G.day+3),{atm}=B.strikesFor(i),q=B.optQuote(i,'C',atm,e);B.tradeOpt(i,'C',atm,e,Math.max(1,Math.floor(eq*frac/(q.g.delta*B.spot(i)*100))))}
    else if(how==='rev')B.sellStock(i,Math.floor(eq*frac/B.spot(i)));else B.buyStock(i,Math.floor(eq*frac/B.spot(i)))}
   const h0=G.heat;run(tp);const r=G.sec.recs[G.sec.recs.length-1];return{dh:G.heat-h0,size:r&&+r.size.toFixed(3),opt:r&&r.opt}};
  o.s2=front(.02);o.s5=front(.05);o.s15=front(.15);o.s30=front(.3);o.opt=front(.15,'opt');o.pre=front(.3,'pre');o.rev=front(.3,'rev');
  {fresh(dn.s);G.intel=1;const tp=B.openIntel();B.sellStock(tp.i,Math.floor(B.equity()*.15/B.spot(tp.i)));run(tp);const r=G.sec.recs[G.sec.recs.length-1],mv=B.secMove(tp.i,B.M.news[tp.k]);
   o.dn={dh:G.heat,gain:r&&r.gain,move:mv.post/mv.pre-1}}
  // 周五
  fresh(5555);const cnt=h=>{let n=0;for(let w=0;w<200;w++){G.heat=h;G.secPend=null;G.seed=9000+w;if(B.secWeek(G.day)==='inq')n++}return n/200};
  o.inq={h2:cnt(2),h3:cnt(3),h5:cnt(5)};G.secPend=null;G.heat=6;o.case6=B.secWeek(G.day);
  G.secPend=null;G.heat=2;G.sec.hitWk=-1;B.secWeek(G.day);o.cool=G.heat;G.secPend=null;G.heat=2;G.sec.hitWk=B.dOf(G.day).wk;B.secWeek(G.day);o.nocool=G.heat;
  // 问询函三个选项
  const inq=(c,r)=>{G.heat=4;G.secPend={k:'inq',wk:0,r};const c0=G.cash,nw=B.dOf(G.day+1).wk;G.fx.noOptWk=null;B.applySec(c);return{heat:G.heat,paid:c0-G.cash,noOpt:G.fx.noOptWk===nw}};
  o.q0=inq(0,.3);o.q1=inq(1,.3);o.q2a=inq(2,.3);o.q2b=inq(2,.7);
  // 立案
  const rec=(gain,opt)=>({k:0,i:0,dir:1,d:1,wk:0,size:.3,opt,gain,h:3});
  const kase=(c,r,conv,recs)=>{fresh(5656);G.sec.conv=conv;G.sec.recs=recs;G.heat=6;G.secPend={k:'case',wk:0,r};const c0=G.cash;B.applySec(c);
   return{paid:Math.round(c0-G.cash),heat:G.heat,marks:G.sec.marks.map(x=>x.s).join(),conv:G.sec.conv,over:G.over,recs:G.sec.recs.length,res:G.result&&{g:G.result.g,style:G.result.style}}};
  o.settle=kase(0,.5,0,[rec(40000,0),rec(-5000,0)]);o.small=kase(0,.5,0,[rec(3000,0)]);o.win=kase(1,.1,0,[rec(40000,1)]);o.lose=kase(1,.9,0,[rec(40000,1)]);
  o.again=kase(0,.5,1,[rec(40000,0)]);o.ban=kase(1,.9,1,[rec(40000,0)]);
  o.winp=(fresh(5657),G.sec.recs=[rec(1,1),rec(1,1),rec(1,0)],B.secWinP());
  // 最后一周、全身而退
  fresh(5658);G.heat=6;G.sec.recs=[rec(40000,0)];B.endGame();o.end={paid:G.sec.paid,steps:G.result.steps.map(x=>x.t+':'+x.s).join('|'),stmt:/证交会（罚款和律师费）/.test(document.getElementById('end-body').textContent)};
  fresh(5659);G.sec.done=[rec(1,0),rec(1,0),rec(1,0)];B.endGame();o.clean=G.result.got.includes('clean');
  return o});
 ok(sc.found,'找得到一张利好、一张利空的内幕');
 if(sc.found){
  ok(sc.open===0,'拆开内幕不加关注');
  ok(sc.s2.dh===0&&sc.s5.dh===1&&sc.s15.dh===2&&sc.s30.dh===3,'抢跑：仓位到总资产 3% / 10% / 25% 关注 +1 / +2 / +3，不到 3% 没人注意 '+JSON.stringify([sc.s2,sc.s5,sc.s15,sc.s30]));
  ok(sc.opt.dh===3&&sc.opt.opt===1&&sc.opt.size>=.1&&sc.opt.size<.25,'抢跑：加的仓里有期权再 +1 '+JSON.stringify(sc.opt));
  ok(sc.pre.dh===0&&sc.rev.dh===0,'拆开之前就有的仓位不算、反方向的不算 '+JSON.stringify([sc.pre,sc.rev]));
  ok(sc.dn.dh===2&&sc.dn.gain&&Math.sign(sc.dn.gain)===-Math.sign(sc.dn.move),'利空消息前做空：获利按消息的方向算（跌了就是赚了） '+JSON.stringify(sc.dn));
  ok(sc.inq.h2===0&&sc.inq.h3>.1&&sc.inq.h5>sc.inq.h3+.2,'问询函：关注到 3 才会来，关注越高越常来 '+JSON.stringify(sc.inq));
  ok(sc.case6==='case','关注到 6 直接立案');ok(sc.cool===1&&sc.nocool===2,'一整周没抢跑，关注 −1；这周抢跑过不降 '+sc.cool+' '+sc.nocool);
  ok(sc.q0.heat===2&&sc.q0.noOpt&&sc.q0.paid===0&&sc.q1.heat===2&&sc.q1.paid===30000&&!sc.q1.noOpt&&sc.q2a.heat===1&&sc.q2b.heat===6,'问询函：配合调查 / 请律师 / 否认一切 '+JSON.stringify([sc.q0,sc.q1,sc.q2a,sc.q2b]));
  ok(sc.settle.paid===80000&&sc.settle.marks==='1'&&sc.settle.heat===0&&sc.settle.conv===1&&sc.settle.recs===0&&sc.small.paid===25000,'立案和解：退还获利 + 1 倍（至少 $25,000）、降一档 '+JSON.stringify([sc.settle,sc.small]));
  ok(sc.win.paid===50000&&sc.win.marks===''&&sc.win.conv===0&&sc.lose.paid===210000&&sc.lose.marks==='2'&&sc.lose.heat===2,'立案打官司：赢了只付律师费；输了退还 + 3 倍、降两档 '+JSON.stringify([sc.win,sc.lose]));
  ok(sc.again.paid===160000&&sc.again.marks==='2'&&sc.ban.over&&sc.ban.marks==='9'&&sc.ban.res&&sc.ban.res.g==='F'&&sc.ban.res.style==='内幕交易','再犯：和解 3 倍降两档；打官司输了终身禁入 '+JSON.stringify([sc.again,sc.ban]));
  ok(Math.abs(sc.winp-.2)<1e-9,'打官司的赢面看证据（两笔期权、三笔案底：20%） '+sc.winp);
  ok(sc.end.paid===80000&&/和解（内幕交易）:1/.test(sc.end.steps)&&sc.end.stmt,'最后一周的抢跑：结算前按和解算，对账单上有「证交会」 '+JSON.stringify(sc.end));
  ok(sc.clean,'照着内幕重仓三次没被立案：全身而退')}
 // 界面：风控条上的牌、问询函 / 立案的窗
 {await closeAll();const ui=await p.evaluate(()=>{const B=__bri,o={};B.startGame(5701,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.setMission('cash');B.openDay(1);const G=B.G;
   G.heat=4;B.UI.tick(true);const t=document.querySelector('#g-mis .tag.sec1');o.tag=t&&t.textContent;G.secPend={k:'inq',wk:0,r:.3};B.showSec();o.inqT=document.querySelector('#modal .wt').textContent;o.inqN=document.querySelectorAll('#modal [data-act=picksec]').length;return o});
  ok(ui.tag==='证交会 4','风控条上挂「证交会 N」（被盯上了是警告色） '+ui.tag);
  await p.click('#modal [data-act=picksec][data-k="1"]');const q=await p.evaluate(()=>({heat:__bri.G.heat,paid:__bri.G.sec.paid,open:document.getElementById('modal').classList.contains('on')}));
  ok(/问询函/.test(ui.inqT)&&ui.inqN===3&&q.heat===2&&q.paid===30000&&!q.open,'问询函的窗：三个选项，点「请律师」付钱、关注 −2 '+JSON.stringify(q));
  const cs=await p.evaluate(()=>{const B=__bri,G=B.G;G.heat=6;G.sec.recs=[{k:0,i:0,dir:1,d:1,wk:0,size:.3,opt:1,gain:40000,h:4}];G.secPend={k:'case',wk:0,r:.5};B.showSec();
   return{t:document.querySelector('#modal .wt').textContent,b:document.querySelector('#modal .wb').textContent,n:document.querySelectorAll('#modal [data-act=picksec]').length}});
  await p.click('#modal [data-act=picksec][data-k="0"]');const cs2=await p.evaluate(()=>({conv:__bri.G.sec.conv,marks:__bri.G.sec.marks.length}));
  ok(/立案/.test(cs.t)&&/用了期权/.test(cs.b)&&/40,000/.test(cs.b)&&cs.n===2&&cs2.conv===1&&cs2.marks===1,'立案的窗列出案底，点「和解」就结案 '+JSON.stringify(cs2));
  await closeAll()}
 // 真打到周五收盘（不直接调函数）：关注 6，周报关了接着弹立案的窗，× 就是和解；关注 2、一整周没抢跑，收盘后降到 1
 {await closeAll();
  await p.evaluate(()=>{const B=__bri;B.SET.pauseMajor=false;B.SET.events=false;B.startGame(5801,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.setMission('cash');B.openDay(1);const G=B.G;
   let g=0;while(!(!G.closed&&B.dOf(G.day+1).wk!==B.dOf(G.day).wk)&&g++<20){B.skipToClose();document.getElementById('modal').classList.remove('on')}
   G.heat=6;G.sec.recs=[{k:0,i:0,dir:1,d:1,wk:0,size:.3,opt:0,gain:20000,h:3}];B.skipToClose()});
  await p.waitForSelector('#modal.on',{timeout:5000});const t1=await p.textContent('#modal .wt');await p.click('#modal .wt [data-act=mclose]');
  const t2=await p.waitForFunction(()=>{const m=document.getElementById('modal');return m.classList.contains('on')&&/立案/.test(document.querySelector('#modal .wt').textContent)&&document.querySelector('#modal .wt').textContent},null,{timeout:3000}).then(h=>h.jsonValue()).catch(()=>'');
  ok(/立案/.test(t2)&&!/立案/.test(t1),'真打到周五收盘：关注 6，周报关了接着弹立案的窗 '+t1+' → '+t2);
  await p.click('#modal .wt [data-act=mclose]');const af=await p.evaluate(()=>({conv:__bri.G.sec.conv,heat:__bri.G.heat}));
  ok(af.conv===1&&af.heat===0,'立案的窗点 × 就是和解 '+JSON.stringify(af));await closeAll();
  const cool=await p.evaluate(()=>{const B=__bri,G=B.G;let g=0;do{B.skipToClose();document.getElementById('modal').classList.remove('on')}while(!(!G.closed&&B.dOf(G.day+1).wk!==B.dOf(G.day).wk)&&g++<20);
   G.heat=2;B.skipToClose();return G.heat});
  ok(cool===1,'真打到周五收盘：一整周没抢跑，关注 2 → 1（'+cool+'）');await closeAll()}
 // ㉘ 局外养成。新存档：技能池 11 个（锁 5 个）、事件 4 件，今日挑战全开；经历走真入口记进去（拆内幕、止损成交、强平、黑天鹅、连续完成任务），
 //    跨过门槛当场解锁；结算按评级 + 星星 + 新成就（代客理财 ×1.2）给声望、升职；老存档按战绩补声望；交易员起开局选出身（散户一直在、种子定另外两个），
 //    四个出身的开局效果和代价；履历窗；传奇对账单金边
 {await closeAll();
  const mt=await p.evaluate(()=>{const B=__bri,o={};B.SET.pauseMajor=false;B.SET.events=true;const FULL=localStorage.getItem(B.K_META);localStorage.removeItem(B.K_META);
   const recs=localStorage.getItem('bri-rec-v1'),achs=localStorage.getItem('bri-ach-v1');localStorage.removeItem('bri-rec-v1');localStorage.removeItem('bri-ach-v1');let G;
   const fresh=(s,daily)=>{B.startGame(s,'consumer','normal',!!daily);document.getElementById('modal').classList.remove('on');B.setMission('cash');B.openDay(1);G=B.G;return G};
   const pool=()=>{const seen=new Set(),ev=new Set();for(let s=1;s<=40;s++){fresh(s);for(let k=0;k<6;k++){G.stars=k;for(const pk of B.perkOffer())seen.add(pk.id)}for(let w=0;w<20;w++){const e=B.eventFor(B.dOf(1).wk+w);if(e)ev.add(e.id)}}return{perks:seen.size,locked:[...seen].filter(id=>B.UNL.some(u=>u.k==='perk'&&u.id===id)).length,evs:[...ev].sort().join()}};
   o.p0=pool();fresh(77,true);{const ds=new Set();for(let k=0;k<40;k++){G.stars=k;G.seed=k;for(const pk of B.perkOffer())ds.add(pk.id)}o.daily=ds.size}
   o.oc0=(fresh(78),B.originChoices().length);
   // 经历：真入口
   fresh(80);G.intel=5;for(let k=0;k<5;k++)B.openIntel();o.tips=B.metaGet().st.tips;o.unl1=G.unl.join();
   fresh(81);{let i=0;while(B.stHalted(i))i++;B.buyStock(i,10);G.orders.push({k:'s',i,side:-1,q:10,type:'stp',px:B.spot(i)*2,ro:1,id:++G.oseq,d0:G.day});B.checkOrders(false);o.stops=B.metaGet().st.stops}
   fresh(82);{const fe=B.listedFut()[0];while(B.tradeFut(fe,1).ok);G.cash-=G.cash*.9;B.step();o.liqs=B.metaGet().st.liqs;o.liqd=G.liqs}
   {let sw=null;for(let s=1;s<400&&!sw;s++){B.startGame(s*31+7,'crisis','normal',false);document.getElementById('modal').classList.remove('on');const w=B.M.swans.find(x=>!x.white&&x.d<=20);if(w)sw={s:s*31+7,d:w.d}}
    if(sw){fresh(sw.s);const s0=B.metaGet().st.swans;let g=0;while(G.day<=sw.d&&g++<60){B.skipToClose();document.getElementById('modal').classList.remove('on')}o.swans=B.metaGet().st.swans-s0}else o.swans='没找到'}
   fresh(83);{let g=0;const s0=B.metaGet().st.streak;while(G.misLog.length<4&&g++<80){if(!G.wm)B.setMission('cash');B.skipToClose();document.getElementById('modal').classList.remove('on')}o.streak=B.metaGet().st.streak;o.mis=G.misLog.map(x=>x.ok?1:0).join('');o.unl2=G.unl.join()}
   // 结算：声望
   const end=(s,client,stars,opt)=>{fresh(s);G.client=client;G.stars=stars;if(opt)G.trades.push({k:'opt',d:1,desc:'x',amt:0,pnl:opt,oo:1});B.endGame();const r=G.result;
    return{g:r.g,stars,got:r.got.length,gain:r.meta.gain,want:Math.round((B.REP.grade[r.g]+stars*B.REP.star+r.got.length*B.REP.ach)*(client?B.REP.client:1)),r1:r.meta.r1,ups:r.meta.ups.join('|'),line:/声望\s*\+\d+/.test(document.getElementById('end-body').textContent),gold:!!document.querySelector('#end-body .stmt.gold'),optBest:B.metaGet().st.optBest}};
   o.e1=end(90,0,7,250000);o.e2=end(91,1,3);
   {const m=B.metaGet();m.rep=B.RANKS[1].rep-5;localStorage.setItem(B.K_META,JSON.stringify(m))}o.e3=end(92,0,9);
   {const m=B.metaGet();m.rep=B.RANKS[4].rep;localStorage.setItem(B.K_META,JSON.stringify(m))}o.e4=end(93,0,0);
   // 老存档补声望
   localStorage.removeItem(B.K_META);localStorage.setItem('bri-rec-v1',JSON.stringify([{g:'A',stars:5,client:0},{g:'C',stars:2,client:1,ret:.3}]));localStorage.setItem('bri-ach-v1',JSON.stringify({first:1,liq:1}));
   {const m=B.metaGet();o.bf={rep:m.rep,want:(25+5)+Math.round((12+2)*1.2)+2*15,liqs:m.st.liqs,aum:m.st.aumBest,runs:m.runs}}
   // 出身
   {const m=B.metaNew();m.rep=B.RANKS[1].rep;m.st.tips=99;m.st.optBest=1e9;m.st.swans=99;m.st.aumBest=9;localStorage.setItem(B.K_META,JSON.stringify(m))}
   B.startGame(4321,'consumer','normal',false);G=B.G;const c1=B.originChoices().map(x=>x.id),c2=B.originChoices().map(x=>x.id);o.oc={c1:c1.join(),same:c1.join()===c2.join(),first:c1[0],n:c1.length,daily:(B.startGame(4321,'consumer','normal',true),B.originChoices().length)};
   {const m=B.metaNew();m.rep=B.RANKS[1].rep;localStorage.setItem(B.K_META,JSON.stringify(m))}B.startGame(4321,'consumer','normal',false);o.oc.none=B.originChoices().length;
   {const m=B.metaNew();m.rep=B.RANKS[2].rep;localStorage.setItem(B.K_META,JSON.stringify(m))}B.startGame(4321,'consumer','normal',false);o.oc.fall=B.originChoices().length;
   {const m=B.metaNew();m.st.tips=99;m.st.swans=99;localStorage.setItem(B.K_META,JSON.stringify(m))}B.startGame(4321,'consumer','normal',false);o.oc.r0=B.originChoices().length;
   const org=id=>{B.startGame(4321,'consumer','normal',false);G=B.G;G.origin=id;if(id==='heir')G.client=1;document.getElementById('modal').classList.remove('on');B.setMission('cash');B.applyOrigin();B.applyOrigin();B.openDay(1);const e=B.listedOpt()[0];
    return{perks:Object.keys(G.perks).sort().join(),intel:G.intel,heat:G.heat,stars:G.stars,client:G.client,fee:B.stockFee(10000,false),od:B.flowOutDD(),stk:B.buyStock(0,10).ok,etf:B.buyStock(B.M.E,10).ok,
     iopt:B.tradeOpt(B.M.N,'C',B.strikesFor(B.M.N).atm,e,1).ok,sopt:B.tradeOpt(0,'C',B.strikesFor(0).atm,e,1).ok}};
   for(const id of['retail','analyst','optdesk','macro','heir'])o[id]=org(id);
   localStorage.setItem(B.K_META,JSON.stringify(Object.assign(B.metaNew(),{rep:B.RANKS[1].rep,st:{tips:99,stops:0,liqs:0,streak:0,swans:99,optBest:1e9,aumBest:9}})));
   o.FULL=FULL;if(recs)localStorage.setItem('bri-rec-v1',recs);if(achs)localStorage.setItem('bri-ach-v1',achs);return o});
  ok(mt.p0.perks===11&&mt.p0.locked===0&&mt.p0.evs==='dinner,mentor,server,tv'&&mt.daily===16&&mt.oc0===0,'新存档：技能池 11 个（锁着的 5 个一个都不出）、事件 4 件、没有出身；今日挑战技能全开 '+JSON.stringify([mt.p0,mt.daily,mt.oc0]));
  ok(mt.tips===5&&/前分析师/.test(mt.unl1),'经历：拆 5 张内幕记下来，跨过门槛当场解锁出身「前分析师」 '+mt.tips+' '+mt.unl1);
  ok(mt.stops===1&&mt.liqs===1&&mt.liqd===1&&mt.swans>=1,'经历：止损单成交、被强平、经历黑天鹅都记下来 '+JSON.stringify([mt.stops,mt.liqs,mt.swans]));
  ok(mt.streak>=4&&mt.mis==='1111'&&/对赌协议/.test(mt.unl2),'经历：周任务连续完成 4 周，解锁技能「对赌协议」 '+JSON.stringify([mt.streak,mt.mis,mt.unl2]));
  ok(mt.e1.gain===mt.e1.want&&mt.e1.line&&mt.e1.optBest>=250000&&mt.e2.gain===mt.e2.want,'结算：声望 = 评级 + 星星 + 新成就 ×15（代客理财 ×1.2），一局里期权赚的记下来 '+JSON.stringify([mt.e1,mt.e2]));
  ok(mt.e3.r1===1&&/交易员/.test(mt.e3.ups)&&/出身/.test(mt.e3.ups),'升职：跨过 150 升到交易员，列出这一级给什么 '+JSON.stringify(mt.e3));
  ok(mt.e4.gold&&!mt.e1.gold,'传奇：对账单金边');
  ok(mt.bf.rep===mt.bf.want&&mt.bf.liqs===1&&mt.bf.aum===.3&&mt.bf.runs===2,'老存档按战绩补声望 '+JSON.stringify(mt.bf));
  ok(mt.oc.n===3&&mt.oc.first==='retail'&&mt.oc.same&&mt.oc.daily===0&&mt.oc.none===0&&mt.oc.fall===3&&mt.oc.r0===0,'出身：交易员起三选一，散户一直在，种子定另外两个；今日挑战没有；没解锁就没有；实习生解锁了也不给；基金经理全部给 '+JSON.stringify(mt.oc));
  ok(mt.retail.perks===''&&mt.retail.fee*2===mt.optdesk.fee&&mt.analyst.perks==='tip'&&mt.analyst.intel===1&&mt.analyst.heat===1,'出身：散户什么都不带；前分析师带研究所的朋友、一张内幕、关注 1 '+JSON.stringify([mt.retail,mt.analyst]));
  ok(mt.optdesk.perks==='mm,optpro'&&mt.optdesk.fee===mt.retail.fee*2,'出身：期权自营员带期权专精、做市商的朋友，股票佣金翻倍 '+JSON.stringify(mt.optdesk));
  ok(mt.macro.perks==='radar'&&!mt.macro.stk&&mt.macro.etf&&mt.macro.iopt&&!mt.macro.sopt,'出身：宏观对冲带天鹅雷达，个股和个股期权不碰、ETF 和指数期权照常 '+JSON.stringify(mt.macro));
  ok(mt.heir.perks==='mole'&&mt.heir.intel===2&&mt.heir.stars===2&&mt.heir.client===1&&Math.abs(mt.heir.od-mt.retail.od/2)<1e-12,'出身：富二代带线人和 2 颗星，代客理财，客户回撤一半就撤 '+JSON.stringify(mt.heir));
  // 界面：开局窗的出身一排、富二代锁住代客理财；履历窗
  await closeAll();await p.evaluate(()=>{__bri.startGame(4321,'consumer','normal',false)});await p.waitForSelector('#modal.on');
  const n0=await p.$$eval('#org-seg button',a=>a.length);await p.click('#org-seg [data-k=heir]').catch(()=>{});
  const h=await p.evaluate(()=>({client:__bri.G.client,dis:[...document.querySelectorAll('#mode-seg button')].every(b=>b.disabled),note:document.getElementById('org-note').textContent}));
  await p.click('#org-seg [data-k=retail]');const r=await p.evaluate(()=>({client:__bri.G.client,dis:[...document.querySelectorAll('#mode-seg button')].some(b=>b.disabled)}));
  ok(n0===3&&h.client===1&&h.dis&&/线人/.test(h.note)&&r.client===0&&!r.dis,'开局窗：出身三个钮；选富二代锁成代客理财，换回散户就放开 '+JSON.stringify([n0,h,r]));
  const pk=await p.$eval('#org-seg button:nth-child(2)',e=>e.dataset.k);await p.click('#org-seg button:nth-child(2)');await p.click('#modal .misc');await closeAll();
  const og=await p.evaluate(()=>({o:__bri.G.origin,done:__bri.G.orgDone,perks:Object.keys(__bri.G.perks).length,opened:__bri.G.opened}));
  ok(og.o===pk&&og.done===1&&og.perks>0&&og.opened,'开局窗：选了「'+pk+'」挑了任务就开盘，出身的技能到手 '+JSON.stringify(og));
  await p.evaluate(()=>__bri.initTitle());await p.click('.dico[data-act=career]');const cbOpen=await p.waitForSelector('#modal.on',{timeout:3000}).then(()=>1).catch(()=>0);
  const cb=cbOpen?await p.evaluate(()=>({t:document.querySelector('#modal .wt').textContent,b:document.querySelector('#modal .wb').textContent})):{t:'（点桌面上的履历.exe 没打开窗口）',b:''};
  ok(/履历/.test(cb.t)&&/交易员/.test(cb.b)&&/止损单累计成交 10 次/.test(cb.b)&&/离「基金经理」还差/.test(cb.b),'履历窗：职级、声望、差多少升下一级、锁着的东西写着怎么解锁 '+cb.b.slice(0,80));
  await closeAll();
  // 手机横屏（宽但矮）的桌面：每个图标都在任务栏上面（原来四行图标后两行被任务栏挡住）
  await p.setViewportSize({width:844,height:390});await p.waitForTimeout(150);
  const ld=await p.evaluate(()=>{const tray=document.querySelector('.tray').getBoundingClientRect().top;return[...document.querySelectorAll('.dico')].filter(e=>e.offsetParent).map(e=>({t:e.textContent.trim(),b:Math.round(e.getBoundingClientRect().bottom)})).filter(x=>x.b>tray).map(x=>x.t)});
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(150);
  ok(!ld.length,'手机横屏的桌面：图标都在任务栏上面 '+ld.join(' '));
  await p.evaluate(f=>localStorage.setItem('bri-meta-v1',f),mt.FULL)}
 // ㉓ 挂单。限价单盘中穿过按限价成交；止损单按触发那一根的价格成交；开盘跳空都按开盘价；
 //    平仓单在仓位没了时自动撤掉、不开反向仓位；暂停期间不触发、恢复那一刻按恢复价；价格挂错（限价买高于现价、止损卖高于现价）被拒；
 //    期货止损；期货合约到期，挂单一起撤掉。成交价写在成交记录的 px 上
 const od=await p.evaluate(()=>{const B=__bri,T=B.T,TT=T+1,o={};B.SET.pauseMajor=false;
  B.startGame(7373,'consumer','normal',false);document.getElementById('modal').classList.remove('on');B.setMission('cash');B.openDay(1);
  const G=B.G,M=B.M,at=(i,d,t)=>M.px[i][d*TT+t],last=()=>G.trades[G.trades.length-1],until=(d,c)=>{let g=0;while(!(G.day===d&&G.closed===c)&&g++<5000)B.skipToClose()};
  const drop=(d,f)=>{for(let i=0;i<M.N;i++){if(B.stHalted(i)||B.noBorrow(i)||G.st[i])continue;const p0=B.spot(i);let mn=1e9;for(let t=G.tick+1;t<=T;t++)mn=Math.min(mn,at(i,d,t));if(mn<p0*(1-f))return{i,px:Math.round((p0+mn)/2*100)/100}}return null};
  // 限价买：挂在现价和今天后面最低点的中间
  const L=drop(1,.005);B.placeOrder({k:'s',i:L.i,side:1,q:20,type:'lmt',px:L.px});let tk=-1;while(!G.closed&&G.orders.length){B.step();tk=G.tick}
  o.lmt={px:L.px,fill:last().px,tag:/^限价/.test(last().desc),q:G.st[L.i]&&G.st[L.i].q,cross:at(L.i,1,tk)<=L.px&&at(L.i,1,tk-1)>L.px};
  // 止损卖（平仓单）：第二天开盘买 100 股，止损挂在现价和后面最低点的中间
  until(2,false);const S=drop(2,.01);B.buyStock(S.i,100);const rs=B.placeOrder({k:'s',i:S.i,side:-1,q:100,type:'stp',px:S.px});tk=-1;while(!G.closed&&G.orders.length){B.step();tk=G.tick}
  o.stp={px:S.px,ro:/平仓单/.test(rs.msg),fill:last().px,bar:at(S.i,2,tk),tag:/^止损/.test(last().desc),left:G.st[S.i]?G.st[S.i].q:0};
  // 平仓单：仓位手动平掉以后，触发时自动撤掉、不开出空头
  until(3,false);let c=0;while(B.stHalted(c)||c===S.i||c===L.i)c++;B.buyStock(c,50);B.placeOrder({k:'s',i:c,side:-1,q:50,type:'stp',px:Math.round(B.spot(c)*.9*100)/100});B.sellStock(c,50);
  const n0=G.trades.length;G.orders[G.orders.length-1].px=B.spot(c)*1.1;B.checkOrders(false);o.ro={left:G.orders.length,short:G.st[c]?G.st[c].q:0,trades:G.trades.length-n0};
  // 价格挂错被拒；数量超过购买力被拒
  o.bad=[B.placeOrder({k:'s',i:c,side:1,q:1,type:'lmt',px:B.spot(c)*1.05}).msg,B.placeOrder({k:'s',i:c,side:-1,q:1,type:'stp',px:B.spot(c)*1.05}).msg,B.placeOrder({k:'s',i:c,side:1,q:1e7,type:'lmt',px:B.spot(c)*.95}).msg];
  // 期货止损：拿 1 手多单，止损挂在下面；把触发价改到现价上面再检查一次，按市价平掉
  const e=B.listedFut()[0];B.tradeFut(e,1);B.placeOrder({k:'f',e,side:-1,q:1,type:'stp',px:Math.round(B.futPx(e)*.98*4)/4});G.orders[G.orders.length-1].px=B.futPx(e)*1.01;B.checkOrders(false);
  o.fut={left:G.fut[e]?G.fut[e].q:0,tag:/^止损/.test(last().desc),orders:G.orders.length};
  // 开盘跳空：找一只隔夜跳空低开的股票，头天收盘挂限价买和止损卖（先在盘后买 10 股），第二天开盘那一刻按开盘价成交
  let gp=null;for(let d=G.day+1;d<70&&!gp;d++)for(let i=0;i<M.N&&!gp;i++)if(!M.halt[i][d]&&!M.halt[i][d+1]&&at(i,d+1,0)<at(i,d,T)*.985)gp={i,d};
  until(gp.d,true);const pg=Math.round((at(gp.i,gp.d,T)+at(gp.i,gp.d+1,0))/2*100)/100;B.buyStock(gp.i,10);
  B.placeOrder({k:'s',i:gp.i,side:1,q:5,type:'lmt',px:pg});B.placeOrder({k:'s',i:gp.i,side:-1,q:10,type:'stp',px:pg});const n1=G.trades.length;B.skipToClose();
  const gt=G.trades.slice(n1).filter(t=>t.sym===gp.i&&t.t===0);o.gap={pg,open:at(gp.i,gp.d+1,0),fills:gt.map(t=>t.px),tags:gt.map(t=>t.desc.slice(0,2))};
  // 期货合约到期：挂在到期合约上的单一起撤掉
  const fe=B.listedFut()[0];B.placeOrder({k:'f',e:fe,side:1,q:1,type:'lmt',px:Math.round(B.futPx(fe)*.8*4)/4});until(fe,true);o.exp={fe,left:G.orders.filter(x=>x.k==='f'&&x.e<=G.day).length};
  // 暂停：找一次个股波动暂停；暂停期间该成交的单不成交，恢复那一刻按恢复价
  for(let s=1;s<400&&!o.halt;s++){const M0=B.genMarket(s*131+7,'pandemic','normal');for(let d=2;d<60&&!o.halt;d++)for(const h of M0.lhalt[d]||[]){if(M0.halt[h[0]][d]||h[1]<3||h[2]>T-2)continue;
   B.startGame(s*131+7,'pandemic','normal',false);document.getElementById('modal').classList.remove('on');B.setMission('cash');B.openDay(1);const g2=B.G;let k=0;while(!(g2.day===d&&!g2.closed)&&k++<5000)B.skipToClose();
   if(g2.day!==d)break;while(g2.tick<h[1])B.step();const i=h[0],frozen=B.spot(i),re=B.M.px[i][d*TT+h[2]],lim=Math.max(frozen,re)*1.01;
   const r=B.placeOrder({k:'s',i,side:1,q:5,type:'lmt',px:Math.min(frozen,re)*.9});if(!r.ok)break;g2.orders[g2.orders.length-1].px=lim;let fillAt=-1;
   while(g2.tick<h[2]&&!g2.closed){B.step();if(!g2.orders.length&&fillAt<0)fillAt=g2.tick}if(fillAt<0&&!g2.orders.length)fillAt=g2.tick;
   const tr=g2.trades[g2.trades.length-1];o.halt={h,fillAt,fill:tr&&tr.px,re,lim};break}}
  return o});
 ok(od.lmt.q===20&&od.lmt.tag&&Math.abs(od.lmt.fill-od.lmt.px)<1e-9&&od.lmt.cross,'限价买：盘中穿过按限价成交 '+JSON.stringify(od.lmt));
 ok(od.stp.ro&&od.stp.tag&&od.stp.left===0&&Math.abs(od.stp.fill-od.stp.bar)<1e-9&&od.stp.fill<=od.stp.px,'止损卖：按触发那一根的价格平掉 '+JSON.stringify(od.stp));
 ok(od.ro.left===0&&od.ro.short===0&&od.ro.trades===0,'平仓单：仓位没了就撤掉，不开出空头 '+JSON.stringify(od.ro));
 ok(/低于现价/.test(od.bad[0])&&/低于现价/.test(od.bad[1])&&/最多/.test(od.bad[2]),'价格挂错、数量太大被拒：'+od.bad.join(' / '));
 ok(od.fut.left===0&&od.fut.tag&&od.fut.orders===0,'期货止损按市价平掉 '+JSON.stringify(od.fut));
 ok(od.gap.fills.length===2&&od.gap.fills.every(x=>Math.abs(x-od.gap.open)<1e-9)&&od.gap.open<od.gap.pg,'开盘跳空：限价买和止损卖都按开盘价成交 '+JSON.stringify(od.gap));
 ok(od.exp.left===0,'期货合约到期，挂单一起撤掉 '+JSON.stringify(od.exp));
 ok(od.halt&&od.halt.fillAt===od.halt.h[2]&&Math.abs(od.halt.fill-Math.min(od.halt.re,od.halt.lim))<1e-9,'个股暂停期间不成交，恢复那一刻按恢复价 '+JSON.stringify(od.halt));
 // ⑧ 存档 → 刷新 → 继续
 const sv=await p.evaluate(()=>{const B=__bri;B.SET.pauseMajor=false;B.startGame(999,'ai','normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);
  for(let k=0;k<5;k++){B.skipToClose();B.skipToClose()}B.buyStock(0,3);B.placeOrder({k:'s',i:0,side:-1,q:3,type:'stp',px:Math.round(B.spot(0)*.9*100)/100});B.saveGame();return{day:B.G.day,eq:B.equity(),cash:B.G.cash,ord:B.G.orders.length}});
 await p.reload();await p.waitForTimeout(400);
 ok(await p.isVisible('#b-resume'),'桌面出现「继续」图标');await p.click('#b-resume');
 const rs=await p.evaluate(()=>{const B=__bri;return{day:B.G.day,eq:B.equity(),cash:B.G.cash,ord:B.G.orders.length}});
 ok(rs.day===sv.day&&Math.abs(rs.eq-sv.eq)<1e-6&&Math.abs(rs.cash-sv.cash)<1e-6&&rs.ord===1&&sv.ord===1,'读档后状态一致（挂单也在）'+JSON.stringify([sv,rs]));
 // 这一局没挑过任务（开局窗是直接拿掉的）：读档回来先弹挑任务，点 × 就是第一张
 await p.waitForSelector('#modal.on',{timeout:2000}).catch(()=>{});
 {const t=await p.isVisible('#modal.on')?await p.textContent('#modal .wt'):'';const ids=await p.$$eval('#modal .misc',a=>a.map(e=>e.dataset.id));
  ok(/周任务/.test(t)&&ids.length===3,'读档回来没有任务：先弹挑任务 '+t);if(ids.length)await p.click('#modal .wt [data-act=mclose]');
  ok(await p.evaluate(()=>__bri.G.wm&&__bri.G.wm.id)===ids[0],'挑任务窗点 × 就是第一张')}
 // ⑨ 视图 × 下单面板：同一时刻页面上没有重复 id（重复了 getElementById 只认第一个，面板里的格子就永远是空的）；
 //    面板里每个数字格都有内容；个股 / 期货页的买卖钮不用滚动就在屏幕里；跑马灯有字
 const dupIds=()=>p.evaluate(()=>{const m={};for(const e of document.querySelectorAll('[id]'))m[e.id]=(m[e.id]||0)+1;return Object.keys(m).filter(k=>m[k]>1)});
 const emptyCells=()=>p.evaluate(()=>[...document.querySelectorAll('#sheet b[id]')].filter(e=>!e.textContent.trim()).map(e=>e.id));
 const onScreen=sel=>p.$eval(sel,e=>{const a=e.getBoundingClientRect(),t=document.getElementById('tabs').getBoundingClientRect();return a.top>=0&&a.bottom<=t.top+1});
 await closeAll();
 await p.click('#tabs [data-tab=market]');if(await p.isVisible('[data-act=back]'))await p.click('[data-act=back]');
 await p.click('table.q tbody tr:nth-child(2)');ok(await onScreen('[data-act=obuy]'),'个股页的买入钮不用滚动就看得到');
 await p.click('[data-act=osell]');await p.waitForSelector('#sheet.on');
 let d=await dupIds(),em=await emptyCells();ok(!d.length,'个股下单：没有重复 id '+d);ok(!em.length,'个股下单：格子都有数 '+em);
 {await p.click('[data-act=otype][data-t=stp]');const st=await p.evaluate(()=>({pin:+(document.getElementById('p-in')||{}).value,err:document.getElementById('o-err').textContent,btn:document.querySelector('[data-act=sgo]').textContent,n:__bri.G.orders.length}));
  d=await dupIds();em=await emptyCells();ok(st.pin>0&&!st.err&&/挂单/.test(st.btn)&&!d.length&&!em.length,'下单面板切到止损：有触发价、按钮写着挂单、没有重复 id '+JSON.stringify(st)+d+em);
  await p.click('[data-act=sgo]');await p.waitForTimeout(50);const n1=await p.evaluate(()=>__bri.G.orders.length);ok(n1===st.n+1,'面板里挂上了一笔止损单');
  await p.click('#tabs [data-tab=pf]');const cb=await p.$$('[data-act=ocancel]');ok(cb.length===n1,'持仓页列出全部挂单、每笔一个撤单钮（'+cb.length+'）');if(cb.length)await cb[cb.length-1].click();
  ok(await p.evaluate(()=>__bri.G.orders.length)===n1-1,'点撤单就撤掉了');await p.click('#tabs [data-tab=market]');if(await p.isVisible('[data-act=back]'))await p.click('[data-act=back]');await p.click('table.q tbody tr:nth-child(2)');await p.click('[data-act=osell]');await p.waitForSelector('#sheet.on')}
 await p.click('#sheet .x');
 await p.click('#tabs [data-tab=fut]');ok(await onScreen('[data-act=fopen][data-d="1"]'),'期货页的开仓钮不用滚动就看得到');
 await p.click('[data-act=fopen][data-d="1"]');await p.waitForSelector('#sheet.on');
 d=await dupIds();em=await emptyCells();ok(!d.length,'期货下单：没有重复 id '+d);ok(!em.length,'期货下单：格子都有数 '+em);await p.click('#sheet .x');
 await p.click('#tabs [data-tab=opt]');await p.click('.tb tbody tr:nth-child(3) td:first-child button');await p.waitForSelector('#sheet.on');
 d=await dupIds();em=await emptyCells();ok(!d.length,'期权下单：没有重复 id '+d);ok(!em.length,'期权下单：格子都有数 '+em);await p.click('#sheet .x');
 ok(/%/.test(await p.textContent('#ov-s')),'关掉期权面板后，期权链头上的标的涨跌幅还在');
 // ⑬ 桌宠：今天跌 5% 是哭脸、涨 5% 是开心，换表情时冒一句话；结束时别把账户状态弄乱
 const pet=await p.evaluate(()=>{const B=__bri,G=B.G,$=s=>document.querySelector(s);const keep=G.eq[G.day-1],kx=G.eqx[G.day-1],cl=G.closed;G.closed=false;const eq=B.equity();
  G.eq[G.day-1]=G.eqx[G.day-1]=eq/0.95;B.UI.tick();const a=$('#g-pet').className,say=$('#g-say').classList.contains('on')&&$('#g-say').textContent.trim().length>0;
  G.eq[G.day-1]=G.eqx[G.day-1]=eq/1.05;B.UI.tick();const b=$('#g-pet').className;G.eq[G.day-1]=keep;G.eqx[G.day-1]=kx;G.closed=cl;B.UI.tick();return{a,b,say}});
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
