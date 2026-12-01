import { VERIFICATION_AUTHORITY_TYPE } from "./VerificationAuthority.js";

export const P27_GOVERNED_IDENTITY_EXPANSION_VERSION = "P27-GOVERNED-IDENTITY-EXPANSION-1.0.0";

export const P27_GOVERNED_IDENTITY_RECORDS = Object.freeze({
  "app-prospect:2027:jeremiah-smith": Object.freeze({
    applicationProspectRef:"app-prospect:2027:jeremiah-smith",
    verifiedIdentity:Object.freeze({displayName:"Jeremiah Smith",position:"WR",program:"Ohio State"}),
    authority:Object.freeze({type:VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_BIO,publisher:"Ohio State Athletics",url:"https://ohiostatebuckeyes.com/sports/football/roster/jeremiah-smith/13335"}),
  }),
  "app-prospect:2027:leonard-moore": Object.freeze({
    applicationProspectRef:"app-prospect:2027:leonard-moore",
    verifiedIdentity:Object.freeze({displayName:"Leonard Moore",position:"CB",program:"Notre Dame"}),
    authority:Object.freeze({type:VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_BIO,publisher:"Notre Dame Athletics",url:"https://fightingirish.com/sports/football/roster/player/leonard-moore"}),
  }),
  "app-prospect:2027:colin-simmons": Object.freeze({
    applicationProspectRef:"app-prospect:2027:colin-simmons",
    verifiedIdentity:Object.freeze({displayName:"Colin Simmons",position:"EDGE",program:"Texas"}),
    authority:Object.freeze({type:VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_BIO,publisher:"Texas Athletics",url:"https://texaslonghorns.com/sports/football/roster/colin-simmons/16936"}),
  }),
  "app-prospect:2027:cam-coleman": Object.freeze({
    applicationProspectRef:"app-prospect:2027:cam-coleman",
    verifiedIdentity:Object.freeze({displayName:"Cam Coleman",position:"WR",program:"Texas"}),
    authority:Object.freeze({type:VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_ROSTER,publisher:"Texas Athletics",url:"https://texaslonghorns.com/sports/football/roster"}),
  }),
  "app-prospect:2027:arch-manning": Object.freeze({
    applicationProspectRef:"app-prospect:2027:arch-manning",
    verifiedIdentity:Object.freeze({displayName:"Arch Manning",position:"QB",program:"Texas"}),
    authority:Object.freeze({type:VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_BIO,publisher:"Texas Athletics",url:"https://texaslonghorns.com/sports/football/roster/manning-arch/16963"}),
  }),
  "app-prospect:2027:dante-moore": Object.freeze({
    applicationProspectRef:"app-prospect:2027:dante-moore",
    verifiedIdentity:Object.freeze({displayName:"Dante Moore",position:"QB",program:"Oregon"}),
    authority:Object.freeze({type:VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_BIO,publisher:"Oregon Athletics",url:"https://goducks.com/sports/football/roster/dante-moore/18320"}),
  }),
  "app-prospect:2027:david-stone": Object.freeze({
    applicationProspectRef:"app-prospect:2027:david-stone",
    verifiedIdentity:Object.freeze({displayName:"David Stone",position:"DL",program:"Oklahoma"}),
    authority:Object.freeze({type:VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_BIO,publisher:"Oklahoma Athletics",url:"https://soonersports.com/sports/football/roster/david-stone/20177"}),
  }),
  "app-prospect:2027:jadan-baugh": Object.freeze({
    applicationProspectRef:"app-prospect:2027:jadan-baugh",
    verifiedIdentity:Object.freeze({displayName:"Jadan Baugh",position:"RB",program:"Florida"}),
    authority:Object.freeze({type:VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_BIO,publisher:"Florida Athletics",url:"https://floridagators.com/sports/football/roster/jadan--baugh/18251"}),
  }),
});

export default P27_GOVERNED_IDENTITY_RECORDS;
