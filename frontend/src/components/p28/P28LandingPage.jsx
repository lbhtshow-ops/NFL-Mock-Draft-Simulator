import { useEffect, useState } from "react";
import LBHTMemberSignIn from "../auth/LBHTMemberSignIn.jsx";
import { needsClassicSignIn } from "../../auth/lbhtHandoff.js";
import P28DraftOrderPreview from "./P28DraftOrderPreview.jsx";
import LBHTGuidedTour, { LBHTTourPrompt } from "../tutorial/LBHTGuidedTour.jsx";
import { useTutorial } from "../tutorial/useTutorial.js";
import { TUTORIAL_IDS } from "../tutorial/tutorialPreferences.js";
import { Link } from "react-router-dom";
import { scoutingLinks, useScoutingRoles } from "../scouting/useScoutingRoles.js";
import { TRADE_OFFER_PREFERENCE_LABELS } from "../../engines/tradeIntelligence/MDSTradeMarketPacing.js";
import { STANDARD_SPEED_OPTIONS } from "../../utils/draftSpeed.js";

// BETA-07E: Getting Started tour. BETA-08 modes: Broadcast runs a per-pick countdown
// with pick announcements; Standard is interactive at the chosen speed; Express is
// interactive at the fastest pace; Auto makes every pick (including the user's) and
// goes straight to the results.
const DRAFT_MODE_DESCRIPTIONS = Object.freeze({
  broadcast: "Experience draft day with a live countdown on every pick, pick announcements and realistic pacing.",
  standard: "A traditional interactive mock draft at your preferred simulation speed.",
  express: "A fast-paced mock draft that gets you to your next selection as quickly as possible.",
  auto: "Let the simulator make every selection and take you directly to your completed draft results.",
});
const GETTING_STARTED_STEPS = [
  { id: "teams", target: "team-selection", title: "Choose your team", body: ["Pick the team you'll run on draft day. You can control more than one team; CPU front offices run every other club."] },
  { id: "modes", target: "draft-modes", title: "Pick a draft mode", body: [<ul key="modes">
    <li><b>Broadcast:</b> {DRAFT_MODE_DESCRIPTIONS.broadcast}</li>
    <li><b>Standard:</b> {DRAFT_MODE_DESCRIPTIONS.standard}</li>
    <li><b>Express:</b> {DRAFT_MODE_DESCRIPTIONS.express}</li>
    <li><b>Auto:</b> {DRAFT_MODE_DESCRIPTIONS.auto}</li>
  </ul>] },
  { id: "rounds", target: "draft-rounds", title: "Set the number of rounds", body: ["Draft just the first round or go all seven. Choose the draft class above it."] },
  { id: "speed", target: "draft-speed", title: "Simulation speed", body: ["Sets how quickly CPU teams pick in Standard mode. Express always runs at its fastest interactive pace, Auto needs no speed setting, and Broadcast pacing (real time, 2× or 4×) is set inside the Draft Room."], unavailable: "Express and Auto set their own pace, so there is no speed to choose." },
  { id: "offers", target: "draft-offers", title: "Incoming trade offers", body: ["Choose how CPU teams' offers reach you. Show notifications raises a popup with a sound. Silent offers lists them in the Trade Center without interrupting the draft. Disable incoming offers stops CPU teams from offering you trades; you can still propose your own, and CPU teams still trade with each other. You can change this inside the Draft Room."], unavailable: "Auto makes every pick for you, so it runs without incoming offers." },
  { id: "start", target: "draft-start", title: "Start the draft", body: ["Signed in and ready? Enter the Draft Room to begin. You can pause the draft at any time once it starts."] },
];

const CAPABILITIES = [
  ["Big Board", "Where the draft world ranks each prospect, alongside LBHT's own scouting."],
  ["Prospect reports", "Traits, college production and how each prospect projects to the NFL."],
  ["Team war rooms", "Roster needs, draft capital, team tendencies and draft strategies for all 32 teams."],
  ["Seven-round control", "Pause, trade, undo, restart, save and export through 257 selections."],
];

function TeamMark({ team }) {
  const src = `/logos/nfl/${String(team?.name || "").toLowerCase()}.png`;
  const initials = String(team?.name || "NFL").split(/\s+/).map(part => part[0]).join("").slice(0, 3);
  return <span className="p28-team-mark"><span>{initials}</span><img src={src} alt="" onError={event => { event.currentTarget.hidden = true; }} /></span>;
}

