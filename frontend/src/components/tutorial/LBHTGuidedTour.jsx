import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "../../styles/lbht-tutorial.css";

// BETA-07E: lightweight guided tour. Anchored popovers highlight real features found
// by stable `data-tour` identifiers. No dimming overlay; the page stays usable.
// A tour never changes draft data: steps may only switch which panel is visible.

const GAP = 12;
const EDGE = 12;
const MAX_TARGET_WAIT_FRAMES = 36; // ~600 ms of 16 ms polls
const popoverWidth = () => Math.min(380, (document.documentElement.clientWidth || window.innerWidth) - EDGE * 2);

const prefersReducedMotion = () => {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
};

function isVisible(element) {
  if (!element || !element.isConnected) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  const style = window.getComputedStyle(element);
  return style.visibility !== "hidden" && style.display !== "none";
}

function findTarget(target) {
  const names = (Array.isArray(target) ? target : [target]).filter(Boolean);
  for (const name of names) {
    const matches = [...document.querySelectorAll(`[data-tour="${CSS.escape(name)}"]`)];
    const visible = matches.find(isVisible);
    if (visible) return visible;
  }
  return null;
}

// Space the tour must leave free at the bottom (mobile dock, safe area).
function bottomReserve() {
  const dock = document.querySelector(".p28-mobile-dock");
  if (dock && isVisible(dock)) return Math.max(0, window.innerHeight - dock.getBoundingClientRect().top);
  return 0;
}

// Height of a sticky header pinned at the top (mobile on-the-clock bar).
function topReserve() {
  const deck = document.querySelector(".p28-command-deck");
  if (deck && isVisible(deck) && window.getComputedStyle(deck).position === "sticky") {
    const rect = deck.getBoundingClientRect();
    if (rect.top <= 1) return rect.bottom;
  }
  return 0;
}

function computeLayout(targetRect, panel) {
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
  const viewportHeight = window.innerHeight;
  const bottomLimit = viewportHeight - bottomReserve() - EDGE;
  const width = popoverWidth();
  const height = panel?.offsetHeight || 220;
  if (!targetRect) {
    return { width, left: Math.max(EDGE, (viewportWidth - width) / 2), top: Math.max(EDGE, Math.min((viewportHeight - height) / 2, bottomLimit - height)), placement: "center" };
  }
  const left = Math.max(EDGE, Math.min(targetRect.left, viewportWidth - width - EDGE));
  const below = targetRect.bottom + GAP;
  const above = targetRect.top - GAP - height;
  if (below + height <= bottomLimit) return { width, left, top: below, placement: "below" };
  if (above >= EDGE + topReserve()) return { width, left, top: above, placement: "above" };
  // Large targets: overlay the lower part of the target, inside the safe area.
  return { width, left, top: Math.max(EDGE, bottomLimit - height), placement: "inside" };
}

export function LBHTTourPrompt({ open, title, body, onStart, onSkip, startLabel = "Start tour", skipLabel = "Skip for now" }) {
  const headingId = useId();
  const startRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === "Escape") onSkip?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onSkip]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <section className="lbht-tour-prompt" role="dialog" aria-modal="false" aria-labelledby={headingId}>
      <button type="button" className="lbht-tour__close" onClick={onSkip} aria-label="Close tour invitation">×</button>
      <span className="lbht-tour__kicker">QUICK TOUR</span>
      <h2 id={headingId}>{title}</h2>
      <p>{body}</p>
      <div className="lbht-tour__actions">
        <button type="button" className="lbht-tour__secondary" onClick={onSkip}>{skipLabel}</button>
        <button type="button" ref={startRef} className="lbht-tour__primary" onClick={onStart}>{startLabel}</button>
      </div>
    </section>,
    document.body
  );
}

