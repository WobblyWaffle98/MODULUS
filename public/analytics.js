/* MODULUS analytics views: daily-bar statistics, seasonality and historical-return bootstrap. */
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const money = x => Number.isFinite(x) ? x.toFixed(2) : '—';
  const pct = x => Number.isFinite(x) ? (x >= 0 ? '+' : '') + x.toFixed(2) + '%' : '—';
  const fmtDate = t => new Date(t).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  let bars=[], symbol='', mcResult=null, loading=false;
  const period = () => $('#analysis-period').value;
  function rangeFor(p){ return ({'1mo':'1mo','3mo':'3mo','6mo':'6mo','1y':'1y','2y':'2y','5y':'5y'})[p] || '5y'; }
  function datesFor(p){
    const now=new Date(), to=$('#analysis-to').value?new Date($('#analysis-to').value+'T23:59:59'):now;
    let from;
    if(p==='custom') from=$('#analysis-from').value?new Date($('#analysis-from').value+'T00:00:00'):new Date(to.getTime()-365*86400000);
    else {from=new Date(to);const n=({'1mo':1,'3mo':3,'6mo':6,'1y':12,'2y':24,'5y':60})[p]||12;from.setMonth(from.getMonth()-n);}
    return {from:from.getTime(),to:to.getTime()};
  }
  function selectedBars(){const d=datesFor(period());return bars.filter(b=>b.t>=d.from&&b.t<=d.to).sort((a,b)=>a.t-b.t);}
  function metric(label,value){return '<div class="metric"><span>'+label+'</span><b>'+value+'</b></div>';}
  function chartSvg(target,series,opts={}){
    const el=$(target); if(!el)return;
    if(!series.length){el.innerHTML='<p class="analysis-status">Not enough data for this view.</p>';return;}
    const W=Math.max(300,el.clientWidth||700),H=290,L=48,R=14,T=14,B=30;
    const all=series.flatMap(s=>s.values.filter(Number.isFinite));
    if(!all.length){el.innerHTML='<p class="analysis-status">Not enough valid observations.</p>';return;}
    let min=Math.min(...all),max=Math.max(...all);if(min===max){min-=1;max+=1;}const pad=(max-min)*.08;min-=pad;max+=pad;
    const X=i=>L+i/(Math.max(1,series[0].values.length-1))*(W-L-R),Y=v=>T+(max-v)/(max-min)*(H-T-B);
    let svg='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(opts.label||'Analysis chart')+'">';
    for(let i=0;i<5;i++){const v=min+(max-min)*i/4,y=Y(v);svg+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'" stroke="var(--ln)"/><text x="2" y="'+(y+3)+'">'+(opts.percent? v.toFixed(1)+'%':v.toFixed(1))+'</text>';}
    const colors=['var(--ac)','#6ea8d6','var(--up)','var(--dn)'];
    series.forEach((s,j)=>{let pts=s.values.map((v,i)=>Number.isFinite(v)?X(i)+','+Y(v):null).filter(Boolean).join(' ');svg+='<polyline fill="none" stroke="'+(s.color||colors[j%colors.length])+'" stroke-width="1.7" points="'+pts+'"/>';});
    svg+='<text x="'+L+'" y="'+(H-8)+'">'+esc(opts.start||'Start')+'</text><text x="'+(W-R-75)+'" y="'+(H-8)+'">'+esc(opts.end||'Latest')+'</text></svg>';
    el.innerHTML=svg;
  }

  function setPage(page){
    const monitor=page==='monitor';
    $('#monitor-view').hidden=!monitor;
    $('#analysis-view').hidden=monitor;
    $('#tab-monitor').setAttribute('aria-selected',String(monitor));
    $('#tab-monitor').setAttribute('aria-pressed',String(monitor));
    $('#tab-analysis').setAttribute('aria-selected',String(!monitor));
    $('#tab-analysis').setAttribute('aria-pressed',String(!monitor));
    if(!monitor){requestAnimationFrame(()=>{load();});}
  }
  $('#tab-monitor').addEventListener('click',()=>setPage('monitor'));
  $('#tab-analysis').addEventListener('click',()=>setPage('analysis'));
  function history(){
    const a=selectedBars(),cl=a.map(b=>b.c).filter(Number.isFinite),host=$('#history-metrics'),table=$('#history-table');
    if(!cl.length){host.innerHTML=metric('Observations','0');table.innerHTML='';return;}
    const min=Math.min(...cl),max=Math.max(...cl),intradayLow=Math.min(...a.map(b=>b.l)),intradayHigh=Math.max(...a.map(b=>b.h)),mean=cl.reduce((s,x)=>s+x,0)/cl.length,sorted=[...cl].sort((x,y)=>x-y),mid=Math.floor(sorted.length/2),median=sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
    const variance=cl.reduce((s,x)=>s+(x-mean)**2,0)/cl.length,sd=Math.sqrt(variance),first=a[0],last=a[a.length-1],change=(last.c/first.c-1)*100;
    const low=a.find(b=>b.c===min),high=a.find(b=>b.c===max);
    host.innerHTML=metric('Observations',cl.length)+metric('Minimum close',money(min))+metric('Maximum close',money(max))+metric('Mean close',money(mean))+metric('Median close',money(median))+metric('Std. deviation',money(sd))+metric('Period change',pct(change))+metric('Intraday low–high',money(intradayLow)+' – '+money(intradayHigh));
    table.innerHTML='<table class="analysis-table"><thead><tr><th>Extreme</th><th>Close</th><th>Date</th></tr></thead><tbody><tr><td>Lowest</td><td>'+money(min)+'</td><td>'+fmtDate(low.t)+'</td></tr><tr><td>Highest</td><td>'+money(max)+'</td><td>'+fmtDate(high.t)+'</td></tr><tr><td>First close</td><td>'+money(first.c)+'</td><td>'+fmtDate(first.t)+'</td></tr><tr><td>Latest close</td><td>'+money(last.c)+'</td><td>'+fmtDate(last.t)+'</td></tr></tbody></table><p class="note">Close-price statistics use daily closes; the intraday low–high metric uses daily lows and highs. Standard deviation is the population standard deviation of observed closing prices.</p>';
  }
  function seasonality(){
    const a=selectedBars(),monthly=new Map();
    a.forEach(b=>{const d=new Date(b.t),key=d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0');if(!monthly.has(key))monthly.set(key,[]);monthly.get(key).push(b);});
    const months=Array.from({length:12},()=>[]);
    const entries=[...monthly.entries()].sort((x,y)=>x[0].localeCompare(y[0]));
    for(let i=1;i<entries.length;i++){const prev=entries[i-1][1],cur=entries[i][1],p=prev[prev.length-1].c,c=cur[cur.length-1].c;if(p>0)months[Number(entries[i][0].slice(5,7))-1].push((c/p-1)*100);}
    const avg=months.map(v=>v.length?v.reduce((s,x)=>s+x,0)/v.length:null),valid=avg.filter(Number.isFinite),best=valid.length?Math.max(...valid):null,worst=valid.length?Math.min(...valid):null;
    const pos=months.flat().filter(x=>x>0).length,total=months.flat().length;
    $('#seasonality-metrics').innerHTML=metric('Monthly observations',total)+metric('Average month return',valid.length?pct(valid.reduce((s,x)=>s+x,0)/valid.length):'—')+metric('Positive months',total?(pos/total*100).toFixed(1)+'%':'—')+metric('Best seasonal month',best==null?'—':MONTHS[avg.indexOf(best)]+' · '+pct(best));
    chartSvg('#seasonality-chart',[{values:avg.map(v=>v==null?NaN:v)}],{percent:true,label:'Average return by calendar month',start:'Jan',end:'Dec'});
    const rows=months.map((v,i)=>{const m=avg[i],win=v.filter(x=>x>0).length;return '<tr><td>'+MONTHS[i]+'</td><td>'+ (m==null?'—':pct(m))+'</td><td>'+v.length+'</td><td>'+ (v.length?(win/v.length*100).toFixed(0)+'%':'—')+'</td></tr>';}).join('');
    const yearly=new Map();
    for(let i=1;i<entries.length;i++){
      const prev=entries[i-1][1],cur=entries[i][1],p=prev[prev.length-1].c,c=cur[cur.length-1].c;
      const key=entries[i][0],year=key.slice(0,4),month=Number(key.slice(5,7))-1;
      if(p>0){if(!yearly.has(year))yearly.set(year,Array(12).fill(null));yearly.get(year)[month]=(c/p-1)*100;}
    }
    const years=[...yearly.keys()].sort(),maxAbs=Math.max(1,...years.flatMap(y=>yearly.get(y).filter(Number.isFinite).map(v=>Math.abs(v))));
    const heat=['<div class="hm-head"></div>',...MONTHS.map(m=>'<div class="hm-head">'+m+'</div>')];
    years.forEach(y=>{heat.push('<div class="hm-year">'+y+'</div>');yearly.get(y).forEach((v,i)=>{
      if(v==null){heat.push('<div class="hm-cell na" title="No data">·</div>');return;}
      const alpha=.12+Math.min(1,Math.abs(v)/maxAbs)*.72;
      const bg=v>=0?'color-mix(in srgb, #00a878 '+Math.round(alpha*100)+'%, var(--p2))':'color-mix(in srgb, #d45d56 '+Math.round(alpha*100)+'%, var(--p2))';
      heat.push('<div class="hm-cell" style="background:'+bg+'" title="'+y+' '+MONTHS[i]+' '+pct(v)+'">'+(v>0?'+':'')+v.toFixed(1)+'</div>');
    });});
    $('#seasonality-heatmap').innerHTML=heat.join('');
    $('#seasonality-table').innerHTML='<table class="analysis-table"><thead><tr><th>Month</th><th>Average return</th><th>Samples</th><th>Positive frequency</th></tr></thead><tbody>'+rows+'</tbody></table><p class="note">Green = positive return; red = negative. Values show monthly close-to-close return. First month without a prior observation is blank.</p>';
  }
  function quantile(a,q){const s=[...a].sort((x,y)=>x-y),p=(s.length-1)*q,i=Math.floor(p),f=p-i;return s[i]+(s[Math.min(i+1,s.length-1)]-s[i])*f;}
  function tradingDaysTo(dateValue){
    const end=new Date(dateValue+'T12:00:00'),start=new Date();start.setHours(12,0,0,0);
    if(!dateValue||end<=start)return 0;
    let days=0;for(let d=new Date(start);d<end;d.setDate(d.getDate()+1)){const w=d.getDay();if(w!==0&&w!==6)days++;}
    return days;
  }
  function montecarlo(){
    const a=selectedBars(),rets=[];for(let i=1;i<a.length;i++)if(a[i-1].c>0&&a[i].c>0)rets.push(a[i].c/a[i-1].c-1);
    const horizon=Math.min(756,tradingDaysTo($('#mc-date').value)),count=Number($('#mc-count').value)||1000,spot=a.length?a[a.length-1].c:NaN;
    $('#mc-days').textContent='≈ '+horizon+' trading days (weekends excluded; holidays not adjusted)';
    if(horizon<1){$('#mc-metrics').innerHTML=metric('Forecast date','Choose a future date');$('#mc-percentiles').innerHTML='';$('#mc-chart').innerHTML='';return;}
    if(rets.length<20||!Number.isFinite(spot)){ $('#mc-metrics').innerHTML=metric('Status','Need 21+ daily closes');$('#mc-chart').innerHTML='';return;}
    const finals=[],fan=Array.from({length:horizon+1},()=>[]);
    for(let s=0;s<count;s++){let p=spot;fan[0].push(p);for(let d=1;d<=horizon;d++){p*=1+rets[Math.floor(Math.random()*rets.length)];fan[d].push(p);}finals.push(p);}
    mcResult={fan,finals,spot,horizon,count};
    const levels=[5,10,20,30,40,50,60,70,80,90,95],vals=levels.map(q=>quantile(finals,q/100));
    $('#mc-metrics').innerHTML=metric('Starting price',money(spot))+metric('Median P50',money(vals[5]))+metric('Forecast date',fmtDate(new Date($('#mc-date').value+'T12:00:00').getTime()))+metric('Simulations',count.toLocaleString());
    $('#mc-percentiles').innerHTML='<table><thead><tr><th>Percentile</th>'+levels.map(q=>'<th>P'+q+'</th>').join('')+'</tr></thead><tbody><tr><td>Price</td>'+vals.map(v=>'<td>'+money(v)+'</td>').join('')+'</tr><tr><td>Return</td>'+vals.map(v=>'<td>'+pct((v/spot-1)*100)+'</td>').join('')+'</tr></tbody></table>';
    const steps=12,idx=Array.from({length:steps+1},(_,i)=>Math.round(horizon*i/steps));
    chartSvg('#mc-chart',[{values:idx.map(i=>quantile(fan[i],.5))}],{label:'Median Monte Carlo path',start:'Today',end:horizon+' trading days'});
  }

  function rollingVolatility(closes,windowSize){
    const out=Array(closes.length).fill(NaN),scale=Math.sqrt(252)*100;
    for(let i=windowSize;i<closes.length;i++){
      const r=[];for(let j=i-windowSize+1;j<=i;j++)if(closes[j-1]>0&&closes[j]>0)r.push(Math.log(closes[j]/closes[j-1]));
      if(r.length!==windowSize)continue;
      const mean=r.reduce((s,x)=>s+x,0)/r.length;
      const variance=r.reduce((s,x)=>s+(x-mean)**2,0)/(r.length-1);
      out[i]=Math.sqrt(variance)*scale;
    }
    return out;
  }
  function historicalVolatility(){
    const a=selectedBars(),cl=a.map(b=>b.c).filter(v=>Number.isFinite(v)&&v>0),host=$('#volatility-metrics'),table=$('#volatility-table');
    if(cl.length<22){host.innerHTML=metric('Status','Need at least 22 daily closes');table.innerHTML='';$('#volatility-chart').innerHTML='';return;}
    const windows=[20,60,90,252],series=windows.map(n=>rollingVolatility(cl,n));
    const last=series.map(v=>v.filter(Number.isFinite).at(-1));
    host.innerHTML=windows.map((n,i)=>metric(n+'-day realised vol',last[i]==null?'—':last[i].toFixed(1)+'%')).join('');
    const v20=series[0].filter(Number.isFinite),avg=v20.reduce((s,x)=>s+x,0)/Math.max(1,v20.length),min=Math.min(...v20),max=Math.max(...v20);
    host.innerHTML+=metric('20-day average',avg.toFixed(1)+'%')+metric('20-day range',min.toFixed(1)+'–'+max.toFixed(1)+'%');
    chartSvg('#volatility-chart',[{values:series[0],color:'var(--ac)'},{values:series[1],color:'#6ea8d6'}],{label:'Rolling annualised historical volatility',start:'Selected period',end:'Latest',percent:true});
    table.innerHTML='<table class="analysis-table"><thead><tr><th>Window</th><th>Latest annualised volatility</th><th>Interpretation</th></tr></thead><tbody>'+windows.map((n,i)=>'<tr><td>'+n+' trading days</td><td>'+(last[i]==null?'Insufficient data':last[i].toFixed(2)+'%')+'</td><td>'+(n<=20?'Short-term':n<=60?'Intermediate':n<=90?'Quarterly':'Long-term')+'</td></tr>').join('')+'</tbody></table>';
  }
  function momentum(){
    const a=selectedBars(),cl=a.map(b=>b.c).filter(Number.isFinite);
    if(cl.length<16){$('#momentum-metrics').innerHTML=metric('Status','Insufficient daily history');return;}
    const perf=n=>cl.length>n?(cl[cl.length-1]/cl[cl.length-1-n]-1)*100:null;
    const tail=cl.slice(-15),deltas=[];for(let i=1;i<tail.length;i++)deltas.push(tail[i]-tail[i-1]);
    const gains=deltas.reduce((s,v)=>s+Math.max(0,v),0)/deltas.length,losses=deltas.reduce((s,v)=>s+Math.max(0,-v),0)/deltas.length,rsi=losses===0?100:100-100/(1+gains/losses);
    const sma=n=>cl.length>=n?cl.slice(-n).reduce((s,v)=>s+v,0)/n:null;
    $('#momentum-metrics').innerHTML=metric('RSI (14)',rsi.toFixed(1))+metric('vs 20-day avg',sma(20)==null?'—':pct((cl.at(-1)/sma(20)-1)*100))+metric('vs 50-day avg',sma(50)==null?'—':pct((cl.at(-1)/sma(50)-1)*100))+metric('vs 200-day avg',sma(200)==null?'—':pct((cl.at(-1)/sma(200)-1)*100));
    const rows=[['1 month',21],['3 months',63],['6 months',126],['12 months',252]];
    $('#momentum-table').innerHTML='<table><thead><tr><th>Lookback</th><th>Return</th></tr></thead><tbody>'+rows.map(([label,n])=>'<tr><td>'+label+'</td><td>'+pct(perf(n))+'</td></tr>').join('')+'</tbody></table><p class="note">RSI uses the last 14 daily close changes; moving-average gaps compare latest close with the simple average.</p>';
  }
  async function load(){
    if(loading)return;loading=true;$('#analysis-status').textContent='Loading daily history…';
    try{
      symbol=window.MODULUS_SYMBOL();
      const p=period(),range=rangeFor(p);
      bars=await window.MODULUS_HISTORY(symbol,range);
      if(p==='custom'){
        const d=datesFor(p);bars=bars.filter(b=>b.t>=d.from&&b.t<=d.to);
      } else bars=selectedBars();
      $('#analysis-status').textContent=bars.length+' daily bars · '+window.MODULUS_SYMBOL_NAME(symbol)+' · '+(p==='custom'?'custom dates':p);
      history();seasonality();montecarlo();momentum();historicalVolatility();
    }catch(e){$('#analysis-status').textContent='Could not load analysis data: '+e.message;$('#history-metrics').innerHTML='';$('#seasonality-metrics').innerHTML='';$('#mc-metrics').innerHTML='';}
    finally{loading=false;}
  }
  $('#analysis-period').addEventListener('change',()=>{const custom=period()==='custom';$('#analysis-from-wrap').hidden=!custom;$('#analysis-to-wrap').hidden=!custom;if(!custom)load();});
  $('#analysis-load').addEventListener('click',load);
  $('#mc-run').addEventListener('click',montecarlo);
  $('#mc-date').addEventListener('change',montecarlo);
  window.addEventListener('modulus:symbol',load);
  const today=new Date().toISOString().slice(0,10);$('#analysis-to').value=today;const oneYear=new Date();oneYear.setFullYear(oneYear.getFullYear()-1);$('#analysis-from').value=oneYear.toISOString().slice(0,10);const forecast=new Date();forecast.setDate(forecast.getDate()+126);$('#mc-date').value=forecast.toISOString().slice(0,10);
  window.addEventListener('resize',()=>{seasonality();historicalVolatility();if(mcResult){const idx=Array.from({length:13},(_,i)=>Math.round(mcResult.horizon*i/12));chartSvg('#mc-chart',[{values:idx.map(i=>quantile(mcResult.fan[i],.5))}],{label:'Median Monte Carlo path',start:'Today',end:mcResult.horizon+' trading days'});}});
})();
/* MODULUS analytics views: daily-bar statistics, seasonality and historical-return bootstrap. */
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const money = x => Number.isFinite(x) ? x.toFixed(2) : '—';
  const pct = x => Number.isFinite(x) ? (x >= 0 ? '+' : '') + x.toFixed(2) + '%' : '—';
  const fmtDate = t => new Date(t).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  let bars=[], symbol='', mcResult=null, loading=false;
  const period = () => $('#analysis-period').value;
  function rangeFor(p){ return ({'1mo':'1mo','3mo':'3mo','6mo':'6mo','1y':'1y','2y':'2y','5y':'5y'})[p] || '5y'; }
  function datesFor(p){
    const now=new Date(), to=$('#analysis-to').value?new Date($('#analysis-to').value+'T23:59:59'):now;
    let from;
    if(p==='custom') from=$('#analysis-from').value?new Date($('#analysis-from').value+'T00:00:00'):new Date(to.getTime()-365*86400000);
    else {from=new Date(to);const n=({'1mo':1,'3mo':3,'6mo':6,'1y':12,'2y':24,'5y':60})[p]||12;from.setMonth(from.getMonth()-n);}
    return {from:from.getTime(),to:to.getTime()};
  }
  function selectedBars(){const d=datesFor(period());return bars.filter(b=>b.t>=d.from&&b.t<=d.to).sort((a,b)=>a.t-b.t);}
  function metric(label,value){return '<div class="metric"><span>'+label+'</span><b>'+value+'</b></div>';}
  function chartSvg(target,series,opts={}){
    const el=$(target); if(!el)return;
    if(!series.length){el.innerHTML='<p class="analysis-status">Not enough data for this view.</p>';return;}
    const W=Math.max(300,el.clientWidth||700),H=290,L=48,R=14,T=14,B=30;
    const all=series.flatMap(s=>s.values.filter(Number.isFinite));
    if(!all.length){el.innerHTML='<p class="analysis-status">Not enough valid observations.</p>';return;}
    let min=Math.min(...all),max=Math.max(...all);if(min===max){min-=1;max+=1;}const pad=(max-min)*.08;min-=pad;max+=pad;
    const X=i=>L+i/(Math.max(1,series[0].values.length-1))*(W-L-R),Y=v=>T+(max-v)/(max-min)*(H-T-B);
    let svg='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(opts.label||'Analysis chart')+'">';
    for(let i=0;i<5;i++){const v=min+(max-min)*i/4,y=Y(v);svg+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'" stroke="var(--ln)"/><text x="2" y="'+(y+3)+'">'+(opts.percent? v.toFixed(1)+'%':v.toFixed(1))+'</text>';}
    const colors=['var(--ac)','#6ea8d6','var(--up)','var(--dn)'];
    series.forEach((s,j)=>{let pts=s.values.map((v,i)=>Number.isFinite(v)?X(i)+','+Y(v):null).filter(Boolean).join(' ');svg+='<polyline fill="none" stroke="'+(s.color||colors[j%colors.length])+'" stroke-width="1.7" points="'+pts+'"/>';});
    svg+='<text x="'+L+'" y="'+(H-8)+'">'+esc(opts.start||'Start')+'</text><text x="'+(W-R-75)+'" y="'+(H-8)+'">'+esc(opts.end||'Latest')+'</text></svg>';
    el.innerHTML=svg;
  }

  function setPage(page){
    const monitor=page==='monitor';
    $('#monitor-view').hidden=!monitor;
    $('#analysis-view').hidden=monitor;
    $('#tab-monitor').setAttribute('aria-selected',String(monitor));
    $('#tab-monitor').setAttribute('aria-pressed',String(monitor));
    $('#tab-analysis').setAttribute('aria-selected',String(!monitor));
    $('#tab-analysis').setAttribute('aria-pressed',String(!monitor));
    if(!monitor){requestAnimationFrame(()=>{load();});}
  }
  $('#tab-monitor').addEventListener('click',()=>setPage('monitor'));
  $('#tab-analysis').addEventListener('click',()=>setPage('analysis'));
  function riskMetrics(a){
    const r=[];for(let i=1;i<a.length;i++)if(a[i-1].c>0)r.push(a[i].c/a[i-1].c-1);
    if(r.length<20)return '';
    let peak=a[0].c,mdd=0;a.forEach(b=>{peak=Math.max(peak,b.c);mdd=Math.min(mdd,b.c/peak-1);});
    const s=[...r].sort((x,y)=>x-y),q=p=>s[Math.max(0,Math.floor((1-p)*s.length))]*100,spot=a[a.length-1].c;
    return metric('1-day VaR 95% (hist.)',pct(q(.95))+' · '+money(Math.abs(q(.95))/100*spot))+metric('1-day VaR 99% (hist.)',pct(q(.99))+' · '+money(Math.abs(q(.99))/100*spot))+metric('Max drawdown',pct(mdd*100))+metric('Worst / best day',pct(s[0]*100)+' / '+pct(s[s.length-1]*100))+metric('Up days',(r.filter(x=>x>0).length/r.length*100).toFixed(0)+'%');
  }
  function history(){
    const a=selectedBars(),cl=a.map(b=>b.c).filter(Number.isFinite),host=$('#history-metrics'),table=$('#history-table');
    if(!cl.length){host.innerHTML=metric('Observations','0');table.innerHTML='';return;}
    const min=Math.min(...cl),max=Math.max(...cl),intradayLow=Math.min(...a.map(b=>b.l)),intradayHigh=Math.max(...a.map(b=>b.h)),mean=cl.reduce((s,x)=>s+x,0)/cl.length,sorted=[...cl].sort((x,y)=>x-y),mid=Math.floor(sorted.length/2),median=sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
    const variance=cl.reduce((s,x)=>s+(x-mean)**2,0)/cl.length,sd=Math.sqrt(variance),first=a[0],last=a[a.length-1],change=(last.c/first.c-1)*100;
    const low=a.find(b=>b.c===min),high=a.find(b=>b.c===max);
    host.innerHTML=metric('Observations',cl.length)+metric('Minimum close',money(min))+metric('Maximum close',money(max))+metric('Mean close',money(mean))+metric('Median close',money(median))+metric('Std. deviation',money(sd))+metric('Period change',pct(change))+metric('Intraday low–high',money(intradayLow)+' – '+money(intradayHigh))+riskMetrics(a);
    table.innerHTML='<table class="analysis-table"><thead><tr><th>Extreme</th><th>Close</th><th>Date</th></tr></thead><tbody><tr><td>Lowest</td><td>'+money(min)+'</td><td>'+fmtDate(low.t)+'</td></tr><tr><td>Highest</td><td>'+money(max)+'</td><td>'+fmtDate(high.t)+'</td></tr><tr><td>First close</td><td>'+money(first.c)+'</td><td>'+fmtDate(first.t)+'</td></tr><tr><td>Latest close</td><td>'+money(last.c)+'</td><td>'+fmtDate(last.t)+'</td></tr></tbody></table><p class="note">Close-price statistics use daily closes; the intraday low–high metric uses daily lows and highs. Standard deviation is the population standard deviation of observed closing prices.</p>';
  }
  function seasonality(){
    const a=selectedBars(),monthly=new Map();
    a.forEach(b=>{const d=new Date(b.t),key=d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0');if(!monthly.has(key))monthly.set(key,[]);monthly.get(key).push(b);});
    const months=Array.from({length:12},()=>[]);
    const entries=[...monthly.entries()].sort((x,y)=>x[0].localeCompare(y[0]));
    for(let i=1;i<entries.length;i++){const prev=entries[i-1][1],cur=entries[i][1],p=prev[prev.length-1].c,c=cur[cur.length-1].c;if(p>0)months[Number(entries[i][0].slice(5,7))-1].push((c/p-1)*100);}
    const avg=months.map(v=>v.length?v.reduce((s,x)=>s+x,0)/v.length:null),valid=avg.filter(Number.isFinite),best=valid.length?Math.max(...valid):null,worst=valid.length?Math.min(...valid):null;
    const pos=months.flat().filter(x=>x>0).length,total=months.flat().length;
    $('#seasonality-metrics').innerHTML=metric('Monthly observations',total)+metric('Average month return',valid.length?pct(valid.reduce((s,x)=>s+x,0)/valid.length):'—')+metric('Positive months',total?(pos/total*100).toFixed(1)+'%':'—')+metric('Best seasonal month',best==null?'—':MONTHS[avg.indexOf(best)]+' · '+pct(best));
    chartSvg('#seasonality-chart',[{values:avg.map(v=>v==null?NaN:v)}],{percent:true,label:'Average return by calendar month',start:'Jan',end:'Dec'});
    const rows=months.map((v,i)=>{const m=avg[i],win=v.filter(x=>x>0).length;return '<tr><td>'+MONTHS[i]+'</td><td>'+ (m==null?'—':pct(m))+'</td><td>'+v.length+'</td><td>'+ (v.length?(win/v.length*100).toFixed(0)+'%':'—')+'</td></tr>';}).join('');
    const yearly=new Map();
    for(let i=1;i<entries.length;i++){
      const prev=entries[i-1][1],cur=entries[i][1],p=prev[prev.length-1].c,c=cur[cur.length-1].c;
      const key=entries[i][0],year=key.slice(0,4),month=Number(key.slice(5,7))-1;
      if(p>0){if(!yearly.has(year))yearly.set(year,Array(12).fill(null));yearly.get(year)[month]=(c/p-1)*100;}
    }
    const years=[...yearly.keys()].sort(),maxAbs=Math.max(1,...years.flatMap(y=>yearly.get(y).filter(Number.isFinite).map(v=>Math.abs(v))));
    const heat=['<div class="hm-head"></div>',...MONTHS.map(m=>'<div class="hm-head">'+m+'</div>')];
    years.forEach(y=>{heat.push('<div class="hm-year">'+y+'</div>');yearly.get(y).forEach((v,i)=>{
      if(v==null){heat.push('<div class="hm-cell na" title="No data">·</div>');return;}
      const alpha=.12+Math.min(1,Math.abs(v)/maxAbs)*.72;
      const bg=v>=0?'color-mix(in srgb, #00a878 '+Math.round(alpha*100)+'%, var(--p2))':'color-mix(in srgb, #d45d56 '+Math.round(alpha*100)+'%, var(--p2))';
      heat.push('<div class="hm-cell" style="background:'+bg+'" title="'+y+' '+MONTHS[i]+' '+pct(v)+'">'+(v>0?'+':'')+v.toFixed(1)+'</div>');
    });});
    $('#seasonality-heatmap').innerHTML=heat.join('');
    $('#seasonality-table').innerHTML='<table class="analysis-table"><thead><tr><th>Month</th><th>Average return</th><th>Samples</th><th>Positive frequency</th></tr></thead><tbody>'+rows+'</tbody></table><p class="note">Green = positive return; red = negative. Values show monthly close-to-close return. First month without a prior observation is blank.</p>';
  }
  function quantile(a,q){const s=[...a].sort((x,y)=>x-y),p=(s.length-1)*q,i=Math.floor(p),f=p-i;return s[i]+(s[Math.min(i+1,s.length-1)]-s[i])*f;}
  function tradingDaysTo(dateValue){
    const end=new Date(dateValue+'T12:00:00'),start=new Date();start.setHours(12,0,0,0);
    if(!dateValue||end<=start)return 0;
    let days=0;for(let d=new Date(start);d<end;d.setDate(d.getDate()+1)){const w=d.getDay();if(w!==0&&w!==6)days++;}
    return days;
  }
  function montecarlo(){
    const a=selectedBars(),rets=[];for(let i=1;i<a.length;i++)if(a[i-1].c>0&&a[i].c>0)rets.push(a[i].c/a[i-1].c-1);
    const horizon=Math.min(756,tradingDaysTo($('#mc-date').value)),count=Number($('#mc-count').value)||1000,spot=a.length?a[a.length-1].c:NaN;
    $('#mc-days').textContent='≈ '+horizon+' trading days (weekends excluded; holidays not adjusted)';
    if(horizon<1){$('#mc-metrics').innerHTML=metric('Forecast date','Choose a future date');$('#mc-percentiles').innerHTML='';$('#mc-chart').innerHTML='';return;}
    if(rets.length<20||!Number.isFinite(spot)){ $('#mc-metrics').innerHTML=metric('Status','Need 21+ daily closes');$('#mc-chart').innerHTML='';return;}
    const finals=[],fan=Array.from({length:horizon+1},()=>[]);
    for(let s=0;s<count;s++){let p=spot;fan[0].push(p);for(let d=1;d<=horizon;d++){p*=1+rets[Math.floor(Math.random()*rets.length)];fan[d].push(p);}finals.push(p);}
    mcResult={fan,finals,spot,horizon,count};
    const levels=[5,10,20,30,40,50,60,70,80,90,95],vals=levels.map(q=>quantile(finals,q/100));
    $('#mc-metrics').innerHTML=metric('Starting price',money(spot))+metric('Median P50',money(vals[5]))+metric('Forecast date',fmtDate(new Date($('#mc-date').value+'T12:00:00').getTime()))+metric('Simulations',count.toLocaleString());
    $('#mc-percentiles').innerHTML='<table><thead><tr><th>Percentile</th>'+levels.map(q=>'<th>P'+q+'</th>').join('')+'</tr></thead><tbody><tr><td>Price</td>'+vals.map(v=>'<td>'+money(v)+'</td>').join('')+'</tr><tr><td>Return</td>'+vals.map(v=>'<td>'+pct((v/spot-1)*100)+'</td>').join('')+'</tr></tbody></table>';
    const steps=12,idx=Array.from({length:steps+1},(_,i)=>Math.round(horizon*i/steps));
    chartSvg('#mc-chart',[{values:idx.map(i=>quantile(fan[i],.5))}],{label:'Median Monte Carlo path',start:'Today',end:horizon+' trading days'});
  }

  function rollingVolatility(closes,windowSize){
    const out=Array(closes.length).fill(NaN),scale=Math.sqrt(252)*100;
    for(let i=windowSize;i<closes.length;i++){
      const r=[];for(let j=i-windowSize+1;j<=i;j++)if(closes[j-1]>0&&closes[j]>0)r.push(Math.log(closes[j]/closes[j-1]));
      if(r.length!==windowSize)continue;
      const mean=r.reduce((s,x)=>s+x,0)/r.length;
      const variance=r.reduce((s,x)=>s+(x-mean)**2,0)/(r.length-1);
      out[i]=Math.sqrt(variance)*scale;
    }
    return out;
  }
  function historicalVolatility(){
    const a=selectedBars(),cl=a.map(b=>b.c).filter(v=>Number.isFinite(v)&&v>0),host=$('#volatility-metrics'),table=$('#volatility-table');
    if(cl.length<22){host.innerHTML=metric('Status','Need at least 22 daily closes');table.innerHTML='';$('#volatility-chart').innerHTML='';return;}
    const windows=[20,60,90,252],series=windows.map(n=>rollingVolatility(cl,n));
    const last=series.map(v=>v.filter(Number.isFinite).at(-1));
    host.innerHTML=windows.map((n,i)=>metric(n+'-day realised vol',last[i]==null?'—':last[i].toFixed(1)+'%')).join('');
    const v20=series[0].filter(Number.isFinite),avg=v20.reduce((s,x)=>s+x,0)/Math.max(1,v20.length),min=Math.min(...v20),max=Math.max(...v20);
    host.innerHTML+=metric('20-day average',avg.toFixed(1)+'%')+metric('20-day range',min.toFixed(1)+'–'+max.toFixed(1)+'%');
    chartSvg('#volatility-chart',[{values:series[0],color:'var(--ac)'},{values:series[1],color:'#6ea8d6'}],{label:'Rolling annualised historical volatility',start:'Selected period',end:'Latest',percent:true});
    table.innerHTML='<table class="analysis-table"><thead><tr><th>Window</th><th>Latest annualised volatility</th><th>Interpretation</th></tr></thead><tbody>'+windows.map((n,i)=>'<tr><td>'+n+' trading days</td><td>'+(last[i]==null?'Insufficient data':last[i].toFixed(2)+'%')+'</td><td>'+(n<=20?'Short-term':n<=60?'Intermediate':n<=90?'Quarterly':'Long-term')+'</td></tr>').join('')+'</tbody></table>';
  }
  function momentum(){
    const a=selectedBars(),cl=a.map(b=>b.c).filter(Number.isFinite);
    if(cl.length<16){$('#momentum-metrics').innerHTML=metric('Status','Insufficient daily history');return;}
    const perf=n=>cl.length>n?(cl[cl.length-1]/cl[cl.length-1-n]-1)*100:null;
    const tail=cl.slice(-15),deltas=[];for(let i=1;i<tail.length;i++)deltas.push(tail[i]-tail[i-1]);
    const gains=deltas.reduce((s,v)=>s+Math.max(0,v),0)/deltas.length,losses=deltas.reduce((s,v)=>s+Math.max(0,-v),0)/deltas.length,rsi=losses===0?100:100-100/(1+gains/losses);
    const sma=n=>cl.length>=n?cl.slice(-n).reduce((s,v)=>s+v,0)/n:null;
    $('#momentum-metrics').innerHTML=metric('RSI (14)',rsi.toFixed(1))+metric('vs 20-day avg',sma(20)==null?'—':pct((cl.at(-1)/sma(20)-1)*100))+metric('vs 50-day avg',sma(50)==null?'—':pct((cl.at(-1)/sma(50)-1)*100))+metric('vs 200-day avg',sma(200)==null?'—':pct((cl.at(-1)/sma(200)-1)*100));
    const rows=[['1 month',21],['3 months',63],['6 months',126],['12 months',252]];
    $('#momentum-table').innerHTML='<table><thead><tr><th>Lookback</th><th>Return</th></tr></thead><tbody>'+rows.map(([label,n])=>'<tr><td>'+label+'</td><td>'+pct(perf(n))+'</td></tr>').join('')+'</tbody></table><p class="note">RSI uses the last 14 daily close changes; moving-average gaps compare latest close with the simple average.</p>';
  }
  async function load(){
    if(loading)return;loading=true;$('#analysis-status').textContent='Loading daily history…';
    try{
      symbol=window.MODULUS_SYMBOL();
      const p=period(),range=rangeFor(p);
      bars=await window.MODULUS_HISTORY(symbol,range);
      if(p==='custom'){
        const d=datesFor(p);bars=bars.filter(b=>b.t>=d.from&&b.t<=d.to);
      } else bars=selectedBars();
      $('#analysis-status').textContent=bars.length+' daily bars · '+window.MODULUS_SYMBOL_NAME(symbol)+' · '+(p==='custom'?'custom dates':p);
      history();seasonality();montecarlo();momentum();historicalVolatility();
    }catch(e){$('#analysis-status').textContent='Could not load analysis data: '+e.message;$('#history-metrics').innerHTML='';$('#seasonality-metrics').innerHTML='';$('#mc-metrics').innerHTML='';}
    finally{loading=false;}
  }
  $('#analysis-period').addEventListener('change',()=>{const custom=period()==='custom';$('#analysis-from-wrap').hidden=!custom;$('#analysis-to-wrap').hidden=!custom;if(!custom)load();});
  $('#analysis-load').addEventListener('click',load);
  $('#mc-run').addEventListener('click',montecarlo);
  $('#mc-date').addEventListener('change',montecarlo);
  window.addEventListener('modulus:symbol',load);
  const today=new Date().toISOString().slice(0,10);$('#analysis-to').value=today;const oneYear=new Date();oneYear.setFullYear(oneYear.getFullYear()-1);$('#analysis-from').value=oneYear.toISOString().slice(0,10);const forecast=new Date();forecast.setDate(forecast.getDate()+126);$('#mc-date').value=forecast.toISOString().slice(0,10);
  window.addEventListener('resize',()=>{seasonality();historicalVolatility();if(mcResult){const idx=Array.from({length:13},(_,i)=>Math.round(mcResult.horizon*i/12));chartSvg('#mc-chart',[{values:idx.map(i=>quantile(mcResult.fan[i],.5))}],{label:'Median Monte Carlo path',start:'Today',end:mcResult.horizon+' trading days'});}});
})();