# NEXTECH SMS Frontend — Engineering Progress

**Updated:** 26 December 2026  
**Working branch:** `dev` only. `main` is untouched.  
**Active frontend:** React application in `react-app/`; do not modify the legacy vanilla application unless explicitly required.

## Phase status

| Phase | Scope | Status | Evidence / qualification |
|---|---|---|---|
| 0 | Result-sheet foundation and fixed layouts | Complete | Owner accepted the fixed-layout baseline. |
| 1 | Template gallery and per-section selection | Complete | Four sample designs and per-section selection are implemented in the React workspace. |
| 2 | Result-sheet templates and PDF layouts | Complete with owner-reported live checks | Owner reported result generation working; repeat all-template regression in checklist item 9. |
| 3 | Student passport photos | Implemented; final regression pending | Re-test role/class access and generated-sheet integration. |
| 4 | Staff/admin/parent profile pictures | Implemented; entitlement checks tested in backend | Staff/admin/parent write routes require Tier 3; parent photo viewing remains available. |
| 5 | QR publish and verification | Implemented; owner-reported manual verification | Re-test publish and verification in final regression. |
| 6 | Final security audit, regression and cleanup | **In progress** | Cross-repository checklist is tracked in backend `PROGRESS.md`. |

## Current frontend branch

- `dev` head at reconciliation start: `8bbf9e1d247694ad4f78b76f39e8621650fb4a5a`.
- Official NEXTECH SVG brand assets are in `react-app/public/brand/`; pre-login uses NEXTECH branding and authenticated areas use school branding.
- Render React testing service is `https://nextech-testing-react.onrender.com`; confirm configured branch, publish directory, rewrite and live deploy for each relevant commit before claiming deployment.
- The root README and any old deployment notes may describe `main` as the testing branch; checklist item 8 reconciles those statements.

## Launch-readiness work

Items 1–4 are complete. Item 5 is blocked pending owner-run HMAC fingerprints because Render/Cloudflare APIs expose secret names but not values. Item 6 is complete: the three approved legacy Render services remain suspended; `smartschool-api`, `ibno-abbas-backend-testing` and the React testing service remain active. Item 7 audit: backend reports zero vulnerabilities; React frontend reports 8 findings (2 critical, 4 high, 2 moderate), with no safe patch/minor fixes. Item 8 README now identifies `dev`; the Render `/*` → `/index.html` Rewrite remains a dashboard action. Item 9 automated backend/frontend regression passed, including login/phone/platform/password-reset integration and all four sample PDF designs; live school-data, QR/photo/email and Android checks remain owner-only. Item 10 final report is in backend `docs/PHASE6_LAUNCH_READINESS_REPORT.md`. Backend report/progress commit `2dd4cd4ea5b14b39070970081b74ac538809e043`. The ordered checklist and exact evidence remain in the backend repository's `PROGRESS.md`.

## Rules

- Work only on `dev`; never touch `main`.
- Only improve the React workspace under `react-app/`; leave the old vanilla application untouched.
- Preserve existing tests and assertions. No new dependencies or paid services without owner approval.
- Do not claim live browser verification from a successful build or deployment alone.
- Keep the four report templates and their existing PDF data contract intact.

## 2026-12-30 — QR verification and photo privacy

### Phase 0 — QR verification lifecycle
- Rechecked the current dev backend source and the connected Neon schema/functions.
- Confirmed the revoked_at field, lookup function and report-data-change revocation triggers exist.
- Report generation inserts a new token without invalidating earlier tokens.
- Revoked tokens are returned as Outdated; unknown tokens are returned as Invalid.
- No new table or migration was created for this check.

