# V25.7 final design: server-stored draft grades

**Status:** draft for owner review, 2026-12-18. Nothing here is built, migrated, deployed or activated.

**Builds on:**
- `docs/v256-release/EVALUATION_PERSISTENCE_ARCHITECTURE.md`, approved in principle 2026-12-14. Its §6 owner requirements are binding.
- `docs/v256-release/v257-evaluation-hardening.diff`: the hardening patch, 33 checks, not applied.

**Purpose:** this is the "final design" the 2026-12-14 approval asked for before any implementation is authorized.

## 1. In short

- **When the grade is made:** a draft's grade is made once, by the server, from the draft as it stood when it was completed. It is stored and shown the same on every device and in shared links. It never changes afterwards.
- **What happens at completion:** the draft's inputs are saved when the last pick is made, and grading runs a moment later. Completing a draft does not wait for the grade.
- **Older drafts:** they keep what they have.
  - A grade saved in a member's browser stays and is labelled "saved on this device".
  - A draft with no saved grade shows "This draft's original grade isn't available."
  - Nothing old is regraded unless the member asks, and a requested grade is labelled and kept separate from the original.
- **What it costs:** no new paid service. Storage per draft is about 2–3 KB, plus about 12 KB per player-inventory version, which is shared by all drafts.
- **Model 2.3:** V25.7 grades with model 2.2, the current live model. Model 2.3 comes in the next release on top of this foundation. See decision D3 for the alternative.

## 2. What was measured (2026-12-18)

