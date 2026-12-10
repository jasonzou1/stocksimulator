// 报数工具（不是门）：几种打法在十个时代 × N 局里拿到的评级分布。看「梭哈」是不是最优解。
// 按每天收盘价回测（不看盘中），强平按维持保证金算：期货 5.5%、融资买股 25%。
// 有 __bri.gradeFinal（风控评级）就同时报新旧两种评级；没有就只报按收益率的旧评级。新评级按大盘同期的回撤比，机器人不做周任务（星星算 0）。
// 跑法：NODE_PATH=/opt/node22/lib/node_modules /opt/node22/bin/node tests/tools/styles.js [每个时代几局，默认 20]
const {chromium}=require('playwright');const path=require('path');
const FILE='file://'+(process.env.SIM_FILE?path.resolve(process.env.SIM_FILE):path.resolve(__dirname,'..','..','index.html'));
const SEEDS=+process.argv[2]||20;
(async()=>{const b=await chromium.launch();const p=await b.newPage();await p.goto(FILE);await p.waitForTimeout(300);
const r=await p.evaluate((SEEDS)=>{const B=__bri,T=B.T,TT=T+1,acc={};
 const GR=['SSS','SS','S','A','B','C','D','E','F'];
 for(const e of B.ERAS)for(let s=1;s<=SEEDS;s++){const seed=s*104729+7;B.startGame(seed,e.id,'normal',false);document.getElementById('modal').classList.remove('on');
  const M=B.M,N=M.N,cl=(i,d)=>M.px[i][d*TT+T],E0=1e6,rate=d=>M.rates[d]||M.era.r0;
  const curves={},liq={};
  // 梭哈期货：第一天收盘按初始保证金开满多单，一直拿着（到期按同样手数移仓）；跌破维持保证金就爆仓离场
  {let E=E0,n=0,e=M.fexp.find(x=>x>=1),F=B.futPx(e,1,T),dead=false;n=Math.floor(E/(F*50*.06));const v=[E0];
   for(let d=1;d<=100;d++){if(d===1){v.push(E);continue}if(dead){v.push(E);continue}
    const F1=B.futPx(e,d,T);E+=n*50*(F1-F);F=F1;if(d===e){const nx=M.fexp.find(x=>x>e);e=nx;F=B.futPx(e,d,T)}
    if(E<=0){E=0;dead=true}else if(E<n*50*F*.055){dead=true}v.push(E)}curves['梭哈期货']=v;liq['梭哈期货']=dead}
  // 梭哈单股：随便挑一只，两倍融资买满，拿到底；权益跌破持仓市值的 25% 就被强平
  {const i=(seed>>>3)%N;let q=Math.floor(2*E0/cl(i,1)),cash=E0-q*cl(i,1),dead=false,E=E0;const v=[E0];
   for(let d=1;d<=100;d++){if(!dead){cash-=Math.max(0,-cash)*(rate(d)+.02)/252;E=cash+q*cl(i,d);if(E<=.25*q*cl(i,d)){cash=E;q=0;dead=true;E=Math.max(0,E)}}v.push(Math.max(0,E))}curves['梭哈单股']=v;liq['梭哈单股']=dead}
  // 梭哈期权：每次全仓买热门股（近十天涨得最猛）虚值 5% 的两周看涨期权
  {let cash=E0,pos=null;const v=[E0];
   for(let d=1;d<=100;d++){if(pos&&pos.e===d){const S=cl(pos.u,d);cash+=pos.q*Math.max(0,S-pos.k)*100;pos=null}
    else if(!pos&&d<100&&cash>100){const e=M.oexp.filter(x=>x>d)[1];if(e&&e<=100){const u=[...Array(N).keys()].sort((a,b)=>cl(b,d)/cl(b,Math.max(0,d-10))-cl(a,d)/cl(a,Math.max(0,d-10)))[0];
     const S=cl(u,d),st=B.strikesFor?null:null;const K=Math.round(S*1.05);const ask=Math.max(.01,B.optQuote(u,'C',K,e,d,T).ask);const q=Math.min(2000,Math.floor(cash/(ask*100)));if(q>0){cash-=q*ask*100;pos={u,k:K,e,q}}}}
    let val=cash;if(pos)val+=pos.q*B.optQuote(pos.u,'C',pos.k,pos.e,d,T).mid*100;v.push(val)}curves['梭哈期权']=v}
  // 分散半仓：六只股票等权，一共六成仓位，拿到底
  {const ids=[...Array(N).keys()].sort((a,b)=>((a*7919+seed)%97)-((b*7919+seed)%97)).slice(0,6);const q=ids.map(i=>E0*.1/cl(i,1));const v=[E0];
   for(let d=1;d<=100;d++){let E=E0*.4;ids.forEach((i,k)=>E+=q[k]*cl(i,d));v.push(E)}curves['分散六成']=v}
  for(const x of B.RIVALS)curves[x.n]=M.rivals[x.id];
  const iv=Array.from({length:101},(_,d)=>cl(N,d));let ip=iv[0],mmdd=0;for(const x of iv){ip=Math.max(ip,x);mmdd=Math.max(mmdd,1-x/ip)}const iret=iv[100]/iv[0]-1;
  for(const[k,v]of Object.entries(curves)){let pk=v[0],mdd=0;for(const x of v){pk=Math.max(pk,x);mdd=Math.max(mdd,1-x/pk)}
   const ret=v[100]/E0-1,broke=v[100]<=0,old=broke?8:GR.indexOf((B.gradeOf?B.gradeOf(ret):null)?.[1]??'F');
   const nw=B.gradeFinal?GR.indexOf(B.gradeFinal({ret,mdd,mmdd,iret,stars:0,liqs:liq[k]?1:0,broke}).g[1]):null;
   const a=acc[k]=acc[k]||{ret:[],mdd:[],old:[],nw:[]};a.ret.push(ret);a.mdd.push(mdd);a.old.push(old);if(nw!=null)a.nw.push(nw)}}
 const med=a=>{const s=a.slice().sort((x,y)=>x-y);return s[Math.floor(s.length/2)]};
 return Object.entries(acc).map(([k,a])=>({k,ret:med(a.ret),mdd:med(a.mdd),oldTop:a.old.filter(g=>g<=2).length/a.old.length,oldF:a.old.filter(g=>g>=7).length/a.old.length,oldAvg:a.old.reduce((x,y)=>x+y,0)/a.old.length,
  nwTop:a.nw.length?a.nw.filter(g=>g<=2).length/a.nw.length:null,nwF:a.nw.length?a.nw.filter(g=>g>=7).length/a.nw.length:null,nwAvg:a.nw.length?a.nw.reduce((x,y)=>x+y,0)/a.nw.length:null}))},SEEDS);
const f=v=>v==null?'   —':(v*100).toFixed(0).padStart(4)+'%',g=v=>v==null?'  —':v.toFixed(2).padStart(5);
console.log('打法'.padEnd(10),' 中位收益','中位回撤',' S以上(旧)','E/F(旧)','平均档(旧)',' S以上(新)','E/F(新)','平均档(新)','   （档：0=SSS … 8=F，越小越好）');
for(const x of r)console.log(x.k.padEnd(10),f(x.ret).padStart(8),f(x.mdd).padStart(8),f(x.oldTop).padStart(9),f(x.oldF).padStart(8),g(x.oldAvg).padStart(9),f(x.nwTop).padStart(9),f(x.nwF).padStart(8),g(x.nwAvg).padStart(9));
await b.close()})();
