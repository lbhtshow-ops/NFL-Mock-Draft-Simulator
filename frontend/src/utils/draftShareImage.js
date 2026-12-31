// The results picture offered by "Share Draft": team, draft grade and every pick with its grade.
// Drawn on this device from what the results page already shows; it isn't uploaded anywhere.
// Used on phones, where the picture itself is handed to the chosen app. On computers, sites show the
// server-made picture from the link instead (backend/apps/share_preview.py).

const FONT = '"Saira Condensed", "Bahnschrift Condensed", "Bahnschrift", "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", sans-serif-condensed, sans-serif';
const TONES = { A: "#3cc47f", B: "#9bd35f", C: "#e6b54a", D: "#ee8a3c", F: "#ef5b52" };
const WIDTH = 1080;
const MARGIN = 60;
const MAX_ROWS = 40; // keeps the picture readable when someone runs many teams

const tone = (grade) => TONES[String(grade || "").charAt(0)] || "#d9e2eb";
const font = (size, weight = 700) => `${weight} ${size}px ${FONT}`;

export function draftShareImageRows(classes = []) {
  const total = classes.reduce((sum, item) => sum + item.picks.length, 0);
  const rows = [];
  let shown = 0;
  for (const item of classes) {
    const picks = item.picks.slice(0, MAX_ROWS - shown);
    if (!picks.length) continue;
    if (classes.length > 1) rows.push({ kind: "team", team: item.team, grade: item.grade });
    rows.push(...picks.map((pick) => ({ kind: "pick", ...pick })));
    shown += picks.length;
  }
  if (shown < total) rows.push({ kind: "more", count: total - shown });
  return rows;
}

// Shrinks the text a little if needed, then shortens it with an ellipsis.
function fitText(ctx, text, maxWidth, size, weight) {
  let current = size;
  ctx.font = font(current, weight);
  while (ctx.measureText(text).width > maxWidth && current > size * 0.75) { current -= 1; ctx.font = font(current, weight); }
  let value = text;
  while (ctx.measureText(value).width > maxWidth && value.length > 1) value = `${value.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
  return value;
}

function loadImage(src) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

// Firefox only draws an SVG onto a canvas when the file states its size, so the size is added here.
async function loadMonogram() {
  try {
    const svg = await (await fetch("/site/Monogram.svg")).text();
    return await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace("<svg ", '<svg width="722" height="782" '))}`);
  } catch {
    return null;
  }
}

export async function createDraftShareImage({ year = 2027, classes = [] }) {
  const rows = draftShareImageRows(classes);
  if (!rows.length) return null;
  const only = classes.length === 1 ? classes[0] : null;
  const logo = await loadMonogram();
  const rowHeight = rows.length <= 8 ? 92 : rows.length <= 14 ? 76 : 64;
  const top = 300;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = Math.max(1080, top + rows.length * rowHeight + 150);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const right = WIDTH - MARGIN;

  const background = ctx.createLinearGradient(0, 0, WIDTH, canvas.height);
  background.addColorStop(0, "#12263c");
  background.addColorStop(1, "#060d16");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, canvas.height);
  ctx.fillStyle = "#f5b544";
  ctx.fillRect(0, 0, WIDTH, 10);

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  if (logo) ctx.drawImage(logo, MARGIN, 47, 59, 64);
  ctx.fillStyle = "#f5b544";
  ctx.font = font(34);
  ctx.fillText(`LBHT · ${year} NFL MOCK DRAFT`, MARGIN + (logo ? 82 : 0), 82);
  ctx.fillStyle = "#ffffff";
  const heading = only ? only.team.toUpperCase() : `${classes.length} TEAMS`;
  ctx.fillText(fitText(ctx, heading, only?.grade ? 680 : 960, 118, 800), MARGIN, 196);
  if (only?.grade) {
    ctx.textAlign = "right";
    ctx.fillStyle = "#b9c6d4";
    ctx.font = font(28);
    ctx.fillText("DRAFT GRADE", right, 82);
    ctx.fillStyle = tone(only.grade);
    ctx.font = font(150, 800);
    ctx.fillText(only.grade, right, 190);
  }

  const size = rowHeight >= 92 ? 44 : rowHeight >= 76 ? 38 : 34;
  const hasPickGrades = classes.some((item) => item.picks.some((pick) => pick.grade));
  rows.forEach((row, index) => {
    const y = top + index * rowHeight;
    const middle = y + rowHeight / 2;
    ctx.fillStyle = "rgba(153,184,216,.22)";
    ctx.fillRect(MARGIN, y, right - MARGIN, 2);
    ctx.textAlign = "left";
    if (row.kind === "team") {
      ctx.fillStyle = "#f5b544";
      ctx.font = font(size, 800);
      ctx.fillText(row.team.toUpperCase(), MARGIN, middle);
    } else if (row.kind === "more") {
      ctx.fillStyle = "#b9c6d4";
      ctx.font = font(size);
      ctx.fillText(`+ ${row.count} more pick${row.count === 1 ? "" : "s"}`, MARGIN, middle);
      return;
    } else {
      ctx.fillStyle = "#83c4ff";
      ctx.font = font(size * 0.8);
      ctx.fillText(`R${row.round} · #${row.number}`, MARGIN, middle);
      const nameLeft = MARGIN + 176;
      const detailRight = right - (hasPickGrades ? 100 : 0);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(fitText(ctx, row.name, 420, size, 800), nameLeft, middle);
      ctx.fillStyle = "#b9c6d4";
      ctx.textAlign = "right";
      ctx.fillText(fitText(ctx, [row.position, row.college].filter(Boolean).join(" · "), detailRight - nameLeft - 440, size * 0.8, 600), detailRight, middle);
    }
    if (row.grade) {
      ctx.textAlign = "right";
      ctx.fillStyle = tone(row.grade);
      ctx.font = font(size * 1.1, 800);
      ctx.fillText(row.grade, right, middle);
    }
  });

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = font(34);
  ctx.fillText("Build your draft at draft.lbhtshow.com", MARGIN, canvas.height - 88);
  ctx.fillStyle = "#93a5b8";
  ctx.font = font(24, 600);
  ctx.fillText("Independent simulator · Not affiliated with the NFL", MARGIN, canvas.height - 46);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
