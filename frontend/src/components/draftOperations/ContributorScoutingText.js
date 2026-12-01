export function contributorScoutingText(value,depth=0){
  if(value==null||depth>3)return[];
  if(["string","number"].includes(typeof value)){const text=String(value).trim();return text?[text]:[];}
  if(Array.isArray(value))return value.flatMap(item=>contributorScoutingText(item,depth+1));
  if(typeof value==="object")return[value.summary,value.text,value.description,value.observation,value.label].flatMap(item=>contributorScoutingText(item,depth+1));
  return[];
}
