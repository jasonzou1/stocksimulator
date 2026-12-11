# 验门的牙：拿改坏的副本跑 smoke.js，每个变异都要退出 1、而且红的是预期那一条。
# 不是门（跑一遍要几十分钟），是「这道门真的会红」的复现命令。改了游戏代码以后，有的变异对不上原文了会报「对不上」——
# 那一条要么照新代码改一下，要么删掉，别让它悄悄跳过。
#
# 跑法（在仓库根目录）：
#   python3 tests/tools/mutants.py              # 全部
#   python3 tests/tools/mutants.py orders       # 一批（base / grade / orders / rogue / client / shop / sec / meta）
#   python3 tests/tools/mutants.py lmtpx gap    # 按名字挑
# 环境变量：NODE（node 可执行文件，默认 node）、NODE_PATH（playwright 所在的 node_modules）、JOBS（并行几个，默认 4）。
# 四个一起跑时电脑慢，门里点按钮偶尔会超时；报 BAD 的那几个单独再跑一遍再下结论。
import os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'index.html')
GATE = os.path.join(ROOT, 'tests', 'smoke.js')
NODE = os.environ.get('NODE', 'node')
JOBS = int(os.environ.get('JOBS', '4'))

# (批次, 名字, [(原文, 改成)], 预期红的那一行里有的字；几条里哪一条先红都算的，写成元组)
M = []
def add(batch, name, pairs, want):
    M.append((batch, name, pairs if isinstance(pairs, list) else [pairs], want))

# ---- base：美股规则、声音、颜色 ----
add('base', 'luld', ("if(store&&!reopen&&Math.abs(L[i]-D[i])>=LULD_LOG)", "if(false)"), 'LULD')
add('base', 'mwcb', ("const MWCB=[.07,.13,.2];", "const MWCB=[.5,.6,.7];"), '没熔断')
add('base', 'sfxname', ("ping:(s,at)=>", "pingx:(s,at)=>"), '音效名都在音效表里')
add('base', 'color', (":root.cn{--up:var(--red);--dn:var(--green)", ":root.cn{--up:var(--green);--dn:var(--red)"), '切到 A 股习惯')
add('base', 'physical', ("if(o.u===M.N||iv<.01){G.cash+=o.q*iv*MULT;", "if(true){G.cash+=o.q*iv*MULT;"), '自动行权')
add('base', 'ahspread', ("AH_SPREAD=.004", "AH_SPREAD=0"), '盘后按盘后价')
add('base', 'borrow', ("const noBorrow=i=>i<M.N&&M.stocks[i].si>.33&&!(G&&G.borrowOk&&G.borrowOk[i]);", "const noBorrow=i=>false;"), '借不到券')
add('base', 'cbblock', ("if(!G.closed&&mktHalted())return'全市场熔断，暂停交易';", ""), '熔断期间下单被拒')
# 市场生成一变（这里是合理价的初值多抽一点），录下来的价格指纹就对不上：老存档读回来会换一个市场
add('base', 'mktfp', ("fvL[i]=R.n()*.12}", "fvL[i]=R.n()*.13}"), '市场生成没变')
add('base', 'silent', ("g.gain.linearRampToValueAtTime(v,t+.006)", "g.gain.linearRampToValueAtTime(0,t+.006)"), '听得见')

