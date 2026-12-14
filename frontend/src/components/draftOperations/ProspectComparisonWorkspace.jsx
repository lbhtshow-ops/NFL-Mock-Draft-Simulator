import { useMemo,useState } from "react";
import { resolveSportsProspectIntelligence, resolveSportsTeamIntelligence } from "../../data/sportsIntelligence/SportsIntelligenceEngine.js";
import { resolveUnifiedProspectIntelligence } from "../../data/sportsIntelligence/prospect/UnifiedProspectIntelligenceContract.js";
import { resolveCompositeMarketProfile } from "../../data/footballIntelligence/market/CompositeBigBoard.js";
import { prospectPositionGroup } from "../../engines/draftRuntime/ProspectPositionGroups.js";

const TABS=["Overview","Scouting","Production","Athletic","Team Fit","Draft Value"];
const shown=value=>value===null||value===undefined||value===""?"—":String(value);
const measurement=(presentation,key)=>presentation?.athletics?.measurements?.current?.[key];
const productionItems=presentation=>presentation?.production?.presentation?.headline||[];
const formatNumber=value=>typeof value==="number"&&Number.isFinite(value)?value.toLocaleString("en-US",{maximumFractionDigits:1}):value;
const heightLabel=inches=>typeof inches==="number"&&inches>0?`${Math.floor(inches/12)}′ ${inches%12}″`:null;
// A publisher's projection keeps its attribution wherever it is shown.
const projectedRole=model=>model.presentation?.scouting?.roleFits?.[0]||(model.presentation?.scouting?.projection?.role?`${model.presentation.scouting.projection.role} (${model.presentation.scouting.projection.source})`:null);
// BETA-07D: LBHT evidence evaluation and scheme fit from the canonical contract.
const lbhtOutlook=model=>model.presentation?.lbhtEvaluation?.available?model.presentation.lbhtEvaluation.outlook:null;
const schemeRole=model=>model.presentation?.teamFit?.schemeFit?.role||projectedRole(model);
const bestFits=model=>(model.presentation?.teamFit?.schemeFit?.bestFits||[]).map(fit=>fit.label.charAt(0).toUpperCase()+fit.label.slice(1));
const COMPATIBILITY={GOOD:"Good scheme fit",MIXED:"Fit with reservations",CONCERN:"Scheme concerns",NEUTRAL:"No clear scheme advantage"};
const teamCompatibility=model=>{const team=model.presentation?.teamFit?.schemeFit?.team;return team&&COMPATIBILITY[team.compatibility]?COMPATIBILITY[team.compatibility]:null;};
const roundRange=market=>{const best=Number(market?.marketRange?.best),worst=Number(market?.marketRange?.worst);if(!Number.isFinite(best)||!Number.isFinite(worst))return null;const round=pick=>Math.min(7,Math.max(1,Math.ceil(pick/32)));return round(best)===round(worst)?`Round ${round(best)}`:`Rounds ${round(best)}–${round(worst)}`;};
const words=value=>Array.isArray(value)?value.filter(item=>typeof item==="string").slice(0,3):[];

function ComparisonValue({children}){return <div className="p35-compare-value">{children??"—"}</div>}

