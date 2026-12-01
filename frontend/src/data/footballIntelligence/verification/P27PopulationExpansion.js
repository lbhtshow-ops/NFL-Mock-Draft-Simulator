import { VERIFICATION_AUTHORITY_TYPE } from "./VerificationAuthority.js";
export const P27_POPULATION_EXPANSION_VERSION="P27-POPULATION-EXPANSION-1.0.0";
const R=(ref,name,position,program,publisher,url,notes=null)=>Object.freeze({
 applicationProspectRef:ref,verifiedIdentity:Object.freeze({displayName:name,position,program}),
 authority:Object.freeze({type:VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_BIO,publisher,url}),
 supportingEvidence:notes?[Object.freeze({type:VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_ROSTER,publisher,url,note:notes})]:[]
});
export const P27_POPULATION_EXPANSION_RECORDS=Object.freeze({
 "app-prospect:2027:suntarine-perkins":R("app-prospect:2027:suntarine-perkins","Suntarine Perkins","LB","Ole Miss","Ole Miss Athletics","https://olemisssports.com/sports/football/roster/suntarine-perkins/6496","Official 2026 roster resolves prior LB/EDGE conflict to school-listed LB."),
 "app-prospect:2027:anthonie-knapp":R("app-prospect:2027:anthonie-knapp","Anthonie Knapp","OL","Notre Dame","Notre Dame Athletics","https://fightingirish.com/sports/football/roster/season/2026-27","Official roster uses OL; preserves school taxonomy rather than forcing OG/OT."),
 "app-prospect:2027:zach-lutmer":R("app-prospect:2027:zach-lutmer","Zach Lutmer","DB","Iowa","Iowa Athletics","https://hawkeyesports.com/sports/football/roster","Official roster uses DB; preserves school taxonomy rather than forcing S/CB."),
 "app-prospect:2027:brandon-baker":R("app-prospect:2027:brandon-baker","Brandon Baker","OL","Texas","Texas Athletics","https://texaslonghorns.com/sports/football/roster/brandon-baker/17014","Official roster uses OL; bio notes 2026 right-guard starts but identity taxonomy remains OL."),
 "app-prospect:2027:mateen-ibirogba":R("app-prospect:2027:mateen-ibirogba","Mateen Ibirogba","DL","Texas Tech","Texas Tech Athletics","https://texastech.com/sports/football/roster/mateen-ibirogba/14360","Official roster resolves prior DT/EDGE conflict to school-listed Defensive Line."),
 "app-prospect:2027:elijah-green":R("app-prospect:2027:elijah-green","Elijah Green","CB","Tulsa","Tulsa Athletics","https://tulsahurricane.com/sports/football/roster/elijah-green/12794"),
 "app-prospect:2027:melvin-siani":R("app-prospect:2027:melvin-siani","Melvin Siani","OL","Texas","Texas Athletics","https://texaslonghorns.com/sports/football/roster","Official 2026 roster lists Melvin Siani as OL."),
 "app-prospect:2027:pj-williams":R("app-prospect:2027:pj-williams","PJ Williams","OL","SMU","SMU Athletics","https://smumustangs.com/sports/football/roster/pj-williams/15593"),
 "app-prospect:2027:lj-martin":R("app-prospect:2027:lj-martin","LJ Martin","RB","BYU","BYU Athletics","https://byucougars.com/sports/football/roster/player/lj-martin"),
 "app-prospect:2027:jalyn-crawford":R("app-prospect:2027:jalyn-crawford","Jalyn Crawford","CB","Ole Miss","Ole Miss Athletics","https://olemisssports.com/sports/football/roster/jalyn-crawford/6569","Resolves prior 'Jay Crawford' discovery candidate to official identity Jalyn Crawford."),
 "app-prospect:2027:evan-johnson":R("app-prospect:2027:evan-johnson","Evan Johnson","CB","BYU","BYU Athletics","https://byucougars.com/sports/football/roster","Official 2026 roster lists Evan Johnson as Cornerback."),
 "app-prospect:2027:amare-ferrell":R("app-prospect:2027:amare-ferrell","Amare Ferrell","DB","Indiana","Indiana Athletics","https://iuhoosiers.com/sports/football/roster/AMARE-FERRELL/20932","Official roster uses DB; preserves school taxonomy rather than forcing S.")
});
export default P27_POPULATION_EXPANSION_RECORDS;
