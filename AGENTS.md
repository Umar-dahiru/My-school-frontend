# NEXTECH SMS: project rules

## Stage
- Development only. No school uses the system yet. All data in the current database is test data.
- Do not create separate production/dev databases, Workers or paid services. When I get my first real school, we will plan a separate production environment then. Remind me of this at that time.

## Branches and hosting
- main is for production. It stays untouched and has no hosting until launch.
- The dev branch is where all work is pushed. Render (frontend) and the existing Cloudflare Worker (backend) host the dev branch for testing.
- Merge feature branches into dev first, then delete the feature branch and any preview site.
- Never delete a branch before it is merged.

## Storage
- Photos and profile pictures use Cloudflare KV for now, because I have no card for R2 yet.
- All storage goes through one storage adapter file. The rest of the app never calls KV directly.
- No automatic KV to R2 switch. When I get R2, we plan a one-time migration.
- Photos are private: served only through the Worker, with a staff login or a valid QR token. No public URLs.

## Architecture
- Stay on Cloudflare Workers. Workers return small JSON or file responses. No PDF or QR image generation on the Worker.
- Heavy work (resize, compress, QR drawing, PDF building) happens in the browser. Compress photos once in the browser. Never recompress on the server.

## Product
- Tier 3 is being opened for development. Features: student passport photos, QR verification on result sheets, profile pictures for staff, admin and parents.
- Result sheets use a library of finished templates. Each school section picks one; schools cannot rearrange templates. Color and font customization is postponed. The supplied sample sheets are examples, and the library must support adding many templates. All templates share the same building blocks (header, student details, photo, subject table, summaries, attendance, grade key, comments, QR).
- Keep existing report settings for headings, motto, dates, fees, principal details, signatures and notices. Report templates are fixed layouts; do not expose section visibility controls or add school-level fixed-design settings. Do not expose custom trait or rating-scale editors; existing development ratings and snapshots must be preserved.

- Report templates consume the existing `buildClassReport()` and `reportCardData()` output; do not add a second scoring, grading, ranking or averaging engine. Do not add database fields solely to imitate sample sheets. Missing table values render as a dash and empty header lines are hidden. Cumulative term tables are postponed.
- Phase 0 fixed-layout rule: all four sample templates always render their authored sections (header, student details, subject results, attendance, performance summary, grade key, affective and psychomotor tables, school summary, principal/class-teacher comments and signatures, and footer). Legacy per-section visibility flags in `report_level_layouts` and legacy visibility values in `report_card_settings.settings.show` are retained for compatibility/history but must never hide fixed-template sections or columns. Missing section data renders dashes; empty sections remain present.
- The only report-sheet visibility controls are the Tier 3 student-photo toggle and verification-QR toggle. The school logo is shown whenever one exists; legacy `showLogo` remains stored but has no UI toggle and is ignored by the renderer. Do not expose or honor stamp, watermark, page-border, attendance, grade-key, summary, comments, domain, fee, or column visibility switches.
- Only the four `sample:true` designs are selectable for generated report cards. Legacy non-sample designs remain available only for compatibility/fixtures and must not be selected by the report PDF pipeline. A missing or unsupported section design resolves to `classic-green-sample`.
- Phase 0–5 are recorded as implemented. The Browse template gallery, per-section save flow, trait mapping, four sample designs, profile-picture flows and QR integration are part of the current product scope. Phase 6 and launch-readiness evidence are tracked in the repository `PROGRESS.md`; do not claim completion without the recorded tests/deployment or owner browser evidence.
- The frontend CI workflow must run on pushes and pull requests targeting `dev` as well as the existing protected branches.

- Development assessments use the fixed 14-trait master catalog and each report template's declared trait mapping. Existing rating values, legacy keys and historical settings snapshots are preserved; non-master traits are hidden, not deleted. The existing rating scale remains authoritative.
- Grading bands may carry an optional hex colour in the existing JSONB config; missing colours receive best-to-worst defaults. Report totals and class averages are calculated only inside `buildClassReport()`.

- Legacy development trait keys `obedience`, `attentiveness`, `perseverance`, `leadership`, `handwork`, `verbal_expression`, and `coordination` remain hidden and preserved. Do not map or migrate them.
- Grading settings remain unchanged in tier classification for now. Before launch, remind the owner to decide whether grading settings should be Tier 3.
- The Coming King's Academy and Citadel Demo Academy result sheets are sample templates. Both must use shared PDF building blocks and equal-height behaviour/skills tables; the template library must remain easy to extend.

## How to work
- Explain each step briefly before writing code. Keep code minimal, plain syntax, no new dependencies without asking me.
- Ask me before billing changes or deleting things I might still need.
- End every reply with 3 lines: what changed, what is risky, what needs my decision.

