# V25.7 final design: server-stored draft grades

**Status:** revision 2, 2026-12-18. The owner approved the architecture and decisions D1–D5 (§11) and asked for four clarifications before implementation approval. They are answered in §5 (jobs survive restarts), §5.4 (memory protection), §8.1 (rollback never regrades) and §3.1 (weekly updates). Nothing here is built, migrated, deployed or activated.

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

### 3.1 Weekly intelligence updates (owner clarification 4)

New rankings and team needs reach grading with no extra manual work, and historical grades can't be touched.

**1. Built automatically.** The existing weekly workflow (`fie-weekly-data-update.yml`) already refreshes data and opens one pull request that the owner merges. It gains four steps in the same run:
- Rebuild the team-needs table and the evaluator file from the refreshed data.
- Run the golden test: the new file must give the same grade as the browser code for a fixed set of drafts, and its team-needs table must match the browser for all 32 teams.
- Write the new file as `backend/evaluator/bundles/evaluator-<model>-<sha12>.mjs.gz` (about 80 KB compressed) and point `backend/evaluator/current.json` at it. That pointer lists the file's SHA-256, model version, consensus-board date and team-needs week.
- Add a line to the pull request summary: "Grading data updated: board dated X, team needs through week Y."

**2. No new manual step.** Merging the weekly pull request, which the owner already does, is the only action. The data goes live with the normal release.

**3. If a check fails,** the workflow publishes no new evaluator file and says so in the pull request. Grading keeps using the last good file, so nothing breaks and nothing needs fixing by hand.

**4. Old files are never edited or deleted.** A repository check rejects any change that edits or removes an existing bundle file. Every stored grade and every waiting job names its exact file by SHA, so a draft finished last month is graded, or re-checked, with last month's data. That holds even if the job runs after a new deploy.

**5. Storage:** about 80 KB a week, or roughly 4 MB a year, in the repository.

The backend loads a bundle file only after checking its SHA-256 against the name recorded for the draft.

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
- Unique on (`mock_draft_id`, `identity_sha256`, `job_kind`, `methodology_version`). A completed draft has one ORIGINAL row; a later current-model request adds its own row, with inputs captured when it is requested.
- Also holds the durable grading job: `job_kind` (`ORIGINAL` or `CURRENT_MODEL_REQUEST`), `job_state`, `attempts`, `next_attempt_at`, `lease_owner`, `lease_expires_at` and `last_error_code`.
- Index on (`job_state`, `next_attempt_at`) (§5.2).

**`draft_evaluation_snapshots` (existing, 0 rows): new columns**
- `provenance`: `SERVER_VERIFIED`, `MEMBER_BROWSER_ORIGINAL` or `CURRENT_MODEL_REQUEST`.
- `methodology_version`: for example `LBHT-DRAFT-EVALUATION-2.2.0`.
- `evaluator_sha256`.
- `inputs_id`, pointing to `draft_evaluation_inputs`.
- `team_context_version`.
- (Job state lives on `draft_evaluation_inputs`; see below.)

**Uniqueness (first write wins, enforced by PostgreSQL)**
- One `SERVER_VERIFIED` grade per (draft, identity).
- One `MEMBER_BROWSER_ORIGINAL` per (draft, identity).
- One `CURRENT_MODEL_REQUEST` per (draft, identity, methodology).
- These are partial unique indexes. Writes use insert … on conflict do nothing, then read back the winner.

**Downgrade:** drops only the new columns and tables. It's rehearsed both ways on a disposable cluster, with the protected-table compare passing, before production.

## 5. How a grade is made

### 5.1 At completion (the member never waits)
1. **The final pick is saved (existing request).** In the same transaction, the server:
   - sets `completed_at`;
   - captures the draft record and the inventory set;
   - writes `draft_evaluation_inputs` with job state `PENDING`.

   The job and the draft are saved together, or neither is. No grading happens in the request, so the response returns as fast as today plus one insert (target: under 150 ms added, 95th percentile; decision D5).
2. **The grading worker,** a background loop inside the backend process, picks up the job within seconds (§5.2).
3. **Results page:**
   - **Grade stored:** shown as the LBHT grade.
   - **Job waiting or running:** "Your grade is being prepared." The page re-checks every 3 seconds for up to 60 seconds, then says the grade will be ready shortly and that the member can come back later.
   - **Pre-activation draft:** the older-draft rules apply (§7).

   Nothing on the page starts or restarts grading.

