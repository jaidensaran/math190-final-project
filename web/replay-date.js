export function isReplayDate(value,max=new Date().toISOString().slice(0,10)){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value>max)return false;
  const date=new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
}

export function previousReplaySession(value,dates){
  if(!isReplayDate(value)||!dates.length)return null;
  return dates.findLast(date=>date<=value)??null;
}