export default function ProspectComparisonWorkspace({prospects,candidates=[],teamContext=null,rankOf=null,onReplace,onRemove,onQueue,onDraft,canDraft}){
  const[tab,setTab]=useState("Overview"),[expanded,setExpanded]=useState(false);
  const teamIntelligence=useMemo(()=>teamContext?resolveSportsTeamIntelligence(teamContext):null,[teamContext]);
  const models=useMemo(()=>prospects.map(player=>{const sports=resolveSportsProspectIntelligence(player);const presentation=teamIntelligence?resolveUnifiedProspectIntelligence(player,{sports,teamContext:{...teamIntelligence,name:teamContext?.name||teamIntelligence?.name}}):sports?.presentation;const market=resolveCompositeMarketProfile(player);return {player,presentation,market};}),[prospects,teamIntelligence,teamContext]);
  const rankFor=model=>{const rank=rankOf?rankOf(model.player):(model.player.marketRank||model.player.rank);return rank&&rank!=="—"?`#${rank}`:null;};
  if(!models.length)return <div className="p34-compare-empty"><h2>Prospect Comparison</h2><p>Add prospects from the Big Board to compare their draft standing and scouting side by side.</p></div>;
  // BETA-09B3C: same position group (a guard and a center, or an EDGE and a DE, compare production).
  const samePosition=models.every(model=>prospectPositionGroup(model.player.position)===prospectPositionGroup(models[0].player.position));
  const rows=[];
  if(tab==="Overview")rows.push(["Position",model=>model.player.position],["School",model=>model.player.school||model.player.college],["Height",model=>measurement(model.presentation,"heightInches")?`${Math.floor(measurement(model.presentation,"heightInches")/12)}′ ${measurement(model.presentation,"heightInches")%12}″`:null],["Weight",model=>measurement(model.presentation,"weightPounds")?`${measurement(model.presentation,"weightPounds")} lb`:null]);
  if(tab==="Scouting")rows.push(["Top strengths",model=>words(model.presentation?.scouting?.strengths)],["Main concerns",model=>words(model.presentation?.scouting?.concerns)],["Football IQ",model=>model.presentation?.footballIQ?.summary||words((model.presentation?.footballIQ?.observations||[]).map(item=>item?.assessment))],["Projected role",projectedRole],["LBHT outlook",lbhtOutlook]);
  if(tab==="Production"){
    if(samePosition){const metrics=[...new Set(models.flatMap(model=>productionItems(model.presentation).map(item=>item.metric)))];metrics.forEach(metric=>rows.push([productionItems(models[0].presentation).find(item=>item.metric===metric)?.label||metric,model=>formatNumber(productionItems(model.presentation).find(item=>item.metric===metric)?.value)]));}
    else rows.push(["Position production",model=>productionItems(model.presentation).map(item=>`${item.label}: ${formatNumber(item.value)}`)]);
  }
  if(tab==="Athletic")rows.push(["Height",model=>heightLabel(measurement(model.presentation,"heightInches"))],["Weight",model=>measurement(model.presentation,"weightPounds")?`${measurement(model.presentation,"weightPounds")} lb`:null],["40-yard dash",model=>measurement(model.presentation,"fortySeconds")],["Vertical",model=>measurement(model.presentation,"verticalInches")]);
  if(tab==="Team Fit")rows.push(["Analysis team",model=>model.presentation?.teamFit?.team?.name||teamContext?.name||"No team selected"],["Need alignment",model=>model.presentation?.teamFit?.needAlignment],["Projected role",schemeRole],["Best scheme fits",bestFits],["Scheme fit with team",teamCompatibility],["Roster impact",model=>model.presentation?.teamFit?.rosterImplication]);
  if(tab==="Draft Value")rows.push(["Overall market rank",rankFor],["Projected Round",model=>roundRange(model.market)],["Projected Pick Range",model=>model.market?.marketRange?(model.market.marketRange.best===model.market.marketRange.worst?String(model.market.marketRange.best):`${model.market.marketRange.best}–${model.market.marketRange.worst}`):(model.player.draftRange||null)],["Ranking sources",model=>model.market?.independentGroupCount||null],["Draft considerations",model=>model.presentation?.lbhtEvaluation?.draftConsiderations?.slice(0,2)||null]);
  // A numerical LBHT grade appears only where one is authorized.
  if(tab==="Draft Value"&&models.some(model=>model.presentation?.evaluation?.overallGradeAuthorized))rows.push(["LBHT grade",model=>model.presentation?.evaluation?.overallGradeAuthorized?model.presentation.evaluation.overallGrade:null]);
  const renderValue=value=>Array.isArray(value)?(value.length?<ul>{value.map((item,index)=><li key={`${item}-${index}`}>{item}</li>)}</ul>:"—"):shown(value);
  return <div className={`p34-comparison${expanded?" is-expanded":""}`}><header><div><span>Side-by-side intelligence</span><h2>Prospect Comparison</h2><p>Compare prospects side by side.</p></div><button type="button" onClick={()=>setExpanded(value=>!value)}>{expanded?"Exit full view":"Expand comparison"}</button></header><nav className="p35-compare-tabs" aria-label="Comparison categories">{TABS.map(value=><button type="button" key={value} className={tab===value?"is-active":""} onClick={()=>setTab(value)}>{value}</button>)}</nav>
    <div className="p35-comparison-matrix" style={{"--comparison-count":models.length}}>
      <div className="p35-compare-corner" aria-hidden="true">Attribute</div>{models.map(model=><div className="p34-compare-hero" key={`head-${model.player.id}`}><strong>{model.player.name}</strong><span>{model.player.position} · {model.player.school||model.player.college||"School pending"}</span></div>)}
      {rows.map(([label,getValue])=><div className="p35-compare-row" key={label}><div className="p35-compare-label">{label}</div>{models.map(model=><ComparisonValue key={`${label}-${model.player.id}`}>{renderValue(getValue(model))}</ComparisonValue>)}</div>)}
      <div className="p35-compare-row is-replace"><div className="p35-compare-label">Replace</div>{models.map(model=><label className="p34-compare-replace" key={`replace-${model.player.id}`}><span className="sr-only">Replace {model.player.name}</span><select value="" onChange={event=>{const replacement=candidates.find(item=>String(item.id)===event.target.value);if(replacement)onReplace(model.player,replacement)}}><option value="">Choose prospect</option>{candidates.filter(item=>!prospects.some(selected=>selected.id===item.id)).slice(0,100).map(item=><option key={item.id} value={item.id}>{item.name} · {item.position}</option>)}</select></label>)}</div>
      <div className="p35-compare-row is-actions"><div className="p35-compare-label">Actions</div>{models.map(model=><div className="p34-compare-actions" key={`actions-${model.player.id}`}><button type="button" onClick={()=>onQueue(model.player)}>Queue</button><button type="button" onClick={()=>onRemove?.(model.player)}>Remove</button><button type="button" className="is-draft" disabled={!canDraft} onClick={()=>onDraft(model.player)}>Draft</button></div>)}</div>
    </div>
  </div>;
}