### Phase 1 — Photo privacy implementation
- Profile photo write routes are self-service only. The old admin POST/DELETE /profile-photos/:role/:id routes were removed.
- Student photo writes are restricted to school administrators. Teachers retain assigned-class photo viewing only; their write requests are denied.
- Parent Portal student listing and photo routes return only approved linked children in the selected school.
- Parent student-photo upload is add-only and requires the existing Tier 3 feature entitlement and an active subscription.
- The database update is conditional (photo_path IS NULL). A losing upload is deleted from private storage; cleanup failure is surfaced rather than hidden.
- JPEG validation and the existing private storage adapters are retained. No public photo URLs are introduced.
- Add/change/removal actions use the existing activity_logs table. No new audit table was added.
- Existing photos were not deleted.
- The React student-photo panel is read-only for teachers. The Parent Portal displays Add photo only for eligible linked children and displays “Contact the school to change this photo.” once a photo exists.
- Admin/teacher profile records no longer expose controls to edit another person's profile photo. Each user retains their own profile-photo controls.

### Phase 1 — verification and deployment
- Backend CI: **passed** on fbddbb20c6cbe60d09dccf614a038d8c646573de.
- Cloudflare dev deployment: **passed** on fbddbb20c6cbe60d09dccf614a038d8c646573de.
- Frontend CI: **passed** on 7165e13b97b10ca867301918c71a636744e93e26.
- Render React preview static-site deployment: **passed/live** on 7165e13b97b10ca867301918c71a636744e93e26.
- The old Render backend test service is still suspended and points to a non-dev branch. It was not resumed or repointed. Cloudflare remains the deployed API runtime.
- Photo authorization, route-contract, parent-link/Tier 3, JPEG and two-parent race/cleanup tests were added and passed in Backend CI.

### Removed or restricted paths
- Removed: administrator writes to another administrator/teacher profile photo via /profile-photos/:role/:id.
- Restricted: the existing student photo POST and DELETE endpoints to school admins only; teacher uploads/changes/removals are no longer allowed.
- No stored photo files were removed.

### BEFORE LAUNCH
- Add an audited platform-owner emergency removal process for inappropriate staff or parent profile photos. Do not build it in this phase. It must require a reason, record the actor/time/target, and preserve the photo-removal audit trail.

### Task B — paid-later planning
- PAID_LATER.md records current free limits, usage estimates for 1/10/50 schools, budget estimates, switches/adapters and exact activation steps.
- No paid provider, paid plan, payment method, card, new Worker, database or dependency was enabled.

## 2026-12-30 — Phase 2 and Phase 3 reports prepared (no feature build)

### Phase 2 — parent-school chat audit (historical snapshot; superseded by the 30 December stage 1/2 entries below)
- At the time of this audit, the ParentChat screen was a mock-only demo and no private chat backend or entitlement existed.
- Stage 1 and stage 2 implementation status is recorded in the dated addenda below. School notices and announcements remain separate from private chat.
- Proposed rules: approved linked parents can contact their child's assigned class teacher and school office; teachers/office can contact parents of their students; no parent-to-parent or student chat; no attachments; plain text up to 2,000 characters; no user deletion; staff block/unblock; report-message action; rate limits; school quiet hours; in-app unread badge only.
- Proposed privacy: school_id on every record, composite school-bound foreign keys and tenant RLS, teacher access only to parents of assigned students, and no admin browsing of private conversations. Reported messages may be reviewed only through an audited, narrowly scoped review action.
- Proposed transport: Neon is the message source of truth. Save first through the authenticated Worker route, then broadcast through one SQLite Durable Object relay per school. Use a short-lived connection token, re-check membership and parent link on conversation open, deduplicate by message ID, reconnect with backoff, and use 30-second polling fallback when WebSockets are unavailable. No SMS, WhatsApp or email alerts.
- Durable Object free-plan probe: a SQLite-backed ChatRelayProbe class was added to the existing Worker (no new Worker or external database). The Cloudflare deployment and CI smoke test verified a real WebSocket Hibernation API handshake plus a SQLite write/read on the Free plan. The temporary public probe path and smoke workflow step were removed after the successful test; the test class/binding remains. No paid plan or card was used.
- Chat was not built.