# ---- grade：评级、风控条、周任务、技能（第一版） ----
add('grade', 'ddlines', ("const DD_LINES=[.05,.15,.3]", "const DD_LINES=[.1,.2,.3]"), '多回撤 16 个点降两档')
add('grade', 'bonus', ("if(o.mmdd>=.04&&o.mdd<=o.mmdd/2&&o.ret>=Math.max(0,o.iret))steps.push", "if(false)steps.push"), '升一档')
add('grade', 'starstep', ("STAR_STEP=8", "STAR_STEP=4"), '7 颗星不升')
add('grade', 'starmax', ("STAR_MAX=2", "STAR_MAX=9"), '最多升两档')
add('grade', 'liq', ("if(o.liqs)steps.push({t:'被强平过',s:1});", ""), '强平降一档')
add('grade', 'shield', ("DD_LINES.filter(x=>ex>=x).length-(o.shield?1:0)", "DD_LINES.filter(x=>ex>=x).length"), '风控豁免')
add('grade', 'clamp', ("return{g:GRADES[clamp(base+steps.reduce((a,x)=>a+x.s,0),0,GRADES.length-1)],base,steps}", "return{g:GRADES[base+steps.reduce((a,x)=>a+x.s,0)]||['','?'],base,steps}"), '最低就是 F')
add('grade', 'starsgive', ("let st=ok?def.s:0,intel=0;", "let st=ok?0:def.s,intel=0;"), '现金为王完成')
add('grade', 'mischk', ("chk:()=>holdings().cash>=.3", "chk:()=>holdings().cash>=1.3"), '现金为王完成')
add('grade', 'pickmis', ("case'pickmis':if(G){setMission(ds.id);", "case'pickmis':if(G){"), '点哪张卡下周就是哪个任务')
add('grade', 'perkq', ("if(G.perkPend>0)queueModal(showPerk);else if(G.secPend)", "if(false)queueModal(showPerk);else if(G.secPend)"), '周报关掉接着弹技能')
add('grade', 'vip', ("G.perks.vip?.5:1", "G.perks.vip?.8:1"), '佣金、借券费减半')
add('grade', 'pips', ("const c=k<rk.lost?'lost':k<rk.live?'near':'';", "const c=k<rk.lost?'x':k<rk.live?'near':'';"), '没被撑大')
add('grade', 'cashnet', ("cash:(G.cash-stockSides()[1])/eq", "cash:G.cash/eq"), '不够「现金为王」')
add('grade', 'resume', ("if(!G.wm)queueModal(()=>showWeekly(null));else nextPick()", "nextPick()"), '读档回来没有任务')
# 结算屏三道保险一起拿掉（技能窗自己的 G.over 判断、弹窗链 nextPick 的 G.over 判断、结算前先清回调），单拿一道另外的还兜得住
add('grade', 'endq', [("function showPerk(){if(G.over)return;", "function showPerk(){"), ("function nextPick(){if(G.over)return;", "function nextPick(){"), ("UI.end=res=>{closeSheet();UI.mq=[];modalCb=null;closeModal();", "UI.end=res=>{closeSheet();closeModal();")], '结算屏上不弹技能窗')

# ---- orders：挂单、速度 ----
add('orders', 'lmtpx', ("if(o.type==='lmt'){const mk=o.k==='f'?roundTo(p+o.side*.25,.25):p;px=jump?(o.side>0?Math.min(mk,o.px):Math.max(mk,o.px)):o.px}", "if(false){}"), '盘中穿过按限价成交')
add('orders', 'gap', ("const jump=gap||o.fz;", "const jump=false;"), '开盘跳空')
add('orders', 'ro', ("if(o.ro){if(pos*o.side>=0){UI.filled(o,null,'仓位已经没了');continue}q=Math.min(q,Math.abs(pos))}", ""), '平仓单：仓位没了就撤掉')
add('orders', 'frozen', ("return stHalted(o.i)||luld(o.i)}", "return stHalted(o.i)}"), '个股暂停期间不成交')
add('orders', 'fzplace', ("if(ordFrozen(o))o.fz=1;", ""), '个股暂停期间不成交')
# 机器人每天的不变式和专门那一条都盯着它，看机器人那局有没有碰上期货挂单到期，哪一条先红都算
add('orders', 'expiry', ("for(const o of G.orders.filter(o=>o.k==='f'&&o.e<=d)){G.orders=G.orders.filter(x=>x!==o);UI.filled(o,null,'合约到期了')}", ""), ('过期合约的挂单', '期货合约到期'))
add('orders', 'validate', (" if(ordHit(o,ordPx(o)))return o.type==='lmt'", " if(false)return o.type==='lmt'"), '价格挂错')
add('orders', 'stopbar', ("else if(G.perks.disc&&!jump)px=o.px;", "else if(!jump)px=o.px;"), '按触发那一根的价格')
add('orders', 'checkopen', (" deliverNews();\n checkOrders(true);", " deliverNews();"), '开盘跳空')
add('orders', 'speedmig', ("if(s.speed!==undefined&&s.spdv!==2)s.speed=Math.min(3,s.speed+1);", ""), '老设置里的 1×')
add('orders', 'speedorder', ("const SPEEDS=[{n:'0.5×',ms:360},{n:'1×',ms:180},{n:'2×',ms:90},{n:'4×',ms:45}];", "const SPEEDS=[{n:'1×',ms:180},{n:'2×',ms:90},{n:'4×',ms:45},{n:'0.5×',ms:360}];"), '速度四档')

