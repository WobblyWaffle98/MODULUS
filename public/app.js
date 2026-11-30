const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),f2=x=>x.toFixed(2),sg=x=>(x>=0?'+':'')+x.toFixed(2);
const LS=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}},SV=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const NAMES={'BZ=F':'Brent crude, front month','CL=F':'WTI crude, front month','NG=F':'Henry Hub natural gas, front month','HO=F':'NY Harbor ULSD, front month','RB=F':'RBOB gasoline, front month','TTF=F':'Dutch TTF gas, front month'};
const UN=s=>({'NG=F':'$/MMBtu','HO=F':'$/gal','RB=F':'$/gal','TTF=F':'€/MWh'})[s]||'$/bbl';
let SYM=LS('hz-sym','BZ=F'),RULES=LS('hz-rules',null),EVS=LS('hz-evs',[]),SET=Object.assign({poll:60,notif:false,sound:true},LS('hz-set',{})),CR='3M',K='lvl',draft=[],MD='all',TM=null,CERR=null;
if(!Array.isArray(RULES))RULES=[{n:'Hourly shock',sym:'BZ=F',c:[{k:'mom',dir:'moves',amt:3,unit:'%',win:60}],m:'all',on:false,st:null,last:null}];
const DATA={};
/* ---------- data ---------- */
async function yf(sym,iv,rg){let r;try{r=await fetch(`/.netlify/functions/yahoo?symbol=${encodeURIComponent(sym)}&interval=${iv}&range=${rg}`)}catch(e){throw new Error('Cannot reach the data function. Deploy to Netlify or run "netlify dev".')}
 if(r.status==404&&!(r.headers.get('content-type')||'').includes('json'))throw new Error('The /.netlify/functions/yahoo endpoint was not found. Deploy to Netlify or run "netlify dev".');
 let j;try{j=await r.json()}catch(e){throw new Error('Unexpected response from the data function.')}
 const res=j.chart&&j.chart.result&&j.chart.result[0];if(!res)throw new Error((j.chart&&j.chart.error&&j.chart.error.description)||j.error||'No data for this symbol.');
 const q=res.indicators.quote[0],bars=[];(res.timestamp||[]).forEach((t,i)=>{if(q.close[i]!=null)bars.push({t:t*1000,o:q.open[i]??q.close[i],h:q.high[i]??q.close[i],l:q.low[i]??q.close[i],c:q.close[i]})});
 if(!bars.length)throw new Error('Yahoo returned no price bars for '+sym+'.');return{meta:res.meta||{},bars}}
async function refresh(sym){const d=DATA[sym]||(DATA[sym]={});try{const[i,dl]=await Promise.all([yf(sym,'5m','5d'),d.dT&&Date.now()-d.dT<6e5?null:yf(sym,'1d','1y')]);d.intra=i.bars;d.meta=i.meta;if(dl){d.daily=dl.bars;d.dT=Date.now()}d.t=Date.now();d.err=null}catch(e){d.err=e.message}return d}
const off=d=>(d.meta&&d.meta.gmtoffset)||0,last=d=>d&&d.intra&&d.intra[d.intra.length-1];
let NEXT=0,CHK=false;
async function tick(){clearTimeout(TM);CHK=true;renderCd();try{await tick2()}finally{CHK=false;NEXT=Date.now()+SET.poll*1000;TM=setTimeout(tick,SET.poll*1000);renderCd()}}
async function tick2(){const syms=new Set([SYM,...RULES.filter(r=>r.on).map(r=>r.sym)]);await Promise.all([...syms].map(refresh));
 for(const r of RULES.filter(r=>r.on)){const d=DATA[r.sym];if(!d||d.err||!d.intra||!d.intra.length)continue;const dd={intra:d.intra,daily:d.daily||[],off:off(d),unit:UN(r.sym)},e=HZ.step(r,dd,Date.now());if(e)fire(r,e,false,last(d).c)}
 SV('hz-rules',RULES);renderAll()}