export default function LBHTGuidedTour({ open, steps = [], label = "Guided tour", onFinish, onClose, onSkip }) {
  const [index, setIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const [layout, setLayout] = useState(null);
  const [searching, setSearching] = useState(true);
  const panelRef = useRef(null);
  const headingRef = useRef(null);
  const targetRef = useRef(null);
  const restoreFocusRef = useRef(null);
  const frameRef = useRef(0);
  const fallbackRef = useRef(0);
  const headingId = useId();
  const bodyId = useId();
  const step = steps[index] || null;
  const stepId = step?.id || null;
  const last = index >= steps.length - 1;
  // Parents may rebuild their step list on every render; effects read the latest list
  // through this ref and re-run only when the step itself changes.
  const stepsRef = useRef(steps);
  useEffect(() => { stepsRef.current = steps; });

  // Remember and restore focus around the whole tour.
  useEffect(() => {
    if (!open) return undefined;
    restoreFocusRef.current = document.activeElement;
    setIndex(0);
    return () => {
      const previous = restoreFocusRef.current;
      if (previous && typeof previous.focus === "function" && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  // Position from current layout. Called directly after a step renders, and through
  // a frame-throttled wrapper (with a timer fallback) for scroll and resize.
  const measureNow = useCallback(() => {
    const element = targetRef.current;
    const rect = element && isVisible(element) ? element.getBoundingClientRect() : null;
    setTargetRect(rect ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height, bottom: rect.bottom, right: rect.right } : null);
    setLayout(computeLayout(rect, panelRef.current));
  }, []);
  const measure = useCallback(() => {
    window.cancelAnimationFrame(frameRef.current);
    window.clearTimeout(fallbackRef.current);
    frameRef.current = window.requestAnimationFrame(() => { window.clearTimeout(fallbackRef.current); measureNow(); });
    fallbackRef.current = window.setTimeout(measureNow, 120);
  }, [measureNow]);

  // Prepare the step (switch panels only), then wait briefly for its target.
  useEffect(() => {
    const step = stepsRef.current[index];
    if (!open || !step) return undefined;
    let cancelled = false;
    let frames = 0;
    targetRef.current = null;
    setSearching(true);
    try { step.prepare?.(); } catch { /* a step that cannot prepare falls back to center */ }
    const look = () => {
      if (cancelled) return;
      const target = typeof step.target === "function" ? step.target() : step.target;
      const element = findTarget(target);
      if (element || frames >= MAX_TARGET_WAIT_FRAMES) {
        targetRef.current = element;
        if (element) {
          const rect = element.getBoundingClientRect();
          const top = topReserve();
          const bottom = window.innerHeight - bottomReserve();
          const fits = rect.top >= top && rect.bottom <= bottom;
          if (!fits) element.scrollIntoView({ block: rect.height > bottom - top ? "start" : "center", inline: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
        }
        setSearching(false);
        window.setTimeout(() => { if (!cancelled) measureNow(); }, prefersReducedMotion() ? 0 : 400);
        return;
      }
      frames += 1;
      window.setTimeout(look, 16);
    };
    window.setTimeout(look, 0);
    return () => { cancelled = true; };
  }, [open, index, stepId, measureNow]);

  // Once the step's content is in the DOM, size and place it before paint.
  useLayoutEffect(() => {
    if (open && !searching) measureNow();
  }, [open, index, searching, measureNow]);

  // Follow the target through scrolling, resizing and layout changes.
  useEffect(() => {
    if (!open) return undefined;
    const onChange = () => measure();
    window.addEventListener("resize", onChange);
    window.addEventListener("scroll", onChange, true);
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(onChange) : null;
    if (observer) {
      if (panelRef.current) observer.observe(panelRef.current);
      if (targetRef.current) observer.observe(targetRef.current);
    }
    return () => {
      window.removeEventListener("resize", onChange);
      window.removeEventListener("scroll", onChange, true);
      observer?.disconnect();
      window.cancelAnimationFrame(frameRef.current);
      window.clearTimeout(fallbackRef.current);
    };
  }, [open, index, searching, measure]);

  // Move focus to the step heading so screen readers announce it.
  useLayoutEffect(() => {
    if (open && !searching) headingRef.current?.focus({ preventScroll: true });
  }, [open, index, searching]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") { event.preventDefault(); onClose?.(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !step || typeof document === "undefined") return null;
  const accent = step.accent || "#3d91e8";
  const missing = !searching && !targetRect;
  return createPortal(
    <>
      {targetRect ? <div className="lbht-tour-highlight" aria-hidden="true" style={{ top: targetRect.top - 4, left: targetRect.left - 4, width: targetRect.width + 8, height: targetRect.height + 8, "--lbht-tour-accent": accent }} /> : null}
      <section
        ref={panelRef}
        className={`lbht-tour-popover is-${layout?.placement || "center"}`}
        role="dialog"
        aria-modal="false"
        aria-label={label}
        aria-labelledby={headingId}
        aria-describedby={bodyId}
        style={{ top: layout?.top ?? -9999, left: layout?.left ?? -9999, width: popoverWidth(), visibility: layout && !searching ? "visible" : "hidden", "--lbht-tour-accent": accent }}
      >
        <button type="button" className="lbht-tour__close" onClick={onClose} aria-label="Close tour">×</button>
        <div className="lbht-tour__progress" aria-label={`Step ${index + 1} of ${steps.length}`}>
          <span>Step {index + 1} of {steps.length}</span>
          <ol aria-hidden="true">{steps.map((item, position) => <li key={item.id} className={position === index ? "is-current" : position < index ? "is-done" : ""} />)}</ol>
        </div>
        <h2 id={headingId} ref={headingRef} tabIndex={-1}>{step.title}</h2>
        <div id={bodyId} className="lbht-tour__body">
          {(Array.isArray(step.body) ? step.body : [step.body]).filter(Boolean).map((paragraph, position) => typeof paragraph === "string" ? <p key={position}>{paragraph}</p> : <div key={position}>{paragraph}</div>)}
          {missing && step.unavailable ? <p className="lbht-tour__note">{step.unavailable}</p> : null}
        </div>
        <div className="lbht-tour__actions">
          <button type="button" className="lbht-tour__link" onClick={onSkip || onClose}>Skip tour</button>
          <span />
          <button type="button" className="lbht-tour__secondary" disabled={index === 0} onClick={() => setIndex((value) => Math.max(0, value - 1))}>Back</button>
          {last
            ? <button type="button" className="lbht-tour__primary" onClick={onFinish}>Finish</button>
            : <button type="button" className="lbht-tour__primary" onClick={() => setIndex((value) => Math.min(steps.length - 1, value + 1))}>Next</button>}
        </div>
      </section>
    </>,
    document.body
  );
}