# ---- rogue：内幕、换一批、技能池和技能效果、随机事件 ----
add('rogue', 'intelflag', ("intel:j===k?1:0", "intel:0"), '正好一个附送内幕')
add('rogue', 'intelgain', ("if(m.intel)intel++;", ""), '完成带内幕的任务拿到内幕')
add('rogue', 'intelnet', ("if(G.perks.intelnet)intel++", "0"), '完成带内幕的任务拿到内幕')
add('rogue', 'tipfuture', ("for(let k=G.seen+1;k<M.news.length;k++){const n=M.news[k];if(n.d>G.day+span)break;", "for(let k=0;k<M.news.length;k++){const n=M.news[k];if(n.d>G.day+span)break;"), '还没发生')
add('rogue', 'tipdir', ("a=Math.abs(n.j),dir=Math.sign(n.j);", "a=Math.abs(n.j),dir=-Math.sign(n.j);"), '方向对得上')
add('rogue', 'rrcost', ("else G.stars--;", "else 0;"), '换一批')
add('rogue', 'rrfree', ("const wk=UI.offerWk,free=G.perks.network&&!G.rrFree[wk];", "const wk=UI.offerWk,free=false;"), '换一批')
add('rogue', 'raritywt', ("RAR_W={1:6,2:3,3:1}", "RAR_W={1:1,2:1,3:1}"), '传说远比普通少见')
add('rogue', 'owned', ("let pool=PERKS.filter(p=>!G.perks[p.id]&&!locked('perk',p.id));", "let pool=PERKS.filter(p=>!locked('perk',p.id));"), '不给已有的')
add('rogue', 'mole', ("if(id==='mole')G.intel+=2;", "if(id==='mole')G.intel+=1;"), '线人')
add('rogue', 'gamblerfail', ("else if(G.perks.gambler)st=-1;", ""), '对赌协议：没完成')
add('rogue', 'contrarian', ("if(G.perks.contrarian&&CONTRA_MIS.includes(m.id))st++;", ""), '逆向投资者')
add('rogue', 'compound', ("*(G.perks.compound?2:1)", "*(G.perks.compound?1:1)"), '复利')
add('rogue', 'optpro', ("*(G.perks.optpro?0:1)", "*(G.perks.optpro?1:1)"), '期权专精')
add('rogue', 'fuse', ("&&!fz&&(G.perks.fuse&&!G.fuseUsed||G.ins>0)&&funds()>0){", "&&!fz&&(false&&G.perks.fuse&&!G.fuseUsed||G.ins>0)&&funds()>0){"), '保险丝')
add('rogue', 'radar', ("if(G.perks.radar&&d<DAYS){", "if(false){"), '天鹅雷达')
add('rogue', 'tvfee', ("dOf(G.day).wk===G.fx.feeWk?2:1)", "dOf(G.day).wk===G.fx.feeWk?1:1)"), '财经节目')
add('rogue', 'serverblock', ("\n if(!G.closed&&blocked())return'系统升级中，10:30 以后才能下单';", ""), '系统升级')
add('rogue', 'noopt', ("\n if(!forced&&G.fx&&G.fx.noOptWk===dOf(G.day).wk)return{ok:0,msg:'这周在配合证交会调查，不能交易期权'};", ""), '证交会来电')
add('rogue', 'evchain', ("else if(G.evPend)queueModal(showEvent);", ""), '周报关了接着弹事件')
add('rogue', 'evdefault', ("applyEvent(ev,ev.def)", "applyEvent(ev,1-ev.def)"), '周报关了接着弹事件')
add('rogue', 'intelflag2', ("const it=intelOn(i);if(it)f.push(", "const it=null;if(it)f.push("), '内幕小牌')
add('rogue', 'disc', ("else if(G.perks.disc&&!jump)px=o.px;", "else if(false)px=o.px;"), '止损纪律')