### 5.2 Jobs survive restarts and deployments (owner clarification 1)
The job list lives in PostgreSQL, not in the server's memory. A restart, deployment, crash or Render spin-down loses nothing.

**Job columns on `draft_evaluation_inputs`**
- `job_state`: `PENDING`, `RUNNING`, `READY` or `FAILED`.
- `attempts`.
- `next_attempt_at`.
- `lease_owner` and `lease_expires_at`.
- `last_error_code`.

**Claiming a job**
- The worker claims one job at a time: the oldest `PENDING` job whose `next_attempt_at` has passed, or any `RUNNING` job whose lease has expired.
- It uses `SELECT … FOR UPDATE SKIP LOCKED`, so even two server instances can never grade the same job at once.
- A claim sets a 60-second lease.

**Finishing a job**
- In one transaction, the worker:
  - stores the `SERVER_VERIFIED` grade (insert, or nothing if one already exists);
  - marks the job `READY`.
- If the server dies mid-job, the lease expires and the job is picked up again. A grade is never half-written: it's either stored whole or not at all.

**When the worker starts and checks for work**
- On every server start, the worker resumes leftover jobs immediately. Members don't need to reopen anything.
- While running, it checks for new work every 5 seconds.
- If Render has put the service to sleep, waiting jobs resume the moment it wakes. Any request wakes it, including the existing keepalive.

**Retries**
- A failed attempt (crash, timeout, out of memory) stores nothing and records an error code.
- The job retries after 1 minute, then 5, 30 and 120. After 5 failed attempts it's marked `FAILED`.
- Results then says the grade isn't available yet. A `FAILED` job can be retried by redeploying a fix, or by the owner's maintenance command, without any member action.

**Grading uses the data recorded at completion.** A job runs with the evaluator file and the inventory recorded at completion, even if it runs after a later weekly update (§3.1).

### 5.3 Who can create a grade
- Only the worker creates `SERVER_VERIFIED` grades. Clients never submit scores for them.
- Over HTTP, only the draft's owner may save a `MEMBER_BROWSER_ORIGINAL` or request a `CURRENT_MODEL_REQUEST`. Administrators can read but never write. This is the hardening patch's ownership rule.
- A current-model request goes through the same job queue.

### 5.4 Protecting server memory (owner clarification 3)
A burst of completions makes the queue longer. It never makes the server do more work at once.

- **One grade at a time per server.** The worker processes jobs one after another, never in parallel. Each grade takes about 2 ms, so throughput is several hundred drafts a minute.
- **One reused grader process.** It loads each evaluator file once (about 8 ms) and keeps at most two versions in memory. It restarts itself after 500 jobs, or after any timeout or error, so memory can't creep up.
- **A hard memory cap for the grader.**
  - Node's heap is limited to 128 MB (`--max-old-space-size=128`), and the process is killed if its total memory passes 192 MB.
  - It measured 64 MB in testing.
  - With option B (embedded V8), the same caps apply to the V8 isolate.
- **A 10-second limit per grade.** After that the process is killed, the job is retried later and nothing is stored.
- **Waiting for headroom.** Before each job, the worker reads the service's memory limit and current use from the container. If free memory is under 200 MB, it waits 15 seconds and checks again. The Render probe sets the final threshold.
- **The completion request stays light.** It only compresses about 20 KB of draft data and writes one row.
- **Load test.** 50 simulated drafts completing within 10 seconds must all be graded, with:
  - the backend's memory staying under 75% of the Render limit;
  - no failed completion requests;
  - the 150 ms completion budget holding.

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

### 8.1 Rollback never regrades a draft (owner clarification 2)
The server flag `EVALUATION_SERVER_GRADING=off` **only pauses the worker.** New jobs still queue, and they're graded when the flag is turned back on. Nothing else changes:

- **Stored grades are always shown.** Reading stored grades never depends on the flag.
- **The server tells the page which rules apply.** The Results page decides what to show from two facts the server sends for each draft:
  - whether the draft was completed before or after activation (`completed_at` vs `activated_at`);
  - whether a verified grade exists.

  It never decides from the flag, a browser setting or the page's own clock.
