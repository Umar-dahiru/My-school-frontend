# Parent Portal and Admin Parents — Frontend Audit

**Branch:** `dev`  
**Application:** React under `react-app/`  
**Last source inventory:** 31 December 2026  
**Runtime proof:** CI and browser verification are tracked separately in `PROGRESS.md`. Source implementation alone is not a completion claim.

## 1. Parent-facing route inventory

Routes are declared in `react-app/src/App.jsx` under `ParentLayout`.

| Path | Component | Who may open | API calls / behavior | Source status |
|---|---|---|---|---|
| `/parent` | ParentLayout default redirect | Parent | Redirects to Parent home | Implemented; parent guard applies |
| `/parent/signup` | ParentSignup | Public | POST `/api/auth/parent-register` | Existing registration form; safe error copy |
| `/parent/register` | Navigate alias to signup | Public | None | Added for consistent register path |
| `/parent/login` | ParentLogin | Public | Redirects to shared `/login` with parent mode | Implemented |
| `/login` | Login | Parent or staff based on mode | Parent login calls `parentApi.login`; staff login uses existing auth API | Shared sign-in; parent login errors remain generic |
| `/parent/verify` | ParentVerify | Public parent flow | POST verify and resend verification | Implemented; 10-minute expiry copy and resend button |
| `/parent/forgot-password` | ParentForgotPassword | Public | POST `/api/auth/forgot-parent-password` | Existing generic recovery flow |
| `/parent/reset-password` | ParentPasswordReset | Public with one-time token | POST `/api/auth/reset-parent-password` | Existing reset form; token is consumed by API and never rendered |
| `/parent/link` | ParentLinkSchool | Signed-in parent | GET school links; POST school-code/admission-number link request | Pending/approved/declined/unlinked labels; retry state |
| `/parent/dashboard` | ParentDashboard | Signed-in parent | School links, children, photos, chat conversations/unread, result periods, notices | Replaced mock data with API-backed linked-school/child data |
| `/parent/children` | ParentChildPage | Signed-in parent | Children, published result periods/results, attendance, notices, school info, photo GET/POST | Added; four tabs; defaults to first approved child on direct open |
| `/parent/chat` | ParentChat | Signed-in parent | Conversation list/start, messages, realtime token/socket, send, read, report, block/unblock, preferences | API-backed; school selection restored from sessionStorage; plan errors mapped to friendly text |
| `/parent/fees` | ParentFeesPage | Signed-in parent | No fee API call | Added “Coming soon”; tells parent to contact school office |
| `/parent/school-information` | ParentSchoolInfoPage | Signed-in parent with approved school link | GET approved school links + school contact/current term information | Added; school chooser for multiple schools |
| `/parent/account` | ParentAccountPage | Signed-in parent | School links/profile photo; password, phone and email-change endpoints; logout | Added; email changes require a verification code; password change signs out |

### Parent data and privacy behavior

- ParentLayout checks the parent session and redirects unauthenticated users to the shared sign-in page with the requested path/search/hash preserved.
- A staff session is not accepted as a parent session. Parent/student identities cannot open staff parent-management routes.
- Failed parent refresh clears the local parent session, shows an expired-session message and returns to sign-in with the original protected destination.
- Parent child selection is kept in sessionStorage under `nextech_parent_selected_child`; the page URL does not contain student or school IDs. The child route can also choose the first approved child when opened directly without a selection.
- Parent admin detail selection is stored in sessionStorage under `nextech_admin_selected_parent`; the page URL is `/parents/detail`, not a parent ID.
- Dashboard no longer imports `react-app/src/data/parentMockData.js`. It shows approved children and link-request status from the API.
- Home attention counts show unread messages, available result periods and class notices. Result/notice counts are not read/unread markers; parent notice-read tracking is not implemented.
- Child results are requested through the published-result route and filtered to the authenticated parent’s approved child. PDF generation remains in the browser and uses the existing report template pipeline. QR appears only when the school setting and Tier 3 verification entitlement permit it.
- Child photo UI is add-only: an existing photo shows “Contact the school to change this photo.” The backend enforces the Tier 3 student-photo feature. A distinct school setting for parent-uploaded student photos remains an open question.
- Parent own-profile photo is managed through the existing ProfilePhotoManager and is gated by the existing Tier 3 + `allow_parent_profile_photos` setting.

## 2. Admin Parents route inventory

| Path | Component | Who may open | API calls / behavior | Source status |
|---|---|---|---|---|
| `/parents` | ParentsPage | School admin; teacher read-only | Admin GET `/api/parent-links/parents`; teacher GET `/api/parent-links/class-parents` | Added; search/filter/pagination for admin; assigned-class contacts only for teacher |
| `/parents/detail` | ParentDetailPage inside AdminParentsGuard | School admin | GET parent details/eligible students; POST link/reset/resend; PATCH unlink | Added; parent ID stays in sessionStorage; actions use confirmation dialogs |
| `/parent-link-requests` | ParentLinkRequestsPage inside AdminParentsGuard | School admin | Staff API GET pending requests; PATCH approve/decline | Added/updated; search, pagination, optional decline reason, final-decision confirmation |

