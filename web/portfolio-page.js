import {companies} from './catalog.js';
import {portfolioInputs,simulatePortfolio,portfolioReplayDates,actualPortfolioPath} from './portfolio-model.js';
import {fetchBenchmark,portfolioBenchmark,replayBenchmark} from './benchmark.js';
import {judgeReplay} from './game-score.js';
import {fetchReplayContext,replayContextMarkup} from './replay-context.js';
import {isReplayDate,previousReplaySession} from './replay-date.js';

const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>(value<0?'−$':'$')+Math.abs(value).toLocaleString('en-US',{maximumFractionDigits:2,minimumFractionDigits:2});
const pct=value=>(value*100).toFixed(1)+'%';
const signedMoney=value=>(value>0?'+':value<0?'−':'')+money(Math.abs(value));
const signedPoints=value=>(value>0?'+':value<0?'−':'')+Math.abs(value*100).toFixed(1)+' pp';
const cached=new Map();
const initial={positions:[{symbol:'AAPL',weight:35},{symbol:'MSFT',weight:35},{symbol:'IBM',weight:20}],days:252,budget:10000,useGameAssumptions:true,shock:{probability:0,move:0},mode:'forward',origin:'',revealed:false,locked:false};
let state;
try{state=JSON.parse(localStorage.getItem('quantlab-portfolio'))||structuredClone(initial)}catch{state=structuredClone(initial)}
if(!Array.isArray(state.positions)||state.positions.length<2||state.positions.length>10)state=structuredClone(initial);
if(!state.shock||!Number.isFinite(state.shock.probability)||!Number.isFinite(state.shock.move))state.shock={probability:0,move:0};
if(!['forward','replay'].includes(state.mode))state.mode='forward';
const save=()=>{try{localStorage.setItem('quantlab-portfolio',JSON.stringify(state))}catch{}};
const optionList=selected=>companies.map(c=>`<option value="${c.symbol}" ${selected===c.symbol?'selected':''}>${c.symbol} · ${esc(c.name)}</option>`).join('');
const path=(values,x,y)=>values.map((v,i)=>`${i?'L':'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

function chart(result,benchmark=null,actual=null){
  const W=720,H=275,p={l:58,r:18,t:15,b:30};
  const values=[...result.bands.map(b=>b.lo),...result.bands.map(b=>b.hi),...(benchmark?.values||[]),...(actual?.values||[])],min=Math.min(...values)*.97,max=Math.max(...values)*1.03;
  const x=i=>p.l+i/result.days*(W-p.l-p.r),y=v=>p.t+(max-v)/(max-min)*(H-p.t-p.b);
  const high=result.bands.map(b=>b.hi),low=result.bands.map(b=>b.lo);
  const band=path(high,x,y)+' '+low.map((_,i)=>`L${x(result.days-i).toFixed(1)},${y(low[result.days-i]).toFixed(1)}`).join(' ')+'Z';
  const ticks=Array.from({length:4},(_,i)=>{const value=min+(max-min)*i/3;return `<line x1="${p.l}" y1="${y(value)}" x2="${W-p.r}" y2="${y(value)}" stroke="#d2dde5" stroke-dasharray="3 5"/><text x="${p.l-7}" y="${y(value)+3}" text-anchor="end" fill="#6e7880" font-size="11">$${Math.round(value).toLocaleString()}</text>`}).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Portfolio wealth paths, modeled median and pointwise middle 80 percent band${benchmark?', plus S&P 500 comparison':''}${actual?', plus actual portfolio value':''}">${ticks}<path d="${band}" fill="#b5d5ea" opacity=".75"/>${result.paths.map(values=>`<path d="${path(values,x,y)}" fill="none" stroke="#91a7b6" opacity=".2" stroke-width=".8"/>`).join('')}<line x1="${p.l}" y1="${y(result.budget)}" x2="${W-p.r}" y2="${y(result.budget)}" stroke="#838c93" stroke-dasharray="4 5"/><path d="${path(result.bands.map(b=>b.mid),x,y)}" fill="none" stroke="#385469" stroke-width="2.5"/>${benchmark?`<path d="${path(benchmark.values,x,y)}" fill="none" stroke="#5079a5" stroke-width="2.5"/>`:''}${actual?`<path d="${path(actual.values,x,y)}" fill="none" stroke="#c27643" stroke-width="3"/>`:''}<text x="${p.l}" y="${H-5}" fill="#6e7880" font-size="10">START</text><text x="${W-p.r}" y="${H-5}" text-anchor="end" fill="#6e7880" font-size="10">SESSION ${result.days}</text></svg>`;
}

