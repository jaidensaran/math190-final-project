import test from 'node:test';
import assert from 'node:assert/strict';
import {alignedReturns,correlationMatrix,simulatePortfolio,portfolioReplayDates,actualPortfolioPath} from '../web/portfolio-model.js';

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
