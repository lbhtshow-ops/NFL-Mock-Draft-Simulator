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

// One line with the team and grade; the picks are in the picture, not in the text.
export function buildDraftShareText({ year = 2027, classes = [], shared = false } = {}) {
  const only = classes.length === 1 ? classes[0] : null;
  const subject = `${shared ? "" : "My "}${year} NFL mock draft${only ? `: ${only.team}${only.grade ? ` (${only.grade})` : ""}` : ""}`;
  const lead = shared
    ? `Check out this ${year} NFL mock draft${only ? ` for the ${only.team}` : ""} on LBHT.${only?.grade ? ` Grade: ${only.grade}` : ""}`
    : `${only ? `I ran the ${year} draft for the ${only.team} on LBHT` : `I ran a ${year} NFL mock draft on LBHT`}${only?.grade ? ` and got ${article(only.grade)} ${only.grade}` : ""}.`;
  return { subject, lead, classes };
}

// These sites don't take a picture from another website. They read it from the link, which names this
// draft's own picture (backend/apps/share_preview.py), so every post must keep the link.
export function buildDraftShareLinks({ url, text }) {
  const e = encodeURIComponent;
  const { subject, lead } = text;
  return [
    { id: "x", label: "X", href: `https://x.com/intent/post?text=${e(lead)}&url=${e(url)}` },
    { id: "facebook", label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}` },
    { id: "threads", label: "Threads", href: `https://www.threads.com/intent/post?text=${e(lead)}&url=${e(url)}` },
    { id: "bluesky", label: "Bluesky", href: `https://bsky.app/intent/compose?text=${e(`${lead} ${url}`)}` },
    { id: "reddit", label: "Reddit", href: `https://www.reddit.com/submit?type=LINK&title=${e(subject)}&url=${e(url)}` },
    { id: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${e(`${lead} ${url}`)}` },
    { id: "email", label: "Email", href: `mailto:?subject=${e(subject)}&body=${e(`${lead}\r\n\r\n${url}`)}` },
  ];
}
