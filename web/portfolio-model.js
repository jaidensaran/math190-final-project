import {calibrate,gaussian,quantile,rng} from './model.js';
import {parameters} from './model.js';
import {events} from './catalog.js';

// Align returns by session date before estimating cross-stock dependence.
export function alignedReturns(holdings,limit=252){
  if(holdings.length<2||holdings.length>10)throw new Error('Choose 2–10 stocks.');
  const maps=holdings.map(({rows})=>new Map(rows.slice(1).map((row,i)=>[row.date,Math.log(row.close/rows[i].close)])));
  const dates=[...maps[0].keys()].filter(date=>maps.every(map=>map.has(date))).sort().slice(-limit);
  if(dates.length<40)throw new Error('These stocks need at least 40 shared daily returns. Load matching histories or choose other stocks.');
  return {dates,returns:dates.map(date=>maps.map(map=>map.get(date)))};
}

export function portfolioReplayDates(holdings,days){
  if(holdings.length<2||!Number.isInteger(days)||days<1)return [];
  const dates=holdings.map(h=>new Set(h.rows.map(row=>row.date)));
  const common=[...dates[0]].filter(date=>dates.every(set=>set.has(date))).sort();
  // Forty shared returns are required before an origin; later prices stay hidden.
  return common.slice(40,Math.max(40,common.length-days));
}

export function actualPortfolioPath(holdings,weights,budget,days,origin){
  const all=holdings.map(h=>new Map(h.rows.map(row=>[row.date,row])));
  const common=[...all[0].keys()].filter(date=>all.every(map=>map.has(date))).sort();
  const start=common.indexOf(origin);
  if(start<40||start+days>=common.length)throw new Error('Not enough shared history after this replay date.');
  const dates=common.slice(start,start+days+1);
  const price=row=>row.rawClose??row.close;
  const first=all.map(map=>price(map.get(origin)));
  const cashWeight=Math.max(0,1-weights.reduce((a,b)=>a+b,0));
  const values=dates.map(date=>budget*(cashWeight+weights.reduce((sum,w,i)=>sum+w*price(all[i].get(date))/first[i],0)));
  const contributions=holdings.map((holding,i)=>{const stockReturn=price(all[i].get(dates.at(-1)))/first[i]-1;return{symbol:holding.symbol,weight:weights[i],stockReturn,dollarChange:budget*weights[i]*stockReturn,portfolioPoints:weights[i]*stockReturn}});
  return {dates,values,from:dates[0],to:dates.at(-1),ending:values.at(-1),return:values.at(-1)/budget-1,contributions};
}

export function correlationMatrix(returns,shrink=.2){
  const n=returns.length,k=returns[0].length;
  const means=Array.from({length:k},(_,i)=>returns.reduce((sum,row)=>sum+row[i],0)/n);
  const covariance=Array.from({length:k},(_,i)=>Array.from({length:k},(_,j)=>returns.reduce((sum,row)=>sum+(row[i]-means[i])*(row[j]-means[j]),0)/(n-1)));
  if(covariance.some((row,i)=>!Number.isFinite(row[i])||row[i]<=0))throw new Error('A selected price series has no usable return variation.');
  return covariance.map((row,i)=>row.map((value,j)=>i===j?1:(1-shrink)*value/Math.sqrt(covariance[i][i]*covariance[j][j])));
}

// A company-specific story should have less portfolio-wide force as holdings diversify.
// The Herfindahl weight concentration is 1 for a single position and 1/N for N equal positions.
export function portfolioEventWeights(eventWeights={},weights=[]){
  const invested=weights.reduce((sum,w)=>sum+w,0);
  const concentration=invested>0?weights.reduce((sum,w)=>sum+(w/invested)**2,0):0;
  const scaled={...eventWeights};
  for(const event of events)if(event.group==='Company & execution'){
    const raw=eventWeights[event.id]??50;
    scaled[event.id]=50+(raw-50)*concentration;
  }
  return {weights:scaled,concentration};
}

// A scenario common shock increases comovement without violating positive definiteness:
// C_scenario = (1-lambda) C_historical + lambda 11'. Beta/CAPM is not assumed.
export function scenarioCorrelation(historical,eventWeights={}){
  const adverse=['rates','inflation','credit','war','trade','election','liquidity','crowding','uncertainty'];
  const protective=['growth','risk'];
  const excess=id=>((eventWeights[id]??50)-50)/50;
  const pressure=adverse.reduce((sum,id)=>sum+Math.max(0,excess(id)),0)
    +protective.reduce((sum,id)=>sum+Math.max(0,-excess(id)),0);
  const commonShare=.45*(1-Math.exp(-pressure/1.5));
  return {correlation:historical.map((row,i)=>row.map((value,j)=>i===j?1:(1-commonShare)*value+commonShare)),commonShare};
}

