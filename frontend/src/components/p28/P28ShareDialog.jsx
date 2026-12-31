import { useEffect, useRef, useState } from "react";
import { buildDraftShareLinks } from "../../utils/draftSharing.js";

// Opened by "Share Draft". The read-only link is created first, so every option is an ordinary link
// (no blocked pop-ups) and nothing is posted or sent until the member does it on the site they chose.
export default function P28ShareDialog({ createLink, shareText, onClose }) {
  const dialogRef = useRef(null);
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState("");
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

  const copy = async (event) => {
    const field = event.currentTarget.parentElement.querySelector("input");
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copied.");
    } catch {
      field?.select();
      setNotice("Press Ctrl+C (or tap and hold) to copy the selected link.");
    }
  };
  const deviceShare = async () => {
    try {
      await navigator.share({ title: shareText.subject, text: shareText.message, url });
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
            <div className="p28-share-dialog__options">
              {buildDraftShareLinks({ url, ...shareText }).map((option) => <a key={option.id} href={option.href} {...(option.id === "email" ? {} : { target: "_blank", rel: "noopener noreferrer" })}>{option.label}</a>)}
              {canUseDeviceShare ? <button type="button" onClick={deviceShare}>More apps…</button> : null}
            </div>
            <div className="p28-share-dialog__link"><input type="text" readOnly value={url} aria-label="Draft results link" onFocus={(event) => event.currentTarget.select()} /><button type="button" onClick={copy}>Copy link</button></div>
            <p className="p28-share-dialog__note">Anyone with this link can view these results. They can't change your draft.</p>
          </>}
      <p className="p28-share-dialog__notice" role="status">{notice}</p>
    </div>
  </dialog>;
}