/* ---------- alerts ---------- */
function toast(t){const e=$('#toast');e.textContent=t;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,6000)}
function beep(){if(!SET.sound)return;try{const c=new(window.AudioContext||window.webkitAudioContext)(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.frequency.value=880;g.gain.setValueAtTime(.15,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.5);o.start();o.stop(c.currentTime+.5)}catch(e){}}
async function notify(title,body){if(!SET.notif||!('Notification' in window)||Notification.permission!='granted')return false;
 try{const reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();if(reg){await reg.showNotification(title,{body});return true}new Notification(title,{body});return true}catch(e){toast('The browser blocked the notification: '+e.message);return false}}
function fire(r,e,test,px){const ev={t:Date.now(),n:r.n,sym:r.sym,px,test,d:e.res.map(x=>`${x.txt}: ${x.info}`)};EVS.unshift(ev);EVS=EVS.slice(0,100);SV('hz-evs',EVS);
 toast((test?'Test alert: ':'Alert: ')+r.n+' ('+r.sym+' '+f2(px)+')');beep();
 notify((test?'[Test] ':'')+'MODULUS alert: '+r.n,`${r.sym} ${f2(px)}\n${ev.d.join('\n')}`);if(document.hidden)document.title='🔔 '+r.n+' · MODULUS';renderEvs()}
/* ---------- header, monitor ---------- */
const dtime=t=>new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
function renderHead(){const d=DATA[SYM]||{},l=last(d);$('#inst').textContent=SYM+' · '+(NAMES[SYM]||'custom symbol');
 if(!l){$('#px').textContent='—';$('#chg').textContent='';$('#perf').innerHTML='';return}
 const o=off(d),px=l.c,today=HZ.ld(Date.now(),o),dl=d.daily||[],prev=[...dl].reverse().find(b=>HZ.ld(b.t,o)<today);
 $('#px').textContent=f2(px);if(prev){const x=px-prev.c;$('#chg').innerHTML=`<span class="${x>=0?'up':'dn'}">${sg(x)} (${sg(x/prev.c*100)}%)</span>`}
 const n=new Date(),y=n.getFullYear(),m=n.getMonth(),P=[['MTD',`${y}-${String(m+1).padStart(2,'0')}-01`],['QTD',`${y}-${String(Math.floor(m/3)*3+1).padStart(2,'0')}-01`],['YTD',`${y}-01-01`]];
 $('#perf').innerHTML=P.map(([lb,s])=>{const b=[...dl].reverse().find(x=>HZ.ld(x.t,o)<s);if(!b)return`<span class="pill">${lb} <b>n/a</b></span>`;const x=px-b.c;return`<span class="pill" title="Since the close of ${HZ.ld(b.t,o)}">${lb} <b class="${x>=0?'up':'dn'}">${sg(x/b.c*100)}%</b> <small>${sg(x)}</small></span>`}).join('')}
function renderMon(){const d=DATA[SYM]||{},l=last(d),box=$('#bs');
 $('#bp').textContent=l?f2(l.c):'—';
 if(d.err){box.className='warn';box.textContent=d.err+(l?' Showing the last data received.':'')}
 else if(l){const age=(Date.now()-l.t)/6e4;box.className='note';box.textContent=age>25?`Last price ${dtime(l.t)} (${Math.round(age)} min old). The market may be closed. Yahoo Finance quotes are delayed.`:`Last price ${dtime(l.t)} · refreshed ${dtime(d.t)} · Yahoo Finance, delayed`}
 else{box.className='note';box.textContent='Loading from Yahoo Finance…'}
 const n=RULES.filter(r=>r.on).length;$('#act').textContent=`${n} active rule${n==1?'':'s'}. Alerts are checked every ${SET.poll>=60?SET.poll/60+' min':SET.poll+' s'} while this page stays open.`}
function renderCd(){const e=$('#cd'),b=$('#cdb');if(CHK){e.textContent='Checking rules now…';b.style.width='100%';return}if(!NEXT){e.textContent='';return}const s=Math.max(0,Math.ceil((NEXT-Date.now())/1000));e.textContent=`Next check in ${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;b.style.width=Math.min(100,100-s/SET.poll*100)+'%'}
setInterval(renderCd,1000);
function renderEvs(){$('#evl').innerHTML=EVS.length?EVS.map((x,i)=>`<div class="ri"><b>${esc(x.n)}</b>${x.test?'<span class="tag">Test</span>':''}<span class="tag">${esc(x.sym)} ${f2(x.px)}</span><button class="x" data-i="${i}" aria-label="Remove alert" style="float:right">✕</button><div class="note">${new Date(x.t).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}</div>${x.d.map(t=>`<div class="mu">${esc(t)}</div>`).join('')}</div>`).join(''):'<p class="mu">No alerts yet. Activate a rule and keep this page open.</p>'}
/* ---------- rules ---------- */
const msg=t=>$('#msg').textContent=t,opt=(l,v)=>l.map(([a,b])=>`<option value="${a}"${a==v?' selected':''}>${b}</option>`).join('');
function form(){const l=last(DATA[SYM]),def=l?Math.round(l.c):'';let h;
 if(K=='lvl')h=`<select id="lo" aria-label="Condition">${opt(Object.entries(HZ.OPS))}</select><input class="f" id="lvl-val" value="${def}" size="7" inputmode="decimal" aria-label="Price level"> ${UN(SYM)}`;
 else if(K=='mom')h=`<select id="md" aria-label="Direction">${opt([['moves','moves up or down'],['rises','rises'],['falls','falls']])}</select> by <input class="f" id="ma" value="3" size="4" inputmode="decimal" aria-label="Amount"><select id="mu" aria-label="Unit">${opt([['%','%'],['$',UN(SYM)]])}</select> within <select id="mw" aria-label="Time window">${opt(Object.entries(HZ.WIN))}</select>`;
 else{const A=[['price','daily close'],['SMA 20','20-day SMA'],['EMA 9','9-day EMA']],B=[['SMA 50','50-day SMA'],['EMA 21','21-day EMA'],['SMA 200','200-day SMA'],['SMA 20','20-day SMA']];h=`<select id="ta">${opt(A)}</select><select id="to">${opt([['xa','crosses above'],['xb','crosses below']])}</select><select id="tb">${opt(B)}</select>`}
 $('#ff').innerHTML=h}
function cond(){const v=id=>$('#'+id).value;
 if(K=='lvl'){const x=+v('lvl-val');if(!(x>0)){msg('Enter a price level above zero.');return}return{k:'lvl',op:v('lo'),v:x}}
 if(K=='mom'){const x=+v('ma');if(!(x>0)){msg('Enter an amount above zero.');return}return{k:'mom',dir:v('md'),amt:x,unit:v('mu'),win:+v('mw')}}
 if(v('ta')==v('tb')){msg('Pick two different lines to compare.');return}return{k:'ta',a:v('ta'),op:v('to'),b:v('tb')}}
function drawD(){$('#dr').innerHTML=draft.map((c,i)=>`<li><span>${i?`<span class="op">${MD=='all'?'AND':'OR'}</span>`:''}${esc(HZ.txt(c,UN(SYM)))}</span><button class="x" data-i="${i}" aria-label="Remove condition">✕</button></li>`).join('')+(draft.length>1?`<li><select id="mdm" aria-label="Combine conditions"><option value="all"${MD=='all'?' selected':''}>All conditions must be met</option><option value="any"${MD=='any'?' selected':''}>Any condition is enough</option></select></li>`:'')}
function drawL(){$('#list').innerHTML=RULES.length?RULES.map((r,i)=>{const ev=r.on&&r.ev,mc=ev?ev.res.filter(x=>x.met).length:0,st=!r.on?'Inactive':r.st?'Rule is met now. Alerts on each check while it remains met.':'Armed and waiting.';
 return`<div class="ri"><b>${esc(r.n)}</b><span class="tag">${esc(r.sym)}</span><span class="tag ${r.on?'on':''}">${r.on?'Active':'Inactive'}</span>
 ${r.c.map((c,j)=>`<div class="mu">${ev&&ev.res[j]&&ev.res[j].met?'●':'○'} ${esc(HZ.txt(c,UN(r.sym)))}${ev&&ev.res[j]?`<div class="note" style="margin-left:14px">${esc(ev.res[j].info)}</div>`:''}</div>`).join('')}
 <div class="note">${r.c.length>1&&r.on?`${mc} of ${r.c.length} conditions met. ${r.m=='all'?'All are needed.':'Any one is enough.'} `:''}${st}</div>
 <div class="acts"><button class="btn ghost" data-a="t" data-i="${i}">${r.on?'Deactivate':'Activate'}</button><button class="btn ghost" data-a="f" data-i="${i}">Test alert</button><button class="x" data-a="d" data-i="${i}">Delete</button></div></div>`}).join(''):'<p class="mu">No rules yet. Build one above.</p>'}
$('#k').onclick=e=>{const b=e.target.closest('button');if(b){K=b.dataset.k;$$('#k button').forEach(x=>x.setAttribute('aria-pressed',x==b));form();msg('')}};
$('#addc').onclick=()=>{const c=cond();if(c){draft.push(c);drawD();msg('Condition added. Add another or save the rule.')}};
$('#dr').onclick=e=>{const b=e.target.closest('button');if(b){draft.splice(+b.dataset.i,1);drawD()}};
$('#dr').onchange=e=>{if(e.target.id=='mdm'){MD=e.target.value;drawD()}};
$('#save').onclick=()=>{if(!draft.length){const c=cond();if(!c)return;draft.push(c)}const n=$('#rn').value.trim()||'Rule '+(RULES.length+1);RULES.push({n,sym:SYM,c:draft,m:MD,on:false,st:null,last:null,lastD:null});draft=[];MD='all';$('#rn').value='';drawD();SV('hz-rules',RULES);drawL();msg('Saved "'+n+'" for '+SYM+'. Press Activate in the list to start monitoring.')};
$('#list').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const i=+b.dataset.i,r=RULES[i];
 if(b.dataset.a=='d'){RULES.splice(i,1);msg('Deleted "'+r.n+'".')}
 else if(b.dataset.a=='t'){r.on=!r.on;r.st=null;r.last=null;r.lastD=null;r.ev=null;msg(r.on?`"${r.n}" is active. Alerts on each check while met.`:`"${r.n}" is inactive.`);SV('hz-rules',RULES);if(r.on){drawL();await tick()}else renderAll();return}
 else if(b.dataset.a=='f'){if(!last(DATA[r.sym]))await refresh(r.sym);const d=DATA[r.sym],l=last(d);if(!l){msg('No price data yet, so a test alert cannot be built.');return}fire(r,HZ.evalRule(r,{intra:d.intra,daily:d.daily||[],off:off(d),unit:UN(r.sym)},null,Date.now()),true,l.c);msg('Test alert logged. Check the Triggered alerts list.')}
 SV('hz-rules',RULES);renderAll()};
$('#evl').onclick=e=>{const b=e.target.closest('button');if(b){EVS.splice(+b.dataset.i,1);SV('hz-evs',EVS);renderEvs()}};
$('#clr').onclick=()=>{EVS=[];SV('hz-evs',EVS);renderEvs()};
/* ---------- controls ---------- */
$('#sym').innerHTML=Object.entries(NAMES).map(([s,n])=>`<option value="${s}">${s} · ${n}</option>`).join('')+'<option value="_">Other symbol…</option>';
function setSym(s){SYM=s;window.dispatchEvent(new Event('modulus:symbol'));SV('hz-sym',s);draft=[];drawD();$('#sym').value=NAMES[s]?s:'_';$('#cs').hidden=!!NAMES[s];if(!NAMES[s])$('#csv').value=s;CERR=null;form();renderAll();tick()}
$('#sym').onchange=e=>{if(e.target.value=='_'){$('#cs').hidden=false;$('#csv').focus()}else setSym(e.target.value)};
$('#csg').onclick=()=>{const s=$('#csv').value.trim().toUpperCase();if(/^[A-Z0-9=.^-]{1,15}$/.test(s))setSym(s);else toast('Use a Yahoo Finance symbol such as BZ=F or BZZ26.NYM')};
$('#poll').value=SET.poll;$('#poll').onchange=e=>{SET.poll=+e.target.value;SV('hz-set',SET);renderMon();tick()};
$('#ref').onclick=()=>tick();
$('#snd').checked=SET.sound;$('#snd').onchange=e=>{SET.sound=e.target.checked;SV('hz-set',SET)};
function ntLabel(){$('#nt').textContent=!('Notification' in window)?'Notifications not supported':SET.notif&&Notification.permission=='granted'?'Notifications on':Notification.permission=='denied'?'Notifications blocked in browser':'Enable notifications'}
$('#nt').onclick=async()=>{if(!('Notification' in window)){toast('This browser does not support web notifications.');return}if(SET.notif){SET.notif=false;SV('hz-set',SET);ntLabel();return}const p=await Notification.requestPermission();SET.notif=p=='granted';SV('hz-set',SET);ntLabel();
 if(p=='granted'){const ok=await notify('MODULUS notifications are on','You will see alerts like this when a rule triggers.');if(!ok)toast('Permission granted, but the browser did not show a notification. Check your system notification and Focus settings.')}else toast('Notifications are blocked for this site. Allow them in the browser site settings, then try again.')};
$('#rg').onclick=e=>{const b=e.target.closest('button');if(b){CR=b.dataset.r;$$('#rg button').forEach(x=>x.setAttribute('aria-pressed',x==b));chart()}};
/* ---------- chart ---------- */
const RNG={'1D':['5m','1d'],'5D':['15m','5d'],'1M':['60m','1mo'],'3M':92,'6M':183,'YTD':'ytd','1Y':0},CC={};
async function chartData(){const r=RNG[CR],d=DATA[SYM]||{};
 if(Array.isArray(r)){const k=SYM+r.join(),c=CC[k];if(c&&Date.now()-c.t<3e4)return{bars:c.b,ma:false};const x=await yf(SYM,r[0],r[1]);CC[k]={t:Date.now(),b:x.bars};return{bars:x.bars,ma:false}}
 const all=d.daily||[];let cut=0;if(r==='ytd')cut=new Date(new Date().getFullYear(),0,1).getTime();else if(r)cut=Date.now()-r*864e5;return{bars:all.filter(b=>b.t>=cut),ma:true,all}}
let CT=0;async function chart(){const my=++CT;let x;try{x=await chartData();CERR=null}catch(e){CERR=e.message;x={bars:[]}}if(my!=CT)return;draw(x)}
function draw(x){const el=$('#ch'),W=el.clientWidth,H=el.clientHeight;if(W<60||H<60)return;const bars=x.bars,n=bars.length;
 if(!n){el.innerHTML=`<p class="${CERR?'warn':'note'}" style="padding:14px">${esc(CERR||'Waiting for data from Yahoo Finance…')}</p>`;return}
 $('#lgd').hidden=!x.ma;let S20=[],S50=[];if(x.ma){const cl=x.all.map(b=>b.c),o=x.all.findIndex(b=>b.t>=bars[0].t);S20=HZ.sma(cl,20).slice(o);S50=HZ.sma(cl,50).slice(o)}
 const lv=RULES.filter(r=>r.on&&r.sym==SYM).flatMap(r=>r.c).filter(c=>c.k=='lvl').map(c=>c.v),lo=Math.min(...bars.map(b=>b.l),...lv)*.998,hi=Math.max(...bars.map(b=>b.h),...lv)*1.002,X=i=>40+(i+.5)*(W-50)/n,Y=v=>6+(hi-v)/(hi-lo)*(H-26),bw=Math.max(1,(W-50)/n*.6),intra=Array.isArray(RNG[CR]);
 const lab=t=>new Date(t).toLocaleString('en-GB',intra?{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}:{day:'2-digit',month:'short'});
 let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Price chart">`;
 for(let g=0;g<5;g++){const v=lo+(hi-lo)*g/4;s+=`<line x1="40" x2="${W-6}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--ln)" stroke-width=".5"/><text x="2" y="${Y(v)+3}">${v.toFixed(1)}</text>`}
 for(let g=0;g<5;g++){const i=Math.round((n-1)*g/4);s+=`<text x="${Math.min(Math.max(X(i)-30,40),W-90)}" y="${H-4}">${lab(bars[i].t)}</text>`}
 bars.forEach((b,i)=>{const c=b.c>=b.o?'var(--up)':'var(--dn)';s+=`<line x1="${X(i)}" x2="${X(i)}" y1="${Y(b.h)}" y2="${Y(b.l)}" stroke="${c}"/><rect x="${X(i)-bw/2}" y="${Y(Math.max(b.o,b.c))}" width="${bw}" height="${Math.max(1,Math.abs(Y(b.o)-Y(b.c)))}" fill="${c}"/>`});
 const L=(A,c)=>`<polyline fill="none" stroke="${c}" stroke-width="1.5" points="${A.map((v,i)=>v?X(i)+','+Y(v):'').filter(Boolean).join(' ')}"/>`;if(x.ma)s+=L(S20,'var(--ac)')+L(S50,'#5fb4ff');
 [...new Set(lv)].forEach(v=>s+=`<line x1="40" x2="${W-6}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--dn)" stroke-dasharray="4 4"/><text x="${W-48}" y="${Y(v)-3}" style="fill:var(--dn)">${f2(v)}</text>`);
 el.innerHTML=s+`<line id="cx" y1="6" y2="${H-20}" stroke="var(--mu)" stroke-dasharray="2 3" visibility="hidden"/></svg>`;
 el.onmousemove=e=>{const r=el.getBoundingClientRect(),i=Math.max(0,Math.min(n-1,Math.floor((e.clientX-r.left-40)/(W-50)*n))),b=bars[i],c=$('#cx');c.setAttribute('x1',X(i));c.setAttribute('x2',X(i));c.setAttribute('visibility','visible');$('#rd').textContent=`${lab(b.t)}  O ${f2(b.o)}  H ${f2(b.h)}  L ${f2(b.l)}  C ${f2(b.c)}`+(S20[i]?`  SMA20 ${f2(S20[i])}`:'')+(S50[i]?`  SMA50 ${f2(S50[i])}`:'')};
 el.onmouseleave=()=>{$('#cx').setAttribute('visibility','hidden');$('#rd').textContent=RD0}}
const RD0='Hover the chart for prices';
function renderAll(){renderHead();renderMon();drawL();renderEvs();renderLv();drawWl();chart()}
addEventListener('resize',chart);$('#rd').textContent=RD0;
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)document.title='MODULUS'});
/* ---------- trader desk: session clock, watchlist, key levels ---------- */
function clk(){const n=new Date(),et=new Date(n.toLocaleString('en-US',{timeZone:'America/New_York'})),w=et.getDay(),h=et.getHours()+et.getMinutes()/60,closed=w==6||(w==5&&h>=17)||(w==0&&h<18)||(h>=17&&h<18);
 $('#clk').innerHTML=`<span class="${closed?'dn':'up'}">● CME energy ${closed?'closed / break':'open'}</span> · ${n.toISOString().slice(11,19)} UTC · ${n.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})} local`}
