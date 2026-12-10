const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const nextDate=date=>new Date(Date.parse(date+'T00:00:00Z')+86400000).toISOString().slice(0,10);
const google=(query,from,to)=>'https://www.google.com/search?q='+encodeURIComponent(`${query} after:${from} before:${nextDate(to)}`);

export async function fetchReplayContext(symbols,from,to){
 const query=new URLSearchParams({symbols:symbols.slice(0,2).join(','),from,to});
 const response=await fetch('/api/replay-context?'+query);
 const data=await response.json();if(!response.ok)throw new Error(data.error||'Dated coverage is unavailable.');
 return data;
}

export function replayContextMarkup(data,symbols,from,to){
 const groups=data?.groups||[];
 const articles=groups.flatMap(group=>group.articles.map(article=>({group:group.label,...article})));
 const selected=articles.slice(0,8);
 const fallback=[...symbols.slice(0,2).map(symbol=>({label:`${symbol} coverage in this period`,url:google(`${symbol} stock company news`,from,to)})),{label:'Industry and global coverage',url:google('stock market industry inflation interest rates',from,to)},{label:'SEC company filings',url:'https://www.sec.gov/edgar/search/'},{label:'Yahoo Finance news',url:`https://finance.yahoo.com/quote/${encodeURIComponent(symbols[0])}/news/`}];
 return `<section class="replay-context"><h3>What was reported during this period?</h3><p>These dated headlines may help explain what to investigate. A coincident headline does not prove what caused a price move.</p>${data?selected.length?`<div class="replay-context-list">${selected.map(article=>`<a href="${esc(article.url)}" target="_blank" rel="noopener"><span>${esc(article.group)} · ${esc(article.date)} · ${esc(article.source)}</span><strong>${esc(article.title)}</strong></a>`).join('')}</div>`:'<p>No dated headlines were verified from the connected feed for this window.</p>':'<p>Checking dated coverage…</p>'}<div class="replay-context-links">${fallback.map(link=>`<a href="${esc(link.url)}" target="_blank" rel="noopener">${esc(link.label)} ↗</a>`).join('')}</div><small>Google searches are date-filtered. Yahoo’s news page can include newer stories; check each publication date before using it as historical context.</small></section>`;
}