- The agent-designed Step 6 report samples are named Classic Green (`classic-green-sample`) and Classic Blue (`classic-blue-sample`). Their template palettes are fixed by the design definition and must not be overwritten by generic report appearance settings.
- Fake School PDF fixtures must derive each summary total, maximum possible score and average from the exact subject rows rendered in that PDF. Keep two-CA and three-CA fixtures independently calculated.

- The four sample designs are Classic Green (`classic-green-sample`), Classic Blue (`classic-blue-sample`), Coming King's Academy recreation (`coming-kings-original-sample`), and Citadel Demo Academy recreation (`citadel-original-sample`). Keep each ID unique and all four marked `sample:true`. Photo and QR display follow the existing Tier 3 toggles.
- The original academy recreations are currently based on the owner's written layout descriptions; do not claim pixel-accurate comparison until original image files are available and reviewed.

- All four Step 6 sample designs must render through the shared PDF renderer. Normal fixtures cover photo-on and photo-off; edge fixtures use 18 subjects, a long student name, missing ratings and the applicable two-CA or three-CA configuration. Derive fixture averages from total obtained divided by total possible marks.

- Step 6 sample fonts: Classic Green uses Times-Roman; Classic Blue uses Helvetica; the Coming King's Academy recreation uses Helvetica; the Citadel Demo Academy recreation uses Helvetica. Each template uses one font family consistently.
- Original sample layouts keep the Coming King's three summary cards and the Citadel right-side attendance/development column with its QR in the footer. Missing development ratings render as dashes; blank filler rows stay empty.


## Result sheet layout upgrade (approved scope, Step 6 continuation)
- Apply the shared grade-pill, plain-text remark, slim section bars, seven-cell horizontal performance summary, paired principal/class-teacher comment panels, and bottom-right QR treatment to all four sample IDs only.
- The Citadel Demo Academy sample uses `layout:'results-with-sidebar'`; its renderer variant names are `banner-compact`, `row`, `pill`, `two-column-boxed`, and `rule-qr-right`. Keep the subject results at left, attendance and grade key at right, then performance summary, side-by-side Psychomotor/Affective tables, paired comment/signature panels, and footer.
- Principal name and signature are read from existing per-section report settings (`reportSettings.levels[section].principalName` and `signature`); do not add schema fields. Class teacher name/signature use existing report/staff data; staff designation is read from the selected section's existing report settings, with existing report/staff data as fallback.
- Sample comment panels remain visible when comment text or signature images are absent; missing values render as a dash or an empty comment box/signature line.
- Do not print cumulative averages. Grade letters use grading-band colours; remarks remain plain text. QR remains controlled by the existing Tier 3 verification QR toggle.
- Keep all report data and calculations template-neutral; no new database fields, dependencies, Workers, databases, or Step 7 work.

- Citadel pagination rule: up to 12 subjects must fit on one portrait A4 page; when there are more than 12, render the first 12 rows on page one and the remaining rows on page two with the subject-table header repeated. Keep the Psychomotor/Affective panels, paired comments/signatures, QR, and footer on the continuation page when needed.


## School summary and compact sample layouts (approved Step 6 continuation)
- All four sample templates render through the shared PDF renderer and include a full-width School Summary table immediately above the paired principal/class-teacher comments. Read Term closes and Next term begins from existing term/report settings; Next term fees and Fee notes come from the existing per-section fee settings. Show a dash for missing values and omit Fee notes when none exist. Do not add database fields.
- Fresh Green Cards (`coming-kings-original-sample`) keeps its paired signature names clear of the fixed footer rule on one-page 14-subject sheets; retain its compact comment/signature spacing and verify the generated PDF visually.
- For all four sample templates, student details use compact two-row label/value cells. Labels are small muted gray; values remain dark and readable. Subject rows and padding may be reduced to fit up to 14 subjects on one portrait A4 page, but do not reduce text below readable size. More than 14 subjects may continue to page two with the subject header repeated.
- Sample comment text starts at the top of compact boxes and wraps normally. Keep grade box, performance summary, signatures, and QR. For sample templates, the QR caption sits centered directly below the QR at bottom-right, inside the page margin and clear of signatures and the standard footer sentence. The footer must not repeat Next term begins or fee details because those belong in School Summary.

## Step 7: Browse template (owner-approved)
- Add a Browse template action inside each active section's Report card details settings (Nursery, Primary, JSS, SSS). Show a responsive, scrollable dialog with preview thumbnails and the four registered sample templates; selecting a card is a draft choice until the administrator saves it.
- Store each section's independent choice in the existing `report_card_settings.settings.designByLevel` JSONB value through the existing `PUT /report-settings` save route. Do not add a database column or table.
- A missing/unsupported choice must resolve to a non-blank default template. Keep template IDs unique and the gallery extensible for additional registered templates.
- Teacher development rating entry and report display use the selected section template's Step 5 trait mapping: Classic Green and Coming King's use `comingKings`; Classic Blue and Citadel use `citadelDemo`. Preserve existing rating values, legacy keys and historical settings snapshots.
- Keep all work on `dev`, preserve all existing assertions, and record verification evidence in `PROGRESS.md`.

