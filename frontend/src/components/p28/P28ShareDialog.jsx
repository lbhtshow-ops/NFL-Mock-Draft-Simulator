import { useEffect, useMemo, useRef, useState } from "react";
import { buildDraftShareLinks, composeDraftMessage } from "../../utils/draftSharing.js";
import { createDraftShareImage } from "../../utils/draftShareImage.js";

// Opened by "Share Draft". The read-only link is created first, so every option is an ordinary link
// (no blocked pop-ups) and nothing is posted or sent until the member does it on the site they chose.
export default function P28ShareDialog({ createLink, shareText, year, fileName, onClose }) {
  const dialogRef = useRef(null);
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState("");
  const [picture, setPicture] = useState(null); // null while it is drawn, false if it can't be
  const hasPicks = shareText.classes.some((item) => item.picks.length > 0);
  const canUseDeviceShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    let active = true;
    setFailed(false);
    createLink().then((link) => { if (active) setUrl(link); }).catch((error) => {
      console.error("Draft share link failed", error);
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [createLink, attempt]);

  // Made up front, because phones only open their share menu straight from a tap.
  useEffect(() => {
    let active = true;
    let preview = null;
    createDraftShareImage({ year, classes: shareText.classes }).then((blob) => {
      if (!active) return;
      if (!blob) { setPicture(false); return; }
      preview = URL.createObjectURL(blob);
      setPicture({ preview, file: new File([blob], fileName, { type: "image/png" }) });
    }).catch((error) => { console.error("Draft share picture failed", error); if (active) setPicture(false); });
    return () => { active = false; setPicture(null); if (preview) URL.revokeObjectURL(preview); };
  }, [shareText, year, fileName]);
  const canSharePicture = useMemo(() => {
    try { return Boolean(picture && canUseDeviceShare && navigator.canShare?.({ files: [picture.file] })); } catch { return false; }
  }, [picture, canUseDeviceShare]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copied.");
    } catch {
      dialogRef.current?.querySelector("input")?.select();
      setNotice("Press Ctrl+C (or tap and hold) to copy the selected link.");
    }
  };
  const message = composeDraftMessage(shareText);
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(`${message} ${url}`);
      setNotice("Picks and link copied.");
    } catch {
      setNotice("Your browser blocked copying. Pick an option above or use the link.");
    }
  };
  const deviceShare = async (files) => {
    try {
      await navigator.share(files ? { files, title: shareText.subject, text: `${shareText.lead} ${url}` } : { title: shareText.subject, text: message, url });
    } catch (error) {
      if (error?.name !== "AbortError") setNotice("Your device couldn't open its share menu. Pick an option above or copy the link.");
    }
  };

  return <dialog ref={dialogRef} className="p28-share-dialog" aria-labelledby="p28-share-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="p28-share-dialog__body">
      <header><h2 id="p28-share-title">Share this draft</h2><button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close share options">Close</button></header>
      {failed ? <div role="alert"><p>We couldn't create your share link. Your draft is saved.</p><button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>
        : !url ? <p role="status">Creating your link…</p>
          : <>
            {hasPicks ? <div className="p28-share-dialog__picture">
              <span>{picture ? <img src={picture.preview} alt="Picture of this draft's picks and grade" /> : picture === null ? "Making your picture…" : "Picture unavailable"}</span>
              <div>
                {canSharePicture ? <button type="button" onClick={() => deviceShare([picture.file])}>Share picture</button> : null}
                {picture ? <a href={picture.preview} download={fileName}>Save picture</a> : <button type="button" disabled>Save picture</button>}
                <button type="button" onClick={copyText}>Copy picks as text</button>
              </div>
            </div> : null}
            <div className="p28-share-dialog__options">
              {buildDraftShareLinks({ url, text: shareText }).map((option) => <a key={option.id} href={option.href} {...(option.id === "email" ? {} : { target: "_blank", rel: "noopener noreferrer" })}>{option.label}</a>)}
              {canUseDeviceShare ? <button type="button" onClick={() => deviceShare()}>More apps…</button> : null}
            </div>
            <div className="p28-share-dialog__link"><input type="text" readOnly value={url} aria-label="Draft results link" onFocus={(event) => event.currentTarget.select()} /><button type="button" onClick={copyLink}>Copy link</button></div>
            <p className="p28-share-dialog__note">Posts start with your picks filled in, and short posts may leave some out. Facebook only accepts the link, so add the picture or paste the picks there.</p>
            <p className="p28-share-dialog__note">Anyone with this link can view these results. They can't change your draft.</p>
          </>}
      <p className="p28-share-dialog__notice" role="status">{notice}</p>
    </div>
  </dialog>;
}
