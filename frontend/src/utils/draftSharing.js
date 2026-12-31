// Share text and links for a completed draft. Pure: nothing is sent from here. Each link opens the
// chosen site (or the member's email app) with the post ready to edit; the member decides to send it.

const GRADE = /^[A-F][+-]?$/;
const letterGrade = (grade) => (GRADE.test(grade || "") ? grade : null);
const article = (grade) => (/^[AF]/.test(grade) ? "an" : "a");
const sameId = (a, b) => a != null && b != null && String(a) === String(b);

// Each team the member ran, with its own picks in draft order and the grades already shown on the results page.
export function buildDraftClasses({ picks = [], controlledTeams = [], evaluations = [] } = {}) {
  return controlledTeams.map((entry) => entry?.team).filter((team) => team?.name).map((team) => {
    const evaluation = evaluations.find((item) => sameId(item?.team?.id, team.id));
    return {
      team: team.name,
      grade: letterGrade(evaluation?.grade),
      picks: picks.filter((pick) => sameId(pick?.team?.id, team.id) && pick.player?.name)
        .sort((a, b) => Number(a.draft_pick?.pick_number) - Number(b.draft_pick?.pick_number))
        .map((pick) => ({
          round: Number(pick.draft_pick?.round), number: Number(pick.draft_pick?.pick_number),
          name: pick.player.name, position: pick.player.position || "", college: pick.player.college || "",
          grade: letterGrade(evaluation?.selections?.find((item) => sameId(item?.pick?.id, pick.id))?.grade),
        })),
    };
  });
}

export function buildDraftShareText({ year = 2027, classes = [], shared = false } = {}) {
  const only = classes.length === 1 ? classes[0] : null;
  const subject = `${year} NFL mock draft${only ? `: ${only.team}` : ""}`;
  const lead = shared
    ? `Check out this ${year} NFL mock draft${only ? ` for the ${only.team}` : ""} on LBHT.${only?.grade ? ` Grade: ${only.grade}` : ""}`
    : `${only ? `I ran the ${year} draft for the ${only.team} on LBHT` : `I ran a ${year} NFL mock draft on LBHT`}${only?.grade ? ` and got ${article(only.grade)} ${only.grade}` : ""}.`;
  return { subject: shared ? subject : `My ${subject}`, lead, classes };
}

function pickLines(classes, { college, compact, limit }) {
  const lines = [];
  let used = 0;
  for (const item of classes) {
    const shown = item.picks.slice(0, Math.max(0, limit - used));
    if (!shown.length) continue;
    if (classes.length > 1) lines.push(`${item.team}${item.grade ? ` (${item.grade})` : ""}`);
    for (const pick of shown) lines.push([`${compact ? "" : `R${pick.round} `}#${pick.number} ${pick.name}`, pick.position, college ? pick.college : ""].filter(Boolean).join(", "));
    used += shown.length;
  }
  return lines;
}

// The fullest message `fits` accepts: every pick with college, then without, then in short form, then as many as fit.
export function composeDraftMessage({ lead, classes = [] }, fits = () => true) {
  const total = classes.reduce((sum, item) => sum + item.picks.length, 0);
  const build = ({ college = false, compact = false, limit = total }) => {
    const lines = pickLines(classes, { college, compact, limit });
    if (limit < total) lines.push(`+${total - limit} more`);
    return `${lead}\n\n${lines.join("\n")}${compact ? "\n" : "\n\nSee every pick:"}`;
  };
  if (total) {
    for (const options of [{ college: true }, {}]) if (fits(build(options))) return build(options);
    for (let limit = total; limit > 0; limit -= 1) if (fits(build({ compact: true, limit }))) return build({ compact: true, limit });
  }
  return `${lead} See every pick:`;
}

const length = (text) => [...text].length;

export function buildDraftShareLinks({ url, text }) {
  const e = encodeURIComponent;
  const { subject } = text;
  // X counts any link as 23 characters; Bluesky counts it in full. Long links are also cut off by some email apps.
  const x = composeDraftMessage(text, (message) => length(message) + 24 <= 280);
  const threads = composeDraftMessage(text, (message) => length(message) + length(url) + 1 <= 500);
  const bluesky = composeDraftMessage(text, (message) => length(message) + length(url) + 1 <= 300);
  const long = (limit) => composeDraftMessage(text, (message) => e(message).length + e(url).length + e(subject).length <= limit);
  return [
    { id: "x", label: "X", href: `https://x.com/intent/post?text=${e(x)}&url=${e(url)}` },
    { id: "facebook", label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}` },
    { id: "threads", label: "Threads", href: `https://www.threads.com/intent/post?text=${e(threads)}&url=${e(url)}` },
    { id: "bluesky", label: "Bluesky", href: `https://bsky.app/intent/compose?text=${e(`${bluesky} ${url}`)}` },
    { id: "reddit", label: "Reddit", href: `https://www.reddit.com/submit?type=TEXT&title=${e(subject)}&text=${e(`${redditText(long(3500))} ${url}`)}` },
    { id: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${e(`${long(3500)} ${url}`)}` },
    { id: "email", label: "Email", href: `mailto:?subject=${e(subject)}&body=${e(`${long(1800)}\n\n${url}`.replaceAll("\n", "\r\n"))}` },
  ];
}

// Reddit joins single line breaks into one paragraph, so each pick gets a line of its own.
function redditText(message) {
  return message.replace(/([^\n])\n(?!\n)/g, "$1\n\n");
}
