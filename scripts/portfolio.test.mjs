import test from 'node:test';
import assert from 'node:assert/strict';
import {alignedReturns,correlationMatrix,simulatePortfolio,portfolioReplayDates,actualPortfolioPath,portfolioEventWeights,scenarioCorrelation,portfolioInputs,annualCovariance} from '../web/portfolio-model.js';
import {companies} from '../web/catalog.js';

test('historical portfolio replay uses common dates, original weights, and cash',()=>{
 const dates=Array.from({length:65},(_,i)=>`2025-${String(1+Math.floor(i/28)).padStart(2,'0')}-${String(1+i%28).padStart(2,'0')}`);
 const a=dates.map((date,i)=>({date,close:100+i,rawClose:100+i}));
 const b=dates.map((date,i)=>({date,close:200-i,rawClose:200-i})).filter((_,i)=>i!==45);
 const holdings=[{rows:a},{rows:b}],origins=portfolioReplayDates(holdings,10);
 assert.equal(origins.at(-1),dates[54]);
 const actual=actualPortfolioPath(holdings,[.5,.25],1000,10,dates[41]);
 assert.equal(actual.from,dates[41]);
 assert.equal(actual.to,dates[52]);
 assert.ok(Math.abs(actual.ending-1000*(.25+.5*152/141+.25*148/159))<1e-9);
 assert.ok(Math.abs(actual.contributions.reduce((sum,item)=>sum+item.dollarChange,0)-(actual.ending-1000))<1e-9);
 assert.ok(actual.contributions[0].dollarChange>0&&actual.contributions[1].dollarChange<0);
 assert.throws(()=>actualPortfolioPath(holdings,[.5,.25],1000,10,dates[60]),/Not enough shared history/);
});

test('portfolio alignment uses only common dated returns',()=>{
  const rows=(offset)=>Array.from({length:62},(_,i)=>({date:new Date(Date.UTC(2025,0,1+i+offset)).toISOString().slice(0,10),close:100+i}));
  const aligned=alignedReturns([{rows:rows(0)},{rows:rows(2)}]);
  assert.equal(aligned.dates[0],'2025-01-04');
  assert.equal(aligned.returns[0].length,2);
  assert.ok(aligned.dates.length>=40);
});

test('portfolio accepts ten stocks and rejects an eleventh',()=>{
  const rows=Array.from({length:62},(_,i)=>({date:new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10),close:100+i}));
  assert.equal(alignedReturns(Array.from({length:10},()=>({rows}))).returns[0].length,10);
  assert.throws(()=>alignedReturns(Array.from({length:11},()=>({rows}))),/2–10 stocks/);
});

test('common shocks make a concentrated portfolio riskier than a diversified one',()=>{
  const model=[{mu:.08,sigma:.3},{mu:.08,sigma:.3}],correlation=[[1,.2],[.2,1]],days=252,budget=10000,n=600;
  const concentrated=simulatePortfolio({model,correlation,weights:[1,0],cashWeight:0,days,budget,n});
  const diversified=simulatePortfolio({model,correlation,weights:[.5,.5],cashWeight:0,days,budget,n});
  assert.ok(diversified.annualVol<concentrated.annualVol);
  assert.ok(diversified.hi-diversified.lo<concentrated.hi-concentrated.lo);
  assert.equal(simulatePortfolio({model,correlation,weights:[0,0],cashWeight:1,days,budget,n}).median,budget);
});

test('correlation estimate is symmetric with unit diagonal',()=>{
  const rows=Array.from({length:80},(_,i)=>[Math.sin(i/5)+i/20,Math.cos(i/7)+i/30]);
  const c=correlationMatrix(rows);
  assert.equal(c[0][0],1);assert.equal(c[1][1],1);assert.equal(c[0][1],c[1][0]);
  assert.ok(Math.abs(c[0][1])<1);
});

test('company sliders fade with stock diversification while macro sliders keep their strength',()=>{
 const eventWeights={earnings:100,rates:100};
 const two=portfolioEventWeights(eventWeights,[.5,.5]);
 const ten=portfolioEventWeights(eventWeights,Array(10).fill(.1));
 assert.equal(two.concentration,.5);
 assert.ok(Math.abs(ten.concentration-.1)<1e-12);
 assert.equal(two.weights.earnings,75);
 assert.ok(Math.abs(ten.weights.earnings-55)<1e-12);
 assert.equal(two.weights.rates,100);
 assert.equal(ten.weights.rates,100);
});

test('system-wide stress raises correlation and portfolio variance without changing marginal inputs',()=>{
 const historical=[[1,.2],[.2,1]],base=scenarioCorrelation(historical,{}),stressed=scenarioCorrelation(historical,{credit:100,liquidity:100});
 assert.equal(base.commonShare,0);
 assert.deepEqual(base.correlation,historical);
 assert.ok(stressed.correlation[0][1]>.2);
 assert.equal(stressed.correlation[0][0],1);
 assert.equal(stressed.correlation[0][1],stressed.correlation[1][0]);
 assert.ok(1-stressed.correlation[0][1]**2>0);
 const model=[{mu:.05,sigma:.3},{mu:.05,sigma:.3}],args={model,weights:[.5,.5],cashWeight:0,days:63,budget:10000,n:200};
 const stressedRun=simulatePortfolio({...args,correlation:stressed.correlation});
 assert.ok(stressedRun.annualVol>simulatePortfolio({...args,correlation:base.correlation}).annualVol);
 assert.ok(Math.abs(stressedRun.covariance[0][1]-.3*.3*stressed.correlation[0][1])<1e-12);
 assert.ok(Math.abs(stressedRun.annualVol**2-.25*(stressedRun.covariance[0][0]+2*stressedRun.covariance[0][1]+stressedRun.covariance[1][1]))<1e-12);
 assert.deepEqual(annualCovariance(model,[[1,0],[0,1]]),[[.09,0],[0,.09]]);
});

test('portfolio parameters retain per-stock drift and volatility while applying scenario correlation',()=>{
 const rows=Array.from({length:90},(_,i)=>({date:new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10),close:100*Math.exp(.001*i+.025*Math.sin(i*.8))}));
 const holdings=[companies[0],companies[1]].map((company,i)=>({symbol:company.symbol,company,rows:rows.map(row=>({...row,close:row.close*(i?1+.002*Math.cos(Number(row.date.slice(-2))):1)})),eventWeights:{}}));
 const base=portfolioInputs(holdings,[.5,.5],63);
 const rateView=portfolioInputs(holdings.map(h=>({...h,eventWeights:{rates:100}})),[.5,.5],63);
 assert.ok(rateView.model.every((stock,i)=>stock.mu<base.model[i].mu&&stock.sigma>base.model[i].sigma));
 assert.ok(rateView.correlation[0][1]>base.correlation[0][1]);
 const companyView=portfolioInputs(holdings.map(h=>({...h,eventWeights:{earnings:100}})),[.5,.5],63);
 assert.ok(companyView.model.every((stock,i)=>stock.mu>base.model[i].mu));
 assert.equal(companyView.commonShare,0);
});