## Launch checklist (deferred security work)
- Account-based automatic lockout after repeated wrong passwords is deferred and must not be implemented until explicitly approved. At launch, evaluate an in-memory account-aware rate limiter and lockout policy; do not add persistent lockout tables without approval.
- The existing in-memory five-attempts-per-minute per-IP login rate limit remains active. It is not an account lockout.


## Official NEXTECH brand assets
- Use the owner-supplied SVG files in `react-app/public/brand/`; do not redraw, recolor, or approximate the official logo.
- Pre-login surfaces use the official NEXTECH wordmark (`logo-no-tagline-color.svg`) and the NEXTECH favicon/app icon.
- After school authentication, use the authenticated school's own logo and name wherever available. Use the official NEXTECH symbol only as the fallback when a school logo is unavailable.
- Preserve the supplied color, black, white, symbol, iOS and Android SVG variants for the contexts they are designed for.


## Phase 6 and launch-readiness defaults
- `academic_coordinator` remains restricted to read-only access to academic data in their own school; no changes until the owner defines more.
- Payment proofs use the existing private KV-backed storage adapter. No public URLs; Worker-only access for the school's admin and the uploader. No R2.
- One global person may have memberships in several schools/roles. Keep one active school and one active role per session; switching requires choosing the school again.
- Rate limiting must work across Cloudflare isolates without a new paid service or dependency. If the only safe implementation needs either, stop and ask.
- Do not rotate credentials; wait for approval of the non-disclosing fingerprint report and safe rotation plan.
- Update `PROGRESS.md` after each autonomous checklist item. Distinguish automated CI/deployment evidence from owner-only browser checks.

## Owner freeze rule
- When the owner says **freeze**, stop all new features, refactors, UI changes and scope expansion. Only bug fixes, tests, security fixes needed to keep existing behavior safe, and the launch checklist are allowed until the owner lifts the freeze.
- Before any Gemini feature is enabled or launched, re-read the current official Gemini API terms, pricing, rate limits, supported regions and data-use policy. Confirm age restrictions and the use of children's/student data with the owner and legal counsel. Never enable Google Cloud Billing or a paid Gemini tier without separate written approval.


## Parent Portal and Admin Parents scope (31 December 2026)

- Follow docs/PARENT_PORTAL_AUDIT.md and PROGRESS.md in this repository plus the backend route/authorization matrix. Work only on dev and only in react-app/ for the React application.
- Parent routes require a parent session; school routes require an active school membership. Preserve deep-link return paths through sign-in and show friendly expired-session, wrong-role, 404 and recoverable error states.
- Parent-visible data must come from authenticated APIs, never parentMockData.js. Show only the authenticated parent's approved children in the selected school. Do not expose draft/unpublished results or other families' data.
- Mobile-first requirements: 360px/390px, 16px minimum text, 44px tap targets, visible keyboard focus, no horizontal overflow, explicit loading/empty/error/retry states and low-data behavior.
- Admin parent-management routes are school-scoped. School admins may manage only their school. Teacher views, if added, are read-only and limited to assigned classes. Platform admin stays on existing platform tools.
- Use only existing dependencies and free infrastructure. No new Worker, database, paid service or dependency without explicit approval. No real parent/student data in tests; use clearly labelled TEST records only in the dev database.
- The office_admin role and school-specific versus global parent disable semantics remain open questions in PROGRESS.md. Do not guess or implement either until resolved.
- Add route/role/guessed-ID tests for every new or changed backend route. Do not call the portal complete without Phase E browser and CI evidence.


## Subscription renewal and expiry UI rules (owner-approved 31 December 2026)

- Follow docs/SUBSCRIPTION_AUDIT.md and PROGRESS.md. Work only on dev and only in react-app/ for the React application.
- Show the lifecycle banner to school admins only. Use Africa/Lagos for all subscription dates. States are trial, due soon, grace and read-only; show one Renew action.
- The Billing page is school-admin-only. It must show immutable invoice snapshots, the school-code/invoice-number reference, bank details from the backend settings block, waiting-for-confirmation status, payment history and downloadable receipts.
- A school admin can submit “I have paid” but must never see a payment-confirmation action. Only the Platform Admin billing screen can confirm payment.
- Hide higher-tier features when the active plan does not include them or lifecycle is read-only. Hiding a feature must never delete its data or photos.
- Parents see only “This feature is paused. Contact the school.” Teachers see the school-admin instruction and no prices. Do not expose billing details to parents or teachers.
- Do not build proof upload or online payment. Do not send lifecycle email reminders; use in-app notices only. No new dependencies, Workers, databases, paid services or main-branch changes.