- **Drafts completed after activation are never graded in the browser,** whatever the flag says. Without a verified grade, the page shows "Your grade is being prepared" or "isn't available yet". It never shows a browser-made grade.
- **Server unreachable:** the page shows a retry message and computes nothing.
- **Removed, not switched off.** V25.7 deletes the browser path that grades post-activation drafts; it isn't hidden behind a setting. Turning the flag off can't bring it back.
- **Rolling back the frontend.** Rolling the whole frontend back to V25.6 would bring back the old page, which grades in the browser. The backend can't block that page, because it reads the same draft endpoints the Draft Room uses. So:
  - The release checklist forbids a frontend rollback to a pre-V25.7 version once the activation step has been taken. Problems are fixed forward, and the server flag covers grading problems.
  - The V25.7 frontend goes live, and is checked, **before** activation (§10 steps 5–6). That way a frontend problem found at that stage can still be rolled back safely.
  - Even then, a grade made by the old page would stay in that one browser. It could never be stored or shown as a verified LBHT grade, because only the worker creates those.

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
9. **Jobs survive restarts (clarification 1):** on the disposable cluster:
   - Stop the server between capture and grading, and in the middle of a job.
   - On restart, every job finishes with exactly one grade, and no Results page has to be opened.
   - Two workers running at once never grade the same job.
10. **Memory under load (clarification 3):**
    - 50 drafts complete within 10 seconds. All are graded, backend memory stays under 75% of the Render limit, and no completion request fails.
    - A grader forced past its memory cap is killed, and the job retries.
11. **Rollback never regrades (clarification 2):**
    - With the flag off, post-activation drafts show their stored grade or "being prepared", and the browser grades nothing.
    - With the server unreachable, nothing is graded either.
    - The test also confirms the browser code has no path that grades a post-activation draft.
12. **Weekly pipeline (clarification 4):**
    - The workflow rebuilds the evaluator file and runs the golden test.
    - A forced test failure publishes no file.
    - The repository check rejects an edit to, or deletion of, an existing bundle file.
    - A job captured before a weekly update is graded with the earlier file.

## 10. Order of work and approvals

| Step | What | Needs |
|---|---|---|
| 1 | Approve this design (decisions D1–D5 below) | Owner |
| 2 | Build locally:<br>- evaluator file and team-needs table<br>- migration<br>- durable grading worker and job queue<br>- frontend labels<br>- all tests | Implementation authorization |
| 3 | Render probe; choose A or B | Owner authorization for the probe |
| 4 | Rehearse the migration and concurrency on a disposable PostgreSQL cluster | None beyond step 2 (local only) |
| 5 | Backend deploy plus migration, then frontend deploy, with persistence still off | Owner authorization per production step |
| 6 | Activation: the owner step writes the `evaluation_activations` row | Owner |
| 7 | Model 2.3 release: new drafts graded with 2.3; opt-in 2.3 grade for older drafts | Separate authorization |

**Rollback:** setting the server flag `EVALUATION_SERVER_GRADING=off` pauses grading. Jobs keep queueing, stored grades keep showing, and no draft is ever regraded in the browser (§8.1). After activation, the frontend is fixed forward, never rolled back to a pre-V25.7 version.

## 11. Owner decisions (recorded 2026-12-18)

| Decision | Owner's choice |
|---|---|
| D1: Grader runtime | Node.js (option A), pending the Render probe. Option B only if the probe shows Node can't run there. How the probe runs is still to be chosen. |
| D2: Grades on shared links | Verified LBHT grades only |
| D3: First model | Model 2.2, followed by model 2.3 in its own release |
| D4: Retention | Grading inputs kept as long as the draft exists |
| D5: Completion-time budget | 150 ms added at the 95th percentile |

**Owner clarifications (answered in this revision):**
- Jobs survive restarts and deployments without members reopening Results (§5.2).
- Rollback never regrades a verified draft in the browser (§8.1).
- Server memory is protected when many drafts complete at once (§5.4).
- Weekly updates are automatic and never touch historical grades (§3.1).

**Still open:** how the Render probe runs (Render Shell, or a temporary owner-only diagnostic route), and implementation authorization (§10 step 2).

## 12. Local results (2026-12-18, before the Render probe)

Measured on the owner's Windows machine against a disposable local PostgreSQL server, with the real backend, request gate, grading worker and Node grader (`backend/tests/test_v257_completion_load.py`). Render's numbers come from the probe (§6); these are a guide only.