setInterval(clk,1000);clk();
const WATCH=['BZ=F','CL=F','NG=F','HO=F','RB=F','TTF=F'];let WQ={};
async function wl(){try{const r=await fetch('/.netlify/functions/yahoo?symbols='+WATCH.join(',')),j=await r.json();WQ={};j.quotes.forEach(q=>WQ[q.sym]=q);drawWl()}catch(e){}}
function drawWl(){const b=WQ['BZ=F'],w=WQ['CL=F'];let h=WATCH.map(s=>{const q=WQ[s],t=s.replace('=F','');if(!q||q.err)return`<button class="wl" data-s="${s}"><span>${t}</span><b>—</b></button>`;const c=(q.px/q.prev-1)*100;return`<button class="wl${s==SYM?' on':''}" data-s="${s}" title="${esc(NAMES[s])}"><span>${t} · ${UN(s)}</span><b>${f2(q.px)}</b><em class="${c>=0?'up':'dn'}">${sg(c)}%</em></button>`}).join('');
 if(b&&w&&!b.err&&!w.err)h+=`<div class="wl sp" title="Brent minus WTI front month"><span>BRENT–WTI</span><b>${f2(b.px-w.px)}</b><em class="mu">$/bbl</em></div>`;$('#wl').innerHTML=h}