### Phase 3 — AI audit and proposal (no AI service called)
- Existing backend AI scaffolding is present, but AI_ENABLED defaults to false and the AI feature is Tier 3 gated. The React result-entry screen has no Suggest comment button. No Gemini request was made and no key was requested or added.
- The existing backend route is only a partial match: it produces one draft, does not include attendance or trait ratings, has no outgoing personal-data detector, no small cache and no per-school daily cap. Existing limits include a monthly school cap and global rate limits.
- The current prompt uses education level, class label, academic year, term, language/tone, subject averages and generated strengths/improvement areas. Student ID is used for an internal database lookup and is not part of the prompt. The ai_usage_events usage record does not include a student ID, but ai_comment_drafts currently stores student_id, class_id and draft text. This needs a privacy decision before enabling the feature.
- The AI approval path previously deleted QR tokens. Phase 0 corrected it to call the shared revocation function, preserving old tokens as Outdated.
- The free Gemini tier is not approved for student-linked academic data: Google's unpaid-service terms allow submitted content to be used to improve products and permit human review, and prohibit submitting personal/sensitive/confidential information. The terms also restrict applications directed to or likely to be accessed by under-18s. Nigeria is listed as a supported region. Exact project RPM/TPM/RPD limits must be checked in AI Studio; they are not one fixed public quota.
- No AI feature was built or enabled. Legal review is required before any provider call.

### Phase 2/3 approval boundary
- Parent-school chat and all AI features remain unbuilt and disabled.
- Wait for the owner's approval before implementing either feature.

## Final verification record — 30 December 2026
- Backend dev HEAD at this record: 4670dab30593521b5ae06a790859298077645188. Backend CI passed and the Cloudflare dev Worker deployment passed on this commit.
- Frontend code/deployment commit verified: d00e18dfb8652a246868914cacd3efe27521e02f. Frontend CI and Render React static-site deployment both passed.
- The Durable Object SQLite/WebSocket Hibernation smoke test passed in the Cloudflare deployment workflow on commit 9fe7c635155cdcff9f9686ab5065a3d5eb275b01. The temporary public probe path and workflow smoke step were removed afterward; the SQLite test class and binding remain on the existing Worker.
- No paid plan, payment method, card, new Worker, Neon database or package dependency was enabled. The only SQLite storage created was the one Durable Object probe instance explicitly requested for the free-plan test.
- The old Render backend test service remains suspended and was not resumed or repointed. The active Render deployment in this workflow is the React static preview; the API runs on Cloudflare.
- Phase 2 chat and Phase 3 AI are reports only. Do not build either until the owner approves.


## 2026-12-30 — Parent-school chat stage 2

- Replaced the Parent Portal's mock-only chat demo with API-backed conversation and message screens.
- Added the staff workspace chat screen for school admins and teachers, using the same authenticated Worker API.
- Added parent and staff navigation entries. The UI limits messages to 2,000 characters and displays the approved 90-day retention notice.
- No polling, Durable Object relay, unread badge, reports, blocks or quiet hours are included yet; those remain stage 3 and stage 4.
- Added frontend contract tests for the API-backed screens. CI and the Render preview deployment must pass before this stage is considered verified.
- The reviewer-provided local report-comment wording is a review-only specification. No comment bank or suggestion control has been added or enabled.


