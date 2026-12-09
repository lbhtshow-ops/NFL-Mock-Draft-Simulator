# Canonical Weekly Draft Order Handoff

Use the existing weekly Draft Order implementation; do not create a competing FIE refresh path.

- Default branch: `fid-persistence-v1.0.1`
- Activated workflow commit: `f1f3ffb3c4ffe8bf3890d7df7ca45ad2ee699443`
- Workflow: `.github/workflows/draft-order-weekly-refresh.yml`
- Acquisition/generation: `frontend/scripts/updateDraftOrderSnapshot.mjs`
- Validation: `frontend/scripts/validateDraftOrderSnapshot.mjs`
- Ordering service: `frontend/src/engines/draftOrder/DynamicNFLDraftOrderService.js`
- Publication: `CurrentDynamicDraftOrderSnapshot.js` and `.json`
- Production consumer: `GET https://lbht-mds-api.onrender.com/draft-order/current`
- Active snapshot: `2027-2026-12-07`, through Week 13 / 2026-12-07
- Schedule: Tuesday 10:00 AM America/New_York, implemented with paired UTC crons and one Eastern-offset gate.

FIE Phase 3 may read the canonical publication or backend endpoint. It must not add another scheduled workflow, draft-order engine, snapshot owner or backend cache. Preserve projected/final status, source/freshness metadata, real-world ownership, validator failure behavior and last-known-good recovery.
