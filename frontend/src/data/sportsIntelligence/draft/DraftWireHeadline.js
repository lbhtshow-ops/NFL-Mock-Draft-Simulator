// BETA-13 Package L: Draft Wire headline capitalization.
// Publishers occasionally send headlines in ALL CAPS. Only those are rewritten (to title case); a headline that
// already uses mixed case is the publisher's own capitalization and is returned unchanged.
// Preserved: league/position/conference/media acronyms, Roman numerals and suffixes, possessives and contractions,
// hyphenated and Mc/Mac/O' names, numbers and scores (e.g. 3-0, 2027, 49ERS -> 49ers).

const ACRONYMS = new Set([
  "NFL", "NCAA", "NFLPA", "AFC", "NFC", "CFP", "FBS", "FCS", "SEC", "ACC", "AAC", "MAC", "MWC", "USA", "UK",
  "ESPN", "CBS", "NBC", "FOX", "ABC", "TV", "AP", "PFF", "QBR", "MVP", "OPOY", "DPOY", "ROY", "HOF", "IR", "PUP", "ACL", "MCL", "TD", "TDS", "INT", "INTS", "YDS", "OT",
  "QB", "QBS", "RB", "RBS", "WR", "WRS", "TE", "TES", "OL", "OT", "OG", "IOL", "DL", "DT", "DE", "EDGE", "LB", "LBS", "CB", "CBS", "DB", "DBS", "FS", "SS", "K", "P", "LS", "KR", "PR",
  "UCLA", "USC", "LSU", "TCU", "SMU", "BYU", "UCF", "UNLV", "UTSA", "UTEP", "UAB", "FIU", "FAU", "UNC", "UConn", "NC", "NFLX", "GM", "GMS", "HC", "OC", "DC", "VP", "CEO",
  "II", "III", "IV", "VI", "VII", "VIII", "IX", "XI", "XII",
]);
const MIXED = new Map([["UCONN", "UConn"], ["JR", "Jr"], ["SR", "Sr"], ["VS", "vs"], ["NIL", "NIL"]]);
const SMALL = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "into", "nor", "of", "on", "or", "the", "to", "vs", "with"]);

export function isShoutingHeadline(text) {
  const letters = String(text || "").replace(/[^A-Za-z]/g, "");
  if (letters.length < 8) return false;
  const upper = letters.replace(/[^A-Z]/g, "").length;
  return upper / letters.length >= 0.85;
}

function capitalizeName(part) {
  if (!part) return part;
  const lower = part.toLowerCase();
  if (/^mc[a-z]{2,}/.test(lower)) return `Mc${lower[2].toUpperCase()}${lower.slice(3)}`;
  if (/^mac[bcdfghjklmnpqrstvwxz][a-z]{3,}/.test(lower) && !/^(mack|macro|machine|macy)/.test(lower)) return `Mac${lower[3].toUpperCase()}${lower.slice(4)}`;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function caseWord(word, index, words) {
  const match = word.match(/^([^A-Za-z0-9]*)([A-Za-z0-9][A-Za-z0-9.&']*[A-Za-z0-9.]|[A-Za-z0-9])([^A-Za-z0-9]*)$/);
  if (!match) return word;
  const [, lead, core, trail] = match;
  const bare = core.replace(/[.]/g, "");
  const possessive = core.match(/^(.*?)('S|'|’S)$/i);
  const base = possessive ? possessive[1] : core;
  const tail = possessive ? possessive[2].toLowerCase() : "";
  const upperBase = base.toUpperCase();
  let out;
  if (/^\d/.test(base)) out = base.toLowerCase();                       // 49ERS -> 49ers, 3-0, 2027
  else if (MIXED.has(upperBase)) out = MIXED.get(upperBase);
  else if (ACRONYMS.has(upperBase) || ACRONYMS.has(bare.toUpperCase())) out = upperBase;
  else if (/^[A-Z](\.[A-Z])+\.?$/.test(base)) out = base;               // A.J., T.J.
  else if (/^O'[A-Za-z]+$/i.test(base)) out = `O'${capitalizeName(base.slice(2))}`;
  else if (/'/.test(base)) out = base.split("'").map((p, i) => (i === 0 ? capitalizeName(p) : p.toLowerCase())).join("'"); // DON'T -> Don't
  else if (index > 0 && SMALL.has(base.toLowerCase()) && !/[:\-–—]$/.test(words[index - 1] || "")) out = base.toLowerCase();
  else out = capitalizeName(base);
  return `${lead}${out}${tail}${trail}`;
}

export function normalizeDraftWireHeadline(text) {
  const value = String(text || "");
  if (!isShoutingHeadline(value)) return value;
  const words = value.split(/(\s+)/);
  const tokens = words.filter((w) => !/^\s+$/.test(w));
  let i = 0;
  return words.map((w) => {
    if (/^\s+$/.test(w)) return w;
    const index = i; i += 1;
    return w.split("-").map((part, j) => (j === 0 ? caseWord(part, index, tokens) : caseWord(part, 1, ["x"]).replace(/^([a-z])/, (c) => c.toUpperCase()))).join("-");
  }).join("");
}
