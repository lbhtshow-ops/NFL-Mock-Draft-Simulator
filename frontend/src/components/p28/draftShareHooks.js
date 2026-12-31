import { useCallback, useEffect, useRef, useState } from "react";
import { createDraftShareImage } from "../../utils/draftShareImage.js";

// Phones and tablets: "Share Draft" goes straight to the device's own share menu with the picture attached.
export const PHONE = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;

export function canSharePicture(picture) {
  try { return Boolean(picture && typeof navigator.share === "function" && navigator.canShare?.({ files: [picture.file] })); } catch { return false; }
}

export const sharePicture = ({ picture, shareText, url }) => navigator.share({ files: [picture.file], title: shareText.subject, text: `${shareText.lead} ${url}` });

// Drawn before it is needed, because devices only open their share menu straight from a tap.
// null while it is drawn, false if it can't be.
export function useDraftPicture({ shareText, year, enabled }) {
  const [picture, setPicture] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    let preview = null;
    createDraftShareImage({ year, classes: shareText.classes }).then((blob) => {
      if (!active) return;
      if (!blob) { setPicture(false); return; }
      const fileName = `lbht-${year}-mock-draft.png`;
      preview = URL.createObjectURL(blob);
      setPicture({ preview, fileName, file: new File([blob], fileName, { type: "image/png" }) });
    }).catch((error) => { console.error("Draft share picture failed", error); if (active) setPicture(false); });
    return () => { active = false; setPicture(null); if (preview) URL.revokeObjectURL(preview); };
  }, [shareText, year, enabled]);
  return picture;
}

export function usePhoneShare({ picture, shareText, createShareLink, openOptions }) {
  const busy = useRef(false);
  const [sharing, setSharing] = useState(false);
  const direct = PHONE && canSharePicture(picture);
  const prepareLink = useCallback(() => { if (direct) createShareLink().catch(() => {}); }, [direct, createShareLink]);
  const shareDraft = async () => {
    if (!direct) { openOptions(); return; }
    if (busy.current) return;
    busy.current = true;
    setSharing(true);
    try {
      await sharePicture({ picture, shareText, url: await createShareLink() });
    } catch (error) {
      // Closing the menu is the member's choice. Anything else (no link, or the tap was too long ago) opens the options.
      if (error?.name !== "AbortError") openOptions();
    } finally {
      busy.current = false;
      setSharing(false);
    }
  };
  return { sharing, prepareLink, shareDraft };
}
