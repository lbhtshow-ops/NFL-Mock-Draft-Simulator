import '../../styles/p35-r5-experience.css';
import * as P32React from "react";
import P29WorkspaceErrorBoundary from "./P29WorkspaceErrorBoundary.jsx";
import { resolveSchoolLogo } from "../../data/schools/schoolLogos.js";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { rankGoodFits, nextOpenPick } from "../../engines/TeamGoodFits.js";
import { pickCurrentTeamId } from "../../utils/draftCapitalOrdering.js";
import { resolveDraftWireItems } from "../../data/sportsIntelligence/draft/DraftWireEngine.js";
import { LIVE_WIRE_REFRESH_MS, loadLiveWireFeed } from "../../data/sportsIntelligence/draft/LiveWireFeedAdapter.js";
import { P28_MARKET_BOARD_SOURCES, compareByMarketBoard, marketRankLabel, resolveCompositeMarketProfile } from "../../data/footballIntelligence/market/CompositeBigBoard.js";
import P28DraftWire from "./P28DraftWire.jsx";
import { lbhtApi } from "../../auth/lbhtApi.js";
import { scoutingLinks, useScoutingRoles } from "../scouting/useScoutingRoles.js";
import ProspectComparisonWorkspace from "../draftOperations/ProspectComparisonWorkspace.jsx";
import "../../styles/p28-draft-room-polish.css";
import "../../styles/p28-beta07e.css";
import LBHTGuidedTour, { LBHTTourPrompt } from "../tutorial/LBHTGuidedTour.jsx";
import { useTutorial } from "../tutorial/useTutorial.js";
import { TUTORIAL_IDS } from "../tutorial/tutorialPreferences.js";
import { buildBoardRankMap } from "../../utils/boardRanks.js";
import P28StillOnBoardAlert from "./P28StillOnBoardAlert.jsx";
import P28OnDeckCue from "./P28OnDeckCue.jsx";
import P28TurnVibration from "./P28TurnVibration.jsx";
import { useTradedPickFlash } from "./useTradedPickFlash.js";
import { formatBoardRange } from "../../utils/boardRangeFormat.js";
// V25.5: speed choices come from the shared module so the draft room always matches the home page and the actual delay.
import { STANDARD_SPEED_OPTIONS } from "../../utils/draftSpeed.js";

const TEAM_ACCENTS={Cardinals:"#97233f",Falcons:"#a71930",Ravens:"#6b4c9a",Bills:"#2f78c4",Panthers:"#45a8d8",Bears:"#d96b27",Bengals:"#fb4f14",Browns:"#d56a1f",Cowboys:"#6d91b5",Broncos:"#fb4f14",Lions:"#4ca3dd",Packers:"#2f7353",Texans:"#3f6d8f",Colts:"#4b83b5",Jaguars:"#39a7a9",Chiefs:"#e31837",Raiders:"#a5acaf",Chargers:"#5bb6e5",Rams:"#4178c0",Dolphins:"#33a6a8",Vikings:"#8c63b8",Patriots:"#567da6",Saints:"#d3aa55",Giants:"#3f72b8",Jets:"#398064",Eagles:"#3d7f7b",Steelers:"#f5b544","49ers":"#d86b68",Seahawks:"#4b78a5",Buccaneers:"#d15a55",Titans:"#4e88b8",Commanders:"#c59a45"};
const P28ProspectIntelligenceLoader=lazy(()=>import("./P28ProspectIntelligenceLoader.jsx"));
const P28TeamWarRoomWorkspace=lazy(()=>import("./P28TeamWarRoomWorkspace.jsx"));
const tabs=["intel","compare","war","trade"];
const pickNumber=pick=>pick?.draft_pick?.pick_number;


