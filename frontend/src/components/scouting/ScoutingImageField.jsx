import { useEffect, useRef, useState } from "react";
import { resolveLBHTMediaUrl } from "../../auth/lbhtApi.js";

// Maintenance RC: logo / analyst photo upload with preview, replace and remove.
// The browser only checks type and size and scales very large images down before sending;
// the server validates the file again and re-encodes it (WebP, no metadata). Administrators only.
const ACCEPTED = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_SEND_EDGE = 1600;

async function prepare(file) {
  if (!ACCEPTED.includes(file.type)) throw new Error("Use a PNG, JPEG or WebP image.");
  if (file.size > MAX_BYTES) throw new Error("Images must be 5 MB or smaller.");
  const bitmap = await createImageBitmap(file);
  if (Math.min(bitmap.width, bitmap.height) < 64) throw new Error("Images must be at least 64 pixels wide and tall.");
  const scale = Math.min(1, MAX_SEND_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  // WebP keeps transparency and is far smaller than PNG; browsers without WebP encoding fall back to PNG.
  let dataUrl = canvas.toDataURL("image/webp", 0.92);
  if (!dataUrl.startsWith("data:image/webp")) dataUrl = canvas.toDataURL("image/png");
  if (encodedBytes(dataUrl) > MAX_BYTES) throw new Error("Even after resizing, this image is over 5 MB. Try a smaller or simpler image.");
  return dataUrl;
}

function encodedBytes(dataUrl) {
  const comma = dataUrl.indexOf(",");
  return Math.floor(((dataUrl.length - comma - 1) * 3) / 4);
}

// Say whether the problem is the image, the connection, the sign-in or the website, and that nothing was saved.
export function describeImageProblem(problem, action = "save") {
  const status = problem?.response?.status;
  const detail = problem?.response?.data?.detail;
  const nothing = action === "remove" ? "The image was not removed." : "Nothing was saved.";
  if (status) {
    if (status === 401) return `Your sign-in has expired. Sign in again, then retry. ${nothing}`;
    if (status === 403) return `Your account isn't allowed to change images. ${nothing}`;
    if (status === 413) return `The image is too large to send; use one 5 MB or smaller. ${nothing}`;
    if (typeof detail === "string" && detail.trim()) return `${detail.trim().replace(/\.$/, "")}. ${nothing}`;
    if (status >= 500) return `The server couldn't process the image right now (error ${status}). Try again in a few minutes. ${nothing}`;
    return `The server refused the image (error ${status}). ${nothing}`;
  }
  if (problem?.request || problem?.code === "ERR_NETWORK" || problem?.code === "ECONNABORTED") {
    return `The server couldn't be reached. Check your connection and try again. ${nothing}`;
  }
  return `The website couldn't send the image. This is a problem on our side, not with your image. ${nothing}`;
}

export default function ScoutingImageField({ label, url, shape = "logo", onUpload, onRemove, hint }) {
  const [pending, setPending] = useState(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  // Stored images are served publicly only for active analysts and organizations, so a saved image can fail to load.
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => setUnavailable(false), [url]);
  const input = useRef(null);
  useEffect(() => { setPending(null); setError(""); }, [url]);
  const choose = async (event) => {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file) return;
    try { setError(""); setPending(await prepare(file)); } catch (problem) { setPending(null); setError(problem.message || "That image could not be read."); }
  };
  const run = async (work, action) => { setBusy(true); setError(""); try { await work(); setPending(null); } catch (problem) { setError(describeImageProblem(problem, action)); } finally { setBusy(false); } };
  const current = resolveLBHTMediaUrl(url);
  const shown = pending || current;
  return <div className={`lbht-image-field is-${shape}`}>
    <span className="lbht-image-field__label">{label}</span>
    <div className="lbht-image-field__body">
      <div className="lbht-image-field__preview">{shown && !(unavailable && !pending) ? <img src={shown} alt={pending ? `New ${label.toLowerCase()} preview` : label} onError={pending ? undefined : () => setUnavailable(true)} /> : <span>{unavailable && !pending ? "Saved, not shown" : "No image"}</span>}</div>
      <div className="lbht-image-field__actions">
        {pending ? <>
          <p>Preview of the new image. It is saved only when you confirm.</p>
          <button type="button" className="is-primary" disabled={busy} onClick={() => run(() => onUpload(pending), "save")}>{busy ? "Saving…" : current ? "Replace image" : "Save image"}</button>
          <button type="button" disabled={busy} onClick={() => setPending(null)}>Cancel</button>
        </> : <>
          <button type="button" onClick={() => input.current?.click()}>{current ? "Choose a new image" : "Upload image"}</button>
          {current ? <button type="button" disabled={busy} onClick={() => run(onRemove, "remove")}>Remove</button> : null}
          <small>{hint || "PNG, JPEG or WebP, up to 5 MB."}</small>
        </>}
        <input ref={input} type="file" accept={ACCEPTED.join(",")} hidden onChange={choose} />
        {error ? <p role="alert" className="lbht-image-field__error">{error}</p> : null}
      </div>
    </div>
  </div>;
}
