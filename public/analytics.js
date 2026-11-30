/* MODULUS analytics views: daily-bar statistics, seasonality and historical-return bootstrap. */
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const money = x => Number.isFinite(x) ? x.toFixed(2) : '—';
  const pct = x => Number.isFinite(x) ? (x >= 0 ? '+' : '') + x.toFixed(2) + '%' : '—';
  const fmtDate = t => new Date(t).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  let bars=[], symbol='', view='monitor-view', mcResult=null, loading=false;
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
    $('#seasonality-table').innerHTML='<table class="analysis-table"><thead><tr><th>Month</th><th>Average return</th><th>Samples</th><th>Positive frequency</th></tr></thead><tbody>'+rows+'</tbody></table><p class="note">Returns compare consecutive calendar-month closes. First partial month is excluded when no prior month is in the selected sample. Seasonal averages are descriptive and can be unstable with few years of data.</p>';
  }
  function quantile(a,q){const s=[...a].sort((x,y)=>x-y),p=(s.length-1)*q,i=Math.floor(p),f=p-i;return s[i]+(s[Math.min(i+1,s.length-1)]-s[i])*f;}
  function montecarlo(){
    const a=selectedBars(),rets=[];for(let i=1;i<a.length;i++)if(a[i-1].c>0&&a[i].c>0)rets.push(a[i].c/a[i-1].c-1);
    const horizon=Math.max(5,Math.min(504,Number($('#mc-horizon').value)||90)),count=Number($('#mc-count').value)||1000,spot=a.length?a[a.length-1].c:NaN;
    if(rets.length<20||!Number.isFinite(spot)){ $('#mc-metrics').innerHTML=metric('Status','Need 21+ daily closes');$('#mc-chart').innerHTML='';return;}
    const finals=[],fan=Array.from({length:horizon+1},()=>[]);
    for(let s=0;s<count;s++){let p=spot;fan[0].push(p);for(let d=1;d<=horizon;d++){p*=1+rets[Math.floor(Math.random()*rets.length)];fan[d].push(p);}finals.push(p);}
    mcResult={fan,finals,spot,horizon,count};
    const p5=quantile(finals,.05),p25=quantile(finals,.25),p50=quantile(finals,.5),p75=quantile(finals,.75),p95=quantile(finals,.95),prob=finals.filter(x=>x>spot).length/count*100;
    $('#mc-metrics').innerHTML=metric('Starting price',money(spot))+metric('Median outcome',money(p50))+metric('5th percentile',money(p5))+metric('95th percentile',money(p95))+metric('25th percentile',money(p25))+metric('75th percentile',money(p75))+metric('Probability above start',prob.toFixed(1)+'%')+metric('Simulations',count.toLocaleString());
    const steps=12,idx=Array.from({length:steps+1},(_,i)=>Math.round(horizon*i/steps));
    const values=idx.map(i=>quantile(fan[i],.5));
    chartSvg('#mc-chart',[{values}],{label:'Median Monte Carlo path',start:'Today',end:horizon+' trading days'});
    $('#mc-chart').insertAdjacentHTML('beforeend','<p class="note">Median path shown; terminal percentiles are in the summary above.</p>');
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
      history();seasonality();montecarlo();
    }catch(e){$('#analysis-status').textContent='Could not load analysis data: '+e.message;$('#history-metrics').innerHTML='';$('#seasonality-metrics').innerHTML='';$('#mc-metrics').innerHTML='';}
    finally{loading=false;}
  }
  function switchView(id){
    view=id;const analytics=id!=='monitor-view';
    $('#monitor-view').hidden=analytics;$('#analysis-view').hidden=!analytics;
    document.querySelectorAll('#app-tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===id)));
    if(analytics){document.querySelectorAll('#analysis-view>.analysis-panel').forEach(p=>p.hidden=p.id!==id);load();}
  }
  $('#app-tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-view]');if(b)switchView(b.dataset.view);});
  $('#analysis-period').addEventListener('change',()=>{const custom=period()==='custom';$('#analysis-from-wrap').hidden=!custom;$('#analysis-to-wrap').hidden=!custom;});
  $('#analysis-load').addEventListener('click',load);
  $('#mc-run').addEventListener('click',montecarlo);
  window.addEventListener('modulus:symbol',()=>{if(view!=='monitor-view')load();});
  const today=new Date().toISOString().slice(0,10);$('#analysis-to').value=today;const oneYear=new Date();oneYear.setFullYear(oneYear.getFullYear()-1);$('#analysis-from').value=oneYear.toISOString().slice(0,10);
  window.addEventListener('resize',()=>{if(view==='seasonality-panel')seasonality();if(view==='montecarlo-panel'&&mcResult){const idx=Array.from({length:13},(_,i)=>Math.round(mcResult.horizon*i/12));chartSvg('#mc-chart',[{values:idx.map(i=>quantile(mcResult.fan[i],.5))}],{label:'Median Monte Carlo path',start:'Today',end:mcResult.horizon+' trading days'});}});
})();