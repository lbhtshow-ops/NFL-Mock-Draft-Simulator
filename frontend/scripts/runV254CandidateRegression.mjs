import assert from "node:assert/strict";
import fs from "node:fs";
import { evaluateControlledTeamDraft,DRAFT_EVALUATION_VERSION } from "../src/engines/draftEvaluation/CanonicalDraftEvaluationEngine.js";
import { prospectTalentCoverage,resolveProspectGradingIntelligence } from "../src/engines/draftEvaluation/ProspectGradingIntelligence.js";
import { loadEvaluationSnapshot,saveEvaluationSnapshot } from "../src/engines/draftEvaluation/DraftEvaluationSnapshotStore.js";
const team={id:1,name:"Ravens"};const mk=(id,pick,rank,talent=90,fit=88)=>({id,team,original_team:team,draft_pick:{pick_number:pick,round:Math.ceil(pick/32),year:2027},player:{id:`p${id}`,name:id,position:"EDGE",rank,gradingIntelligence:{talent:{authorized:true,score:talent,confidence:90},schemeRoleRoster:{authorized:true,score:fit,confidence:85}}}});// V25.5: team needs are an explicit input; this fixture team has EDGE as a priority need.
const needs={code:"BAL",rows:[{position:"EDGE",score:84,source:"TEST"}]};
const evaluate=(picks,extra={})=>evaluateControlledTeamDraft({team,picks,getBoardRank:p=>p.rank,draftYear:2027,getAvailableAlternatives:()=>picks.map(p=>p.player),getTeamNeeds:()=>needs,...extra});
// V25.5: inherited from Codex V25.4 and updated for 2.1.0. Changed expectations are marked "V25.5".
assert.equal(DRAFT_EVALUATION_VERSION,"LBHT-DRAFT-EVALUATION-2.2.0");
assert.ok(evaluate([mk("fall",20,5,96)]).selections[0].score>evaluate([mk("slot",20,20,96)]).selections[0].score);
assert.ok(evaluate([mk("elite",20,20,96)]).selections[0].score>evaluate([mk("average",20,20,78)]).selections[0].score);
assert.ok(evaluate([mk("late",220,220,96)]).selections[0].grade.startsWith("A"),"excellent late pick must reach A range");
const missing=mk("missing",20,20);delete missing.player.gradingIntelligence.talent;const missingResult=evaluate([missing]);assert.equal(missingResult.selections[0].factors.talent.available,false);assert.ok(missingResult.selections[0].evidenceCoverage<evaluate([mk("known",20,20)]).selections[0].evidenceCoverage);
const duplicate=evaluate([mk("a",10,10),mk("b",42,42)]);assert.equal(duplicate.selections[0].factors.fit.score,duplicate.selections[1].factors.fit.score,"no simplistic duplicate-position penalty");
const noTrade=evaluate([mk("none",20,20)]);assert.equal(noTrade.categories.trades.applicable,false);
const historicalTx={transaction_type:"TRADE",participating_team_ids_json:"[1,2]",assets:[{previous_team_id:1,new_team_id:2,asset_metadata_json:'{"year":2027,"round":1,"pickNumber":20}'}]};// V25.5: persisted slot facts are valued at draft time with the pinned chart instead of being left unscored.
assert.equal(evaluate([mk("tx",20,20)],{transactions:[historicalTx]}).categories.trades.evidenceStatus,"RECONSTRUCTED_FROM_PERSISTED_SLOTS");
assert.equal(resolveProspectGradingIntelligence({gradingIntelligence:{talent:{authorized:false,score:99}}}).talent,null);
const coverage=prospectTalentCoverage([{playerRef:"app-prospect:2027:colin-simmons"}]);assert.equal(coverage.authorized,0);
const storage=new Map();const store={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};const p=[mk("snapshot",20,20)];storage.set("lbht:draft-evaluation:old",JSON.stringify({version:"LBHT-DRAFT-EVALUATION-1.0.0",fingerprint:[p[0].id,p[0].player.id,p[0].team.id,p[0].draft_pick.pick_number].join(":"),tradeInputs:"none",evaluations:[{version:"LBHT-DRAFT-EVALUATION-1.0.0",grade:"B"}]}));assert.equal(loadEvaluationSnapshot("old",p,store,{tradeInputs:"none",rawTradeInputs:"none"})[0].grade,"B");assert.equal(saveEvaluationSnapshot("new",p,[evaluate(p)],store,{tradeInputs:"none"}),true);
const recap=fs.readFileSync(new URL("../src/components/p28/P28DraftRecap.jsx",import.meta.url),"utf8");assert.match(recap,/Why this pick earned/);assert.match(recap,/LBHT scouting on talent and fit/);assert.match(recap,/Missing scouting is never guessed/); /* V25.5.1: plain-language form of the authorized-talent disclosure */
console.log(JSON.stringify({passed:12,version:DRAFT_EVALUATION_VERSION,actualSnapshotCoverage:coverage},null,2));
