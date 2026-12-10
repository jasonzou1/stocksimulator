// 报数工具（没有断言）：一张内幕值多少钱、照着它重仓会被罚多少。
// 每个时代若干局，开局第一天拆一张内幕，量那条消息出来那一刻股价往消息方向走了多少（证交会算获利用的就是这个价差），
// 再按「重仓总资产的 30%」折成获利，和立案和解要交的钱（退还获利 + 1 倍、至少 SEC.minFine）摆在一起。
//   NODE_PATH=/opt/node22/lib/node_modules node tests/tools/secgain.js [每个时代几局，默认 30]
const {chromium}=require('playwright');const path=require('path');
const FILE=process.env.SIM_FILE||path.join(__dirname,'..','..','index.html');const N=+process.argv[2]||30;
(async()=>{const b=await chromium.launch();const p=await b.newPage();await p.goto('file://'+path.resolve(FILE));await p.waitForTimeout(200);
 const r=await p.evaluate(N=>{const B=__bri;B.SET.pauseMajor=false;B.SET.events=false;const mv=[],kinds={};
  for(const e of B.ERAS)for(let s=1;s<=N;s++){B.startGame(s*7919+e.id.length,e.id,'normal',false);document.getElementById('modal').classList.remove('on');B.openDay(1);const G=B.G;G.intel=1;
   const tp=B.openIntel();if(!tp||tp.none)continue;const n=B.M.news[tp.k],m=B.secMove(tp.i,n);mv.push(tp.dir*(m.post/m.pre-1));kinds[n.kind]=(kinds[n.kind]||0)+1}
  mv.sort((a,b)=>a-b);const q=x=>mv[Math.min(mv.length-1,Math.floor(x*mv.length))];
  return{n:mv.length,kinds,against:mv.filter(x=>x<0).length/mv.length,q10:q(.1),q25:q(.25),q50:q(.5),q75:q(.75),q90:q(.9),mean:mv.reduce((a,b)=>a+b,0)/mv.length,minFine:B.SEC.minFine,fine0:B.SEC.fine[0]}},N);
 const pc=x=>(x*100).toFixed(1)+'%',g=x=>'$'+Math.round(x*3e5).toLocaleString('en-US');
 console.log(`拆了 ${r.n} 张（${Object.entries(r.kinds).map(([k,v])=>k+' '+v).join('、')}）`);
 console.log(`消息出来那一刻往消息方向走了：10% 分位 ${pc(r.q10)}、25% ${pc(r.q25)}、中位 ${pc(r.q50)}、75% ${pc(r.q75)}、90% ${pc(r.q90)}；平均 ${pc(r.mean)}；走反了的 ${pc(r.against)}`);
 console.log(`重仓 30% 的获利：中位 ${g(r.q50)}、75% 分位 ${g(r.q75)}、90% 分位 ${g(r.q90)}`);
 const fine=x=>Math.max(r.minFine,x*3e5*(1+r.fine0));
 console.log(`和解要交：中位 $${Math.round(fine(r.q50)).toLocaleString('en-US')}、90% 分位 $${Math.round(fine(r.q90)).toLocaleString('en-US')}（一笔案底）`);
 await b.close()})();
