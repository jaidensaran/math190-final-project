import test from 'node:test';
import assert from 'node:assert/strict';
import {searchResearch,priceAnswerFromRows,replayContext} from '../worker/research.js';

const response=body=>new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
const mockFetch=async url=>{
 const address=String(url);
 if(address.includes('company_tickers.json'))return response({0:{cik_str:1045810,ticker:'NVDA',title:'NVIDIA CORP'}});
 if(address.includes('companyfacts/'))return response({facts:{dei:{EntityCommonStockSharesOutstanding:{units:{shares:[{val:24000000000,form:'10-Q',end:'2026-09-30',filed:'2026-10-15'}]}}},'us-gaap':{Revenues:{units:{USD:[
  {val:240,form:'10-K',fp:'FY',end:'2026-01-31',filed:'2026-03-01'}
 ]}},RevenueFromContractWithCustomerExcludingAssessedTax:{units:{USD:[
  {val:100,form:'10-K',fp:'FY',end:'2023-12-31',filed:'2024-02-01'},
  {val:140,form:'10-K',fp:'FY',end:'2024-12-31',filed:'2025-02-01'},
  {val:200,form:'10-K',fp:'FY',end:'2025-12-31',filed:'2026-02-01'}
 ]}}}}});
 if(address.includes('gdeltproject.org'))return response({articles:[{title:'NVIDIA export rules update',url:'https://example.com/nvda-export',domain:'Example News',seendate:'20261210T120000Z'}]});
 if(address.includes('news.google.com'))return new Response('<rss><channel><item><title>NVIDIA export rules explained - WSJ</title><link>https://news.google.com/rss/articles/example</link><pubDate>Thu, 10 Dec 2026 12:00:00 GMT</pubDate><source url="https://www.wsj.com">WSJ</source></item></channel></rss>',{headers:{'Content-Type':'application/xml'}});
 throw new Error('Unexpected request: '+address);
};
test('historical research excludes filings after the replay date and current news',async()=>{
 const result=await searchResearch({symbol:'NVDA',name:'NVIDIA',query:'How has revenue changed?',origin:'2025-06-01',fetcher:mockFetch,yahooNews:()=>{throw new Error('News must stay hidden in replay')}});
 assert.equal(result.facts[0].value,140);
 assert.equal(result.facts[0].previous.value,100);
 assert.equal(result.articles.length,0);
 assert.deepEqual(Object.keys(result.status),['SEC company data']);
});
test('current research combines SEC and relevant news and reports unavailable sources',async()=>{
 const result=await searchResearch({symbol:'NVDA',name:'NVIDIA',query:'export rules',fetcher:mockFetch,yahooNews:async()=>{throw new Error('Rate limited')}});
 assert.equal(result.articles.length,2);
 assert.ok(result.articles.some(article=>article.provider==='GDELT'));
 assert.equal(result.status['Yahoo Finance'],'unavailable');
 assert.equal(result.status['Alpha Vantage'],'not configured');
});
test('SEC research selects the newest filing across equivalent revenue tags',async()=>{
 const result=await searchResearch({symbol:'NVDA',name:'NVIDIA',query:'revenue',fetcher:mockFetch,yahooNews:async()=>({articles:[]})});
 assert.equal(result.facts[0].value,240);
 assert.equal(result.facts[0].periodEnd,'2026-01-31');
});
test('price questions answer with the dated per-share change and source',()=>{
 const answer=priceAnswerFromRows({symbol:'NVDA',name:'NVIDIA',query:'How many points did Nvidia rise yesterday?',rows:[{date:'2026-12-08',rawClose:129.86},{date:'2026-12-09',rawClose:132.82}],source:'https://finance.yahoo.com/quote/NVDA/history/',now:Date.UTC(2026,11,10,18)});
 assert.match(answer.text,/rose \$2\.96 per share \(2\.28%\) on 2026-12-09/);
 assert.equal(answer.sources.length,1);
});
test('company-size question labels market cap as an estimate based on dated inputs',async()=>{
 const priceFeed=async()=>({rows:[{date:'2026-12-08',rawClose:129.86},{date:'2026-12-09',rawClose:132.82}],source:'https://finance.yahoo.com/quote/NVDA/history/'});
 const result=await searchResearch({symbol:'NVDA',name:'NVIDIA',query:'How big is NVIDIA?',fetcher:mockFetch,yahooNews:async()=>({articles:[]}),priceFeed});
 assert.equal(result.answer.kind,'size');
 assert.match(result.answer.text,/approximate market capitalization/);
 assert.equal(result.answer.sources.length,2);
});
test('unsupported questions return diverse source links, including publisher links',async()=>{
 const result=await searchResearch({symbol:'NVDA',name:'NVIDIA',query:'export rules',fetcher:mockFetch,yahooNews:async()=>({articles:[]})});
 assert.equal(result.answer.kind,'links');
 assert.ok(result.answer.sources.some(source=>source.label==='WSJ'));
 assert.ok(result.answer.sources.some(source=>source.label==='Reuters coverage search'&&source.url.startsWith('https://www.google.com/search?')));
 assert.ok(result.answer.sources.some(source=>source.label.startsWith('WSJ coverage search')));
 assert.ok(result.articles.some(article=>article.provider==='Google News'));
});

test('replay context keeps only dated, safe articles inside the revealed window',async()=>{
 const urls=[];
 const fetcher=async url=>{urls.push(String(url));return response({articles:[
  {title:'Company reported quarterly results',url:'https://example.com/results',domain:'Example News',seendate:'20261010T120000Z'},
  {title:'Too late',url:'https://example.com/late',seendate:'20261211T120000Z'},
  {title:'Unsafe',url:'http://example.com/unsafe',seendate:'20261011T120000Z'}
 ]})};
 const result=await replayContext({symbols:['NVDA'],names:{NVDA:'NVIDIA'},sectors:{NVDA:'Technology'},from:'2026-09-01',to:'2026-12-10',fetcher});
 assert.equal(result.groups.length,3);
 assert.equal(result.groups[0].articles.length,1);
 assert.equal(result.groups[0].articles[0].date,'2026-10-10');
 assert.ok(urls.every(url=>url.includes('startdatetime=20260901000000')&&url.includes('enddatetime=20261210235959')));
});