# ---- client：代客理财 ----
add('client', 'relative', ("exdd=(1-X[d]/G.peak)-(1-G.idx[d]/G.ipeak)", "exdd=(1-X[d]/G.peak)"), '大盘一样跌')
add('client', 'units', ("G.units+=amt/nav;G.flowIn+=amt", "G.units+=0;G.flowIn+=amt"), '申购')
add('client', 'raise', ("else{raiseCash(amt);G.cash-=amt;", "else{G.cash-=amt;"), '赎回')
add('client', 'lag', ("\n else if(ex4<-FLOW.lag){x-=Math.min(FLOW.outMax,(-ex4-FLOW.lag)*FLOW.lagK);why='跑输大盘太多'}", ""), '客户进出的规则 #3')
add('client', 'panic', ("if(exw<FLOW.panic){x-=FLOW.panicOut;", "if(false){x-=FLOW.panicOut;"), '客户进出的规则 #4')
add('client', 'inmax', ("inMax:.05", "inMax:.08"), '客户进出的规则 #1')
add('client', 'gradeaum', ("const res={fin,ret:fin/START_CASH-1,nav:pf/START_CASH-1,", "const res={fin,ret:pf/START_CASH-1,nav:pf/START_CASH-1,"), '代客理财的对账单')
add('client', 'series', (" const eq=perfEq();G.eq[d]=eq;G.idx[d]=at(M.N,d,T);", " const eq=equity();G.eq[d]=eq;G.idx[d]=at(M.N,d,T);"), '净值口径')
add('client', 'modetoggle', ("case'setmode':if(G&&!G.opened&&G.origin!=='heir'){G.client=ds.k==='client'?1:0;", "case'setmode':if(G&&!G.opened&&G.origin!=='heir'){"), '切到代客理财')
add('client', 'aumrec', ("\n G.aum[d]=equity();", ""), '规模')
add('client', 'statement', ("ln('期末规模',usd(res.fin)", "ln('期末资产',usd(res.fin)"), '代客理财的对账单')