| Item | Result |
|---|---|
| Grading code alone (models 2.2 and 2.3, board ranks, public team needs) as one server file | **298 KB.** Loads in 7–8 ms and grades a seven-pick class in 2 ms. Uses 64 MB of memory under Node 24. |
| Same, including the War Room team-intelligence engine (how the browser gets model 2.2's team needs today) | **10.6 MB, and not self-contained:** one module loads a file at runtime, so it fails outside the app. |
| Player inventory used for board ranks (442 rows) | 92 KB, or **12 KB compressed** |
| One draft's record (picks, owners, trades) | About 19 KB, or **2–3 KB compressed** |
| Drafts in production with a server grade | 0. The `draft_evaluation_snapshots` table exists and is empty. The frontend has no route to it. |

**Consequence:** the server must not run the War Room engine. Model 2.2's team needs are therefore built into a **team-needs table at release time**, one row set per team.
- A test proves the table matches what the browser computes for all 32 teams.
- The server file stays small and self-contained.

## 3. What is stored, where, and for how long (§6.1 "reproducible inputs, not just hashes")

| Input | Where it lives | Kept |
|---|---|---|
| Grading code: models 2.2 and 2.3, consensus board data, prospect grading data, team-needs table | A versioned file committed to the repository: `backend/evaluator/bundles/evaluator-<model>-<sha12>.mjs`. Each release adds a file and never edits an old one. | Permanently (git history). A grade names its exact file by SHA-256. |
| Player inventory used for board ranks | New table `evaluation_inventory_sets`: the compressed rows, keyed by their SHA-256, insert-only. Drafts completed against the same inventory share one row. | As long as any stored grade refers to it |
| The draft at completion | New table `draft_evaluation_inputs`, one row per completed draft identity. Contents: picks (pick id, round, overall, team, original team, player), controlled teams, the current run's trades with their assets, the restart epoch, the draft year, the evaluator file SHA and the inventory SHA. | As long as the draft exists (deleted with the draft) |
| The grade itself | `draft_evaluation_snapshots`, the existing table plus new columns (§4) | As long as the draft exists |
| Integrity hashes | SHA-256 of the inputs, the evaluator file and the stored grade | Used only for checking. The record itself is always the inputs above. |

**Re-running a grade later:** load the named evaluator file, the inventory set and the draft inputs, then run. The result must equal the stored grade byte for byte. An automated test does this for a fixed set of drafts.

**Weekly data refresh:** consensus-board and team-needs updates change the evaluator file.
- The weekly workflow rebuilds it and commits a new bundle file.
- The backend serves the newest file for new completions.
- Grades already stored keep naming the file they were made with.

## 4. Database changes (one additive migration, existing rows unaffected)

**`mock_drafts`**
- `completed_at` (timestamp, nullable). The server sets it once, in the same transaction that saves the final pick. Never sent by a client.

**New `evaluation_activations`**
- One row per activation: `name` (`V25.7`), `activated_at` (server time) and `activated_by`.
- It's written once by an explicit owner step after deployment, never by a deploy itself.
- **Rule:** a draft is "post-activation" only if `completed_at >= activated_at`. Drafts finished during the deployment window, before the owner step, count as pre-activation. That is unambiguous (§6.3).

**New `evaluation_inventory_sets`**
- Columns: `sha256` (primary key), `rows_gzip` (bytes), `row_count` and `created_at`. Insert-only.

**New `draft_evaluation_inputs`**
- Columns: `id`, `mock_draft_id` (deleted with the draft), `identity_sha256` (the server-derived identity of selections, epoch, controlled teams and current trades), `record_gzip`, `inventory_sha256`, `evaluator_sha256`, `team_context_version` and `captured_at`.
- Unique on (`mock_draft_id`, `identity_sha256`).

**`draft_evaluation_snapshots` (existing, 0 rows): new columns**
- `provenance`: `SERVER_VERIFIED`, `MEMBER_BROWSER_ORIGINAL` or `CURRENT_MODEL_REQUEST`.
- `methodology_version`: for example `LBHT-DRAFT-EVALUATION-2.2.0`.
- `evaluator_sha256`.
- `inputs_id`, pointing to `draft_evaluation_inputs`.
- `team_context_version`.
- `status`: `READY` or `FAILED`, plus `attempts` and `last_error_code`.

**Uniqueness (first write wins, enforced by PostgreSQL)**
- One `SERVER_VERIFIED` grade per (draft, identity).
- One `MEMBER_BROWSER_ORIGINAL` per (draft, identity).
- One `CURRENT_MODEL_REQUEST` per (draft, identity, methodology).
- These are partial unique indexes. Writes use insert … on conflict do nothing, then read back the winner.

**Downgrade:** drops only the new columns and tables. It's rehearsed both ways on a disposable cluster, with the protected-table compare passing, before production.

## 5. How a grade is made

1. **The final pick is saved (existing request).** In the same transaction, the server:
   - sets `completed_at`;
   - captures the draft record and the inventory set;
   - writes `draft_evaluation_inputs`.

   No grading happens yet, so the response returns as fast as today plus one insert (target: under 150 ms added, 95th percentile, measured in Auto mode before and after; §6.4).
2. **After the response is sent,** a background task runs the evaluator in a separate process:
   - input on stdin, result on stdout;
   - **10-second timeout**, after which the process is killed;
   - memory capped at 256 MB.

   On success it stores a `SERVER_VERIFIED` grade. On failure it stores nothing partial: it records `FAILED`, an error code and the attempt count.
3. **Retry:** the next Results view of an ungraded completed draft queues another attempt. Retries back off 1, 5, then 30 minutes, with at most 5 attempts. After that, Results says the grade isn't ready, and a draft can still be graded later.
4. **Results page:**
   - **Grade stored:** shown as the LBHT grade.
   - **Being made:** "Your grade is being prepared." The page re-checks every 3 seconds for up to 60 seconds.
   - **Pre-activation draft:** the older-draft rules apply (§7).
5. **Who can create a grade:**
   - Only the trusted server process creates `SERVER_VERIFIED` grades. Clients never submit scores for them.
   - Over HTTP, only the draft's owner may save a `MEMBER_BROWSER_ORIGINAL` or request a `CURRENT_MODEL_REQUEST`. Administrators can read but never write. This is the hardening patch's ownership rule.

## 6. Running the grader on the server (§6.9; the choice is made only after the probe)

**Option A: Node.js in a separate process, inside the existing Render service (preferred)**
- Needs Node 18 or later on the service. The probe checks whether it's there.
- If it's missing, the build step installs a pinned Node binary into the service image. That's free but adds about 45 MB to the build.

**Option B: a V8 engine embedded in Python (the `mini-racer` package; fallback)**
- Needs no Node, and gives the same result from the same file.
- Adds a native package of about 30 MB that has to be vetted and kept updated.

**The probe** (needs owner authorization; read-only, changes no data):
- **What it reports:** Node version, CPU count, memory limit and free memory, and the time to load and run the evaluator on a fixture draft.
- **What it tests:** a forced timeout and a forced out-of-memory, checking that nothing is stored and the service stays healthy.
- **How it runs:** two ways are possible, and the owner picks:
  - Render's Shell, if the plan allows it;
  - a one-off build log line plus a temporary owner-only diagnostic route, removed in the same release.
- **When:** results are recorded in this document before A or B is chosen.

## 7. Older drafts and shared links (§6.6–6.8)

**Draft completed before activation, and this browser has the grade it saved**
- Shown with: "This grade was saved on this device when the draft was first viewed. It hasn't been verified by LBHT."
- It's uploaded once, by the owner's browser, as `MEMBER_BROWSER_ORIGINAL`, so the owner sees it on other devices with the same label. It's never relabelled as verified.

**Draft completed before activation, with no saved grade anywhere**
- Shown: "This draft's original grade isn't available."
- No grade is calculated automatically. A button offers "Grade this draft with the current model."
- The result is stored as `CURRENT_MODEL_REQUEST` and labelled "Graded today with the current model, at your request."

**Draft completed after activation**
- Only the `SERVER_VERIFIED` grade is shown as the LBHT grade.

**Current-model grade on any draft**
- Kept and shown separately from the original. It never replaces it or appears as it.
- This is also how model 2.3 can be offered on older drafts later (the "opt-in second grade" option).

**Shared links**
- Show the `SERVER_VERIFIED` grade only. Unverified browser grades and requested regrades are not shown in shared views (decision D2).

**Draft 177**
- Its original browser grade is preserved under the first rule. Nothing recalculates it.

**Wording**
- Member-facing text never uses "snapshot", "provenance" or "engine" (§6.7).

## 8. Frontend changes

- The API allow-list adds the snapshot routes: read, owner upload of the browser original, and owner request for a current-model grade.
- The Results page stops grading in the browser for post-activation drafts. It reads the server grade or shows "being prepared".
- The Results page shows the three labels in §7, plus the opt-in current-model grade.
- Shared Results read only the verified grade.
- Model 2.2 in the browser stays, used only for the rules in §7 and the preview pages. It's identical to the server file, which the golden test proves.

## 9. Tests and acceptance (adds to the eight criteria of 2026-12-14)

1. **Golden comparison:** for a fixed set of saved drafts, the server file's grade equals the browser's byte for byte. The team-needs table also equals the browser's needs for all 32 teams.
2. **Reproducibility:** re-running from stored inputs reproduces every stored grade.
3. **Hardening:** the patch's 33 checks pass on SQLite, extended for provenance and status.
4. **Concurrency on PostgreSQL:**
   - Run on a disposable local cluster (the existing rehearsal setup, not `lbht-members-platform`), with real parallel sessions.
   - Cases: two completions at once, a completion racing a Results view, and two browser-original uploads at once.
   - In every case there's exactly one winner and no partial row.
5. **Failure handling:** grader crash, timeout and out-of-memory each leave no grade, record the failure and allow a later retry.
6. **Speed:** Auto-mode completion time before and after stays within the 150 ms budget.
7. **Labels:**
   - each of the three older-draft cases shows the right wording;
   - shared links never show an unverified grade;
   - existing approved desktop and mobile layouts are preserved.
8. **Migration rehearsal:** upgrade and downgrade on a disposable cluster, with the protected-table compare passing.

## 10. Order of work and approvals

| Step | What | Needs |
|---|---|---|
| 1 | Approve this design (decisions D1–D5 below) | Owner |
| 2 | Build locally:<br>- evaluator file and team-needs table<br>- migration<br>- background grading<br>- frontend labels<br>- all tests | Implementation authorization |
| 3 | Render probe; choose A or B | Owner authorization for the probe |
| 4 | Rehearse the migration and concurrency on a disposable PostgreSQL cluster | None beyond step 2 (local only) |
| 5 | Backend deploy plus migration, then frontend deploy, with persistence still off | Owner authorization per production step |
| 6 | Activation: the owner step writes the `evaluation_activations` row | Owner |
| 7 | Model 2.3 release: new drafts graded with 2.3; opt-in 2.3 grade for older drafts | Separate authorization |

**Rollback:** setting the server flag `EVALUATION_SERVER_GRADING=off` returns Results to today's browser behaviour. Stored grades are kept, and nothing is deleted.

## 11. Decisions for the owner

- **D1: Grader runtime.** Option A (Node, preferred) or B (embedded V8), chosen after the probe. Also how to run the probe: Render Shell, or a temporary owner-only diagnostic route.
- **D2: Shared links.** Show the verified grade only (recommended), or also show unverified browser grades with the "not verified" label.
- **D3: Which model V25.7 activates with.**
  - Model 2.2, as planned. This keeps the golden-comparison criterion and leaves 2.3 for the next release (recommended).
  - Or activate with model 2.3 directly for post-activation drafts. Members see better grades sooner, but the golden test then covers 2.3 only.
- **D4: Retention.** Grade inputs are kept as long as the draft exists, as proposed. Alternatively, set a fixed limit such as 3 years.
- **D5: Completion-time budget.** 150 ms added at the 95th percentile, as proposed, or another figure.
