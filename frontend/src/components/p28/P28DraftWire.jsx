import { useMemo, useState } from "react";
import { selectDraftWireTickerItems } from "../../data/sportsIntelligence/draft/DraftWireEngine.js";
import "../../styles/p28-draft-wire.css";

const FILTERS=["ALL NEWS","NFL","COLLEGE","PROSPECTS","RUMORS","MY TEAMS","SIMULATION","LBHT","ADVERTISEMENT"];
const categoryKey=item=>item?.type==="breaking"?"breaking":item?.advertisement?"advertisement":item?.type==="draft-alert"&&/\btrade\b/i.test(`${item?.headline||""} ${item?.detail||""}`)?"trade-alert":item?.category||"default";
const categoryClass=item=>`is-category-${String(categoryKey(item)).toLowerCase().replace(/[^a-z0-9]+/g,"-")}`;
const statusLabel=status=>({OFFICIALLY_CONFIRMED:"Confirmed",CREDIBLY_REPORTED:"Reported",RUMOR:"Rumor",ANALYSIS_OPINION:"Analysis",SIMULATED_DRAFT_EVENT:"Simulation",PROMOTIONAL_CONTENT:"LBHT"}[status]||"Unclassified");

export default function P28DraftWire({ wire, myTeamRefs=[] }) {
  const [open,setOpen]=useState(false);
  const [paused,setPaused]=useState(false);
  const [filter,setFilter]=useState("ALL NEWS");
  const items=wire?.items||[];
  const filtered=useMemo(()=>items.filter(item=>{
    if(filter==="ALL NEWS")return true;
    if(filter==="MY TEAMS")return item.subjectRefs?.some(ref=>myTeamRefs.includes(ref));
    return item.category===filter;
  }),[items,filter,myTeamRefs]);
  const tickerItems=useMemo(()=>selectDraftWireTickerItems(items,12),[items]);
  return <>
    <section className="p28-news-wire" data-tour="draft-wire" aria-label="Draft Wire"><strong>DRAFT WIRE</strong><div className={`p28-news-ticker${paused?" is-paused":""}`} onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocusCapture={()=>setPaused(true)} onBlurCapture={()=>setPaused(false)}><div className="p28-news-track">{[...tickerItems,...tickerItems].map((item,index)=><span className={categoryClass(item)} key={`${item.id}-${index}`}><b>{item.advertisement?"ADVERTISEMENT":item.category||statusLabel(item.verificationStatus)}</b>{item.href?<a href={item.href} target="_blank" rel="noreferrer">{item.headline}</a>:item.headline}</span>)}</div></div><div className="p28-news-actions"><button type="button" aria-pressed={paused} onClick={()=>setPaused(value=>!value)}>{paused?"Resume":"Pause"}</button><button type="button" aria-expanded={open} onClick={()=>setOpen(value=>!value)}>{open?"Close":"News center"}</button></div></section>
    {open?<section className="p28-news-center"><header><div><span>LATEST NEWS</span><h2>Draft Wire</h2><p>NFL news, college football, prospect updates, draft activity and LBHT announcements.</p></div><small>{wire?.freshness?.stale?"Last-known-good cache · ":wire?.freshness?.feedStatus==="LIVE"?"Live feed · ":"Retained feed · "}{wire?.freshness?.fetchedAt?new Date(wire.freshness.fetchedAt).toLocaleString():wire?.freshness?.asOf?new Date(wire.freshness.asOf).toLocaleString():"pending"}</small></header><nav aria-label="Draft Wire categories">{FILTERS.map(value=><button key={value} type="button" className={filter===value?"is-active":""} onClick={()=>setFilter(value)}>{value.replace("ALL NEWS","All News").replace("MY TEAMS","My Teams")}</button>)}</nav><div className="p28-news-list">{filtered.map(item=><article key={item.id} className={`is-${item.verificationStatus?.toLowerCase()} ${categoryClass(item)}`}><div className="p28-news-meta"><b>{statusLabel(item.verificationStatus)}</b><span>{item.advertisement?"ADVERTISEMENT":item.category}</span><time dateTime={item.publishedAt}>{item.publishedAt?new Date(item.publishedAt).toLocaleString():"Time unavailable"}</time></div>{item.href?<a href={item.href} target="_blank" rel="noreferrer"><h3>{item.headline}</h3></a>:<h3>{item.headline}</h3>}<p>{item.relevanceSummary||item.detail||""}</p><footer><span>{item.advertisement?(item.sponsorName||"Advertisement"):item.commercial?"LBHT":item.sourceClassification==="DRAFT_INTELLIGENCE_RUNTIME"?"LBHT Mock Draft":item.attribution||item.publisher||"Source unavailable"}</span>{item.sourceClassification==="DRAFT_INTELLIGENCE_RUNTIME"?<strong>Simulated draft event</strong>:(item.href?<a href={item.href} target="_blank" rel="noreferrer">{item.commercial?"Learn more":"Original reporting"}</a>:null)}</footer></article>)}{!filtered.length?<p className="p28-news-empty">No stories in this category right now.</p>:null}</div></section>:null}
  </>;
}