# ---- shop：商场（能花的钱、价钱和限量、花钱不算回撤、情报的口径、服务、风控软件、量化交易机） ----
add('shop', 'spend', ("const spendable=()=>Math.max(0,Math.min(G.cash,avail()));", "const spendable=()=>Math.max(0,G.cash);"), '能花的钱 =')
add('shop', 'spendav', ("const spendable=()=>Math.max(0,Math.min(G.cash,avail()));", "const spendable=()=>Math.max(0,avail());"), '能花的钱 =')
add('shop', 'spendchk', (" const p=tierPrice(it);if(spendable()<p)return{ok:0,msg:", " const p=tierPrice(it);if(false)return{ok:0,msg:"), ('能花的钱 =', '钱不够买不了'))
add('shop', 'tipdouble', ("price:()=>TIP_PRICE*Math.pow(TIP_MUL,wkN('tip'))", "price:()=>TIP_PRICE"), '内幕消息：$12,000')
add('shop', 'tiplimit', ("why:()=>wkN('tip')>=TIP_WEEK?'这周卖完了':''", "why:()=>''"), '内幕消息：$12,000')
add('shop', 'tipweek', ("const shopWk=()=>dOf(G.day).wk,", "const shopWk=()=>0,"), '内幕消息下周恢复原价')
add('shop', 'pspent', ("G.shop.pspent+=p*(G.client?START_CASH/G.units:1);", ""), '不算回撤')
add('shop', 'pspentcl', ("G.shop.pspent+=p*(G.client?START_CASH/G.units:1);", "G.shop.pspent+=p;"), '代客理财：商场的钱按净值口径记')
add('shop', 'eqxpeak', ("G.peak=Math.max(G.peak,eqx);G.mdd=Math.max(G.mdd,1-eqx/G.peak);", "G.peak=Math.max(G.peak,eq);G.mdd=Math.max(G.mdd,1-eq/G.peak);"), '商场花的钱不算回撤，风控线不动')
add('shop', 'risknow', ("function riskNow(){const eq=perfEq()+G.shop.pspent,", "function riskNow(){const eq=perfEq(),"), '商场花的钱当场也不算回撤')
add('shop', 'report', ("return{d:ne.d,rd:ne.rd,good:tipGood(i,ne.d)}}", "return{d:ne.d,rd:ne.rd,good:!tipGood(i,ne.d)}}"), '分析师报告和研究所一个口径')
add('shop', 'repwin', ("if(ne&&ne.rd-G.day<=RPT_DAYS&&!G.tips", "if(ne&&!G.tips"), '分析师报告只卖最近')
add('shop', 'tipacc', ("(hnoise(i,gd,77)<TIP_ACC)", "(hnoise(i,gd,77)<.5)"), '准确率和真实结果对得上')
add('shop', 'valclose', ("buy:i=>{const d=G.closed?G.day:G.day-1,g=", "buy:i=>{const d=G.day-1,g="), '估值报告收盘以后买')
add('shop', 'valopen', ("buy:i=>{const d=G.closed?G.day:G.day-1,g=", "buy:i=>{const d=G.day,g="), '估值报告不偷看')
add('shop', 'ticket', ("else if(G.rrTix)G.rrTix--;else G.stars--;", "else G.stars--;"), '换任务券先于星星用')
add('shop', 'lawyer', ("why:()=>G.heat>0?'':'证交会现在没盯着你'", "why:()=>''"), '律师打点')
add('shop', 'hunter', ("price:()=>Math.round(HUNT_PRICE*Math.pow(HUNT_MUL,allN('hunter')))", "price:()=>HUNT_PRICE"), '猎头 $40,000')
add('shop', 'huntwin', ("buy:()=>{G.perkPend++;UI.hunt=true;queueModal(showPerk);", "buy:()=>{G.perkPend++;queueModal(showPerk);"), '猎头 $40,000')
add('shop', 'insure', ("(G.perks.fuse&&!G.fuseUsed||G.ins>0)", "(G.perks.fuse&&!G.fuseUsed)"), '保证金保险')
add('shop', 'insone', ("why:()=>G.ins?'已经有一张了':''", "why:()=>''"), '保证金保险')
add('shop', 'borrowok', ("&&!(G&&G.borrowOk&&G.borrowOk[i]);", ";"), '借券优先权')
add('shop', 'autostop', ("px=Math.round((long?Math.min(h.avg*(1-AUTO_STOP),p*.99)", "px=Math.round((long?Math.min(h.avg*(1-AUTO_STOP*2),p*.99)"), '风控软件 Lv1')
add('shop', 'autosync', ("if(G.gear&&G.gear.risk)syncAutoStop(i);", ""), '风控软件 Lv1')
add('shop', 'delev', ("if(G.gear&&G.gear.risk>=2)autoDelever();", ""), '风控软件 Lv2')
add('shop', 'gridbuy', ("if(!L&&p<=b.base*(1-st*k)){", "if(!L&&p<=b.base*(1-st*(k-1))){"), '量化机网格')
add('shop', 'gridsell', ("else if(L&&p>=b.base*(1-st*(k-1))){", "else if(L&&p>=b.base*(1-st*k)){"), '量化机网格')
add('shop', 'gridstop', ("if(p<b.base*(1-st*(BOT_LV+1)))stopBot(", "if(false)stopBot("), '跌穿最低一格就停手')
add('shop', 'dcacap', ("const q=Math.floor((b.cap-b.cost)/b.left/p);", "const q=Math.floor(b.cap/b.left/p);"), '量化机定投')
add('shop', 'dcaweek', ("if(wk===b.wk||b.left<=0)return;", "if(b.left<=0)return;"), '量化机定投')
add('shop', 'botsync', ("if(!b||!b.on)return;botSync();", "if(!b||!b.on)return;"), '你自己卖掉')
add('shop', 'botgear', ("function startBot(cfg){if(!G.gear.quant)return{ok:0,msg:'先在商场买量化交易机'};", "function startBot(cfg){"), '没买量化交易机开不了机')
add('shop', 'bottick', ("if(G.bot&&G.bot.on&&G.tick%BOT_EVERY===0)botStep();", ""), '量化机')
add('shop', 'stmt', ("${G.shop&&G.shop.spent?ln('商场消费',usd(G.shop.spent,0)):''}", ""), '商场消费')

