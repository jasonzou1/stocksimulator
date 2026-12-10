// 报数工具（不是门）：量大盘有多颠。每个时代 SEEDS 局，星条500 的日波动（年化）、一百天最大回撤的中位数、单日涨跌超过 3% 的天数占比、个股日波动的中位数
// 调 MKT_VOL / IDIO_VOL / NEWS_FX 之前先跑一遍、调完再跑一遍。跑法：NODE_PATH=/opt/node22/lib/node_modules /opt/node22/bin/node tests/tools/vol.js [每个时代几局，默认 12]
const {chromium}=require('playwright');const path=require('path');
const FILE='file://'+path.resolve(process.env.SIM_FILE||path.resolve(__dirname,'..','..','index.html'));const SEEDS=+process.argv[2]||12;
(async()=>{const b=await chromium.launch();const p=await b.newPage();await p.goto(FILE);await p.waitForTimeout(300);
const r=await p.evaluate((SEEDS)=>{const B=__bri,T=B.T,TT=T+1,out={};
 for(const e of B.ERAS){const vols=[],mdds=[],big=[],svol=[];
  for(let s=1;s<=SEEDS;s++){const M=B.genMarket(s*7717+11,e.id,'normal'),N=M.N,c=(i,d)=>M.px[i][d*TT+T];
   let ss=0,n=0,pk=c(N,0),mdd=0,bg=0;for(let d=1;d<=100;d++){const x=Math.log(c(N,d)/c(N,d-1));ss+=x*x;n++;if(Math.abs(x)>.03)bg++;pk=Math.max(pk,c(N,d));mdd=Math.max(mdd,1-c(N,d)/pk)}
   vols.push(Math.sqrt(ss/n*252));mdds.push(mdd);big.push(bg/100);
   for(let i=0;i<N;i++){let q=0;for(let d=1;d<=100;d++){const x=Math.log(c(i,d)/c(i,d-1));q+=x*x}svol.push(Math.sqrt(q/100))}}
  const med=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];
  out[e.id]=[med(vols),med(mdds),big.reduce((x,y)=>x+y,0)/big.length,med(svol)]}
 return out},SEEDS);
let line='';for(const[k,v]of Object.entries(r))line+=`${k.padEnd(9)} 年化${(v[0]*100).toFixed(0).padStart(3)}%  回撤中位${(v[1]*100).toFixed(0).padStart(3)}%  大日子${(v[2]*100).toFixed(0).padStart(3)}%  个股日波${(v[3]*100).toFixed(1)}%\n`;
console.log(line);await b.close()})();