| Test | Result |
|---|---|
| 50 final picks within 10 s (§5.4, test 10) | All 50 requests succeeded. Completion 95th percentile: 19–24 ms without capture, 52–67 ms with capture, so capture adds 34–49 ms (budget 150 ms). All 50 graded 2.5–3.3 s after the last pick. |
| 50 final picks at the same instant (beyond the design's case) | All succeeded and all were graded within about 4 s. Completion 95th percentile 0.64–0.70 s without capture and 1.35–1.6 s with capture. Here time is set by how much one process can do: capture costs about 20 ms of processing per completed draft. |
| Peak memory | 108 MB backend (including the test client) plus 81 MB grader: 189 MB, 37% of a 512 MB service. |
| Grader past its memory cap | Killed; nothing stored; job retried and graded. |
| Grader over its memory limit | Replaced after the job; grade kept. |
| Weekly update (§3.1, test 12) | A job captured before an update is graded with the earlier grader, a later job with the new one. A forced check failure publishes nothing. Edits, deletions and misnamed grader files are rejected (`frontend/scripts/v257/runWeeklyGradingChecks.mjs`). |

## 13. Render probe (2026-12-18, run by the owner in the Render Shell; read-only)

| Item | Render | Local (§12) |
|---|---|---|
| Node | v24.24.0, provided by Render (`/home/render/systemnodewrappers/node`) | v24.21.0 |
| Memory limit | 512 MB (cgroup v2) | — |
| Memory in use at idle | 117 MB (peak since start 153 MB); 395 MB free | — |
| CPU allowance | 0.5 CPU (`cpu.max` 50000/100000); 8 CPUs visible | 12 CPUs |
| CPU benchmark | 91.4 ms | 20.7 ms (Render about 4.4 times slower) |
| Node start-up | 62 ms | 54 ms |
| Runaway Node process | Stopped on time | Stopped on time |
| Node over a 32 MB heap cap | Stopped by the cap in 0.8 s; service unaffected (149 MB in use after) | Stopped |

What this means for V25.7:
- Server grading can run on the current service: Node is present, and the worker's limits (128 MB heap, 192 MB memory, 10 s timeout) work there.
- Memory: about 117 MB idle plus about 80 MB grader is about 200 MB, under the 75% line (384 MB); the backend's own peak under load on Render is still to be measured.
- Speed: scaled by 4.4, grading 50 drafts would take about 13 s instead of 3 s (well inside the 10 s grader timeout per draft). Capture's added time (34–49 ms locally) scales to roughly 150–215 ms, at or over the 150 ms budget (D5). Before deployment, capture should do less work in the request (done: §14).

## 14. Capture moved out of the final pick (2026-12-18, after the Render probe)

Changes to §5.1 and §5.2, made because Render gives the service half a CPU (§13):
- **Final pick:** the request now only sets `completed_at` and writes one small `evaluation_capture_requests` row. That row fixes the grader (model, grader file SHA-256, team-needs version) at completion.
- **Worker, first step:** while `EVALUATION_SERVER_CAPTURE=on` (whether or not grading is on), the worker captures each waiting draft exactly as before (inventory, draft record, grading job), using the grader fixed at completion.
  - A draft restarted before that point is marked SUPERSEDED and not captured.
  - A pick saved again after completion re-arms the same row.
  - A failed capture is retried after 1, 5, 30 and 120 minutes, then marked FAILED, and the Results page says the grade isn't available.
  - While a row is waiting, the Results page says the grade is being prepared.
- **Members first:**
  - Before each capture or grade, the worker waits until no request has been in the application for 0.25 s, for at most 5 s. Under constant traffic it still does one piece of work every 5 s.
  - The Node grader runs at lower CPU priority.
  - The worker starts as soon as a capture row is committed; it doesn't wait for its 5 s poll.
- The migration (`c4e6a8f0b2d7`, not yet applied anywhere) gains the `evaluation_capture_requests` table, with the same Data API protection as the other V25.7 tables.

Load test after the change (`backend/tests/test_v257_completion_load.py`). The Render-speed runs use `V257_EMULATE_RENDER=1`, which caps the test process and the grader at the probe's CPU with a Windows job object. That cap is approximate: Windows applies it over long intervals, so short bursts run faster than on Render and sustained work is cut off in coarser steps.

| 50 final picks | Added at the 95th percentile | All graded after the last pick |
|---|---|---|
| Within 10 s, this machine | none measurable (was 34–49 ms) | 2.5–5 s |
| Within 10 s, Render speed | none measurable (−3 ms; 377 ms before members-first) | 7.5 s |
| At the same instant, this machine | none measurable (was 0.7–0.9 s) | 2.5 s |
| At the same instant, Render speed | 1.1 s, beside 3.0 s without capture (reported, not judged) | 7.3 s |

Memory was unchanged: 187–191 MB for the backend and grader together, 37% of 512 MB.