### 2026-12-30 — Reviewer comment wording and chat stage 2
- The reviewer-provided Nursery/Primary and JSS/SSS wording is stored in backend `docs/LOCAL_REPORT_COMMENT_BANK_REVIEW.md` for review only. It is not imported into React or exposed to teachers.
- No-pronoun cleanup: “Keep it up” and “We will keep supporting” were changed to “Continue the good work” and “Class support will continue”; “what we expect” and “keep working at it” were also rewritten to avoid pronouns.
- Academic mapping, attendance thresholds and trait-rating thresholds remain central configuration requirements. No suggestions appear without marks; missing attendance or trait data omits only that part.
- Parent Portal chat now uses the authenticated backend API instead of mock local messages. Staff chat has its own authenticated school-workspace screen. Both screens cap text at 2,000 characters.
- Frontend CI passed on screen commit `2b00f3af4f029b644604d1110a2314d603e94823`: JavaScript syntax, existing report-layout/PDF tests, sample-template PDF rendering, 360px settings screenshots and the React production build all passed. Render React preview deployment for the same commit is live. No comment bank is enabled.


## 2026-12-30 — Approved local comment bank and chat stages 3–4

This section supersedes the earlier "no comment bank has been added" and "chat stage 3/4 remain" status above.

- Local report comment generation is implemented in React. It is browser-local, uses report data returned by the existing Nextech API, and makes no AI/provider call.
- The feature switch is off by default and resets to off whenever the development-assessment screen is reopened. Teachers can enable it for a test session, generate one of three wording options, review/edit the inserted teacher comment and save through the existing assessment flow.
- Academic category uses the school's grading bands; attendance uses term present + late counts when available (90%+, 75–89%, below 75%); trait averages are normalized to the approved 1–5 scale (4+, 3, 2 or below). Missing marks produce no suggestion; missing attendance/traits omit only that part. SSS gets its academic-band exam-preparation closing sentence.
- Functional tests cover all 972 academic × attendance × behaviour × wording combinations for Nursery/Primary, JSS and SSS; 25–45 word length; category matching; pronoun-free wording; and Good attendance / Positive behaviour negative-word checks across all wording combinations.
- Parent and staff chat screens use the Durable Object relay and visible-tab polling safety net. They include report controls, block/unblock, unread badges/read markers and quiet-hours preference controls. School admins have the audited reported-message review panel.
- Frontend CI on commit `bd31e5b3` passed, including JavaScript validation, report-PDF regression fixtures, mobile screenshots and the React production build. Render preview deployment on `bd31e5b3` is live. No live end-to-end parent/teacher/office exchange has yet been performed.
- No new dependencies, paid services, AI provider calls or main-branch changes.


## 2026-12-31 — Parent Portal and Admin Parents audit / route foundation

- Phase A source inventory is recorded in docs/PARENT_PORTAL_AUDIT.md. The parent dashboard still uses mock parent/school/notification data, and the child detail, results, attendance, notices, fees placeholder, account and school-information pages are missing.
- Parent route guards now require a parent session, preserve the intended deep-link path through sign-in, deny staff/platform sessions, and show an expiry message after a failed refresh. The /parent/login alias explicitly selects Parent mode in the shared sign-in screen.
- School workspace missing sessions now redirect to sign-in instead of rendering blank. Admin parent-link requests are guarded for school admins. A shared 404 and retryable render error boundary are added.
- Frontend route tests were added for parent guards, return-to, expired sessions, admin parent route access and 404/error-boundary behavior.
- Backend CI and Cloudflare deployment passed on 9c0ed888. Frontend CI on 6a44433a is in progress; Render deployment for the latest frontend commit is not yet confirmed.
- No live browser, test accounts, real parent/student data, or database writes were used for this audit/route foundation. No dependencies or paid services added.

### Open product questions

1. The backend has no office_admin membership role. Confirm whether office staff need a distinct role and exact parent-management permissions.
2. Parent account suspension is global, but school parent management is tenant-scoped. Confirm whether disabling parent access is global or limited to one school before implementing it.


## 31 December 2026 — Parent Portal and Admin Parents implementation continuation

