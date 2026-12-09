// 报数工具：持有 h 天的真实涨跌方差 ÷ 按当天隐含波动率外推的方差（ivS，不含期限修正和财报溢价）。
// 新闻带来的漂移会连着走好几天，所以 h 越长比值越大；ivAt 里的期限修正 1+.72(1−e^(−天数/6)) 就是照这张表拟合的。
// 跑法：NODE_PATH=/opt/node22/lib/node_modules /opt/node22/bin/node stock-sim/tests/tools/ivhorizon.js
const {chromium}=require('playwright');const path=require('path');
const FILE='file://'+(process.env.SIM_FILE?path.resolve(process.env.SIM_FILE):path.resolve(__dirname,'..','..','index.html'));
(async()=>{const b=await chromium.launch();const p=await b.newPage();await p.goto(FILE);await p.waitForTimeout(300);
const r=await p.evaluate(()=>{const B=__bri;const acc={};const add=(k,rr,vv)=>{const a=acc[k]=acc[k]||{r:0,v:0,n:0};a.r+=rr;a.v+=vv;a.n++};
 for(const e of B.ERAS)for(let s=1;s<=10;s++){const M=B.genMarket(s*6151+5,e.id,'normal');const N=M.N;const close=(i,d)=>M.px[i][d*49+48];
  for(let d=1;d<=99;d++)for(let u=0;u<=N;u++){if(u<N&&M.halt[u][d])continue;const iv=M.ivS[u][d+1]||M.ivS[u][d];
   for(const h of [1,5,10,20]){if(d+h>100)continue;const rr=Math.log(close(u,d+h)/close(u,d));add((u===N?'指数':'个股')+' '+h+'天',rr*rr,iv*iv*h/250)}}}
 return Object.entries(acc).map(([k,a])=>[k,(a.r/a.v).toFixed(2),a.n])});
for(const x of r)console.log(x[0].padEnd(8),'方差比',x[1],'样本',x[2]);await b.close()})();
