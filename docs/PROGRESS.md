# Helix Hub – Build Progress & Handoff

**Read this first in every new session.** It records where the build is, what was decided and
what still has to be done, so work can continue even if a session ends mid-step.
Updated at the start of every step (approved plan) and at the end (result).

_Last updated: 2026-12-30. Roadmap done except 9.4 (needs BAAs + compliance) and 10.4 (later). Migrations 1–67 run (6 skipped, replaced by 42). See "What is still open" below._

---

## ⏯ How to resume (product owner)

1. Open the project folder `helix-hub` and start Claude Code there.
2. Paste: **“Read .claude/CLAUDE.md and docs/PROGRESS.md, then continue.”**
3. Claude reads this file, fetches the latest code from GitHub and picks up from “What is still open” and “Current step”.

---

## 📋 What is still open (checked 2026-12-30)

**Nightly 90-day wipe for every module: DONE 2026-12-30** (PO "Go", then "Yes, run it"; migration 67 `20270104_nightly_wipe.sql`). `rcm.clear_old_details()` runs at 02:45 UTC (job `helix-details-auto-clear`),
with the pages' own rules, for home + every company. Audit Log: one line per company and module with the count, by "Helix Hub (automatic)"; a table that fails is logged as `auto_clear_failed` and doesn't stop the rest.
Tried first on made-up rows in all 10 Test Co tables and undone: only details older than 90 days wiped. Real run: 0 cleared, 0 failed. To check: the first scheduled night (2026-12-31 02:45 UTC). A new module with claim details must be added to this function.

**Needs the PO:** Supabase BAA before real claims, remits or authorizations · in 3Gen: clients (0 active), auth rules (0), contract rates (0) · one real 835 with "Save only" · owner 2-step on ·
revoke the old Anthropic key · check the four corrected-claim limits · Work Allocation / Ask Helix on or off in 3Gen · a manager and a supervisor sign-in (Test Co has neither).

**Known, not planned:** row rules keep companies apart, but inside a company "own only" (Authorizations, Appeals) is enforced by the app, not the database · `xlsx` package has a high-severity warning (crafted Excel files), no fix on npm ·
Giphy key in the code · supervisors' permissions all start switched on · bucket `zz-header-probe` holds only an empty test file (0 bytes), can go.

**Checked and fine:** row security on every table; no CSV was ever imported, so the day-early date bug fixed in 11.6 harmed nothing; no overdue details in 3Gen; real employee session in Test Co (own authorizations only, no import, Reports blocked, "Track this authorization" inside Ask Helix; made AU-0015).

---

## ▶ Current step

**11.6 Authorization Tracker (PO "Go" 2026-12-30) — Stage 1 DONE (PO "Approved", 2026-12-30). Stage 2 DONE (PO "Approved, start Stage 3", 2026-12-30). Stage 3 DONE (PO "Approved", 2026-12-30). STEP 11.6 DONE. No next step named yet.** Three stages, stop for approval after each.
- **Stage 1 tracker:** page Authorizations (To send, Waiting for decision, Active, Needs action, Finished). Client, payer, service, new/renewal, visits asked/approved/used, start/end, sent how/when, decision due,
  status (to send, sent, more info needed, approved, partly approved, denied, withdrawn, ended), owner. Decision date and usual end date from `payer_auth_rules` (editable). Renew by = end minus the payer's
  decision time and a few spare days; no rule → 14 days before the end. Needs action: decision overdue, renewal due, 80% of visits used, ended without a renewal. Renew button (linked). Client Handover sheet.
- **Stage 2:** Excel import with preview, quick visits-used update, Follow-ups, "Track this authorization" on the Auth checklist. **Stage 3:** results in Reports with Excel.
- **Stage 2 as built (2026-12-30):**
  - Import: Smart Import type `authorizations` (rules `lib/authImportCore.js`, tests `scripts/authImport.test.mjs`). Only for people who manage authorizations. Patient columns can't be chosen; the file name is not logged. Finished or ended ones refused. Same client + payer + number + overlapping dates = already there; without a number it skips only as many rows as there are already. "Overwrite" updates e.g. visits used. Stops if data changed since the preview.
  - Update visits used: `AuthVisits.jsx` (active ones matching the filters; type the new total; a row someone else changed is not saved).
  - Follow-ups + sidebar count + team counts: decision due, renewal due, care starts (to send), ended. Snooze moves the decision or renewal date.
  - Auth checklist: `TrackAuth.jsx`; "Add follow-up" is off once tracked (no double reminder).
  - Already approved when added: sent / decision dates may stay empty (Stage 3 decision time must skip these).
  - Shared Smart Import reader fixed: CSV dates typed 2026-12-01 came out a day early; long numbers (1.23E+11) are now read in full (up to 15 digits).
  - Tested in Test Co, made-up data. The checklist button inside Ask Helix and a real employee session were tested later the same day (Ask Helix on for the test, off again). Not tested: real manager sign-in. Test rows AU-0008 to AU-0011.
- **Stage 3 as built (2026-12-30):** Reports → 🔐 Authorization results (`AuthResults.jsx`, rules `lib/authResultsCore.js`, tests `scripts/authResults.test.mjs`, loading `loadAuthResults` in `lib/authTracker.js`).
  - Approval rate (full + partial), working days to a decision, visits approved vs asked (a denial = 0 approved), ended without a renewal, waiting now; by payer and client; Excel with totals only.
  - Authorization numbers are never loaded. Totals are company-wide for "View reports"; single authorizations are listed only for people who may see them on the Authorizations page.
  - Approved ones without a decision date are not counted (the page says how many). Missed renewals count by end date, or by the day finished once the dates are wiped.
  - Tests 91/91, build OK, lint 51 (as before). Test Co: numbers checked by hand, filters, custom dates, Excel, link, phone width, audit; supervisor / employee views with made-up users only. Test rows AU-0012 to AU-0014.
- **PHI:** no name, DOB, member ID, chart number or notes. Auth / payer reference number + start/end dates kept, wiped 90 days after finished. Real data waits for the Supabase BAA.
- **Access:** everyone their own; supervisors their team; managers/admins all; audit log; nothing deleted. **Database:** one new table `authorizations`, migration 66 (ask before running).
- Create `authTrackerCore.js`, `authTracker.js`, `AuthTracker.jsx`, `AuthEditor.jsx`, `authTracker.test.mjs`; change menu, page list, access list, audit labels, Client Handover, docs.
- **Stage 1 as built (2026-12-30):** migration 66 `20270103_authorizations.sql` RUN 2026-12-30 (PO "Yes, run it"); same protection as `appeals`. Daily work → 🔐 Authorizations (tab wb_authtrack), feature
  `auths_manage` (admins, managers, supervisors). Added while building: "No renewal needed" (stops reminders when care is ending), a reason when finished (renewed / care finished / missed), needs action also for
  "more info needed", starts within 7 days but not sent, and more visits used than approved. No payer rule → decision after 3 working days. A closed client's open authorizations leave the lists.
  Close-out also wipes authorization numbers and dates.
- **Tests:** 79/79, build OK, lint 51 (as before). Test Co (made-up): full flow through the page, payer rule dates, refusals, double renewal, change by someone else, undo, mistake, 90-day wipe, employee sees own only,
  handover sheet, close-out wipe, phone width, audit. Left there: AU-0001–0007 (0003 skipped), auth rule id 1 (payer 65, made up), client 32 "AUTH WIPE TEST" closed. Not tested: real manager / supervisor / employee sign-in.

**11.5 PDF EOB reading (PO "Go" 2026-12-30) — DONE (PO "Approved", 2026-12-30). No next step named yet.** One stage, no database change.
- Upload remits takes PDFs next to 835 files; read in the browser only (no AI, no outside service), then the same steps as an 835 (denials, underpayments, worklist, reports).
- Names and member IDs are dropped; claim numbers + service dates only go to the worklist (90-day wipe). Every line, claim and the check total must match the PDF's own totals,
  otherwise it is refused with the reason. Same client + date + amount already saved → must be confirmed as a different payment. The page says to prefer the 835.
- Not covered: scans / photos, other layouts (clear message). Layout seen: UPMC and Aetna samples, both made by the same program; columns are found by their headings.
- Create `src/lib/eobPdfCore.js`, `src/lib/eobPdf.js`, `scripts/eobPdf.test.mjs`; change `era.js`, `EraUpload.jsx`, `EraRemits.jsx` (wording). Test only with made-up PDFs in Test Co;
  the PO's two samples only on this PC with details hidden (the Aetna PDF must equal its 835).
- **As built (2026-12-30):** the PDF's codes and amounts become 835 text in memory and go through `era835.js`, so both follow the same rules. A look-alike payment (already saved, or the PDF
  next to its 835) is left out until "It's a different payment" is ticked; this now applies to 835 files too (before: only a warning). $0 remits are compared by claim count and billed amount.
  The audit entry says `from_pdf`. Also changed: wording in `modules.js`.
- **Tests:** 71/71, build OK, lint 51 (as before). Aetna PDF = its 835 (no differences), UPMC PDF balances. Test Co (made-up): saved, denied, secondary, reversal, two pages, scan, other layout,
  broken file, wrong totals, look-alikes, phone width; left there: remits 9 and 10, a worklist with PDFT001/002/005. Not tested: a manager sign-in, other payers' PDFs, password PDFs.

**11.4 Underpayment Finder (PO "Go" 2026-12-30) — Stage 1 DONE (PO "proceed further", 2026-12-30). Stage 2 DONE (PO "proceed", 2026-12-30). Stage 3 DONE (PO "Approved", 2026-12-30). Step 11.4 DONE. No next step named yet.** Three stages, PO approval after each; ask before each migration.
- **Why:** compares the ALLOWED amount per service line with the contracted rate. Saved remits have no service lines, so the check runs during upload.
- **Stage 1 — Contract Rates page** (Claims & denials): client, payer, plan (optional), service code, modifier, rate type (per visit / per unit / per day /
  percent of billed), amount, start + end date, "lower of billed or contract". By hand or Excel through Smart Import (template). A new rate ends the
  old one (history kept). Edit = admins, managers, or a grant, enforced in the database. A leaving client's rates go into the Client Handover file.
  Migration 64: one table payer_rates (no patient data). Reading stays company-wide like most tables (PO told; stricter only if asked).
- **Stage 1 as built (2026-12-30):** page `ContractRates.jsx` + `RateEditor.jsx`, `lib/payerRates.js`, rules `lib/payerRatesCore.js` (tests `scripts/payerRates.test.mjs`),
  Smart Import type `payer_rates`, "Contract rates" sheet in the handover file, permission `rates_manage` (admin + manager by default, page and editing).
  Small addition: code ALL = "All other services", only with % of billed. Wrong rates are turned off, never deleted (the rate it ended stays ended; the page says so).
- **Migration 64 `20270101_payer_rates.sql` RUN 2026-12-30 (PO "Yes, run it").** Role test in Test Co (made-up users, all undone): admin, manager and a team member WITH
  the grant can add / change; supervisor and team member read only; signed out = nothing; other company refused; twin start date, bad type, bad dates refused.
- **Page test in Test Co (made-up rates ids 26–30, left there):** add, new rate ends old, same date + overlap refused, edit, 0.8% refused, turn off / on, Excel import
  (new, overwrite, errors, zero of 0421), handover rows, activity log, phone width. Lint 51 (as before), build OK, tests 47/47. NOT tested: a real manager sign-in, a real fee schedule.
- **Stage 2 — check at upload:** Short / Matches / Paid more / Can't check + why. Skips denied lines, secondary payments, reversals; ignores < $1.00.
  Short claims → Smart Worklist with claim number + service dates under the same 90-day wipe (PO told). Migration 65: results without identifiers.
- **Stage 2 decisions from the PO's sample files (2026-12-30; patient details were masked, nothing from the files is in the repo):**
  (1) CO-279 on a line that has an allowed amount and was paid = a price cut, not a denial (PO); on an unpaid line it stays a denial. Changes how NEW remits count.
  (2) 835 files first; reading PDF EOBs = a separate step, plan it after 11.4 (PO). (3) The rate sheet is only a sample: use it in Test Co as useful (PO).
  (4) Seen in the EOB: therapy G-codes come with 2-4 units (15 minutes each) for ONE visit, so a "per visit" rate is never multiplied by units.
  (5) Payers may bill by revenue code (0421) while the contract lists G-codes: such a line is "Can't check: no rate", never guessed.
- **Stage 2 as built (2026-12-30):** `era835.js` keeps every claim's service lines in memory only (`payment.service`); rules in `lib/underpaymentCore.js` (tests
  `scripts/underpayment.test.mjs`); section `UnderpaymentPreview.jsx` inside Upload remits; underpaid claims go to the same Smart Worklist with code UNDERPAID
  (a claim that is also partly denied = one row, both amounts), can be switched off. "Allowed" = paid + patient share + sequestration, not the remit's own field.
  Can't check (never guessed): payer not matched, no rate / no rate on the date, no lines or dates, whole-claim adjustment, PDGM episode, several units on a non-G code,
  plans with different rates, billed below the rate without a "lower of" rule. CO-279 rule as decided, plus: a $0.01 line of a paid claim is not a denial.
- **Migration 65 `20270102_era_rate_checks.sql` RUN 2026-12-30 (PO "Yes, run it").** Same rules as era_claims, no identifiers. Results are only saved for clients with rates.
- **Test in Test Co (made-up remit "UPTEST", sample rate sheet = 64 rates for client 31 "SAMPLE Independent HH", 7 sample payers; all left there):** preview, other payer / no payer /
  other client, option off, save + worklist, stored rows, activity log all as calculated by hand. Lint 51 (as before), build OK, tests 59/59. NOT tested: a real 835, a real contract.
- **First real 835 read (2026-12-30, on the PO's PC only, nothing uploaded or kept in the repo):** a commercial Aetna remit through Waystar. Balanced, lines add up, no personal
  details in what would be saved; the PDF EOB of the same payment has the same amounts. Found: AMT*AU at claim level can be the billed amount, so the claim's allowed amount must come
  from the lines (AMT*B6) first. The PDFs look like they are printed from the 835 by the clearinghouse: ask the PO whether PDF reading is still needed.
- **Stage 3 — results:** dollars short by payer / client / code, Excel, lines that couldn't be checked, dollars recovered.
- **Stage 3 as built (2026-12-30), no database change:** Reports → 📉 Underpayments (`UnderpaymentResults.jsx`, `loadUnderpayments` in `era.js`, `underpaymentResults` in
  `underpaymentCore.js`): short $ by payer / client / service, what was not checked and why, won back $, Excel with totals only. Won back = appeals whose only code is UNDERPAID; a claim
  that was also denied is left out and counted in the note. Also fixed: the Appeal Tracker now accepts the code UNDERPAID; a claim's allowed amount comes from its lines first.
  Test in Test Co (made-up): figures by hand, appeals 13 (won) and 14 (sent) left there, Excel read without downloading, phone width. Lint 51 (as before), build OK, tests 62/62.
- **Not covered:** Medicare home health episodes (PDGM) and percent-of-Medicare contracts.
- 3Gen has 0 active clients and 0 remits (2026-12-30): real use needs clients + rates + signed Supabase BAA. Build / test with made-up data in Test Co.

**Client Handover permission fix (PO "Go" 2026-12-30) — APPROVED (PO "Approved", 2026-12-30), DONE. One stage, migration 63 (rules only, no data).**
- Plan: client_handovers may only be changed by admin / owner / people granted client_handover (managers NOT by default: joins the admin-only list in
  _may); one narrow function sets only clients.active, so a grantee can close / bring back but not edit a client; clientHandover.js calls it.
- Order: build → wip → ask PO → run 63 → test roles in Test Co (inside the database, rolled back) → main. 63 must run BEFORE the code reaches main.
- Not covered: signed-in staff can still read the record; claim tables keep the "signed in" rule.
- **Migration 63 `20261231_client_handover_rules.sql` RUN 2026-12-30 (PO "Yes, run it").** Role test in Test Co (made-up users, all undone): admin all OK; manager / team member WITH the grant = change
  record + close + bring back, rename refused; without it, supervisor and signed-out = refused; another company refused; payers / SOPs / claims as before.
- Real page in Test Co as owner: bring back → file → sent + confirmed → close, all OK. Lint 51 (all older), build OK, npm test 39/39.
  NOT checked: a real manager sign-in. Test Co: HANDOVER TEST Other Client is closed again and ready for the wipe step.

**Review checks after 11.3 (PO asked, 2026-12-30)**
- **3Gen data change (PO "Yes, change them"):** payer_limits 2, 5, 8, 17 (corrected claim: Medicare CGS / Palmetto / NGS, BCBSTX PPO) now count from
  "Date of service" instead of "Other" (which used the denial date = too late). Only the start date changed; 4 audit entries; the other 21 limits are
  unchanged. NOT marked verified by us: CGS + BCBSTX still carry the starter-file date 2026-11-04, the other two have none. Aetna AFL (id 15) stays
  "Other" = counted from the denial date, which is about right.
- **Wipe coverage OK:** the live database has 12 claim number / service date fields in 10 tables; the wipe covers all of them.
- **FIXED by migration 63 (see above):** (1) client_handovers has only the "signed in to this company" rule, so any signed-in user could change
  a record outside the screens; (2) a manager granted client_handover can't close a client, because clients needs masters_edit. Found in code +
  live settings, not with a real manager sign-in.

**11.3 Client Handover (PO "Go" 2026-12-29) — Stage 1 APPROVED (PO "Approved, start Stage 2"), Stage 2 APPROVED (PO "Approved", 2026-12-29). STEP 11.3 DONE.** Admins only.
- **Stage 2 result (2026-12-29):** migration 62 `20261230_client_handovers.sql` RUN 2026-12-29 (PO yes) for home / Test Co / Master; row rules verified same
  as appeals. ClientCloseout.jsx = 5 steps: file → sent + confirmed → close (undo) → wipe (type the name) → proof PDF (buildProofPdf in
  lib/appealPdf.js). The wipe needs a confirmed handover + a closed client + no records added since the file; it re-checks that nothing is left
  before it is marked done, and can be run again if it stops half way. Also wipes QA audit claim numbers. Typed text is NOT changed: records that
  still mention a claim number are listed (e.g. Q-0003). A file made again after new records empties step 2. Bringing a client back starts a new row
  (proof of the old one can't be made afterwards; the row is kept).
  Closed clients: hidden in Follow-ups, counts, team overview; names still shown everywhere via ctx.allClients (loadStepContext). Until the wipe
  their claims stay in My worklist and the other trackers.
  Checked in Test Co only: every lock, failed wipe, real wipe, 24 rows of other clients unchanged, proof text, audit without claim numbers, bring
  back, second handover, report names, phone width. Lint 51 (all older), build OK, npm test 39/39. NOT checked: real client, real admin sign-in.
- **Stage 1 result (2026-12-29):** Specialist → 📤 Client Handover (tab wb_offboard, feature client_handover = admins; an admin can grant it). Sheets:
  Summary, Open work, Finished work (added so finished rows stay apart), Appeals, Medicare, Remit totals, Credentialing, SOPs and rules. If any table
  can't be read, no file is made. Escalation details / resolution left out (internal). Client-only letter templates and note formats are only
  counted in Summary. CONFIRMED: Work Allocation lists have no client; the page also counts records saved with no client ("Check these by hand").
  Checked in Test Co: counts = direct queries, second client's record not in the file, no staff IDs, failed read, audit = counts only, admin-only,
  phone width. Lint 51 (all older), build OK, npm test 35/35. NOT checked: a real client, a real admin / manager sign-in.
- Test Co additions: client "HANDOVER TEST Other Client" (useful for the Stage 2 close-out test) + rows named HANDOVER TEST / OTHERCLIENT1.
- **Why:** PO asked how a client who ends the contract gets their data. Helix Hub had no export for one client.
- **Stage 1 — the handover file (no database change):** pick a client → counts → ONE Excel: Summary · Open work (worklist claims, follow-ups, client
  queries, handover items, escalations) · Appeals · Medicare (ADRs, overpayments, RTP) · Remit totals + denial codes · Credentialing · client-only
  SOPs and rules (SOPs, denial steps, payer limits, portal links). Left out: QA scores, staff names, audit log, anything shared by all clients.
  Already wiped claim # = "claim number removed". Warning before download (holds claim numbers; send securely; no password protection). SOP
  pictures / documents by name only. New: lib/clientHandoverCore.js, lib/clientHandover.js, workbench/ClientHandover.jsx,
  scripts/clientHandover.test.mjs + menu / permission / audit label wiring.
- **Stage 2 — close-out and proof:** record date sent / how / who confirmed; close the client (undo possible; hidden from new-work lists and
  Follow-ups); wipe claim # and service dates (type the client's name; can't be undone; totals and statuses stay); one-page PDF proof. Migration 62
  `client_handovers` (no claim details). New ClientCloseout.jsx; changes clientHandover.js, ClientHandover.jsx, followups.js. Check that old
  reports still show a closed client's name.
- **Limits:** Work Allocation lists don't appear to be linked to a client (confirmed in Stage 1); files already downloaded and database backups are not
  reached by the wipe. Test only in Test Co with made-up data; never close a real client.
- **Before real client claims:** claim # + service dates are PHI; no signed Supabase BAA on record (told the PO 2026-12-29).

**11.2 Appeal Tracker (PO "Go" 2026-12-28) — Stage 1 APPROVED (PO "Approved, start Stage 2"), Stage 2 APPROVED (PO "Approved, start Stage 3"), Stage 3 APPROVED (PO "Approved", 2026-12-28). STEP 11.2 DONE.**
- **Stage 3 result (2026-12-28):** Reports → ⚖️ Appeal results (AppealResults.jsx; totals = appealResults() in lib/appealTrackerCore.js, loading =
  loadAppealResults() in lib/appealTracker.js, never loads claim numbers). No database change. For "View reports" holders, whole company.
  Win rate = won fully or partly ÷ decided; withdrawn left out; by decision date; a next level counts as its own appeal; code = the first one.
  Checked in Test Co: totals match a hand calculation, payer filter, custom dates, empty view, code → Denial Navigator, Excel (5 sheets, totals
  only), other Reports tabs, phone width. Found + fixed: withdrawals in the evening counted on the next day (UTC). Lint 51 (all older), build OK,
  npm test 31/31. NOT checked: real appeals; real team member / supervisor sign-in.
- **PO to decide:** add send-by dates to Follow-ups? (asked 2026-12-28, no answer yet; today only decisions due are there).
- **Stage 2 result (2026-12-28):** no database change. TrackAppeal.jsx = the tracker's own form, filled in from a worklist claim (My worklist) or the
  Appeal Builder (only claim #, codes, level, denial date, client, payer). Nothing is saved until "Add appeal"; the worklist status is NOT
  changed. Tracked claims show "AP-0006 · To send" instead of the button. Same claim # already open → warning, "Add anyway". New tick "It has
  already been sent". Follow-ups: decisions expected on my sent appeals (Open appeal / snooze = moves the expected date), also in the
  sidebar count, sign-in pop-up and team overview. Send-by dates are not in Follow-ups (not in the plan; offer to the PO).
  Checked in Test Co: both buttons, duplicate, corrected claim refused, payer not in the directory, no patient fields carried over, snooze,
  counts, older reminders and worklist follow-ups still work, phone width. Lint 51 (all older), build OK, npm test 30/30.
- **Stage 1 result (2026-12-28):** migration 61 20261229_appeals.sql run 2026-12-28 (PO "Yes, run it") for 3Gen, Test Co and Master Library; company
  rule checked. Page AppealTracker.jsx + AppealEditor.jsx; lib/appealTracker.js (database), lib/appealTrackerCore.js (rules, 7 tests in
  scripts/appealTracker.test.mjs). New access "Manage appeals" (admin, manager, supervisor). Extras: Undo, "Mistake" (inactive, bring back),
  refuses to overwrite someone else's change, one next level per appeal (database rule), claim # field refuses names / MBI / SSN.
  Checked in Test Co with made-up appeals: payer limit, no limit, whole path to partly won + next level, overdue, withdraw + undo, mistake,
  clash, 90-day wipe (95 days wiped, 85 kept), assign, own-appeals query, audit log, phone width. Lint 51 (all older), build OK, npm test 29/29.
  NOT checked: signing in as a real supervisor / team member (rules tested in code). A payer limit that counts from the date of service
  can't be worked out (dates of service aren't kept): the person types the date.
- Test Co holds 10 made-up appeals (AP-0001 to AP-0010) for the PO to look at.
- **Stage 1 Tracker page:** Appeal Tracker under Claims & denials. Client, payer, claim #, denial code, level, $ appealed, denial date, how
  sent, owner. To send → Sent → Received by payer → Won / Partly won / Lost / Withdrawn. Send-by date from the Payer Directory limits;
  decision expected = sent + 30 days (editable). "Start next level" after Lost / Partly won = a linked appeal. Views: Due to send, Waiting
  for a decision, Overdue, Finished.
- **Stage 2 Daily work:** "Track this appeal" on worklist claims and in the Appeal Builder (person confirms before saving); warning when the
  claim already has an open appeal; decisions due in the Follow-ups list and sidebar count.
- **Stage 3 Results:** Reports → Appeal results: win rate, $ recovered, days to a decision; by payer / client / code / level; Excel totals only.
- **Database:** one new table `appeals` (migration 61, additive). Ask the PO before running it.
- **PHI:** never saved: patient name, DOB, member ID, dates of service, letter text; no notes box. Claim # wiped 90 days after the appeal is
  FINISHED (like the Medicare trackers). No AI. Audit log.
- **Choices:** everyone adds and works their own; admins / managers / supervisors see and assign others' (supervisors: own team); ADRs stay in
  the Medicare trackers; corrected claims are not appeals; $ recovered typed in by hand.

**11.1 ERA (835) reader and Denial Dashboard (PO "Go" 2026-12-28) — Stage 1 APPROVED (PO "Approved, start Stage 2"), Stage 2 APPROVED (PO "Approved, start Stage 3"), Stage 3 APPROVED — STEP 11.1 DONE (PO "Approved" 2026-12-28).** OA-23 made routine (PO "OA-23 is routine", 2026-12-28; no saved remit had it, 3Gen had 0 remits). Still open: no real-remit test on record.
- **Stage 3 result (2026-12-28):** upload window → "Save + send N to the worklist" (or "Save only"); worklist name, team, Daily Report task.
  Needs "Manage worklists"; others see a note. No database change. The reader picks out CLP07 + service dates ONLY for denied / partly
  denied claims, in memory (payment.denied_claims); never the patient account number. balance = denied amount, denial date = payment date,
  same claim denied twice in the picked files = once (latest). Remits are saved first; if the worklist fails → "Try again" (no remit is
  repeated). Checked in Test Co: 3 of 4 claims sent (the paid one left out), forced failure + retry, priorities, no patient details in the
  database, audit entries. Lint 51 (all older), build OK, npm test 21/21. NOT checked: a real remit; a user without "Manage worklists"
  (rule checked in code only). Known limit: a claim already on another open worklist is not spotted.
- **Existing rule noticed (unchanged):** a payer limit with a blank / "Other" start date counts from the denial date. 3Gen has 5 "Other"
  (1 AFL, 4 CCTFL) and no blank ones. → The 4 CCTFL were fixed 2026-12-30, see "Review checks" at the top.
- Test Co now holds 7 made-up payments and the worklist "Denials – REVIEW Client – Dec 28, 2026" for the PO to look at.
- Next ideas from the market comparison (not on the roadmap yet, plan only when the PO names one): appeal tracker, root cause + prevention,
  underpayment finder, authorization tracker, provider checks (NPI / OIG), 2-step sign-in for all users, manager deadline alerts.
- **Stage 2 result (2026-12-28):** Reports → 💵 Denial Dashboard (DenialDashboard.jsx; totals = eraDashboard() in lib/era835.js, loading =
  loadEraDashboard() in lib/era.js). No database change. Payer / client / week totals come from era_files; codes from the denial rows of
  era_adjustments. Checked in Test Co with 5 made-up payments: every figure matches a hand calculation, payer filter, custom dates, empty
  view, code → Denial Navigator, Excel (5 sheets, totals only), phone width. Denial trends tab untouched. Lint 51 (all older), build OK,
  npm test 18/18. The 5 made-up payments are left active in Test Co so the PO can look (mark them "Wrong upload" to clear).
  NOT checked: real remits.
- **Stage 1 result (2026-12-28):** migration 60 run (home, Test Co, Master Library: 9 tables, company rule on; no Sync structure needed). Page
  is under Claims & denials. Checked in Test Co with made-up files: balanced / off by $10 / repeat / 837 / non-835 file, payer picker,
  codes missing from the library, save, "Already saved", "Looks already saved", wrong upload + bring back, phone width. Database rows
  read back: amounts and codes only. 20,000 claims read in ~1.5 s. Lint 51 (all older), build OK, npm test 16/16 (9 new). The two test
  payments in Test Co are inactive. NOT checked: a real remit (PO), signing in as a Billing/Posting user (access rule checked in code only).
- Design notes: a payment counts only when all its rows arrived (status 'saved'); fingerprint = one-way SHA-256; claim_no = position only.
  Who may upload is app-enforced (company separation is database-enforced), same as the Smart Worklist. Negative adjustments are never
  denials. OA-23 (paid by the primary): decided 2026-12-28, routine.
- **Stage 1 Read and save remits:** new Workbench page Remits (ERA): client → 835 file(s) → preview (payments, claims, denials, unknown
  payers, codes missing from the Denial library, balance check) → save. Same file can't be saved twice; wrong upload → inactive.
- **Stage 2 Denial Dashboard:** new tab in Reports (denied $, denial rate, top codes / payers / clients, weekly trend, click a code →
  Denial Navigator, Excel totals). The Denial trends tab stays as it is.
- **Stage 3 Send denials to the Smart Worklist:** from the upload preview only (claim numbers aren't kept afterwards).
- **PHI:** files are read in the browser, never uploaded, stored or sent to AI. The ERA tables NEVER hold patient name, member ID, patient
  account number, claim number or dates of service. Claim numbers only go to the Smart Worklist (existing 90-day rule).
- **New files:** lib/era835.js, lib/era.js, EraRemits.jsx, EraUpload.jsx, DenialDashboard.jsx (Stage 2), scripts/era835.test.mjs,
  migration 60 20261228_era_remits.sql (era_files, era_claims, era_adjustments; additive).
- **Changed:** modules.js, WorkbenchApp.jsx, navGroups.js, access.js, companyFeatures.js, auditLabels.js, Reports.jsx (Stage 2), docs.
- **Choices:** CO-45, PR-1/2/3, CO-253 and OA-23 are not denials; partly denied shown apart from fully denied; upload = admins, managers,
  supervisors + Billing/Posting team; dashboard = View reports; 835 files only (no PDF / Excel EOBs).
- **Tests:** made-up files in Test Co; PO tries one real file before approving Stage 1 (the file is never shared with Claude).

**Remove the old import screens (PO "Go" 2026-12-21) — DONE 2026-12-21.** Smart Import replaced them and nothing opens them: PayerImport.jsx
(whole file), StepsImportModal (DenialAdminTools.jsx), DenialImportModal (DenialEditors.jsx), RefImportModal (RefCodeEditors.jsx) and
the lib functions only they used. No database change; the old code stays in Git (last version: commit 2fd6851).
About 960 lines removed (8 files). Lib functions Smart Import uses were kept. Checked in 3Gen (nothing imported or saved): Payer Directory,
Denial Navigator (codes + Manage steps) and Code lookup all open Smart Import; the Add code windows open. Lint 51 (all older), build OK,
npm test 7/7.

**Rename "Master copy" → "Master Library" (PO "Go" 2026-12-21) — DONE 2026-12-21.** Wording only, no database change: OwnerMasterLibrary.jsx
(opens the workspace under the new name), OwnerTabs.jsx + auditLabels.js (log labels), owner.js + OwnerMasterPush.jsx (messages).
Left as is: companies.name in the database, the SOP version note written by the push function, the unused OwnerMasterCopy.jsx.

**AI server function "ai" — Gemini for testing (PO "Go" 2026-11-12) — DONE (all 3 stages approved, last 2026-12-21).** One Edge Function `ai` for every AI
feature (AI email, Ask Helix + Auth checklist, Appeal AI wording, bulletin reading, payer suggestions, reports summary, Coding
Assistant); keys only from Supabase secrets GEMINI_API_KEY / ANTHROPIC_API_KEY (never in chat / code / browser). The app keeps sending
its Anthropic-style request + a feature name; the function translates to / from Gemini (system, text, PDF / images, tools, JSON
answers, limits) or passes through to Claude. Gemini (AI Studio key) has NO BAA → Testing only; Production needs Claude + "BAA signed"
tick. Testing mode: yellow banner "Testing AI – do not enter patient or client data" on every AI feature, and requests with an MBI,
name + DOB, phone or SSN are blocked in the browser AND in the function. Usage logged per feature (counts only). Stages, PO approval
after each: 1 migration 58 (helix_ai_config: provider / model / mode / BAA; feature + provider on helix_ai_usage; owner-only settings
RPCs) + function + app switched to `ai` (falls back to helix-ai until `ai` is deployed) + exact secret / deploy steps, Gemini test;
2 Owner Console → Platform → AI (provider, live model list, mode, BAA, AI on/off per company, usage per feature) + banner + browser
block; 3 clean-up after it works: remove the Settings AI-key box, clear helix_ai_keys (PO confirms first), helix-ai left unused.

**Stage 1 BUILT — waiting for the PO to add the secret + deploy (2026-11-12).** Code pushed first (025095e), then migration 58 run
(fingerprint checked). Model checked on Google's model page 2026-11-12: current stable Flash = `gemini-3.8-flash` (2.5 models
deprecated, rerouted 2026-12-01). New `supabase/functions/ai/index.ts`: ai_session_check (session + company AI switch + provider /
model / mode), Testing block (MBI / SSN / phone / name + DOB in the typed text → 422 TEST_BLOCKED, logged as a count), Gemini
generateContent translation (system → systemInstruction, text / PDF / image → parts, tools → functionDeclarations with
parametersJsonSchema, tool_use / tool_result ↔ functionCall / functionResponse, thought signatures kept on the returned blocks,
json_schema → responseMimeType + responseJsonSchema, finishReason → stop_reason, usage → tokens), Claude pass-through (Gemini extras
stripped), keys only from secrets GEMINI_API_KEY / ANTHROPIC_API_KEY (missing → NO_KEY), ai_log_usage_v2 per feature. Migration 58:
helix_ai_config (locked; default gemini / gemini-3.8-flash / testing; Production only with Claude + BAA), ai_config_public,
owner_ai_config_get (+ 30-day usage) / owner_ai_config_save (owner-logged), helix_ai_usage + feature / provider, ai_session_check +
ai_log_usage_v2 (service role only). App: ai.js calls `ai` with a feature (ai_email, ask_helix, auth_checklist,
credentialing_checklist, appeal_wording, bulletin_reading, payer_suggestions, reports_summary, coding_assistant); falls back to
helix-ai on 404 (not deployed); in Testing mode the same identifier rule runs in the browser first (phiCheck.testingAiBlock).
Rolled-back test: Gemini + Production refused, Claude + Production without BAA refused, bad model / wrong owner key refused,
Claude + Production + BAA ok; session check ok / SESSION; usage line with feature + provider; config table locked for the app,
ai_config_public readable, ai_session_check not callable by the app. Setup steps: docs/AI_SETUP.md. Lint 51, build OK, npm test 7/7.
**Deployed by Claude 2026-11-12 (PO "Deploy it for me")**: Supabase → Edge Functions → Deploy a new function → Via Editor → name `ai`,
code = supabase/functions/ai/index.ts (sha256 checked, 12,039 chars) → Deploy function; Verify JWT left at its default. The
GEMINI_API_KEY secret was already set (the PO added it; Claude never saw it). Live tests (Test Co, made-up text only): no / fake
session → 403 SESSION; "Patient: … DOB 01/02/1940" → 422 name + DOB; MBI → 422; `gemini-3.8-flash` answered 503 "high demand"
(Google-side, temporary) several times → switched briefly to `gemini-3.6-flash`: "Reply OK" → 200 "OK" (Anthropic shape, thought
signature kept); Coding Assistant suggestCodes → I11.0 primary, I50.23, E11.65, Z79.4 with phrases (JSON schema works);
`gemini-3.6-flash` then also 503 → `gemini-3.5-flash-lite`: tool round trip (get_filing_limit → tool_result 95 → "The timely filing
limit for Acme Health is 95 days.", signature on the tool_use) works. Model set back to `gemini-3.8-flash`. Usage rows show feature +
provider + model + tokens, no text. A full Ask Helix run in the background tab stalled while loading its data (before any AI call)
— to re-check in the page in Stage 2. Idea for Stage 2: on Gemini 503, retry once and then fall back to the next Flash model.

**Stage 2 DONE — approved 2026-12-21 ("Approve, add warning").** Pushed 5992734: Owner Console → Platform → AI (provider, live
model list, mode, BAA, AI per company, 30-day usage per feature), Testing banner on every AI screen, browser-side block, Gemini busy
(503) retry + next Flash model. Migration 59 (ai_owner_check, service role only) run 2026-11-12; function redeployed the same day.
Owner Console → Security crashed on master-history log lines (details.changed is a count there) → fixed (64dda97).
Tested 2026-12-21 in 3Gen with made-up text: banner shows on Coding Assistant; text with an MBI → "Not sent", no request made;
Suggest codes → I11.0, I50.23, E11.65, Z79.4. **Found:** Gemini held requests open without answering (95 s and 38 s; the function
itself answers in 0.4 s) and nothing had a time limit → the app stops waiting at 145 s with a plain message; the function first got
30 s per model (deployed, still 35–68 s because 3.8 and 3.6 Flash both stayed silent), then: after 8 s of silence (20 s with a PDF /
image) or a busy answer the next Flash model is asked as well and the first answer wins, 130 s in total, then 504. Deployed
2026-12-21 (sha256 of the LF text 492ee329…, 16,435 chars), 10 cases checked locally with a fake Gemini. Live: "OK" in 13–20 s, codes
in 14 s, all answered by gemini-3.5-flash-lite; MBI sent straight to the function → 422.
⚠ Quality: for "acute on chronic SYSTOLIC CHF" the backup model gemini-3.5-flash-lite gave I50.33 (diastolic); gemini-3.8-flash gives
I50.23 (correct). The page does not say which model answered — PO to decide how the Coding Assistant should handle the backup model.
Tested signed in as owner: AI page Save (same settings) ok; AI switch for Test Co off → on ok; Ask Helix in Test Co (page switched on
for the test, off again after) "What does denial code CO-29 mean…" → full answer with sources + "Where to do it" in about 40–50 s (several AI
calls per question). Found + fixed: the full Ask Helix page had no Testing banner (only the floating chat had it). Banner seen on
Coding Assistant, Ask Helix, Auth checklist, Credentialing checklist; on Bulletin upload, Weekly client report, Appeal wording and AI
email it appears beside the AI button (checked in code only). The owner username is OWNER; the PO reset its password on 2026-12-21.
Backup-model warning (PO choice): when Gemini answers with another model than the chosen one, the Coding Assistant shows an orange box
"Answered by the backup AI model — check every code carefully" above the codes. Seen live: I50.33 from flash-lite, warning shown.

**Stage 3 (clean-up) DONE — approved 2026-12-21.** Removed the Anthropic key box from
Settings and the key line / button from Admin Centre (now "AI mode: Testing — set up by Helix Hub"); lib/ai.js no longer falls back to
helix-ai and has no key functions; "No AI key is saved in Settings" → "AI isn’t set up yet — please contact your Helix Hub
administrator."; "Generating with Claude…" → "Writing the email with AI…". helix-ai and the DB functions set_ai_key / clear_ai_key /
ai_key_status stay in place, unused. The one stored 3Gen key (saved 2026-11-01) was deleted from
rcm.helix_ai_keys on 2026-12-21 after the PO confirmed ("Yes, delete it"). Checked in 3Gen: Settings,
Admin Centre, Coding Assistant. Lint 51 (all older), build OK, npm test 7/7.

**Coding Assistant Phase A (PO "Go" 2026-11-11) — DONE (all 3 stages approved 2026-11-11; AI suggestions still to verify once the AI account has credit).** (Company Data Stage 4 below still waits for the PO's own
save test.) Workbench → "Coding Assistant" for admins + team Coding (+ grant key coding_assistant). Text box (diagnosis statements
only) with a red banner; browser check BLOCKS before sending: MBI pattern, dates incl. DOB words, phone, name labels (Patient: /
Name:), member ID / MRN / SSN words + patterns, 7+ digit runs, email, street address, ages over 89; plus an "No patient identifiers"
tick. AI step through helix-ai (text only) → JSON {code, reason, phrase, role primary / secondary}, validated. Rules (no AI, Master
Library ICD-10-CM FY2027): not in FY2027 / retired → Not valid; header → Needs more digits + billable child codes; 7th character
from category notes → Needs 7th character + choices; Excludes1 between any two codes (refs + ranges in notes) → Conflict; Code first
/ Use additional code → order + Sequencing note. Result: ordered, editable (edit / remove / add / move, rules re-run), badges, Copy
codes. Pasted text never stored (not DB, not this computer, not logs / errors), cleared after save; Audit Log counts only. Stages:
1 page + access + check + AI + rules + list + copy (no DB); 2 save final list — migration 56 coding_results (who, when, codes in
order + badges, AI vs final, counts; per company, protect_all_tables) + QA stats card (supervisor+); 3 tests on made-up examples +
polish. Files: new CodingAssistant.jsx, lib/codingAssistant.js, lib/codingRules.js, migration 56; changed modules.js, WorkbenchApp.jsx,
access.js, shell.css.

**Stage 1 APPROVED (PO "Approved, start Stage 2").** No database change. Code pushed (e9cab5a, bb175e6, 61c0b3a). New
src/lib/codingAssistant.js (findIdentifiers — MBI, SSN, dates, DOB words, phone, email, "Patient: / Name: / MRN:" labels, ID words, Mr. /
Mrs. names, 7+ digit numbers, street address, state + ZIP, age over 89; suggestCodes via helix-ai with a JSON schema, checked again
before sending, codes validated, one primary first; audit log counts only), src/lib/codingRules.js (checkCodes: Master Library
ICD-10-CM — not found / retired → Not valid, header → Needs more digits + child codes, 7th-character notes → Needs 7th character +
choices, Excludes1 refs incl. ranges → Conflict on both, Code first / Use additional code → order + Sequencing note, stable order),
src/pages/workbench/CodingAssistant.jsx (red banner, text box, "No patient identifiers" tick, Suggest codes, blocked list, ordered
editable list: edit / ↑ ↓ / remove / add / pick child code, badges, Copy codes, Clear; text only in memory, wiped on sign-out).
access.js: key coding_assistant (admins + defaultTeams ['Coding'] — hasAccess now also reads defaultTeams), tab wb_coding.
Tests (made-up text only): identifiers blocked for every pattern; no false block on "MS exacerbation", "Stage 2", "BP 140/90",
"CVA 2019", S72.001A / Z79.4. Rules on master data: I50.9 + I11.0 → I11.0 first + sequencing note; S72.001 → needs 7th (A…S) +
S72.001A/B/C…; E11.65 + E10.9 → Excludes1 conflict both; S23.420 / ZZ99 → Not valid; I50 → header + children. Browser (Test Co):
made-up "Patient: … DOB … MBI …" blocked (5 findings, nothing sent); Test Co has no AI key → clear message; hand coding I50.9, I11.0,
S72.001 → reordered, pick S72.001D → Valid; Clear empties. 3Gen: the AI call reached Anthropic but the company's account is out of
credit (400 "credit balance is too low") — now shown as "The company’s AI account is out of credit…". The AI suggestions themselves
are NOT verified yet (needs credit). Lint 51, build OK.

**Stage 2 APPROVED (PO "Approved, start Stage 3").** Code pushed first (cbc6699), then migration 56 (20261121_coding_results.sql:
coding_results per company — emp_id, coder_name, codes jsonb in order with status / conflict / sequencing / source, ai_codes,
final_codes, counts kept / changed / added / removed / problems, fiscal_year; protect_all_tables → 249; "Run and enable RLS").
codingAssistant.js saveCodingResult (codes + counts only, audit log counts) + loadCodingStats (this week / month per coder: lists,
codes, % AI codes kept, lists with problems; AI codes most often changed / removed); page: "💾 Save final list" (clears the text after
saving) + QA stats card for qa_audit holders (supervisor+). Rolled-back test with throwaway sessions: Test Co coder saves + reads own
company; can't write the home table; home user sees 0 Test Co rows; no session → 0.
**Found + fixed: migration 57 (20261122_home_table_grants.sql, run 2026-11-11)** — the HOME company's tables from migrations 53 / 55 /
56 (import_templates, icd_notes, icd_index, icd_changes, sop_documents, coding_results) had no grants for the app roles ("permission
denied" for home users: Smart Import "Save matching", PDFs on home SOPs, Coding Assistant save). Granted select / insert / update (no
delete, like older tables). Re-test: home user saves + reads coding_results, saves an import template and an SOP document, delete
refused, Test Co can't read / write the home table. Browser (3Gen, owner): Save final list button, QA stats card loads ("No saved
lists yet") — no real list saved. Lint 51, build OK.

**Stage 3 APPROVED (PO "Approved" 2026-11-11) — step DONE.** No database change. Code pushed (a3b0c5b). The identifier check moved
to src/lib/phiCheck.js and the rules logic to src/lib/codingRulesCore.js (both pure, no imports; codingAssistant.js / codingRules.js
re-export / load data and call them — no behaviour change). New `npm test` (node --test "scripts/*.test.mjs", no new packages):
scripts/coding.test.mjs — 7 tests, made-up text + small hand-made fixtures: identifiers blocked (MBI, DOB, dates, phone, labels,
Mr. / Mrs., MRN, long numbers, address, ZIP, age 90+, email, SSN, member id), clinical wording not blocked, note refs / ranges / 7th
characters, I11.0 before I50.9 with ONE note, Excludes1 both ways, 7th character / header / retired / unknown, coder order kept — 7 / 7
pass. Polish: one sequencing note per pair ("Goes after I11.0 — Code first / Use additional code"); "Code first (if documented)"
hints only when no Code first rule matched. Admin self-check on the page (8 known cases against the LIVE Master Library + the
identifier check; for after each yearly ICD import): 8 of 8 passed in 3Gen. Lint 51, build OK. Coding Assistant Phase A: all 3 stages
built. Still not verified: the AI suggestions themselves (the company's Anthropic account is out of credit).

**ICD-10-CM FY2027 (PO "Go" 2026-11-11) — DONE (all 4 stages approved 2026-11-11).** (Company Data Stage 4 below still waits for the PO's own save
test + approval.) Data: Downloads/icd10cm-2027-helix.zip → 1_codes (98,403: code, code with dot, billable, short / long description,
chapter, section, FY2027 change), 2_coding_notes (25,029: code with dot, note type, note), 3_index_terms (76,455: term path, code,
see, see also), 4_fy2027_changes (278: change, code, description). Migration 55 (20261120_icd10cm.sql, additive): ref_codes + billable,
long_description, chapter, section, fiscal_year, change_flag, valid_from, retired_on; new tables icd_notes, icd_index, icd_changes,
sop_documents (every prefix + master, library read for companies, protect_all_tables); pg_trgm search indexes; owner-only
owner_icd_import_batch (1,000 rows a call, no per-row master history; one owner-log line per file) + owner_icd_retire_missing
(codes missing from the new year → retired with retired_on, never deleted); sop-media bucket allows PDF if needed. Stages, PO approval
after each: 1 owner import (Master Library → Code lists → "ICD-10-CM yearly update": 4 CSVs parsed in a Web Worker, batches + progress
bars, resumable, FY 2027, new codes valid from 2026-10-01, the 21 deleted codes kept as retired from 2026-10-01) then import into the
master; 2 Code Lookup (one search: code with / without dot, words, index terms; card: long description, chapter / section, Billable
badge or amber header warning + child codes, New FY2027 / Revised badge; notes grouped by type incl. parent codes; "What changed in
FY2027" tab); 3 "Check the diagnosis code" box (code + optional DOS; header / retired / not yet valid / billable) in Appeal Builder and
Denial Navigator for CO-146 / CO-167 — nothing saved; 4 ICD-10-CM Official Guidelines FY2027 PDF (PO to save it in Downloads) as a
published master SOP under Coding → ICD-10-CM → Official guidelines with the PDF in sop_documents (📄 Open, read-only for companies).
Files: new migration 55, src/lib/icd10.js, src/workers/icdCsv.worker.js, src/components/owner/IcdImport.jsx,
src/components/shared/IcdCard.jsx, IcdCheck.jsx, SopDocuments.jsx; changed OwnerMasterLibrary.jsx, CodeLookup.jsx, AppealForm.jsx,
DenialNavigator.jsx, SopPage.jsx, masterLibrary.js, shell.css. Reference data only — no patient data, nothing to any AI.

**Stage 1 APPROVED (PO "Approved, start Stage 2").** Code pushed first (2a2410b), then migration 55 run
(fingerprint checked; Supabase "Run and enable RLS" chosen; protect_all_tables → 246). New src/workers/icdCsv.worker.js (CSV with
quotes / line breaks, recognises the 4 files by header, maps columns by name, code without dot), src/components/owner/IcdImport.jsx
(Master Library → Code lists → "ICD-10-CM yearly update": pick all 4, FY from the header, batches of 1,000 with progress bars, one
retry, Pause, resumes from the last saved row, then retire step), owner.js icdImportBatch / icdRetireMissing / icdImportDone.
Worker checked in Node on the real files (98,403 codes: 74,879 billable, 23,524 headers, 238 new, 19 revised; 25,029 notes; 76,455
index terms; 278 changes). Rolled-back test with a temporary owner session: codes upsert (blank skipped), notes / index repeat → 0,
Deleted → retired from 2026-10-01 (but never a code in FY2027), new → valid from 2026-10-01, 0 history rows, owner-log lines,
wrong key / bad year / bad kind refused, 4 company read policies, PDF allowed in sop-media, new columns on all 3 ref_codes. Real
import into the master 2026-11-11 (owner, ~3½ min, page stayed usable): ICD-10 codes 98,424 (98,403 FY2027 + 21 deleted kept as
retired), billable 74,900, new 238, retired 21, notes 25,028 (1 exact repeat in the file), index terms 76,455, changes 278, master
history rows 0. The 4 CSVs are in samples/icd2027/ (git-ignored). Note: Master Library "Export to Excel" / "Push to companies" for
Code lists would now include ~98k ICD rows — companies read the master directly, so a push of Code lists isn't needed.

**Stage 2 APPROVED (PO "Approved, start Stage 3").** No database change. Code pushed (f8a4e7d + index ranking). New
src/lib/icd10.js (icdCode, icdNotes = notes of the code AND every parent, grouped by type, "from S72" marks; icdChildren = codes one
character longer, else billable codes below; searchIcdIndex = every word in the term path, main-term matches ranked first;
icdChanges; icdLatestYear; checkIcd for Stage 3) and src/components/shared/IcdCard.jsx (code with dot + Copy, Billable (green) /
Header (amber "not billable, pick a more specific code" + clickable child codes) / Retired date, New FY / Revised FY badges, long +
short description, chapter · section, "Coding notes" grouped by type with inherited ones linked to their parent). refCodes.js word
search also matches long_description. Code Lookup: ICD-10 rows use the card (notes open for an exact code search), "ICD-10-CM
index" section for word searches, tabs "🔎 Search" / "What changed in ICD-10-CM FY2027" (filter by change, codes clickable).
Browser (owner in Test Co, master data): I509 → I50.9 Billable, chapter 9 / I30-I5A, inclusion terms + Code first / Excludes2 "from
I50"; S72.001A → 7th characters "A = initial encounter…" from S72; I50 → Header warning, codes below I50.1 … I50.9; "heart failure" →
42 codes + index "Failure, failed > heart … I50.9" first; C78.31 → New FY2027; changes tab: All 278, Deleted 21, Description revised
4, New 238, Now a header 15; S23.420 (deleted) → Retired 2026-10-01. (A first try showed "Nothing found" — the page was running the
old code after the update; a reload fixed it.) Lint 51, build OK.

**Stage 3 APPROVED (PO "Approved, start Stage 4").** No database change. Code pushed (150b3f5 + race fix). New
src/components/shared/IcdCheck.jsx ("Check the diagnosis code": ICD-10-CM code + optional date of service; only the code is looked
up in the master, the date is compared in the browser, nothing saved) using icd10.js checkIcd (ok / header / retired / not_yet /
unknown / invalid) and isDiagnosisDenial (146 / 167). Appeal Builder: shown under "Denial code(s)" when the codes include 146 / 167
(CARC or not in library), taking the form's "Date of service — from". Denial Navigator: on the CARC 146 and 167 cards. Browser
(Test Co, owner): Denial Navigator 146 card → I50 "header — not billable" + I50.1 … I50.9; I50.9 billable; S23.420 + 2026-11-05 →
"retired on 2026-10-01 — not valid", + 2026-09-15 → billable; C78.31 + 2026-09-15 → "only valid from 2026-10-01", + 2026-10-15 →
billable; ZZ99 → not an ICD-10-CM code. Race fixed: a slow child-code list of a previous code no longer shows under the next code.
Appeal Builder: CO-45 → no box; "CO-167 N290" → box with the form's DOS 2026-11-05 → S23.420 retired warning (test values cleared).
Lint 51, build OK.

**Stage 4 IN PROGRESS (2026-11-11).** Code pushed (7ba3575): src/lib/sopDocuments.js (load — company or master table, upload PDF ≤
25 MB into the company's folder / co_master/ in sop-media, hide = inactive, 1-hour open link, audit log) and
src/components/shared/SopDocuments.jsx ("Reference documents" card on the SOP page: 📄 Open for readers incl. Master Library SOPs
shown in a company; 📎 Add PDF / Hide for editors, not on library SOPs). Browser (Test Co): REVIEW SOP shows the card, Add PDF form
opens / cancels (nothing uploaded).
**Stage 4 APPROVED (PO "Approved" 2026-11-11) — step DONE.** Downloads/ICD-10-CM-October-1-2026-FY27-
Guidelines.pdf (830 KB, 121 pages; copied to git-ignored samples/). In the Master Library as owner (app functions, HELIX_OWNER):
category "Coding" (id 25, after Other) → software "ICD-10-CM" (66, CMS link) → task "Official guidelines" (18) → SOP #18 "ICD-10-CM
Official Guidelines FY2027" (summary, purpose, who uses it, 4 steps pointing to the PDF + Code lookup + the CO-146 / CO-167 check),
published version 1 effective 2026-11-11 (no acknowledgement), PDF attached as "ICD-10-CM Official Guidelines for Coding and
Reporting FY2027 (CMS / NCHS)" at co_master/sop_18/…. Checked from Test Co: Coding · 1 software · 1 SOP (Master) in the SOP
Library; SOP page read-only with Reference documents → Open (no Add / Hide); the 1-hour link returns the PDF (%PDF-). Shows "Needs
re-check" until someone marks it verified. ICD-10-CM step: all 4 stages built.

**Owner "Company Data" (PO "Go" 2026-11-10) — DONE (all 4 stages, last 2026-12-21).** Owner Console → Insights → Company Data: pick a company
(Home included) and a module — Payer Directory (payers + IDs / contacts / limits / notes), Denial codes & steps, SOPs, Code lists,
Client Queries, Worklists, QA, Reports (daily_logs), Medicare ADR / RTP. Modules that may hold patient data: Client Queries,
Worklists, QA, Medicare ADR / RTP. Stages, PO approval after each: 1 searchable read-only table (pages of 1,000, capped, names
instead of emp IDs, patient-data banner); every opening of a company + module logged in the owner log + that company's Audit Log
("via Helix Hub owner") — no DB change. 2 Download Excel (one company, or all with a Company column; payers / denials one sheet per
table); patient-data modules: warning + typed reason before download; every download logged with row count + reason — no DB change.
3 "⤴ Save to Master" on payer / denial code / SOP (not client SOPs) / code-list rows: preview → Add / Update the master / Skip;
migration 54 (20261119_company_data.sql): new rcm._lib_copy_from + rcm.owner_master_copy_from (owner only, reads any company prefix,
adds the code-list kind); migration 52's functions untouched; logged in owner log + master history + company Audit Log. 4 Edit:
whitelisted fields per module (never ids / company), before → after, confirm, never delete (Active / Inactive), logged with before /
after; patient-data modules only work fields (status, owner, follow-up) — never claim numbers / amounts. Files: new
src/pages/owner/OwnerCompanyData.jsx, src/lib/companyData.js, src/components/owner/CompanyRowEdit.jsx + SaveToMaster.jsx, migration
54; changed ownerCenter.js (menu), OwnerConsole.jsx (route), owner.js (RPC), shell.css. No PHI to any AI / outside site (Excel
built in the browser); logs hold company, module, counts, reason, record id — never patient values.

**Stage 1 BUILT — waiting for PO approval (2026-11-10).** No database change. Code pushed (3f97dc8 + fixes). New
src/lib/companyData.js (9 modules, columns, patient-data flags, reads in pages of 1,000 up to 20,000 rows with the owner session,
names for people / clients / payers, logCompanyData → owner log + company Audit Log) and src/pages/owner/OwnerCompanyData.jsx
(company picker incl. home, module buttons with PHI tag, patient-data banner, search, sortable columns, 100 rows a page, ADR / RTP
sub-lists); menu item Insights → Company Data; styles in shell.css. Browser (owner): home → 12 payers; Test Co → all 9 modules load
(payers 13, denial codes 17, SOPs 1, code lists 0, queries 1, worklist claims 4, QA 1, reports 2, ADR 1 / RTP 0); banner only on
the 4 patient-data modules; search "197" → 1 of 17; names shown (users read by emp_id — first try showed "1010"; fixed); module
icons fixed (NavIcon takes icon=). Logs checked: owner Security → activity log shows "company data view · Test Co · QA / Reports /
Denial codes & steps"; Test Co → Manage → Activity shows the same, "Faizan Shah (Helix Hub owner OWNER)". Lint 51, build OK.

**Stage 2 BUILT — waiting for PO approval (2026-11-11).** No database change. Code pushed (1de846c). companyData.js:
downloadCompanyData (one company or all with a Company column; one sheet per list; payers + Payer IDs / Contacts / Filing limits /
Notes sheets; denials + Steps sheet; built in the browser with xlsx) logs "company_data_download" per company (owner log + Audit
Log: module, rows, scope, phi, reason). New src/components/owner/CompanyDownload.jsx: "⬇ Download Excel" window — only this company
/ all companies; patient-data modules: warning, "I understand" box and a reason of 10+ characters before Download is enabled.
Browser (owner; files caught in the page, nothing saved to the PC): Payer Directory, all companies → 5 sheets with Company column,
Payers 25 (12 home + 13 Test Co), Payer IDs 18, Contacts 51, Filing limits 51, Notes 56; Worklists, Test Co → Download off until
box ticked + reason ≥ 10 chars, file "Worklist claims" 4 rows; owner activity log shows "company data download · Test Co · Worklists ·
QA test of the download log" and one line per company for the all-companies file. Lint 51, build OK.

**Stage 3 BUILT — waiting for PO approval (2026-11-11).** Code pushed first (d391c49), then migration 54
(20261119_company_data.sql) run 2026-11-11 (fingerprint checked): rcm._lib_copy_from (any company prefix → master; payer / code /
sop / ref_code; company folder co_xxx/… → co_master/…), rcm._lib_prefix_of (company code → prefix; '__home__' = home; master
refused), owner_master_copy_from_preview / owner_master_copy_from. App: owner.js masterCopyFromPreview / masterCopyFrom (copies
files), new src/components/owner/SaveToMaster.jsx (preview → Add to Master / Update the master / Skip; logs
"company_data_save_to_master" in the owner log + company Audit Log), "⤴ Save to Master" column on Payer Directory, Denial codes,
SOPs (client SOPs show "Client SOP") and Code lists. Rolled-back test (Test Co): new payer + contact + form → added 3, form path
co_testco/payer_99/qa.pdf → co_master/payer_99/qa.pdf (file listed); add again → skipped; update → 3 updated, no duplicates;
new code-list row → added, again → skipped; CARC 197 preview → already in master, 1 common step; Test Co SOP preview → new category
/ software / task + version 1; client SOP refused; master can't be a source; Test Co payers unchanged; 3 owner-log lines; nothing
left behind (0 / 0 / 0 / 0). Browser: Test Co → Denial codes → 197 → "already has this denial code… With: 1 common steps", Skip
closes (nothing saved); SOP row has the button; Worklists has no Master column. Lint 51, build OK.

**Stage 4 DONE (2026-12-21; the PO asked Claude to complete the pending save test).** No database change. Code pushed (652789f). companyData.js: EDITS
(per list: table + allowed fields — payers name / type / other names / notes / active; denial codes plain reason / official
text / notes / retired on / active; SOPs title / summary / active; code lists description / notes / year / retired / active;
queries status / owner / expected; worklist claims status / assigned to / follow-up; QA status / auditor; reports total /
quality % / remarks; ADR status / owner / due; RTP work status / owner — never ids, company, claim numbers or amounts),
companyPeople, saveCompanyEdit (only changed fields, updated_by HELIX_OWNER; logs "company_data_edit" with before → after, text
cut at 300 characters, in the owner log + company Audit Log). New src/components/owner/CompanyRowEdit.jsx (edit → "Review changes"
→ before / after table → Save changes; required fields; person pick lists from the company's users). "Edit" button per row
(Actions column). Browser (Test Co, owner): worklist claim RVW-0001 → only Status / Assigned to / Follow-up date, patient-data
note, Review off until a change; follow-up → confirm shows "Follow-up date — → 2026-11-20", Back / Cancel, NOT saved; payer
REVIEW Payer → fields filled, blank name blocked. Saving was not tried in the browser (the session's permission check blocked a
real data change). Save test 2026-12-21 (Test Co, RVW-0001): follow-up date — → 2026-12-29 saved and kept after Refresh, then cleared
back to empty; "company data edit" shown in the owner log.

**Smart Import (PO "Go" 2026-11-10) — DONE (all 4 stages approved 2026-11-10).** One reusable import for the Master Library (owner) and company
imports: .xlsx / .xls / .csv, pick a sheet, header row found automatically; built-in special files recognised (Starter / _More,
Claim.MD, Helix template, Helix_Denial_Guides / _More, Helix_SOP_Pack) and handled by their own rules; otherwise "Match your columns"
(auto-matched by synonyms, every field a dropdown or "Don't import"), save a matching as a named template, auto-applied when the
same headers come back; "What we need in your file" panel (required + optional fields with examples, tips, Download sample file);
preview new / updates / duplicates skipped / errors with reasons, nothing saved until Import; never deletes, updates fill empty fields
unless "Overwrite existing values"; source file name + date on each row; master imports → master, company imports → that company;
audit log (+ owner log for master). Types: payers (flat), denial codes, denial steps, code lists, SOPs (new), clients. Left out for now:
Keka attendance, Smart Worklist claims, Medicare RTP (employee / patient data). Stages: 1 engine + screens + code lists (migration 53:
saved matchings table, import_file / imported_at columns) · 2 payers · 3 denial codes + steps · 4 SOPs + clients. Old import
screens stay in the code until the PO approves removing them. PO to add samples/Helix_SOP_Pack.xlsx, Helix_Payer_Directory_More.xlsx,
Helix_Denial_Guides_More.xlsx before stages 3–4.

**Follow-up (PO 2026-11-10): sample files added.** Claude copied Helix_SOP_Pack.xlsx, Helix_Payer_Directory_More.xlsx and
Helix_Denial_Guides_More.xlsx from the PO's Downloads into samples/ (git-ignored: the files stay on this computer, not in GitHub). New SOP Pack built-in (sheet "SOPs" with SOP title, Steps
and Source link columns): columns read by name, source link + "verified from official source" + last checked kept as a
"Source" line under Purpose; SOPs come in as drafts and are NOT marked verified (pack README: a senior checks screens first).
Browser previews in Test Co (nothing imported): SOP Pack → recognised, 12 new drafts (+5 categories, 6 software, 12 tasks);
Payer Directory More → recognised as Starter / More, 65 new (7 payers + IDs, contacts, limits, notes); Denial Guides More →
recognised, 78 new (39 codes + 39 Common 3Gen steps). Lint 51, build OK.

**Master Library import (PO "do it now" 2026-11-10).** Claude imported the three files into the Master Library as owner
(Master Library → Import, each preview checked first): Helix_Payer_Directory_More.xlsx → 65 new (payers 12→19, IDs 9→16, contacts
25→46, limits 25→36, notes 28→47); Helix_Denial_Guides_More.xlsx → 59 new (codes 49→75, steps 23→56; 6 codes already had
Common 3Gen steps, left as they were); Helix_SOP_Pack.xlsx → 12 SOPs as DRAFTS (software 15→20, tasks 0→12, SOPs 0→12; no
new categories). Each logged in the Audit Log + owner log with the file name. To do (PO / seniors): check and publish the 12
master SOPs; verify the new payers (⚠ flag where not verified).

**Stage 4 APPROVED (PO "Approved" 2026-11-10) — step DONE.** No database change. Code pushed (17f3765). Two types in
src/lib/importTypes.js: "SOPs" (one row per SOP: category, software, task, SOP title required; client name or code; summary,
purpose, who uses it, before you start, steps, what you should see, if it goes wrong; software vendor + login link used only for
new software) — missing categories / software / tasks are added (re-read before saving so no doubles), new SOPs come in as
DRAFTS, an existing SOP (same task + title + client) gets empty sections filled unless Overwrite (preview reminds to publish a new
version of a published SOP); steps text → one step per line or "1. … 2. …", "Tip: …" becomes the tip of the step above. "Clients"
(name required, code in capitals, project, notes; same name any case = same client; fill empty unless Overwrite). Screens: SOP
Library "⬆ Import SOPs" (editors), Admin → Clients & Payers "⬆ Import clients / payers" (the payers tab opens the payers type),
Master Library → SOPs now has Import. Helix_SOP_Pack.xlsx is still not in samples/ and no code reads it yet, so it has no
built-in: if it is one row per SOP it goes through "Match your columns" (and a saved matching); if it has its own layout, a
built-in is added once the file is provided. Browser (Test Co, owner, nothing imported): SOP CSV "Category / System / Task / SOP
Title / Client / Instructions / Purpose" → all matched; New 2 (drafts; note "adds 2 categories, 2 software, 2 tasks" — Test Co
has no own Clearinghouse category), Duplicate 1 (same SOP twice), Error 1 (unknown client); clients CSV "Agency Name / Client Code
/ Comments" → New 1, Update 1 ("review client" = REVIEW Client, empty notes), Duplicate 1, Error 1 (no name). Steps splitter
checked in Node (numbered on one line, one per line, bullets, inline "Tip:" fixed). Lint 51, build OK.
Smart Import all 4 stages built. Still open: PO to add samples/Helix_SOP_Pack.xlsx (+ _More files) if their built-ins should be
checked; removing the old import screens (PayerImport.jsx, RefImportModal, DenialImportModal, StepsImportModal) only when the PO asks.

**Stage 3 APPROVED (PO "Approved, start Stage 4" 2026-11-10).** No database change. Code pushed (d3dc929). Two types in
src/lib/importTypes.js: "Denial codes" (code type — a column or one value for every row —, code, official description,
plain-English reason, retired date incl. "Stop: mm/dd/yyyy" inside the description, notes; same code = type + code; fill empty
unless Overwrite) and "Denial steps" (code type blank = CARC, code, applies to Common / client / payer, client, payer name or other
name, steps, linked SOP title, notes; matched with the existing compareStepsImport rules; steps / SOP / notes of an existing entry
filled only when empty unless Overwrite). Built-in for both: Helix Denial Guides / _More file (sheet "Denial Guides") with its own
rules — new codes, empty plain-English reasons filled, Common 3Gen steps only where a code has none, never overwrites (now also
stamps the file name + date). Engine: basicPreview exported so a type can use its own preview for built-ins only;
compareStepsImport values carry the file line. Denial Navigator "⬆ Import official list" → Smart Import (codes); Manage steps
"⬆ Import from Excel" → Smart Import (steps); old DenialImportModal / StepsImportModal kept, unused; the steps template stays
downloadable from the panel. Browser (Test Co, owner, nothing imported): x12-style CSV "Code / Description / Start / Stop" →
Code + Description + Stop matched, code type set to CARC for every row → New 1 (QA9), Updates 2 (197 and 50 official description,
were empty), Error 1 (no code); Helix_Denial_Guides.xlsx → recognised, 16 skipped (all already have Common 3Gen steps); steps CSV
"Denial Code / Applies To / Payer / What to do / Comments" → all matched; New 1 (197 for payer Aetna via other name), Duplicate 1
(197 common already has steps), errors for unknown codes and empty steps. Helix_Denial_Guides_More.xlsx is still not in samples/ —
recognised by the same "Denial Guides" sheet once added. Lint 51, build OK.

**Stage 2 APPROVED (PO "Approved, start Stage 3" 2026-11-10).** No database change. Payers type in src/lib/importTypes.js: a flat
file (one row per payer; payer name required; other names, payer type, payer ID(s), clearinghouse, used for, provider phone, fax,
portal, claims / appeals mailing address, timely filing + appeal limit as days or text, notes) is turned into the Payer
Directory tabs and checked with the existing planImport (same payer = name or other name). Rows of the same payer merge (IDs added,
contacts filled per department); updates fill empty fields only unless Overwrite; other names are only ever added; limit text
without days becomes a payer note. Built-ins keep their rules: Starter / _More file and Claim.MD list (file name with
"claim md" / "payer list" + a Payer ID column) add new payers only (Overwrite hidden); multi-tab Helix template (Payers + 2 other
tabs or Read Me) fills / overwrites. Engine: a type may build its own preview (type.preview); built-in parse results go straight
to it. Existing rows are read in pages of 1,000 (the old import read only the first 1,000). Payer Directory "⬆ Import from Excel"
opens Smart Import (old PayerImport.jsx kept, unused); the multi-tab template stays downloadable from the panel. Browser (Test Co,
owner, nothing imported): flat CSV "Insurance Name / Payer ID / Phone Number / Fax / Timely Filing / Appeal Limit / AKA" → all
auto-matched; New 7 (QA payer + 2 IDs + 1 merged contact + TFL / AFL, Aetna TFL), Updates 2 (Aetna other name, Aetna contact Fax),
Duplicate 1 (Aetna 60054), Error 1 (row 5 no name); Starter file → recognised, 12 payers skipped, 87 details left as they are;
payer_list.csv → Claim.MD, 2 new, Aetna left as it is (first try missed "payer_list" — regex fixed); generated multi-tab workbook
→ template, 3 new (payer, plan, contact). Lint 51, build OK.

**Stage 1 APPROVED (PO "Approved, start Stage 2" 2026-11-10).** Code pushed first (da94a71), then migration 53 run (protect_all_tables
→ 234; Supabase's "Run and enable RLS" was chosen). Checked: 3 import_templates tables (home + both companies incl. master) with RLS
+ policies; import_file / imported_at on all 45 library tables. New: src/lib/smartImport.js (read file in the browser, header-row
detection, synonym auto-match, saved matchings, preview, import + audit / owner log), src/lib/importTypes.js (data types; Stage 1 =
Code lists, plus the built-in CMS ICD-10 .txt file and "mark missing codes Retired"), src/components/shared/SmartImport.jsx (upload +
"What we need in your file" + Download sample → sheet → Match your columns → preview → Import), styles in shell.css. Code Lookup
"⬆ Import list" now opens Smart Import (old RefImportModal kept in RefCodeEditors.jsx, unused). Browser (Test Co, owner): a test CSV
with a title row and "Rev Code / Long Description / Comments" headers → header row 3 found, columns matched, "Code set" flagged until
"Revenue for every row" picked; preview New 3 · Duplicates 1 (row 6, same code earlier) · Errors 1 (row 7 Missing code); Import NOT
clicked, nothing saved. Lint 51 (no new problems), build OK.

**Stage 4 APPROVED (PO 2026-11-10) — step DONE.** Built + migration 52 run 2026-11-10. Code pushed first (8816052), then
migration 52 (owner_master_copy_preview / owner_master_copy, _lib_copy, _lib_put_row). Owner-only "⤴ Copy to Master" (owner acting
as admin, home company only) on the payer card, each company denial code card and the SOP page (not client SOPs): preview → "Add to
Master" or, if the master has it, "Update the master" / "Skip"; nothing in the company is moved or deleted; files copied into
co_master/ afterwards; owner log "master_copy" + master history. The test caught a bug (SQL alias "c" clashed with the function's
record "c" in the SOP tree query) — fixed in the file and the function re-run. Rolled-back test (18 checks): existing payer add →
skipped, update → 9 updated / 0 added, no duplicates; new payer → payer + plan + contact + limit on the MASTER plan + form at
co_master/payer_…/zz.pdf (+ file listed); existing code update 2; new code + step added; SOP → new master task, published, step /
version / media paths co_master/…; client SOP refused; home rows identical before / after; 5 owner-log lines; wrong key refused;
nothing left behind. Browser: 3Gen → Aetna card shows "⤴ Copy to Master" → preview "already has this payer… 1 payer IDs · 3 notes ·
1 filing limits · 1 contacts", Skip closes (nothing copied); Test Co shows no Copy to Master button. Lint 51.

**Stage 3 APPROVED (PO "Approved, start Stage 4" 2026-11-10).** Stage 3 built (2026-11-10). No database change. SOP Library: master categories / software /
tasks / SOPs merged in (same name under the same parent → the company's container takes the master's children; same SOP title
under the same task → company SOP on top + read-only master SOP below as "3Gen standard"); master items read-only with a Master
badge; master SOPs show their current published version (from the master's sop_versions) on a read-only page — no read tracking /
acknowledgement in the company (SopPage library mode). Code Lookup: revenue / HIPPS / ICD-10 search runs in the company AND the
master (searchRefCodes from=master), merged by code set + code (master read-only, override shows the 3Gen standard description);
CARC / RARC part merges the master denial codes too. Checked in Test Co (owner): SOP Library shows the 6 master categories with
Master badges and no edit buttons (company "REVIEW Category" keeps its 5), 21 Master badges on categories + software; master has
no SOPs yet so no SOP override seen; Code Lookup "0001" → Revenue 0001 (Master, no edit buttons), "CO-50" → CARC 50 Company
override. Lint 51.

**Stage 2 APPROVED (PO "Approved, start Stage 3" 2026-11-10).** Stage 2 built (2026-11-10). No database change. New src/lib/masterLibrary.js (master reads,
same payer = same name or name↔alias, same code = type + code, master rows get ids "m-…") + components/shared/LibraryBadge.jsx
(Master / Company / Company override / 3Gen standard). Payer Directory: master + company payers, badges on the A–Z chips; same payer
→ company card ("Company override") on top + read-only master card ("3Gen standard") below; master-only payers open read-only
(PayerCard / PayerForms source="master": read from the master, no edit / verify / report / history). Denial Navigator: master +
company codes with badges; same code → company reason + "3Gen standard" box; "What to do" = company layers + read-only "3Gen
standard steps (Master Library)"; master-only codes read-only with only the standard steps; add / import / starter / manage tools
use the company's own codes only. Nothing merges inside the master itself. Checked in Test Co (owner): payers 13 (12 Company
override, 1 Company); Aetna opens company card (editable) + 3Gen standard card (no edit buttons; aliases, Starter source, payer ID
60054, contacts from the master); Denial Navigator 50 codes (16 override, 1 company, 33 master), master cards without edit
buttons; CARC 50 shows the standard reason box + company and master step boxes; Group CO (master) shows only the standard box.
Lint 51 (the 4 errors in the touched files were there before).

**Stage 1 APPROVED (PO "Approved, start Stage 2" 2026-11-10).** Stage 1 built + migration 51 run (2026-11-10). Code pushed first (3f01615), then migration 51
(PO signed in to Supabase again). Rolled-back test (throwaway Test Co employee session + throwaway owner): employee reads master
payers 12 / denial codes 49 / codes 24 / a co_master/ file, master users 0; employee insert refused, update changes 0 rows; no
sign-in reads 0; owner update of 2 payers + insert + no-op update + delete → history change 2 / add 1 / remove 1 (no-op not
recorded), 3 owner-log lines with counts; owner_master_history shows names + changed fields; wrong key refused; nothing left
behind. Browser: Owner Console "Master Library" with Payers (12 / 9 / 25 / 25 / 28), Denials (49 / 23), SOPs (6 / 15 / 0 / 0),
Code lists (24), each Edit / Import / Export to Excel / History; History "No changes recorded yet"; Payers → Import opens the
master's Payer Directory with the Excel import open; bar "Editing MASTER LIBRARY · Shared with every company…"; Push panel gone.
Export to Excel not clicked (it downloads a file) — reads of all 8 payer tables checked instead. Note: the workspace's own name
is still "Master copy" (sidebar inside it). Lint 51.

**Master Library (PO "Go" 2026-11-10) — DONE (all 4 stages approved 2026-11-10).** Follow-ups: first real Copy to Master (e.g. a 3Gen SOP) to see a master SOP page + the SOP override layout; optional rename of the workspace from "Master copy" to "Master Library". PO chose to build it on the existing hidden Master copy
(co_master__ tables, already filled from 3Gen; owner-only writes) instead of new helix_ tables; Push to companies hidden (code kept,
nothing was ever pushed). Stage 1 (migration 51): every signed-in company user may READ the master tables (+ master files in the
co_master/ storage folder); change history per master row (before / after, who, when) + ONE owner-log line per save / import;
Owner Console "Master Data" → "Master Library" with areas Payers, Denials, SOPs, Code lists, each Edit / Import (open the
master on that page) / Export to Excel / History. Stage 2: Payer Directory + Denial Navigator show master + company together
(Master / Company badges, master read-only for companies, same payer / code → "Company override" on top, "3Gen standard" below).
Stage 3: SOP Library + Code Lookup the same way. Stage 4: owner-only "Copy to Master" in the home company (payer + details, code +
common steps, SOP + tree + current version; preview, update or skip; never moves / deletes; logged). Additive only.

**Owner look APPROVED (PO 2026-11-10) — step DONE.** Checked in the browser: Command Center body theme-owner, gold active
item / count badge / buttons, Watch badges amber-orange, no theme switcher; /owner sign-in Frost navy + gold badge + gold Sign In;
company sign-in (/) stays Frost blue and hh_last_theme stays "frost"; Test Co keeps Daylight (indigo) with only the owner strip
gold. Measured contrast: ink on gold 9.54:1 (badge, buttons, Sign In, Back), white on active item 14.75:1, Watch badge 6.5:1,
gold label on the owner strip 6.69:1, strip note 6.12:1. Lint 51.

**Owner look (PO "Go" 2026-11-10) — DONE.** Styling only. New theme-owner in themes.css: Frost dark navy glass + gold
accent #E5B454 (hover a little darker, soft gold ≈14% for highlights / active item), dark ink #1C1405 on gold buttons (never
white), Watch / warning badges amber-orange so they differ from the accent. Used on /owner sign-in (+ code step), the whole Owner
Command Center, and the "Viewing as Owner" / "Editing MASTER COPY" bar (gold strip styled on its own, same in every company
theme). Never saved as the browser's last theme → company sign-in and company users keep their own theme. Theme switcher removed
from the Command Center top bar (PO accepted). Contrast: ink on gold 9.5:1, gold on background 9.9:1, gold on cards 9.0:1, gold on
soft gold 6.9:1, white on active item 13.7:1 (white on gold 1.9:1 → not used).

**Stage 2 APPROVED (PO 2026-11-10) — step DONE.** No database change. New tab "Admin Centre" (System, first;
admins + Settings grant; can't be switched off) — src/pages/admin/AdminCentre.jsx: cards Users & roles (counts per role,
active / switched off → Team), Access & permissions (people with extra access and what → Team), Targets & processes (processes,
saved targets → Settings scrolled to targets), Pages on/off (read-only, "set by Helix Hub"), Company data imports (Payer Directory,
Denial codes, Code lists → AR Tools opened on Code lookup, Keka attendance, Clients & Payers), AI & integrations (AI on/off, key
saved or not, Keka page → Settings scrolled to AI key), Audit log (last 5 → Audit Log). Settings sections got anchors
(settings-ai / -shift / -targets). Old tabs unchanged. Checked in Test Co as owner: all 7 cards with real numbers (1 admin,
1 employee, 1 process, 2 targets, 26 / 29 pages on — Keka, Work Allocation, Ask Helix off; AI key not saved), "Open targets"
lands on the targets card, "Code lists" opens Code lookup; access logic: admin yes, manager no, manager + Settings grant yes,
supervisor no; no console errors. Lint 51.

**Stage 1 APPROVED (PO "Approved, start Stage 2" 2026-11-09).** Stage 1 built + migration 50 run (2026-11-09). Code pushed first (30c307b), then migration 50.
access.js: page_team, page_settings, masters_edit, audit_view = ADMINS; App shows a role only the tabs it may open (and falls back
from a blocked saved tab); sidebar footer role badge (Owner gold / Admin accent / Manager accent outline / Supervisor green /
Employee grey) with the team beside it. Migration 50: _may (manager passes every rule except page_settings, page_team,
masters_edit, audit_view), users guard (admin or page_team grant), _can_manage_ai_key (admin, Settings grant, owner), rcm_store
change rules re-created (shift_dst + quality_skip_procs need page_settings|page_team; other keys unchanged). Rolled-back test with
throwaway admin / manager / manager+Team grant / supervisor / employee sessions in Test Co (settings checked as the app's anon
role): admin everything; manager refused Settings / targets / clients / other accounts / shift timing / AI key, keeps payers, SOPs,
denials, MONITORS, allocation, other settings; Team grant gives Team + other accounts (+ shift timing, because that rule takes
Settings or Team); supervisor and employee as before except supervisors can no longer save shift timing (they never had the
page). Browser: owner in Test Co sees badge "Owner" and Team / Settings / Clients & Payers / Audit Log; access logic for a manager
gives Team Dashboard, Today, Prod, Quality, Hourly, Weekly, Work Alloc, Feed Monitor (no Team / Settings / Clients / Audit).
No manager account exists to sign in with. Lint 51 before and after.

**Company Admin vs Manager + Admin Centre (PO "Go" 2026-11-09) — DONE (both stages approved 2026-11-10).** Follow-up only on PO request: remove the old Team / Settings / Clients & Payers / Audit Log tabs from the sidebar now that the Admin Centre links to them. Checked first (read-only): no
managers in either company (3Gen: 1 admin, 1 supervisor, 20 employees; Test Co: 1 admin) → nobody loses access; no user data
changes. Stage 1: Settings, Team (users + roles), Access grants, Clients & Payers ("Master Data") and Audit Log become admin-only
by default (managers keep monitoring, Team Dashboard, Quality, Work Alloc, Feed Monitor and library editing — Payer Directory,
SOPs, denial guides, code lists, templates); app shows a role only the pages it may open; migration 50 changes the database rule
(_may / users guard) so managers can't save Settings, targets, processes, clients or other people's accounts — everything else a
manager saves keeps working (tested as a manager in a rolled-back run); role badge pill in the sidebar footer (Owner / Admin /
Manager / Supervisor / Employee). Stage 2: Admin Centre page (admins + owner) with cards Users & roles, Access & permissions,
Targets & processes, Pages on/off (read-only, set by Helix Hub), Company data imports, AI & integrations, Audit log — each opens
the existing page / section; old tabs stay until the PO approves removing them (later step). PO accepted: "Master Data" = Clients
& Payers only; Pages on/off read-only; individual grants still count.

**Stage 3 APPROVED (PO 2026-11-09) — step DONE.** Built + migration 49 run 2026-11-09. Code pushed first (22b6d9b),
then migration 49: payer forms (section Payer Directory) and SOP screenshots / videos (sop_media + pictures / videos inside SOP
steps + walk-through video, section SOP Library) are in the push; paths move from co_master/… to the company's folder (home: no
folder); the app copies the files right after the push (storage copy, owner key) and "Copy missing files" retries
(owner_master_files lists only pushed files the company doesn't have yet). Row fingerprint now taken per row. Rolled-back test
(QA payer + form, published SOP with a step picture + walk-through video, 2 media rows, stand-in storage records): Test Co gets
the form under its QA payer at co_testco/payer_…/zzqa.pdf, SOP step picture + video + version snapshot at co_testco/sop_zz/…,
media rows at co_testco/…; files to copy = exactly the 3 (2 after one is in place); home gets payer_…/sop_… (no folder); third
push changes nothing (a form that is its own family shows one extra "updated" on the second push, then settles); push 0.2 s;
nothing left behind. NOT tested: the real storage copy of a file (no real master files exist yet — first real test when the PO
adds a form or screenshot in the master). Browser: section hints mention files; "Copy missing files" → "Files: none needed".
Lint 51 before and after.

**Stage 2 APPROVED (PO "Approved, start Stage 3" 2026-11-09).** Stage 2 built + migration 48 run (2026-11-09). Code pushed first (7dd0daf), then migration 48
(master_hash column, helix_master_pushes, owner_master_preview / owner_master_push / owner_master_push_history). Master Data →
Master copy → "Push to companies…": tick sections (Payer Directory, Denial guides, Code lists, SOP Library, Task targets) and
companies → Preview (the real push run in the database and cancelled) → per company a table New / Updated / Unchanged / Kept:
company's own / Kept: changed here / Skipped: payer is company's own / Could not apply, with names → Push (one company per call,
all or nothing; button only after a fresh preview) → Push history. Rule refined while building: payer details are not added under
a company's own payer, but containers (SOP categories / software / tasks, denial codes) take master children under the company's
own same-named row (otherwise denial steps / SOPs could never reach companies that already have the standard codes). Rolled-back
database test with Test Co (seeded master + a QA payer, code, step, published SOP, task target): preview = push and leaves
nothing; preview 0.3 s, push 0.2 s; Test Co: 12 own payers kept (their 25 contacts / 9 IDs / 25 limits / 28 notes skipped),
34 denial codes + 8 steps + 24 codes + SOP tree + SOP version + task target added; second push changes nothing; Test Co edit kept
("changed here"); master change updated; Test Co's own rows byte-for-byte unchanged; history / owner log / Test Co Audit Log 3 / 3 / 3;
wrong key, MASTER as target, unknown section refused; nothing left behind. Home preview: 12 payers, 49 codes, 24 codes, all
categories / software kept as home's own. Master filled for real 2026-11-09 (PO asked): "Start from 3Gen Consulting's lists" → 12 payers, 9 IDs, 25 contacts, 25 limits,
28 notes, 49 denial codes, 23 steps, 24 codes, 6 SOP categories, 15 software. Preview of Test Co in the browser (NOT pushed):
85 new · 0 updated · 44 kept (payers 12 kept as Test Co's own → their 87 details skipped; categories 6 + software 15 + denial
codes 33 + steps 7 + codes 24 new; 16 codes + 16 steps kept as Test Co's own); database checked after: no push, no Test Co rows
changed. Names list moved to a full-width line under each row. Lint 51 before and after.

**Stage 1 APPROVED (PO "Approved, start Stage 2" 2026-11-09).** Stage 1 built + migration 47 run (2026-11-09). Code pushed first (7f89ea8), then migration 47:
hidden workspace "Master copy" (code MASTER, prefix co_master__, companies.is_master, 77 tables, no users); master_id +
master_pushed_at on the 17 master tables in home, Test Co and the master. App: listCompanies() never returns the master (checked:
Overview, People, Master Data cards show only 3Gen + Test Co); Master Data → "Master copy" card (rows per list, Edit master copy,
"Start from 3Gen Consulting's lists" while empty, Push to companies = Stage 2); Edit master copy opens Payer Directory with a
yellow bar "Editing MASTER COPY · [Master copy ▼] · Companies get these changes only when you push them · Back". Rolled-back
database test of the seed (16 checks): copies 12 payers, 9 payer IDs, 25 contacts, 25 base limits, 28 notes, 49 denial codes,
23 steps, 24 codes, 6 SOP categories, 15 software (home has 0 SOPs / task_configs); every link points at the right parent
(9 / 9 payer IDs, 23 / 23 steps, 15 / 15 software); home unchanged; second run refused; wrong key refused; nothing left behind.
The real "Start from 3Gen's lists" click is left to the PO (one-time). Lint 51 before and after.

**Master copy + Push to companies (PO "Go" 2026-11-09) — DONE (all 3 stages approved 2026-11-09).** Master filled from 3Gen; nothing pushed to any company yet. Follow-ups: first real file copy when the PO adds a form / screenshot to the master; optional "link matching rows to the master" (set aside by the PO). 3 stages, PO approval after each; database
additive only. Master copy = a hidden workspace (never on login, company lists, People, Performance, seats) the owner opens from
Command Center → Master Data → "Edit master copy" and edits with the EXISTING pages (Payer Directory, Denial Navigator admin, SOP
Library, Code Lookup lists, Settings task targets); bar "Editing MASTER COPY". Pushed rows carry a new `master_id` (+ last-pushed
time) — NOT `source` (already means where a row came from, e.g. Claim.MD). Rows without master_id belong to the company and are
never touched. Sections: Payer Directory (payers, plans, payer IDs, contacts, notes, auth rules, base limits — never client limits),
Denial guides (CARC / RARC codes, common + payer steps — never client steps), Code lists (revenue, HIPPS, ICD-10), SOP Library
(categories, software, tasks, SOP text + steps; an updated SOP gets a new version → staff acknowledge as usual; never client SOPs or
read history), Task targets (defaults only). Preview runs the real push in the database and cancels it: per company + section New /
Updated / Unchanged / Kept (company's own: same name or code not from master) / Kept (changed here after the last push); push is one
step per company; logged in owner log + each company's Audit Log + push history. Stage 1 (migration 47): master workspace,
master_id columns everywhere, "Edit master copy" bar, master hidden from lists, one-time "Start from 3Gen's lists" (3Gen's rows stay
as they are). Stage 2: preview + push + history. Stage 3: payer form PDFs + SOP screenshots / videos copied with the push. PO
accepted: master_id not source; matching company rows kept as theirs; company edits after a push kept; start from 3Gen's lists.

**Stage 3 APPROVED (PO 2026-11-09) — step DONE.** Built 2026-11-09. No database change. Performance: Prod % + Quality %
per company for this week (Mon–today) and this month (1st–today) with report / people counts and colour bars (Prod Monitor
colours). Checked: function gives Test Co 2 reports, Prod 30.9 %, Quality 100 % for Aug–Nov; November shows 0 reports for both
companies (true: home's last daily report is 2026-07-27, Test Co's 2026-10-31), so the page shows dashes today. Master Data
(read-only): card per company with active clients / payers / processes (3Gen 0 / 12 / 1, Test Co 1 / 13 / 1; click a count to
list it), list with Clients / Payers / Processes, search, company, status (checked: 25 payers, search "aetna" → 2), "Open to
edit" opens that company's Clients & Payers page. Rows loaded 1000 at a time (Supabase limit). Lint 51 before and after.

**Stage 2 APPROVED (PO "Approved, start Stage 3" 2026-11-09).** Stage 2 built + migration 46 run (2026-11-09), waiting for PO look + approval.** People: every user in every company (24),
search name / ID, filters company / role / status (checked: Test Co 2, Test Co admins 1, search 1010 → 1, 375 px no sideways
scroll); Sign in as / Change role / Reset password / Switch off on each row; Change role box opens + Cancel (no real user changed).
Code pushed first (f233da0), then migration 46. Rolled-back database test (throwaway owner + users in Test Co and home, nothing
left behind): wrong key refused, bad role, unknown company, unknown person, same role, change works, sessions ended, company
Audit Log + owner log rows (home logged as __home__). The test caught a bug (EXECUTE … INTO doesn't set FOUND → unknown person
not refused, home users "not found"); fixed in the migration file and re-run. Switch off / reset password already end sessions
(existing triggers), so no extra sign-out function was needed.

**Stage 1 APPROVED (PO "Approved, start Stage 2" 2026-11-09).** Checked in the browser (owner session): menu of 8 pages with line icons,
top bar titles, Overview totals (5 KPI cards), alerts (all clear today), company cards with health (both Good), other pages open
(People / Master Data / Performance show "coming in Stage 2 / 3"); Open Test Co → owner bar → switch to 3Gen and back (sidebar
name + pages-off count follow; shell remounts per company; old company session ended); Back to Command Center → Overview, Frost;
switches logged as "Opened a company as admin"; 375 px: ☰ menu slides in, no sideways scroll. Lint: no new problems (51 before
and after). Emoji removed from owner pages (log labels, broadcast types, Sign in as, Pause / Resume).

**Owner Command Center (PO "Go" 2026-11-09) — DONE (all 3 stages approved 2026-11-09).** Performance shows numbers once November daily reports are submitted. Owner Console redesigned in Frost Glass, 3 stages, PO
approval after each. Stage 1 (no database): left sidebar (Overview, Companies, People, Master Data, Performance, Broadcasts,
Security, Platform; line icons, no emoji; ☰ on phones); Overview = platform totals, alert list, card per company with health
(Problem: paused / over seat limit / needs sync · Watch: no sign-ins 7 days / no reports this week · Good); purple banner → bar
"Viewing as Owner · [Company ▼] · Back to Command Center" (switch company directly, logged like Open). Existing tabs keep working
inside the new layout. Stage 2 (migration 46, additive: functions only): People = every user in every company, search name / ID,
filter company / role / status; reset password, sign in as, switch off (+ signed out within ~2 min), change role (employee /
supervisor / manager / admin; signs them out so it applies); every action in the owner log AND the company's Audit Log. Stage 3:
Performance = Prod % (Prod Monitor formula) and Quality % (average of daily-report quality) per company, this week (Mon–today) and
this month, with report counts; Master Data = per-company counts + read-only search of clients / payers / processes with "Open in
company" to edit (PO accepted read-only).

**Stage 2 APPROVED (PO 2026-11-09) — step DONE.** Built + migration 45 run 2026-11-09. Code pushed first (c923ee5), then migration 45
run by Claude. Checked: RFC 6238 vectors (5/5) + base32; new tables and internal functions not readable by the app; a failed
sign-in shows in the log with IP; the PO's own owner session survived. Full checklist run by Claude in ONE rolled-back database
transaction with two throwaway owners (29/29 passed, nothing left behind): password-only sign-in, password no longer works as a
session key, setup (wrong password refused, off until confirmed), confirm (wrong code refused, 8 recovery codes), sign-in asks for a
code, wrong / reused / made-up codes refused, recovery code works once (lower case + no dash accepted), password change needs the
code, other owner sees "2-step on" and can reset (needs own password), lockout after 5 wrong passwords (right password refused while
locked, other owner unaffected), turn off needs the right code; every action logged. NOT done: scanning a real QR with a phone app and
clicking through the screens with 2-step on — PO to do when turning it on for their own account (add a second owner first, so
"Reset 2-step" is possible).

**Stage 1 APPROVED (PO "Approved, start Stage 2" 2026-11-09).** Checked in a signed-out tab: company step, wrong company message, step 2, Forgot
Password view, wrong owner sign-in message, eye button (aria-label + aria-pressed flip; input type switches), themed colours for all
four themes (computed), 375 px no sideways scroll. Screenshots unreliable (window not drawing) — PO to look. Real sign-in not run by
Claude. `/owner` on the live site to be checked after deploy.

**Login redesign + owner entrance + owner 2-step (PO "Go" 2026-11-09) — DONE (approved 2026-11-09).** Follow-ups: PO turns on 2-step for own account (add a second owner first); later "2-step required" switch; check `/owner` on the live site. Sign-in behaviour for employees unchanged.
Stage 1 (no database): Frost Glass Login on theme variables (last theme on this browser, default Frost); owner link removed from the
company step → very small "Owner" footer link + `/owner` address (dark "Owner Command Center", crown / shield; `vercel.json` rewrite;
check on the live site); show / hide eye = real button with aria-label; Owner Console keeps its look. Stage 2 (migration 45): TOTP
checked in the database (password → 5-minute pass → code → session key; codes not reusable); setup with QR in Owners & security (QR
drawn in the browser, one small library); 8 one-time recovery codes (stored scrambled); another owner can reset (logged); turning off
needs password + code. Security gaps closed: `_is_owner` accepts session keys only (password no longer works there);
`owner_change_password` needs a verified session (+ code when on); owner lockout 15 min after 5 wrong passwords / codes; failed
sign-ins returned as results (a raised error would roll back the log row). Log: success, wrong password, wrong code, lockout, recovery
code used, 2-step on / off / reset, with IP; unknown usernames logged as "(unknown)", never the typed text. PO decision: optional
first, red warning until set up; required switch is a follow-up after all owners enrol. Rollout: code first, then migration (new
screen works with the old function). Test with RFC 6238 vectors in a rolled-back transaction + a PO-created test owner.

**Part 2 (My Reports, My Progress, My Allocation) APPROVED by PO 2026-11-09.** Checked as test employee 1010 in Test Co: My
Reports in Daylight (week ‹ › and Productivity / Quality switches work), My Progress in Frost, both at 375 px (no page sideways
scroll; Progress tiles 2 per row). My Announcements (employee) also opened: looks right. My Allocation NOT seen in the browser (Work
Alloc is switched off in Test Co) — lint + build only; day-detail window not seen (no reports logged). Lint: same old problems as
before in all three files. Theme left on Daylight.

**Part 1 (Daily Report) APPROVED by PO 2026-11-09.** Checked as test employee 1010 in Test Co (owner sign-in as) in all four
themes at 1440 px and at 375 px (no page sideways scroll; KPI + slots 2 per row, sections stack). On screen only, nothing saved
(requests were reads): Present / First Half / Absent choices and their notes; deficit alert with a typed count; call strip. Not seen
(need saved data or other dates): holiday, Auth, submitted, editing-expired banners. Test employee's theme left on Daylight.

**Frost Glass — employee pages (PO "Go" 2026-11-09) — DONE, both parts approved.** Styling only (formula, targets, downtime, hourly counts,
saving, 24-hour edit window, reports, exports, allocations unchanged; no database change). Two parts, each for PO approval. Part 1 —
Daily Report (`ProdReport.jsx`, 44 fixed colours): old heading → filter card with date, name / processes / target / shift, Export +
Save; attendance / leave choices → themed toggles; banners → themed notices (same wording); KPI panel + hourly slots + call strip in
theme colours. Part 2 — My Reports, My Progress, My Allocation: old headings → intro card; fixed purple → accent; table cards; My
Progress tiles wrap on phones. Test: PO signs in as a test employee in Test Co; no report saved.

**Frost Glass redesign — status 2026-11-06:** every main-menu page people can open now has the new look (Sidebar, top bar,
Team Dashboard, Today, Prod Monitor, Quality, Hourly, Weekly / Monthly, Team / My Team, all Workbench pages, Feed Monitor, Settings,
Clients & Payers, Audit Log, Announcements, Team Feed; employee Daily Report, My Reports, My Progress added 2026-11-09). Attendance (Keka) is restyled but switched off in both companies (not seen).
Not restyled (switched off in both companies, PO "skip"): Alloc Monitor, Work Alloc. Other screens not part of the main menu (sign-in,
Owner Console, Ask Helix) keep their current look — colours already
follow the theme where they use the shared styles. Shared fixes made along the way (every page): old badges / number tiles follow the
theme, checkboxes no longer stretch, card-style buttons readable on dark themes, header filters sit side by side.

**Frost Glass page 26 — Team Feed (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06 (redesign approved).** Checked in Test Co (owner, view only)
in Daylight + Frost at 1440 px and at 375 px (no page sideways scroll): intro card + Refresh / Friends, post box, 1 post card; Friends
panel opened ("No friends yet") and closed; nothing posted / reacted / shared / deleted. Lint: same old warnings. The amber
close-friend button and the red upload / GIF error texts were not seen (no friends, no failed upload). Test Co theme left on Daylight. Styling only (posting, photos / GIFs, visibility,
reactions, comments, sharing, deleting, Friends panel unchanged; no database change). `TeamFeed.jsx`: old heading → intro card with
Refresh + Friends; upload / GIF error text → theme red; composer in the shared page layout. `FriendsPanel.jsx`: close-friend button
fixed orange → theme amber. Test in Test Co, view only (Friends panel opened + closed).

**Frost Glass page 25 — Announcements (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Admin page checked in Test Co
(owner, nothing sent) in Daylight + Frost at 1440 px and at 375 px (no page sideways scroll): intro card + Refresh, send form, Filter
& Stats, history card with the accent avatar. Employee page (My Announcements): lint (same 3 old warnings) + build only — not opened
(needs an employee login). Test Co theme left on Daylight. Styling only (sending, picture uploads, priorities,
read tracking, replies, picture viewer unchanged; no database change). `AdminFeedback.jsx` + `EmpFeedback.jsx`: old heading → intro
card with the unread pill + Refresh; sender avatars → theme accent (was a fixed purple gradient); upload error → theme red. Priority
edges, number tiles, send form, dark picture viewer unchanged. Admin page tested in Test Co (nothing sent); employee page code +
build only.

**Frost Glass page 24 — Audit Log (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in Test Co (owner) in Daylight +
Frost at 1440 px and at 375 px (no page sideways scroll): all filters on one row; 70 entries; search for a made-up term → centred
"No activity found…", cleared → 70 again; no export. Test Co theme left on Daylight. Styling only (read-only log, date range, Everyone / All
actions filters, search, row limit, Export CSV unchanged; no database change). `AuditLog.jsx`: old heading → intro card; log →
table card with the shared side-by-side filter row; Export themed; loading / error / empty messages centred (error stays red);
no-access message centred. Test in Test Co (filters only, no export).

**Frost Glass page 23 — Clients & Payers (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in Test Co (owner, view
only) in Daylight + Frost at 1440 px and at 375 px (no page sideways scroll): Clients (1) and Payers (13) toggles stay 30 px high;
table card with alias pills and Edit / Make Inactive; nothing added / edited / made inactive. Fixed while testing: the search box and
status filter in the card header stacked on two rows — the filter group now fills the header and its fields sit side by side (same
rule as Team; Team's 5 filters re-checked, one row). Test Co theme left on Daylight. Styling only (lists, search, status filter, add /
edit / make inactive unchanged; never deleted; no database change). `MasterData.jsx`: old heading → intro card; Clients / Payers →
same-size themed toggles; list → table card; Edit compact, Make inactive red / Reactivate green; no-access message centred. Add /
Edit window unchanged. Test in Test Co, view only.

**Frost Glass page 22 — Settings (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in Test Co (owner, view only) in
Daylight + Frost at 1440 px and at 375 px (no page sideways scroll): intro card + Anthropic API Key, Shift Timing, Productivity Tasks &
Weightage cards; nothing typed / saved. Lint: one old error in Settings.jsx (unchanged). Test Co theme left on Daylight. Styling only (API key on the server, shift timing, task
targets / weightage, task add / edit / delete unchanged; no database change). `Settings.jsx`: old heading → intro card; cards in the
shared page layout (even spacing). Cards, labels, buttons already themed. Test in Test Co, view only (no key typed / saved).

**Frost Glass page 21 — Feed Monitor (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in Test Co (owner, view
only) in Daylight + Frost at 1440 px and at 375 px (no page sideways scroll): 1 post card with Hide / Delete; search "zzzz" → themed
"No posts found.", cleared → post back; nothing hidden / deleted. A hidden (faded) post was not seen. Test Co theme left on Daylight. PO: skip the switched-off pages (Alloc Monitor, Work
Alloc) for now. Styling only (loading, search, Hide / Unhide, Delete + confirm unchanged; no database change). `FeedMonitor.jsx`: old
heading → shared filter card (search, Refresh, "All Team Feed posts … N total"); post cards themed, hidden posts stay faded; Hide /
Delete → compact themed buttons (Delete red); empty message centred. Test in 3Gen, view only.

**Frost Glass page 20 — Attendance (Keka) (PO "Go" 2026-11-06) — BUILT, NOT seen in the browser (switched off); PO moved on 2026-11-06.** Lint
(only the old warning) + build pass. The page is switched off for both 3Gen and Test Co (Owner Console → Manage), so it could not be
opened; company settings were not changed to look. Alloc Monitor and Work Alloc are switched off in both companies too. Styling only (Keka import + mapping, numbers,
filters, tables unchanged; no database change). `Dashboard.jsx`: old "Dashboard" heading → shared filter card (date / Process /
Status, "Keka attendance · date", Refresh + Import on the right); table cards in the Today style. Number tiles already themed;
`.stat-value.col-blue` → theme accent (shell.css). Import window unchanged (already themed). Test in 3Gen, view only.

**Frost Glass page 19 — Reports (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only) in
Frost + Daylight at 1440 px and at 375 px (no page sideways scroll); both tabs opened (Denial trends: filters, 3 tiles, 4 chart
cards; Weekly client report: client + week pickers); no export / email / AI summary. 3Gen has no denials, so the charts were not
seen with data. Owner theme left on Frost. Workbench now done except Ask Helix (floating button). Styling only (reports, numbers, charts, exports, email
text, access unchanged; no database change). `Reports.jsx`: old heading → intro card; tabs → themed toggles. Both reports already
themed — no changes. Test in 3Gen, view only (no export / email / AI summary).

**Frost Glass page 18 — QA Audits (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only) in
Frost + Daylight at 1440 px and at 375 px (no page sideways scroll); all six tabs opened (Audit, My audits, Mistakes & fixes,
Sampling, Results, Scorecards & categories); nothing started / scored / skipped. 3Gen has no queued / draft / disputed audits, so the
To-do lists and their buttons were not seen. Owner theme left on Frost. Styling only (audits, scoring, critical fails, disputes,
acknowledgements, sampling, scorecards, error library unchanged; no database change). `QaAudits.jsx`: old heading → intro card; tabs
→ themed toggles; To-do queue: "+ New audit" themed, lists in the shared table style, Resolve / Continue / Start / Skip → compact
themed buttons, empty message centred. Six parts already themed — no changes. Test in 3Gen, view only.

**Frost Glass page 17 — Credentialing (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only)
in Frost + Daylight at 1440 px and at 375 px (no page sideways scroll); all four tabs opened (Due soon, Providers, Enrollments,
Enrollment checklist); nothing added / edited, AI checklist not run. 3Gen has no providers, so provider details and the payer card
back button were not seen. Owner theme left on Frost. Styling only (providers, enrollments, CAQH /
revalidation dates, warnings, checklist, saving unchanged; no database change). `Credentialing.jsx`: old heading → intro card; tabs
→ themed toggles; "← Back to Credentialing" → themed button. Parts already themed — no changes. Test in 3Gen, view only.

**Frost Glass page 16 — Training (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only) in
Frost + Daylight at 1440 px and at 375 px (no page sideways scroll); all three tabs opened (My training empty message, Team
progress filters, Manage paths); nothing ticked / edited. 3Gen has no learning paths, so path cards and progress bars were not
seen. Owner theme left on Frost. Styling only (paths, items, ticking done, assignments,
progress, editing unchanged; no database change). `Training.jsx`: old heading → intro card; tabs → themed toggles; empty message
centred; "← Back to training" → themed button. Parts already themed — no changes. Test in 3Gen, view only.

**Frost Glass page 15 — SOP Library (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only)
in Frost + Daylight at 1440 px and at 375 px (no page sideways scroll): intro card + "+ Category", filters, 7 category cards with
105 compact row buttons, a software row expanded ("No tasks yet."); nothing edited / moved. 3Gen has no SOPs and nothing to
acknowledge, so an opened SOP page and the amber "To acknowledge" card were not seen. Owner theme left on Frost. Styling only (tree, search / filters, opening SOPs,
versions / acknowledgements, editing, reordering, starter categories / software, Print / PDF unchanged; no database change).
`SopLibrary.jsx`: old heading → intro card with the editor buttons on the right; "To acknowledge" card keeps its amber edge (theme
amber); filters sized consistently; tree layout kept, row buttons → compact themed buttons. SOP page, editors unchanged (already
themed); the print / PDF page keeps its fixed light colours on purpose. Test in 3Gen, view only.

**Frost Glass page 14 — Payer Updates (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only)
in Frost + Daylight at 1440 px and at 375 px (no page sideways scroll); all five tabs opened (For my team, All updates, By bulletin,
Upload bulletin, Directory suggestions); nothing uploaded / approved / marked read. 3Gen has no updates in the last 30 days and no
upload was made, so the unread edge and warning-row tint were not seen. Owner theme left on Frost. Styling only (bulletins, AI reading, patient-info
checks, read counts, directory suggestions, approvals, saving unchanged; no database change). `PayerUpdates.jsx`: old heading →
intro card; tabs → themed toggles. `UpdatesForTeam.jsx`: unread edge `var(--primary, #3b82f6)` → `var(--accent)`.
`BulletinUpload.jsx`: warning-row tint `var(--warning-bg, …)` (no such variable) → `var(--warn-bg, …)`. Test in 3Gen, view only.

**Frost Glass page 13 — Medicare Trackers (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view
only) in Frost + Daylight at 1440 px and at 375 px (no page sideways scroll); all four tabs opened; nothing added / uploaded /
closed. Fixed while testing (every page, CSS only): buttons styled as cards (Medicare Overview tiles, also Training path editor)
showed near-black numbers on dark themes — browsers don't pass the text colour into buttons — now they use the theme text colour.
Owner theme left on Frost. Styling only (trackers, due dates, RTP uploads,
assigning, 90-day clearing unchanged; no database change). `MedicareTrackers.jsx`: old heading → intro card; tabs → themed toggles
(open counts kept). The four parts already themed — no changes. Test in 3Gen, view only (each tab opened).

**Frost Glass page 12 — AR Tools (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only) in
Frost + Daylight at 1440 px and at 375 px (no page sideways scroll); all 8 tools opened (each picker button stays 30 px high when
selected); nothing copied, saved or opened. Owner theme left on Frost. Styling only (tools, calculations, notes, portal links
unchanged; nothing typed is saved; no database change). `ARTools.jsx`: old heading → intro card; tool picker → same-size themed
toggles (the selected one no longer grows); note-format message → notice. The eight tools already themed — no changes. Test in
3Gen, view only (every tool opened).

**Frost Glass page 11 — Notice Board (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only)
in Frost + Daylight at 1440 px and at 375 px (no page sideways scroll); all four views switch; "+ Post a notice" window opened
(11 fields) and cancelled — nothing posted. 3Gen has no notices in any view, so the notice cards (pinned edge, buttons) were not
seen with real notices. Owner theme left on Frost. Styling only (notices, must-read, "I've read this",
pin, archive, posting, links unchanged; no database change). `NoticeBoard.jsx`: old heading → intro card with "+ Post a notice";
views → themed toggles; notice cards keep pinned edge / focus outline / faded expired; link + action buttons → compact themed
buttons. `NoticeEditor` unchanged (already themed). Test in 3Gen, view only.

**Frost Glass page 10 — Handover & Escalations (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner,
view only) in Frost + Daylight at 1440 px and at 375 px (no page sideways scroll); all four tabs opened (My handover form, For my
team, Escalations, Overview); nothing submitted. The unread-handover accent edge was not seen (no handovers in 3Gen). Owner theme
left on Frost. Styling only (handovers, read marks,
escalations, assigning, saving unchanged; no database change). `HandoverEscalations.jsx`: old heading → intro card, tabs → themed
toggles (counts kept). `HandoverInbox.jsx`: unread edge `var(--primary, #3b82f6)` (no such variable → always blue) → `var(--accent)`.
Test in 3Gen, view only (tabs switched, nothing submitted).

**Frost Glass page 9 — Client Queries (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only)
in Frost + Daylight at 1440 px and at 375 px (no page sideways scroll): My queries / All queries (5 filters) / Aging tabs; "+ New
query" window opened and cancelled (nothing saved). Fixed while testing (every page, CSS only): checkboxes / radios were stretched
to full width by the old `input { width: 100% }` rule, pushing them away from their labels — now they size to themselves (accent
colour). Owner theme left on Frost. Styling only (queries, tabs, chasing, aging, saving
unchanged; no database change). Only `ClientQueries.jsx`: old heading → intro card with "+ New query" on the right; tabs → themed
toggles (counts kept). Its parts (`QueryList`, `QueryAging`, `QueryEditor`) already follow the theme — no changes. Test in 3Gen,
view only (+ New query window opened and cancelled).

**Frost Glass page 8 — Smart Worklist (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Smart Worklist is switched off for
3Gen, so checked in Test Co (owner, view only) in Daylight + Frost at 1440 px and at 375 px (no page sideways scroll): My worklist,
Follow-ups (4 tiles), Manage (REVIEW Worklist opened → claim table + priority pills, then back; nothing saved). Shared CSS made
the older `.badge-*` labels and `.stat-card` tiles follow the theme on every page (colours / shape only), so the four sub-parts
(`MyWorklist`, `Followups`, `WorklistManage`, `WorklistUpload`) needed no markup changes — only `SmartWorklist.jsx` changed. Owner
themes left as they were (3Gen Frost, Test Co Daylight). Styling only (tabs, uploads, assigning, statuses,
follow-ups, closing, automatic clearing unchanged; no database change; claim details untouched). Files: `SmartWorklist.jsx`,
`MyWorklist.jsx`, `Followups.jsx`, `WorklistManage.jsx`, `WorklistUpload.jsx`. Old heading → small intro card; tabs → themed toggles;
claim cards keep their coloured left edge (theme colours); labels → `Pill`; tables / buttons themed; 🔒 note → notice. Plus: the
old shared `.badge-*` colours (used on ~20 pages) follow the theme's pill colours (CSS only). Test in 3Gen view only (no upload /
assign / status change).

**Frost Glass page 7 — Team (admin) + My Team (supervisor) (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Admin Team
checked in 3Gen (owner, view only): Frost + Daylight at 1440 px, 375 px (no page sideways scroll); 22 users, 2 projects, 14 rows,
role / status pills; an Edit window opened and was cancelled (nothing saved); no drag-reorder tried. My Team (supervisor) not opened
in the browser (needs a supervisor login) — lint + build only. Pop-up windows left unchanged (their buttons already follow the
theme). Owner theme left on Frost. Styling only (users, projects,
sub-processes, reset approvals, drag-to-reorder, Enable / Disable and every save unchanged; no database change). Old header → small
summary card + actions; reset requests → amber-edged card; sub-processes / roles / team / QA / status / ramp → `Pill`; action
buttons themed (Disable red, Enable green); drag handle + faded disabled rows kept; window buttons themed — the big user form keeps
its layout (roles, permissions, passwords). My Team: same summary card, reset card, roster table with pills. Test as owner in 3Gen,
view only (a window opened + cancelled; no drag-reorder — it saves).

**Frost Glass page 6 — Weekly / Monthly (Performance Summary, PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in
3Gen (owner, view only): Weekly in Frost and Monthly in Daylight at 1440 px, 375 px in Frost (cards 2 per row, charts 1 column, no
page sideways scroll); ‹ → Oct 2026 (22 working days), › back to Nov 2026 (21); a chart day opens the themed Daily Breakdown and
closes. 3Gen has no daily reports this week / month, so ranking bars and coloured values were not seen with real numbers. AI Summary
Email not run (no Anthropic credit). Owner theme left on Frost. Styling only (same periods,
‹ › navigation, filters, numbers, rankings, Export CSV, AI Summary Email, day breakdown; no database change). One file
(`Summary.jsx`) serves both tabs. Old header → shared filter card (mode toggles, ‹ ›, Process / Status / Agent, period · working days,
actions right); 6 `KpiCard`s (colours from the theme, faint big emoji removed); 4 glass chart cards (best / lowest strip in theme
green / red; Productivity / Quality keep their band colours; Call volume / Call hours use the theme accent); Rankings table card
(medals kept, prod bar + quality in theme bands, orange band kept orange, top-3 tint themed); day breakdown + AI email box themed.

**Frost Glass page 5 — Hourly (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only) in
Frost + Daylight at 1440 px and at 375 px (no page sideways scroll; table scrolls inside its card with names frozen); 12 rows,
status pills, 4 cards. 3Gen has no hourly counts today, so the Team Total row (shown only when someone filed) was not seen.
Owner theme left on Frost. Styling only (same slots, search, filters, totals, filed /
pending, refresh, Edit window + save; no database change). Old header → shared filter card (date · filed · pending · last refresh
at the end); 4 `KpiCard`s; table in a solid card with frozen names (Quality's grid styles made shared as `.fg-grid`); status →
`Pill`; Edit → themed button; Team Total row themed; window buttons themed.

**Frost Glass page 4 — Quality (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only) in
Frost + Daylight at 1440 px and at 375 px (no page sideways scroll; grid scrolls inside its card with names frozen); range 7 → 7 day
columns, 14 → 14. 3Gen has no quality values in the range, so the cell pills were not seen with real numbers (same `Pill` as Today /
Prod Monitor). Owner theme left on Frost. Styling only (same dates, ranges, process filter, colour
limits 98 / 90, averages, click-to-enter window and save; no database change; no new number cards). In-page heading removed (top
bar has it); filters → shared `.fg-bar` with range / process as toggle buttons; pending line → themed notice; grid in a solid card
(frozen name column), cell values / Leave / Bypassed / Pending → small `Pill`s, holiday column tinted; edit box loses fixed colours.

**Fix — Prod Monitor "NaN%" (PO "Approved, fix NaN%" 2026-11-06) — DONE.** People with no report showed "NaN%" Prod % and
"Below Target": the page's `p()` divided an empty total. Now `p()` returns null when there is no total → "—" and "No Data". Real
percentages unchanged (45/50 → 90 %, 60/50 → 120 %); averages and "On track" already skipped these rows. Side effect: a saved row
with an empty total (e.g. leave) shows "—" instead of "0%" (its On Leave / Bypassed pill unchanged). Checked in 3Gen: 12 rows today
→ all "—" / "No Data", no NaN anywhere; 3Gen has no daily reports 29 Oct – 6 Nov, so real numbers were checked with the helper.
Today was never affected (it only calculates when a report exists).

**Frost Glass page 3 — Prod Monitor (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only —
the Bypass window was opened and cancelled, nothing saved) in Frost + Daylight at 1440 px and at 375 px (no sideways scroll); Today
re-checked after the class rename (unchanged). Fixed while testing: selected toggle buttons (`.ui-btn.on`) lost to the themed
secondary style — the rule now lives in `ui.css`. Found, NOT changed (logic): people with no report today show "NaN%" Prod % and
"Below Target" on Prod Monitor (same before the restyle) — waiting for a PO decision. Owner theme left on Frost. Styling only (same numbers, filters, pins, Bypass /
Quality / Q Bypass / Counts actions + windows, same saves; no database change). Filter card (date + team avg at the end); holiday
notice; 4 `KpiCard`s; table statuses / Prod % / Auth Y / Quality Pending → `Pill`, deficit ▼▲ kept; action buttons → themed
`Button` (Remove red); window choice buttons → themed toggles, textareas lose fixed colours. Today's `.td-*` styles renamed to shared
`.fg-*` names (class names only) so later pages reuse them.

**Frost Glass page 2 — Today (PO "Go" 2026-11-06) — APPROVED by PO 2026-11-06.** Checked in 3Gen (owner, view only) in
Frost / Daylight / Slate at 1440 px and Frost at 375 px (no sideways scroll); Pinned only on → 0 rows / off → 12; owner theme left on
Frost. `--col-orange` now follows the theme (amber). AI Email not run (Anthropic account has no credit) — only its text box changed. Styling only (same numbers, filters, buttons, pins, AI Email,
employee pop-up; no database change). Old page header → one filter / action card (title is in the top bar); holiday banner → themed
amber notice; 5 stat cards → `KpiCard` (new optional `valueClass` keeps the green / amber / red value colour); chart in a glass card
(shared `BarChart` unchanged — 4 other pages use it); Submission Tracker statuses, Prod % and the count → `Pill`; AI Email text box
themed; phones: filters wrap, cards 2 per row. Next pages after approval: Prod Monitor → Quality → Hourly → Weekly / Monthly → Team →
Workbench pages, one plan + "go" each.

**Frost Glass redesign — Sidebar + Team Dashboard first (PO request 2026-11-06, "Go") — APPROVED by PO 2026-11-06.**
Styling only: no logic, data, calculations or permissions change; no database change. PO screenshots (Frost / Slate / Daylight)
are the reference. Other pages follow page by page after the PO approves these two.
Built + checked 2026-11-06 in Test Co (owner): all four themes on the Team Dashboard (1440 px) and on phone (375 px, no sideways
scroll; ☰ drawer; theme menu); icons-only mode; Workbench tile opens Payer Directory; theme saved and restored after reload; other
pages (Today, Payer Directory) take the theme colours. Owner's theme left on Daylight (was an old light theme). Choices made while
building: non-Workbench sections list their pages under the heading, Workbench keeps its 4 sub-groups (fly-outs) so the admin menu
stays short; no bell (no notifications behind it); the dashboard's big header title moved to the top bar (period / scope pills
stay); the KPI cards replace the Prod % / Quality % / Shrinkage badges (same numbers + same drills) and show the change from the
previous period (Achieved compares achieved, its small tile still compares Prod % as before). Sign-in page and Owner Console keep
their old look (no theme class there). New files: `components/ui/themes.css`, `shell.css`, `ThemeSwitcher.jsx`, `NavIcon.jsx`,
`Pill.jsx`; `docs/DESIGN.md` section 0.
- `src/components/ui/themes.css`: 4 themes as variables — Frost (default, dark navy glass, #5EB8FF), Daylight (light glass, #4F46E5),
  Slate (white workspace, dark solid sidebar, #0F766E, no blur), Violet (dark glass, #A78BFA). Tokens: background, panel, panel
  border, text, muted, dividers, inputs, accent, sidebar colours, green / amber / red pills, `--blur`. The old variables (`--bg`,
  `--surface`, `--text`, `--accent`, `--border`, `--success`…) point at the new ones so other pages take the colours (not the layout).
  Frost / Violet keep the `dark` body class so the existing dark rules still apply. Starfield off.
- Theme choice still saved in `prefs_<emp_id>.theme` (rcm_store). Old ids map: light / mist / rose / amber → Daylight; dark / dusk /
  ocean / forest → Frost; slate / highcontrast → Slate; violet → Violet. Switcher in the top bar (4 swatches; one button on phones)
  and in Profile.
- Sidebar: logo block, section headings, line icon per item, accent bar on the active item, name + role at the bottom. Pins,
  icons-only mode, phone drawer kept; Workbench keeps its sub-groups (fly-outs), other sections list their pages under the heading.
- Top bar (all pages): glass, title + subtitle, search field (Ctrl K), theme switcher, clock. Blur only on sidebar + top bar.
- Team Dashboard: 4 KPI cards (Prod %, Quality %, Achieved vs target, Shrinkage — existing numbers + existing drills), weekly bar
  chart, "Needs attention" cards, team table, new Workbench quick tiles (open pages the person can already open). All existing
  sections kept, restyled.
- Shared `Card`, `Button`, `Pill`, `Table`, `PageHeader` in `src/components/ui/`; `docs/DESIGN.md` updated.

**Smoke test, login → every page (PO request 2026-11-04) — DONE.**
Demo data loaded in Test Co (removed after). Login: unknown company → clear message; company by name and by code; wrong password →
"Invalid Employee ID or password."; lowercase ID accepted; session created, no password in the browser; sign-out ends the session.
Employee DEMO-03: Daily Report save ✓; all 21 pages open, 0 failed requests. Supervisor DEMO-09: all 25 pages, 0 failed requests;
profile save ✓ (name changed in DB). Admin (owner → Test Co): all 30 pages ✓. 3Gen (owner): all 29 pages ✓, 0 failed requests.
Fixed: Weekly / Monthly charts logged React duplicate-key warnings (value-mode grid rounded small maximums to the same line, e.g.
0,1,1,2,2) → BarChart / LineChart drop repeated grid values; 0 warnings after. Cosmetic, not fixed: the profile window closes before
its "Profile saved!" text can be seen.

**Import: payer starter file, Claim.MD payer list, denial guides (PO request 2026-11-04, "Go") — DONE 2026-11-04 (Test Co + 3Gen; Claim.MD list still to download).**
3Gen (2026-11-04, PO "Import into 3Gen"): Starter file → 12 payers, 9 IDs, 25 contacts, 25 limits, 28 notes (directory was empty);
⚠ 9; CGS verified shows 11/4/2026. Denial Guides → all 16 skipped: 3Gen already has Common 3Gen steps for all 16 codes — the app's
built-in starter steps ("Add starter codes", 2026-10-29), unedited and unverified. PO chose "Replace with guides": the 16 starter
rows were backed up in full to 3Gen rcm_store key `backup_denial_common_steps_2026-11-04` (restorable), each re-checked just before
saving (skip if edited / verified since), then their steps + notes replaced with the guides (16 replaced, 0 skipped; audit
`denial_guides_replace_starter`). Code descriptions kept. Denial Navigator → CO-197 → What to do shows the guide (Not verified).
Migration 44 run 2026-11-04. Test Co: Starter file → 12 payers, 9 payer IDs, 25 contacts, 25 limits, 28 notes (REVIEW Payer untouched);
⚠ filter "Needs re-check / verification (9)" = exactly the 9 not marked Yes; CGS card ✓ Verified + source + 4 links; Palmetto ⚠ "No –
contact details missing". Re-import → 0 new, all skipped. Denial Guides → 16 new CARC codes + 16 Common 3Gen steps (unverified),
Test Co's own client step untouched; re-import → 0, all 16 skipped. Fixes found while testing: VERIFY cells stay notes (Molina),
appeal days read after the appeal word (BCBSTX → note), verified date stored at noon UTC (showed a day early in US time),
Denial Guides save re-plans against fresh data (a stale screen would have added duplicate Common steps — proven: stale plan of 16 →
0 saved) and the page reloads codes after an import. Claim.MD list: reader built, not yet tried — needs the real download in samples/.
- Migration 44 `20261109_payer_source_verified.sql`: `payers.source`, `source_links`, `verified_at`, `verified_by`, `verification_note`
  (home + every company). No deletes, no overwrites anywhere: existing payers / codes / common steps are skipped.
- Payer Import gets a file-type choice: Helix template (unchanged) / Payer Directory Starter (sheet "Payers": name, aliases, line of
  business → payer_type, states → note, 5-char payer IDs → Payer IDs, claims / appeals addresses + provider phone / fax / portal →
  contacts, TFL / CCTFL / AFL → limits when days can be read, full text always kept in notes; Source link(s) → source_links;
  Verified Yes → verified on Last checked, No / Partly → unverified + verification_note) / Claim.MD list (new payers only, alt names →
  aliases, payer ID → Payer IDs with clearinghouse Claim.MD, source "Claim.MD", unverified). Unverified payers show ⚠.
- Denial Guides (sheet "Denial Guides") → Common 3Gen steps only: CO-/PR-/OA- codes → CARC codes (added if missing), plain reason only
  if none, steps = labelled sections, related tools → notes; codes with existing common steps skipped.

**Fix (PO request 2026-11-03) — File Tools → PDF to Excel "Clean table" — DONE; PO tested with the real Waystar RTP report 2026-11-03: "works perfectly".**
Tested with the fake report (`node scripts/make-sample-rtp-pdf.mjs` → samples/, gitignored): all 64 rows match the expected rows in every
column (wrapped names + split PCNs joined, Section column, IDs with leading zeros); 15 page lines removed; rows per page 24/24/16;
total Charges $298,440.70; 0 blanks; 0 misfits (first rule gave 7 false warnings on long Reason text — loosened to "centre outside the
column or < 35% inside"). In the app (Test Co, owner): Clean table shown by default; Excel file read back — dates are real dates
(mm/dd/yyyy), Charges numbers ($#,##0.00), Provider / NPI / BNF ID / PCN / MRN / TOB text with leading zeros; template saved and
auto-applied on re-upload, "Don't use it" works, test template removed (stores names, positions, kinds, sections only); Advanced
views toggle shows the old Structured / Records / As on page views. Lint: no new errors (30 older); build passes.
- New `src/lib/pdfReport.js`: header row → column ranges from header word positions → each item to the column it overlaps most;
  a row starts only when the first column (e.g. Worked) has a date, other lines join the previous row (text columns with a space,
  ID columns NPI / Provider / BNF ID / PCN / MRN with none); page junk removed (above-header lines, repeated headers, Page X of Y,
  copyright / logo, lines repeating on most pages); section bands → "Section" column; types: dates → Excel dates, Charges →
  numbers, IDs text. Verification panel (rows, rows/page, blank Name / BNF ID / Charges, total Charges, misfit warnings, removed lines).
- Templates in rcm_store `pdf_templates` (headers + positions + column kinds + sections, no patient values); auto-applied when the
  header matches; saving needs supervisor+ (stage 6), using works for all.
- PdfToExcel.jsx: Clean table by default (in-browser reader / OCR); current views under "Advanced". `downloadReportXlsx` in
  pdfExtract.js. Fake sample generator `scripts/make-sample-rtp-pdf.mjs` → `samples/` (gitignored). No patient data masked (PO
  request); all in the browser; nothing logged but counts.

**Security stage 6, phase 1 — rules inside a company (PO approved 2026-11-01, "Go") — DONE 2026-11-01; ON for Test Co and 3Gen.**
Migration 43 run 2026-11-01 (change rules on 68 tables = 34 × 2, old open rule removed from them). Rolled-back test (Test Co switch
on): employee — own report ok, others' report 0 rows, task target refused, payer 0 rows, own prefs ok, other setting refused, reads
ok; supervisor — others' report 1 row, task target refused, holiday ok; employee with payers_edit grant — payer ok, task target
refused; admin — all ok; switch off — old behaviour. Test Co switched on; through the real API with demo users: DEMO-03 own report
1 row / others 0 / task target 401 / payer 0 / own theme ok / reads ok; DEMO-09 others' report 1 row / task target 401. Settings
loads. Demo data removed again. 3Gen switched ON 2026-11-01 (PO "Switch 3Gen on"; 1 admin, 1 supervisor, 12 employees, no extra
grants, nobody signed in). Rolled-back 3Gen test with real roles: employee reads 462/462 reports, can change own 29, a colleague's 0,
task target refused; supervisor changes an employee's 39, task target refused; admin all. Kill switch:
`update rcm.helix_rls_settings set role_rules = false where prefix = '';`
- Migration 43 `20261108_role_rules.sql`: switch `helix_rls_settings.role_rules` (3Gen + Test Co start OFF, new companies ON);
  `rcm._me()` / `_can(prefix, permission)` (current role + grants, mirrors access.js); read = anyone in the company, change =
  daily_logs / hourly_logs: own rows or supervisor+; processes / task_configs / holidays: admins, managers, Settings / Team grants
  (holidays: supervisor+); reference libraries: admins, managers or that tool's grant; rcm_store: own prefs, else supervisor+
  (Appeal Packet naming: its grant; allocations: Work Allocation grant). `_protect_table` applies them to new companies.
- Phase 2 later: workbench workflow tables + Team Feed own-post rules.

**Fix (PO request 2026-11-01) — missing `payer_reports` table — DONE 2026-11-01 (migration 42 run).**
- Cause: migration 6 `20261019c_payer_reports.sql` was skipped on 2026-10-29 (the only migration table missing in the DB), so
  "Report wrong info" on the payer card, its report list and Payer Directory's open-report flags never worked.
- Fix: migration 42 `20261107_payer_reports_restore.sql` — same table as the original, a copy for every added company, then
  `protect_all_tables()` (stage 3 rules). No app code changes. Don't re-run the old file.
- Tested in Test Co (with demo data, removed after): Payer Directory loads without the error; payer card → 🚩 Report → saved and
  shown under "Open reports (1)"; directory shows 🚩 "1 open report(s)"; Resolve → resolved, no open reports; public key alone →
  0 rows. One resolved test report ("TEST by Claude…") stays in Test Co — reports are never deleted by design.

**Demo data (PO request 2026-11-01, "Go") — DONE 2026-11-01 (migration 41 run, code pushed).**
Built as planned, plus (found while testing): today's reports for 6 of the 8 employees so Today isn't empty during a demo, and a
type fix in the claim balance rounding (applied to the DB function the same way as the file). Not built: QA audits (they need
scorecards + checkpoints) — quality numbers come from the daily reports instead. Tested in Test Co then removed again (Test Co is
back to its own 2 users + REVIEW client): load → 9 users / 4 clients / 6 payers / 246 daily reports / 40 denied claims / 6 denial
steps; Weekly 92.7% / 95.7%; Today 6 submitted, 3 pending; demo payers in Payer Directory, demo clients in Clients & Payers;
DEMO-03 signs in with the one-time password (wrong password refused); 3Gen refused; remove → all 0, Test Co's own rows kept.
How to demo: Owner Console → Add company "Demo Co" → Manage → Demo data → Load (note the one-time password) → Open as admin.
- Migration 41 `20261106_demo_data.sql`: owner-only `owner_demo_load` / `owner_demo_remove` / `owner_demo_status` (refuse the
  home company; load once; logged in owner log + company audit log). Everything fake + tagged (`created_by = 'DEMO_DATA'`, user IDs
  `DEMO-01…09`): 4 clients, 6 payers (+ fake payer IDs), 3 processes + task targets, 1 supervisor + 8 employees (one random
  password shown once), ~30 working days of daily reports + today's hourly, ~25 QA audits, a Smart Worklist of ~40 fake denied
  claims (claim # DEMO-1000xx, public CARC codes), ~6 denial library entries. No patient data. Remove deletes only tagged rows.
- Code: owner.js (3 calls), CompanyManage.jsx new "Demo data" section (counts, Load, Remove).

**Demo readiness check (PO "Step 6: minimum security before showing real data", 2026-11-01) — checked; 1 action for the PO.**
- Hashed passwords: ✅ all user passwords bcrypt in `helix_user_passwords`, every `users.password` empty, owner bcrypt.
- Default admin seed: ✅ removed from code (stage 1). ⚠ Two existing accounts (one per company) still use the old default
  password — told to the PO in chat (not written here). PO changes both before any demo; Claude can't set passwords.
- Real patient data: ✅ 3Gen has none in any patient-type column (claim #, DOS, member, DOB, address, phone, notes…); Test Co has
  only 4 dummy review rows (added 2026-10-30) and the patient columns were stripped from `alloc_1` (stage 1). Demo in Test Co.
- HIPAA answer for management: row rules / signed sessions / server-side AI key / private files are done (stages 1–5); still
  before go-live: Supabase BAA (Team plan + HIPAA add-on; Free plan has no backups), finer in-company rules, outside review, policies.

**Security stage 5 — file storage rules (PO approved 2026-11-01, "Go") — DONE 2026-11-01 (migration 40 run, code pushed 1e06178).**
Header probe passed (Storage passes x-helix-session to the rules). ⚠ Leftover: the empty private probe bucket `zz-header-probe`
(one 0-byte test entry, no rules, unreadable) — Claude doesn't permanently delete; PO can delete it in Supabase → Storage →
zz-header-probe → Edit bucket → Delete bucket. Tested: public key alone → every bucket lists 0 items, old public photo link 400;
rolled-back test: no-session upload refused, Test Co session sees its 1 bulletin and 0 3Gen feed photos, uploads to its own folder,
can't upload into 3Gen, overwrite 0 rows; in the app (owner → 3Gen) Announcements photos load through signed links.
- First: test that Supabase Storage passes x-helix-session to the database (temporary probe bucket, removed after). If not →
  stop and offer a `helix-files` Edge Function for signed links instead.
- Migration 40 `20261105_storage_rules.sql`: `rcm._storage_prefix(path)` (company from the first folder: `co_<code>/…` or home);
  replace the 8 open storage policies with read + upload rules per bucket using `rcm._allowed(prefix)` (same per-company switch);
  `feed-media` made private (PO yes via "Go"); no delete/overwrite through the public key; no files moved or deleted.
- Code: supabase.js (session header to /storage/v1/ too; feed uploads), new `components/shared/SecureImage.jsx` (1-hour signed
  links, cached), TeamFeed / AdminFeedback / EmpFeedback / FeedMonitor use it.

**Security stage 4 — AI key on the server (PO approved 2026-11-01, "Go") — DONE 2026-11-01 (migration 39 run, helix-ai deployed, tested signed in).**
Migration 39 run by Claude 2026-11-01 (3Gen key moved to `helix_ai_keys`, 108 chars, sk-ant-; no old copies left in rcm_store).
Edge Function `helix-ai` deployed from the dashboard editor; "Verify JWT" left ON (turning it off was blocked as a security change;
not needed — the app's public key is a legacy JWT and passes). Checked: no session / fake session → 403 SESSION.
Tested signed in (owner → Open 3Gen): Settings shows "🔒 A key is saved (ending …SAAA)", empty input, no key anywhere on the page;
Today → AI Email → helix-ai → Anthropic answered 400 "credit balance is too low" (the PO's Anthropic account needs credit — the
whole path works); helix_ai_usage logged 3Gen / HELIX_OWNER / OWNER / claude-opus-5-5 / 400, no content.
⚠ PO action: add credit in the Anthropic console (Plans & Billing) for AI features to answer.
- Supabase Edge Function `helix-ai` (`supabase/functions/helix-ai/index.ts`): checks x-helix-session + company AI switch, adds the
  company key from locked `helix_ai_keys`, forwards the Messages request to Anthropic, logs who/when/model/tokens in locked
  `helix_ai_usage` (never content); allow-listed models + max_tokens cap.
- Migration 39 `20261104_ai_key_server.sql`: those tables; `ai_key_status()`, `set_ai_key()`, `clear_ai_key()` (admin/manager
  session, audit-logged); `ai_key_for_session()` (service role only); copies rcm_store `anthropic_key` into the locked table and
  empties the old value (PO yes via "Go"); `protect_all_tables()`.
- Code: new `src/lib/ai.js` `callClaude()`; appealAI / assistant / payerSuggestions / payerUpdates / reports / helpers.callAI use it;
  Settings shows only "key saved (ending …)" + Replace / Clear; Today / Summary check key status; helpers model → claude-opus-5-5.

**Security stage 3 — database row rules (PO approved 2026-10-31, "Go") — DONE 2026-10-31: switch ON for Test Co and 3Gen.**
Migration 38 run by Claude 2026-10-31 (152 tables protected = 76 × 2), code pushed (b7c2575), Test Co switched on.
Verified with the public key and no sign-in: Test Co users / daily logs return 0 rows, a save is refused; 3Gen unchanged (switch
off); Forgot password RPC works. Rolled-back test as Test Co employee 1010 with a session: sees 2 Test Co users and 0 3Gen users
(3Gen switched on inside the test), own name save ok, own role → admin refused, editing another user refused, audit_log delete
removes 0 rows, audit add ok; without a session 0 rows. Code check: every page reads through the prefix (db()/S/kv).
Signed in as owner (PO) → Owner Console shows Test Co's 2 users (owner key passes the rules); Open Test Co → session key;
all 30 Test Co sidebar pages opened with no rule failures (only old "setting not saved yet" 406s and a missing `payer_reports`
table — that table doesn't exist in 3Gen either: pre-existing gap, Payer Directory still loads); Audit Log, Team (2 users) and Today
(90%) show data; theme save → read back → restore works; reload keeps the session; Back to Owner Console ends it.
PO tested on the live site (2026-10-31): 1010 sign-in, saving, Profile, Forgot password → request on Team — "all fine".
3Gen switched ON 2026-10-31 (PO "Switch 3Gen on"; no 3Gen users signed in at the time). Checked: public key alone → 3Gen users,
daily logs, audit log, rcm_store all 0 rows; companies registry still readable; login company step unaffected (no saved
`company_profile` → built-in default "3Gen Consulting / 3GEN"). Rolled-back test as a 3Gen admin session: sees every row in all 75
accessible tables (907 rows; `keka_imports` was already closed to anon), 0 Test Co users; no session → 0 3Gen users.
Kill switch: `update rcm.helix_rls_settings set enforce = false where prefix = '';`
- Migration 38 `20261103_row_rules.sql`: RLS on every rcm table (78 home + every company copy) with one rule — a valid
  session for that company (x-helix-session) or a valid owner key (x-helix-owner) — via `rcm._allowed(prefix)`; per-company
  switch `helix_rls_settings` (3Gen + Test Co start OFF, new companies ON); home rcm_store `company_profile` readable before
  sign-in; audit_log add-only; `users` trigger: employees only own name/photo/password, supervisors + password resets,
  admins/managers/page_team grant everything; `request_password_reset` for Forgot password; `_clone_table` gives new
  company copies their own rules; `_protect_table` / `protect_all_tables()` for future tables.
- Code: supabase.js (send owner key), Login.jsx (Forgot password → reset request).
- Rollout: run migration (switch off) → push → switch ON for Test Co → test → 3Gen only when the PO says.
  Kill switch: `update rcm.helix_rls_settings set enforce = false where prefix = '<prefix>';`

**Security stage 2 — signed-in sessions (PO approved 2026-10-31, "Go") — DONE 2026-10-31 (migration 37 run + verified; PO signed in as Test Co 1010 → session created, 12-hour expiry, session check updating).**
Migration 37 run by Claude 2026-10-31, then code pushed (dd6983c). Verified: 22/22 home + 2/2 Test Co passwords in
`helix_user_passwords`, every `users.password` empty, triggers `hash_password` + `end_sessions` on both, anon can't read the
locked table. Rolled-back test: new password lands only in the locked table; sign-in returns a session (no password); session ends
on switch-off, password change and owner sign-everyone-out; 6th try after 5 wrong → "Too many attempts". In the app: lockout
message shows (tested with made-up ID ZZNOBODY in Test Co); the x-helix-session header passes CORS and reads still work.
PO sign-in as 1010 (Test Co) created a session (expires 12 h later; last_seen updated by the app's check). Not yet seen live: owner Open → owner session.
- Migration 37 `20261102_user_sessions.sql`: locked tables `helix_user_passwords` (scrambled passwords, all companies),
  `helix_user_sessions` (12-hour keys), `helix_login_attempts` (5 wrong in 15 min → locked 15 min); hashes moved out of
  `users.password` (column kept, set empty — PO yes via "Go"); the stage-1 trigger now stores new passwords in the locked
  table; `user_login` returns user + session key; `user_logout`, `session_check`, `current_session()` (for stage 3 RLS),
  owner `owner_open_session`; sessions end on sign-out, user switched off, password changed, owner "sign everyone out".
- Code: supabase.js (send key as `x-helix-session` on API calls), Login.jsx (keep key, lockout message, remove stage-1
  fallback), company.js (remove owner fallback), App.jsx (sign-out ends session, 2-minute check signs out ended sessions),
  owner.js (Open / Sign in as get a session).
- Order: run migration first (old app ignores the extra key), then push. Everyone signed in at deploy signs in once more.

**Security stage 1 — quick wins (PO approved 2026-10-31, "Go, yes to both") — DONE 2026-10-31 (migration 36 run + verified; Owner Console tested by Claude; PO confirmed employee sign-in with a newly set password works).**
Tested 2026-10-31 (PO signed in as owner): session holds name/username/key only (an older open tab had also kept the
password → `getOwnerSession` now drops a leftover password); owner list + activity log load with the key; reload keeps the
session; password change with a wrong current password → "Current password is incorrect"; Test Co opened as admin → stored
user has no password; Team → Edit shows an empty hidden "New password" field. PO then set a new password for Test Co user 1010 and signed in with it: working.
Built as planned. Extra (told to the PO): a TEMPORARY fallback so the new code works before migration 36 is run (old in-browser
check in `Login.jsx` `checkPassword`, and `company.js` `ownerLogin` uses the password as the key if the DB returns none) —
zero downtime; remove both in stage 2. Owner password change now asks for the current password. Edit User / Add User password
field is a hidden `type=password`; Add User requires one. Lint: no new errors (30 older unchanged); build passes. Not tested in the app
yet (needs the PO's sign-in).
- Migration 36 `20261101_password_hashing.sql` (additive, re-runnable): pgcrypto; trigger on `users` (home + every `co_*__users`)
  that bcrypt-hashes any password not already hashed; hashes existing user + `helix_owners` passwords (same passwords keep
  working); `rcm.user_login(prefix, emp_id, password)` checks inside the DB and returns the user without the password;
  `rcm.owner_sessions` (12-hour keys); `owner_login` returns a key; `_is_owner` accepts hashed password or key;
  `owner_change_password` hashes; `sync_company_tables` attaches the trigger to new companies (create or replace, not dropped).
- Code: Login.jsx (sign in via RPC, remove `ADMIN`/`Admin@123` seed), Profile.jsx (no password in session), TeamMgmt.jsx
  (no password pre-fill, blank = unchanged, temp password shown once, not saved), SupervisorTeam.jsx (same reset fix),
  company.js / owner.js / OwnerConsole.jsx (owner session key instead of the password), WorkAllocation.jsx (drop patient
  columns with `PHI_HEADER` before saving).
- PO said yes to two data clean-ups (in the migration): blank old `reset_requests.temp_password` values; remove patient
  columns from already-saved `alloc_*` lists in rcm_store (home + companies).
- Still open after stage 1 (stages 2–3): hashes readable and tables writable with the public key.

**Fix (PO request 2026-10-31) — Finish Daily Report (from docs/REVIEW.md) — DONE (awaiting PO test).**
Built as planned below, plus one more bug found while testing (told to the PO): for custom processes (added companies, and 3Gen's
custom sub-processes) the saved task counts didn't appear after a reload because the report loaded before `task_configs`, and a
re-save then wrote zeros. Fix: the load effect waits for the task list (`ProdReport.jsx`, one line). Tested in Test Co as Test
(process ALL): header + tasks show TEST 01 / Denial / AR, 20 + 15 → 70%, saved, reload shows 20 / 15, edit to 25 → re-save →
45 / 90% after reload; Prod Monitor (admin) shows TEST 01, 45 / 50, 90%. Lint: no new errors (30 older unchanged); build passes.
- Bug: `ProdReport.jsx` falls back to `MCO` when a user's process is "ALL" / not set. In an added company MCO doesn't exist →
  empty task list, nothing can be reported, and "MCO" is saved as the process.
- Fix: for "ALL" / no process — **home company unchanged (MCO)**; **added company → all its own active processes** (the list App
  loads at sign-in), tasks merged like multi-process users. Users with specific processes unchanged. If the processes have no
  tasks yet, show "No tasks are set up for … yet — an admin can add them in Settings → Productivity Tasks".
- No database change. Old reports unchanged. Not in scope: same "ALL = home processes" assumption in `helpers.getProcs`
  (Team Dashboard process filter, supervisor scoping); older lint warnings in ProdReport.

**Fix (PO request 2026-10-31) — Finish Smart Worklist (from docs/REVIEW.md) — DONE (migration 35 run 2026-10-31; awaiting PO test, then unhide).**
Built as planned below. Tested in Test Co (Chicago time, page switched on for the test and off again afterwards): CSV ISO + US
dates and an .xlsx date saved exactly, claim # `00777` kept, patient column dropped, columns auto-mapped, assign → status →
follow-up → reload → ✓ Done all persisted. Lint: no new errors (30 older unchanged); build passes. The SQL function couldn't be
run from here (needs the PO's Supabase SQL Editor).
- **Dates one day early (US time zones):** CSV ISO dates (`2026-08-01`) were read as UTC midnight, then turned into a date with
  local time. Fix: `readWorklistFile` reads `.csv` / `.txt` as plain text (`raw: true`) so `toDate()` parses every format the same
  way (also keeps leading zeros in claim #). `.xlsx` unchanged. Existing rows are not changed (re-upload to correct).
- **Auto-mapping:** not a bug — the review's test script misread the dropdowns. REVIEW.md corrected; no code change.
- **90-day wipe:** new migration 35 `20261031_worklist_auto_clear.sql` — pg_cron + `rcm.clear_old_worklists()` (home + every
  company prefix; same as “Close & clear”: claim # / DOS blanked, items cleared, worklist closed, audit entry “Helix Hub
  (automatic)”), daily 02:30 UTC, not callable by app users. In-app check kept as a backup. **PO to run it** (enable pg_cron if asked).
- Assign / work / follow-ups to be tested; anything broken there is reported before fixing. Module stays hidden until PO tests.
- Not in scope: same date pattern in Denial Navigator's official-list import (`denials.js:158`).

**Design system + restyle of the 4 demo modules (PO request 2026-10-30) — DONE (2026-10-31, awaiting PO review).**
All 4 stages built as planned below, checkpointed on `wip` (d9d972a, 8c9040e, 4bdd980, then File Tools) and merged to `main`.
Each stage: no new lint errors (30 older ones unchanged), build passes, checked in Test Co in light, dark and at 375 px, and a
save re-tested after reload (filing limit, client denial steps, copied letter template; merge → prepare and PDF → Excel extraction
in File Tools). Also fixed on these pages: clipped modals, squeezed checkbox / radio labels (incl. the PDF save options),
missing client-contract badge colour, unreadable dark-mode letter placeholders and OCR highlights. `FormFieldMapper` also moved
to the new Modal. Not restyled (other pages): everything outside these 4 modules.
One design system based on the Team Dashboard (`.hx-*`) look: `docs/DESIGN.md` + shared components in `src/components/ui/`
(`ui.css` with a `.ui-` prefix built on the existing theme variables, so light / mist / dark / dusk all work; PageHeader,
Card, Button, Tabs, Field, Table, Badge, Toolbar, EmptyState, Modal (portal — fixes the clipped modal on these pages), index).
Restyle — appearance only, no change to state, handlers, saves, wording or PDF / Excel output — in 4 stages, each linted,
built, screenshotted (light / dark / phone), re-tested (add / save / reload in Test Co) and checkpointed to `wip`:
1. Payer Directory (`PayerDirectory`, `PayerCard`, `PayerForms`, `PayerImport`) → **PO reviews the look before stage 2**
2. Denial Navigator (`DenialNavigator`, `DenialLayers`, `DenialEditors`, `DenialStepsModal`, `DenialAdmin`, `DenialAdminTools`, `DeadlineHelper`)
3. Appeal Builder (`AppealBuilder`, `AppealForm`, `AppealSidePanel`, `AppealLetter`, `AppealPdf`, `AppealAIPanel`, `AppealTemplates`)
4. File Tools (`FileTools`, `ConvertTools`, `PdfToExcel`, `PdfSaveOptions`, `AppealPacket`)
Decisions: shared pieces `PayerCard` (also in Credentialing / Ask Helix) and `DeadlineHelper` (also in AR Tools) get the new
look everywhere they appear; `components/shared/*` (PayerSearch, CopyButton, Dialog), `shared/UI.jsx`, `index.css` rules and
the Team Dashboard are not edited. Fixed on the way (review UI items on these pages): save-option radios, wrapping checkbox
labels, unreadable letter placeholders in dark mode, clipped modals.

**Fix (PO request 2026-10-30) — Hide unfinished pages in 3Gen (home) and Test Co — DONE.**
Built as planned below. Both companies now have `allocation`, `dashboard`, `wb_worklist`, `wb_assistant` switched off
(saved through Owner Console → Manage → Pages; owner log + audit log `owner_set_pages` for the home company). Checked in the
browser: 3Gen admin, Test Co admin and Test Co employee sidebars show none of the hidden pages, the floating Ask button is
gone, and a saved link to a hidden page opens the first page instead. 3Gen employee view not opened (it would mean signing
in as a real employee); it uses the same home switch as 3Gen admin. Lint: no new errors; build passes.

⚠ **Work Allocation stores patient data in rcm_store – must be secured before go-live.**

From the module review (`docs/REVIEW.md`). Uses the existing page on/off feature (`lib/companyFeatures.js`); no code,
tables or data deleted — pages switch back on with one tick in Owner Console → Companies → Manage → Pages.
- **Hidden for all roles:** Attendance (Keka) · Work Alloc + Alloc Monitor + My Allocation (one switch) · Smart Worklist ·
  Ask Helix (its floating Ask button and the Search shortcut go with it — they follow the visible tab list).
- **Kept:** Payer Updates (list, search, by-bulletin and “Add rows by hand” work without AI; only “Extract with AI” and
  Directory suggestions need a key) and every module the review marks Working, incl. the demo modules Payer Directory,
  Denial Navigator, Appeal Builder, File Tools. Daily Report stays (PO keep list).
- **Test Co:** switched off in Owner Console → Manage → Pages (existing feature, no code).
- **3Gen (home):** the feature skipped the home company. Additive change: new `rcm_store` key `home_features`
  (same `{ key: false }` format); `lib/company.js` load/save helpers; `App.jsx` passes it to `disabledTabs()` for the home
  company; `CompanyManage.jsx` shows the Pages section for the home company too (owner-logged). No migration.
- Side effects (accepted): Reports → Denial trends / weekly claim counts and QA Sampling read Smart Worklist data and stay
  empty; no Keka import while Attendance is hidden.

**Fix (PO request 2026-10-30) — PDF → Excel “proper format” rebuild (fix to 2.4) — DONE (awaiting PO testing).**
Built as planned below. Checks: `npm run lint` clean for new code (2 older `preserve-caught-error` errors in `pdfExtract.js` unchanged);
`npm run build` passes; engine tested in Node with made-up reports (multi-page aging with title / address / wrapped name /
total / page footer / shifted continuation page, repeated headers + a second different table, EOB label blocks with a
per-page Check #, ALL-CAPS labels, fixed-width text reports, service-method rows) and end-to-end on a generated 2-page PDF read
by pdf.js (70 rows, 60 ms). Excel checked: real dates (mm/dd/yyyy), numbers incl. negatives, long claim # / leading-zero IDs
kept as text, filter, bold frozen header. Layout component lives in `PdfToExcel.jsx` (`StructuredPreview`). Known limits:
one table region per page; in Records layout, service-line tables inside a record go to “Other text”; “DOE JOHN” (capitals,
no comma) is read as last name first, “John Doe” as first name first. The PO had no sample headings — tune on real files.
PO: the output was a raw page dump; it must come out as a proper table (name in a Name column, other details in their own
columns) that users can review, filter and sort, and a messy report should be sorted out in seconds. Headings differ per
file, so detection must adapt to each file — not rely on fixed heading names.
- **Layouts** (auto-chosen per file, one-click switch, “Detected: …” message): **Structured table** (new default) ·
  **Records (Label: value)** for EOB / remit blocks → one row per record, one column per label found in the file ·
  **As on page** (today's output, unchanged).
- **Adaptive detection** (all in the browser): columns from how values line up across many rows (x positions); header
  row = the row above where regular data starts / repeated at the top of each page; no header → columns named from their
  content (Date 1, Amount 1, Name…); column types (date / amount / ID / name / text) found from the values; labels = text
  ending in `:` or `#` followed by a value; RCM words (Patient, Claim, DOS, Paid…) only as a tie-breaker; a part of the
  file with a different table goes to its own tab.
- **Auto clean-up:** drops titles, addresses, “Page X of Y”, repeated page headers, blank and subtotal lines (kept on an
  **Other text** tab); joins wrapped lines back into their row; every page aligned to the same columns.
- **Review:** “Use this row as header”, rename / remove column — applied to the whole file; **Split names** (Last Name /
  First Name) **ON by default**; click a column header to sort (kept in the download); quick filter box; re-arranging is
  instant (no re-read of the PDF).
- **Excel:** bold header, filter on every column, column widths, amounts as numbers, dates as real dates.
- Files: new `src/lib/pdfStructure.js`; changed `src/lib/pdfExtract.js` (adds positioned cells per page — additive),
  `src/pages/workbench/PdfToExcel.jsx`, docs. No database change. No AI, nothing leaves the browser; audit log counts only.

**Fix (PO request 2026-10-29) — `VITE_ANTHROPIC_KEY` naming — DONE.** That env variable actually held the Supabase anon key.
`supabase.js` now reads `VITE_SUPABASE_ANON_KEY` and falls back to the old name; `callAI()` uses only the AI key saved in
Settings (it used to fall back to the env variable — i.e. sent the Supabase key to Anthropic when no AI key was saved).
README + PROJECT_MAP updated. **PO to do:** add `VITE_SUPABASE_ANON_KEY` (same value as `VITE_ANTHROPIC_KEY`) in Vercel →
Environment Variables and in the local `.env`, redeploy, then delete `VITE_ANTHROPIC_KEY` from both. **Later clean-up:**
once the PO confirms, remove the old-name fallback from `src/lib/supabase.js`.

**Extra (PO request 2026-10-29, off-roadmap) — 👑 Owner Console 2.0 — DONE (migration 34 run + synced 2026-10-29; awaiting PO testing).**
Built as planned below. `npm run lint` clean for every touched file (old errors elsewhere unchanged, e.g. `App.jsx`
missed-day effect, `TeamMgmt.jsx` unused `effectiveTarget`); `npm run build` passes; page on / off + AI switch logic
checked with test data. Migration 34 could not be run here (no database access) — read it carefully when running.
Extra fixes made along the way: (1) **deactivated users could still sign in** — Login never checked `active`; now it
blocks them (“This account is switched off”). (2) The AI on / off switch covers all six places that call the AI
(helpers.callAI, appealAI, assistant, payerSuggestions, payerUpdates, reports). (3) Home-company users are detected by
“no table prefix” (the home company is stored with its code), so home-targeted broadcasts reach them.
Behaviour notes: checks run every 2 minutes and when the tab regains focus (pause / sign-out take ≤ 2 min); features
are `{ key: false }` = off; home company is never paused / feature-gated / seat-limited; the owner's own view of a
company hides the same pages the company can't see (banner shows how many are off); an owner can open a paused company.
Until migration 34 is run the console still works (stats, users, sign in as, rename, pause via the old activate flag,
delete) and marks the rest “needs migration 34”.
PO: “the owner should feel like an owner” — decide which pages each company gets, monitor / look after companies, pause
a company's login, master key into anything. Decisions (PO accepted all recommendations): new companies start with all
pages ON; Pause also signs out people already signed in (≈5 min); “Sign in as user” allowed for any user incl. company
admins, always bannered + logged, reason optional; seat limit BLOCKS adding active users above it.
- Console tabs: 🛰️ Overview (platform totals, card per company: status, users / seats, sign-ins today / 7 days, reports
  this week, Prod % this week, last activity, structure check, alerts; Open → with start page, Manage, Pause) ·
  🏢 Companies (Manage: Profile & plan [plan, seat limit, contact, private notes], Access [page / module on-off per
  company; essentials locked on], Pause / resume with message, Sign everyone out now, company banner, Users [last sign-in,
  reset password, deactivate / reactivate, 🔑 Sign in as user], Activity [audit log + 30-day sign-ins], Danger zone) ·
  📣 Broadcasts (banner to all / chosen companies, kind, start / end) · 👑 Owners & security (several owners, owner
  activity log, change password) · ⚙️ Platform (structure check per company + Sync, version history). Nothing removed.
- Master key: Open → / Sign in as user always show the purple owner banner; audit entries read “Name (via owner X)”.
  Owner may open a paused company.
- DB: migration 34 `supabase/migrations/20261029_owner_console.sql` (additive): `companies` + features, plan,
  seat_limit, pause_message, banner, session_version, updated_at; owner-only `helix_company_private`,
  `helix_owner_log`; `helix_broadcasts` (readable, written by RPC); `_home_tables` view also skips `helix_%` tables (so
  Sync never copies owner data); owner RPCs (each checks `_is_owner`). Home company (3Gen) is not paused / feature-gated.
- Files: new `src/lib/owner.js`, `src/lib/companyFeatures.js`, owner tab components; changed `OwnerConsole.jsx`,
  `App.jsx`, `Login.jsx`, `audit.js`, `TeamMgmt.jsx` (seat limit check), docs.
- Security note given to PO: controls are app-enforced (one public key, no Supabase Auth, plaintext passwords); owner
  tables / RPCs are DB-protected. Recommended later step: Supabase Auth + RLS + hashed passwords.

**Extra (PO request 2026-10-29, off-roadmap) — 📈 Team Dashboard — DONE (awaiting PO review).** Built as planned below.
Checks: `npm run lint` clean for every new / changed file (the project's older lint errors in other files are unchanged —
e.g. `App.jsx:224`, `Dialog.jsx`, `pdfTools.js`); `npm run build` passes. Node / npm ARE now installed on this PC
(v22 / 10.9) — local `node_modules` was stale, refreshed with `npm ci` (no project file changed). The maths
(`lib/teamDashboard.js`) was checked against made-up data: periods, holidays, ranks, leave / absent / half-days,
night-shift hours, shrinkage, previous-period arrows, supervisor scope, team filter — all correct.
Extras added from Claude's side (PO said they'll review and say what to remove): ⚠️ Needs attention list (Prod < 75%,
Quality < 95%, 3+ late logins, fatal QA errors, 2+ reports missing) · “Reports missing” tile · QA audits + fatal-error
tiles (from QA Audits) · quality ranking · process heat grid · “Reports up to / Attendance up to” freshness · sortable
team table with Excel · Day / Week ◀ ▶ stepping. Definitions: Prod % = average of daily Prod % (same as Weekly /
Monthly); leave = absent with a leave type (planned / CSL) + the missed half of half-days; absent = absent with no leave
type; shrinkage = (leave + absent) ÷ (people × days a Keka file covered); hours = logout − login − breaks (night shifts
handled); short day = full present day under 8:00. Thresholds are constants at the top of `lib/teamDashboard.js`.
New permission `page_teamdash` “Team Dashboard” (admin / manager / supervisor; grantable). Audit actions
`team_dashboard_view` (once per page open) and `team_dashboard_export`. Keka page label → “Attendance (Keka)” (id and
permission key unchanged).

**Plan (approved 2026-10-29):**
PO wants one dashboard with everyone's productivity, quality, attendance “everything in details”, using the look of the
sample kit `helix-ui-kit.zip` (Next.js + Tailwind v4 + framer-motion + recharts + lucide). Kit reviewed: NOT copied —
Tailwind's reset would restyle every page, its theme provider fights ours, no Node here to add libraries. Rebuilt the
Helix Hub way: same layout, own CSS scoped under `.hx-dash` (added at the end of `index.css`), hand-made SVG charts,
no new libraries, no DB change. PO allowed extras (“add something more from your side, I'll review”).
- Page `📈 Team Dashboard` (id `teamdash`) at the top of Monitoring for admin / manager / supervisor (supervisors: own
  team via `scopeToSupervisor`). Keka page stays; its sidebar label becomes “Attendance (Keka)” (PO OK'd the rename idea).
- Header (title, period pills, data-up-to status) · filter strip (Day / Week / Month / Months-quarter picker, process,
  team, person, active / inactive) · summary card (team or person, Prod % / Qual % / Shrinkage badges, rank for a person,
  tiles with mini trend + better / worse vs previous period) · dark chart panel (tabs Production / Quality / Attendance /
  Calls; heat grid by process × week; work mix donut; rankings) · flags by person · team members table (click = person).
- Click any number → details pop-up (rows behind it, search, per-person grouping, ⬇ Excel; export logged
  `team_dashboard_export`).
- Data: `daily_logs` (total, target / adj_target, quality, calls, call_hours, Keka attendance fields), `holidays`,
  `users`, `processes`, `qa_audits` (audited / fatal, if the 7.1 migration is run). One ranged query per period.
- Files: new `src/pages/admin/TeamDashboard.jsx`, `src/lib/teamDashboard.js`, `src/components/dash/*`; changed
  `App.jsx` (tab), `index.css` (scoped rules), docs.

**Calm navigation follow-up (PO 2026-10-21) — DONE (awaiting browser testing).** PO: “looks small” + “dropdown on hover”.
- Bigger: sidebar 256px, page names 14.5px, icons 18px, taller rows, group titles 12px.
- Each group is one row (group icon + name + count + ›). Hovering (or clicking / Enter) shows a fly-out panel to the
  right with that group's pages (counts, ☆ pins); click to open. Current page still shows under its group. Pinned
  pages stay as direct links. Icons-only mode shows group icons with the same fly-outs. Phones: tap expands in place.
- Files: `Sidebar.jsx`, `index.css`, `navGroups.js` (group icons). No DB change.

**Extra (PO request 2026-10-21, off-roadmap) — “Calm navigation” redesign — DONE (awaiting browser testing).** Built as
planned. Sign out is now the ⏻ button beside the theme toggle; counts show as small pills (sum on a closed group).
Lint / build could not run here (no Node on this PC) — the Vercel build is the check.
PO: the app looks bulky. Scope = navigation only (pages unchanged); no DB change; nothing removed.
- Workbench split into foldable groups: **Daily work** (Smart Worklist, Client Queries, Handover & Escalations, Notice
  Board) · **Claims & denials** (Denial Navigator, Appeal Builder, AR Tools, Medicare Trackers) · **Payers & reference**
  (Payer Directory, Payer Updates, SOP Library, Training) · **Specialist** (Credentialing, QA Audits, Reports, File
  Tools). Group with the current page opens itself; open / closed remembered per person (browser storage). Other
  sections (My Work, Monitoring, Team, Engagement, System) fold the same way.
- Ask Helix leaves the sidebar list (floating 🤖 button + ⤢ Open full page; still in tabs, search and permissions).
- ⭐ Pin up to 6 pages to the top (per person, browser storage).
- Slimmer rows; « collapses the sidebar to icons (name on hover).
- Phones: ☰ opens the sidebar as a slide-in drawer instead of the sideways strip.
- Top bar unchanged except warning banners share one thin style.
- Files: new `src/lib/navGroups.js`; changed `Sidebar.jsx`, `index.css` (added rules), `App.jsx` (☰, drawer state).

**Previous extra:**
**Extra (PO request 2026-10-21, off-roadmap) — floating “Ask Helix” chat button — DONE (awaiting browser testing).** Built as
planned below, with two small additive extras: `AuthChecklist.jsx` takes optional `initialPayerId` / `initialService`
(for the 🔐 📍 button) and App listens for a new `helix:open-page` event (opens a Workbench page and remounts it so it
reads the hand-off; checks `canOpenTab`). Client Queries / Escalations buttons open the page (no form auto-open).
`npm run lint` / `npm run build` could not run here (no Node on this PC) — Vercel build is the check.
Defaults: button for everyone on every page except the Ask Helix page; pulses until opened once per session (no motion
with reduced-motion); panel shares the conversation with the full page (memory only); 10-question cap stays.
- Bottom-right 🤖 Ask button → chat panel (full screen on phones), ⤢ Open full page, ✕.
- Ask Helix upgrade: Helix data first (sources), then labelled “General guidance — check the payer / SOP” RCM know-how;
  phones / faxes / payer IDs / limits only from Helix data. 📍 “Where to do it” buttons via a new `list_helix_tools`
  lookup + `show_where_to_do_it` action: Appeal Builder (payer + denial type / code), Claim Note Generator (payer +
  client), Denial Navigator (code), Filing & appeal deadlines, payer card, SOP, Portal launchpad (client), Client Queries
  new query, escalation, 🔐 Auth checklist, Payer Updates — prefill payer / client / code / service only, never PHI.
- PHI-free mode unchanged. No DB change.
- Files: new `src/components/shared/HelixChat.jsx`, `HelixLauncher.jsx`; changed `AskHelix.jsx` (💬 Ask uses
  HelixChat), `src/lib/assistant.js`, `App.jsx` (mount), `appeals.js` / `claimNotes.js` (reuse hand-offs; add denial
  code only if missing).

**Step 10.3 is done.** Remaining roadmap: **10.4 Chrome extension sidebar** (marked “later” on the
roadmap — needs a decision from the product owner before planning: it is a separate browser extension project, not part
of this Vite app's deploy) and **9.4 Coding assistant** (on hold: BAA-covered AI, hosting and database + compliance
sign-off first). Ask the product owner which (if either) to start; otherwise the build list is complete. Migrations 1–33
were run on 2026-10-29, so the next job is browser testing of the database-backed features.

### Reference: how 10.3 was built (done)

`src/lib/board.js`: `CATEGORIES` (6), `canPost` (`board_post`), `canPostEveryone` (admin / manager / Post
Announcements), `isLive`, `forMe`, `loadBoard` (notices pinned → newest, reads map; null until the migration),
`unreadMustRead` (badge), `checkNotice` (title, dates, team limits, `phiIssues`), `saveNotice`, `setNoticeFlags` (pin /
archive / restore), `markNoticeRead` (upsert); event `helix:board-changed`. UI: `NoticeBoard.jsx` (views For my team /
Must read not yet read / Everything / Archive, category + search, cards with SopText body, links to SOP / payer (via
`navigate.js`) / payer update, ✓ I've read this, “Read: AR 7 / 9” + not-yet list for leads / poster, edit / pin /
archive; `noticeId` hand-off from global search highlights the card), `NoticeEditor.jsx` (preview, teams limited for
supervisors), `src/components/shared/BoardBadge.jsx`. `App.jsx`: `boardNew` + `<BoardBadge>`; sidebar counts now from
one `tabCounts` map (worklist / updates / board). `globalSearch.js`: Notices group (live notices). `modules.js` +
`WorkbenchApp.jsx`: `wb_board`. `access.js`: `board_post`.

Plan as approved (defaults: only must-read notices count for the badge; a notice expires the day after “until”; no team
picked = everyone; no pop-up, badge only):
- New sidebar page **📌 Notice Board** (`wb_board`, everyone): cards by category (Process change · Client news · Payer news
  · System / IT · HR / events · Wins & shout-outs), 📌 pinned on top; title + body (SOP text formatting), audience
  everyone / teams + optional client, show from / until (expired → Archive), Must read → ✓ I've read this with read
  tracking (“Read by 12 / 15 in AR” + who hasn't), links to an SOP / payer update / payer; filters category, For my team,
  Must read not yet read, Archive, search.
- Sidebar “Notice Board (N)” for unread must-read notices for my team (15-minute check); notices in global search.
- Permission `board_post` (admin/manager/supervisor, grantable); supervisors post to their team (everyone needs Post
  Announcements); edit / unpin / archive — never deleted. Text checked with `phiIssues`.
- DB: `supabase/migrations/20261021x_notice_board.sql` → `board_notices`, `board_reads`.
- Files: new `src/lib/board.js`, `src/pages/workbench/NoticeBoard.jsx`, `NoticeEditor.jsx`,
  `src/components/shared/BoardBadge.jsx`; changed `modules.js`, `WorkbenchApp.jsx`, `access.js`, `auditLabels.js`,
  `App.jsx` (badge + label), `globalSearch.js` (Notices group). Audit `board_post/edit/archive/read` (ids only).

### Reference: how 10.2 was built (done)

`src/lib/worklist.js`: FIELDS entry `denial_code` (CARC / RARC column detection), `buildItems` adds it only when mapped,
`saveWorklist` retries a chunk without it if the column is missing. `src/lib/reports.js`: `canViewReports`, `RANGES`,
`OUTCOMES`, `mondayOf`, `lastWeek`, `loadClaims` (paged, with `denial_code` when present), `loadDenials`,
`denialTrends` (by payer / client / week / code with Denial-library reasons, outcomes), `loadWeekly` (worked, denied,
recent claims, open reminders, client queries, escalations, ADRs, overpayments, RTP, active payer updates — each null if
not set up), `weeklySummary`, `weeklyEmail`, `aiWeeklySummary` (numbers only, effort low), `logExport`; audit
`report_view` / `report_export` / `report_ai_summary`. UI: `Reports.jsx` (tabs; permission message), `DenialTrends.jsx`
(filters, tiles, 4 `ChartCard`s with chart / table toggle using `BarChart` value mode, outcomes table, Excel),
`WeeklyClientReport.jsx` (client + any day of the week → Mon–Sun, stats cards, payer changes, email text with optional
AI summary, print window, Excel). `modules.js` + `WorkbenchApp.jsx`: `wb_reports`. `access.js`: `reports_view`.

Plan as approved (defaults: denial trends = worklist claims with a denial date; “paid after denial” = status now Paid;
week Mon–Sun, last week by default; AI summary optional, numbers only; no scheduled / emailed reports — no server):
- Optional new worklist column **denial code (CARC / RARC)**, detected on upload when the file has a reason-code column
  (codes are not PHI).
- New sidebar page **📈 Reports** (`wb_reports`, permission `reports_view` admin/manager/supervisor, grantable).
- **🧩 Denial trends**: range (30 / 90 / 180 days / custom, by denial date), client, payer; existing `BarChart`: by payer
  (top 10, count + $), by client, week-by-week, top denial codes with Denial-library reason; outcome table per payer
  (denied, appealed, rebilled, paid after denial, denied final, still open); table view for each chart; Excel (no claim #).
- **🗓 Weekly client report**: client + week → claims worked (count, $, outcomes, top payers), denials, open follow-ups,
  client queries asked / answered / open + waiting on client, escalations opened / resolved, Medicare (ADRs due,
  overpayments open, RTP open), payer changes effective this month for the client's payers; 📋 Copy as email text, 🖨
  Print, ⬇ Excel; ✨ Write summary (Claude, numbers only).
- DB: `supabase/migrations/20261021w_worklist_denial_code.sql` → `worklist_items.denial_code`.
- Files: new `src/lib/reports.js`, `src/pages/workbench/Reports.jsx`, `DenialTrends.jsx`, `WeeklyClientReport.jsx`;
  changed `worklist.js` (FIELDS entry), `WorklistUpload.jsx` (if needed), `modules.js`, `WorkbenchApp.jsx`, `access.js`,
  `auditLabels.js`. Audit `report_view`, `report_export`, `report_ai_summary` (client / range only).

### Reference: how 10.1 was built (done)

No database change. `src/lib/navigate.js` (`setRecord` / `peekRecord` / `clearRecord`, memory only).
`src/lib/globalSearch.js`: `GROUPS`, `PER_GROUP` 6, `loadIndex` (tabs → Pages; `loadKnowledge` → payers / clients /
readable SOPs / denial codes / active payer updates; client_queries without claim #; escalations; active cred
providers), `searchIndex` (all words must match; exact / starts-with ranks first; grouped), `getIndex` (one shared load
per person per session, `fresh` for ↻), recent picks. `src/components/shared/GlobalSearch.jsx` (🔍 button + Ctrl/⌘K,
overlay, ↑ ↓ Enter Esc, groups with Show all, “Ask Helix: …” row). `src/App.jsx` (additive): mounts it in the top bar
next to the clock; `openFromSearch` bumps `pageVisit` (page key `${activeTab}|${pageVisit}`) then switches tab.
Hand-off reads (initial state + clear in an effect): `PayerDirectory.jsx` (payerId → card), `DenialNavigator.jsx`
(query), `ClientQueries.jsx` + `QueryList.jsx` (tab all + query, status All), `HandoverEscalations.jsx` (tab),
`Credentialing.jsx` (providerId), `PayerUpdates.jsx` + `UpdatesSearch.jsx` (tab all + query), `ARTools.jsx` +
`PortalLaunchpad.jsx` (portals + client), `SopLibrary.jsx` (query), `AskHelix.jsx` (question pre-filled).

Plan as approved (defaults: Ctrl+K / ⌘K, ignored while typing in other fields; 6 results per group + “Show all”;
claims / worklist / follow-up items excluded; nothing sent or logged; recent picks in localStorage):
- Search box over the page from Ctrl+K or a 🔍 Search button in the top bar; grouped results; ↑ ↓ Enter, Esc.
- Groups (only what the person can open): Pages (allowed sidebar tabs), Payers (name + aliases → payer card), Clients
  (→ Portal launchpad for that client), SOPs (published → SOP Library searched), Denial codes (→ Denial Navigator on the
  code), Payer updates (→ All updates searched), Client queries (Q-#### / words → searched), Escalations (E-#### →
  Escalations tab), Credentialing providers (name / NPI → provider page), “Ask Helix: …” (question pre-filled; PHI-free
  check still runs). Data loaded on first open per session (↻ refresh); modules not set up are skipped.
- New `src/lib/navigate.js` (`openRecord(tab, what)` / `peekRecord(tab)`), `src/lib/globalSearch.js`,
  `src/components/shared/GlobalSearch.jsx`; one-line additive hand-off reads in `PayerDirectory.jsx`,
  `DenialNavigator.jsx`, `ClientQueries.jsx`, `HandoverEscalations.jsx`, `Credentialing.jsx`, `PayerUpdates.jsx`,
  `ARTools.jsx` (+ `PortalLaunchpad.jsx` client), `AskHelix.jsx`; `App.jsx` additive (mount + 🔍 button). No DB change.

### Reference: how 9.3 was built (done)

`src/lib/credentialing.js`: option lists (`KINDS`, `PROVIDER_TYPES`, `ENROLL_STATUSES` with badges, `ITEM_TYPES`,
`CHECKLIST_REQUESTS`), `CRED_RECORDS` config (provider / enrollment / expirable: table, entity, fields), `checkCred`,
`saveCred` (extra = parent link), `patchCred`, `setCredActive`, `loadCred` (null until the migration), `BANDS` +
`bandOf`, `dueItems` (CAQH / reval / expirable / stuck, ≤ 90 days), `statusChecklist` (copy text), `suggestReval`,
`buildEnrollmentChecklist` (Ask Helix `converse` + json_schema; audit `cred_checklist`). `followups.js`: action
`credentialing`. UI: `Credentialing.jsx` (tabs, due count, payer card in place for sources, knowledge loaded only for the
checklist tab), `CredDueSoon.jsx` (bands, ✓ Attested / Followed up today, Update date, ⏰ Add to my follow-ups, Open),
`CredProviders.jsx` (list + provider page: CAQH, enrollments, licenses, 📋 Copy status checklist, edit / inactive),
`CredEnrollments.jsx` (provider × payer grid, click to edit / + to add with `preset`, Excel), `CredEditor.jsx`
(config-driven; Medicare “approval + 5 years” button), `CredChecklist.jsx`. `access.js`: `credentialing_edit`.

Plan as approved (defaults: CAQH every 120 days; warnings 90 / 60 / 30 days; enrollment “stuck” after 30 days without a
follow-up; Medicare revalidation = suggested approval + 5 years, the MAC notice wins; everyone views, `credentialing_edit`
(admin/manager, grantable) edits; no SSN / DOB / home address fields):
- New sidebar page **🪪 Credentialing** (`wb_credentialing`), tabs ⏰ Due soon (count) · 👤 Providers · 🏥 Enrollments ·
  ✨ Enrollment checklist (AI).
- Due soon: CAQH re-attestation, revalidations (Medicare / Medicaid / payer re-credentialing), expirables (state license,
  accreditation, liability insurance, CLIA, DEA, board certification, other), enrollments stuck in process; 🔴 overdue ·
  🟠 30 · 🟡 60 · ⚪ 90; ✓ Done / update date, ⏰ Add to my follow-ups (6.5 action “Credentialing”), Open.
- Providers: agency (client) or individual (name, type Agency/group · Physician · NP · PT/OT/ST · RN · Other, NPI, CAQH
  ID, last attested, client, notes); 📋 Status checklist (enrollments + expirables + CAQH, traffic-light, copy).
- Enrollments: client × payer grid (Not started · Application submitted · In process · Approved / participating · Denied ·
  Termed); fields submitted, last follow-up, effective, payer provider ID, revalidation due, rep name / phone, notes;
  Excel.
- AI checklist: payer + provider type + request (New enrollment · Revalidation · Add location / change of info) → Ask
  Helix lookups → documents, how to submit, timeline, follow-up steps, missing, sources; only selections sent.
- DB: `supabase/migrations/20261021v_credentialing.sql` → `cred_providers`, `cred_enrollments`, `cred_expirables`.
- Files: new `src/lib/credentialing.js`, `src/pages/workbench/Credentialing.jsx`, `CredDueSoon.jsx`, `CredProviders.jsx`,
  `CredEnrollments.jsx`, `CredEditor.jsx`, `CredChecklist.jsx`; changed `modules.js`, `WorkbenchApp.jsx`, `access.js`,
  `auditLabels.js`, `followups.js`. Audit `cred_provider_*`, `cred_enrollment_*`, `cred_expirable_*`, `cred_checklist`.

### Reference: how 9.2 was built (done)

`src/lib/payerOptions.js`: `AUTH_SERVICES`, `AUTH_REQUIRED`, `AUTH_METHODS`. `PayerCard.jsx`: new SECTIONS entry `auth`
(table `payer_auth_rules`, entity `payer_auth_rule`, “Authorization rules”) — editing / verify / reports / history come
from the existing section machinery. `src/lib/assistant.js`: `get_auth_rules` tool (rules with plan names, auth
contacts, Auth-category notes; “not set up” error when the table is missing); the loop is now the exported
`converse({ system, messages, format, knowledge, onLookup })`, `callClaude` takes system + optional json_schema; `ask`
wraps it. `src/lib/authAssistant.js`: `REQUEST_TYPES`, `NEEDED`, `SYSTEM`, `SCHEMA`, `buildChecklist` (audit
`auth_checklist` counts only), `checklistText`, `addAuthFollowup` (`addWorkdays` from clientQueries). `followups.js`:
reminder action `auth_decision`. UI: `AuthChecklist.jsx` (payer → plans, client, service, request; result card with
badge, submit, decision / valid / retro, documents, steps, watch out, missing, sources, copy checklist / claim note,
⏰ Add follow-up), `AskHelix.jsx` tabs 💬 Ask / 🔐 Auth checklist.

Plan as approved (defaults: rules per payer + service (+ optional plan), no client-specific rules; 90-day re-check like the
directory; follow-up = today + turnaround working days, else 3; everyone uses the checklist, `payers_edit` maintains rules):
- Payer card section **🔐 Authorization rules** (same editing / verify / report / history as other sections): service
  (HH start of care · HH recert / extension · Skilled nursing visits · Therapy PT/OT/ST · Hospice · DME · Other), plan
  optional, auth needed (Yes · No · After N visits · Notification only), submit method (portal · fax · phone · 278 /
  clearinghouse), turnaround days, valid days, documents, retro allowed + days, notes.
- Ask Helix tab **🔐 Auth checklist**: client, payer, plan, service, request type (Initial · Extension / concurrent ·
  Retro) — no patient fields, no dates. ✨ Build checklist → AI with the Ask Helix lookups + `get_auth_rules` → fixed
  checklist: auth needed (+ reason + source), how to submit (from the Auth contact), documents, decision ~N days +
  validity, retro window, steps (auth SOP), ⚠ watch out (authorization payer updates), missing in Helix Hub. Actions:
  📋 Copy checklist, 📝 Copy claim note (PHI-free), ⏰ Add follow-up (6.5 reminder, new action “Auth decision due”),
  source chips. 💬 Ask also gets `get_auth_rules`.
- PHI: only selections + reference data sent; audit `auth_checklist` counts only.
- DB: `supabase/migrations/20261021u_payer_auth_rules.sql` → `payer_auth_rules` (id, payer_id, plan_id, service,
  auth_required, visits_threshold, submit_method, turnaround_days, valid_days, documents, retro_allowed, retro_days,
  notes, active, verified_at/by, created/updated).
- Files: new `src/lib/authAssistant.js`, `src/pages/workbench/AuthChecklist.jsx`; changed `assistant.js`,
  `AskHelix.jsx`, `PayerCard.jsx` (new section entry), `payerOptions.js`, `followups.js` (new action), `auditLabels.js`.

### Reference: how 9.1 was built (done)

No database change. `src/lib/assistant.js`: `deidentify` (PATIENT_WORDS block; REPLACEMENTS email / phone / numeric +
month dates / ID-like / 5+ digits → placeholders; DENIAL_CODE kept), `loadKnowledge` (clients, payers, denial codes +
steps, readable SOPs = current published version or status published before versions, active payer updates),
`TOOLS` (8, `strict`, all props required: search_payers, get_payer, search_sops, get_sop, search_denial_codes,
get_denial_steps, search_payer_updates, list_clients), `runTool` (client override limits applied by name; sources
payer / sop / denial / updates), `SYSTEM`, `callClaude` (tools + `tool_choice` auto, effort medium, `fallbacks:
"default"`), `ask` (copy of history, append `json.content` unchanged, all tool_results in one user message, lookup cap,
throws keep the old history, audit counts). UI: `AskHelix.jsx` (examples, chat, “Looking in …” progress, preview /
blocked cards, source chips → payer card in place (← Back) / `openSopLibrary` / Denial Navigator / Payer Updates,
📋 Copy answer, 10-question cap + New conversation). `modules.js` + `WorkbenchApp.jsx`: `wb_assistant`.

Plan as approved (defaults: everyone, no per-person switch; up to 8 lookups per question; last 10 messages kept in
memory only; patient words block sending, dates / numbers / IDs / phones / emails replaced):
- New sidebar page **🤖 Ask Helix** (`wb_assistant`): chat; short answers only from Helix Hub data with source chips
  (Payer Directory / SOP Library / Denial Navigator / Payer Updates); 📋 Copy answer.
- Browser-run tools (manual loop, `strict` inputs): `search_payers` / `get_payer` (contacts, IDs, plans, limits incl. a
  named client's override, notes), `search_sops` / `get_sop` (published versions only), `search_denial_codes` /
  `get_denial_steps` (client → payer → common), `search_payer_updates`, `list_clients`. Never invents numbers; says when
  nothing is found.
- PHI-free mode: local check before sending — dates / long numbers / ID-like codes / phones / emails → `[DATE]`
  `[NUMBER]` `[ID]` `[PHONE]` `[EMAIL]` (CARC/RARC like CO-16 / N290 kept); patient words (DOB, MRN, member ID, MBI,
  SSN, patient name) block sending; “This is what will be sent” preview when replaced; permanent no-names note. Only the
  cleaned question + reference data go to Claude. Conversation in memory only. Audit `assistant_ask` counts only.
- Claude Opus 5.5, medium effort, `fallbacks: "default"`, browser fetch + Settings key. No key → message + links.
- No DB change, no new permission. Files: new `src/lib/assistant.js`, `src/pages/workbench/AskHelix.jsx`; changed
  `modules.js`, `WorkbenchApp.jsx`, `auditLabels.js` (+ small SOP open hand-off in `sops.js` only if needed).

### Reference: how 8.3 was built (done)

`src/lib/payerSuggestions.js`: `SUGGESTION_SECTIONS` (contact / payer_id / limit / note → table, entity, payer-card
section title, match key, fields with payerOptions lists; phones compared by digits), `showValue`, AI `SYSTEM` + flat
json_schema (all fields strings, enums allow ""), `askClaude` (same fetch shape as 8.1), `cleanValues`,
`compareWithDirectory` (base rows only; note = exact text; returns add / update (changed fields) / same),
`suggestFromBulletin` (PDF from memory or downloaded from the private bucket, payer via `matchPayerName`, identical
dropped, pending duplicates skipped, audit `directory_suggest` counts only), `loadSuggestions` (null until the
migration), `pendingForPayer`, `approveSuggestion` (re-compares now, update changed fields or insert, verified today,
`edit_payer_info` / `add_payer_info` with payer_id + source + suggestion_id, then `directory_suggestion_approve`),
`rejectSuggestion`, `openSuggestions` / `peekOpenSuggestions` hand-off. UI: `DirectorySuggestions.jsx` (status filter,
grouped by payer, current → suggested, evidence, Open PDF, Reject with reason, Review & approve), `SuggestionEditor.jsx`
(payer pick, editable fields with “Now in the directory”), `PayerUpdates.jsx` (🛠 tab with pending count for
`payer_updates_edit` / `payers_edit`, `runSuggest`, auto-run after an AI save via `BulletinUpload` `onSaved(saved, pdf)`),
`BulletinList.jsx` (💡 button), `PayerCard.jsx` (pending notice + Review › with confirm).

Plan as approved (defaults: approval = `payers_edit` (no new permission); suggestions run automatically after an AI
bulletin is saved (second AI call); base limits only — client overrides stay manual; approved rows marked verified today):
- **💡 Suggest directory changes** on each bulletin (By bulletin, `payer_updates_edit`) and automatically after an
  AI-extracted save: Claude re-reads the PDF for directory facts only — Contact (department + phone / fax / email /
  portal / mailing address / attention line / hours), Payer ID (electronic payer ID, clearinghouse, transaction), Filing
  / appeal limit (TFL / CCTFL / AFL / RECON, level, days, measured from — base only), Payer note (category + text); each
  with the quoted evidence + page. In the browser: payer matched like 8.1, compared with the current directory
  (department / transaction / limit type + level) → Add new or Change with current → suggested; identical → dropped.
- **🛠 Directory suggestions** tab (pending count) for `payers_edit`: grouped by payer, evidence + Open PDF, edit before
  approving, pick a payer when unmatched; ✓ Approve → insert or update the directory row, verified today, logged as
  `add_payer_info` / `edit_payer_info` with payer id + “from bulletin” (shows in payer card 🕘 History); ✕ Reject with
  optional reason; nothing auto-applied or deleted.
- Payer card: “💡 N suggested changes from bulletins → Review” line for editors (additive).
- DB: `supabase/migrations/20261021t_payer_suggestions.sql` → `payer_directory_suggestions` (id, bulletin_id, payer_id,
  payer_name, section contact/payer_id/limit/note, action add/update, target_row_id, proposed jsonb, current jsonb,
  evidence, source_page, status pending/approved/rejected, decided_by/at, reason, applied_row_id, created_at).
- Files: new `src/lib/payerSuggestions.js`, `src/pages/workbench/DirectorySuggestions.jsx`, `SuggestionEditor.jsx`;
  changed `PayerUpdates.jsx`, `BulletinList.jsx`, `BulletinUpload.jsx`, `PayerCard.jsx` (notice only), `auditLabels.js`.
  Audit `directory_suggest`, `directory_suggestion_approve/reject`.

### Reference: how 8.2 was built (done)

`src/lib/payerUpdates.js` additions: `loadBulletins({ includeRetired })`, `NEW_DAYS` 30, `SOON_DAYS` 14,
`EFFECTIVE_FILTERS`, `forTeam`, `startsIn`, `isNew`, `matchesEffective`, `loadReads` ({ update_id: [emp_id] }, null
until the migration), `markUpdateRead` (upsert), `unreadForMe` (badge count), `editUpdate`, `retireUpdate`, event
`helix:payer-updates-changed` (also fired by `saveBulletin`). UI: `PayerUpdates.jsx` (tabs 🆕 For my team (N new) /
🔎 All updates / 📋 By bulletin (active changes only) / ⬆ Upload; flat `updates` with `bulletin` attached; shared
`openPdf`), `UpdatesForTeam.jsx` (unread first, show read, Starts in N days, ✓ Got it, “Read: AR 7 / 9” for leads),
`UpdatesSearch.jsx` (filters, table, Excel of the filtered rows, ✏️ / Retire / Restore), `UpdateEditor.jsx`,
`src/components/shared/PayerUpdatesBadge.jsx`. `src/App.jsx` (additive): `updatesNew` state, `<PayerUpdatesBadge>`,
`sidebarTabs` now labels both `wb_worklist` and `wb_updates`.

Plan as approved (defaults: “new” = last 30 days; “Starts soon” = ≤ 14 days; sidebar count every 15 min; read counts
for supervisors / managers only; in-app notices only — no email / SMS):
- **🆕 For my team** (first tab): changes from the last 30 days listing my team (no team → all), newest first, “Starts in
  N days” ≤ 14; ✓ Got it (read tracked); “(N new)” on the tab and **“Payer Updates (N)”** in the sidebar; supervisors /
  managers see “Who has read it” per team (e.g. AR: 7 / 9).
- **🔎 All updates**: one table of every change; filters words / payer / team / category / effective (Next 30 days ·
  Already in effect · Future · Any) / show retired; sorted by effective date; open source PDF; ⬇ Excel of the filtered
  rows (payer, effective, category, change, teams, action, bulletin, page, read count); editors ✏️ Edit / Retire.
- **📋 By bulletin** (8.1 list) and **⬆ Upload** unchanged.
- DB: `supabase/migrations/20261021s_payer_update_reads.sql` → `payer_update_reads` (update_id, emp_id, read_at; PK both).
- Files: new `UpdatesForTeam.jsx`, `UpdatesSearch.jsx`, `UpdateEditor.jsx`, `src/components/shared/PayerUpdatesBadge.jsx`;
  changed `src/lib/payerUpdates.js`, `PayerUpdates.jsx`, `src/App.jsx` (additive: badge + “(N)” label like the Smart
  Worklist one), `auditLabels.js`. Audit `payer_update_edit/retire/read` (ids only).

### Reference: how 8.1 was built (done)

`src/lib/payerUpdates.js`: `UPDATE_CATEGORIES` (8), `canEditUpdates`, `scanBulletin` (PDF / 30 MB / 100 pages; pdf.js
text per page → patient words → `{ pages, hits }`), `extractBulletin` (base64 document block + fixed `SYSTEM`, json_schema
`SCHEMA` {title, issuer, published_date, rows[payer_name, effective_date, change, category enum, teams enum, action_needed,
source_page]}, `fallbacks: "default"`, refusal / max_tokens / 401 / 413 / 429 messages, payers matched with
`matchPayerName` from `worklist.js`, audit `bulletin_extract_ai` with pages / rows / ok only), `blankUpdate`,
`rowWarnings`, `checkBulletin`, `saveBulletin` (private upload under the company folder, bulletin + rows), `loadBulletins`
(null until the migration), `bulletinLink` (60 s), `setBulletinActive`. UI: `PayerUpdates.jsx` (tabs Recent updates /
Upload for editors), `BulletinUpload.jsx` (scan → ticks → ✨ Extract with AI or by hand → editable rows with No payer /
No effective date badges → Save), `BulletinList.jsx` (payer filter incl. “not in directory”, team filter, Open PDF via a
window opened before the await, turn off / on). `modules.js` + `WorkbenchApp.jsx`: `wb_updates`. `access.js`:
`payer_updates_edit`.

Plan as approved (defaults: Claude Opus 5.5, medium effort, `fallbacks: "default"`; browser `fetch` like 5.3 — no SDK
dependency because package-lock can't be regenerated without Node; whole PDF sent as a document block; 100 pages /
30 MB; patient-word scan warns + second tick, doesn't block; upload = admin / manager):
- New sidebar page **📰 Payer Updates** (`wb_updates`, everyone). 8.1 = ⬆ Upload bulletin + 📋 Recent updates; full
  searchable list / Excel / notify is 8.2; directory suggestions 8.3.
- Upload (`payer_updates_edit`, admin/manager, grantable): PDF; required tick “payer bulletin with no patient
  information”; local pdf.js text scan for patient words (patient name, DOB, member ID, MBI, MRN, SSN, date of birth) →
  red warning with words + page and a second tick. ✨ Extract with AI → bulletin title / issuer / published date + rows
  (payer → Payer Directory match incl. aliases or “not in directory”, effective date, what changed, category Billing /
  claims · Authorization · Coding · Fee schedule / payment · Policy / coverage · Forms / portals · Credentialing ·
  Other, teams AR / Auth / Billing/Posting / Coding / Credentialing, action needed, source page). Review: edit / delete
  / add rows; missing effective date or payer highlighted; Save. PDF stored in a private bucket (signed links). Only the
  PDF + fixed instructions go to the AI; audit usage line (pages, rows, ok). No key → manual rows.
- 📋 Recent updates (everyone): latest bulletins + rows, Open PDF, filter by payer / team.
- DB: `supabase/migrations/20261021r_payer_updates.sql` → `payer_bulletins`, `payer_updates`, private bucket
  `payer-bulletins` (PDF, 30 MB).
- Files: new `src/lib/payerUpdates.js`, `src/pages/workbench/PayerUpdates.jsx`, `BulletinUpload.jsx`,
  `BulletinList.jsx`; changed `modules.js`, `WorkbenchApp.jsx`, `access.js`, `auditLabels.js`. Audit
  `bulletin_extract_ai`, `bulletin_save`, `bulletin_deactivate`.

### Reference: how 7.5 was built (done)

`src/lib/medicareTrackers.js`: `TRACKERS` config (adr / overpayment / rtp: table, ref prefix ADR / OP / RTP, statusKey,
closedKey, statuses with `done`, `statusDates` auto-filled on status change, `fields` with type client / payer / claim /
money / date / select / text and `from` + `days` for auto due dates), `statusOf`, `itemRef`, `isDone` (+ RTP `in_fiss`
false), `optionLabel`, `daysLeft`, `waitingDays`, `rtpAge` / `rtpBucket`, `quarterEnds`, `canManageMedicare` /
`canChangeItem`, `noteProblem`, `loadMedicare` (null until the migration), `loadItemEvents`, `checkItem`, `addItem`,
shared `change()` behind `editItem` / `assignItem` / `setItemStatus`, `addItemNote`, `clearOldMedicare`, RTP upload
`RTP_FIELDS` / `detectRtpColumns` (worklist `PHI_HEADER`, now exported) / `buildRtpRows` / `applyRtpUpload` (snapshot:
insert / update / back on list → new; missing → in_fiss false + resolved_at + “cleared_fiss” event).
UI: `MedicareTrackers.jsx` (tabs Overview / ADRs / Overpayments / RTP with open counts), `MedicareOverview.jsx` (tiles
open the tab; per client table; Excel without claim #), `MedicareTrackerList.jsx` (shared list — not in the original
file list: filters, status select, note, edit, owner, history; `badges` / `actions` / `sortKey` / `toolbar` props),
`MedicareItemEditor.jsx` (fields from config, auto due date until typed), `AdrTracker.jsx` (due / waiting badges, 📨 Ask
client for records → `addQuery` + status requested, ⚑ Escalate → `EscalationEditor`), `OverpaymentTracker.jsx` (refund
badges, 🗓 Quarter credit balances: Medicare-looking payers or none, open at quarter end, report due),
`RtpMonitor.jsx` (age × client table, top reason codes, “New on last upload”, ⬆ Upload FISS list for managers),
`RtpUpload.jsx` (client, file, column selects without patient columns, preview new / updated / cleared, dropped lists).
`modules.js` + `WorkbenchApp.jsx`: `wb_medicare`. `access.js`: `medicare_manage`.

Plan as approved (defaults: ADR due = letter + 45 days, warning at 10 days; refund due = identified + 60 days; credit
balance report due = quarter end + 30 days; RTP claims missing from a new upload auto-cleared; one page with tabs):
- New Workbench page **🏛️ Medicare Trackers** (`wb_medicare`, everyone), tabs 📊 Overview · 📄 ADR tracker ·
  💸 Overpayments & credit balances · 🔁 RTP / suspense monitor.
- **ADR**: client, MAC (payer), claim # optional, $ at risk, ADR letter date, response due (+45, “check current CMS
  rules”), records requested / received, submitted date + method (esMD / portal / fax / mail), decision + date. Status:
  ADR received → Records requested → Records received → Submitted → Decision (Approved / Partly / Denied) → Appealed /
  Closed. Badges due in N days / overdue / waiting on client N days. 📨 Ask client for records → Client Query (7.3,
  documentation) with the ADR ref; ⚑ Escalate → escalation (7.4).
- **Overpayments & credit balances**: kind (Payer overpayment / recoupment · Credit balance · Refund request), source
  (Payer letter · ERA offset WO / FB · Internal review · Credit balance report), client, payer, claim #, amount, reason
  (Duplicate · Secondary / MSP · Wrong payer · Rate / adjustment · Other), identified date, refund due (+60), refund
  method (check / offset / immediate recoupment), refunded date + amount. Status: Identified → Validated → Disputed /
  appealed → Refund requested → Refunded / offset → Closed. Quarter helper: Medicare credit balances open at a quarter end
  + report due date (CMS-838 prep).
- **RTP / suspense**: FISS / DDE Excel / CSV upload per client (claim / DCN, status-location e.g. T B9997 / S B6001,
  reason code, amount, date in status; patient columns dropped in the browser via the worklist `PHI_HEADER` and listed);
  snapshot → add / update, missing → “Cleared from FISS”; manual add; owner + work status (New · Working · Corrected /
  released · Cancelled · No action needed); age in status 0–2 / 3–7 / 8–14 / 15–30 / 30+, counts per reason / client,
  new since last upload.
- **Overview**: ADRs due ≤ 10 days / overdue + $ at risk; overpayments open $ + past 60 days; RTP by age + new /
  cleared since last upload; per client; Excel without claim #.
- Access: everyone views, adds ADRs / overpayments, updates own; `medicare_manage` (admin/manager/supervisor) uploads RTP,
  assigns, changes anyone's.
- PHI: minimum fields; notes via `phiIssues`; claim # / DCN wiped 90 days after closed / cleared.
- DB: `supabase/migrations/20261021q_medicare_trackers.sql` → `medicare_adrs`, `medicare_overpayments`,
  `medicare_rtp_uploads`, `medicare_rtp_items`, `medicare_events`.
- Files: new `src/lib/medicareTrackers.js`, `src/pages/workbench/MedicareTrackers.jsx`, `MedicareOverview.jsx`,
  `AdrTracker.jsx`, `OverpaymentTracker.jsx`, `RtpMonitor.jsx`, `RtpUpload.jsx`, `MedicareItemEditor.jsx`; changed
  `modules.js`, `WorkbenchApp.jsx`, `access.js`, `auditLabels.js`, `worklist.js` (export `PHI_HEADER` only). Audit
  `medicare_add/edit/status/assign/note/clear`, `rtp_upload` (ids / counts only).

### Reference: how 7.4 was built (done)

`src/lib/escalations.js`: `ESC_TYPES` (7), `ESC_SEVERITIES` (critical 0 / high 1 / medium 3 / low 3 working days),
`ESC_STATUSES` (open / in_progress / resolved / closed), `escRef` (E-0042), `targetFor`, `isOpenEsc`, `isOverdueEsc`,
`escAgeDays`, `canManageEsc` / `isMine` / `canChangeEsc`, `escTextProblem`, `loadEscalations` (null until the migration),
`loadEscEvents`, `loadEscalatedQueries` (7.3 queries with ⚑, open / waiting), `checkEsc`, `addEscalation` (+ “raised”
event), shared `change()` behind `editEscalation` / `assignEscalation` / `setEscStatus` (resolved needs resolution; closed
sets closed_at) / `reopenEscalation`, `addEscNote`, `clearOldEscalations`, `escSummary`. `src/lib/handover.js`:
`NOTE_FIELDS` (done / watch out / blockers), item statuses open / picked / done, `isEditable` (shift date ≥ yesterday),
`teamDates` (2), `checkHandover`, `handoverReady`, `loadMyHandover`, `loadHandovers(from, to, empIds)` (submitted only,
+ items + reads), `saveHandover` (items insert / update / removed → inactive), `markRead` (upsert), `pickItem`,
`doneItem`, `escalateItem` (escalation with `handover_item_id`, item gets `escalation_id`), `clearOldItems`.
UI: `HandoverEscalations.jsx` (tabs 📝 My handover / 📥 For my team (unread) / ⚑ Escalations (assigned open) / 📊
Overview for managers; team = `scopePeople` from `qa.js`), `HandoverForm.jsx` (today / yesterday; taken items locked),
`HandoverInbox.jsx` (✓ Mark as read; items 🙋 I'll take it / ✓ Done / ⚑ Escalate → `EscalationEditor` prefilled; managers see
“Read by”), `EscalationList.jsx` (views Assigned to me / Raised by me / All; filters; ▶ In progress / ✓ Resolve / Close /
Reopen / 📝 Note / ✏️ Edit / Goes to select; history; escalated client queries read-only + “Open Client Queries ›”),
`EscalationEditor.jsx` (`initial` + `create` props; supervisors / managers first), `HandoverOverview.jsx` (person × date
grid by team, carry-over not taken, open by type, overdue, Excel). `modules.js` + `WorkbenchApp.jsx`: `wb_handover`.
`access.js`: `escalations_manage`.

Plan as approved (defaults: handover per person; “For my team” = last 2 shift dates; target dates Critical same day /
High +1 working day / others +3; no sign-in pop-up, unread count on the tab; 7.3 escalated queries shown read-only):
- New Workbench page **🔁 Handover & Escalations** (`wb_handover`, everyone).
- **📝 My handover** (one per person per shift date): Done today, Carry over items (client, payer + claim # optional,
  what's left, Normal / Urgent), Watch out, Blockers; draft → Submit; editable until the end of the next day.
- **📥 For my team** (N unread): team handovers of the last 2 shift dates; ✓ Read (tracked); items 🙋 I'll take it /
  ✓ Done / ⚑ Escalate (→ escalation).
- **⚑ Escalations**: title, type (Payer issue · Client issue · System / software down · Access / login · Claim stuck ·
  Process question · Other), severity Low / Medium / High / Critical, client / payer / claim # optional, details, raised
  by, assigned to, target date; Open → In progress → Resolved (resolution) → Closed, Reopen; history; views Raised by me /
  Assigned to me / All (`escalations_manage` admin/manager/supervisor); filters; overdue badge; escalated client queries
  read-only with “Open in Client Queries”.
- **📊 Overview** (managers / supervisors): handover submitted per person per team per date, carry-over not picked up,
  open escalations by age / type, overdue, average time to resolve; Excel without claim #.
- PHI: all text through `phiIssues`; claim # wiped 90 days after item done / escalation closed.
- DB: `supabase/migrations/20261021p_handover_escalations.sql` → `handovers`, `handover_items`, `handover_reads`,
  `escalations`, `escalation_events`.
- Files: new `src/lib/handover.js`, `src/lib/escalations.js`, `src/pages/workbench/HandoverEscalations.jsx`,
  `HandoverForm.jsx`, `HandoverInbox.jsx`, `EscalationList.jsx`, `EscalationEditor.jsx`, `HandoverOverview.jsx`; changed
  `modules.js`, `WorkbenchApp.jsx`, `access.js`, `auditLabels.js`. Audit `handover_submit/edit/read`,
  `handover_item_pick/done`, `escalation_add/edit/assign/status/reopen/clear` (ids only).

### Reference: how 7.3 was built (done)

`src/lib/clientQueries.js`: `QUERY_CATEGORIES` (8), `QUERY_STATUSES` (open / waiting / answered / closed / cancelled),
`ASKED_VIA`, `AGE_BUCKETS` (0–2 / 3–7 / 8–14 / 15–30 / 30+), `queryRef` (Q-0042), `addWorkdays`, `isOpen`, `ageDays`
(asked → answered / closed, or today), `ageBucket`, `isOverdue` (past expected date), `chaseDue` (3 working days since
asked / last chased), `canManageQueries` / `canChange` (owner, creator or `queries_manage`), `textProblem` (`phiIssues`),
`loadQueries` (paged; null until the migration), `loadEvents`, `checkQuery`, `addQuery` (+ “asked” event), shared
`change()` (update + event + audit) behind `editQuery` / `chaseQuery` (→ waiting, count + 1) / `answerQuery` /
`closeQuery` / `cancelQuery` / `reopenQuery` / `escalateQuery` / `assignQuery`, `addNote`, `clearOldQueries` (claim #
wiped 90 days after `closed_at`; run on page open), `chaseMessage` (ref, contact, category, asked date, question),
`agingBy` (client or owner). UI: `ClientQueries.jsx` (tabs My queries (N · M to chase) / All queries / Aging; + New
query → “Logged as Q-…” pop-up), `QueryEditor.jsx`, `QueryList.jsx` (filters; needs-attention sort; row badges overdue /
chase due / urgent / escalated; actions 📨 Chase pop-up with Copy + Mark as chased, ✓ Answered, Close, Cancel, Reopen,
⚑ Escalate / remove, 📝 Note, ✏️ Edit, owner select for managers; history timeline), `QueryAging.jsx` (totals, client ×
age table, owners, Excel). `modules.js` + `WorkbenchApp.jsx`: `wb_queries`. `access.js`: `queries_manage`. People list via
`loadPeople` from `qa.js`.

Plan as approved (defaults: strict `phiIssues` check on question / answer / notes (dates blocked too); chase every 3
working days; everyone sees all queries, changes only their own; no sidebar badge):
- New Workbench page **💬 Client Queries** (`wb_queries`, everyone). New query: client, team, category (Documentation ·
  Authorization · Demographics / insurance · Coding · Billing hold · Credentialing · Payment / refund · Other), priority
  Normal / Urgent, payer + claim # (optional), question, asked via (email / portal / call / meeting), asked on, expected
  answer (+3 working days), owner (me), client contact name. Reference **Q-0042**.
- **My queries** (chase-due / overdue first): 📨 Chase (copy-ready message, logged), ✓ Answered (summary), Close, Cancel,
  Reopen, ⚑ Escalate; history timeline.
- **All queries**: search + filters client / status / category / owner / age; `queries_manage` (admin/manager/supervisor)
  reassigns and acts on anyone's.
- **📊 Aging**: per client open by age 0–2 / 3–7 / 8–14 / 15–30 / 30+, overdue, escalated, average days to answer; per
  owner open / overdue; Excel without claim #.
- Statuses: open → waiting (on client) → answered → closed, or cancelled; reopen. Chase due = unanswered and 3 working
  days since asked / last chased.
- PHI: minimum fields; texts checked with `phiIssues`; claim # wiped 90 days after closing; chase message = reference,
  client, category, asked date, question.
- DB: `supabase/migrations/20261021o_client_queries.sql` → `client_queries`, `client_query_events` (query_id, kind,
  note, emp_id, created_at).
- Files: new `src/lib/clientQueries.js`, `src/pages/workbench/ClientQueries.jsx`, `QueryEditor.jsx`, `QueryList.jsx`,
  `QueryAging.jsx`; changed `modules.js`, `WorkbenchApp.jsx`, `access.js`, `auditLabels.js`. Audit
  `query_add/edit/chase/answer/close/cancel/reopen/escalate/assign` (ids only).

### Reference: how 7.2 was built (done)

`src/lib/mistakes.js`: `SEVERITIES`, `TEXT_FIELDS` (what goes wrong / why it matters / fix steps / how to avoid),
`canEditMistakes` (`mistakes_edit` or QA flag), `stepsOf` (one step per line), `needsRecheck` (180 days),
`loadMistakes` (null until the migration), `seenCounts` (failed, not overturned QA checkpoints with `mistake_id`, work
date last 90 days), `filterMistakes` (words in title / code / text; client / payer filters keep general entries; high
first), `checkMistake` (`phiIssues` on title + text fields), `addMistake` (non-editors → `suggested`), `editMistake`,
`publishMistake`, `verifyMistake`, `setMistakeActive`, `STARTER_MISTAKES` (8, linked to the 7.1 starter categories by
name) + `addStarterMistakes` / `missingStarterMistakes`. UI: `ErrorLibrary.jsx` (exports `MistakeDetails`; filters team
(own team preselected) / category / client / payer (only payers with entries) / severity; editors: Published / Suggestions
/ All, show turned-off, Edit / Publish / ✓ Mark checked today / Turn off), `MistakeEditor.jsx`. QA changes (additive):
`QaAudits.jsx` (loads mistakes + seen counts; 📖 tab for everyone), `QaAuditForm.jsx` (“Known mistake” on a fail, same
category first, fills the SOP if empty), `MyQaAudits.jsx` (📖 How to fix pop-up), `QaResults.jsx` (most common known
mistakes). `access.js`: `mistakes_edit`.

Plan as approved (defaults: a tab on QA Audits, not its own sidebar page; everyone can suggest; QA flag can edit;
180-day re-check):
- QA Audits tab **📖 Mistakes & fixes** (everyone). Entry: title, team, QA error category, severity Low / Medium / High,
  What goes wrong, Why it matters, How to fix it now (numbered steps), How to avoid it; optional SOP (📚), client, payer,
  denial code (→ Denial Navigator); “✓ Checked” date + re-check badge after 180 days; “Seen in QA in the last 90 days: N”.
- Search + filters: team, category, client, payer, severity.
- QA link (no DB change — saved in `qa_audits.results`): failed checkpoint → optional “Known mistake” (`mistake_id`);
  My audits shows 📖 How to fix; Results gains “Most common known mistakes”.
- Permission `mistakes_edit` “Edit error library” (admin/manager + QA flag, grantable). Everyone can 💡 Suggest →
  review list → editors publish or turn off. Never deleted. “Add starter entries” (~8, our wording).
- PHI: every text field checked with `phiIssues`; entries never tied to a specific claim.
- DB: `supabase/migrations/20261021n_error_library.sql` → `qa_mistakes` (id, title, team, category_id, severity,
  what_happened, why_it_matters, fix_steps, prevent_steps, sop_id, client_id, payer_id, denial_code, status
  suggested/published, suggested_by, verified_at/by, active, created/updated).
- Files: new `src/lib/mistakes.js`, `src/pages/workbench/ErrorLibrary.jsx`, `MistakeEditor.jsx`; changed `QaAudits.jsx`,
  `QaAuditForm.jsx`, `MyQaAudits.jsx`, `QaResults.jsx`, `access.js`, `auditLabels.js`. Audit
  `mistake_add/edit/suggest/publish/verify/activate/deactivate` (ids only).

### Reference: how 7.1 was built (done)

`src/lib/qa.js`: `QA_STATUSES` (queued → draft → sent → acknowledged | disputed → resolved), `RESULTS`, `canAudit`
(`qa_audit` or `users.is_qa`), `canManageQa`, `seesEveryone` / `scopePeople` (supervisors: team + supervisees; never
yourself), `loadPeople` (falls back without team / is_qa), `newResults` (copy of the checkpoints), `failed`, `scoreOf`
(passed weight ÷ checked weight, 1 decimal, critical fail → 0), `commentProblem` (`phiIssues` from `appealAI.js`),
`qaReady`, `loadQaSetup`, `loadAudits` (paged) / `loadMyAudits`, `saveAudit` (draft / send), `acknowledgeAudit`,
`disputeAudit`, `resolveDispute` (ticked fails overturned, score recalculated), `setAuditActive` (Skip), `clearOldAudits`
(claim # wiped 90 days after `closed_at`; run when an auditor opens the page), sampling `loadWorkedClaims` (worklist items
worked in the range, not yet picked) / `pickSample` (per person, count or %, Fisher–Yates) / `queueSample`, results
`summarise` / `errorCounts`, starters (`STARTER_QA_CATEGORIES` 10, `STARTER_SCORECARDS` AR follow-up / Payment posting /
Authorization / Charge entry) + `addQaStarters`, `saveQaItem` / `setQaItemActive` / `moveCheckpoint`.
UI: `QaAudits.jsx` (tabs 🔍 Audit: disputes to resolve, my drafts, sampled queue with Start / Skip, + New audit;
🙋 My audits (N waiting); 🎲 Sampling; 📊 Results; 🗂 Scorecards & categories), `QaAuditForm.jsx` (agent → team scorecard
suggested; pass / fail / N/A; fail → category + SOP + comment; live score), `MyQaAudits.jsx` (`AuditDetails`,
`ResolveModal`, acknowledge / dispute; 📚 Read the SOP → `openSopLibrary(title)`), `QaSampling.jsx`, `QaResults.jsx`
(date range + team, by person, errors by category, SOPs linked to errors, waiting / disputed, Excel without claim #),
`QaScorecards.jsx`. `modules.js` + `WorkbenchApp.jsx`: `wb_qa`. `access.js`: `qa_audit` (admin/manager/supervisor),
`qa_manage` (admin/manager). Daily Report / Quality Monitor untouched.

Plan as approved (defaults: QA scores do NOT fill the Daily Report quality %; short comments allowed with the no-PHI
warning + DOB / member-ID-looking text blocked; supervisors audit their own team; pass mark 95%; critical fail = 0):
- New Workbench page **✅ QA Audits** (`wb_qa`). Daily Report quality entry + Quality Monitor untouched.
- **New audit** (QA flag `users.is_qa` + admin/manager + supervisors for own team; `qa_audit`): agent, scorecard, client,
  payer, claim #, work date; checkpoints ✓ / ✗ / N/A; fail → error category + linked SOP (default from checkpoint);
  score = passed weight ÷ checked weight, critical fail → 0; draft or Send to agent.
- **Sampling:** team / person + date range + N claims or N% → random pick of claims they worked in the Smart Worklist →
  audit queue; manual audits for non-worklist work.
- **My audits** (everyone): score, errors, 📚 Read the SOP; ✓ Acknowledge or Dispute with a reason; QA / manager resolves
  Upheld / Overturned (overturned checkpoint → pass, score recalculated).
- **Results** (managers, supervisors for their team): per person count / average / pass rate / fatal; errors by category;
  most-linked SOPs; waiting acknowledgement; open disputes; Excel.
- **Scorecards & categories** (`qa_manage`, admin/manager): scorecards per team (checkpoints: text, weight, critical,
  default category, SOP; pass mark), error categories; “Add starter scorecards” (AR follow-up, Payment posting, Auth,
  Charge entry); inactive, never deleted.
- PHI: minimum fields only; claim # wiped 90 days after the audit is closed.
- DB: `supabase/migrations/20261021m_qa_audits.sql` → `qa_categories`, `qa_scorecards`, `qa_checkpoints`, `qa_audits`
  (results jsonb, score, passed, fatal, status draft/sent/acknowledged/disputed/resolved, ack / dispute / resolution,
  cleared…).
- Files: new `src/lib/qa.js`, `src/pages/workbench/QaAudits.jsx`, `QaAuditForm.jsx`, `QaSampling.jsx`, `MyQaAudits.jsx`,
  `QaResults.jsx`, `QaScorecards.jsx`; changed `modules.js`, `WorkbenchApp.jsx`, `access.js`, `auditLabels.js`.
  Audit `qa_audit_add/send/ack/dispute/resolve`, `qa_scorecard_*`, `qa_category_*` (ids only).

### Reference: how 6.6 was built (done)

`src/lib/portals.js`: `PORTAL_GROUPS` (software / payer / custom), `cleanUrl` (adds https://, refuses non-http and
user:password@ links), `mentionsSecret` (password / passwd / passcode / pwd / “pin:” / `?pass=`…), `needsRecheck`
(180 days), `loadLaunchpad` (`client_portals` = null until the migration; SOP software / tasks / sops; Payer Directory
contacts with a portal), `directoryPortal` (claims department first), `buildTiles` (managed rows for the client + all-client
rows; empty url = standard link; fallback = every software login link + one portal per payer), stars in `localStorage`
`hh_portal_stars_<emp_id>`, `sortTiles` (stars → sort_order → name), `checkPortal`, `addPortal` (marked checked on add) /
`editPortal` / `verifyPortal` / `setPortalActive` / `movePortal`. UI: `PortalLaunchpad.jsx` (client remembered in
`hh_portal_client`, search, 3 group cards with tile grid, Open ↗ / Copy link / 📚 How-to (N) / 🔑 access note; managers:
✏️ Edit, ✓ Link checked, ↑ ↓, Turn off / on, Show turned-off links), `PortalEditor.jsx`. `ARTools.jsx`: 🚀 Portal launchpad
tool. `sops.js` + `SopLibrary.jsx` (3 lines, additive): `openSopLibrary(query)` / `peekSopLibrarySearch` → the library
opens with the software name searched. `access.js`: `portals_edit`. Audit `portal_add/edit/verify/activate/deactivate`.

Plan as approved (defaults: portal opens not logged; ⭐ favourites in the browser only; 180-day link re-check; no
“Open all” because browsers block several pop-ups):
- AR Tools **🚀 Portal launchpad** (everyone). Pick a client → tiles in 3 groups: **Client software** (from the SOP
  Library; a client-specific link overrides the standard one), **Payer portals** (payer + Payer Directory portal link or
  a client-specific one), **Other links** (custom name + URL). “All clients” links show for every client.
- Tile: Open ↗ (new tab), Copy link, 📚 How-to (linked SOP for that software, opens the SOP Library), plain access note
  (“ask supervisor; MFA goes to the team phone”). No password field; notes with “password / pwd / pin:” can't be saved.
- ⭐ per-person favourites first (localStorage); search box; “✓ Link checked” date, “re-check” badge after 180 days.
- Permission `portals_edit` “Manage portal links” (admin/manager, grantable): tick software, add payers, add custom
  links, order, turn off (never deleted).
- Before the migration: read-only list of every SOP software login link + every Payer Directory portal link, with a
  “not set up yet” note.
- DB: `supabase/migrations/20261021l_client_portals.sql` → `client_portals` (id, client_id null = all clients, kind
  software/payer/custom, software_id, payer_id, label, url, access_note, sort_order, verified_at/by, active,
  created/updated). No credentials, no PHI.
- Files: new `src/lib/portals.js`, `src/pages/workbench/PortalLaunchpad.jsx`, `PortalEditor.jsx`; changed `ARTools.jsx`,
  `src/lib/access.js`, `src/lib/auditLabels.js`. Audit `portal_add/edit/verify/activate/deactivate` (ids only).

### Reference: how 6.5 was built (done)

`src/lib/followups.js`: `REMINDER_ACTIONS`, `BUCKETS` + `bucketOf`, `snoozeOptions` (+1 / +3 working days, next Monday),
`followupsReady`, `loadMyFollowups` (open reminders + own worklist items with a follow-up that aren't finished),
`dueCounts`, `addReminder`, `markDone` (reminder → done; worklist item → chosen status via `updateItem`, follow-up cleared
unless finished), `snooze`, `clearOldReminders` (claim # wiped 90 days after done / due; run when the tab opens),
`teamCounts`, `helix:followups-changed` event, `openFollowups` / `peekOpenFollowups` (in-memory flag → Smart Worklist opens on
⏰ Follow-ups), notification preference (`localStorage` `hh_followup_notify`, browser permission). UI: `Followups.jsx`
(stats, by date / by payer with claims phone, rows with done-as status / snooze / date / 📝 Note, 🔔 switch, team table +
Excel), `ReminderModal.jsx`, `FollowupNudge.jsx` (sign-in pop-up once per day per session, 15-minute `dueCounts`, browser
notification when the count rises; counts only). `App.jsx` (7 lines): `followupDue` state, `<FollowupNudge>`, “Smart
Worklist (N)” label via `sidebarTabs`. `SmartWorklist.jsx`: ⏰ Follow-ups tab for everyone; clients/payers loaded for all.
`ClaimNoteGenerator.jsx`: “⏰ Also add a reminder” (action guessed from the note; optional claim #).

Plan as approved (defaults: buckets overdue / today / this week / later; snooze +1 day · +3 days · next Monday · pick a
date; sign-in pop-up on; browser notifications off until each person turns them on; 15-minute refresh; 90-day claim # wipe):
- Smart Worklist **⏰ Follow-ups** tab (everyone, own only): worklist follow-up dates + personal reminders; counts;
  group by payer (payer claims phone + copy); actions ✓ Done (worklist status for worklist claims), Snooze, 📝 Write note,
  copy claim #.
- **+ Reminder**: client, payer, what to do (call back, check status, expect payment, expect records request, appeal
  decision due, other), due date, optional claim #. Claim Note Generator: “⏰ Also add a reminder” when a follow-up date is
  set (optional claim #). No free text; no patient fields.
- Reminding (in the app; no email/SMS — no server): sign-in pop-up “N due today, M overdue → Open”; sidebar badge on
  “Smart Worklist (N)” refreshed every 15 min; optional per-person browser notifications while Helix Hub is open (count
  only, never claim details). `App.jsx` additive only (nudge, 15-min count, badge on that one label).
- Team view (`worklist_manage`; supervisors own team): per person overdue / due today / done today; Excel counts only.
- PHI: reminder claim # wiped 90 days after done (or after the due date if never done); rows kept.
- DB: `supabase/migrations/20261021k_followups.sql` → `followups` (id, emp_id, client_id, payer_id, claim_number,
  action, due_date, status open/done, snoozed_count, done_at, cleared, created/updated). No patient / free-text columns.
- Files: new `src/lib/followups.js`, `src/pages/workbench/Followups.jsx`, `ReminderModal.jsx`,
  `src/components/shared/FollowupNudge.jsx`; changed `SmartWorklist.jsx`, `ClaimNoteGenerator.jsx`, `src/App.jsx`
  (additive), `src/lib/auditLabels.js`. Audit `followup_add/done/snooze/clear` (ids only).

### Reference: how 6.4 was built (done)

`src/lib/worklist.js`: `FIELDS` + header patterns, `PHI_HEADER` (patient / member / DOB / MRN / SSN / address / phone /
name / MBI / account # …), `detectColumns`, `droppedColumns` {patient, other}, `toDate` / `toMoney`, `readWorklistFile`
(rows stay in memory), `matchPayerName` (score ≤ 1, cached per name), `buildItems` (minimum fields only), `addDeadlines`
(AFL from denial date else TFL from DOS via `loadPayerInfo` limits incl. client override; level 1 / no plan preferred),
`prioritise` (computed in the browser: deadline 100/90/75/55/35/15 or aging fallback, balance percentile via binary
search, starred payer 100; weights 0–3; bands ≥ 70 high / ≥ 40 medium; reason text), `ITEM_STATUSES`, `isDone`,
`loadWorklists`, `loadItems` (1,000-row pages), `saveWorklist` (500-row inserts), `assignItems` (200 ids per update),
`planSplit` (count round-robin / dollars greedy), `updateItem` (non-“new” status → worked_at / worked_by),
`closeAndClear` (wipes claim_number / dos_from / dos_to, cleared = true), `dueForClearing` (90 days), `workedCounts`.
Stored `priority_score` / `band` / `reason` columns are left empty (priority is always computed live).
UI: `SmartWorklist.jsx` (tabs; auto-clear due lists on a manager's load; supervisors see their team's / own / team-less
lists and assign to their team or supervisees), `WorklistUpload.jsx`, `WorklistManage.jsx` (progress, weights + starred
payers saved on the worklist, filters, tick / assign / unassign, auto-split, Excel, close & clear), `MyWorklist.jsx`
(stats, due follow-ups first, status + follow-up, 📝 Write note → `startClaimNote` prefill in `claimNotes.js`).
`ProdReport.jsx` (32 added lines): `workedCounts` banner with “Add to my counts” per task (not for Legacy Auth; only when
editable). `modules.js` + `WorkbenchApp.jsx`: `wb_worklist`.

PO decisions (2026-10-20): **no BAA with Supabase → store minimum fields only** (never patient name / DOB / member ID /
MRN / address); **new page beside Work Allocation** (Work Allocation / My Allocation untouched); **production counts =
suggest, user confirms** in the Daily Report.

Plan as approved (defaults: bands with equal weights; auto-split by count; 90-day auto-clear; statuses below; supervisors
manage worklists for their own team):
- New Workbench page **📋 Smart Worklist** (`wb_worklist`, all roles). Managers (`worklist_manage`: admin/manager/
  supervisor) upload / prioritise / assign; everyone sees **My worklist** (own claims only).
- Upload Excel/CSV: auto-matched columns (claim #, client, payer → Payer Directory incl. aliases, DOS from/to, billed,
  balance, aging days, denial date, last billed, status/reason); patient-identifying + unneeded columns are dropped and
  listed in the preview; worklist name, client, Daily Report task it counts towards.
- Priority score + band 🔴/🟠/🟢 with reason: deadline (TFL from DOS / appeal from denial date via payer/client limits,
  4.4), balance $, starred payers; three weight sliders; sort/filter by band, payer, aging, status.
- Assign: tick → person, or auto-split among chosen people by count or by $ (highest priority first); reassign/unassign.
- My worklist: priority order; status (Worked – follow-up · Appealed · Rebilled / corrected · Paid · Denied – no
  further action · Closed) + follow-up date; worked statuses count as “worked today”; follow-ups due / overdue on top;
  “📝 Write note” opens the AR Tools Claim Note Generator with payer + client prefilled; no free-text notes stored.
- Progress (managers): per person assigned / worked today / remaining / overdue follow-ups; Excel export (stored fields only).
- Daily Report (`ProdReport.jsx`, additive banner only): “From your Smart Worklist today: N claims worked → <task>.
  Add to my counts” fills the form field; saved only when the user saves the report as usual.
- PHI hygiene: on close or automatically 90 days after upload, claim # and DOS are wiped (rows kept; status / counts /
  $ totals kept); manager “Close & clear details”. Limits: no BAA, app-enforced access (no DB row rules) — noted.
- DB: `supabase/migrations/20261021j_worklists.sql` → `worklists` (id, name, client_id, count_task, weights, starred
  payers, status open/closed, uploaded_by/at, closed_at, cleared_at, created/updated), `worklist_items` (id, worklist_id,
  claim_number, payer_id, payer_name, client_id, dos_from, dos_to, billed, balance, aging_days, denial_date, last_billed,
  deadline, deadline_type, priority_score, band, reason, assigned_to, status, follow_up, worked_at, worked_by, cleared,
  active). No patient columns.
- Files: new `src/lib/worklist.js`, `src/pages/workbench/SmartWorklist.jsx`, `WorklistUpload.jsx`, `WorklistManage.jsx`,
  `MyWorklist.jsx`; changed `modules.js`, `WorkbenchApp.jsx`, `src/lib/access.js`, `src/lib/auditLabels.js`,
  `src/pages/employee/ProdReport.jsx` (banner only), `ClaimNoteGenerator.jsx` (prefill). Audit `worklist_upload`,
  `worklist_assign`, `worklist_item_status` (id only), `worklist_close_clear` — never claim numbers.

### Reference: how 6.3 was built (done)

`src/lib/refCodes.js`: `CODE_SETS`, `normRef` (upper, ICD-10 without dot, revenue padded to 4), `displayRef`,
`detectCode` (3–4 digits → revenue, [1-4][A-L][A-C][1-3](1) → HIPPS, ICD-10-CM shape → icd10), `decodeHipps` (HH PDGM
positions; clinical group letters A MMTA-Other, B Neuro, C Wound, D Complex nursing, E MS rehab, F Behavioral, G–L MMTA
subgroups — labelled “verify against the CMS HIPPS table”), `searchRefCodes` (DB: code prefix `ilike` or every word in
the description, limit), CRUD + verify/(re)activate, import: `readRefFile` (CMS .txt “CODE  description” lines, or
xlsx/csv Code + Description), `compareRefImport` (pages the whole set 1,000 at a time), `applyRefImport` (500-row
inserts, updates, optional retire via `.in(ids)`), `STARTER_REVENUE` (24, our wording). UI: `CodeLookup.jsx` (AR Tools
tool; chips; 300 ms debounced DB search; CARC/RARC from the Denial library client-side with “Open in Denial Navigator”
via `helix:open-tab`; HIPPS decoder card), `RefCodeEditors.jsx` (add/edit, import with preview + retire tick).

Plan as approved (defaults: HIPPS decoded by rule, HH PDGM only; revenue descriptions in our words + import; ICD-10
from the CMS file yearly; missing codes marked retired only when ticked; new permission admin/manager):
- AR Tools **🔎 Code lookup** (everyone): one box + chips All / CARC-RARC / Revenue / HIPPS / ICD-10; detects 0551 →
  revenue, 1FC21 → HIPPS, I50.9 / I509 → ICD-10, CO-16 / N290 → CARC/RARC, words → description search; copy button,
  retired badge, 50 + Show more; nothing saved / logged.
- CARC/RARC: read-only search of the Denial library + “Open in Denial Navigator ›”.
- HIPPS (HH PDGM): built-in decoder (1 admission source + timing, 2 clinical group A–L, 3 functional level A–C,
  4 comorbidity 1–3, 5 fixed); “check current CMS rules”; imported HIPPS descriptions shown too.
- Revenue codes: NUBC wording not bundled; “Add starter revenue codes” (~25 HH/hospice codes, our wording, verify);
  import of a licensed list.
- ICD-10-CM: import the free CMS `icd10cm-codes-YYYY.txt` (code + description) or Excel/CSV; preview new / changed /
  unchanged / not in this file; optional “mark missing as retired”; nothing deleted; search in the database.
- Permission `ref_codes_edit` “Manage code lists” (admin/manager). DB: `supabase/migrations/20261021i_ref_codes.sql` →
  `ref_codes` (id, code_set revenue/hipps/icd10, code, description, notes, source, list_year, retired, verified_at/by,
  active, created/updated), unique set+code, search indexes. No PHI.
- Files: new `src/lib/refCodes.js`, `src/pages/workbench/CodeLookup.jsx`, `RefCodeEditors.jsx`; changed `ARTools.jsx`,
  `src/lib/access.js`, `src/lib/auditLabels.js`. Audit `ref_code_add/edit/verify/activate/deactivate`, `ref_code_import`,
  `ref_code_starter_add`; searches never logged.

### Reference: how 6.2 was built (done)

No database change, no audit. `src/lib/medicareCalc.js`: `nextBusinessDay`, `noaResult(from, submitted, payment)`
(due = From + 5; late → `lateDays` = From → submission, `reduction` = payment/30 × days, capped), `pdgmPeriods(soc, 6)`
(30-day periods, early = 1st, cert = pairs of 60 days, recert window last 5 days), `lupaResult`, `noeResult(election,
accepted)` (due = election + 5; late → non-covered = election → day before acceptance), `hospicePeriods` (90/90/60…, F2F
from period 3 within 30 days before), `paymentResult` (deductible + copay + coinsurance % of remainder = patient; payer
before sequestration; sequestration %; net; difference vs actually paid), `usd`. UI tools in `ARTools.jsx`:
`DeadlineTool.jsx` (client select + PayerSearch around `DeadlineHelper` always open), `HomeHealthCalc.jsx` (exports
`RuleNote`), `HospiceCalc.jsx`, `PaymentCalc.jsx`; each has 📋 Copy result.

Plan as approved (defaults: weekend note only, no holiday calendar; 6 PDGM periods; LUPA threshold typed by hand; 2%
sequestration preset; everything labelled “check current CMS rules”) — no database change, no audit:
- AR Tools bar gains **⏰ Filing & appeal deadlines**, **🏠 Home health**, **🕊️ Hospice**, **💲 Expected payment**;
  each has 📋 Copy result; nothing saved or logged.
- Deadlines: the 4.4 Deadline helper with client + payer pickers (Medicare / by-hand work without a payer).
- Home health: NOA due = From date + 5 calendar days (weekend → note CMS allows next business day); optional submitted
  date → days late + reduction rule (1/30 of the 30-day period payment per day from the From date until submission) and $
  estimate from an optional period payment. PDGM: SOC → periods 1–6 (start/end, early = 1st / late = later), 60-day cert
  periods with recert window days 56–60, note that a > 60-day gap starts a new sequence. LUPA: threshold (2–6) + visits →
  LUPA / not, visits needed.
- Hospice: NOE due = election + 5 calendar days (weekend note); optional accepted date → non-covered days (election to the
  day before acceptance). Benefit periods 90 / 90 / 60…; face-to-face flag from period 3 (within 30 days before start).
- Expected payment: billed, allowed, deductible, coinsurance % or copay $, sequestration % (2% default, off for
  non-Medicare) → contractual adjustment, patient responsibility, payer payment, sequestration, expected net; optional
  actually paid → under / over.
- Files: new `src/lib/medicareCalc.js`, `src/pages/workbench/HomeHealthCalc.jsx`, `HospiceCalc.jsx`, `PaymentCalc.jsx`,
  `DeadlineTool.jsx`; changed `ARTools.jsx`.

### Reference: how 6.1 was built (done)

`src/lib/claimNotes.js`: `ACTIONS` (8), `STATUSES` (text, fields, follow-up days: partial +7, denied +3, in process +14,
no claim +2, pending +7), `STATUS_FIELDS`, `NEXT_STEPS`, `DATE_STYLES` + `formatDate`, `suggestFollowUp`, `emptyNote`,
`NOTE_TOKENS` ({DATE} {USER} {CLIENT} {PAYER} {PHONE} {ACTION} {REP} {REF} {STATUS} {STATUS_DETAILS} … {EXTRA}),
`noteValues` (status details composed: paid amount/date/check, denied codes + reason, ETA, needs), `buildNote` (`[ … ]`
groups dropped when any token inside is empty; tidies spaces / doubled punctuation / stray dashes; ALL CAPS option),
`pickFormat` (client +4, action +2), `checkFormat`, CRUD, `STARTER_FORMATS` (8, one per action; `NEXT` tail shared).
UI: `ARTools.jsx` (tool bar; built-in standard format used when the table is missing or empty), `ClaimNoteGenerator.jsx`
(payer phones from `payer_contacts` claims first via datalist; denial reason = first sentence of the first known code;
character counter vs `max_length`; 📋 Copy note keeps the last 5 in component state), `NoteFormats.jsx` (grouped by client;
editor with options, placeholder buttons, sample preview, warnings; copy / review / (re)activate; starter).

Plan as approved (defaults: actions / statuses / follow-up suggestions below; initials from the user's name; date style
10/20/26; last 5 notes in memory only; no per-note audit; new permission admin/manager):
- **🧮 AR Tools** (`wb_artools`, replaces placeholder; everyone) with a tool bar like File Tools; first tool
  **📝 Claim Note Generator**.
- Inputs: client, payer (claims phone from the Payer Directory + copy); action (Called payer / Checked portal or
  clearinghouse / Submitted or rebilled / Sent corrected claim / Sent appeal or recon / Sent records or requested info /
  Escalated / Write-off or adjustment request); claim status driving fields (Paid: amount, date, check/EFT #; Denied:
  codes checked against the Denial library + plain reason; In process: expected time; No claim on file; Pending info:
  what's needed; Partially paid); call details (rep, ref #, phone); next step dropdown + follow-up date suggested from the
  status (in process +14, pending info +7…); extra note with no-patient-details reminder.
- Note built instantly in the client's format; 📋 Copy note, character counter vs the format's max length, ↺ New note;
  nothing saved / logged / in browser storage; last 5 re-copyable while AR Tools is open; no audit per note.
- **📚 Note formats** tab (`note_formats` “Manage claim note formats”, admin/manager): client (or all) + action (or any) +
  body with `{PLACEHOLDERS}`; options date style (10/20/26, 10/20/2026, 2026-10-20), ALL CAPS, max length, initials vs full
  name; `[ … ]` drops when its placeholder is empty; best match client+action → client → all; live preview with made-up
  values; “Add standard formats” (3Gen default per action, “please review”). No patient-name placeholder exists.
- DB: `supabase/migrations/20261021h_note_formats.sql` → `note_formats` (id, name, client_id, action, body, date_style,
  upper_case, max_length, name_style, source, reviewed_at/by, active, created/updated).
- Files: new `src/lib/claimNotes.js`, `src/pages/workbench/ARTools.jsx`, `ClaimNoteGenerator.jsx`, `NoteFormats.jsx`;
  changed `WorkbenchApp.jsx`, `src/lib/access.js`, `src/lib/auditLabels.js`. Audit only format changes
  (`note_format_add/edit/review/activate/deactivate`, `note_starter_add`).

### Reference: how 5.5 was built (done)

No database change. `src/lib/packetHandoff.js` (module-level `handoff`, `sendToPacket` fires `helix:open-tab` →
`wb_files`, `peekPacketHandoff`, `clearPacketHandoff`, wiped on `helix:signed-out`). `appealPdf.js`: `buildLetterPdf(text,
{ pageNumbers })`, `buildFormPart`. `AppealPdf.jsx`: “📦 Add to Appeal Packet” (after the deadline tick; letter without
page numbers + form part with page counts; DOS as MM/DD/YYYY–MM/DD/YYYY; level → packet type; audit `appeal_to_packet`
{letter, form}). `FileTools.jsx`: starts on `packet` when a hand-over waits. `AppealPacket.jsx`: state starting values
from `peekPacketHandoff()` (type, payer, client, claim #, DOS, patient, member ID; letter/form files keyed `h-letter` /
`h-form`), effect clears the hand-over and loads the payer's contacts/forms, “Started from the Appeal Builder” note.
Plan deviation: no Replace / Add question — File Tools always opens fresh, so the packet is empty when the hand-over arrives.

Plan as approved (defaults: no fax cover in the packet; letter without its own page numbers; ask Replace / Add when the
packet isn't empty; deadline tick reused) — no database change:
- Appeal Builder 📄 Build the PDF gets **📦 Add to Appeal Packet** (same past-due / ≤ 3 days “I understand” tick first).
- Hands over: cover letter PDF (no own page numbers) → packet *Cover letter*; payer form (pre-filled / flattened as
  chosen) → *Appeal / Recon form*; fields payer (loads its contacts + forms), client, claim #, DOS (`MM/DD/YYYY–MM/DD/YYYY`),
  patient name, member ID, packet type (first/second → Appeal, recon → Reconsideration, corrected → Corrected claim).
  The 5.4 fax cover is not handed over (the packet has its own cover sheet).
- Switches to File Tools → Appeal Packet with a “Started from the Appeal Builder…” note; if the packet already has files:
  Replace or Add.
- PHI: hand-over in memory only (no DB / browser storage / logs), wiped once picked up and on sign-out; packet cover sheet
  still shows patient / member / claim (2.5 design; can be unticked). Audit `appeal_to_packet` counts only.
- Files: new `src/lib/packetHandoff.js`; changed `AppealPdf.jsx`, `src/lib/appealPdf.js`, `AppealPacket.jsx` (additive:
  picks up a waiting hand-over), `FileTools.jsx` (opens on Appeal Packet when one is waiting), `src/lib/auditLabels.js`.

### Reference: how 5.4 was built (done)

`src/lib/appealPdf.js` (pdf-lib, lazy): `buildLetterPdf` (Times 12 pt, 1" margins, word wrap + hard-break of long words,
“Page X of Y” bottom centre), `buildFaxCover` (no patient details; pages incl. cover; confidentiality notice),
`listFormFields` (text / checkbox / dropdown / radio / other + page via widget /P), `CHECK_RULES` (always / level:x /
type:x), `fillForm` (field map rules; single-line fields get newlines → “, ”; max length respected; per-field try; Helvetica
appearances; optional flatten; returns the original bytes on failure), `mergePdfs`, `buildAppealPdf` (letter → form →
fax cover prepended with the final page count). `src/lib/payerForms.js` + `loadPayerFormBytes` (storage download),
`hasFieldMaps`, `saveFieldMap` (audit `payer_form_fields_map`). `FormFieldMapper.jsx` (rules per field, “Test fill” with
`SAMPLE_VALUES` opens a blob tab). `AppealPdf.jsx` (inside `AppealLetter.jsx`, which now keeps the whole
`loadPayerInfo` data and reloads fresh after a map is saved): parts, form picker (PDF only), deadline status (late / soon
≤ 3 days → “I understand” tick before the save step), file name from kv `packet_naming` (editable), `PdfSaveOptions`
with audit `appeal_pdf_built` {fax_cover, letter, form, prefilled, flatten, deadline}.

Plan as approved (defaults: fax cover on when a fax exists, no PHI on it; flatten filled forms on; deadline warnings at
past due and ≤ 3 days; packet naming convention reused; field maps edited by Payer Directory editors):
- Appeal Builder **📄 Build the PDF** section: ticked parts in order — (1) fax cover sheet (To payer appeals + fax, From
  sender + client, pages, date, “Re: Appeal”, confidentiality notice; no patient details), (2) cover letter (the 📝 Letter
  text filled locally; Letter size, Times, 1" margins, wrapping, Page X of Y), (3) payer form from the Payer Directory
  (appeal / recon / corrected-claim): fillable → pre-filled via the form's field map, optional flatten; not fillable →
  added as-is “fill by hand”. Send-to details with copy buttons beside the button.
- Deadline check before saving (4.4 limits + denial date): past due → warning + good-cause reminder; ≤ 3 days → heads-up;
  no limit → “not checked”.
- **🧩 Map form fields** pop-up (`payers_edit`): every PDF field (name, type, page) → placeholder / fixed text / tick
  rule (e.g. tick when level = recon) / blank; test fill with made-up sample data; saved on the payer form.
- Shared Original/Compress save step; file name from the packet naming convention (editable). Built in the browser; never
  uploaded / saved / logged. Audit `appeal_pdf_built` counts only (pages, form, fax cover, deadline status). 5.5 adds
  “Add to Appeal Packet”.
- DB: `supabase/migrations/20261021g_payer_form_fields.sql` → `payer_forms.field_map jsonb` (no PHI). Until run: forms
  attached as-is.
- Files: new `src/lib/appealPdf.js`, `src/pages/workbench/AppealPdf.jsx`, `FormFieldMapper.jsx`; changed
  `AppealBuilder.jsx`, `src/lib/payerForms.js`, `src/lib/auditLabels.js`.

### Reference: how 5.3 was built (done)

No database change. **Change from the plan (PO decision 2026-10-20):** no `appeal_ai` permission — AI wording is open to
everyone; per-person switch-off would have needed Team page changes (role defaults can't be revoked per user today).
`src/lib/appealAI.js`: `STYLES`, `phiIssues` (date-like incl. month names, 5+ digit numbers, ID-like letter/digit mixes,
phone, email, DOB/MRN/SSN/member ID/claim #/Mr./Mrs. words), `buildAIRequest` (facts = denial type, level, payer, client,
codes, plain reason + NON-identifier key facts of the type + notes if ticked; free-text facts and the template are PHI-
checked → `problems` block sending), fixed `SYSTEM` instructions, `validateAILetter` (identifier tokens of the template
must survive; unknown tokens rejected; new/unused tokens + date/number warnings), `improveWording` (raw fetch, model
`claude-opus-5-5`, `output_config { effort: 'medium', format: json_schema { letter, notes } }`, `fallbacks: 'default'`
+ `anthropic-beta: server-side-fallback-2026-07-01`, refusal / max_tokens / 401 / 429 messages; audit
`appeal_ai_wording` {denial_type, style, ok} only). `AppealAIPanel.jsx` (styles, notes tick, “What AI will see”, PHI block,
confirm tick, try again, ↺ template version). `AppealLetter.jsx`: letter body = `form.ai_body ?? template.body` (AI text
keeps placeholders and is filled locally, so later form edits still flow in); 🔀 Show changes; changing template clears
the AI text. Never sent: the edited/filled letter (`letter_text`).

Plan as approved (defaults: Claude Opus 5.5 at medium effort; refusal fallback on; sending blocked when the PHI check finds
something; confirmation tick every time; available to all roles, switchable per person) — no database change:
- 📝 Letter gets **“✨ Improve wording with AI”**: style (Firm and formal / Neutral / Short and to the point), optional
  “use my Why-we-disagree notes as arguments”; “What AI will see” box = template with placeholders only + non-identifier
  facts (denial type, codes + plain reason, level, payer name, client name, records list, units, notes if ticked). Never
  patient name/DOB/member ID/claim #/auth #/any dates/🔒 fields.
- PHI check on free text (date-like, long numbers, DOB/MRN/SSN words…) blocks sending; tick “I confirm there is no patient
  information…” required.
- Answer validated: every identifier placeholder of the template still present, no new placeholders, no real-looking
  dates/numbers added; missing required placeholder → rejected. Filled locally → editable letter (5.2); Show changes
  (template vs AI side by side); ↺ Use the template version instead; Copy / Print as before.
- API (raw fetch from the browser like the existing `callAI`, which stays untouched): model `claude-opus-5-5`, thinking
  adaptive (can't be off), `output_config: { effort: 'medium', format: json_schema {letter, notes} }`, max_tokens 16000,
  fixed instructions (keep every [TOKEN], never invent facts/dates/numbers, no patient details), no prefill;
  `fallbacks: "default"` + header `anthropic-beta: server-side-fallback-2026-07-01`; handle `stop_reason: "refusal"`.
  No key in Settings → “AI wording isn’t set up — an admin can add the AI key in Settings.” Known: the key is readable
  by app users (existing design) — a server proxy could be a later step; no PHI sent so no BAA needed for this feature.
- New grantable permission `appeal_ai` “Use AI wording for appeals” (all roles by default). Audit `appeal_ai_wording`
  with denial type, style, success only — never text.
- Files: new `src/lib/appealAI.js`, `src/pages/workbench/AppealAIPanel.jsx`; changed `AppealLetter.jsx`,
  `src/lib/appeals.js`, `src/lib/access.js`, `src/lib/auditLabels.js`.

### Reference: how 5.2 was built (done)

`src/lib/appealTemplates.js`: `TEMPLATE_TYPES` (incl. `any`), `TOKEN_GROUPS` (frame tokens `[TODAY]`, `[SENDER_NAME]`,
`[PAYER_APPEALS_ADDRESS]`, `[PAYER_APPEALS_FAX]` + all 5.1 tokens; `id` flag), `SAMPLE_VALUES` (made-up), `fillTemplate`
(“?” optional lines dropped when a token is empty; blank-line runs collapsed; returns parts for highlighting, text,
missing), `pickTemplate` (client +4, type +2, level +1; non-matching client/type/level excluded), `checkTemplate`
(unknown tokens, real-looking dates, 6+ digit numbers), CRUD, `STARTER_TEMPLATES` (8, our wording, shared HEAD/FOOT).
`AppealLetter.jsx`: best/chosen template, values = `placeholderMap` + frame (sender = `user.name`, address/fax = first
appeals contact via `loadPayerInfo`), highlighted preview, Show placeholders, edit (`form.letter_text`, in memory; ↺
Rebuild), 📋 Copy, 🖨 Print (new window). `AppealTemplates.jsx`: list by type, editor (placeholder picker, sample preview,
warnings), copy, review, (re)activate, starter. `AppealBuilder.jsx`: ✉️ Appeal / 📚 Templates tabs (`appeal_templates`).

Plan as approved (defaults: 8 starter letters; “?” optional-line rule; automatic best template; copy + print now, PDF in
5.4; new permission admin/manager):
- Template = plain text with 5.1 tokens + frame tokens `[TODAY]`, `[SENDER_NAME]`, `[PAYER_APPEALS_ADDRESS]`,
  `[PAYER_APPEALS_FAX]`; a line starting with `?` is dropped when any token in it is empty. Each template: denial type,
  appeal level (any / specific), optional client. Placeholders only — editor warns on real-looking dates, long ID
  numbers, unknown tokens.
- Appeal Builder **📝 Letter** section: best template auto-picked (client+type+level → type+level → type → general),
  changeable; preview filled locally, empty tokens highlighted; Show placeholders / Show filled; editable letter kept in
  memory with the form; 📋 Copy letter, 🖨 Print. Nothing saved or logged.
- **📚 Templates** tab (new grantable `appeal_templates` “Manage appeal letter templates”, admin/manager): list by type,
  add / edit / copy / make inactive / reactivate; editor with placeholder picker, live preview with made-up sample
  values, checker; “Add starter templates” (8: one per denial type + corrected-claim cover letter; “Starter – please
  review”).
- DB: `supabase/migrations/20261021f_appeal_templates.sql` → `appeal_templates` (id, name, denial_type, level,
  client_id, body, source starter/manual, reviewed_at/by, active, created/updated). No PHI.
- Files: new `src/lib/appealTemplates.js`, `src/pages/workbench/AppealLetter.jsx`, `AppealTemplates.jsx`; changed
  `AppealBuilder.jsx`, `src/lib/appeals.js`, `src/lib/access.js`, `src/lib/auditLabels.js`. Audit
  `appeal_template_add/edit/review/activate/deactivate`, `appeal_starter_add` (letters never logged).

### Reference: how 5.1 was built (done)

No database change. `src/lib/appeals.js`: `APPEAL_LEVELS` (→ limit type/level for the deadline), `BASE_FIELDS`,
`PATIENT_FIELDS`, `DISAGREE_FIELD`, `DENIAL_TYPES` (auth / timely / necessity / eligibility / duplicate / coding / other,
each with key-fact fields; `id: true` = identifier → placeholder only), `typeForCategory` (Denial library category →
type), `placeholderMap(form, ctx)` → [{ token, label, value, id }], `hasIdentifiers`; module-level in-memory store
(`getAppealDraft` / `saveAppealDraft` / `clearAppealDraft`, keyed by emp_id; never DB / logs / browser storage; cleared on
the `helix:signed-out` event); `startAppeal` sets a prefill and fires `helix:open-tab` → `wb_appeals`. `src/App.jsx`
(additive only): listener for `helix:open-tab` (only `wb_` tabs) and `helix:signed-out` dispatched in `handleLogout`.
UI: `AppealBuilder.jsx` (form + side panel grid, PHI banner, 🗑 Clear form, SOP / payer card opened in place),
`AppealForm.jsx`, `AppealSidePanel.jsx` (deadline for the chosen level via `loadPayerInfo` + `computeDeadline`, where to
send + forms, read-only `DenialLayers` per code, facts summary). Denial Navigator cards: “✉️ Start an appeal”.

Plan as approved (defaults: nothing saved; denial types + key facts below; placeholders for all dates and IDs;
App.jsx tab listener) — no database change:
- **✉️ Appeal Builder** (`wb_appeals`, replaces placeholder; everyone). Denial Navigator code cards get “✉️ Start an
  appeal” → opens Appeal Builder pre-filled with the code + Working-on client/payer.
- Form: (1) client, payer, denial code(s) (typed or pasted ERA line, checked against the library), denial date,
  claim #, DOS from/to, appeal level (1st / 2nd / reconsideration / corrected claim), denial type (auto from the code
  category, changeable) with key facts — Authorization (auth #, approval date, auth from–to, visits/units),
  Timely filing (original submission date, clearinghouse acceptance report # + date, payer receipt date), Medical
  necessity / records (records checklist: plan of care, visit notes, physician order, face-to-face…; order date),
  Eligibility / COB (eligibility check date + source, primary EOB date + amount), Duplicate (original claim #, why
  not), Coding / billing (what was wrong / corrected), Other (free text); (2) 🔒 patient identifiers (name, DOB,
  member ID) with their placeholders; (3) “Why we disagree” free text + no-patient-details warning.
- Side panel: deadline (4.4 with denial date + payer/client limits), where to send (appeals fax/address + copy,
  appeal forms), steps to follow (4.2 layers, collapsed), facts summary with placeholders (`[AUTH_NUMBER] = …`) for
  5.2/5.3. Dates, claim #, auth #, member details are identifiers → always placeholders for AI.
- PHI: nothing saved to the DB, logged or put in browser storage; in-memory only while Helix Hub is open (survives
  tab switches; wiped on refresh / sign-out / 🗑 Clear form); “🔒 Contains patient details — clear when done” banner;
  no audit entry. (Later optional: non-PHI appeal tracker.)
- Files: new `src/lib/appeals.js`, `src/pages/workbench/AppealBuilder.jsx`, `AppealForm.jsx`, `AppealSidePanel.jsx`;
  changed `WorkbenchApp.jsx`, `DenialNavigator.jsx`, `src/App.jsx` (small additive listener so a page can open another
  allowed sidebar tab).

### Reference: how 4.4 was built (done)

No database change. `src/lib/deadlines.js` (`DATE_FIELDS` matching `payer_limits.measured_from` labels, `fromKeyOf`
— unknown/Other → denial date flagged “assumed”, `MEDICARE_PRESETS` (redetermination 120 d + 5 d receipt,
QIC reconsideration 180 d + 5 d receipt, TFL 1 calendar year from DOS), `computeDeadline` (calendar days; years add
calendar years, Feb 29 → Feb 28; weekend → `sendBy` previous Friday), `STATUS_STYLE` ok / soon (≤ 14) / late,
`summaryLine` for claim notes). `DeadlineHelper.jsx` card (sources: payer limits via `loadPayerInfo` — now incl. TFL —
/ Medicare / by hand; asks only the needed dates; 📋 Copy summary). `DenialNavigator.jsx` shows it in 🔎 Look up;
`DenialLayers.jsx` payer box has “⏰ Work out the deadline” (opens + scrolls to `#deadline-helper`). Dates never stored.

Plan as approved (defaults: 🟠 at ≤ 14 days; calendar days; weekend warning without moving the date; Medicare
quick-fill included + labelled; TFL shown for reference) — no database change:
- **⏰ Deadline helper** card in Denial Navigator 🔎 Look up (under “Working on”); 🟦 payer layer gets “⏰ Work out the
  deadline” jump button. Everyone.
- Uses the Working-on payer + client: payer limits AFL (all levels) / RECON / CCTFL / TFL with the client contract
  limit replacing the standard one. Asks only the dates those limits count from (denial/EOB, DOS, discharge, paid).
- Result per limit: due date, “N days from <date>”, days left; 🟢 > 14 · 🟠 ≤ 14 · 🔴 past due (by N days); weekend
  due date → “send by Friday to be safe” (never moved later); source label (payer standard / client contract).
- 📋 Copy summary for claim notes (no patient details).
- No limits recorded → enter days by hand (“entered by hand”) or “Use Medicare standard limits” (check current CMS
  rules): redetermination 120 days from receipt of the initial determination (receipt = notice date + 5 days);
  reconsideration (QIC) 180 days from receipt of the redetermination; timely filing 1 calendar year from DOS
  (“through” date for institutional claims).
- Calendar days; note that some payers count from receipt. Dates typed are never saved, logged or sent; no audit entry.
- Files: new `src/lib/deadlines.js`, `src/pages/workbench/DeadlineHelper.jsx`; changed `DenialNavigator.jsx`,
  `DenialLayers.jsx`, `src/lib/denialSteps.js` (TFL too). 6.2 calculators can reuse `deadlines.js`.

### Reference: how 4.3 was built (done)

No database change. `DenialNavigator.jsx` shows tabs 🔎 Look up / 🛠 Manage steps for `denials_edit` once
`denial_steps` exists. `DenialAdmin.jsx`: Coverage table (per code: common ✓, client/payer counts with names on hover,
re-check count, optional client/payer column with “missing”; filters; tick codes; 100 per page), Review queue (never
verified first, then oldest), Inactive (reactivate refused while another active entry exists for that layer).
`DenialAdminTools.jsx`: `CodeStepsModal` (all entries of a code + add common/client/payer), `CopyStepsModal`
(common or client → client; `planCopy` / `applyCopy` in `denialSteps.js`; skips clients that already have steps; copies
unverified, client copies drop the source's linked SOP), `StepsImportModal`. `src/lib/denialStepsImport.js`: template
(Code Type, Code, Layer, Client, Payer, Steps, Linked SOP title, Notes + “How to” sheet), read (exact template headers,
any case), compare (payer by exact name or alias via `matchPayer` score 0; errors per row), apply (skip / replace;
replace only overwrites non-blank optional cells), export (re-importable layout + Verified column).

Plan as approved (defaults: import skips existing unless “replace”; copies start unverified; 180-day review; editors only)
— no database change:
- Denial Navigator tabs **🔎 Look up** · **🛠 Manage steps** (`denials_edit` only).
- **Coverage**: row per code — Common ✓/—, Client steps (count, names on hover), Payer steps (count), Needs re-check;
  filters type/category/search + “Missing common steps”; pick a client / payer → ✓/missing column; click a row → all
  entries of the code (common, every client, every payer) to add / edit / verify / make inactive (4.2 pop-up).
- **Copy**: tick codes → “Copy common steps to client…” (preview copied / skipped-existing); also client → client.
  Copies start unverified (review queue).
- **Excel**: template (Code type, Code, Layer, Client, Payer, Steps, Linked SOP title, Notes); import preview new /
  update / skipped / errors; skip existing (default) or replace; blank cells never erase; nothing deleted. Export all.
- **Review queue**: never verified or > 180 days, oldest first, inline ✓ Verified + Open; filter layer/client/payer.
- **Inactive** entries with ↺ Reactivate.
- Files: new `src/pages/workbench/DenialAdmin.jsx`, `DenialAdminTools.jsx`, `src/lib/denialStepsImport.js`; changed
  `DenialNavigator.jsx`, `src/lib/denialSteps.js`, `src/lib/auditLabels.js`. Audit `denial_steps_copy`,
  `denial_steps_import` (counts).

### Reference: how 4.2 was built (done)

Code: `src/lib/denialSteps.js` (`loadDenialSteps`, `loadStepContext` clients/payers/sops, `layerEntry` = the one
active entry per code + scope + client/payer, `saveSteps` refuses a second active entry, verify / make inactive,
`stepsNeedRecheck` uses `SOP_RECHECK_DAYS`; `loadPayerInfo(payerId, clientId)` session-cached: appeals contacts,
AFL/RECON/CCTFL limits with the client's override replacing the base of the same type+level+plan, current
appeal/recon/corrected-claim forms with files, pinned Claims/Appeals notes). UI: `DenialLayers.jsx` (`LayerBox`,
`PayerDirectoryInfo`), `DenialStepsModal.jsx`; `DenialNavigator.jsx` adds “Working on” client select + PayerSearch
(remembered in localStorage `helix_denial_client` / `helix_denial_payer`), “What to do ▾” per code card, opens linked
SOPs (`SopPage`, like Training) and the payer card (`PayerCard`) in place. Form downloads use 60-second signed links.

Plan as approved (defaults: pickers remembered per computer; client steps only when a client is picked; layers expand on
demand; 180-day re-check; editing = existing `denials_edit`):
- Denial Navigator gets **Client** and **Payer** pickers (payer = Payer Directory type-ahead with aliases). Each code card
  gets **“What to do ▾”** with three layers: 🟨 **Client steps** (highlighted, top; only with a client picked; client's
  steps + “📄 Open client SOP” opened in place like Training; “No special steps for X…” when none) → 🟦 **Payer rule**
  (payer's steps for the code + auto from Payer Directory: appeals/recon fax & address with copy, appeal / corrected-claim
  limits incl. client overrides, appeal/recon forms, pinned Claims/Appeals notes; “Open payer card ›”) → ⬜ **Common
  3Gen steps** (always). Pasted ERA lines show “What to do” per code.
- Steps entry per code + layer: numbered steps (SOP formatting marks), optional linked SOP, notes, verified + 180-day
  re-check. Editors add/edit inline; make inactive; nothing deleted. 4.3 = admin overview/gaps/copy/import/review.
- DB: `supabase/migrations/20261021e_denial_steps.sql` → `denial_steps` (id, code_id, scope common/client/payer,
  client_id, payer_id, steps, sop_id, notes, verified_at/by, active, created/updated); one active per code+scope+target.
- Files: new `src/lib/denialSteps.js`, `src/pages/workbench/DenialLayers.jsx`, `DenialStepsModal.jsx`; changed
  `DenialNavigator.jsx`, `src/lib/auditLabels.js`. Audit `denial_steps_add/edit/verify/deactivate` (ids only).

### Reference: how 4.1 was built (done)

Code: `src/lib/denials.js` (`CODE_TYPES`, `CATEGORIES`, `GROUP_CODES` meanings, `parseCodeLine` — tokens split on
space/comma/;/|/slash, money amounts skipped, "CO 16"/"CO-16"/"co16" → group + CARC, M/MA/N+digits → RARC, 4–6 digits →
other (FISS); `findCode` falls back between carc/other for numeric codes; `searchCodes`; import: `readImportFile` (first
sheet; headers matched loosely: code / desc|text|meaning / type / stop|deactiv|retire; “Stop: mm/dd/yyyy” inside the
description also read) → `compareImport` → `applyImport` (500-row batches, updates official_text + stopped_on only);
`STARTER_CODES` (49: 5 group, 31 CARC, 13 RARC — our own wording, source 'starter', unverified)). UI:
`DenialNavigator.jsx` (search box decides: only codes → “codes found” cards with group meaning; else text search with
type/category/retired/unverified/inactive filters, 60 per page), `DenialEditors.jsx` (code / import / starter pop-ups).
Route `wb_denials` in `WorkbenchApp.jsx` (placeholder entry already existed in `modules.js`).

Plan as approved (defaults: ~40 starter codes; import never touches plain-English reasons; category list below):
- New page **🧩 Denial Navigator** (`wb_denials`, replaces the placeholder; everyone). 4.1 = Denial library.
- Entry: type CARC / RARC / Group (CO/PR/OA/PI/CR) / Other (e.g. FISS reason codes); official description (from
  import); our plain-English reason; category (Eligibility · Authorization · Coding · Timely filing · Duplicate ·
  Documentation / records · Coordination of benefits · Medicare HH & Hospice · Patient responsibility · Other);
  notes; “No longer used after” date; verified date + by.
- Search: code (`16`, `CO-16`, `co16`, `N290`) or words; paste an ERA/EOB line (`CO-16 N290 MA130`) → every code found
  shown together, group code explained. Results: plain reason first, official text below, copy button, Retired badge.
- Import Excel/CSV (X12 lists downloaded by the PO from x12.org): preview new/changed/unchanged; fills official text +
  retired dates only, never plain reasons. Full X12 lists are NOT bundled (reuse terms; no retyping from memory).
- “Add starter codes”: ~40 common HH/hospice/AR codes with our own plain reasons + categories, marked
  “Starter – please verify” until verified. No SQL seed. Add/edit single codes; make inactive; nothing deleted.
- Permission `denials_edit` “Edit Denial library” (admin/manager, grantable; reused by 4.3). Viewing open to all.
- DB: `supabase/migrations/20261021d_denial_codes.sql` → `denial_codes` (id, code_type, code, official_text,
  plain_reason, category, notes, stopped_on, source starter/import/manual, verified_at/by, active, created/updated),
  unique type+code. Pasted ERA lines are searched in the browser only — never saved or logged.
- Files: new `src/lib/denials.js`, `src/pages/workbench/DenialNavigator.jsx`, `DenialEditors.jsx`; changed
  `WorkbenchApp.jsx`, `src/lib/access.js`, `src/lib/auditLabels.js`. Audit `denial_code_add/edit/verify/deactivate`,
  `denial_import` (counts), `denial_starter_add`.

### Reference: how 3.7 was built (done)

No database change. `STARTER_SOFTWARE` + `missingStarterSoftware(lib)` in `src/lib/sops.js`; `addStarterSoftware` in
`sopActions.js` (creates a missing standard category first, appends software at the end of each category, one audit
`sop_software_add` {count, standard}); `StarterSoftwareModal` in `SopEditors.jsx`; button “Add standard software (N)” in
`SopLibrary.jsx` while any standard entry is missing. Present = same name in any category, any letter case.

Plan as approved — no database change (no new migration):
- Editors get **“Add standard software”** in the SOP Library (like “Add standard categories”), shown while any standard
  entry is missing; pop-up lists the missing ones grouped by category, all ticked; names already present (any case)
  are skipped; a missing standard category is re-created with its standard name. No tasks/SOPs created.
- List: EMR — WellSky (Kinnser), Axxess, HCHB; Clearinghouse — Waystar, Inovalon (ABILITY); Payments/ERA — ECHO Health,
  PaySpan; Payer portals — Availity, NaviNet, Palmetto GBA eServices, myCGS, NGSConnex; Medicare DDE — FISS DDE –
  Palmetto GBA / CGS / NGS (incl. home health & hospice). Login links left blank on purpose (often client-specific).
- Files: `src/lib/sops.js` (`STARTER_SOFTWARE`), `sopActions.js` (`addStarterSoftware`), `SopEditors.jsx` (pick-list
  pop-up), `SopLibrary.jsx` (button). Audit one `sop_software_add` with the count.

### Reference: how 3.6 was built (done)

Code: `src/lib/sopQuiz.js` (load quiz / my attempts / per-person summary, `checkQuiz`, `saveSopQuiz`, `shuffledOrder`,
`scoreQuiz`, `saveAttempt` with a copy of the questions; `loadQuizPasses` returns null when 3.6 isn't set up),
`SopQuiz.jsx` (card on the SOP page: take / result / best score; editors get “Add/Edit quiz”), `SopQuizEditor.jsx`
(pop-up). Answers are stored as ORIGINAL option indexes; the display order is shuffled per attempt. `SopTracking.jsx`
adds a Quiz column + Excel columns. Training: `loadTraining` adds `quizAttempts` + `quizReady`; `assignmentStatus` SOP rows
carry `acked` and `quiz`; an item with `needs_quiz` is done = acknowledged AND passed (done date = the later of the two).
`needs_quiz` is only written when `quizReady` (column comes with the 3.6 migration). `sopVersions.js` didn't need changes.

Plan as approved (defaults: 80% pass mark; unlimited retakes; right answers shown only after passing; answer order
shuffled; “Must pass the quiz” off by default on path items):
- **Quiz editor** (`sops_edit`, “📝 Edit quiz” on the SOP page): one quiz per SOP; multiple choice (2–5 answers, one
  correct) or True/False; optional “Why” explanation; pass mark per quiz; 3–5 questions recommended (warn outside,
  allow 1–10); ▲▼ reorder; switch quiz off; nothing deleted; no-PHI reminder.
- **Take the quiz** (everyone, published SOPs): card at the bottom of the SOP; shuffled answers; Submit → score +
  passed/failed; failed shows which were wrong (not the right answers); passed shows answers + “Why”; unlimited retakes;
  “Your best” shown; a later quiz change doesn't undo an earlier pass.
- **Scores:** SOP tracking panel + Excel get a Quiz column (best, attempts, passed date). Training: SOP items get a
  “Must pass the quiz” tick (`learning_path_items.needs_quiz`) — done = acknowledged AND passed; My training / Team
  progress / Excel show quiz status. (Chosen instead of a new item kind so no CHECK constraint changes.)
- Scoring runs in the browser; quiz readable via the public key like all app data — fine for internal checks, not
  formal certification.
- DB: `supabase/migrations/20261021c_sop_quizzes.sql` → `sop_quizzes` (id, sop_id, pass_pct 80, questions jsonb,
  active, created/updated), `sop_quiz_attempts` (id, quiz_id, sop_id, emp_id, correct, total, score_pct, passed,
  answers jsonb, questions snapshot, taken_at), `learning_path_items.needs_quiz`. Select/insert/update only. No PHI.
- Files: new `src/lib/sopQuiz.js`, `src/pages/workbench/SopQuiz.jsx`, `SopQuizEditor.jsx`; changed `SopPage.jsx`,
  `SopTracking.jsx`, `src/lib/sopVersions.js`, `src/lib/training.js`, `TrainingPathEditor.jsx`, `TrainingProgress.jsx`,
  `src/lib/auditLabels.js`. Audit `sop_quiz_edit`, `sop_quiz_attempt` (score + pass/fail, ids only).

### Reference: how 3.5 was built (done)

Code: `src/lib/training.js` (`loadTraining` loads paths/items/assignments/active progress + SOP acks + sops + users;
`dueDateFor` = start moved off weekends + working days; `assignmentStatus` per item done/due/overdue, SOP items done via
`sop_reads.acknowledged_at` for that SOP (any version); ticks/untick (inactive), `stampCompletion`, path/item save, copy,
reorder, `assignPath` keeps progress and only changes the start date). UI: `Training.jsx` (tabs; opens SOPs with
`SopPage forceAck backLabel` so any SOP in a path can be acknowledged; `loadAndStamp` stamps finished paths on load),
`TrainingProgress.jsx` (`ProgressBar`, `AssignmentDays` self/trainer modes, team table + Excel), `TrainingPathEditor.jsx`
(paths list, `PathEditor` days/items, `ItemModal`, `PathModal`), `TrainingAssign.jsx`. Sidebar: `modules.js` `wb_training`.
Additions beyond the plan text: `learning_paths.days` (empty days while building), `learning_progress.active` (undo a tick).
Known limit: an SOP with no published version can't be acknowledged, so its path item stays open until it is published.

Plan as approved (defaults: due dates skip weekends; one team per path; people tick tasks/links themselves unless
“Trainer must confirm”; no auto-assign on user creation — would need Team page changes):
- New Workbench sidebar page **🎓 Training** (`wb_training`, all roles): **My training** · **Team progress** · **Manage paths**.
- Path = name, description, team; **Day 1…N** with ▲▼ items: 📄 SOP (done = person acknowledged any version, via the 3.4
  button), ✅ Task (self-tick), 🔗 Link (self-tick); any item can be “Trainer must confirm”. 3.6 adds 📝 Quiz items.
  Copy / make inactive / reactivate paths; nothing deleted.
- **Assign**: pick people (“Select whole team”), start date; Day N due = start + (N−1) working days. Re-assign keeps history.
- **My training**: progress bar, “Day 3 of 5”, items by day with due dates, overdue in red, SOP items open the SOP
  (acknowledge button shown for SOPs in my path even if the version didn't require it; “← Back to my training”), 🎉 complete.
- **Team progress**: per person × path: % done, current day, overdue count, started/finished; drill into items; trainers
  tick “Trainer must confirm” items; filters path/team/overdue only; Download Excel.
- Permissions: `training_manage` “Manage learning paths” (admin/manager), `training_track` “See training progress +
  confirm items” (admin/manager/supervisor). Both grantable.
- DB: `supabase/migrations/20261021b_learning_paths.sql` → `learning_paths`, `learning_path_items`
  (day_no, sort_order, kind sop/task/link, sop_id, title, url, needs_trainer, active), `learning_assignments`
  (path_id, emp_id, start_date, assigned_by/at, completed_at, active), `learning_progress` (assignment_id, item_id,
  done_at, done_by). SOP completion read from `sop_reads`. Select/insert/update only. No PHI.
- Files: new `src/lib/training.js`, `src/pages/workbench/Training.jsx`, `TrainingPathEditor.jsx`, `TrainingAssign.jsx`,
  `TrainingProgress.jsx`; changed `modules.js`, `WorkbenchApp.jsx`, `src/lib/access.js`, `src/lib/auditLabels.js`,
  `SopPage.jsx`. Audit `training_path_add/edit`, `training_assign`, `training_item_done`, `training_trainer_confirm`,
  `training_path_complete` (ids only).

### Reference: how 3.4 was built (done)

Code: `src/lib/sopVersions.js` (`SNAPSHOT_KEYS`, `loadSopVersionMeta` — versions without snapshots via PostgREST
`snapshot->>title` aliases + my reads, `versionStates` current/upcoming/archived from `effective_date` vs local `today()`,
`hasUnpublishedChanges` compares working copy to the newest version, `publishSopVersion`, `recordSopRead`, `acknowledgeSop`,
`pendingAcknowledgements`, `loadSopTracking`), `SopVersions.jsx` (Publish pop-up, Version history, Client copy pop-up),
`SopTracking.jsx` (lazy-loaded panel + Excel via dynamic `import('xlsx')`). `SopPage.jsx`: readers see the current version
(`sopAsVersion` = row identity + snapshot); editors switch Published / Working copy / any version (ARCHIVED/UPCOMING banner);
publish button disabled when nothing changed. `SopLibrary.jsx` builds a reader view (`viewLib`) where titles/summaries come
from the current version; SOPs with only upcoming versions are hidden from readers. Client SOPs sort first (`bySort`).
Once 3.4 is set up the manual Draft/Published field is hidden in the SOP pop-up (`activeFields`): status becomes
“published” on first publish. `sop_reads` counts opens of the current version (also editors' opens).

Plan as approved (defaults: “must acknowledge” ticked; only editors open archived versions; acknowledgement applies to
the ticked “Who uses it” teams, everyone if none; tracking for admins/managers/supervisors; all users see all clients' SOPs):
- **Versions:** editors edit a working copy (`sops` row); readers see the published version. “📤 Publish new version”:
  required change note, effective date (today/future), “Everyone must acknowledge”. Frozen snapshot v1, v2… (text, steps,
  media links). Current = latest with effective_date ≤ today; older = Archived; future = upcoming (“v3 takes effect on …”).
  Version history (date, by, note); editors can open old versions under an “ARCHIVED – not current” banner.
  “Unpublished changes” badge. SOPs published before 3.4 with no version: readers see the row as before until v1.
- **Client SOPs:** `sops.client_id` (null = common) set in the Add/Edit SOP pop-up; client badge, listed first + highlighted
  under the task; client filter (client's + common); “📋 Make a client copy” → new draft for one client (`copied_from`).
- **Acknowledge + reads:** must-acknowledge users = team in `audience_teams` (everyone if none); button “I have read and
  understood this SOP (vN)”; new version needing ack asks again. Library banner “You have N SOPs to acknowledge”.
  Reads recorded automatically (first/last opened, count) per person per version. Tracking panel “18 of 25 acknowledged”,
  who hasn't (by team), dates, Download Excel. New grantable permission `sops_tracking` (admin/manager/supervisor).
- DB: `supabase/migrations/20261021_sop_versions.sql` → `sops.client_id`, `sops.copied_from`; `sop_versions` (id, sop_id,
  version_no, snapshot jsonb, change_note, effective_date, requires_ack, published_by, published_at); `sop_reads` (id,
  sop_id, version_id, emp_id, first_viewed_at, last_viewed_at, view_count, acknowledged_at). Select/insert/update only.
- Files: new `src/lib/sopVersions.js`, `src/pages/workbench/SopVersions.jsx`, `SopTracking.jsx`; changed `SopPage.jsx`,
  `SopLibrary.jsx`, `src/lib/sops.js`, `SopEditors.jsx`, `sopActions.js`, `src/lib/access.js`, `src/lib/auditLabels.js`.
  Audit `sop_publish_version`, `sop_acknowledge`, `sop_client_copy` (ids only); views go to `sop_reads`, not the Audit Log.

### Reference: how 3.3 was built (done)

Code: `src/lib/sopMedia.js` (checks, `renderScreenshot` crop/black-out/resize/WEBP→JPEG fallback, `uploadSopMedia`
→ bucket + `sop_media` row + audit, cached 1 h signed links), `src/lib/sopText.js` (parse/format/HTML for print),
`src/pages/workbench/SopEditorPage.jsx` (full-page editor; paste/drag-drop per step; uploads happen immediately, links saved
with the SOP), `ScreenshotTool.jsx` (crop + black-out canvas, `VideoConfirm`), `SopMedia.jsx` (`SopImage` lightbox,
`SopVideo`), `SopText.jsx` (display), `SopContent.jsx` (sections; shared by page + Preview). `SopPage.jsx` opens the editor
in place and prints screenshots. `SopContentEditor.jsx` (3.2 pop-up) is unused, kept. Old `steps[].image` is read as `images[0]`.
“Media set up?” is detected by the `walkthrough_video` key on the SOP row. Text formatting is plain marks rendered as React
elements — never `dangerouslySetInnerHTML`. Lint note: `react-refresh` forbids mixing component and non-component exports
in one file, hence `sopText.js` (logic) vs `SopText.jsx` (component).

Plan as approved (defaults: 3 screenshots per step; videos ≤ 25 MB / 3 min; black-out tool; upload tick box every time):
- **Full-page editor** (replaces the 3.2 pop-up) in the same screen, Edit / Preview tabs, Save / Cancel, unsaved-changes warning.
  `SopContentEditor.jsx` stays in the repo unused.
- **Formatting, no new library:** toolbar Bold / • bullets / 1. numbered / ⚠ Important line; links auto-clickable.
  Stored as plain text with simple marks (`**bold**`, `- item`, `1. item`, `! important`), rendered as React elements (no HTML).
- **Screenshots per step:** up to 3; Ctrl+V paste, drag-drop or pick (PNG/JPG/WEBP). **Black-out + crop tool** in the
  browser before upload; re-encoding strips EXIF; resized to ≤ 1600 px wide, ~≤ 1 MB. Click to enlarge on the SOP page.
- **Videos:** one short video per step + optional SOP “Watch the walkthrough” video; MP4/WEBM ≤ 25 MB, ≤ 3 min; no compression.
- **PHI:** red banner in the editor; every upload needs the tick “I checked: no patient names, DOB, member IDs, claim
  numbers or addresses are visible.” Private bucket, short-lived signed links (same caveat as payer forms: no PHI allowed).
- **Nothing deleted:** removing media only unlinks it; file + `sop_media` row kept (for 3.4 versions).
- DB: `supabase/migrations/20261020b_sop_media.sql` → private bucket `sop-media` (images + mp4/webm, 25 MB, read + insert
  only), table `sop_media` (id, sop_id, kind, path, size, width, height, duration, uploaded_by, uploaded_at, active),
  column `sops.walkthrough_video jsonb`. Step media in `steps[]`: `images: [...]`, `video`.
- Files: new `src/lib/sopMedia.js`, `src/lib/sopText.js`, `src/pages/workbench/SopEditorPage.jsx`, `ScreenshotTool.jsx`,
  `SopMedia.jsx`; changed `SopPage.jsx`, `SopLibrary.jsx`, `src/lib/sops.js`, `src/lib/auditLabels.js`.
  Audit `sop_media_upload` (kind + size only, never file names), `sop_content_edit`. Editing/upload = `sops_edit` only.

### Reference: how 3.2 was built (done)

Code: `src/lib/sops.js` (`SOP_SECTIONS`, `SOP_RECHECK_DAYS` = 180, `hasSopTemplate`, `sopSteps`, `sopNeedsRecheck`,
`sopSectionFilled`), `src/pages/workbench/SopPage.jsx` (page view, print in a new window, “Mark as verified today”),
`src/pages/workbench/SopContentEditor.jsx` (content pop-up). `SopLibrary.jsx` opens an SOP via `openSopId`.
“Template set up?” is detected by the `steps` key on the SOP row. Sync-structure copies drop `not null`, so code treats
null steps/teams as empty. Audit labels for all SOP actions added to `auditLabels.js`. Never-verified SOPs show “Needs re-check”.

Plan as approved (defaults: re-check after 180 days; “Who uses it” = team chips + free text):
- Clicking an SOP in the library opens a full **SOP page** (same screen, “← Back to library”) with fixed sections:
  Purpose · Who uses it (team chips AR/Auth/Billing-Posting/Coding/Credentialing + notes) · Before you start ·
  numbered **Steps** (instruction + optional tip + screenshot slot showing “Screenshot coming soon” until 3.3) ·
  What you should see · If it goes wrong · footer Owner / Last verified (date + by) / Status / breadcrumb
  Category › Software › Task with copy button for the software login link.
- Empty sections hidden for regular users, shown as “Not filled in yet” to editors. “Needs re-check” badge after 180 days.
  Print button (clean printout).
- Editors (`sops_edit`): “Edit content” pop-up (plain text; steps add/remove/▲▼) and “Mark as verified today”.
- 3.3 adds uploads (screenshots/videos), PHI banner, richer formatting.
- DB: `supabase/migrations/20261020_sop_template.sql` adds to `rcm.sops`: `purpose`, `audience_teams text[]`,
  `audience_notes`, `prerequisites`, `steps jsonb` ([{text, tip, image}]), `expected_result`, `troubleshooting`,
  `last_verified_at`, `last_verified_by`. Until run, the SOP page says “Template not set up yet”; library unaffected.
- Files: new `src/pages/workbench/SopPage.jsx`, `src/pages/workbench/SopContentEditor.jsx`; changed `src/lib/sops.js`,
  `src/pages/workbench/SopLibrary.jsx`. Audit `sop_content_edit`, `sop_verify` (type + id only). No PHI stored.

### Reference: how 3.1 was built (done)

Code: `src/lib/sops.js` (levels config, `loadSopLibrary`, `buildSopTree` search/filter, counts),
`src/pages/workbench/SopLibrary.jsx` (page), `SopEditors.jsx` (one add/edit pop-up for all four levels, incl. moving
an item to another parent), `sopActions.js` (make inactive/reactivate, ▲▼ reorder, “Add standard categories”).
Added companies' tables start empty after Sync structure → editors get an **Add standard categories** button.
Software portal URLs get `https://` added if missing. Duplicate active names under the same parent are refused.

Plan as approved (defaults: regular users see Published only; categories editable by editors):
- New Workbench page **📚 SOP Library** (`wb_sops`, replaces the placeholder): Category → Software → Task → SOPs; search
  across software/task/SOP titles; category filter.
- Categories seeded: EMR, Clearinghouse, Payments/ERA, Payer portals, Medicare DDE, Other (editable, reorderable).
- SOP in 3.1 = shell only: title, summary, owner, status Draft/Published, updated date. Template = 3.2, editor/uploads = 3.3,
  client-specific/versions/acknowledge = 3.4 (new columns then), seeded software = 3.7.
- Software: optional portal/login URL with copy button. Add/edit/reorder/deactivate in pop-ups; nothing deleted.
- New grantable permission `sops_edit` “Edit SOP Library” (admins + managers). Viewing open to all; non-editors see Published only.
- Audit: `sop_category_add/edit`, `sop_software_add/edit`, `sop_task_add/edit`, `sop_add/edit` (type + id, no free text).
- DB: `supabase/migrations/20261019d_sop_library.sql` → `sop_categories`, `sop_software`, `sop_tasks`, `sops`
  (ids not FKs, select/insert/update grants only). Page says “not set up yet” until it is run.
- Files: new `src/lib/sops.js`, `src/pages/workbench/SopLibrary.jsx`, `src/pages/workbench/SopEditors.jsx`;
  changed `WorkbenchApp.jsx`, `src/lib/access.js`.

### Reference: how 2.5 was built (done) — defaults chosen: cover sheet ON; `{PatientLast}` available, not in the default; “Page X of Y” bottom right + optional prefix

Code: `src/lib/packet.js` (sections, file→PDF, cover sheet, assembly, rotation-aware page stamps, naming) and
`src/pages/workbench/AppealPacket.jsx` (UI + naming-convention pop-up). New grantable permission `packet_settings`
(admins + managers) controls the company convention in kv `packet_naming` (default `{ClaimNo}_{Payer}_{Type}_{Date}`).
Patient name / member ID / claim # typed in are used only to build the PDF in the browser — never saved or logged.
Payer forms that are Word/Excel can't be added directly (must be saved as PDF first) — shown on the button.

Plan as approved:
- New File Tools tool **Appeal Packet**. Sections in default order: Cover letter → Appeal/Recon form → EOB / denial letter →
  Auth approval → Medical records → Other. Each takes PDFs and images (any File Tools format, incl. TIFF); several files
  per section; reorder sections and files; empty sections skipped.
- **Payer form from the Payer Directory:** pick payer → its forms (1.4) → added to the Form section (private signed link).
- **Optional packet cover sheet / index** (generated locally): payer, claim #, DOS, sent by/date, and a contents list with
  page ranges per section; appeals fax/address auto-filled from the payer's Appeals contact.
- **Page numbers** stamped on every page (“Page X of Y”, bottom right; optional prefix e.g. claim #), on/off.
- **File naming convention** with tokens ({Payer} {Client} {ClaimNo} {Type} {Date} …); company default editable by
  people with a new grantable permission `packet_settings` (admins + managers by default); stored in kv `packet_naming`.
- Then the shared **Original / Compress (High/Medium/Low, size limit)** save step.
- Everything in the browser; audit `build_appeal_packet` with counts only (no claim #/names). No DB changes.

### Reference: how 2.4b was built (done)

- `src/lib/ocr.js` starts one Tesseract worker using **bundled** files (Vite `?url`): `tesseract.js/dist/worker.min.js`,
  `tesseract.js-core/tesseract-core-simd-lstm.wasm.js`, `@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz`;
  `workerBlobURL: false`, absolute URLs. **`vite.config.js`** keeps `*.traineddata.gz` un-hashed under `tessdata/`
  (Tesseract fetches `<langPath>/eng.traineddata.gz`); if that ever breaks the app shows “OCR couldn’t start…” (`ocr-setup`).
- `src/lib/pdfExtract.js`: `pageToRows` takes positioned pieces from the text layer or OCR words; OCR runs only on pages
  with an image and no text (300 dpi, max 5000 px); words under 60% confidence mark cells (`low`) → yellow in the preview.
  Cancel via `control { cancelled, onCancel }` terminates the worker.
- Lock file: 14 packages added by script from registry data (tesseract.js 7.0.0 [postinstall], tesseract.js-core 7.0.0,
  @tesseract.js-data/eng 1.0.0, bmp-js, idb-keyval, is-url, node-fetch 2.7.0 + whatwg-url/tr46/webidl-conversions,
  opencollective-postinstall, regenerator-runtime, wasm-feature-detect, zlibjs). Checked: every dependency present.

Plan as approved:
- Turn on the “In this browser with OCR (scanned PDFs)” method in PDF → Excel. Pages with real text still use the text
  layer (fast, exact); only scanned pages are OCR'd: pdf.js renders at ~300 dpi → Tesseract words + boxes → the same
  row/column logic as method A (`pageToRows` refactored to take positioned words).
- Library: `tesseract.js` (Apache-2.0; npm latest 7.0.0) + `tesseract.js-core` (wasm engine) + `@tesseract.js-data/eng`
  (MIT, English data) — all from npm, bundled with the app via Vite `?url` imports, **no CDN at runtime**; first use
  downloads ~6–10 MB once (browser caches it). Lock entries from the registry (tesseract.js has ~9 small deps incl. node-fetch).
- Preview highlights low-confidence cells (yellow) with a count (“N words were hard to read — please check”);
  progress “Reading page 3 of 12 (OCR)…”, **Cancel** button; one OCR worker reused, closed when done.
- English only; printed text only (no handwriting); speed ~3–10 s per page.
- Audit `pdf_to_excel` gains `ocr_pages`. No DB changes. Possible later: “make scanned PDF searchable”.

### Reference: how 2.4 was built (done) — PO: “Go with A, with an option to select B, C, D and more; whatever is selected, proceed with that.”

Code: `src/lib/pdfExtract.js` (methods, browser extraction, service connector, tidy + .xlsx), `src/lib/pdfjs.js` (shared loader,
also used by `pdfCompress.js`), UI `src/pages/workbench/PdfToExcel.jsx`. Service contract + HIPAA notes: `docs/PDF_EXTRACTION_SERVER.md`.
Amounts become numbers only when safe (no leading zeros, ≤12 digits without decimals — claim numbers stay text).
The File Tools privacy banner now mentions the one exception (server methods).

What was built:
- Tool **PDF → Excel** in File Tools with a **method selector**. Same preview + .xlsx download whatever the method.
- **A – In this browser (digital PDFs)**: ready. `src/lib/pdfExtract.js` (pdf.js text positions → lines → column gutters → grid).
- **B Vercel function / C Supabase Edge Function / D Own server**: shown as “Needs setup” until an **admin** enters the
  URL (B, D) or function name (C) + optional access key, and ticks “BAA signed”. Stored in kv `pdf_extract_engines`
  (per company). Then the PDF is POSTed there; expected JSON contract in `docs/PDF_EXTRACTION_SERVER.md`.
- **More:** “In this browser with OCR (scanned PDFs)” listed as coming in 2.4b (disabled).
- Options: pages (all / ranges), one sheet per page or all in one, skip repeated header rows, numbers as numbers.
- Audit: `pdf_to_excel` (pages, rows, method) and `configure_extract_engine` (method, enabled, BAA ticked). No DB changes, no new library.

Options shown (HIPAA: any server that touches patient files needs a signed BAA with that host):
- **A. In the browser (recommended first):** pdf.js reads text positions → rows/columns → preview → .xlsx via existing `xlsx`.
  No server, no BAA, nothing leaves the PC. Works for *digital* PDFs (EOBs/remits/aging/payer reports saved as PDF);
  not for scanned images. Deviates from the roadmap wording “on our own server” — needs PO approval.
- **B. Vercel serverless function** (same repo, `/api`; could use Python pdfplumber/camelot). BAA only on Vercel Enterprise.
- **C. Supabase Edge Function** (Deno/JS only, no Python). BAA needs Supabase Team plan + HIPAA add-on; confirm coverage.
- **D. Own server/container under a BAA** (AWS/Azure/GCP; Python + OCR e.g. ocrmypdf/tesseract). Strongest, but cost + upkeep.
- Scanned PDFs later: in-browser OCR (tesseract.js, Apache-2.0, ~10 MB language data, slow) as 2.4b, or OCR on D.
- Output is .xlsx, so the PDF Original/Compress save step doesn't apply here.
Any new File Tools output must use the shared save step `src/pages/workbench/PdfSaveOptions.jsx` (product owner requirement).

### Reference: how 2.3 was built (done) — PO confirmed: no HEIC; Excel = values + layout (no colours/fonts)

Code: `src/lib/imageToPdf.js`, `src/lib/excelToPdf.js`, UI in `src/pages/workbench/ConvertTools.jsx` (tools added to `FileTools.jsx`).
JPG with EXIF rotation and fax TIFFs with uneven X/Y dpi are drawn upright / unsquashed. Excel wide sheets: “Fit all columns”
shrinks font (min 5 pt); otherwise columns continue on extra pages. Cells too long are cut with “…” and counted in a warning.
Dependency `utif` 3.1.0 (MIT; uses the existing pako 1.0.11).

Plan as approved:
- **Images → PDF** (new File Tools tool): JPG, PNG, WEBP, BMP, GIF (first frame) and **TIFF incl. multi-page fax TIFFs**
  (via the small `utif` library, MIT; needs pako, already installed). One image per page; drag to reorder; rotate 90°;
  page size Fit-to-image / Letter / A4 (auto portrait/landscape), margin None/Small. HEIC (iPhone) not supported —
  message asks to export as JPG (decoder is ~2.7 MB + LGPL). Then the shared save step.
- **Excel / CSV → PDF** (new tool): uses the existing `xlsx` library to read .xlsx/.xls/.csv; pick sheet(s); draws a
  table with pdf-lib — gridlines, header row repeated on each page, column widths from the sheet, auto font size,
  portrait/landscape, “fit all columns on one page width”. Shows cell values as displayed (dates/numbers formatted);
  colours/fonts/charts/images are NOT copied (SheetJS free edition can't read styles). Characters outside the standard
  PDF font (e.g. non-Latin scripts) shown as “?” with a warning. Then the shared save step.
- Files: `src/lib/imageToPdf.js`, `src/lib/excelToPdf.js`; `FileTools.jsx` gets two tools (replaces “Convert to PDF (soon)”);
  `package.json`/lock: `utif`. Audit `images_to_pdf` / `excel_to_pdf` with counts only. Open to all roles. No DB changes.

### Reference: how 2.2 was built (done)

- **Product owner requirement (2026-10-19):** every File Tools result offers **“Keep original size & quality”** or
  **“Compress”** with **quality** levels: **High** = original quality (lossless repack, never larger; true “enhancement”
  isn't possible and filters would alter medical documents — explained), **Medium** ≈150 dpi JPEG 0.75 (portals),
  **Low** ≈110 dpi JPEG 0.6 (smallest readable; floor ~100 dpi). Optional **“Must be under __ MB”** steps down
  High → Medium → Low and says so if it can't fit. Size shown before download; if not smaller, the original is kept with a note.
- Code: `PdfSaveOptions.jsx` (UI, used by Merge and Split) + `src/lib/pdfCompress.js` (engine). Only scanned pages
  (draws an image + under 200 characters of real text) are re-rendered with pdf.js; text pages are copied untouched.
- **Split PDF** (`FileTools.jsx`): by ranges (each comma = a file), every N pages, one file per page; max 200 parts; “Download all”.
- **Dependency:** `pdfjs-dist` 4.10.38 (Apache-2.0, engines node ≥20) + its optional `@napi-rs/canvas` 0.1.65 and 10
  platform packages (server-only, never used in the browser) — lock entries written from registry.npmjs.org on 2026-10-19.
  Ghostscript rejected (AGPL + ~15 MB).
- Audit: `merge_pdf` / `split_pdf` with counts + quality choice only, never file names.

### Reference: how 2.1 was set up (done)

Approved approach (product owner chose “option 1”: a real project dependency):

- **Dependency:** add `"pdf-lib": "^1.17.1"` to `package.json` and these entries to `package-lock.json`
  (versions + integrity hashes read from registry.npmjs.org on 2026-10-19 — no Node on the dev machine):
  - `node_modules/pdf-lib` 1.17.1 — sha512-V/mpyJAoTsN4cnP31vc0wfNA1+p20evqqnap0KLoRUN0Yk/p3wN52DOEsL4oBFcLdb76hlpKPtzJIgo67j/XLw== (MIT)
    deps: pako ^1.0.11, tslib ^1.11.1, @pdf-lib/upng ^1.0.1, @pdf-lib/standard-fonts ^1.0.0
  - `node_modules/@pdf-lib/standard-fonts` 1.0.0 — sha512-hU30BK9IUN/su0Mn9VdlVKsWBS6GyhVfqjwl1FjZN4TxP6cCw0jP2w7V3Hf5uX7M0AZJ16vey9yE0ny7Sa59ZA== (MIT) deps: pako ^1.0.6
  - `node_modules/@pdf-lib/upng` 1.0.1 — sha512-dQK2FUMQtowVP00mtIksrlZhdFXQZPC+taih1q4CvPZ5vqdxR/LKBaFg0oAfzd1GlHZXXSPdQfzQnt+ViGvEIQ== (MIT) deps: pako ^1.0.10
  - `node_modules/pako` 1.0.11 — sha512-4hLB8Py4zZce5s4yd9XzopqwVv/yGNhV1Bl8NTmCq1763HeK2+EwVTv+leGeL13Dnh2wfbqowVPXCIO0z4taYw== ((MIT AND Zlib))
  - `node_modules/pdf-lib/node_modules/tslib` 1.14.1 — sha512-Xni35NKzjgMrwevysHTCArtLDpPvye8zV/0E4EyYn43P7/7qvQwPh9BGkHewbMulVntbigmcT7rdX3BNo9wRJg== (0BSD)
    (nested because the app already has tslib 2.8.1 at the top level — leave that untouched)
- **File Tools page** (Workbench tab `wb_files`, route in `src/pages/workbench/WorkbenchApp.jsx`), first tool **Merge PDFs**:
  add PDFs (drag or pick, page count shown) → every page is a tile “File · p2” → drag to reorder,
  ✕ to delete, “Remove pages…” box (e.g. `2, 5–7`), move whole files up/down → file name (default
  `merged.pdf`) → Download. pdf-lib loaded lazily (only when File Tools opens).
- **Privacy:** banner “Files stay on this computer — nothing is uploaded”. Nothing goes to Supabase or any service.
- Password-protected / damaged PDFs → clear error message.
- **Not in 2.1:** page thumbnails (would need pdf.js — separate small step if wanted), split/compress (2.2).
- **Access:** open to all roles. **Audit:** one `merge_pdf` entry with counts only (files, pages) — never file names (may contain PHI).
- No database changes.

---

## ✅ Completed steps

| Step | What | Commit |
|---|---|---|
| 0.1 | Project audit → `docs/PROJECT_MAP.md` | 752717c |
| 0.2 | Workbench sidebar section + placeholder pages | 43e2535 |
| 0.3 | `users.team` + `users.is_qa` (Team page dropdown, QA flag, filter) | 95c6cd0 |
| 0.4 | Audit Log page, `entity_type/entity_id`, wider logging | 6e01a42 |
| 0.5 | Clients & Payers master lists, per-user access grants | 0fe00c4 |
| 1.1 | Payer Directory tables + `payers_edit` permission | 53a8290 |
| — | (off-roadmap) Every existing page grantable per user, scoped + view-only by default | 4a5dc34 |
| 1.2 | Payer type-ahead search with aliases, Payer Directory page | 1362acc |
| 1.3 | Full payer card with copy buttons and editor pop-ups | ec0dc6f |
| 1.4 | Payer form uploads (private bucket, versions) | 9be8833 |
| 1.5 | Client contract limits on the payer card | 33afba8 |
| 1.6 | Verified dates, “Report wrong info”, change history | baf408f |
| 1.7 | Excel import with skip / review-each-match | 3f2c275 |
| — | Progress handoff file + save-progress rule (CLAUDE.md rule 10) | c472fbf |
| 2.1 | File Tools: Merge PDFs (pdf-lib, in browser, reorder/delete pages) | f7ef920 |
| 2.2 | Split PDF + Original/Compress (High/Medium/Low) save step for all File Tools | 624b562 |
| 2.3 | Images → PDF (incl. multi-page TIFF) and Excel / CSV → PDF | f72b66e |
| 2.4 | PDF → Excel: in-browser extraction + method selector (B/C/D need admin setup + BAA) | cfb5f06 |
| 2.4b | OCR for scanned PDFs in the browser (Tesseract, bundled, yellow doubt highlights, Cancel) | 5b5c901 |
| 2.4 fix | PDF → Excel proper format: adaptive Structured table / Records / As on page, name split, sort / filter / rename, formatted Excel | (this commit) |
| 2.5 | Appeal Packet builder: sections, payer forms, cover sheet, page numbers, naming convention | b8abcef |
| 3.1 | SOP Library structure: Category → Software → Task → SOP, `sops_edit` | d8b2e16 |
| 3.2 | SOP page template: sections, numbered steps, edit content, verify, re-check badge, print | 0586f95 |
| 3.3 | SOP full-page editor, formatting, screenshots (paste, crop, black-out), short videos | b99691e |
| 3.4 | SOP versions (publish, effective dates, archive), client SOPs + copy, Acknowledge, read tracking | c7bb125 |
| 3.5 | Training page: learning paths by day, assign with due dates, my training, team progress, trainer confirm | 7d88686 |
| 3.6 | SOP quizzes: editor, take quiz with scores, tracking column, “Must pass the quiz” in learning paths | 67c73e9 |
| 3.7 | “Add standard software” (15 standard entries incl. Medicare DDE / MAC portals), no DB change | 98f21ea |
| 4.1 | Denial Navigator: denial library, code / ERA-line search, X12 import, starter codes, `denials_edit` | b583097 |
| 4.2 | Denial “What to do”: client → payer (+ Payer Directory info) → common steps, inline editing | bf44eb5 |
| 4.3 | Denial “Manage steps”: coverage + gaps, copy to client, Excel import / export, review queue, inactive (no DB change) | c58c595 |
| 4.4 | Deadline helper: due dates from payer / client limits, Medicare quick-fill, copy summary (no DB change) | c748f2c |
| 5.1 | Appeal Builder form: denial types + key facts, placeholders, side panel, in-memory only (no DB change) | 6b7e428 |
| 5.2 | Appeal letter templates: best-match letter filled locally, edit / copy / print, Templates tab, 8 starters | 83baf5c |
| 5.3 | AI wording for appeal letters: placeholders-only request, PHI block + confirm, answer checks, show changes (no DB change) | 974fc62 |
| 5.4 | Appeal PDF: fax cover (no PHI), cover letter, pre-filled payer form + field maps, deadline check, save step | 7ab604b |
| 5.5 | “Add to Appeal Packet”: letter + form + details handed to File Tools → Appeal Packet in memory (no DB change) | 3d52a5b |
| 6.1 | AR Tools + Claim Note Generator: dropdown notes in client formats, Note formats tab, 8 standard formats | 90ccc7d |
| 6.2 | AR Tools calculators: filing / appeal deadlines, NOA + PDGM + LUPA, NOE + hospice periods, expected payment (no DB change) | d016802 |
| 6.3 | Code lookup: CARC/RARC, revenue (starter + import), HIPPS decoder, ICD-10 (CMS file import), `ref_codes_edit` | c7ed1b5 |
| 6.4 | Smart Worklist: upload (patient columns dropped), priority bands, assign / auto-split, My worklist, Daily Report suggestion, 90-day clear | e2d9a0c |
| 6.5 | Follow-up tickler: Follow-ups tab (by date / payer), reminders, snooze, sign-in pop-up, sidebar count, browser notifications | d97fea6 |
| 6.6 | Portal launchpad: per-client software / payer portal / other links, ⭐ favourites, How-to SOPs, link checks, `portals_edit` | 10eb284 |
| 7.1 | QA Audits: scorecards + error categories linked to SOPs, audits, sampling from the Smart Worklist, acknowledge / dispute, results | f61896a |
| 7.2 | Error library “Mistakes & fixes”: search / filters, suggest → publish, starters, known mistake on QA fails, 📖 How to fix, seen-in-QA counts | 9c7a3c6 |
| 7.3 | Client Queries: log with Q-refs, chase every 3 working days (copy message), answer / close / escalate / reassign, history, aging per client + owner, Excel | 06b8177 |
| 7.4 | Handover & Escalations: per-person shift handover + carry-over items, team inbox with read tracking, escalation tracker (severity targets, history), overview + Excel | 10ce91c |
| 7.5 | Medicare Trackers: ADR tracker (+ ask client / escalate), overpayments & credit balances (60-day refund, quarter view), RTP / suspense monitor (FISS upload, patient columns dropped, auto-clear), overview + Excel | 3c9c8a4 |
| 8.1 | Payer Updates: bulletin PDF upload with patient-word scan + confirmation, AI extraction (Claude Opus 5.5, structured output), review / edit rows, private PDF storage, recent updates feed | 8d7c08e |
| 8.2 | Payer Updates feed: For my team (✓ Got it, read counts, sidebar count), All updates search + effective filters + Excel, edit / retire changes | 548b8d9 |
| 8.3 | Directory suggestions: AI reads a bulletin for contacts / payer IDs / base limits / notes with evidence, compared with the directory, reviewed + approved by payers_edit (written + verified, payer card history), payer card notice | e094416 |
| 9.1 | Ask Helix: AI assistant with browser-run lookups (payers, published SOPs, denial steps, payer updates), PHI-free de-identification, source links, memory-only chat (no DB change) | 544c6a6 |
| 9.2 | Auth assistant: payer card 🔐 Authorization rules, Ask Helix 🔐 Auth checklist (sourced, structured), claim note copy, “Auth decision due” follow-up, `get_auth_rules` lookup | c822a08 |
| 9.3 | Credentialing: Due soon (CAQH 120 days, revalidations, expirables, stuck enrollments), providers + status checklist, provider × payer enrollment grid + Excel, AI enrollment checklist, `credentialing_edit` | de7a023 |
| 10.1 | Global search (Ctrl+K / 🔍): pages, payers, clients, SOPs, denial codes, payer updates, client queries, escalations, credentialing providers, “Ask Helix: …”; record hand-off to the pages (no DB change) | 1a17e26 |
| 10.2 | Reports: denial trends (payer / client / week / code + outcomes, table views, Excel), weekly client report (claims, denials, queries, escalations, Medicare, payer changes; email text, print, Excel, AI summary from numbers), optional worklist denial code | 574176f |
| 10.3 | Notice Board: notices by category / team / client, pinned, show from-until, must-read with read tracking, SOP / payer / payer-update links, sidebar count, global search group (Announcements unchanged) | 52b0b22 |
| Extra | Floating 🤖 Ask button + panel (shared memory-only conversation), Ask Helix: Helix data first then labelled general guidance, 📍 “Where to do it” buttons (`list_helix_tools` / `show_where_to_do_it`), no DB change | 14b42d1 |
| Extra | Calm navigation: Workbench split into 4 foldable groups, all sections foldable, ⭐ pins (6), « icons-only, ☰ phone drawer, thinner banners (no DB change) | 3520d8c |
| Extra | Calm navigation follow-up: bigger sidebar (256px, 14.5px names), one row per group with hover / click fly-out menus, group icons, icons-only uses the same fly-outs (no DB change) | 5141e86 |
| Extra | 📈 Team Dashboard: productivity, quality, attendance (Keka) and calls for the team or one person, day / week / months; look of the PO's sample kit rebuilt with own CSS / SVG; drill-down pop-ups with Excel; Keka page relabelled “Attendance (Keka)” (no DB change) | b604d5a |
| Extra | 👑 Owner Console 2.0: Overview / Companies (Manage: plan, seats, pages on-off, pause, sign everyone out, banner, users + reset password + 🔑 sign in as, activity) / Broadcasts / Owners & security (owner accounts + log) / Platform; AI switch; deactivated users blocked at login (migration 34) | (this commit) |

---

## ✅ Supabase migrations (1–34 run 2026-10-29, 35 run 2026-10-31)

The product owner ran 1–33 in **Supabase → SQL Editor**, in this order, on 2026-10-29, then clicked **↻ Sync structure**
in the Owner Console. New migrations go at the end of this list, marked “not run yet” until the PO runs them:

1. `supabase/migrations/20261018_add_user_team.sql`
2. `supabase/migrations/20261018b_audit_log.sql`
3. `supabase/migrations/20261018c_clients_payers.sql`
4. `supabase/migrations/20261019_payer_directory.sql`
5. `supabase/migrations/20261019b_payer_forms_storage.sql`
6. `supabase/migrations/20261019c_payer_reports.sql` — ⚠ was skipped on 2026-10-29; replaced by migration 42
7. `supabase/migrations/20261019d_sop_library.sql` (SOP Library, step 3.1)
8. `supabase/migrations/20261020_sop_template.sql` (SOP page template, step 3.2)
9. `supabase/migrations/20261020b_sop_media.sql` (SOP screenshots/videos bucket + `sop_media`, step 3.3)
10. `supabase/migrations/20261021_sop_versions.sql` (SOP versions, client SOPs, acknowledgements, step 3.4)
11. `supabase/migrations/20261021b_learning_paths.sql` (learning paths, assignments, progress, step 3.5)
12. `supabase/migrations/20261021c_sop_quizzes.sql` (SOP quizzes, attempts, `needs_quiz` on path items, step 3.6)
13. `supabase/migrations/20261021d_denial_codes.sql` (Denial library codes, step 4.1)
14. `supabase/migrations/20261021e_denial_steps.sql` (Denial Navigator layered steps, step 4.2)
15. `supabase/migrations/20261021f_appeal_templates.sql` (appeal letter templates, step 5.2)
16. `supabase/migrations/20261021g_payer_form_fields.sql` (field maps for fillable payer forms, step 5.4)
17. `supabase/migrations/20261021h_note_formats.sql` (claim note formats per client, step 6.1)
18. `supabase/migrations/20261021i_ref_codes.sql` (revenue / HIPPS / ICD-10 code lists, step 6.3)
19. `supabase/migrations/20261021j_worklists.sql` (Smart Worklist: worklists + minimum-field claim items, step 6.4)
20. `supabase/migrations/20261021k_followups.sql` (follow-up reminders, step 6.5)
21. `supabase/migrations/20261021l_client_portals.sql` (portal launchpad links per client, step 6.6)
22. `supabase/migrations/20261021m_qa_audits.sql` (QA scorecards, error categories, audits, step 7.1)
23. `supabase/migrations/20261021n_error_library.sql` (error library “Mistakes & fixes”, step 7.2)
24. `supabase/migrations/20261021o_client_queries.sql` (client query log + history, step 7.3)
25. `supabase/migrations/20261021p_handover_escalations.sql` (shift handovers, carry-over items, reads, escalations + history, step 7.4)
26. `supabase/migrations/20261021q_medicare_trackers.sql` (ADRs, overpayments / credit balances, RTP / suspense items + uploads, history, step 7.5)
27. `supabase/migrations/20261021r_payer_updates.sql` (payer bulletins + extracted changes, private `payer-bulletins` bucket, step 8.1)
28. `supabase/migrations/20261021s_payer_update_reads.sql` (who read each payer change, step 8.2)
29. `supabase/migrations/20261021t_payer_suggestions.sql` (suggested Payer Directory changes from bulletins, step 8.3)
30. `supabase/migrations/20261021u_payer_auth_rules.sql` (authorization rules per payer + service, step 9.2)
31. `supabase/migrations/20261021v_credentialing.sql` (credentialing providers, payer enrollments, expiring items, step 9.3)
32. `supabase/migrations/20261021w_worklist_denial_code.sql` (optional denial code on worklist claims, step 10.2)
33. `supabase/migrations/20261021x_notice_board.sql` (notice board notices + reads, step 10.3)
34. `supabase/migrations/20261029_owner_console.sql` (Owner Console 2.0: company plan / seats / pages / pause / banner,
    owner-only notes + log, broadcasts, owner RPCs; `_home_tables` skips `helix_*`) — run + synced 2026-10-29
35. `supabase/migrations/20261031_worklist_auto_clear.sql` (pg_cron + `rcm.clear_old_worklists()`: nightly 90-day clearing of
    Smart Worklist claim # / DOS for home + every company, audit-logged) — run 2026-10-31 (no Sync structure needed); verified same day: job present, test worklist cleared + audit entry "Helix Hub (automatic)"
36. `supabase/migrations/20261101_password_hashing.sql` (security stage 1: bcrypt passwords for users in every company +
    owners, scrambling trigger, `rcm.user_login`, owner 12-hour session keys, blanks old reset temp passwords, strips patient
    columns from saved Work Allocation lists) — run 2026-10-31 by Claude in the SQL Editor (PO request); verified same day: 22/22 home,
    2/2 Test Co and 1/1 owner passwords scrambled, trigger on all three, 0 saved temp passwords, 0 patient columns in alloc lists;
    rolled-back test: new password scrambled, right password signs in (no password returned), wrong one refused, owner key works,
    owner password change with key only refused.
37. `supabase/migrations/20261102_user_sessions.sql` (security stage 2: locked `helix_user_passwords` / `helix_user_sessions` /
    `helix_login_attempts`, hashes moved out of users.password, session keys, lockout, session_check, current_session,
    owner_open_session) — run 2026-10-31 by Claude (PO "Go"); verified same day (see Current step).
38. `supabase/migrations/20261103_row_rules.sql` (security stage 3: RLS on every table via `rcm._allowed(prefix)`, switch
    `helix_rls_settings`, users guard, audit_log add-only, request_password_reset, `protect_all_tables()`) — run 2026-10-31 by
    Claude. Switch: Test Co ON and 3Gen ON (both 2026-10-31). **Every future migration that adds a table must end
    with `select rcm.protect_all_tables();`**
39. `supabase/migrations/20261104_ai_key_server.sql` (security stage 4: locked `helix_ai_keys` / `helix_ai_usage`, ai_key_status,
    set_ai_key, clear_ai_key, ai_key_for_session + ai_log_usage for the `helix-ai` Edge Function) — run 2026-11-01 by Claude.
    Edge Function source: `supabase/functions/helix-ai/index.ts` — redeploy from Supabase → Edge Functions → helix-ai → Code.
40. `supabase/migrations/20261105_storage_rules.sql` (security stage 5: `rcm._storage_prefix`, the 8 open storage policies replaced
    by read + upload rules per bucket via `rcm._allowed`, `feed-media` private) — run 2026-11-01 by Claude.
41. `supabase/migrations/20261106_demo_data.sql` (owner_demo_load / owner_demo_remove / owner_demo_status; fake tagged demo data
    for added companies only) — run 2026-11-01 by Claude (load function updated the same day: today's reports + rounding fix).
42. `supabase/migrations/20261107_payer_reports_restore.sql` (replaces skipped migration 6: `payer_reports` + company copies +
    `protect_all_tables()`) — run 2026-11-01 by Claude. Migration 6 (`20261019c_payer_reports.sql`) was never run — don't run it.
43. `supabase/migrations/20261108_role_rules.sql` (stage 6 phase 1: `role_rules` switch, `_me` / `_my_emp` / `_may`, change rules
    for logs, company setup, reference libraries, rcm_store) — run 2026-11-01 by Claude. Switch: Test Co ON, 3Gen ON (2026-11-01).
44. `supabase/migrations/20261109_payer_source_verified.sql` (payers.source / source_links / verified_at / verified_by /
    verification_note, home + companies) — run 2026-11-04 by Claude.
45. `supabase/migrations/20261110_owner_two_step.sql` (owner 2-step TOTP, recovery codes, lockout, sign-in log with IP;
    `_is_owner` session keys only) — run 2026-11-09 by Claude.
46. `supabase/migrations/20261111_owner_people.sql` (`owner_set_user_role`: owner changes a role → sessions ended, company Audit
    Log + owner log) — run 2026-11-09 by Claude (re-run the same day with the FOUND fix).
47. `supabase/migrations/20261112_master_copy.sql` (hidden Master copy workspace co_master__ + companies.is_master; master_id /
    master_pushed_at on 17 tables; owner_master_status / owner_master_seed) — run 2026-11-09 by Claude.
48. `supabase/migrations/20261113_master_push.sql` (master_hash on 17 tables, helix_master_pushes, preview / push / history
    functions) — run 2026-11-09 by Claude.
49. `supabase/migrations/20261114_master_files.sql` (payer forms + SOP media in the push, paths to the company folder,
    owner_master_files) — run 2026-11-09 by Claude.
50. `supabase/migrations/20261115_admin_only.sql` (admin-only Settings / Team / Clients / Audit for managers: _may, users guard,
    AI key, rcm_store change rules) — run 2026-11-09 by Claude.
51. `supabase/migrations/20261116_master_library.sql` (companies read the master library + co_master/ files; helix_master_changes
    history + one owner-log line per save; owner_master_history) — run 2026-11-10 by Claude.
52. `supabase/migrations/20261117_copy_to_master.sql` (owner-only Copy to Master: preview + copy of payer / code / SOP from the home
    company) — run 2026-11-10 by Claude (_lib_copy re-run the same day with the alias fix). Last-resort unlock if an owner loses phone + codes and there is no
    second owner: delete that owner's rows in `helix_owner_2fa` / `helix_owner_recovery` / `helix_owner_attempts` in the SQL Editor.
53. `supabase/migrations/20261118_smart_import.sql` (Smart Import templates and file stamps) — run 2026-11-10.
54. `supabase/migrations/20261119_company_data.sql` (owner Save to Master from any company) — run 2026-11-11.
55. `supabase/migrations/20261120_icd10cm.sql` (ICD-10-CM list) — run 2026-11-11.
56. `supabase/migrations/20261121_coding_results.sql` (Coding Assistant saved lists) — run 2026-11-11.
57. `supabase/migrations/20261122_home_table_grants.sql` (grants on home tables) — run 2026-11-11.
58. `supabase/migrations/20261123_ai_config.sql` (AI settings and usage) — run 2026-11-12.
59. `supabase/migrations/20261124_ai_owner_check.sql` (owner check for the `ai` function) — run 2026-11-12.
60. `supabase/migrations/20261228_era_remits.sql` (remits, 11.1) — run 2026-12-28.
61. `supabase/migrations/20261229_appeals.sql` (Appeal Tracker, 11.2) — run 2026-12-28.
62. `supabase/migrations/20261230_client_handovers.sql` (Client Handover, 11.3) — run 2026-12-29.
63. `supabase/migrations/20261231_client_handover_rules.sql` (handover rules) — run 2026-12-30.
64. `supabase/migrations/20270101_payer_rates.sql` (Contract Rates, 11.4) — run 2026-12-30.
65. `supabase/migrations/20270102_era_rate_checks.sql` (underpayment results, 11.4) — run 2026-12-30.
66. `supabase/migrations/20270103_authorizations.sql` (Authorization Tracker, 11.6) — run 2026-12-30.
67. `supabase/migrations/20270104_nightly_wipe.sql` (nightly 90-day wipe for every module) — run 2026-12-30.

The app hides/disables a feature until its migration has been run, so code can deploy first.

---

## 📌 Decisions (don't re-ask)

- **Hidden until finished (2026-10-30):** Attendance (Keka), Work Alloc + Alloc Monitor + My Allocation, Smart Worklist and
  Ask Helix are switched off in 3Gen and Test Co (Owner Console → Manage → Pages). Home company switches live in `rcm_store`
  key `home_features`. Payer Updates stays visible (works without AI except “Extract with AI” / Directory suggestions).
  Work Allocation stores patient data in rcm_store – must be secured before go-live.

- **Roles:** `users.role` stays the permission level (employee / supervisor / manager / admin). Functional team is `users.team`; QA is `users.is_qa`.
- **Access model (applies to every module):** each feature has role defaults, and an admin can grant it to any user on the Team page (“Extra access”). Registry: `src/lib/access.js` (`FEATURES`, `TAB_FEATURES`); grants in `users.access_grants`; sidebar via `withGrantedTabs` in `App.jsx`. Only admins can grant.
- **Granted pages for employees:** data limited to their own sub-processes (ALL = everyone); view-only unless an admin ticks actions in their Permissions. Team management, Settings, Work Allocation, Alloc Monitor, Feed Monitor are company-wide (warned in the UI).
- **Audit Log:** admins always; others only if granted.
- **Clients & Payers editing:** admins + managers by default, grantable.
- **Payer Directory:** viewing open to everyone; editing = `payers_edit` (admins + managers, grantable).
- **Payer accuracy:** verified per entry (not per field); 90-day re-check; reports resolved, never deleted.
- **Excel import duplicates:** user chooses per import — skip, or review each match side by side (keep / replace). Blank cells never erase.
- **PDF library:** pdf-lib as a real dependency (option 1), not a CDN. pdf.js (pdfjs-dist) added the same way for compression.
- **File Tools save step:** every output offers Original or Compress; levels are QUALITY (High = original quality, Medium = portal-friendly, Low = smallest readable) with an optional size limit.
- **PDF → Excel methods:** in-browser always available; Vercel / Supabase / own-server methods appear in a selector and only an admin can switch one on, with a “BAA signed” confirmation (audited). Config in kv `pdf_extract_engines` per company.
- **PDF → Excel layouts (2026-10-30):** detection adapts to each file (positions + value kinds; heading words only break ties); Split names ON by default; header / rename / remove / sort apply to the whole file; the filter narrows preview and download; “As on page” = the original output, unchanged.
- **Appeal Packet:** cover sheet on by default; page numbers “Page X of Y” bottom right (optional prefix); company file-name convention set by `packet_settings` holders; `{PatientLast}` allowed but not default.
- **SOP Library:** viewing open to all (Published only); `sops_edit` (admins + managers, grantable) edits and sees Drafts. Categories are editable.
- **SOP page:** fixed template sections; SOPs need re-checking every 180 days (“Mark as verified today” by editors); “Who uses it” = team chips + free text.
- **SOP media:** up to 3 screenshots + 1 short video per step, optional walkthrough video; videos MP4/WEBM ≤ 25 MB / 3 min; every upload needs the no-PHI tick; screenshots can be cropped/blacked out in the browser; removing media only unlinks it.
- **SOP versions:** readers see only published versions (current = newest in effect); editors work on the working copy and publish with a change note + effective date; acknowledgement per version for the ticked teams (all if none); tracking via `sops_tracking` (admin/manager/supervisor); every user can see every client's SOPs (no user↔client link yet).
- **Training:** paths per team with Day 1…N; due dates skip weekends; SOP items complete on acknowledgement; people tick tasks/links unless “Trainer must confirm”; `training_manage` (admin/manager) builds/assigns, `training_track` (admin/manager/supervisor) sees progress + confirms; no auto-assign on user creation.
- **Quizzes:** one per SOP; multiple choice / True-False; 80% default pass mark; unlimited retakes; right answers shown only after passing; shuffled answers; quiz in a learning path = “Must pass the quiz” tick on SOP items (not a separate item kind); scoring in the browser (fine for internal checks, not formal certification).
- **Denial library:** full X12 CARC/RARC lists are not bundled — the company imports them from x12.org; imports never change our plain-English reasons; starter codes (our wording) must be verified; `denials_edit` (admin/manager) edits; pasted ERA lines are never saved.
- **Appeal Builder PHI:** the appeal form is never saved (DB, logs or browser storage) — memory only, wiped on refresh / sign-out / Clear; all dates, IDs, claim and auth numbers are identifiers and only ever leave the computer as placeholders.
- **AI wording:** Claude Opus 5.5 (medium effort, refusal fallback on), browser call with the Settings key; only the placeholder template + non-identifying facts are sent, PHI-like free text blocks sending, user confirms each time; open to everyone (no per-person switch-off).
- **Claim notes:** built in the browser, never saved / logged (last 5 in memory); formats per client + action with `[ … ]` optional parts; no patient-name placeholder; `note_formats` (admin/manager) manages formats.
- **Smart Worklist PHI (PO 2026-10-20):** no BAA with Supabase → worklists store minimum claim fields only (no patient name / DOB / member ID / MRN / address); claim # and DOS wiped on close or 90 days after upload; counts flow to the Daily Report only when the user confirms; Work Allocation stays as is.
- **Portal launchpad:** login pages only — never user names / passwords / PINs (notes and links mentioning them are refused); opening a portal is not logged; ⭐ favourites per browser; links re-checked every 180 days; `portals_edit` (admin/manager) sets each client up; “All clients” links show everywhere.
- **QA Audits:** separate from the Daily Report quality % and Quality Monitor (not linked — PO default 2026-10-21); auditors = QA flag + `qa_audit` (supervisors only their team / supervisees; admins, managers, QA everyone; nobody audits themselves); results are a copy of the checkpoints at audit time; critical fail = 0; overturned fails count as passes; comments checked with `phiIssues`; claim # wiped 90 days after closing; Excel has no claim numbers.
- **Error library:** a tab on QA Audits (everyone); anyone suggests, `mistakes_edit` (admin/manager) or the QA flag edits / publishes; general know-how only — all text checked with `phiIssues`, never tied to a claim; QA link stored as `mistake_id` inside `qa_audits.results`; 180-day re-check; “Seen in QA” = failed, not overturned, last 90 days.
- **Client Queries:** own sidebar page `wb_queries`; everyone sees all queries and changes their own (owner / creator), `queries_manage` (admin/manager/supervisor) changes anyone’s and reassigns; texts checked with `phiIssues` (dates blocked too); chase due = 3 working days since asked / last chased; claim # wiped 90 days after closing; Excel without claim #.
- **Handover & Escalations:** own sidebar page `wb_handover`; one handover per person per shift date (editable until the end of the next day); “For my team” = `scopePeople` (same team; supervisors + supervisees; admins / managers / QA everyone) for the last 2 shift dates; escalations visible to raiser / assignee, `escalations_manage` (admin/manager/supervisor) sees all + overview; targets Critical same day / High +1 / others +3 working days; escalated client queries shown read-only; all text via `phiIssues`; claim # wiped 90 days after done / closed.
- **Medicare Trackers:** own sidebar page `wb_medicare`; one config per tracker (`TRACKERS` in `medicareTrackers.js`) drives a shared editor + list; defaults ADR due = letter + 45, refund due = identified + 60, CMS-838 = quarter end + 30 (all labelled “check current rules”); RTP upload snapshot per client, claims missing from the new file → “Cleared from FISS”; `medicare_manage` (admin/manager/supervisor) uploads / assigns / changes all; claim # / DCN wiped 90 days after closed.
- **Payer Updates AI:** the whole bulletin PDF goes to Claude as a base64 document block (browser `fetch`, Settings key, `claude-opus-5-5`, effort medium, `fallbacks: "default"`, json_schema output); no Anthropic SDK dependency (package-lock can’t be regenerated without Node); uploader must tick “no patient information” every time, plus a second tick when the local pdf.js scan finds patient words; AI rows are suggestions — reviewed before saving; usage logged (pages, rows, ok) never the text; `payer_updates_edit` (admin/manager) uploads.
- **Payer Updates notices:** in-app only (no email / SMS); “new” = added in the last 30 days, for my team or changes listing no team (no team on the user → all); sidebar “Payer Updates (N)” from `PayerUpdatesBadge` (15 min + `helix:payer-updates-changed`); read counts per team for admins / managers / supervisors; changes retired, never deleted.
- **Directory suggestions:** approval = `payers_edit` (no new permission); AI suggestions run automatically after an AI-extracted bulletin is saved and on “💡 Suggest directory changes”; base rows only (no plan-specific rows, no client contract limits); compared again at approval time (add vs update, identical skipped); approved rows verified today and logged as `add_payer_info` / `edit_payer_info` with `payer_id` (shows in the payer card 🕘 History); rejected kept.
- **Ask Helix:** PHI-free always on — patient words block sending; dates / long numbers / ID-like codes / phones / emails → placeholders with a “what will be sent” preview (CARC / RARC kept); only the cleaned question + reference data go to Claude; tools run in the browser (manual loop, `strict`, max 8 lookups); history append-only and capped at 10 questions per conversation (thinking blocks passed back unchanged); memory only; audit `assistant_ask` counts only; open to everyone, no new permission.
- **Auth assistant:** rules per payer + service (+ optional plan), no client-specific rules, maintained by `payers_edit` in the payer card (90-day re-check like the directory); checklist request = selections only (no patient fields / dates); “unknown” + missing list when no rule; follow-up = today + decision working days (3 when unknown) as a 6.5 reminder `auth_decision`.
- **Credentialing:** everyone views; `credentialing_edit` (admin/manager, grant to the Credentialing team) edits; no SSN / DOB / home address fields; CAQH due = last attestation + 120 days; warnings 90 / 60 / 30; enrollment stuck = submitted / in process with no follow-up for 30 days; Medicare revalidation suggestion = approval + 5 years (button only, the MAC notice wins); AI checklist sends only payer + provider type + request.
- **Global search:** in the browser only (not sent, not logged); claims / worklist / follow-up items are never indexed; client queries indexed without claim numbers; index loaded once per session per person (↻ refresh); recent picks (5) in localStorage `hh_search_recent`; records open through `navigate.js` (`setRecord` / `peekRecord` / `clearRecord`) and App remounts the page (`pageVisit` key) so it works even on the same page.
- **Reports:** `reports_view` (admin/manager/supervisor); denial trends = worklist claims with a denial date, “paid after denial” = status now Paid; denial code is an optional upload column (worklist upload retries without it until migration 32 is run); weekly = Mon–Sun; exports / email / AI summary carry counts and names only, never claim numbers; charts use the existing `BarChart` (single series, value mode) with a table view each.
- **Notice Board:** beside the existing Announcements (not changed); `board_post` (admin/manager/supervisor) posts — supervisors to their own team, everyone needs admin / manager or Post Announcements; no team = everyone; badge = live must-read notices for my team not yet read (15 min + `helix:board-changed`); text checked with `phiIssues`; archive instead of delete; expired / scheduled / archived notices show under Archive.
- **Page crashes (fix 2026-10-21, after “Client Queries makes Helix Hub go black”):** `src/components/shared/PageErrorBoundary.jsx` wraps the page area in `App.jsx` — a crash shows an error card with the message + Reload (sidebar keeps working; resets on page change); a stale code file after a new deploy reloads once automatically (max once a minute). Root cause of the Client Queries report not yet confirmed — ask for the error text shown on the card.
- **Nothing is ever deleted** — rows are made inactive; files/versions are kept.
- **Supabase migrations:** 1–33 were run on 2026-10-29. Any new migration is added to the list and the PO runs it (then Sync structure). Every feature must still show “not set up yet” until its migration is run.

---

## 🛠 How work is done

- One roadmap step at a time: plan → product owner says “go” → build → tick `docs/HELIX_ROADMAP.md` → commit + push to `main`.
- Save points: approved plan is written here and pushed **before** building; long builds push checkpoints to the `wip` branch (never live); finished step goes to `main` and this file is updated.
- Node 22 / npm 10 are installed on the dev machine (since 2026-10-29) — run `npm run lint` and `npm run build` before finishing. The project has older lint errors in files nobody changed; only new problems in touched files must be fixed. If the build says a package is missing, run `npm ci` (installs exactly the lock file).
- Always `git fetch` first — GitHub is sometimes ahead.
- **Commit messages:** Windows PowerShell 5 breaks double quotes passed to git, so write the message to a file and use
  `git commit -F <file>`; and only reset/push `wip` after confirming the `main` commit succeeded.
- New tables/columns: new file in `supabase/migrations/`, additive only, then the product owner runs it and clicks **Sync structure**.