- The React Parent Portal now has source implementations for parent registration/verification/recovery, school linking and status, linked-child dashboard, child Results/Attendance/Notices/Profile tabs, fees placeholder, school information, account settings and parent chat. Admin Parents includes search/filter/pagination, teacher read-only assigned-class contacts, school-admin detail/history and confirmed link/unlink/reset/resend actions, plus confirmed link-request decisions.
- Parent routes are guarded by parent sessions, retain the requested deep link through sign-in and show an expired-session path. Parent data is fetched through the authenticated parent API; child and school identifiers are held in session storage rather than page URLs. The dashboard no longer relies on mock parent data.
- Fixed the password-input test to assert the actual input type, and routed child-photo upload failures through the friendly error sanitizer so internal server diagnostics are not shown to parents.
- Frontend CI run [53044547896](https://github.com/Umar-dahiru/My-school-frontend/actions/runs/53044547896) passed JavaScript validation, report/PDF tests and fixture rendering, 360px report-settings screenshots, and the React production build on commit `f216d4c87f0c4ddf21050bf9429635013e62bc0f`. Render React preview deployment `dep-dcrcup7nifrs73cp3d8g` is live on the same commit.
- Backend CI run [53044326832](https://github.com/Umar-dahiru/My-School-Backend/actions/runs/53044326832) and Cloudflare dev deployment run [53044326828](https://github.com/Umar-dahiru/My-School-Backend/actions/runs/53044326828) passed on backend commit `359cb6fc04f4ab85b0e7f6dc66e2fb107f598917`.
- **Phase E remains open:** authenticated parent/admin browser crawl and screenshots at 360px/390px, browser-console and navigation/refresh checks, slow-network/accessibility checks, and the complete identity/tenant matrix still require verification. No real parent/student data was used.
- Do not implement office-admin permissions, global parent suspension, or a new parent-student-photo setting without owner decisions. No new dependencies, paid services, databases or Workers were added.


## 31 December 2026 — Parent Portal development verification continuation

- Confirmed the frontend Render static site `Nextech Testing React` is configured to deploy the Git `dev` branch from `react-app/dist`; the latest pre-documentation deployment was live on commit `9a055fefcdffc42b94bfe9be9ef01d853723f68e`.
- Backend development database target is now verified: the existing dev Worker uses the current Neon `nextech_sms` database. The additive chat Stage 4, parent last-sign-in and parent email-change migrations have been applied and schema-verified; no new Neon branch/database was created.
- Frontend CI on commit `9a055fefcdffc42b94bfe9be9ef01d853723f68e` passed both JavaScript validation and the React production build, including existing report/PDF fixtures and 360px report-settings screenshots.
- **Phase E remains open:** the connected browser session was unavailable for authenticated parent/admin navigation, 360px/390px screenshots, direct-refresh/back/forward, console and accessibility checks. Render service configuration confirms the `dev` branch and publish path, but its rewrite rules are not exposed by the connected service API; route-refresh behavior still needs browser verification.
- No real parent/student data, new test accounts, paid services, dependencies, Workers or databases were added. Do not implement office-admin permissions, global parent suspension or a new student-photo setting without owner decisions.


## 31 December 2026 — Subscription renewal and expiry UI implementation

- Phase A frontend audit is recorded in docs/SUBSCRIPTION_AUDIT.md.
- Added an admin-only subscription lifecycle banner with trial, due-soon, grace, read-only and suspension messaging, plus a single Renew link. The banner and dates use Africa/Lagos.
- Reworked /subscriptions into the school Billing page with plan selection, renewal invoice, student-count/price/minimum snapshots, due date, school-code/invoice-number payment reference, bank-transfer details, “I have paid” waiting state, WhatsApp proof link, payment history and downloadable HTML receipts.
- Added the Platform Admin /platform/billing screen with pending payments first, confirmation prompts, trial extension, next-renewal plan change, suspend/reactivate controls and links from existing platform screens.
- Higher-tier navigation entries are hidden when the active plan/lifecycle pauses those features. Existing data and photos are not deleted.
- Added in-app subscription reminder display for school admins.
- **Not yet complete:** frontend CI, Render dev deployment, 360px screenshots for all four banners/Billing/platform billing, direct-refresh checks and authenticated browser verification.


## 31 December 2026 — Subscription renewal and expiry verification

- Frontend CI [53053522486](https://github.com/Umar-dahiru/My-school-frontend/actions/runs/53053522486) passed JavaScript validation, existing React tests, the production build and the new 360px subscription screenshot run.
- The CI artifact `subscription-billing-mobile-screenshots` contains four lifecycle banner screenshots (trial, due soon, grace, read-only), the Billing page and the Platform Admin billing screen. The screenshots use the actual React pages with deterministic mocked API fixtures; no real school or payment data is shown.
- Render dev site deployment `dep-dcre22vrfovs7399n4ig` is live on commit `d607b86d23d608c77c2d9a7a1c8e3ff64b4edc5f`: https://nextech-testing-react.onrender.com
- Backend CI and Cloudflare dev deployment both passed after the lifecycle implementation. The current dev Worker database migration is applied and verified.
- **Still required:** manually sign in as a test school admin, teacher and linked parent; confirm route refresh/back/forward and browser console on the deployed Render site; complete the test-school lifecycle walkthrough. Replace the empty values in the backend `src/config/billingSettings.js` before displaying real bank/WhatsApp instructions.
- No real payment was submitted or confirmed. The school “I have paid” action only creates a waiting-for-confirmation record; only the Platform Admin can confirm.


## 2 January 2027 — Subscription billing journey simplification

- The school Billing page now restores an existing unpaid or payment-submitted invoice after refresh, lets the admin reopen an invoice from payment history, and prevents starting another renewal while an outstanding invoice exists.
- The school cannot submit “I have paid” until all official bank-transfer details are configured. Unavailable tiers display a warning and cannot be submitted for payment.
- The Platform Admin overview now links directly to Billing & Renewals. Billing and tier pages redirect to platform login when the admin session expires.
- Platform Operations memoizes the parsed platform user; the previous unstable effect dependency caused repeated school-list refresh requests and excess Worker traffic.
- Platform Admin payment review displays unavailable-plan warnings and disables confirmation for unavailable tiers.
- **Still required:** complete authenticated mobile browser checks of `/subscriptions`, `/platform`, `/platform/operations` and `/platform/billing`, including invoice resume, payment history, expired-session recovery, direct refresh and browser-console checks. Official bank and WhatsApp settings remain unset; they must be configured as private Cloudflare Worker variables before a real payment can be submitted.

## 1. What I must test

- [ ] Capture and inspect the 360px trial, due-soon, grace and read-only banners, Billing page and Platform Admin billing screen from the CI artifact.
- [ ] Sign in as a school admin, teacher and linked parent on the deployed dev site; verify each role sees the correct billing or paused-feature message and no unauthorized prices/actions.
- [ ] Verify Tier 2/3 navigation hides after downgrade/read-only while stored records and photos remain intact.
- [ ] Verify the invoice snapshot, “I have paid” waiting state, WhatsApp proof link, payment history and downloadable receipt.
- [ ] Verify direct refresh, back/forward navigation and browser console on `/subscriptions` and `/platform/billing`.

## 2. What must be done before first real school

- [ ] The backend owner must fill `src/config/billingSettings.js` with bank and WhatsApp details before real payment instructions are shown.
- [ ] Complete the test-school lifecycle walkthrough against the deployed dev backend and React frontend.
- [ ] Confirm the school admin cannot confirm a payment; only the Platform Admin can approve after independently checking the transfer.
- [ ] Do not onboard a real school until role-specific messaging, published-result access, QR verification and the billing/receipt flow are manually checked.

## 3. What can wait

- [ ] Online card checkout, in-app proof upload and lifecycle email reminders; these are explicitly deferred in `PAID_LATER.md`.
- [ ] Further billing dashboard analytics and non-essential visual refinements after the first school is operating safely.