export default function P28DraftOperationsCenter({apiURL="/api",draft,picks=[],filteredPlayers=[],allPlayers=[],currentPick,currentTeam,userControlledTeams=[],teamDirectory=[],paused,timeLeft,autoPickDelay,soundsMuted=false,soundVolume=.7,draftMode="standard",positionFilter,positionOptions=[],searchQuery,selectedPlayer,isSelecting,onSelectPlayer,onPreviewPlayer,onPositionFilterChange,onSearchChange,onPause,onUndo,onTrade,onRestart,onAutoPickDelayChange,onToggleSound,onSoundVolumeChange,tradeOfferPreference="show",onTradeOfferPreferenceChange,onSimCpuPick,getProspectGrade,getProspectProjection,cpuDecision,broadcastAnnouncement,onDismissBroadcastAnnouncement,decisionTraceCount=0,getTeamDraftCapital,tutorialPause=null,tutorialSuspended=false}) {
  const [activeTab,setActiveTab]=useState("intel");
  const [mobileView,setMobileView]=useState("board");
  const [r6ControlsOpen,setR6ControlsOpen]=useState(false);
  // The R6 experience was previously enabled only in development builds, so
  // production showed an older layout than the one reviewed locally.
  const r6Preview = true;
  const [boardView,setBoardView]=useState("board");
  const [boardPageSize,setBoardPageSize]=useState(25);
  const [boardPage,setBoardPage]=useState(1);
  const [boardSort,setBoardSort]=useState("market");
  const [goodFitsOnly,setGoodFitsOnly]=useState(false);
  const [showUnavailableQueue,setShowUnavailableQueue]=useState(false);
  const [teamId,setTeamId]=useState(null);
  const [queuesByTeam,setQueuesByTeam]=useState(()=>{try{const key=`p28-draft-queue:${draft?.id}`;const stored=JSON.parse(window.localStorage.getItem(key)||window.sessionStorage.getItem(key)||"{}");return Array.isArray(stored)?{__legacy:stored}:stored;}catch{return{};}});
  const [confirmPlayer,setConfirmPlayer]=useState(null);
  const [liveWireFeed,setLiveWireFeed]=useState({items:[],status:"LOADING",fetchedAt:null,stale:false});
  const [publishedPromotions,setPublishedPromotions]=useState([]);
  const [comparison,setComparison]=useState([]);
  const boardScrollRef=useRef(null);
  const workspaceScrollRef=useRef(null);
  const scrollPositionsRef=useRef({intel:0,compare:0,war:0,trade:0,board:0});
  const teams=useMemo(()=>{const map=new Map();teamDirectory.forEach(t=>t?.id&&map.set(t.id,t));picks.forEach(p=>p?.team?.id&&map.set(p.team.id,p.team));return [...map.values()].sort((a,b)=>(a.name||"").localeCompare(b.name||""));},[teamDirectory,picks]);
  const explicitlySelectedTeam=teams.find(item=>String(item.id)===String(teamId))||null;
  // BETA-07E: the War Room is the user's front office. It opens on a user-controlled
  // team (deterministically the first in the draft's configured order) and never
  // follows the draft clock. Drafts without a controlled team fall back to the team
  // on the clock so the workspace still has a subject.
  const myTeams=useMemo(()=>userControlledTeams.map(id=>teams.find(item=>String(item.id)===String(id))).filter(Boolean),[teams,userControlledTeams]);
  const team=explicitlySelectedTeam||myTeams[0]||currentTeam||null;
  const [warRoomView,setWarRoomView]=useState("overview");
  const teamQueue=queuesByTeam[String(team?.id)]||queuesByTeam.__legacy||[];
  const myTeamRefs=useMemo(()=>teams.filter(item=>userControlledTeams.includes(item.id)).map(item=>`nfl-team:${item.abbreviation||item.abbr||item.code||""}`).filter(ref=>!ref.endsWith(":")),[teams,userControlledTeams]);
  useEffect(()=>{const controller=new AbortController();const refresh=()=>loadLiveWireFeed({endpoint:`${apiURL}/live-wire`,signal:controller.signal}).then(setLiveWireFeed).catch(()=>{});refresh();const timer=window.setInterval(refresh,LIVE_WIRE_REFRESH_MS);return()=>{window.clearInterval(timer);controller.abort();};},[apiURL]);
  useEffect(()=>{const controller=new AbortController();lbhtApi.get("/promotions/active",{signal:controller.signal}).then(response=>setPublishedPromotions((response.data||[]).map(row=>({id:`lbht-promotion-${row.id}`,type:row.content_type==="ADVERTISEMENT"?"sponsor":"lbht-promo",headline:row.headline,detail:row.detail,href:row.destination_url||"",category:row.content_type==="ADVERTISEMENT"?"ADVERTISEMENT":"LBHT",verificationStatus:"PROMOTIONAL_CONTENT",publisher:row.content_type==="ADVERTISEMENT"?(row.sponsor_name||"Advertisement"):"LBHT",sponsorName:row.sponsor_name||"",startsAt:row.starts_at,endsAt:row.ends_at,status:row.status,paused:row.paused,advertisementAuthorized:row.content_type==="ADVERTISEMENT"&&row.status==="PUBLISHED",priority:80+Math.max(1,Math.min(100,row.rotation_weight||1)),publishedAt:row.updated_at})))) .catch(()=>{});return()=>controller.abort();},[]);
  const wire=useMemo(()=>resolveDraftWireItems({draft,currentTeam,currentPick,cpuDecision,queueCount:teamQueue.length,myTeamRefs,externalItems:liveWireFeed.items.length?liveWireFeed.items:undefined,feedFreshness:liveWireFeed,commercialItems:publishedPromotions}),[draft,currentTeam,currentPick,cpuDecision,teamQueue.length,myTeamRefs,liveWireFeed,publishedPromotions]);
  const completed=picks.filter(p=>p.player);
  const userTurn=Boolean(currentPick&&userControlledTeams.includes(currentPick.team?.id));
  const canDraft=userTurn&&!isSelecting&&!paused&&Boolean(currentPick);
  const tradedPickIds=useTradedPickFlash(picks,draftMode,userControlledTeams);
  const accent=TEAM_ACCENTS[team?.name]||TEAM_ACCENTS[currentTeam?.name]||"#3d91e8";
  const available=useMemo(()=>[...filteredPlayers].sort(compareByMarketBoard),[filteredPlayers]);
  const overallMarketRanks=useMemo(()=>buildBoardRankMap(allPlayers,picks),[allPlayers,picks]);
  const displayMarketRank=player=>overallMarketRanks.get(String(player.id))??"—";
  // Good fits: the board narrows to the best-fitting available prospects for your team (the team on
  // the clock when it is your pick), ordered by fit at that team's next pick. Filters and search still apply.
  const fitTeam=(userTurn&&(teams.find(item=>String(item.id)===String(currentPick?.team?.id))||currentPick?.team))||team;
  const fitPick=useMemo(()=>fitTeam?nextOpenPick(picks.filter(pick=>String(pickCurrentTeamId(pick))===String(fitTeam.id))):null,[picks,fitTeam]);
  const goodFits=useMemo(()=>goodFitsOnly?rankGoodFits({team:fitTeam,players:available,rankOf:player=>overallMarketRanks.get(String(player.id)),pick:fitPick}):[],[goodFitsOnly,fitTeam,available,overallMarketRanks,fitPick]);
  const fitReasons=useMemo(()=>new Map(goodFits.map(fit=>[String(fit.player.id),fit.reasons[0]])),[goodFits]);
  const boardCount=goodFitsOnly?goodFits.length:available.length;
  const boardPageCount=Math.max(1,Math.ceil(boardCount/boardPageSize));
  const effectiveBoardPage=Math.min(boardPage,boardPageCount);
  const boardStart=(effectiveBoardPage-1)*boardPageSize;
  const sortedBoardPlayers=useMemo(()=>{
    if(goodFitsOnly)return goodFits.map(fit=>fit.player);
    const result=[...available];
    const rank=player=>overallMarketRanks.get(String(player.id))??Number.MAX_SAFE_INTEGER;
    const profile=player=>resolveCompositeMarketProfile(player);
    const sources=player=>Number(profile(player).independentGroupCount)||0;
    const spread=player=>{
      const range=profile(player).marketRange;
      return range&&Number.isFinite(Number(range.best))&&Number.isFinite(Number(range.worst))
        ? Number(range.worst)-Number(range.best)
        : Number.MAX_SAFE_INTEGER;
    };
    result.sort((a,b)=>{
      let order=0;
      switch(boardSort){
        case "name":
          order=String(a.name||"").localeCompare(String(b.name||""));
          break;
        case "school":
          order=String(a.school||a.college||"").localeCompare(String(b.school||b.college||""));
          break;
        case "sources":
          order=sources(b)-sources(a);
          break;
        case "range":
          order=spread(a)-spread(b);
          break;
        case "market-desc":
          order=rank(b)-rank(a);
          break;
        default:
          order=rank(a)-rank(b);
      }
      return order||rank(a)-rank(b);
    });
    return result;
  },[available,overallMarketRanks,boardSort,goodFitsOnly,goodFits]);
  const visibleBoardPlayers=sortedBoardPlayers.slice(boardStart,boardStart+boardPageSize);
  useEffect(()=>setBoardPage(1),[searchQuery,positionFilter?.value,boardPageSize,boardSort,goodFitsOnly]);
  // Page changes return to the top of the prospect list (the list scroller on desktop,
  // the page itself on phones, below the sticky selection bar).
  const boardPageScrollRef=useRef(false);
  const goToBoardPage=page=>{
    boardPageScrollRef.current=true;
    scrollPositionsRef.current.board=0;
    setBoardPage(Math.max(1,Math.min(page,boardPageCount)));
  };
  useEffect(()=>{
    if(!boardPageScrollRef.current)return;
    boardPageScrollRef.current=false;
    const list=boardScrollRef.current;
    if(!list)return;
    list.scrollTop=0;
    const deck=list.closest(".p28-doc")?.querySelector(".p28-command-deck");
    const sticky=deck&&window.getComputedStyle(deck).position==="sticky"?deck.getBoundingClientRect().bottom:0;
    const top=list.getBoundingClientRect().top;
    if(top<sticky||top>window.innerHeight)window.scrollBy({top:top-sticky-8,behavior:"auto"});
  },[effectiveBoardPage]);
  useEffect(()=>setBoardPage(page=>Math.min(page,boardPageCount)),[boardPageCount]);
  useEffect(()=>{const node=workspaceScrollRef.current;if(node)node.scrollTop=scrollPositionsRef.current[activeTab]||0;},[activeTab]);
  useEffect(()=>{const node=boardScrollRef.current;if(node)node.scrollTop=scrollPositionsRef.current.board||0;},[boardView]);
  const teamPicks=getTeamDraftCapital?.(team)||picks.filter(p=>p.team?.id===team?.id);
  useEffect(()=>{if(!draft?.id)return;const key=`p28-draft-queue:${draft.id}`;window.localStorage.setItem(key,JSON.stringify(queuesByTeam));window.sessionStorage.removeItem(key);},[draft?.id,queuesByTeam]);
  const inspect=player=>{onPreviewPlayer(player);setActiveTab("intel");setMobileView("intel");};
  const updateTeamQueue=updater=>{if(!team?.id)return;setQueuesByTeam(current=>{const key=String(team.id);const existing=current[key]||current.__legacy||[];const next={...current,[key]:updater(existing)};delete next.__legacy;return next;});};
  const toggleQueue=player=>updateTeamQueue(list=>list.includes(player.id)?list.filter(id=>id!==player.id):[...list,player.id]);
  const toggleComparison=player=>setComparison(previous=>previous.some(item=>item.id===player.id)?previous.filter(item=>item.id!==player.id):previous.length<(window.matchMedia?.("(max-width: 760px)").matches?2:3)?[...previous,player]:[...previous.slice(1),player]);
  const moveQueued=(playerId,direction)=>updateTeamQueue(list=>{const index=list.indexOf(playerId);const target=index+direction;if(index<0||target<0||target>=list.length)return list;const next=[...list];[next[index],next[target]]=[next[target],next[index]];return next;});
  const moveQueuedTo=(playerId,targetId)=>updateTeamQueue(list=>{const from=list.indexOf(playerId),target=list.indexOf(targetId);if(from<0||target<0||from===target)return list;const next=[...list];next.splice(target,0,next.splice(from,1)[0]);return next;});
  const choose=player=>{if(canDraft)setConfirmPlayer(player);};
  const projection=player=>getProspectProjection?.(player)||"Not established";
  const grade=player=>{const value=getProspectGrade?.(player);return value===null||value===undefined||value===""?"—":value;};
  const knownPlayers=useMemo(()=>{const map=new Map();allPlayers.forEach(player=>map.set(player.id,player));picks.forEach(pick=>pick.player?.id&&map.set(pick.player.id,pick.player));return map;},[allPlayers,picks]);
  const queuedPlayers=teamQueue.map(id=>knownPlayers.get(id)).filter(Boolean);
  // ---------- BETA-07E: Draft Room guided tour ----------
  // The tour only switches visible panels. BETA-08: the pause is held before the
  // welcome prompt appears and for every step (Draft.jsx pause holds); it resumes
  // only if the draft was running and no other hold remains; a draft that was
  // already paused stays paused.
  const draftRoomTour=useTutorial(TUTORIAL_IDS.DRAFT_ROOM);
  // BETA-09A: role-aware scouting entry points; they open in a new tab so the draft is never left mid-run.
  const scoutingNav=scoutingLinks(useScoutingRoles());
  const [tourPhase,setTourPhase]=useState(null);
  const tourHoldRef=useRef(null);
  const tourReturnRef=useRef(null);
  const tourPromptedRef=useRef(false);
  const draftActive=Boolean(currentPick)&&completed.length<picks.length;
  const holdDraftForTour=()=>{
    if(tourHoldRef.current)return true;
    if(!draftActive)return true;
    const hold=tutorialPause?.acquire?.()||{status:"unavailable"};
    if(hold.status==="unavailable")return false;
    tourHoldRef.current=hold;
    return true;
  };
  const releaseDraftFromTour=()=>{const hold=tourHoldRef.current;tourHoldRef.current=null;if(hold)tutorialPause?.release?.(hold);};
  useEffect(()=>{
    if(tourPromptedRef.current||tourPhase||draftRoomTour.status!==null||tutorialSuspended||!draftActive)return;
    if(!holdDraftForTour())return; // no safe pause yet: offer the tour later
    tourPromptedRef.current=true;
    setTourPhase("prompt");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[draftRoomTour.status,tutorialSuspended,draftActive,tourPhase]);
  const startDraftRoomTour=()=>{
    if(!draftRoomTour.available)return; // BETA-08: signed-in members only
    if(!holdDraftForTour())return;
    tourReturnRef.current={activeTab,mobileView,boardView};
    setR6ControlsOpen(false);
    setTourPhase("tour");
  };
  const endDraftRoomTour=result=>{
    const previous=tourReturnRef.current;
    tourReturnRef.current=null;
    if(previous){setActiveTab(previous.activeTab);setMobileView(previous.mobileView);setBoardView(previous.boardView);}
    setTourPhase(null);
    if(result==="completed")draftRoomTour.markCompleted();else draftRoomTour.markSkipped();
    releaseDraftFromTour();
  };
  const isPhone=()=>{try{return window.matchMedia("(max-width: 760px)").matches;}catch{return false;}};
  const draftRoomTourSteps=[
    {id:"selection",target:"current-selection",title:"Current Selection and Simulation Controls",body:["Follow the current pick and manage your draft using Simulation Controls: pause or resume, undo a pick, open trades, restart, and adjust speed and sound.",draftMode==="broadcast"?"In Broadcast mode the clock counts down for the team on the clock. If it reaches zero, a pick is made automatically. The clock stops while the draft is paused.":null],prepare:()=>{setMobileView("board");}},
    {id:"board",target:"big-board",title:"Big Board",body:"Browse available prospects, search by name or college, and filter by position to find your next pick.",prepare:()=>{setBoardView("board");setMobileView("board");}},
    {id:"intel",target:["workspace"],title:"Prospect Intelligence",body:["Explore scouting reports, production, athletic information, Football IQ and how prospects fit your team.","Select a prospect on the Big Board to open their report. Coverage varies, so some prospects have more detail than others."],prepare:()=>{setActiveTab("intel");setMobileView("intel");}},
    {id:"compare",target:"board-views",title:"Compare and Draft Queue",body:["Compare prospects side by side or add players to your draft queue to keep track of your targets.",isPhone()?"Use Queue on any prospect. Prospect comparison is under More.":"Use Compare and Queue on any prospect row, then open Draft Queue here."],prepare:()=>{setBoardView("board");setMobileView("board");}},
    {id:"war",target:["my-team","war-room","workspace"],accent:"#ac8ae2",title:"Team War Room",body:"Review your team's needs, draft capital, drafted players and organizational strategy. Select My Team to return to your franchise.",prepare:()=>{setActiveTab("war");setMobileView("war");}},
    {id:"trade",target:["trade-center","workspace"],title:"Trade Center",body:"Review incoming offers, propose trades and evaluate the value of each deal before accepting.",prepare:()=>{setActiveTab("trade");setMobileView("trade");}},
    {id:"more",target:()=>isPhone()?["mobile-more"]:["draft-wire","help-menu"],title:"Draft Wire and More",body:["Follow draft news and announcements in the Draft Wire, and review every pick on the draft timeline.",isPhone()?"More holds prospect comparison, your draft queue, simulation settings and Help & Tutorial.":"Select Help & Tutorial at the top of the Draft Room to replay this tour at any time."],prepare:()=>{setMobileView("board");}},
  ];
  const availableQueued=queuedPlayers.filter(player=>!picks.some(pick=>pick.player?.id===player.id));
  const draftedQueued=queuedPlayers.filter(player=>picks.some(pick=>pick.player?.id===player.id));
  // Owner request 2026-12-18: the team's drafted players one tap from the board, beside the Draft Queue.
  const teamDrafted=teamPicks.filter(pick=>pick?.player).sort((a,b)=>Number(a.draft_pick?.pick_number)-Number(b.draft_pick?.pick_number));
  return <main className={`p28-doc${r6Preview ? " p35-r5" : ""}`} style={{"--team-accent":accent,"--clock-team":TEAM_ACCENTS[currentTeam?.name]||"#3d91e8"}} data-clock-team={currentTeam?.name||""}>
    {broadcastAnnouncement?<section className={`p28-broadcast-announcement is-${broadcastAnnouncement.type.toLowerCase()}`} style={{"--pick-team":TEAM_ACCENTS[broadcastAnnouncement.team?.name]||"#3d91e8"}} data-pick-team={broadcastAnnouncement.team?.name||""} role="status" aria-live="assertive"><button type="button" onClick={onDismissBroadcastAnnouncement} aria-label="Dismiss announcement">×</button>{broadcastAnnouncement.type==="TRADE_COMPLETED"?<><span>TRADE COMPLETE</span><h2>{broadcastAnnouncement.teams?.map(item=>item?.name).filter(Boolean).join(" ↔ ")}</h2><p>{broadcastAnnouncement.assets?.map(asset=>{
  const round=asset.round??"TBD";
  const position=asset.pickNumber==null?"Position TBD":`Pick ${asset.pickNumber}`;
  return `Round ${round} - ${position}`;
}).join(" · ")}</p></>:<><span>THE PICK IS IN</span><h2>{broadcastAnnouncement.team?.name} select {broadcastAnnouncement.player?.name}</h2><p>Round {broadcastAnnouncement.round} · Pick {broadcastAnnouncement.pickNumber} · {broadcastAnnouncement.player?.position} · {broadcastAnnouncement.player?.school||broadcastAnnouncement.player?.college||"College pending"}</p>{broadcastAnnouncement.evaluation?.grade||broadcastAnnouncement.analysis?<small>{broadcastAnnouncement.evaluation?.grade?`LBHT evaluation ${broadcastAnnouncement.evaluation.grade}`:broadcastAnnouncement.analysis}</small>:null}</>}</section>:null}
    <P28StillOnBoardAlert draftId={draft?.id} players={allPlayers} picks={picks} rankMap={overallMarketRanks} currentPick={currentPick} enabled={draftMode==="broadcast"||userTurn} muted={soundsMuted} volume={soundVolume} />
    <P28OnDeckCue picks={picks} currentPick={currentPick} userControlledTeams={userControlledTeams} countdown={draftMode!=="express"} />
    <P28TurnVibration pickId={currentPick?.id} userTurn={userTurn} muted={soundsMuted} />
    <header className="p28-doc-nav"><div><span>LBHT</span><strong>Draft Operations Center</strong></div>{draftRoomTour.available?<button type="button" className="lbht-help-button p28-doc-help" data-tour="help-menu" onClick={startDraftRoomTour}>Help &amp; Tutorial</button>:null}{scoutingNav.map(item=><a key={item.to} className="lbht-help-button p28-doc-help lbht-scouting-link" href={item.to} target="_blank" rel="noopener">{item.label}</a>)}<div><b>{draft?.name||"2027 Mock Draft"}</b><span>{completed.length} / {picks.length} picks · {decisionTraceCount} decision traces</span></div></header>
    <P28DraftWire wire={wire} myTeamRefs={myTeamRefs} />
    <section data-tour="current-selection" className={`p28-command-deck${r6Preview&&r6ControlsOpen?" r6-controls-open":""}`}>
      <div className="p28-current-team"><span>CURRENT SELECTION</span><strong>{r6Preview&&currentTeam?.name?<img className="r6-team-logo" src={`/logos/nfl/${String(currentTeam.name).toLowerCase().replaceAll(" ","_")}.png`} alt="" onError={event=>{event.currentTarget.hidden=true;}}/>:null}{currentTeam?.name||"Draft pending"}</strong><p>Round {currentPick?.draft_pick?.round||"—"} · Pick {pickNumber(currentPick)||"—"} · {userTurn?"Your front office":"CPU front office"}</p></div>
      {draftMode==="broadcast"?<div className={`p28-draft-clock ${paused?"is-paused":""}${!paused&&typeof timeLeft==="number"&&timeLeft<=30?" is-late":""}${!paused&&typeof timeLeft==="number"&&timeLeft<=10?" is-final":""}`}><span>{paused?"CLOCK PAUSED":"ON THE CLOCK"}</span><strong>{typeof timeLeft==="number"?`${Math.floor(Math.max(0,timeLeft)/60)}:${String(Math.max(0,timeLeft)%60).padStart(2,"0")}`:"--:--"}</strong><small>{currentTeam?.name||"Awaiting draft"}</small></div>:<div className="p28-draft-status"><span>{draftMode.toUpperCase()} MODE</span><strong>{paused?"Simulation paused":"No countdown clock"}</strong><small>{currentTeam?.name||"Awaiting draft"}</small></div>}
      {r6Preview?<button type="button" className="r6-controls-toggle" data-tour="sim-controls" aria-expanded={r6ControlsOpen} onClick={()=>setR6ControlsOpen(value=>!value)}><svg className="r6-controls-toggle__icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none"/><circle cx="15" cy="6" r="2" stroke="currentColor" strokeWidth="2" fill="none"/><circle cx="9" cy="12" r="2" stroke="currentColor" strokeWidth="2" fill="none"/><circle cx="17" cy="18" r="2" stroke="currentColor" strokeWidth="2" fill="none"/></svg><span>{r6ControlsOpen?"Hide controls":"Simulation Controls"}</span></button>:null}
      <div className="p28-sim-controls"><button type="button" onClick={onPause}>{paused?"Resume":"Pause"}</button><button type="button" onClick={onUndo} disabled={!completed.length}>Undo</button><button type="button" onClick={onTrade}>Trade</button><button type="button" onClick={onRestart}>Restart</button>{!userTurn&&currentPick?<button type="button" className="is-primary" disabled={paused||isSelecting} onClick={onSimCpuPick}>{draftMode==="broadcast"?"Skip CPU Pick":"Advance CPU"}</button>:null}{draftMode==="express"?null:<select aria-label={draftMode==="broadcast"?"Broadcast CPU pacing":"Simulation speed"} value={autoPickDelay} onChange={event=>onAutoPickDelayChange(Number(event.target.value))}>{draftMode==="broadcast"?<><option value={8000}>Real time</option><option value={4000}>2× playback</option><option value={2000}>4× playback</option></>:<>{STANDARD_SPEED_OPTIONS.map(option=><option key={option.id} value={option.delay}>{option.label}</option>)}</>}</select>}<button type="button" onClick={onToggleSound}>{soundsMuted?"Unmute":"Mute"}</button><label className="p28-volume"><span>Volume</span><input type="range" min="0" max="1" step="0.05" value={soundVolume} onChange={event=>onSoundVolumeChange?.(Number(event.target.value))} aria-label="Broadcast sound volume" /></label>{onTradeOfferPreferenceChange?<select className="p28-offer-preference" aria-label="Incoming trade offers" title="Incoming trade offers" value={tradeOfferPreference} onChange={event=>onTradeOfferPreferenceChange(event.target.value)}><option value="show">Offers: Show</option><option value="silent">Offers: Silent</option><option value="disabled">Offers: Off</option></select>:null}</div>
    </section>
    <P32DraftTimeline
      picks={picks}
      currentPick={currentPick}
      userControlledTeams={userControlledTeams}
      getPickNumber={pickNumber}
      tradedPickIds={tradedPickIds}
      onTeamSelect={id=>{
        setTeamId(id);
        setActiveTab("war");
        setMobileView("war");
      }}
    />

    <section className="p28-operations-grid">
      <section data-tour="big-board" className={`p28-board-pane ${mobileView!=="board"?"is-mobile-hidden":""}`}>
        <header><div><span>{boardView==="board"?"NFL DRAFT BIG BOARD":boardView==="drafted"?"DRAFTED PLAYERS":"DRAFT QUEUE"}</span><h1>{boardView==="board"?"Available prospects":boardView==="drafted"?`${team?.name||"Team"} Drafted Players`:`${team?.name||"Team"} Draft Queue`}</h1><small>{boardView==="board"?`${P28_MARKET_BOARD_SOURCES.length} ranked inputs · newest ${new Date(Math.max(...P28_MARKET_BOARD_SOURCES.map(source=>new Date(source.publishedAt).getTime()))).toLocaleDateString()}`:boardView==="drafted"?"Your selections so far, in draft order.":"Drag prospects to reorder your queue."}</small></div><strong>{boardView==="board"?available.length:boardView==="drafted"?teamDrafted.length:teamQueue.length}</strong></header>
        <nav className="p28-board-tabs" data-tour="board-views" aria-label="Prospect board views"><button type="button" className={boardView==="board"?"is-active":""} onClick={()=>setBoardView("board")}>Big Board</button><button type="button" className={boardView==="queue"?"is-active":""} onClick={()=>setBoardView("queue")}>Draft Queue <b>{teamQueue.length}</b></button><button type="button" className={boardView==="drafted"?"is-active":""} onClick={()=>setBoardView("drafted")}>Drafted <b>{teamDrafted.length}</b></button></nav>
        {boardView==="board"?<><div className="p28-board-tools"><input aria-label="Search prospects" value={searchQuery||""} placeholder="Search name or college" onChange={e=>onSearchChange(e.target.value)}/><select aria-label="Filter position" value={positionFilter?.value||"ALL"} onChange={e=>onPositionFilterChange(positionOptions.find(option=>option.value===e.target.value))}>{positionOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select><div className="p29-board-sort">
  
  <select id="p29-board-sort-select" aria-label="Sort prospects" value={boardSort} onChange={event=>setBoardSort(event.target.value)}>
    <option value="market">Overall rank</option>
    <option value="market-desc">Rank descending</option>
    <option value="name">Prospect name</option>
    <option value="school">College</option>
    
    <option value="range">Closest ranking consensus</option>
  </select>
</div><button type="button" className={`p28-good-fits-toggle${goodFitsOnly?" is-active":""}`} aria-pressed={goodFitsOnly} title={fitTeam?`Show the best-fitting available prospects for the ${fitTeam.name}${fitPick?.draft_pick?.pick_number?` at pick ${fitPick.draft_pick.pick_number}`:""}`:"Choose a team to see good fits"} disabled={!fitTeam} onClick={()=>setGoodFitsOnly(value=>!value)}><span className="p28-good-fits-icon" aria-hidden="true">★</span><span className="p28-good-fits-label"><strong>Good fits</strong>{fitTeam?<small>Prospects who fit the {fitTeam.name}' needs</small>:<small>Choose a team to see good fits</small>}</span><span className="p28-good-fits-state" aria-hidden="true">{goodFitsOnly?"On":"Off"}</span></button></div>
<div ref={boardScrollRef} className="p28-board-list" tabIndex={0} onScroll={event=>{scrollPositionsRef.current.board=event.currentTarget.scrollTop;}}>
  <div className="p28-board-head">
    <span>RK</span>
    <span>PROSPECT</span>
    
    <span>RANGE</span>
    <span>ACTION</span>
  </div>{visibleBoardPlayers.map(player=>{const market=resolveCompositeMarketProfile(player);const range=market.marketRange?formatBoardRange(market.marketRange.best,market.marketRange.worst):projection(player);const sourceLabel=market.status==="CORROBORATED_MARKET_COMPOSITE"?`${market.independentGroupCount} sources`:market.status==="SINGLE_SOURCE_MARKET_SIGNAL"?"1 source":"legacy fallback";return <article key={player.id} className={selectedPlayer?.id===player.id?"is-selected":""} onClick={()=>inspect(player)} title={`View ${player.name} scouting report`}><span className="p28-rank">{displayMarketRank(player)}</span><span className="p28-prospect-id">
  <i>{player.position}</i>
  <span className="p29-school-logo-slot" aria-hidden="true">
    {resolveSchoolLogo(player.school||player.college)
      ? <img className="p29-board-school-logo" src={resolveSchoolLogo(player.school||player.college)} alt="" loading="lazy" onError={event=>{event.currentTarget.hidden=true;}}/>
      : <span className="p29-school-logo-fallback">{String(player.school||player.college||"?").slice(0,2).toUpperCase()}</span>}
  </span>
  <span className="p29-prospect-name"><strong>{player.name}</strong><small>{player.school||player.college||"School unavailable"}</small>{goodFitsOnly&&fitReasons.get(String(player.id))?<em className="p28-fit-reason">{fitReasons.get(String(player.id))}</em>:null}</span></span><span className="p28-range">{range}</span><span className="p28-row-actions"><button type="button" aria-pressed={comparison.some(item=>item.id===player.id)} onClick={e=>{e.stopPropagation();toggleComparison(player);}}>{comparison.some(item=>item.id===player.id)?"Compare ✓":"Compare"}</button><button type="button" aria-label={`${teamQueue.includes(player.id)?"Remove":"Add"} ${player.name} ${teamQueue.includes(player.id)?"from":"to"} queue`} onClick={e=>{e.stopPropagation();toggleQueue(player);}}>{teamQueue.includes(player.id)?"Queued":"Queue"}</button><button type="button" className="is-draft" disabled={!canDraft} onClick={e=>{e.stopPropagation();choose(player);}}>Draft</button></span></article>;})}</div>
        {/* BETA-07E: own pager class (the shared row-action class hid Previous on phones). */}
        <nav className="p28-board-pager" aria-label="Big Board pages">
          <div className="p28-board-pager__summary">
            <small>{boardCount?`${boardStart+1}–${Math.min(boardStart+boardPageSize,boardCount)} of ${boardCount}${goodFitsOnly?" good fits":""}`:"No matching prospects"}</small>
            <label>
              <span>Per page</span>
              <select aria-label="Prospects per page" value={boardPageSize} onChange={event=>setBoardPageSize(Number(event.target.value))}>
                {[25,50,100].map(size=><option key={size} value={size}>{size}</option>)}
              </select>
            </label>
          </div>
          <div className="p28-board-pager__controls">
            <button type="button" disabled={effectiveBoardPage<=1} onClick={()=>goToBoardPage(effectiveBoardPage-1)} aria-label="Previous prospect page">Prev</button>
            <span aria-live="polite">Page {effectiveBoardPage} of {boardPageCount}</span>
            <button type="button" disabled={effectiveBoardPage>=boardPageCount} onClick={()=>goToBoardPage(effectiveBoardPage+1)} aria-label="Next prospect page">Next</button>
          </div>
        </nav>
        </>:boardView==="drafted"?<div className="p28-queue-workspace p28-drafted-workspace"><div className="p28-queue-list">{teamDrafted.map(pick=>{const player=pick.player;return <article className="p28-queue-entry p28-drafted-entry" key={pick.id}><span className="p28-queue-priority">{pick.draft_pick?.pick_number}</span><span className="p28-prospect-id">
  <i>{player.position}</i>
  <span className="p29-school-logo-slot" aria-hidden="true">
    {resolveSchoolLogo(player.school||player.college)
      ? <img className="p29-board-school-logo" src={resolveSchoolLogo(player.school||player.college)} alt="" loading="lazy" onError={event=>{event.currentTarget.hidden=true;}}/>
      : <span className="p29-school-logo-fallback">{String(player.school||player.college||"?").slice(0,2).toUpperCase()}</span>}
  </span>
  <span className="p29-prospect-name"><strong>{player.name}</strong><small>{player.school||player.college||"School unavailable"}</small></span></span><span className="p28-queue-status">Round {pick.draft_pick?.round} · Pick {pick.draft_pick?.pick_number}</span><span className="p28-row-actions"><button type="button" onClick={()=>inspect(player)}>Scout</button></span></article>;})}{!teamDrafted.length?<p className="p28-queue-empty">{team?.name||"This team"} has not made a selection yet.</p>:null}</div></div>:<div className="p28-queue-workspace"><div className="p28-queue-toolbar"><span>{availableQueued.length} available · {draftedQueued.length} drafted</span><button type="button" disabled={!teamQueue.length} onClick={()=>updateTeamQueue(()=>[])}>Clear queue</button></div><div className="p28-queue-list">{availableQueued.map((player,index)=>{const market=resolveCompositeMarketProfile(player);return <article className="p28-queue-entry" key={player.id} draggable onDragStart={event=>event.dataTransfer.setData("text/p28-queue-player",String(player.id))} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();moveQueuedTo(Number(event.dataTransfer.getData("text/p28-queue-player"))||event.dataTransfer.getData("text/p28-queue-player"),player.id);}}><span className="p28-queue-priority">{index+1}</span><span className="p28-prospect-id">
  <i>{player.position}</i>
  <span className="p29-school-logo-slot" aria-hidden="true">
    {resolveSchoolLogo(player.school||player.college)
      ? <img className="p29-board-school-logo" src={resolveSchoolLogo(player.school||player.college)} alt="" loading="lazy" onError={event=>{event.currentTarget.hidden=true;}}/>
      : <span className="p29-school-logo-fallback">{String(player.school||player.college||"?").slice(0,2).toUpperCase()}</span>}
  </span>
  <span className="p29-prospect-name"><strong>{player.name}</strong><small>{player.school||player.college||"School unavailable"} · Overall #{displayMarketRank(player)}</small></span></span><span className="p28-queue-status">Available</span><span className="p28-queue-reorder"><button type="button" disabled={index===0} onClick={()=>moveQueued(player.id,-1)} aria-label={`Move ${player.name} up`}>Up</button><button type="button" disabled={index===availableQueued.length-1} onClick={()=>moveQueued(player.id,1)} aria-label={`Move ${player.name} down`}>Down</button></span><span className="p28-row-actions"><button type="button" onClick={()=>inspect(player)}>Scout</button><button type="button" className="is-draft" disabled={!canDraft} onClick={()=>choose(player)}>Draft</button><button type="button" onClick={()=>toggleQueue(player)}>Remove</button></span></article>;})}{!availableQueued.length?<p className="p28-queue-empty">No available prospects are queued for this team.</p>:null}</div>{draftedQueued.length?<section className="p28-queue-unavailable"><button type="button" aria-expanded={showUnavailableQueue} onClick={()=>setShowUnavailableQueue(value=>!value)}>Drafted prospects ({draftedQueued.length})</button>{showUnavailableQueue?<div>{draftedQueued.map(player=><article key={player.id}><span>{player.position}</span><strong>{player.name}</strong><small>{player.school||player.college||"School unavailable"} · Drafted</small><button type="button" onClick={()=>toggleQueue(player)}>Remove</button></article>)}</div>:null}</section>:null}</div>}
      </section>

      <section data-tour="workspace" className={`p28-workspace-pane ${(mobileView==="board"||(r6Preview&&mobileView==="more"))?"is-mobile-hidden":""}`}>
        <nav>{tabs.map(tab=><button key={tab} type="button" className={activeTab===tab?"is-active":""} onClick={()=>{if(workspaceScrollRef.current)scrollPositionsRef.current[activeTab]=workspaceScrollRef.current.scrollTop;setActiveTab(tab);setMobileView(tab);}}>{tab==="intel"?"Prospect Intelligence":tab==="compare"?`Compare (${comparison.length})`:tab==="war"?"Team War Room":"Trade Center"}</button>)}</nav>
        <div ref={workspaceScrollRef} className="p28-workspace-content" tabIndex={0} onScroll={event=>{scrollPositionsRef.current[activeTab]=event.currentTarget.scrollTop;}}>
          {activeTab==="intel"?(selectedPlayer?<Suspense fallback={<div className="p28-empty-state" role="status"><span>PROSPECT INTELLIGENCE</span><h2>Loading scouting report…</h2></div>}><P29WorkspaceErrorBoundary workspace="Prospect Intelligence" key={`prospect:${selectedPlayer?.id || ""}`}><P28ProspectIntelligenceLoader marketRank={displayMarketRank(selectedPlayer)} marketProfile={resolveCompositeMarketProfile(selectedPlayer)} player={selectedPlayer} team={team} currentPick={currentPick} queued={teamQueue.includes(selectedPlayer.id)} onToggleQueue={()=>toggleQueue(selectedPlayer)} onClose={()=>{setMobileView("board");}} hasPrevious={sortedBoardPlayers.findIndex(player=>player.id===selectedPlayer.id)>0} hasNext={sortedBoardPlayers.findIndex(player=>player.id===selectedPlayer.id)<sortedBoardPlayers.length-1} onPrevious={()=>onPreviewPlayer(sortedBoardPlayers[sortedBoardPlayers.findIndex(player=>player.id===selectedPlayer.id)-1])} onNext={()=>onPreviewPlayer(sortedBoardPlayers[sortedBoardPlayers.findIndex(player=>player.id===selectedPlayer.id)+1])}/></P29WorkspaceErrorBoundary></Suspense>:<div className="p28-empty-state"><span>PROSPECT INTELLIGENCE</span><h2>Select a prospect from the board.</h2><p>Explore scouting reports, player strengths and team fit.</p></div>):null}
          {activeTab==="compare"?<ProspectComparisonWorkspace prospects={comparison} candidates={sortedBoardPlayers} teamContext={team} rankOf={displayMarketRank} onReplace={(current,replacement)=>setComparison(previous=>previous.map(item=>item.id===current.id?replacement:item))} onRemove={toggleComparison} onQueue={toggleQueue} onDraft={choose} canDraft={canDraft}/>:null}
          {activeTab==="war"?<Suspense fallback={<div className="p28-empty-state" role="status"><span>TEAM WAR ROOM</span><h2>Loading team information…</h2></div>}><P29WorkspaceErrorBoundary workspace="Team War Room" key={`war:${team?.id || ""}`}><P28TeamWarRoomWorkspace team={team} teams={teams} onTeamChange={setTeamId} myTeams={myTeams} onMyTeam={id=>setTeamId(id)} view={warRoomView} onViewChange={setWarRoomView} teamPicks={Array.isArray(teamPicks)?teamPicks:[]} allPicks={picks} queuedPlayers={queuedPlayers} /></P29WorkspaceErrorBoundary></Suspense>:null}
          {activeTab==="trade"?<div className="p28-trade-panel" data-tour="trade-center"><span>TRADE CENTER</span><h2>Build a move without losing the board.</h2><p>Keep the Big Board in view while you build and send trade offers.</p><button type="button" className="p28-button p28-button--gold" onClick={onTrade}>Open trade negotiation</button><div><strong>Current pick</strong><span>{currentTeam?.name||"Pending"} · {pickNumber(currentPick)||"—"}</span></div><div><strong>Queued prospects</strong><span>{teamQueue.length}</span></div></div>:null}
        </div>
      </section>
    </section>
    {r6Preview&&mobileView==="more"?<section className="r6-more-menu" aria-label="Additional draft tools">
      <span>DRAFT OPERATIONS</span>
      <h2>More tools</h2>
      <button type="button" onClick={()=>{setActiveTab("compare");setMobileView("compare");}}>Prospect comparison ({comparison.length})</button>
      <button type="button" onClick={()=>{setBoardView("queue");setMobileView("board");}}>Draft queue ({teamQueue.length})</button>
      <button type="button" onClick={()=>{setBoardView("drafted");setMobileView("board");}}>Drafted players ({teamDrafted.length})</button>
      <button type="button" onClick={()=>{setR6ControlsOpen(true);setMobileView("board");}}>Simulation and sound settings</button>
      <button type="button" disabled={!completed.length} onClick={onUndo}>Undo last selection</button>
      {draftRoomTour.available?<button type="button" onClick={()=>{setMobileView("board");startDraftRoomTour();}}>Help &amp; Tutorial</button>:null}{scoutingNav.map(item=><a key={item.to} className="p28-more-link" href={item.to} target="_blank" rel="noopener">{item.label}</a>)}
      <button type="button" onClick={()=>setMobileView("board")}>Return to Big Board</button>
    </section>:null}
    {mobileView==="board"&&comparison.length>0?<button type="button" className="lbht-compare-pill" onClick={()=>{setActiveTab("compare");setMobileView("compare");}}>{comparison.length===1?"1 prospect selected · add one more":`Compare ${comparison.length} prospects`}<span aria-hidden="true">→</span></button>:null}
    <nav className="p28-mobile-dock" aria-label="Draft workspaces"><button className={mobileView==="board"?"is-active":""} onClick={()=>setMobileView("board")}>Board</button><button className={mobileView==="intel"?"is-active":""} onClick={()=>{setActiveTab("intel");setMobileView("intel");}}>Prospects</button><button className={mobileView==="war"?"is-active":""} onClick={()=>{setActiveTab("war");setMobileView("war");}}>War Room</button><button className={mobileView==="trade"?"is-active":""} onClick={()=>{setActiveTab("trade");setMobileView("trade");}}>Trades</button><button data-tour="mobile-more" className={mobileView==="more"?"is-active":""} onClick={()=>{if(!r6Preview)setActiveTab("compare");setMobileView("more");}}>More</button></nav>
    <LBHTTourPrompt open={tourPhase==="prompt"&&!tutorialSuspended} title="Welcome to the Draft Room" body="Take a quick tour of the Draft Room: your pick, the Big Board, scouting, your War Room and trades. The draft stays paused while you look around." onStart={startDraftRoomTour} onSkip={()=>endDraftRoomTour("skipped")} />
    <LBHTGuidedTour open={tourPhase==="tour"&&!tutorialSuspended} label="Draft Room tour" steps={draftRoomTourSteps} onFinish={()=>endDraftRoomTour("completed")} onClose={()=>endDraftRoomTour("skipped")} onSkip={()=>endDraftRoomTour("skipped")} />
    {confirmPlayer?<div className="p28-confirm"><section role="dialog" aria-modal="true"><span>CONFIRM SELECTION</span><h2>Draft {confirmPlayer.name}?</h2><p>{currentTeam?.name} · Pick {pickNumber(currentPick)} · {confirmPlayer.position}</p><div><button onClick={()=>setConfirmPlayer(null)}>Cancel</button><button className="p28-button--gold" disabled={!canDraft} onClick={()=>{const player=confirmPlayer;setConfirmPlayer(null);onSelectPlayer(player);}}>Confirm pick</button></div></section></div>:null}
  </main>;
}


function P32DraftTimeline({
  picks = [],
  currentPick,
  userControlledTeams = [],
  getPickNumber,
  onTeamSelect,
  tradedPickIds = null
}) {
  const stripRef = P32React.useRef(null);
  const currentRef = P32React.useRef(null);
  const currentId = currentPick?.id;

  const returnToCurrent = () => {
    const strip = stripRef.current;
    const card = currentRef.current;

    if (!strip || !card) return;

    const left =
      card.getBoundingClientRect().left -
      strip.getBoundingClientRect().left +
      strip.scrollLeft -
      (strip.clientWidth - card.offsetWidth) / 2;

    strip.scrollTo({
      left: Math.max(0, left),
      behavior: "smooth"
    });
  };

  P32React.useEffect(() => {
    const frame = requestAnimationFrame(returnToCurrent);
    return () => cancelAnimationFrame(frame);
  }, [currentId, picks.length]);

  const move = direction => {
    const strip = stripRef.current;
    if (!strip) return;

    strip.scrollBy({
      left: direction * Math.max(160, strip.clientWidth * 0.75),
      behavior: "smooth"
    });
  };

  const controls = {
    background: "#1b3044",
    color: "#dbe9f5",
    border: "1px solid #3a5269",
    borderRadius: "6px",
    padding: "6px 12px",
    cursor: "pointer"
  };

  return (
    <section
      aria-label="Complete draft timeline"
      style={{
        minWidth: 0,
        maxWidth: "100%",
        overflow: "hidden",
        background: "#0c1722",
        border: "1px solid #30465b",
        borderRadius: "10px",
        padding: "10px"
      }}
    >
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "8px",
        marginBottom: "8px"
      }}>
        <strong style={{
          color: "#9cc8ec",
          fontSize: "12px",
          letterSpacing: "1.4px"
        }}>
          DRAFT TIMELINE
        </strong>

        <div style={{
          display: "flex",
          alignItems: "center",
          gap: "6px"
        }}>
          <button
            type="button"
            style={controls}
            aria-label="Previous draft picks"
            onClick={() => move(-1)}
          >
            &#8249;
          </button>

          <button
            type="button"
            style={controls}
            disabled={!currentPick}
            onClick={returnToCurrent}
          >
            Current pick
          </button>

          <button
            type="button"
            style={controls}
            aria-label="Next draft picks"
            onClick={() => move(1)}
          >
            &#8250;
          </button>
        </div>
      </div>

      <div
        ref={stripRef}
        className="p28-pick-strip"
        aria-label="All draft selections"
        tabIndex={0}
        style={{
          display: "flex",
          flexWrap: "nowrap",
          width: "100%",
          maxWidth: "100%",
          minWidth: 0,
          overflowX: "auto",
          overflowY: "hidden",
          gap: "8px",
          paddingBottom: "8px",
          touchAction: "pan-x pan-y",
          scrollbarWidth: "thin"
        }}
      >
        {picks.map(p => {
          const active = p.id === currentId;
          const completed = Boolean(p.player);
          const userControlled = userControlledTeams.includes(p.team?.id);
          const logo = `/logos/nfl/${String(p.team?.name || "").toLowerCase().replaceAll(" ", "_")}.png`;

          return (
            <button
              key={p.id}
              ref={active ? currentRef : null}
              type="button"
              className={`${active ? "is-current" : ""}${userControlled ? " is-user-controlled" : ""}${tradedPickIds?.has(p.id) ? " is-traded" : ""}`}
              aria-current={active ? "step" : undefined}
              onClick={() => onTeamSelect(p.team?.id)}
              style={{
                flex: "0 0 156px",
                minWidth: "156px",
                minHeight: "84px",
                textAlign: "left",
                border: active
                  ? "2px solid #ac8ae2"
                  : "1px solid #30465b",
                borderRadius: "8px",
                background: active
                  ? "#302640"
                  : completed
                    ? "#172532"
                    : "#101d2a",
                padding: "10px",
                color: "#e9f1f8"
              }}
            >
              <span style={{
                display: "block",
                color: active ? "#d9c1ff" : "#8fc5ef",
                fontSize: "12px",
                fontWeight: 700
              }}>
                {getPickNumber(p)}
                {active ? " - ON CLOCK" : ""}
              </span>

              <strong style={{
                display: "block",
                marginTop: "5px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                paddingLeft: "25px",
                position: "relative"
              }}>
                <img src={logo} alt="" loading="lazy" onError={event=>{event.currentTarget.hidden=true;}} style={{position:"absolute",left:0,top:"50%",transform:"translateY(-50%)",width:19,height:19,objectFit:"contain"}}/>
                {p.team?.name || "Team"}
              </strong>

              <small style={{
                display: "block",
                marginTop: "4px",
                color: "#a5b9ca",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap"
              }}>
                {p.player?.name ||
                  (active ? "On the clock" : "Upcoming")}
                {userControlled ? " · Your team" : ""}
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