# ---- sec：证交会（抢跑算关注、周五来信 / 立案、问询函、和解 / 打官司 / 禁入） ----
add('sec', 'secopen', ("G.intel--;G.intelLog.push(tip);metaStat('tips',1);return tip}", "G.intel--;G.heat++;G.intelLog.push(tip);metaStat('tips',1);return tip}"), '拆开内幕不加关注')
add('sec', 'secsize', ("size:[[.03,1],[.1,2],[.25,3]]", "size:[[.03,1],[.1,1],[.25,1]]"), '抢跑：仓位到总资产')
add('sec', 'secfloor', ("size:[[.03,1],[.1,2],[.25,3]]", "size:[[.01,1],[.1,2],[.25,3]]"), '抢跑：仓位到总资产')
add('sec', 'secopt', ("if(h&&opt)h+=SEC.opt;", ""), '加的仓里有期权再 +1')
add('sec', 'secpre', ("const sh=(G.st[i]||{q:0}).q-p0.s;", "const sh=(G.st[i]||{q:0}).q;"), '拆开之前就有的仓位不算')
add('sec', 'secdir', ("return{sh:tp.dir*(sh+op),op:tp.dir*op}}", "return{sh:Math.abs(sh+op),op:Math.abs(op)}}"), '反方向的不算')
add('sec', 'secgain', ("gain:a.sh*tp.dir*(mv.post-mv.pre)", "gain:a.sh*(mv.post-mv.pre)"), '获利按消息的方向算')
add('sec', 'sechook', ("  {const tp=G.intelLog.find(x=>x.k===k);if(tp)secTip(tp,n)}\n", ""), '抢跑：仓位到总资产')
add('sec', 'secinq', ("else if(R.chance(secInqP(h)))k='inq';", ""), '问询函：关注到 3 才会来')
add('sec', 'secwatch', ("watch:3,", "watch:2,"), '问询函：关注到 3 才会来')
add('sec', 'seccase', ("if(h>=SEC.case)k='case';else if", "if(false)k='case';else if"), '关注到 6 直接立案')
add('sec', 'seccool', ("else if(h>0&&G.sec.hitWk!==wk)G.heat=Math.max(0,h-SEC.cool);", ""), '一整周没抢跑，关注 −1')
add('sec', 'seccool2', ("else if(h>0&&G.sec.hitWk!==wk)G.heat=", "else if(h>0)G.heat="), '一整周没抢跑，关注 −1')
add('sec', 'secweek', ("if(wk&&d<DAYS){secWeek(d);", "if(wk&&d<DAYS){"), '真打到周五收盘')
add('sec', 'secnoopt', ("G.fx.noOptWk=nw;cut();return`配合调查", "cut();return`配合调查"), ('问询函', '证交会问询函'))
add('sec', 'secdeny', ("if(p.r<.5){G.heat=Math.max(0,G.heat-SEC.deny[0]);", "if(true){G.heat=Math.max(0,G.heat-SEC.deny[0]);"), '问询函：配合调查 / 请律师 / 否认一切')
add('sec', 'secfine', ("const x=secFine(SEC.fine[again?1:0]);secPay(x);G.sec.conv++;G.sec.marks.push({t:again?", "const x=secFine(SEC.fine[1]);secPay(x);G.sec.conv++;G.sec.marks.push({t:again?"), '立案和解')
add('sec', 'secgain0', ("const secGain=()=>G.sec.recs.reduce((a,x)=>a+Math.max(0,x.gain),0);", "const secGain=()=>G.sec.recs.reduce((a,x)=>a+x.gain,0);"), '立案和解')
add('sec', 'secmin', ("minFine:25000", "minFine:0"), '立案和解')
add('sec', 'secmark', ("s:again?2:1});secClose(0);\n  return`和解", "s:0});secClose(0);\n  return`和解"), ('立案和解', '最后一周'))
add('sec', 'secwin', ("if(p.r<secWinP()){secClose(0);", "if(p.r<1){secClose(0);"), '立案打官司')
add('sec', 'seclose', ("const x=secFine(SEC.fine[1]);secPay(x);G.sec.conv++;G.sec.marks.push({t:'内幕交易，打官司输了',s:2});", "const x=secFine(SEC.fine[0]);secPay(x);G.sec.conv++;G.sec.marks.push({t:'内幕交易，打官司输了',s:1});"), '立案打官司')
add('sec', 'secban', ("if(again){G.sec.marks.push({t:'内幕交易再犯，打官司输了：终身禁入',s:9});secClose(0);G.banned=1;endGame();return'打官司输了：终身禁入'}\n", ""), '再犯')
add('sec', 'secwinp', ("SEC.win-SEC.winOpt*r.filter(x=>x.opt).length-SEC.winN*Math.max(0,r.length-1)", "SEC.win"), '打官司的赢面看证据')
add('sec', 'secend', (" if(G.over)return;secEnd();G.over=true;", " if(G.over)return;G.over=true;"), '最后一周')
add('sec', 'secstmt', ("${G.sec&&G.sec.paid?ln('证交会（罚款和律师费）',usd(G.sec.paid,0),'dn'):''}", ""), '最后一周')
add('sec', 'secgrade', (" if(o.sec)for(const m of o.sec)steps.push(m);\n", ""), ('再犯', '最后一周'))
add('sec', 'secclean', ("if(G.sec.recs.length+G.sec.done.length>=3&&!G.sec.n.case&&!G.banned)give('clean');", ""), '全身而退')
add('sec', 'sectag', ('(G.heat>0?`<span class="tag sec${secLv(G.heat)}">证交会 ${G.heat}</span> `:\'\')+', ''), '风控条上挂')
add('sec', 'secpick', (" case'picksec':if(G&&G.secPend){const m=applySec(+ds.k);", " case'picksecx':if(G&&G.secPend){const m=applySec(+ds.k);"), ('问询函的窗', '立案的窗'))
add('sec', 'secchain', ("else if(G.secPend)queueModal(showSec);", ""), '真打到周五收盘')