function portfolioScorecard(result,baseline,noEvent,actual,benchmark,coverage,symbols){
  const medianError=Math.abs(result.median-actual.ending),{won,errorRate,baselineError}=judgeReplay({baselineTerminal:baseline.terminal},{actualIndex:actual.ending,medianError});
  const covered=actual.ending>=result.lo&&actual.ending<=result.hi;
  const drivers=[...actual.contributions].sort((a,b)=>Math.abs(b.dollarChange)-Math.abs(a.dollarChange));
  const graphMarkup=`<figure class="scorecard-chart"><div class="chart-wrap">${chart(result,benchmark,actual)}</div><figcaption><span><i class="score-key model"></i>Predicted portfolio median and paths</span><span><i class="score-key actual"></i>Actual portfolio</span>${benchmark?'<span><i class="score-key benchmark"></i>S&amp;P 500</span>':''}</figcaption></figure>`;
  return `<div class="eyebrow">PORTFOLIO REPLAY / ${esc(actual.from)} TO ${esc(actual.to)}</div><h2 id="portfolioScorecardTitle">${won?'You won this round.':'You lost this round.'}</h2><p class="result-rule">Win target: your modeled median within 5% of the portfolio’s actual ending value. The middle 80% band and unchanged baseline are additional checks.</p>${graphMarkup}<div class="result-score-grid"><div><small>ACTUAL ENDING VALUE</small><strong>${money(actual.ending)}</strong><span>${pct(actual.return)} return on ${money(result.budget)}</span></div><div><small>YOUR PREDICTED MEDIAN</small><strong>${money(result.median)}</strong><span>${money(medianError)} from the actual value</span></div><div><small>PREDICTION ERROR / WIN TARGET</small><strong>${(errorRate*100).toFixed(2)}% / 5.00%</strong><span>${won?'Within the win target':'Outside the win target'}</span></div><div><small>BASELINE MEDIAN ERROR</small><strong>${money(baselineError)}</strong><span>${medianError<baselineError?'Your median was closer':'Baseline was as close or closer'}</span></div><div><small>YOUR MIDDLE 80%</small><strong>${money(result.lo)}–${money(result.hi)}</strong><span>Actual ${covered?'inside':'outside'} the modeled interval</span></div><div><small>VERSUS S&amp;P 500</small><strong>${benchmark?signedPoints(actual.return-benchmark.return):'Unavailable'}</strong><span>${benchmark?`S&amp;P 500 returned ${pct(benchmark.return)} over matched dates`:'Matching benchmark data was not returned'}</span></div></div><section class="result-factors"><div class="eyebrow">REALIZED PORTFOLIO DRIVERS</div><h3>Which holdings moved the result?</h3><p>Buy-and-hold dollar contributions from dated closes. They add to the portfolio’s realized gain or loss; cash contributes $0.</p><div class="portfolio-driver-list">${drivers.map(item=>`<div><strong>${esc(item.symbol)} · ${pct(item.weight)} weight</strong><span>${pct(item.stockReturn)} stock return</span><b>${signedMoney(item.dollarChange)} · ${signedPoints(item.portfolioPoints)} of portfolio</b></div>`).join('')}</div><p>Your model choices shifted the predicted median ${signedMoney(result.median-baseline.median)} versus unchanged sliders. The shared-event scenario shifted it ${signedMoney(result.median-noEvent.median)} versus no event. These compare simulations; they do not explain the realized move.</p></section><div id="portfolioReplayContext">${replayContextMarkup(coverage,symbols,actual.from,actual.to)}</div><div class="buttons"><button class="secondary" id="portfolioScorecardClose">Close scorecard</button></div>`;
}

