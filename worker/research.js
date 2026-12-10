// Research results use only source text and SEC facts. They do not generate an AI investment opinion.
const researchStopWords=new Set(['a','about','and','are','can','company','could','did','does','for','from','has','have','how','in','is','its','me','of','on','or','recent','show','stock','tell','the','to','what','when','why','with']);
const researchMetrics=[
  {label:'Revenue',terms:/\b(revenue|sales|turnover)\b/i,tags:['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','SalesRevenueNet']},
  {label:'Net income',terms:/\b(profit|earnings|net income|net loss)\b/i,tags:['NetIncomeLoss','ProfitLoss']},
  {label:'Operating income',terms:/\b(operating income|operating profit|operating margin)\b/i,tags:['OperatingIncomeLoss']},
  {label:'Assets',terms:/\bassets?\b/i,tags:['Assets']},
  {label:'Liabilities',terms:/\b(liabilit|debt)\w*\b/i,tags:['Liabilities','LongTermDebtCurrent','LongTermDebtNoncurrent']},
  {label:'Cash',terms:/\b(cash|liquidity)\b/i,tags:['CashAndCashEquivalentsAtCarryingValue']},
  {label:'Operating cash flow',terms:/\b(cash flow|operating cash)\b/i,tags:['NetCashProvidedByUsedInOperatingActivities']}
];
const sizeQuestion=query=>/\b(how big|company size|market cap|market capitalization|worth|valuation)\b/i.test(query);
const priceQuestion=query=>{
 if(sizeQuestion(query))return false;
 if(researchMetrics.some(metric=>metric.terms.test(query))&&!/\b(share price|stock price|price per share)\b/i.test(query))return false;
 return /\b(points?|share price|stock price|closing price|close|closed|price|rose|rise|risen|fell|fallen|dropped|gained|lost|moved|move|change|changed)\b/i.test(query);
};
const compactDollars=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(value);
const exactDollars=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
const nyDate=now=>{const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now));const part=type=>parts.find(item=>item.type===type).value;return `${part('year')}-${part('month')}-${part('day')}`};
const priorDate=date=>new Date(Date.parse(date+'T00:00:00Z')-86400000).toISOString().slice(0,10);
export function priceAnswerFromRows({symbol,name,query,rows,source,origin=null,now=Date.now()}){
 const available=rows.filter(row=>!origin||row.date<=origin),today=origin||nyDate(now),wantsYesterday=/\byesterday\b/i.test(query),requested=wantsYesterday?priorDate(today):null;
 const current=wantsYesterday?available.findLast(row=>row.date===requested):available.at(-1);
 if(!current)return{kind:'price',text:wantsYesterday?`I could not verify a completed ${symbol} trading session on ${requested}. The latest available close is ${available.at(-1)?.date||'unavailable'}.`:`I could not verify a completed ${symbol} daily close.`,sources:[{label:'Yahoo Finance price history',url:source}]};
 const index=available.indexOf(current),previous=index>0?available[index-1]:null,close=current.rawClose??current.close;
 const priceOnly=/\b(what|price|close|closed|cost|trading at)\b/i.test(query)&&!/\b(points?|rose|rise|risen|fell|fallen|dropped|gained|lost|moved|move|change|changed)\b/i.test(query);
 let text=`${name} (${symbol}) closed at ${exactDollars(close)} per share on ${current.date}.`;
 if(previous&&!priceOnly){const prior=previous.rawClose??previous.close,delta=close-prior,verb=delta>0?'rose':delta<0?'fell':'was unchanged',amount=Math.abs(delta),percent=prior>0?amount/prior*100:0;text=delta===0?`${name} (${symbol}) was unchanged at ${exactDollars(close)} per share on ${current.date}, compared with ${previous.date}.`:`${name} (${symbol}) ${verb} ${exactDollars(amount)} per share (${percent.toFixed(2)}%) on ${current.date}, from ${exactDollars(prior)} on ${previous.date} to ${exactDollars(close)}.`}
 if(origin)text=`As of the ${origin} replay date, ${text}`;
 else if(wantsYesterday&&current.date!==requested)text=`The requested date was ${requested}. ${text}`;
 else if(/\btoday\b/i.test(query)&&current.date!==today)text+=` This is the latest completed daily close available; today's session has not been verified as complete.`;
 return{kind:'price',text,method:'Completed daily raw closes; change is current close minus prior session close.',sources:[{label:'Yahoo Finance price history',url:source}]};
}
const researchWords=query=>[...new Set(query.toLowerCase().match(/[a-z0-9]{3,}/g)||[])].filter(word=>!researchStopWords.has(word)).slice(0,7);
const safeArticle=(entry)=>{
  try{const url=new URL(entry.url||entry.link);if(url.protocol!=='https:')return null;return{title:String(entry.title||'').slice(0,250),url:url.href,source:String(entry.source||entry.publisher||entry.domain||url.hostname).slice(0,100),time:entry.time||entry.seendate||entry.time_published||null,summary:String(entry.summary||'').slice(0,450)}}catch{return null}
};
const dateOf=value=>{if(typeof value!=='string')return null;if(/^\d{8}T\d{6}/.test(value))return `${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6,8)}`;if(/^\d{4}-\d{2}-\d{2}/.test(value))return value.slice(0,10);return null};
const matches=(article,words)=>!words.length||words.some(word=>(article.title+' '+article.summary).toLowerCase().includes(word));
async function researchJson(url,fetcher,headers={}){
 const response=await fetcher(url,{headers:{Accept:'application/json',...headers},signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw new Error(`Source returned ${response.status}`);
 return response.json();
}
let secTickers=null;
async function secFacts(symbol,query,origin,fetcher){
 if(!secTickers){const data=await researchJson('https://www.sec.gov/files/company_tickers.json',fetcher,{'User-Agent':'Quant Lab Research jsaran@stanford.edu'});secTickers=Object.values(data)}
 const company=secTickers.find(row=>row.ticker===symbol);if(!company)throw new Error('Ticker not listed in SEC company data');
 const cik=String(company.cik_str).padStart(10,'0'),url=`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`;
 const data=await researchJson(url,fetcher,{'User-Agent':'Quant Lab Research jsaran@stanford.edu'});
 const chosen=researchMetrics.filter(metric=>metric.terms.test(query)||sizeQuestion(query)&&['Revenue','Assets'].includes(metric.label));
 const shares=(data.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares||[]).filter(row=>Number.isFinite(row.val)&&row.val>0&&(!origin||row.filed<=origin)).sort((a,b)=>b.filed.localeCompare(a.filed)||b.end.localeCompare(a.end))[0];
 return{url,filingsUrl:`https://www.sec.gov/edgar/browse/?CIK=${cik}`,shares:shares?{value:shares.val,filed:shares.filed,periodEnd:shares.end}:null,facts:chosen.flatMap(metric=>{
   const entries=metric.tags.flatMap(tag=>data.facts?.['us-gaap']?.[tag]?.units?.USD||[]).filter(row=>Number.isFinite(row.val)&&/^10-[KQ]$/.test(row.form||'')&&(!origin||row.filed<=origin));
   const annual=entries.filter(row=>row.form==='10-K'&&row.fp==='FY');
   const selected=(annual.length?annual:entries).sort((a,b)=>b.filed.localeCompare(a.filed)||b.end.localeCompare(a.end));
   const latest=selected[0];if(!latest)return[];
   const previous=selected.find(row=>row.end!==latest.end&&row.end<latest.end);
   return[{label:metric.label,value:latest.val,periodEnd:latest.end,filed:latest.filed,previous:previous?{value:previous.val,periodEnd:previous.end}:null,basis:annual.length?'annual filing':'latest filing',url}];
 })};
}
async function gdeltArticles(name,query,fetcher){
 const words=researchWords(query).filter(word=>!name.toLowerCase().includes(word));
 const expression=`"${name.replace(/[^a-zA-Z0-9 &.-]/g,'').slice(0,70)}" ${words.slice(0,3).join(' ')}`.trim();
 const url=new URL('https://api.gdeltproject.org/api/v2/doc/doc');url.searchParams.set('query',expression);url.searchParams.set('mode','artlist');url.searchParams.set('format','json');url.searchParams.set('maxrecords','15');url.searchParams.set('sort','datedesc');url.searchParams.set('timespan','3months');
 const data=await researchJson(url,fetcher);return(data.articles||[]).map(safeArticle).filter(Boolean).filter(article=>matches(article,words)).slice(0,8);
}
function decodeFeedText(value){return String(value||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,entity)=>{const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};if(entity[0]==='#'){const point=entity[1].toLowerCase()==='x'?parseInt(entity.slice(2),16):parseInt(entity.slice(1),10);return Number.isFinite(point)&&point>0&&point<=0x10ffff?String.fromCodePoint(point):''}return named[entity.toLowerCase()]||''}).replace(/<[^>]*>/g,'').trim()}
async function googleNewsArticles(name,query,fetcher){
 const url=new URL('https://news.google.com/rss/search');url.searchParams.set('q',`${name} ${query}`.slice(0,180));url.searchParams.set('hl','en-US');url.searchParams.set('gl','US');url.searchParams.set('ceid','US:en');
 const response=await fetcher(url,{headers:{Accept:'application/xml, text/xml'},signal:AbortSignal.timeout(7000)});if(!response.ok)throw new Error(`Source returned ${response.status}`);
 const xml=(await response.text()).slice(0,500000),field=(item,tag)=>decodeFeedText(item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`,'i'))?.[1]);
 return[...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0,25).map(([,item])=>{const published=field(item,'pubDate');return safeArticle({title:field(item,'title'),url:field(item,'link'),source:field(item,'source')||'Google News',time:Number.isFinite(Date.parse(published))?new Date(published).toISOString():null})}).filter(Boolean).filter(article=>matches(article,researchWords(query))).slice(0,10);
}
async function alphaArticles(symbol,query,key,fetcher){
 const url=new URL('https://www.alphavantage.co/query');for(const [name,value]of Object.entries({function:'NEWS_SENTIMENT',tickers:symbol,limit:'30',sort:'LATEST',apikey:key}))url.searchParams.set(name,value);
 const data=await researchJson(url,fetcher);if(data.Note||data.Information||data['Error Message'])throw new Error('Limit or entitlement reached');
 return(data.feed||[]).map(safeArticle).filter(Boolean).filter(article=>matches(article,researchWords(query))).slice(0,6);
}
export async function searchResearch({symbol,name,query,origin=null,alphaKey='',fetcher=fetch,yahooNews=fetchYahooNews,priceFeed=null}){
 const tasks=[['SEC company data',()=>secFacts(symbol,query,origin,fetcher)]];
 const wantsPrice=priceQuestion(query),wantsSize=sizeQuestion(query);
 if(wantsPrice||wantsSize)tasks.push(['Yahoo daily closes',()=>(priceFeed||fetchYahoo)(symbol,origin,fetcher,Date.now(),252)]);
 if(!origin){tasks.push(['GDELT',()=>gdeltArticles(name,query,fetcher)]);tasks.push(['Google News',()=>googleNewsArticles(name,query,fetcher)]);tasks.push(['Yahoo Finance',()=>yahooNews(symbol,fetcher,Date.now(),50)]);if(alphaKey)tasks.push(['Alpha Vantage',()=>alphaArticles(symbol,query,alphaKey,fetcher)])}
 const limit=async(run,ms)=>{let timer;try{return await Promise.race([run(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Source timed out')),ms)})])}finally{clearTimeout(timer)}};
 const settled=await Promise.allSettled(tasks.map(([source,run])=>limit(run,source==='SEC company data'||source==='Yahoo daily closes'?12000:7000)));
 const status={},articles=[];let sec={facts:[],url:null,filingsUrl:null,shares:null},priceData=null,yahooRecent=[];
 settled.forEach((result,i)=>{const source=tasks[i][0];if(result.status==='rejected'){status[source]='unavailable';return}status[source]='available';if(source==='SEC company data')sec=result.value;else if(source==='Yahoo daily closes')priceData=result.value;else if(source==='Yahoo Finance'){yahooRecent=result.value.articles.map(safeArticle).filter(Boolean);articles.push(...yahooRecent.filter(article=>matches(article,researchWords(query))).map(article=>({...article,provider:source})))}else articles.push(...result.value.map(article=>({...article,provider:source})))});
 if(!origin&&!alphaKey)status['Alpha Vantage']='not configured';
 const seen=new Set(),deduped=articles.filter(article=>{const key=article.title.toLowerCase().replace(/\s+-\s+[^-]+$/,'').replace(/[^a-z0-9]+/g,' ').trim()||new URL(article.url).hostname+new URL(article.url).pathname;if(seen.has(key))return false;seen.add(key);return true}).sort((a,b)=>(dateOf(b.time)||'').localeCompare(dateOf(a.time)||''));
 const unique=[],providerCounts=new Map();for(const article of deduped){const count=providerCounts.get(article.provider)||0;if(count>=5)continue;unique.push(article);providerCounts.set(article.provider,count+1);if(unique.length===12)break}
 const moreYahoo=yahooRecent.filter(article=>!unique.some(found=>found.url===article.url)).slice(0,3).map(article=>({...article,provider:'Yahoo Finance'}));
 const facts=sec.facts,first=facts[0],currency=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
 const factSummary=first?`SEC filings show ${first.label.toLowerCase()} of ${currency(first.value)} for the period ended ${first.periodEnd}${first.previous?`, compared with ${currency(first.previous.value)} for the earlier period ended ${first.previous.periodEnd}`:''}.`:'';
 const newsSummary=unique.length?` Related coverage includes “${unique[0].title.slice(0,180)}.” Review the linked article${unique.length===1?'':'s'} for context.`:'';
 const summary=facts.length?factSummary+newsSummary:unique.length?newsSummary.trim():origin?'No matching SEC figures were available before the replay date. Current news is hidden during replay.':'No matching source results were available. Try narrower terms or use the source links below.';
 const priceUrl=`https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/history/`;
 let answer;
 if(wantsPrice)answer=priceData?priceAnswerFromRows({symbol,name,query,rows:priceData.rows,source:priceData.source||priceUrl,origin}):{kind:'unverified',text:`I could not verify ${symbol}'s completed daily closes right now, so I cannot calculate that price move.`,sources:[{label:'Yahoo Finance price history',url:priceUrl}]};
 else if(wantsSize){
   if(priceData&&sec.shares){const row=priceData.rows.filter(item=>!origin||item.date<=origin).at(-1),close=row?.rawClose??row?.close;if(row&&Number.isFinite(close)){const cap=close*sec.shares.value;answer={kind:'size',text:`Using the ${row.date} close of ${exactDollars(close)} and ${new Intl.NumberFormat('en-US').format(sec.shares.value)} shares reported in a filing dated ${sec.shares.filed}, ${name}'s approximate market capitalization was ${compactDollars(cap)}. This estimate can differ from a live market-cap quote.`,method:'Reported shares outstanding × completed daily raw close.',sources:[{label:'SEC company facts',url:sec.url},{label:'Yahoo Finance price history',url:priceData.source||priceUrl}]}}}
   if(!answer)answer={kind:'partial',text:facts.length?`Company size can mean market value, revenue, or assets. ${facts.map(fact=>`${fact.label}: ${compactDollars(fact.value)} for the period ended ${fact.periodEnd}`).join('; ')}. A current market-cap estimate could not be verified.`:'I could not verify a current company-size figure from the connected data.',sources:[{label:'SEC filings',url:sec.filingsUrl||`https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(name)}`},{label:'Yahoo Finance quote',url:`https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/`}]};
 }
 else if(facts.length)answer={kind:'filing',text:factSummary,sources:[{label:'SEC company facts',url:sec.url}]};
 else{const diverse=[],providers=new Set();for(const article of unique){if(providers.has(article.source))continue;providers.add(article.source);diverse.push({label:article.source,url:article.url});if(diverse.length===4)break}const webSearch=term=>`https://www.google.com/search?q=${encodeURIComponent(`${name} ${query} ${term}`.trim())}`;answer={kind:'links',text:'I could not verify a direct factual answer from the connected data. These source links may help you check it.',sources:[...diverse,{label:'SEC filings',url:sec.filingsUrl||`https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(name)}`},...(origin?[]:[{label:'Yahoo Finance news',url:`https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/news/`},{label:'Reuters coverage search',url:webSearch('site:reuters.com')},{label:'WSJ coverage search · may require subscription',url:webSearch('site:wsj.com')}])]}}
 return{symbol,query,origin,summary,answer,facts,articles:unique,moreYahoo,status,secUrl:sec.url,filingsUrl:sec.filingsUrl,fetchedAt:new Date().toISOString()};
}

// Dated reporting is shown only after a replay is revealed. Headlines are
// context to investigate, never an estimated cause of a price move.
export async function replayContext({symbols,names,sectors,from,to,fetcher=fetch}){
 const sector=[...new Set(symbols.map(symbol=>sectors[symbol]).filter(Boolean))][0];
 const targets=[...symbols.slice(0,2).map(symbol=>({label:`${names[symbol]} coverage`,query:`"${names[symbol].replace(/[^a-zA-Z0-9 &.-]/g,'').slice(0,70)}"`,symbol})),...(sector?[{label:`${sector} industry coverage`,query:`"${sector} stocks"`,symbol:null}]:[]),{label:'Broader market coverage',query:'"stock market"',symbol:null}];
 const load=async target=>{
   const url=new URL('https://api.gdeltproject.org/api/v2/doc/doc');
   for(const [key,value]of Object.entries({query:target.query,mode:'artlist',format:'json',maxrecords:'20',sort:'datedesc',startdatetime:from.replaceAll('-','')+'000000',enddatetime:to.replaceAll('-','')+'235959'}))url.searchParams.set(key,value);
   const data=await researchJson(url,fetcher);
   const seen=new Set();
   return(data.articles||[]).map(safeArticle).filter(Boolean).filter(article=>{const date=dateOf(article.time);if(!date||date<from||date>to||seen.has(article.url))return false;seen.add(article.url);return true}).slice(0,3).map(article=>({title:article.title,url:article.url,source:article.source,date:dateOf(article.time)}));
 };
 const settled=await Promise.allSettled(targets.map(target=>load(target)));
 return{from,to,provider:'GDELT DOC 2.0',groups:targets.map((target,index)=>({label:target.label,symbol:target.symbol,articles:settled[index].status==='fulfilled'?settled[index].value:[],available:settled[index].status==='fulfilled'})),fetchedAt:new Date().toISOString()};
}
