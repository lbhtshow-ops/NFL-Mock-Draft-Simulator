// BETA-07D: user-facing trade wording. Presentation only; the engine's valuation,
// acceptance decision and safeguards are unchanged.
// Trade value (who benefits) comes from the partner's value edge; the expected response
// (whether the partner accepts) is reported separately.
export function tradeValueVerdict(evaluation,partnerName){
 if(!evaluation)return null;
 // BETA-09B4 (owner preference): an offer the partner would decline reads "Rejected".
 if(evaluation.acceptedByCpu===false)return "Rejected";
 const edge=Number(evaluation?.marketAssessment?.cpuEdgePercent);
 const fallback=Number(evaluation?.userGivesValue)>0&&Number(evaluation?.cpuGivesValue)>0?((Number(evaluation.userGivesValue)-Number(evaluation.cpuGivesValue))/Number(evaluation.cpuGivesValue))*100:NaN;
 const value=Number.isFinite(edge)?edge:fallback;
 if(!Number.isFinite(value))return null;
 if(Math.abs(value)<=2)return "Fair Trade";
 return value>0?`Favorable for ${partnerName||"Trade Partner"}`:"Favorable for You";
}
export function expectedResponse(evaluation,partnerName){
 if(!evaluation)return "Pending";
 return evaluation.acceptedByCpu?`${partnerName||"Partner"} would likely accept`:`${partnerName||"Partner"} would likely decline`;
}
const pct=value=>`${Math.abs(Number(value)).toFixed(1).replace(/\.0$/,"")}%`;
// BETA-07E: team-name-aware wording. NFL club names are plural ("the Commanders are"),
// so engine sentences written about "CPU" are restated with the partner's name.
const teamWords=partnerName=>{
 const name=String(partnerName||"").trim();
 if(!name)return{the:"the trade partner",The:"The trade partner",poss:"the trade partner's",plural:false};
 return{the:`the ${name}`,The:`The ${name}`,poss:`the ${name}${/s$/i.test(name)?"'":"'s"}`,plural:true};
};
const verb=(plural,pluralForm,singularForm)=>plural?pluralForm:singularForm;
const capitalize=text=>`${text.charAt(0).toUpperCase()}${text.slice(1)}`;
export function readableTradeReason(text,partnerName){
 const t=teamWords(partnerName);
 const value=String(text||"").trim();
 let match=value.match(/^Offer (clears|misses) the CPU decision threshold \((-?[\d.]+)% value edge vs\. (-?[\d.]+)% required\)\.$/);
 if(match){
  const [,result,edge,required]=match;
  const gain=Number(edge)>=0?`${verb(t.plural,"gain","gains")} ${pct(edge)} in value`:`${verb(t.plural,"give","gives")} up ${pct(edge)} in value`;
  return result==="clears"
   ?`${t.The} ${gain}, which meets the ${pct(required)} ${t.plural?"they need":"it needs"} to make this move.`
   :`${t.The} ${gain} but ${verb(t.plural,"need","needs")} at least ${pct(required)} to make this move.`;
 }
 match=value.match(/^Offer does not clear strategic capital protection \((-?[\d.]+)% value edge vs\. (-?[\d.]+)% adjusted requirement\)\.$/);
 if(match)return `${t.The} ${verb(t.plural,"need","needs")} more value (at least ${pct(match[2])}) to part with picks ${t.plural?"they consider":"it considers"} important.`;
 if(/cumulative franchise capital protection/i.test(value))return `${t.The} will not give up this much of ${t.plural?"their":"its"} total draft capital.`;
 match=value.match(/^CPU (?:profile )?is (.+)$/);
 if(match)return `${t.The} ${verb(t.plural,"are","is")} ${match[1]}`;
 match=value.match(/^CPU profile supports (.+)$/);
 if(match)return `${capitalize(t.poss)} approach supports ${match[1]}`;
 match=value.match(/^CPU (places|protects) (.+)$/);
 if(match){
  const rest=t.plural?match[2].replace(/\bits\b/g,"their"):match[2];
  return `${t.The} ${t.plural?match[1].replace(/s$/,""):match[1]} ${rest}`;
 }
 return value
  .replace(/\bthe CPU profile\b/gi,`${t.poss} approach`)
  .replace(/\bthe CPU's\b/gi,t.poss)
  .replace(/\bthe CPU compensation\b/gi,`${t.poss} compensation`)
  .replace(/\bthe CPU\b/gi,t.the)
  .replace(/^CPU\b/,t.The)
  .replace(/\bCPU\b/g,t.the);
}