export default function P28LandingPage({
  auth,
  memberSession,
  authChecking,
  authError,
  onAuthenticated,
  teams,
  teamsLoading,
  teamsError,
  selectedTeams,
  onToggleTeam,
  onSelectAll,
  year,
  onYearChange,
  numRounds,
  setNumRounds,
  draftMode,
  setDraftMode,
  autoPickDelay,
  setAutoPickDelay,
  tradeOffers = "show",
  setTradeOffers = () => {},
  loading,
  dots,
  error,
  setupReady,
  onStartDraft,
  onReset,
}) {
  const signedIn = Boolean(memberSession?.user?.id);
  const gettingStarted = useTutorial(TUTORIAL_IDS.GETTING_STARTED);
  // BETA-09A: scouting entry points, shown only to accounts that hold the role.
  const scouting = scoutingLinks(useScoutingRoles());
  const [tourPhase, setTourPhase] = useState(null);
  const [promptDismissed, setPromptDismissed] = useState(false);
  // BETA-08: only signed-in members are offered the tour (status is null only then).
  const showPrompt = signedIn && gettingStarted.shouldPrompt && !promptDismissed && tourPhase === null;
  const startTour = () => { setPromptDismissed(true); setTourPhase("tour"); };
  const endTour = (result) => {
    setTourPhase(null);
    setPromptDismissed(true);
    if (result === "completed") gettingStarted.markCompleted(); else gettingStarted.markSkipped();
  };
  // Links such as the draft page's "Go to sign in" arrive with #lbht-member-access;
  // client-side navigation does not scroll to a hash on its own.
  useEffect(() => {
    if (window.location.hash !== "#lbht-member-access" && !needsClassicSignIn()) return;
    const frame = window.requestAnimationFrame(() => document.getElementById("lbht-member-access")?.scrollIntoView({ block: "start" }));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  return (
    <main className="p28-landing">
      <section className="p28-landing-hero">
        <div className="p28-landing-hero__copy">
          <span className="p28-landing-kicker">LBHT · 2027 Draft Operations</span>
          <h1>Build the class.<br /><em>Defend every pick.</em></h1>
          <p>Run a complete NFL mock draft with a Big Board that stays with you, in-depth prospect scouting, war rooms for all 32 teams and CPU teams that make their own picks and trade offers.</p>
          <div className="p28-landing-hero__actions">
            <a className="p28-button p28-button--gold" href="#draft-setup">Configure a draft</a>
            <a className="p28-button p28-button--quiet" href="#lbht-member-access">{signedIn ? "Account connected" : "Member sign in"}</a>
          </div>
          <div className="p28-landing-proof">
            <span><strong>257</strong> selections</span><span><strong>32</strong> front offices</span><span><strong>7</strong> rounds</span>
          </div>
        </div>
        <div className="p28-hero-console" aria-label="Simulator interface preview">
          <div className="p28-hero-console__bar"><span><i /> DRAFT NIGHT</span><b>2027 · ROUND 1</b></div>
          <div className="p28-hero-console__clock"><small>ON THE CLOCK</small><strong>1:42</strong><span>Pick 08 · Team context active</span></div>
          <div className="p28-hero-console__layout">
            <div className="p28-hero-console__board">
              <header>BIG BOARD <span>LIVE</span></header>
              {["QB · Scouting report", "EDGE · Team fit", "OT · Projected draft range", "WR · College production"].map((row, index) => <div key={row}><b>{index + 1}</b><span>{row}</span><i /></div>)}
            </div>
            <div className="p28-hero-console__intel"><span>WAR ROOM</span><strong>Need + value + scheme</strong><div><i /><i /><i /></div><p>We never guess at missing scouting.</p></div>
          </div>
        </div>
      </section>

      <section className="p28-capability-rail" aria-label="Simulator capabilities">
        {CAPABILITIES.map(([title, detail], index) => <article key={title}><span>{String(index + 1).padStart(2, "0")}</span><div><h2>{title}</h2><p>{detail}</p></div></article>)}
      </section>
      <P28DraftOrderPreview />

      <section id="lbht-member-access" className="p28-access-section">
        <div className="p28-section-heading"><span>MEMBER ACCESS</span><h2>Your simulator lives inside LBHT.</h2><p>A free LBHT account is required to create, save and resume drafts. It's the same account you use for LBHT Members and Pick'em.</p></div>
        <LBHTMemberSignIn auth={auth} onAuthenticated={onAuthenticated} />
        {authChecking && <p role="status">Checking LBHT member session…</p>}
        {authError && <p role="alert">{authError}</p>}
      </section>

      <section id="draft-setup" className="p28-setup">
        <div className="p28-section-heading"><span>DRAFT CONFIGURATION</span><h2>Set up your mock draft.</h2><p>Choose your draft length, simulation mode and teams.</p>{signedIn && gettingStarted.available ? <button type="button" className="lbht-help-button" onClick={startTour}>Help &amp; Tutorial</button> : null}{signedIn && scouting.length ? <nav className="lbht-scouting-links" aria-label="Scouting">{scouting.map((item) => <Link key={item.to} className="lbht-help-button" to={item.to}>{item.label}</Link>)}</nav> : null}</div>
        <div className="p28-setup-grid">
          <section className="p28-config-panel">
            <div className="p28-config-row"><label htmlFor="p28-year">Draft class</label><select id="p28-year" value={year} onChange={onYearChange}><option value={2026}>2026 NFL Draft</option><option value={2027}>2027 NFL Draft</option></select></div>
            <fieldset data-tour="draft-rounds"><legend>Draft length</legend><div className="p28-choice-row">{[1,2,3,4,5,6,7].map(round => <button key={round} type="button" className={numRounds === round ? "is-active" : ""} onClick={() => setNumRounds(round)}>{round}</button>)}</div></fieldset>
            <fieldset data-tour="draft-modes"><legend>Draft mode</legend><div className="p28-mode-grid">{[["broadcast","Broadcast","Full draft-night control"],["standard","Standard","Interactive, your speed"],["express","Express","Fastest to your pick"],["auto","Auto","Straight to results"]].map(([id,label,detail]) => <button key={id} type="button" className={draftMode === id ? "is-active" : ""} onClick={() => setDraftMode(id)}><strong>{label}</strong><span>{detail}</span></button>)}</div>{DRAFT_MODE_DESCRIPTIONS[draftMode] ? <p className="p28-config-note">{DRAFT_MODE_DESCRIPTIONS[draftMode]}</p> : null}</fieldset>
            {draftMode === "express" || draftMode === "auto" ? null : <fieldset data-tour="draft-speed"><legend>Simulation speed</legend><div className="p28-speed-row">{STANDARD_SPEED_OPTIONS.map(({ delay, label }) => [delay, label === "Very Fast" ? "Very fast" : label]).map(([value,label]) => <button key={value} type="button" className={autoPickDelay === value ? "is-active" : ""} onClick={() => setAutoPickDelay(value)}>{label}</button>)}</div></fieldset>}
            {draftMode === "auto" ? null : <fieldset data-tour="draft-offers"><legend>Incoming trade offers</legend><div className="p28-speed-row p28-offer-row">{["show","silent","disabled"].map((value) => <button key={value} type="button" className={tradeOffers === value ? "is-active" : ""} aria-pressed={tradeOffers === value} onClick={() => setTradeOffers(value)}>{TRADE_OFFER_PREFERENCE_LABELS[value]}</button>)}</div><p className="p28-config-note">{tradeOffers === "silent" ? "Offers wait in the Trade Center with their expiry pick. No popups or sounds." : tradeOffers === "disabled" ? "CPU teams won't offer you trades. You can still propose trades, and CPU teams still trade with each other." : "A popup and sound announce each new offer."}</p></fieldset>}
            <div className="p28-config-actions" data-tour="draft-start"><button type="button" className="p28-button p28-button--quiet" onClick={onReset}>Reset</button><button type="button" className="p28-button p28-button--gold" disabled={loading || !signedIn || !setupReady} onClick={onStartDraft}>{loading ? (draftMode === "auto" ? `Starting${dots}` : `Opening room${dots}`) : draftMode === "auto" ? "Start Auto Draft" : "Enter Draft Room"}</button></div>
            {!signedIn && <p className="p28-config-note">Sign in with your LBHT account to enter the Draft Room.</p>}
            {error && <p className="p28-error" role="alert">{error}</p>}
          </section>

          <section className="p28-team-selector" data-tour="team-selection">
            <header><div><span>TEAM CONTROL</span><h2>Choose your teams</h2></div><button type="button" onClick={onSelectAll} disabled={teamsLoading}>{selectedTeams.length === teams.length ? "Clear all" : "Select all"}</button></header>
            <div className="p28-team-selector__status"><span>{teamsLoading ? "Loading teams" : teamsError || `${teams.length} teams ready`}</span><strong>{selectedTeams.length} USER · {Math.max(0, teams.length - selectedTeams.length)} CPU</strong></div>
            <div className="p28-team-grid">{teams.map(team => { const active = selectedTeams.includes(team.id); return <button type="button" key={team.id} className={active ? "is-selected" : ""} aria-pressed={active} onClick={() => onToggleTeam(team.id)}><TeamMark team={team}/><span><strong>{team.name}</strong><small>{active ? "User controlled" : "CPU managed"}</small></span><i>{active ? "✓" : "+"}</i></button>; })}</div>
          </section>
        </div>
      </section>
      <LBHTTourPrompt open={showPrompt} title="Welcome to the LBHT Mock Draft Simulator" body="Take a quick tour to learn how to manage your team, evaluate prospects and make draft-day decisions." onStart={startTour} onSkip={() => endTour("skipped")} />
      <LBHTGuidedTour open={tourPhase === "tour" && signedIn && gettingStarted.available} label="Getting started tour" steps={GETTING_STARTED_STEPS} onFinish={() => endTour("completed")} onClose={() => endTour("skipped")} onSkip={() => endTour("skipped")} />
    </main>
  );
}