# ---- meta：局外养成（锁、经历、声望、职级、老存档、出身、履历） ----
add('meta', 'mperk', ("let pool=PERKS.filter(p=>!G.perks[p.id]&&!locked('perk',p.id));", "let pool=PERKS.filter(p=>!G.perks[p.id]);"), '新存档')
add('meta', 'mev', ("return R.pick(EVENTS.filter(e=>!locked('ev',e.id)))}", "return R.pick(EVENTS)}"), '新存档')
add('meta', 'mdaily', ("function locked(k,id){if(G&&G.daily)return false;", "function locked(k,id){"), '新存档')
add('meta', 'mfall', ("FALL={perk:3,org:2}", "FALL={perk:0,org:2}"), '新存档')
add('meta', 'mtips', ("G.intelLog.push(tip);metaStat('tips',1);return tip}", "G.intelLog.push(tip);return tip}"), '拆 5 张内幕')
add('meta', 'munl', ("if(G)(G.unl=G.unl||[]).push(n);", ""), ('拆 5 张内幕', '连续完成 4 周'))
add('meta', 'mstops', ("  if(r&&r.ok&&o.type==='stp')metaStat('stops',1);\n", ""), '止损单成交')
add('meta', 'mliqs', ("let n=0;metaStat('liqs',1);", "let n=0;"), '止损单成交')
add('meta', 'mswans', ("if(n.swan)metaStat('swans',1)}}", "}}"), '止损单成交')
add('meta', 'mstreak', ("G.misStreak=ok?(G.misStreak||0)+1:0;", "G.misStreak=ok?1:0;"), '连续完成 4 周')
add('meta', 'mgain', ("(REP.grade[res.g]||0)+(res.stars||0)*REP.star+res.got.length*REP.ach)*(res.client?REP.client:1));\n m.rep+=gain", "(REP.grade[res.g]||0)+res.got.length*REP.ach)*(res.client?REP.client:1));\n m.rep+=gain"), '结算：声望')
add('meta', 'mclient', ("+res.got.length*REP.ach)*(res.client?REP.client:1));\n m.rep+=gain", "+res.got.length*REP.ach));\n m.rep+=gain"), '结算：声望')
add('meta', 'mopt', ("m.st.optBest=Math.max(m.st.optBest,res.optPnl||0);", ""), '结算：声望')
add('meta', 'mups', ("const ups=[];for(let j=r0+1;j<=r1;j++)ups.push(", "const ups=[];for(let j=r0+1;j<r0;j++)ups.push("), '升职')
add('meta', 'mbf', ("m.rep+=Object.keys(ach).length*REP.ach;if(ach.liq)m.st.liqs=1;return m}", "if(ach.liq)m.st.liqs=1;return m}"), '老存档')
add('meta', 'mbfclient', ("m.rep+=Math.round(((REP.grade[r.g]||0)+(r.stars||0)*REP.star)*(r.client?REP.client:1));", "m.rep+=Math.round((REP.grade[r.g]||0)+(r.stars||0)*REP.star);"), '老存档')
add('meta', 'mrank', ("const ORG_RANK=1,", "const ORG_RANK=0,"), '出身：交易员起')
add('meta', 'mretail', ("return[ORIGINS[0],...R.shuffle(pool.slice()).slice(0,2)]}", "return R.shuffle([ORIGINS[0],...pool]).slice(0,3)}"), '出身：交易员起')
add('meta', 'mperks', (" for(const id of o.perks)gainPerk(id);\n", ""), ('出身', '开局窗'))
add('meta', 'monce', ("if(!o||G.orgDone)return;G.orgDone=1;", "if(!o)return;G.orgDone=1;"), '出身：散户什么都不带')
add('meta', 'manalyst', (" if(o.id==='analyst'){G.intel+=1;G.heat=Math.max(G.heat,1)}\n", ""), '出身：散户什么都不带')
add('meta', 'mheirstars', (" if(o.id==='heir')addStars(HEIR_STARS)}", "}"), '出身：富二代')
add('meta', 'mfee', ("M.era.com*(G&&G.origin==='optdesk'?ORG_FEE:1)", "M.era.com"), '出身：期权自营员')
add('meta', 'mmacro', (" if(u!==undefined&&u<M.N&&G.origin==='macro')return'宏观对冲只做指数：个股和个股期权不碰';\n", ""), '出身：宏观对冲')
add('meta', 'mheirdd', ("const flowOutDD=()=>FLOW.outDD*(G&&G.origin==='heir'?HEIR_DD:1);", "const flowOutDD=()=>FLOW.outDD;"), '出身：富二代')
add('meta', 'mheirui', ("G.client=heir?1:SET.mode==='client'?1:0;", "G.client=SET.mode==='client'?1:0;"), '开局窗：出身三个钮')
add('meta', 'mapply', ("setMission(UI.offer[0].id);applyOrigin();openDay(1);", "setMission(UI.offer[0].id);openDay(1);"), '开局窗：选了')
add('meta', 'mstmt', ("${res.meta?ln('声望',", "${0?ln('声望',"), '结算：声望')
add('meta', 'mgold', ("<div class=\"stmt${res.meta&&res.meta.r1>=LEGEND?' gold':''}\">", "<div class=\"stmt\">"), '传奇')
add('meta', 'mcareer', ("\n case'career':careerBox();break;", ""), '履历窗')

