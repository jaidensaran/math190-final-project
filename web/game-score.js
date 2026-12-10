import {quantile} from './model.js';

export function judgeReplay(forecast,result){
 const baselineMedian=quantile(forecast.baselineTerminal,.5);
 const baselineError=Math.abs(baselineMedian-result.actualIndex);
 const errorRate=result.actualIndex>0&&Number.isFinite(result.medianError)?result.medianError/result.actualIndex:Infinity;
 return{won:errorRate<=.05+1e-12,errorRate,baselineError};
}