- The admin Parents pages use the staff API client in `js/api.js`, not the parent-session client.
- Teacher view has no edit/approve/disable controls and uses only the assigned-class parent-contact endpoint.
- Parent detail shows email, phone, global account status, last sign-in, linked children/relationship/status, and existing activity-log history.
- Admin actions implemented in the UI: link child, unlink child, send password-reset email, resend email verification, approve/decline pending link requests. Every action is confirmed and the backend writes an audit entry.
- Disable/enable controls are intentionally not implemented because the account status is global across schools; see open questions.
- Office-admin access is not granted because the backend membership model currently has no office_admin role.

## 3. Shared layout, guards and accessibility baseline

- `App.jsx` has a dedicated 404 page and a retryable app error boundary.
- ParentLayout is phone-first; navigation wraps instead of requiring a horizontal scroll.
- Parent and Admin Parents roots have CSS baselines for 16px minimum body/control text, 44px controls, visible focus outlines and text wrapping.
- Parent child subject results render as stacked cards on narrow screens rather than a wide table.
- Parent pages include loading/empty/error copy and retry controls where data is fetched. Static Fees Coming soon does not need a data loader.
- These source-level rules do not replace 360px/390px screenshots, keyboard/contrast checks or a browser-console audit.

## 4. API client inventory

File: `react-app/src/services/parentApi.js`.

- Authentication: register, verify, resend verification, login, forgot/reset password, logout.
- Link and child reads: school links, request link, child list, child notices, attendance, result periods/results, school information.
- Photos: child photo read/upload; parent profile photo read/upload/remove.
- Account: password change, phone update, request/confirm email change.
- Chat: conversations, start conversation, messages, realtime token, send, read, block/unblock, report, preferences.

Admin parent-management screens use the staff API client in `js/api.js` for school-admin routes.

## 5. Broken, incomplete and inconsistent behavior found and addressed

- The previous dashboard mixed API child records with mock parent/school/notification data. The dashboard now reads actual parent links, approved children, chat unread counts, published-result period counts and class notices.
- The previous link-request page used `parentApi`, which reads the parent session. It now uses the staff API client for school-admin requests.
- Child detail, fees, school information and account pages were missing. They now have explicit routes and source implementations.
- Chat school selection previously depended on ephemeral navigation state. It now falls back to sessionStorage.
- The parent registration route now has a readable `/parent/register` alias while preserving `/parent/signup`.
- Parent link statuses now display “Waiting for school approval”, “Approved”, “Declined” or “Unlinked” rather than raw status values.
- Parent-facing server errors are mapped to plain fallback text instead of exposing SQLSTATE, HTTP status or internal-server diagnostics.
- Parent and admin detail IDs are not embedded in the browser page URL.

## 6. Hosting, route refresh and proof still required

- `react-app/vercel.json` contains an SPA rewrite for Vercel. The active preview is Render static site `nextech-testing-react.onrender.com`.
- The repository has no Render `_redirects`, `static.json` or Render YAML rewrite file. Render Dashboard rewrite configuration has not been verified. If it is not already configured, add a Render Static Site rewrite: source `/*`, destination `/index.html`, action `Rewrite`.
- Direct refresh/back/forward, shared-link behavior, 360×800 role-based browser crawl and console capture remain unverified.
- No test accounts or parent/student data were created for this source pass. No outside service calls were made.
- Frontend CI run [53044915355](https://github.com/Umar-dahiru/My-school-frontend/actions/runs/53044915355) passed on commit `83eb3ca3c36ccf6686acbf175b7262ca21479c7d`; Render deployment `dep-dcrd09brjlhs73f9m8vg` is live on the same commit.
- Backend CI run [53044909676](https://github.com/Umar-dahiru/My-School-Backend/actions/runs/53044909676) and Cloudflare dev deployment run [53044909699](https://github.com/Umar-dahiru/My-School-Backend/actions/runs/53044909699) passed on backend commit `e7ce29c31a194b88cb4db72ebf2dc2b34ff2353d`.
- Authenticated browser crawl, parent/admin screenshots, navigation/refresh checks, console review, slow-network/accessibility checks and full role/tenant matrix remain outstanding. CI and deployment do not replace those checks.

## 7. Open questions and LATER

1. Office staff: should an `office_admin` role be added, and what exact parent-management actions should it have?
2. Parent disable/enable: should this suspend the global parent account (all schools) or only disable the parent's access in the current school?
3. Student photo setting: should existing `allow_parent_profile_photos` also gate parent-uploaded student photos, or is a separate existing school setting intended?
4. **Dev database (resolved 31 December 2026):** the existing Cloudflare dev Worker uses the sole current development Neon database `nextech_sms` (Neon branch label `main`). This is the database behind the dev Worker, not the Git `main` branch. The approved additive chat Stage 4, parent last-sign-in and parent email-change migrations have been applied and verified. No separate Neon branch/database was created.

LATER: fee collection/payment, automated SMS/WhatsApp notifications, parent-to-parent messaging, student accounts and paid infrastructure.


## 31 December 2026 — Development database status

The backend's existing dev Worker database has been identified and reconciled with the approved additive parent/chat schema migrations. The Neon branch label is `main`, but it is the current development Worker database under the development-only project setup; no new database or branch was created. Full authenticated browser verification remains open.
