// Share text and links for a completed draft. Pure: nothing is sent from here. Each link opens the
// chosen site (or the member's email app) with the post ready to edit; the member decides to send it.

const GRADE = /^[A-F][+-]?$/;
const article = (grade) => (/^[AF]/.test(grade) ? "an" : "a");

export function buildDraftShareText({ year = 2027, teamNames = [], grade = null, shared = false } = {}) {
  const team = teamNames.length === 1 ? teamNames[0] : null;
  const verifiedGrade = team && GRADE.test(grade || "") ? grade : null;
  const subject = `${year} NFL mock draft${team ? `: ${team}` : ""}`;
  if (shared) return { subject, message: `Check out this ${year} NFL mock draft${team ? ` for the ${team}` : ""} on LBHT.` };
  const ran = team ? `I ran the ${year} draft for the ${team} on LBHT` : `I ran a ${year} NFL mock draft on LBHT`;
  return { subject: `My ${subject}`, message: `${ran}${verifiedGrade ? ` and got ${article(verifiedGrade)} ${verifiedGrade}` : ""}. See every pick:` };
}

export function buildDraftShareLinks({ url, subject, message }) {
  const e = encodeURIComponent;
  const messageAndUrl = e(`${message} ${url}`);
  return [
    { id: "x", label: "X", href: `https://x.com/intent/post?text=${e(message)}&url=${e(url)}` },
    { id: "facebook", label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}` },
    { id: "threads", label: "Threads", href: `https://www.threads.com/intent/post?text=${e(message)}&url=${e(url)}` },
    { id: "bluesky", label: "Bluesky", href: `https://bsky.app/intent/compose?text=${messageAndUrl}` },
    { id: "reddit", label: "Reddit", href: `https://www.reddit.com/submit?url=${e(url)}&title=${e(subject)}` },
    { id: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${messageAndUrl}` },
    { id: "email", label: "Email", href: `mailto:?subject=${e(subject)}&body=${e(`${message}\n\n${url}`)}` },
  ];
}