export function annualCovariance(model,correlation){
  return model.map((stock,i)=>model.map((other,j)=>stock.sigma*other.sigma*correlation[i][j]));
}

function cholesky(matrix){
  const k=matrix.length,L=Array.from({length:k},()=>Array(k).fill(0));
  for(let i=0;i<k;i++)for(let j=0;j<=i;j++){
    let value=matrix[i][j];for(let z=0;z<j;z++)value-=L[i][z]*L[j][z];
    L[i][j]=i===j?Math.sqrt(Math.max(value,1e-12)):value/L[j][j];
  }
  return L;
}

export function portfolioInputs(holdings,weights,days=21){
  if(holdings.length!==weights.length||new Set(holdings.map(h=>h.symbol)).size!==holdings.length)throw new Error('Portfolio stocks must be distinct.');
  if(weights.some(w=>!Number.isFinite(w)||w<0||w>1)||weights.reduce((a,b)=>a+b,0)>1+1e-9)throw new Error('Stock weights must total 100% or less; the rest stays in cash.');
  const {dates,returns}=alignedReturns(holdings),historicalCorrelation=correlationMatrix(returns);
  const sharedWeights=holdings[0].eventWeights||{};
  const {weights:effectiveWeights,concentration}=portfolioEventWeights(sharedWeights,weights);
  const {correlation,commonShare}=scenarioCorrelation(historicalCorrelation,sharedWeights);
  const model=holdings.map(({company,rows},i)=>{
    const baseline=calibrate(rows.filter(row=>row.date<=dates.at(-1)).slice(-253));
    const current=parameters(company,holdings[i].eventWeights?effectiveWeights:{},baseline,days);
    return {symbol:company.symbol,mu:current.mu,sigma:current.sigma,startPrice:rows.at(-1).rawClose??rows.at(-1).close};
  });
  return {model,correlation,covariance:annualCovariance(model,correlation),historicalCorrelation,commonShare,concentration,dates,weights,cashWeight:Math.max(0,1-weights.reduce((a,b)=>a+b,0))};
}

export function simulatePortfolio({model,correlation,weights,cashWeight,days,budget=10000,n=600,seed=731,shock=null}){
  if(!Number.isInteger(days)||days<1||days>1260||!Number.isFinite(budget)||budget<=0||n<2||!Number.isInteger(n))throw new Error('Invalid portfolio horizon, budget, or path count.');
  if(shock&&(!Number.isFinite(shock.probability)||shock.probability<0||shock.probability>1||!Number.isFinite(shock.move)||shock.move<=-1||shock.move>1))throw new Error('Invalid portfolio event shock.');
  const k=model.length,L=cholesky(correlation),random=rng(seed),eventRandom=rng(seed+1103),columns=Array.from({length:days+1},()=>[]),terminal=[];
  const paths=[];
  for(let path=0;path<n;path++){
    const relative=Array(k).fill(1),wealthPath=[budget],eventDay=shock&&eventRandom()<shock.probability?1+Math.floor(eventRandom()*days):0;columns[0].push(budget);
    for(let day=1;day<=days;day++){
      const z=Array.from({length:k},()=>gaussian(random));
      for(let i=0;i<k;i++){
        let shock=0;for(let j=0;j<=i;j++)shock+=L[i][j]*z[j];
        const {mu,sigma}=model[i];relative[i]*=Math.exp((mu-.5*sigma*sigma)/252+sigma*shock/Math.sqrt(252));
      }
      if(day===eventDay)for(let i=0;i<k;i++)relative[i]*=1+shock.move;
      const wealth=budget*(cashWeight+weights.reduce((sum,w,i)=>sum+w*relative[i],0));
      wealthPath.push(wealth);columns[day].push(wealth);
    }
    terminal.push(wealthPath.at(-1));if(path<24)paths.push(wealthPath);
  }
  const bands=columns.map(values=>{values.sort((a,b)=>a-b);return {lo:quantile(values,.1),mid:quantile(values,.5),hi:quantile(values,.9)}});
  terminal.sort((a,b)=>a-b);
  const covariance=annualCovariance(model,correlation);
  const annualVariance=weights.reduce((sum,wi,i)=>sum+weights.reduce((part,wj,j)=>part+wi*wj*covariance[i][j],0),0);
  return {bands,paths,terminal,median:quantile(terminal,.5),mean:terminal.reduce((a,b)=>a+b,0)/n,lo:quantile(terminal,.1),hi:quantile(terminal,.9),p05:quantile(terminal,.05),loss:terminal.filter(x=>x<budget).length/n,annualVol:Math.sqrt(Math.max(0,annualVariance)),covariance,budget,days};
}
