// 报数工具：五位同场对手一百天后的收益分布（十个时代 × 30 局）。梭哈阿强应该大多数局亏光、偶尔翻几倍，而不是动辄几千倍。
// 跑法：NODE_PATH=/opt/node22/lib/node_modules /opt/node22/bin/node stock-sim/tests/tools/rivals.js
const {chromium}=require('playwright');const path=require('path');
const FILE='file://'+(process.env.SIM_FILE?path.resolve(process.env.SIM_FILE):path.resolve(__dirname,'..','..','index.html'));
(async()=>{const b=await chromium.launch();const p=await b.newPage();await p.goto(FILE);await p.waitForTimeout(300);
const r=await p.evaluate(()=>{const B=__bri,res={};
 for(const e of B.ERAS)for(let s=1;s<=30;s++){B.startGame(s*104729+7,e.id,'normal',false);const R=B.M.rivals;for(const k in R)(res[k]=res[k]||[]).push(R[k][100]/1e6-1)}
 const q=(a,x)=>{const s=a.slice().sort((x,y)=>x-y);return s[Math.floor(x*(s.length-1))]};const nm=Object.fromEntries(B.RIVALS.map(x=>[x.id,x.n]));
 return Object.entries(res).map(([k,a])=>[nm[k]||k,q(a,.1),q(a,.5),q(a,.9),Math.max(...a),a.filter(v=>v<-.9).length/a.length,a.filter(v=>v>1).length/a.length])});
const f=v=>(v*100).toFixed(0).padStart(6)+'%';console.log('对手'.padEnd(8),'   P10','  中位','   P90','   最高',' 亏光',' 翻倍');
for(const x of r)console.log(x[0].padEnd(8),f(x[1]),f(x[2]),f(x[3]),f(x[4]),f(x[5]),f(x[6]));await b.close()})();