src = open(SRC, encoding='utf-8').read()
OUT = tempfile.mkdtemp(prefix='mutants-')


def run(m):
    batch, name, pairs, want = m
    t = src
    for a, b in pairs:
        if t.count(a) != 1:
            return name, None, False, f'对不上：原文出现 {t.count(a)} 次（代码改过了，照新代码改这一条）'
        t = t.replace(a, b)
    f = os.path.join(OUT, name + '.html')
    open(f, 'w', encoding='utf-8').write(t)
    env = dict(os.environ, SIM_FILE=f)
    r = subprocess.run([NODE, GATE], env=env, capture_output=True, text=True, timeout=1800, cwd=ROOT)
    wants = want if isinstance(want, tuple) else (want,)
    hit = [l for l in r.stdout.splitlines() if '✗' in l and any(w in l for w in wants)]
    return name, r.returncode, bool(hit), (hit[0].strip()[:120] if hit else (r.stdout + r.stderr)[-240:].replace('\n', ' '))


pick = sys.argv[1:]
todo = [m for m in M if not pick or m[0] in pick or m[1] in pick]
bad = 0
with ThreadPoolExecutor(JOBS) as ex:
    for name, code, hit, line in ex.map(run, todo):
        good = code == 1 and hit
        bad += not good
        print(('OK ' if good else 'BAD'), name, 'exit', code, '|', line, flush=True)
print(f'{len(todo) - bad} / {len(todo)} 个变异按预期红了')
sys.exit(1 if bad else 0)
