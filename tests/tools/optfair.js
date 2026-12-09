// 报数工具（不是门）：期权定价公不公道。按收盘卖价买入、持有到期，到期价值 ÷ 权利金 的平均值。
// >1 说明期权整体偏便宜（买方躺赢），<1 是卖方收保险费。v0.1 校准后：个股平值 ≈0.98、虚值认购 ≈0.95、虚值认沽 ≈0.75；指数平值 ≈1.03。
// 跑法：NODE_PATH=/opt/node22/lib/node_modules /opt/node22/bin/node stock-sim/tests/tools/optfair.js [每个时代几局，默认 12]
const {chromium}=require('playwright');const path=require('path');
const FILE='file://'+(process.env.SIM_FILE?path.resolve(process.env.SIM_FILE):path.resolve(__dirname,'..','..','index.html'));
const SEEDS=+process.argv[2]||12;
(async()=>{const b=await chromium.launch();const p=await b.newPage();await p.goto(FILE);await p.waitForTimeout(300);
const r=await p.evaluate((SEEDS)=>{const B=__bri;const acc={};const add=(k,pay,cost)=>{const a=acc[k]=acc[k]||{pay:0,cost:0,n:0,win:0};a.pay+=pay;a.cost+=cost;a.n++;if(pay>cost)a.win++};
 for(const e of B.ERAS)for(let s=1;s<=SEEDS;s++){B.startGame(s*7717+11,e.id,'normal',false);const M=B.M,G=B.G,N=M.N;
  const close=(i,d)=>M.px[i][d*49+48];
  for(const d of [1,10,20,30,40,50,60,70,80,90]){const E=[10,20,30,40,50,60,70,80,90,100].find(x=>x>d);if(!E)continue;
   G.day=d;G.tick=48;G.closed=1;
   const ids=[...Array(N).keys()].filter(i=>!M.halt[i][d]);
   const mom=ids.slice().sort((a,b)=>close(b,d)/close(b,Math.max(0,d-10))-close(a,d)/close(a,Math.max(0,d-10)));
   const sets={'强势股':[mom[0]],'弱势股':[mom[mom.length-1]],'随机股':[ids[(s*31+d)%ids.length]]};
   for(const [nm,us] of Object.entries(sets))for(const u of us){const S=close(u,d);const st=B.strikesFor(u).step;
    for(const [mn,mult,cp] of [['虚值10%认购',1.1,'C'],['平值认购',1.0,'C'],['虚值10%认沽',.9,'P']]){const K=Math.round(S*mult/st)*st;const q=B.optQuote(u,cp,K,E,d,48);if(!(q.ask>0))continue;
     const SE=close(u,E);const pay=Math.max(0,cp==='C'?SE-K:K-SE);add(nm+' '+mn,pay,q.ask);add('全部个股 '+mn,pay,q.ask)}}
   {const u=N,S=close(u,d),st=B.strikesFor(u).step;for(const [mn,mult,cp] of [['虚值5%认购',1.05,'C'],['平值认购',1.0,'C'],['虚值5%认沽',.95,'P']]){const K=Math.round(S*mult/st)*st;const q=B.optQuote(u,cp,K,E,d,48);if(!(q.ask>0))continue;const SE=close(u,E);add('指数 '+mn,Math.max(0,cp==='C'?SE-K:K-SE),q.ask)}}
  }}
 return Object.entries(acc).map(([k,a])=>[k,(a.pay/a.cost).toFixed(2),(a.win/a.n*100).toFixed(0)+'%',a.n])},SEEDS);
console.log('策略'.padEnd(18),'到期价值/权利金','赚钱的比例','样本');for(const x of r)console.log(x[0].padEnd(18),String(x[1]).padStart(8),String(x[2]).padStart(10),String(x[3]).padStart(8));
await b.close()})();