async function loadSymbol(symbol,force=false){
  const hit=cached.get(symbol);if(!force&&hit&&hit.expires>Date.now()&&hit.days>=state.days)return hit.data;
  const response=await fetch('/api/prices?'+new URLSearchParams({symbol,provider:'yahoo',days:String(state.days)}));
  const data=await response.json();if(!response.ok)throw new Error(data.error||`Could not load ${symbol}.`);
  cached.set(symbol,{data:{...data,label:`Yahoo Finance · ${data.asOf}`,kind:'provider'},days:state.days,expires:Date.now()+15*60*1000});
  return cached.get(symbol).data;
}

export function portfolioPage(view,{sourceFor,archiveFor,scenarioWeights,providerAvailable}){
  if(state.locked&&state.useGameAssumptions&&JSON.stringify(state.gameWeights)!==JSON.stringify(scenarioWeights())){state.locked=false;state.revealed=false;save()}
  let busy=false,error='',loadRevision=0;
  let benchmarkData=null,benchmarkStatus='Loading S&P 500 history…',benchmarkRevision=0;
  let replayCoverage=null,coverageLoadingKey=null;
  const sources=new Map();
  const contextSymbols=actual=>{const ranked=[...actual.contributions].filter(item=>item.weight>0).sort((a,b)=>Math.abs(b.dollarChange)-Math.abs(a.dollarChange)).slice(0,2).map(item=>item.symbol);return ranked.length?ranked:state.positions.slice(0,1).map(item=>item.symbol)};
  function loadCoverage(actual){
    const symbols=contextSymbols(actual),key=[...symbols,actual.from,actual.to].join(':');
    if(replayCoverage?.key===key||coverageLoadingKey===key||!symbols.length)return;
    coverageLoadingKey=key;
    fetchReplayContext(symbols,actual.from,actual.to).then(data=>{if(coverageLoadingKey!==key)return;replayCoverage={key,data};coverageLoadingKey=null;const el=view.querySelector('#portfolioReplayContext');if(el)el.innerHTML=replayContextMarkup(data,symbols,actual.from,actual.to)}).catch(()=>{if(coverageLoadingKey!==key)return;replayCoverage={key,data:{groups:[]}};coverageLoadingKey=null;const el=view.querySelector('#portfolioReplayContext');if(el)el.innerHTML=replayContextMarkup(replayCoverage.data,symbols,actual.from,actual.to)});
  }
  const liveFor=symbol=>sources.get(symbol)||cached.get(symbol)?.data||(sourceFor(symbol)?.kind==='provider'?sourceFor(symbol):null);
  const source=symbol=>{
    const completeLive=state.positions.every(position=>liveFor(position.symbol));
    const completeArchive=state.positions.every(position=>archiveFor(position.symbol));
    const imported=state.positions.some(position=>sourceFor(position.symbol)?.kind==='import');
    if(busy&&!completeLive&&!imported)return null;
    if(!completeLive&&completeArchive&&!imported)return archiveFor(symbol);
    return liveFor(symbol)||sourceFor(symbol);
  };
  function paint(){
    const total=state.positions.reduce((sum,p)=>sum+Number(p.weight||0),0),cash=100-total;
    const available=state.positions.map(p=>({rows:source(p.symbol)?.rows||[]}));
    const replayDates=available.every(h=>h.rows.length>40)?portfolioReplayDates(available,state.days):[];
    if(replayDates.length&&!replayDates.includes(state.origin)){state.origin=replayDates.at(-1);state.revealed=false;state.locked=false;save()}
    view.innerHTML=`<div id="portfolio-root" class="portfolio-page"><div class="page-heading"><div><div class="eyebrow">ADVANCED SIMULATION</div><h1>Build a <em>portfolio.</em></h1><div class="portfolio-instructions"><button class="portfolio-instructions-trigger" type="button" aria-describedby="portfolioInstructions">Instructions</button><div class="portfolio-instructions-pop" id="portfolioInstructions" role="tooltip"><strong>How to build a portfolio</strong><ol><li>Choose 2–10 different stocks from the 100 available. Weights must total 100% or less; the rest stays in cash.</li><li>Set a practice budget and time horizon. The model holds your weights without rebalancing.</li><li>Optional game sliders start at 50% (baseline). A shared event moves every stock, but not cash.</li><li>Use Historical replay to model from an earlier date, then reveal the actual weighted portfolio and S&amp;P 500. Forward lab keeps the future open and shows conditional scenarios.</li></ol></div></div></div></div>
      <section class="panel portfolio-builder"><div class="panel-body"><div class="portfolio-mode"><span class="segmented" role="group" aria-label="Portfolio time mode"><button id="portfolioReplay" class="${state.mode==='replay'?'selected':''}" aria-pressed="${state.mode==='replay'}">Historical replay</button><button id="portfolioForward" class="${state.mode==='forward'?'selected':''}" aria-pressed="${state.mode==='forward'}">Forward lab</button></span>${state.mode==='replay'?`<label class="field">REPLAY START DATE<input id="portfolioOrigin" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="YYYY-MM-DD" value="${state.origin}" ${!replayDates.length?'disabled':''} aria-describedby="portfolioOriginHint"><small id="portfolioOriginHint">Type YYYY-MM-DD. Non-trading dates use the previous eligible close.</small></label>`:''}</div><div class="panel-head"><h3>Holdings</h3><button class="secondary" id="portfolioRefresh" ${busy?'disabled':''}>${busy?'Loading prices…':'Refresh prices'}</button></div><div class="portfolio-rows">${state.positions.map((position,i)=>`<div class="portfolio-row"><label class="field">STOCK<select data-portfolio-symbol="${i}">${optionList(position.symbol)}</select></label><label class="field">WEIGHT / %<input data-portfolio-weight="${i}" type="number" min="0" max="100" step="1" value="${position.weight}"></label><button class="quiet" data-portfolio-remove="${i}" ${state.positions.length<=2?'disabled':''} aria-label="Remove ${position.symbol}">Remove</button></div>`).join('')}</div><div class="portfolio-actions"><button class="secondary" id="portfolioAdd" ${state.positions.length>=10?'disabled':''}>Add stock</button><strong id="portfolioCash" class="${cash<0?'negative':''}">Cash ${cash.toFixed(0)}%</strong></div><div class="portfolio-fields"><label class="field">PRACTICE BUDGET / $<input id="portfolioBudget" type="number" min="1" max="100000000" step="any" value="${state.budget}"></label><label class="field">HORIZON<select id="portfolioHorizon">${[[21,'1 month'],[63,'3 months'],[126,'6 months'],[252,'1 year'],[504,'2 years'],[1260,'5 years']].map(([days,label])=>`<option value="${days}" ${days===state.days?'selected':''}>${label}</option>`).join('')}</select></label><div class="portfolio-slider-link"><label class="portfolio-check"><input id="portfolioAssumptions" type="checkbox" ${state.useGameAssumptions?'checked':''}> Use game sliders (50% = baseline)</label><a class="secondary" href="#game">Edit sliders in Stock Simulator</a></div></div><div class="shock-fields"><label class="field">SHARED EVENT CHANCE / %<input id="portfolioShockProbability" type="number" min="0" max="100" step="1" value="${state.shock.probability*100}"></label><label class="field">SHARED EVENT MOVE / %<input id="portfolioShockMove" type="number" min="-80" max="100" step="1" value="${state.shock.move*100}"></label></div><details class="model-details"><summary>Model assumptions</summary><p>A shared event applies the same one-time move to each stock; cash is unaffected. Weights are buy and hold. Unallocated money stays in cash at 0% interest. Dividends, taxes, transaction costs, and rebalancing are excluded.</p></details></div></section>
      <div id="portfolioResult" aria-live="polite"></div><dialog id="portfolioScorecard" aria-labelledby="portfolioScorecardTitle"><button class="close" aria-label="Close portfolio scorecard">×</button><div id="portfolioScorecardContent"></div></dialog></div>`;
    const update=()=>{save();paint()};
    view.querySelector('#portfolioReplay').onclick=()=>{state.mode='replay';state.revealed=false;state.locked=false;benchmarkData=null;update();loadBenchmark()};
    view.querySelector('#portfolioForward').onclick=()=>{state.mode='forward';state.revealed=false;state.locked=false;benchmarkData=null;update();loadBenchmark()};
    if(state.mode==='replay'){const origin=view.querySelector('#portfolioOrigin');origin.oninput=()=>origin.setCustomValidity('');const applyOrigin=()=>{const value=origin.value.trim(),resolved=previousReplaySession(value,replayDates);if(!isReplayDate(value)||!resolved){origin.setCustomValidity(!isReplayDate(value)?'Enter a valid date in YYYY-MM-DD format, no later than today.':'No eligible trading close on or before that date.');origin.reportValidity();return}state.origin=resolved;state.revealed=false;state.locked=false;benchmarkData=null;update();loadBenchmark()};origin.onchange=applyOrigin;origin.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();applyOrigin()}}};
    view.querySelectorAll('[data-portfolio-symbol]').forEach(el=>el.onchange=()=>{const index=Number(el.dataset.portfolioSymbol),symbol=el.value;if(state.positions.some((p,i)=>i!==index&&p.symbol===symbol)){error='Each holding needs a different stock.';paint();return}state.positions[index].symbol=symbol;state.origin='';state.revealed=false;state.locked=false;error='';update();loadSelected()});
    view.querySelectorAll('[data-portfolio-weight]').forEach(el=>el.oninput=()=>{if(el.value===''||!el.checkValidity()){view.querySelector('#portfolioResult').innerHTML='<div class="callout amber">Enter a stock weight from 0% to 100%.</div>';return}state.positions[Number(el.dataset.portfolioWeight)].weight=Number(el.value);state.revealed=false;state.locked=false;const cash=100-state.positions.reduce((sum,p)=>sum+Number(p.weight||0),0),label=view.querySelector('#portfolioCash');label.textContent=`Cash ${cash.toFixed(0)}%`;label.classList.toggle('negative',cash<0);save();renderResult()});
    view.querySelectorAll('[data-portfolio-remove]').forEach(el=>el.onclick=()=>{state.positions.splice(Number(el.dataset.portfolioRemove),1);state.origin='';state.revealed=false;state.locked=false;update()});
    view.querySelector('#portfolioAdd').onclick=()=>{const next=companies.find(c=>!state.positions.some(p=>p.symbol===c.symbol));if(next){state.positions.push({symbol:next.symbol,weight:0});state.origin='';state.revealed=false;state.locked=false;update();loadSelected()}};
    view.querySelector('#portfolioBudget').oninput=el=>{if(el.target.value===''||!el.target.checkValidity()){view.querySelector('#portfolioResult').innerHTML='<div class="callout amber">Enter a positive practice budget up to $100 million.</div>';return}state.budget=Number(el.target.value);state.revealed=false;state.locked=false;save();renderResult()};
    view.querySelector('#portfolioHorizon').onchange=el=>{state.days=Number(el.target.value);state.origin='';state.revealed=false;state.locked=false;benchmarkData=null;update();loadSelected();loadBenchmark()};
    view.querySelector('#portfolioAssumptions').onchange=el=>{state.useGameAssumptions=el.target.checked;state.revealed=false;state.locked=false;update()};
    view.querySelector('#portfolioRefresh').onclick=()=>{state.revealed=false;state.locked=false;save();loadSelected(true);loadBenchmark(true)};
    for(const [id,key] of [['portfolioShockProbability','probability'],['portfolioShockMove','move']])view.querySelector('#'+id).oninput=e=>{if(!e.target.checkValidity()||e.target.value==='')return;state.shock[key]=Number(e.target.value)/100;state.revealed=false;state.locked=false;save();renderResult()};
    renderResult();
  }
  function renderResult(){
    const node=view.querySelector('#portfolioResult');if(!node)return;
    const warning=error?`<div class="callout amber">${esc(error)}</div>`:'';
    if(busy&&state.positions.some(p=>!source(p.symbol))){node.innerHTML=warning+'<div class="callout portfolio-loading" role="status">Loading current Yahoo histories for all selected stocks…</div>';return}
    const weights=state.positions.map(p=>Number(p.weight)/100);
    if(weights.some(w=>!Number.isFinite(w)||w<0||w>1)||weights.reduce((a,b)=>a+b,0)>1+1e-9){node.innerHTML=warning+'<div class="callout amber">Stock weights must total 100% or less.</div>';return}
    if(!Number.isFinite(state.budget)||state.budget<=0||state.budget>1e8){node.innerHTML=warning+'<div class="callout amber">Enter a positive practice budget up to $100 million.</div>';return}
    const holdings=state.positions.map(p=>({symbol:p.symbol,company:companies.find(c=>c.symbol===p.symbol),rows:source(p.symbol)?.rows||[],eventWeights:state.useGameAssumptions?scenarioWeights():{}}));
    if(holdings.some(h=>h.rows.length<41)){node.innerHTML=warning+'<div class="callout amber">Waiting for matching daily histories. If Yahoo is unavailable, choose stocks with matching imported or archived data.</div>';return}
    try{
      const replayDates=state.mode==='replay'?portfolioReplayDates(holdings,state.days):[];
      if(state.mode==='replay'&&!replayDates.length){node.innerHTML=warning+'<div class="callout amber">These holdings do not have enough shared prices for this replay horizon. Choose a shorter horizon or refresh prices.</div>';return}
      if(state.mode==='replay'&&!replayDates.includes(state.origin)){state.origin=replayDates.at(-1);state.revealed=false;state.locked=false;save()}
      const modelHoldings=state.mode==='replay'?holdings.map(h=>({...h,rows:h.rows.filter(row=>row.date<=state.origin)})):holdings;
      const inputs=portfolioInputs(modelHoldings,weights,state.days),result=simulatePortfolio({...inputs,days:state.days,budget:state.budget,shock:state.shock});
      const independent=simulatePortfolio({...inputs,correlation:inputs.correlation.map((row,i)=>row.map((_,j)=>i===j?1:0)),days:state.days,budget:state.budget,shock:state.shock});
      const noEvent=simulatePortfolio({...inputs,days:state.days,budget:state.budget});
      const baselineInputs=state.useGameAssumptions?portfolioInputs(modelHoldings.map(h=>({...h,eventWeights:{}})),weights,state.days):inputs;
      const baselineScenario=simulatePortfolio({...baselineInputs,days:state.days,budget:state.budget});
      const scenarioRows=[['Baseline · no event',baselineScenario],['Your sliders · no event',noEvent],['Your sliders · shared event',result],['Independent returns · shared event',independent]];
      const scenarioTable=`<section class="panel portfolio-scenario-panel"><div class="panel-body"><div class="panel-head"><h3>Median ending value by scenario</h3></div><div class="scenario-cards">${scenarioRows.map(([name,run],index)=>`<article class="scenario-card ${index===2?'selected':''}"><small>${name}</small><strong>${money(run.median)}</strong><div><b>${pct(run.loss)}</b> loss paths</div><div>${money(run.lo)}–${money(run.hi)} middle 80%</div></article>`).join('')}</div>${state.shock.probability>0&&state.shock.move!==0?`<p class="scenario-impact">Shared event effect: <b>${money(result.median-noEvent.median)}</b> median · <b>${((result.loss-noEvent.loss)*100).toFixed(1)} pp</b> loss frequency.</p>`:''}<details class="model-details"><summary>Why compare these four cases?</summary><p>All cases use the same stocks, weights, horizon, and random seed. The last case removes estimated daily-return correlation but keeps the same shared event; that event can still make outcomes move together. These are model sensitivities, not measured event probabilities.</p></details></div></section>`;
      const asOf=state.mode==='replay'?holdings.map(()=>state.origin):holdings.map(h=>source(h.symbol)?.asOf||h.rows.at(-1).date);
      const holdingCards=`<section class="panel"><div class="panel-body"><h3>Each stock in this model</h3><div class="holding-summary">${inputs.model.map((item,index)=>`<div><strong>${item.symbol} <span>${pct(weights[index])} of budget</span></strong><small>Annual μ ${pct(item.mu)} · σ ${pct(item.sigma)}</small></div>`).join('')}</div></div></section>`;
      const old=asOf.some(date=>(Date.now()-Date.parse(date+'T00:00:00Z'))/86400000>7);
      const benchmarkMatches=benchmarkData&&(state.mode==='replay'||asOf.every(date=>Math.abs(Date.parse(date+'T00:00:00Z')-Date.parse(benchmarkData.asOf+'T00:00:00Z'))<=7*86400000));
      const actual=state.mode==='replay'&&state.revealed?actualPortfolioPath(holdings,weights,state.budget,state.days,state.origin):null;
      const benchmark=benchmarkMatches?(state.mode==='replay'?(actual?replayBenchmark(benchmarkData.rows,actual.dates,state.budget):null):portfolioBenchmark(benchmarkData.rows,state.budget,state.days)):null;
      const benchmarkMessage=benchmarkData&&!benchmarkMatches?'S&P 500 dates do not match these holdings. The comparison is withheld.':benchmarkStatus;
      node.innerHTML=`${warning}${old&&state.mode==='forward'?'<div class="callout amber">Archived or stale prices: this is a historical illustration.</div>':''}${state.days>=504?'<div class="callout amber">Long horizons hold the model assumptions fixed; uncertainty grows over time.</div>':''}<section class="panel portfolio-chart"><div class="panel-body"><div class="panel-head"><h3>${state.mode==='replay'?'Historical portfolio replay':'Possible portfolio values'}</h3><span class="pill">600 SIMULATED PATHS</span></div><div class="chart-wrap">${chart(result,benchmark,actual)}</div><div class="portfolio-benchmark"><span><i class="portfolio-model-line"></i> Portfolio modeled median</span>${actual?`<span><i class="portfolio-actual-line"></i> Actual portfolio: ${money(actual.ending)}</span>`:''}${benchmark?`<span><i class="sp500-line"></i> S&amp;P 500 ${state.mode==='replay'?'actual value':'modeled median'}: ${money(benchmark.values.at(-1))}</span>`:state.mode==='forward'?`<span>${esc(benchmarkMessage)}</span>`:''}</div><div class="portfolio-metrics"><div><small>MEDIAN ENDING VALUE</small><b>${money(result.median)}</b></div><div><small>MIDDLE 80%</small><b>${money(result.lo)}–${money(result.hi)}</b></div><div><small>MODELED LOSS CHANCE</small><b>${pct(result.loss)}</b></div><div><small>ANNUALIZED PORTFOLIO VOLATILITY</small><b>${pct(result.annualVol)}</b></div></div>${state.mode==='replay'?`<div class="portfolio-reveal"><button id="portfolioLock" class="secondary" ${state.locked?'disabled':''}>${state.locked?'Forecast locked':'Lock portfolio forecast'}</button><button id="portfolioReveal" class="primary lime" ${state.locked?'':'disabled'}>${actual?'Hide actual result':'Reveal actual result'}</button>${actual?'<button id="portfolioScorecardOpen" class="secondary">View scorecard</button>':''}${actual?`<div class="portfolio-actual-summary"><strong>Actual ${esc(actual.from)} to ${esc(actual.to)}: ${money(actual.ending)} (${pct(actual.return)})</strong><span>Forecast median error ${money(Math.abs(result.median-actual.ending))}; unchanged baseline error ${money(Math.abs(baselineScenario.median-actual.ending))}.${benchmark?` S&amp;P 500: ${pct(benchmark.return)}.`:''}</span></div>`:''}</div>`:''}</div></section>${scenarioTable}${holdingCards}<section class="panel"><div class="panel-body"><h3>How the stocks move together</h3><div class="table-wrap"><table class="watchlist"><thead><tr><th></th>${inputs.model.map(m=>`<th>${m.symbol}</th>`).join('')}</tr></thead><tbody>${inputs.model.map((m,i)=>`<tr><th>${m.symbol}</th>${inputs.correlation[i].map(value=>`<td>${value.toFixed(2)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><details class="model-details"><summary>How correlations are estimated</summary><p>Correlations use ${inputs.dates.length} shared daily returns ending ${inputs.dates.at(-1)} and are shrunk 20% toward zero. Each stock has its own calibrated drift and volatility; future values may differ.</p></details></div></section>`;
      if(actual){
        const dialog=view.querySelector('#portfolioScorecard'),symbols=contextSymbols(actual),key=[...symbols,actual.from,actual.to].join(':');
        dialog.querySelector('#portfolioScorecardContent').innerHTML=portfolioScorecard(result,baselineScenario,noEvent,actual,benchmark,replayCoverage?.key===key?replayCoverage.data:null,symbols);
        dialog.querySelector('.close').onclick=()=>dialog.close();
        dialog.querySelector('#portfolioScorecardClose').onclick=()=>dialog.close();
        node.querySelector('#portfolioScorecardOpen').onclick=()=>dialog.showModal();
        loadCoverage(actual);
      }
      if(state.mode==='replay'){
        node.querySelector('#portfolioLock').onclick=()=>{state.locked=true;state.gameWeights=structuredClone(scenarioWeights());save();renderResult()};
        node.querySelector('#portfolioReveal').onclick=()=>{if(!state.locked)return;state.revealed=!state.revealed;save();renderResult();if(state.revealed)view.querySelector('#portfolioScorecard').showModal()};
      }

    }catch(e){node.innerHTML=`${warning}<div class="callout amber">${esc(e.message)}</div>`}
  }
  async function loadSelected(force=false){
    if(!providerAvailable())return;
    const revision=++loadRevision,symbols=state.positions.map(p=>p.symbol);busy=true;paint();
    const results=await Promise.allSettled(symbols.map(symbol=>loadSymbol(symbol,force)));
    if(revision!==loadRevision||!view.querySelector('#portfolio-root'))return;
    results.forEach((r,i)=>{if(r.status==='fulfilled')sources.set(symbols[i],r.value)});
    const failed=results.filter(r=>r.status==='rejected');error=failed.length?`${failed.length} live price request${failed.length===1?'':'s'} failed. Available archived or imported histories remain labeled.`:'';
    busy=false;paint();if(state.mode==='replay')loadBenchmark();
  }
  async function loadBenchmark(force=false){
    const revision=++benchmarkRevision,days=state.days,origin=state.mode==='replay'?state.origin:null;benchmarkStatus="Loading S&P 500 history…";if(view.querySelector("#portfolioResult"))renderResult();
    if(state.mode==='replay'&&!origin)return;
    try{const data=await fetchBenchmark(days,origin,force);if(revision!==benchmarkRevision||!view.querySelector("#portfolio-root"))return;benchmarkData=data;benchmarkStatus="S&P 500 history available.";}
    catch(e){if(revision!==benchmarkRevision||!view.querySelector("#portfolio-root"))return;benchmarkData=null;benchmarkStatus="S&P 500 comparison unavailable: "+e.message;}
    renderResult();
  }
  paint();loadSelected();loadBenchmark();
}
