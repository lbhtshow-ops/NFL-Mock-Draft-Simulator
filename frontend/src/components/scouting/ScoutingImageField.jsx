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
  return canvas.toDataURL("image/png");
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
  const run = async (work) => { setBusy(true); setError(""); try { await work(); setPending(null); } catch (problem) { setError(problem?.response?.data?.detail || problem.message || "Upload failed."); } finally { setBusy(false); } };
  const current = resolveLBHTMediaUrl(url);
  const shown = pending || current;
  return <div className={`lbht-image-field is-${shape}`}>
    <span className="lbht-image-field__label">{label}</span>
    <div className="lbht-image-field__body">
      <div className="lbht-image-field__preview">{shown && !(unavailable && !pending) ? <img src={shown} alt={pending ? `New ${label.toLowerCase()} preview` : label} onError={pending ? undefined : () => setUnavailable(true)} /> : <span>{unavailable && !pending ? "Saved, not shown" : "No image"}</span>}</div>
      <div className="lbht-image-field__actions">
        {pending ? <>
          <p>Preview of the new image. It is saved only when you confirm.</p>
          <button type="button" className="is-primary" disabled={busy} onClick={() => run(() => onUpload(pending))}>{busy ? "Saving…" : current ? "Replace image" : "Save image"}</button>
          <button type="button" disabled={busy} onClick={() => setPending(null)}>Cancel</button>
        </> : <>
          <button type="button" onClick={() => input.current?.click()}>{current ? "Choose a new image" : "Upload image"}</button>
          {current ? <button type="button" disabled={busy} onClick={() => run(onRemove)}>Remove</button> : null}
          <small>{hint || "PNG, JPEG or WebP, up to 5 MB."}</small>
        </>}
        <input ref={input} type="file" accept={ACCEPTED.join(",")} hidden onChange={choose} />
        {error ? <p role="alert" className="lbht-image-field__error">{error}</p> : null}
      </div>
    </div>
  </div>;
}
