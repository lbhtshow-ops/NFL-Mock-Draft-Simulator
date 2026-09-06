import {createNFLTeamCoachingSchemeEvidence} from "./NFLTeamCoachingSchemeEvidenceContract.js";
import {synthesizeNFLTeamCoachingIntelligence} from "./NFLTeamCoachingIntelligence.js";
import {synthesizeNFLTeamSchemeIntelligence} from "./NFLTeamSchemeIntelligence.js";
import {resolveNFLTeamOrganizationalKnowledge} from "./organization/NFLTeamOrganizationalKnowledgeService.js";

export function evaluateNFLTeamContext(input={}){
 const evidence=createNFLTeamCoachingSchemeEvidence(input);
 const organization=resolveNFLTeamOrganizationalKnowledge({team:evidence.team,season:evidence.season,asOf:evidence.asOf});
 return Object.freeze({contextVersion:"FIE-NFL-TEAM-CONTEXT-1.0.0",team:evidence.team,season:evidence.season,asOf:evidence.asOf,coaching:synthesizeNFLTeamCoachingIntelligence(evidence),scheme:synthesizeNFLTeamSchemeIntelligence(evidence),organization,provenance:evidence.provenance,evidenceStatus:evidence.status});
}
