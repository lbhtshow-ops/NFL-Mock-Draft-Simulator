import { useEffect, useRef, useState } from "react";
import { buildDraftShareLinks } from "../../utils/draftSharing.js";
import { canSharePicture, sharePicture } from "./draftShareHooks.js";

// Opened by "Share Draft" on computers, and on phones that can't open their own share menu. The read-only link
// is created first, so every option is an ordinary link (no blocked pop-ups) and the site adds the picture from it.
// Nothing is posted or sent until the member does it on the site they chose.
export default function P28ShareDialog({ createLink, sitePictureURL, shareText, picture, onClose }) {
  const dialogRef = useRef(null);
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState("");
  const [sitePictureFailed, setSitePictureFailed] = useState(false);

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

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copied.");
    } catch {
      dialogRef.current?.querySelector("input")?.select();
      setNotice("Press Ctrl+C (or tap and hold) to copy the selected link.");
    }
  };
  // Email links can't carry a picture, so it is put on the clipboard as the email opens.
  const copyPicture = () => {
    if (!picture || typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) return;
    navigator.clipboard.write([new ClipboardItem({ "image/png": picture.file })])
      .then(() => setNotice("Picture copied. Paste it into your email to include it."))
      .catch(() => setNotice("To include the picture, save it and attach it to your email."));
  };
  const deviceShare = async () => {
    try {
      await sharePicture({ picture, shareText, url });
    } catch (error) {
      if (error?.name !== "AbortError") setNotice("Your device couldn't open its share menu. Pick an option above or copy the link.");
    }
  };
  const preview = sitePictureFailed ? picture?.preview : url && sitePictureURL(url);

  return <dialog ref={dialogRef} className="p28-share-dialog" aria-labelledby="p28-share-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="p28-share-dialog__body">
      <header><h2 id="p28-share-title">Share this draft</h2><button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close share options">Close</button></header>
      {failed ? <div role="alert"><p>We couldn't create your share link. Your draft is saved.</p><button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button></div>
        : !url ? <p role="status">Creating your link…</p>
          : <>
            <div className="p28-share-dialog__picture">{preview ? <img src={preview} alt="Picture of this draft's picks" onError={() => setSitePictureFailed(true)} /> : <span>{picture === null ? "Making your picture…" : "Picture unavailable"}</span>}</div>
            <div className="p28-share-dialog__options">
              {canSharePicture(picture) ? <button type="button" className="is-primary" onClick={deviceShare}>Share picture</button> : null}
              {buildDraftShareLinks({ url, text: shareText }).map((option) => option.id === "email"
                ? <a key={option.id} href={option.href} onClick={copyPicture}>{option.label}</a>
                : <a key={option.id} href={option.href} target="_blank" rel="noopener noreferrer">{option.label}</a>)}
              {picture ? <a href={picture.preview} download={picture.fileName}>Save picture</a> : <button type="button" disabled>Save picture</button>}
            </div>
            <div className="p28-share-dialog__link"><input type="text" readOnly value={url} aria-label="Draft results link" onFocus={(event) => event.currentTarget.select()} /><button type="button" onClick={copyLink}>Copy link</button></div>
            <p className="p28-share-dialog__note">The site adds this picture from your link, so keep the link in your post. It may only appear once you've posted.</p>
            <p className="p28-share-dialog__note">Anyone with this link can view these results. They can't change your draft.</p>
          </>}
      <p className="p28-share-dialog__notice" role="status">{notice}</p>
    </div>
  </dialog>;
}