$('#wl').onclick=e=>{const b=e.target.closest('[data-s]');if(b&&b.dataset.s!=SYM)setSym(b.dataset.s)};setInterval(wl,60000);wl();
function renderLv(){const d=DATA[SYM]||{},l=last(d),box=$('#lv');if(!l||!d.daily){box.innerHTML='<p class="note">Loading levels…</p>';return}
 const o=off(d),cl=HZ.closedDaily({daily:d.daily,off:o}),p=cl[cl.length-1];if(!p){box.innerHTML='';return}
 const td=HZ.ld(Date.now(),o),tb=d.intra.filter(b=>HZ.ld(b.t,o)==td),dh=tb.length?Math.max(...tb.map(b=>b.h)):null,dlw=tb.length?Math.min(...tb.map(b=>b.l)):null,
 yl=Math.min(...d.daily.map(b=>b.l)),yh=Math.max(...d.daily.map(b=>b.h)),a=HZ.atr(cl),pv=HZ.pivots(p),u=UN(SYM),pos=(l.c-yl)/(yh-yl)*100,
 R=(a1,b1,c1)=>`<tr><td>${a1}</td><td>${b1}</td><td class="mu">${c1||''}</td></tr>`;
 box.innerHTML=`<table class="lvt">${R('Previous close',f2(p.c),HZ.ld(p.t,o))}${dh!=null?R('Today low – high',f2(dlw)+' – '+f2(dh),'5m bars'):''}${R('52-week low – high',f2(yl)+' – '+f2(yh),Math.round(pos)+'% of range')}${a?R('ATR (14d)',f2(a),f2(a/l.c*100)+'% of price · '+u):''}${R('Pivot',f2(pv.P))}${R('R1 / R2',f2(pv.r1)+' / '+f2(pv.r2),'resistance')}${R('S1 / S2',f2(pv.s1)+' / '+f2(pv.s2),'support')}</table>`}
setSym(SYM);drawD();ntLabel();

// Read-only bridge for the analysis tabs. The live monitor keeps its one-year daily cache.
window.MODULUS_HISTORY = async (symbol, range) => (await yf(symbol, '1d', range)).bars;
window.MODULUS_SYMBOL = () => SYM;
window.MODULUS_SYMBOL_NAME = symbol => NAMES[symbol] || symbol;
