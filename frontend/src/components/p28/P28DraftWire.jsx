import { useEffect, useMemo, useRef, useState } from "react";
import { selectDraftWireTickerItems } from "../../data/sportsIntelligence/draft/DraftWireEngine.js";
import "../../styles/p28-draft-wire.css";

const FILTERS=["ALL NEWS","NFL","COLLEGE","PROSPECTS","RUMORS","MY TEAMS","SIMULATION","LBHT","ADVERTISEMENT"];
const categoryKey=item=>item?.type==="breaking"?"breaking":item?.advertisement?"advertisement":item?.type==="draft-alert"&&/\btrade\b/i.test(`${item?.headline||""} ${item?.detail||""}`)?"trade-alert":item?.category||"default";
const categoryClass=item=>`is-category-${String(categoryKey(item)).toLowerCase().replace(/[^a-z0-9]+/g,"-")}`;
// V25.6.1 (Gate 7 W1): the ticker moves by a measured pixel offset instead of a CSS percentage animation. On iOS
// Safari the composited translateX(-50%) animation of the very wide doubled track could keep a stale distance after
// the headlines changed, or fail to draw, leaving the ticker blank. Same direction and speed (about
// 10.7 headline characters a second, which is one 12-headline live set per 80 s), same pause on hover, focus and the Pause button, and no motion with reduced motion (CSS scroll fallback).
const TICKER_SECONDS_PER_SET=80;
// The 80 s set was tuned on the live feed: 12 headlines, about 855 characters, so about 10.7 characters a second.
// Timing by characters keeps that same reading speed when the feed's headlines are longer, shorter or fewer.
const TICKER_CHARACTERS_PER_SECOND=855/TICKER_SECONDS_PER_SET;
const secondsForSet=track=>{const chars=(track.textContent||"").replace(/\s+/g," ").trim().length/2;return chars>0?Math.max(20,chars/TICKER_CHARACTERS_PER_SECOND):TICKER_SECONDS_PER_SET;};
function useTickerMotion(trackRef,paused){
  const pausedRef=useRef(paused);
  pausedRef.current=paused;
  useEffect(()=>{
    const track=trackRef.current;
    if(!track||typeof window==="undefined"||typeof window.requestAnimationFrame!=="function")return undefined;
    const reduced=typeof window.matchMedia==="function"?window.matchMedia("(prefers-reduced-motion: reduce)"):null;
    let frame=0,last=null,offset=0,measuredWidth=-1,seconds=TICKER_SECONDS_PER_SET;
    const step=now=>{
      const setWidth=track.scrollWidth/2;
      if(reduced?.matches){if(track.style.transform)track.style.transform="";offset=0;}
      else if(setWidth>0){
        if(setWidth!==measuredWidth){measuredWidth=setWidth;seconds=secondsForSet(track);}
        if(last!==null&&!pausedRef.current&&!document.hidden)offset+=Math.min(now-last,100)/1000*setWidth/seconds;
        offset%=setWidth;
        track.style.transform=`translateX(${-offset.toFixed(2)}px)`;
      }
      last=now;
      frame=window.requestAnimationFrame(step);
    };
    frame=window.requestAnimationFrame(step);
    return()=>window.cancelAnimationFrame(frame);
  },[trackRef]);
}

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
  const trackRef=useRef(null);
  useTickerMotion(trackRef,paused);
  return <>
    <section className="p28-news-wire" data-tour="draft-wire" aria-label="Draft Wire"><strong>DRAFT WIRE</strong><div className={`p28-news-ticker${paused?" is-paused":""}`} onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocusCapture={()=>setPaused(true)} onBlurCapture={()=>setPaused(false)}><div className="p28-news-track" ref={trackRef}>{[...tickerItems,...tickerItems].map((item,index)=><span className={categoryClass(item)} key={`${item.id}-${index}`}><b>{item.advertisement?"ADVERTISEMENT":item.category||statusLabel(item.verificationStatus)}</b>{item.href?<a href={item.href} target="_blank" rel="noreferrer">{item.headline}</a>:item.headline}</span>)}</div></div><div className="p28-news-actions"><button type="button" aria-pressed={paused} onClick={()=>setPaused(value=>!value)}>{paused?"Resume":"Pause"}</button><button type="button" aria-expanded={open} onClick={()=>setOpen(value=>!value)}>{open?"Close":"News center"}</button></div></section>
    {open?<section className="p28-news-center"><header><div><span>LATEST NEWS</span><h2>Draft Wire</h2><p>NFL news, college football, prospect updates, draft activity and LBHT announcements.</p></div><small>{wire?.freshness?.stale?"Last-known-good cache · ":wire?.freshness?.feedStatus==="LIVE"?"Live feed · ":"Retained feed · "}{wire?.freshness?.fetchedAt?new Date(wire.freshness.fetchedAt).toLocaleString():wire?.freshness?.asOf?new Date(wire.freshness.asOf).toLocaleString():"pending"}</small></header><nav aria-label="Draft Wire categories">{FILTERS.map(value=><button key={value} type="button" className={filter===value?"is-active":""} onClick={()=>setFilter(value)}>{value.replace("ALL NEWS","All News").replace("MY TEAMS","My Teams")}</button>)}</nav><div className="p28-news-list">{filtered.map(item=><article key={item.id} className={`is-${item.verificationStatus?.toLowerCase()} ${categoryClass(item)}`}><div className="p28-news-meta"><b>{statusLabel(item.verificationStatus)}</b><span>{item.advertisement?"ADVERTISEMENT":item.category}</span><time dateTime={item.publishedAt}>{item.publishedAt?new Date(item.publishedAt).toLocaleString():"Time unavailable"}</time></div>{item.href?<a href={item.href} target="_blank" rel="noreferrer"><h3>{item.headline}</h3></a>:<h3>{item.headline}</h3>}<p>{item.relevanceSummary||item.detail||""}</p><footer><span>{item.advertisement?(item.sponsorName||"Advertisement"):item.commercial?"LBHT":item.sourceClassification==="DRAFT_INTELLIGENCE_RUNTIME"?"LBHT Mock Draft":item.attribution||item.publisher||"Source unavailable"}</span>{item.sourceClassification==="DRAFT_INTELLIGENCE_RUNTIME"?<strong>Simulated draft event</strong>:(item.href?<a href={item.href} target="_blank" rel="noreferrer">{item.commercial?"Learn more":"Original reporting"}</a>:null)}</footer></article>)}{!filtered.length?<p className="p28-news-empty">No stories in this category right now.</p>:null}</div></section>:null}
  </>;
}
