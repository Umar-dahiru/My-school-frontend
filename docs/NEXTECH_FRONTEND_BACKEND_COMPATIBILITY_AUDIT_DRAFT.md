# Nextech SMS Frontend–Backend Compatibility Audit

**Status:** Draft — source-contract audit completed; live endpoint verification remains pending.  
**Date:** 9 December 2026  
**Frontend repository:** `Umar-dahiru/My-school-frontend`  
**Frontend implementation branch:** `nextech/platform-admin-portal`  
**Backend source reviewed:** `Umar-dahiru/My-School-Backend`, branch `nextech/school-registration-approval`  
**Deployed API:** `https://nextech-sms-api.umardahiru749.workers.dev/api`

## 1. Deployment and environment findings

- Cloudflare Worker `nextech-sms-api` exists. Cloudflare reports version 7 deployed to 100% of traffic. The version metadata does not include a Git commit SHA, so the deployed bundle cannot yet be proven identical to the backend source branch inspected for this audit.
- The Worker CORS allow-list includes `https://nextech-testing.onrender.com`.
- Worker bindings confirm Hyperdrive, JWT secret, production mode and Brevo provider selection.
- `AI_ENABLED=false`; no `GEMINI_API_KEY` binding was present in the inspected Worker settings.
- No `BREVO_API_KEY`, `EMAIL_FROM` or `TEXTFLOW_API_TOKEN` binding was present in the inspected Worker settings. Email/SMS route handlers exist, but provider delivery is not verified/configured by these settings.
- Render service **Nextech Testing** is a static site, not an API service. It currently tracks branch `nextech/ux-redesign`, while this audit and the requested frontend changes target `nextech/platform-admin-portal`. Its latest listed deployment is live, but commits to the implementation branch will not trigger this service until its branch configuration is aligned.
- Render service `smartschool-api` is a separate legacy backend service tracking `smartschool-deployment`; it is not the Nextech Cloudflare API.

## 2. Feature compatibility matrix

| Feature area | Backend route/source status | Frontend status | Audit decision |
|---|---|---|---|
| School-code login and public branding | Present: `/api/auth/login`, `/api/public/branding`, `/api/public/logo` | Present | Keep; school-code login remains the current flow |
| Public school registration | Present: `/api/public/school-applications` | Dedicated registration page | Keep; application remains approval-based |
| Public module pricing catalogue | Added `GET /api/public/features` on backend feature branch; returns active module names/descriptions/term prices only | Landing-page selector and per-term estimator | Backend CI passed; endpoint is not yet deployed to the production Worker |
| Platform administrator login | Present: `/api/auth/platform-login` | Present | Keep |
| Platform schools, applications and feature catalogue | Present under `/api/platform` | Present | Keep; route families and methods align |
| Module selection and payment submission | Present under `/api/school-features` | Present | Keep; access must remain pending until platform approval |
| Students, teachers, admins, classes, subjects and assignments | Present | Present | Keep, subject to handler-level permissions |
| Daily attendance and attendance requests | Present under `/api/attendance` | Present | Keep |
| Term attendance sheet, save, submit and review | Present under `/api/term-attendance` | Present | Keep manual entry and review workflow |
| Term attendance import from daily records | No `GET /api/term-attendance/from-daily` route | Previously exposed a button and request | Removed the unsupported import action; daily-to-term aggregation remains a draft requirement |
| Assessments and result review | Present under `/api/assessments` and `/api/results` | Present | Keep; frontend methods match route methods |
| Exam paper CRUD and PDF export | Present under `/api/exam-papers` | Present | Keep |
| Exam paper ZIP export | Present at `GET /api/exam-papers/zip` | Previously called `/api/exams/zip` | Corrected frontend path |
| Reports and report settings | Present under `/api/reports` and `/api/report-settings` | Present | Keep; retain report-card fee summary settings only |
| School financial management | Not included in the current backend feature-key catalogue | No approved financial-management implementation should be exposed | Keep removed from product scope; do not add fee collection, accounting, payroll or inventory finance screens |
| Announcements, email and SMS | Route groups present | Present | Keep UI, but provider delivery is not verified until Brevo/Textflow credentials are configured and tested |
| AI report-comment assistant | Routes present under `/api/ai` | Present with deployment-readiness checks | Keep disabled while platform AI is not configured; manual comments remain available |
| Document Designer | Routes present under `/api/document-templates`; backend API documentation says the staged template migration and RLS behaviour remain unverified | No confirmed integration with the new API | Draft only until migration, tenant isolation and rendering are verified |
| Real-time chat, presence and instant notifications | Future-feature specification explicitly says not implemented; no confirmed Socket.IO/WebSocket layer | No active implementation | Draft only |
| Library, CBT, hostel, transport, parent portal, visitor management, alumni and similar catalogue ideas | No matching implemented route groups confirmed in the reviewed backend source | Not verified as working frontend features | Keep in the future-feature backlog; do not expose as active modules |

## 3. Frontend corrections made

1. Removed the term-attendance **Import daily counts** action and its call to the nonexistent `/term-attendance/from-daily` endpoint. The supported manual term sheet workflow remains.
2. Corrected exam ZIP export to call `GET /exam-papers/zip`.
3. Removed the teacher password-reset action because the backend handler deliberately returns HTTP 409 and directs users to account-level password recovery.
4. Made the initial password required for new teacher creation, with a minimum of eight characters, matching the backend's production requirement.
5. Removed the demo-data reset control because the deployed Worker forces `ALLOW_DEMO_RESET=false`; the visible action could only fail in the Nextech environment.
6. Replaced the public landing page with a responsive Nextech marketing site, feature overview, live optional-module price estimator, and a separate school registration page. The estimator carries a planning estimate into registration without treating it as a paid order.
7. Added a public read-only module catalogue endpoint on the backend feature branch. It exposes only active catalogue entries; the endpoint must be deployed before the live estimator can display current prices.

## 4. Endpoint contract verification

The backend route registrations and frontend call sites were compared for the school and platform workflows in this branch. School registration form fields and its 12-character password minimum match the public application schema. Platform payment approval sends the required decision, note and expiry date. The corrections above address the confirmed call-site mismatches found in the inspected files.

The frontend syntax workflow was updated to include `nextech/platform-admin-portal`, but no GitHub Actions run was returned for the resulting commit. Vercel reports build-rate-limit failures for all connected project status contexts on the latest branch commit, and no Vercel preview deployment exists for that commit. A prior preview for an earlier commit is READY, but it does not contain all of the latest corrections. These deployment failures do not establish a JavaScript syntax failure. The backend CI workflow does not currently include `nextech/school-registration-approval` in its push/PR branch filters, so no automated backend test run was found for that branch.

**Live endpoint testing is not yet signed off.** The available browser fetch path could not access the Cloudflare Worker URL during this audit. Protected endpoints also require valid school-member or platform-admin JWTs and appropriate tenant records. Route registration in source is not proof of a successful deployed request.

Before marking the API integration tested, run authenticated smoke tests for:
- `GET /api/health` and `GET /api/health/db`
- School login, current identity and public branding
- Student list/create/update
- Daily attendance sheet/save and term attendance sheet/save/submit/review
- Assessment sheet, result draft/submit/review
- Exam paper list/create/update/PDF/ZIP
- Report settings and report PDF
- Module catalogue/order/payment submission and platform approve/reject
- Announcement channel configuration, email test and SMS provider test

Use only the disposable Nextech testing tenant/database. Do not run destructive reset or migration tests against production school data.

## 5. Release blockers and next steps

1. Deploy the public module catalogue endpoint from backend branch `nextech/school-registration-approval` to the Cloudflare Worker after review. The current deployment workflow deploys from `main`; the feature branch has not been deployed to production.
2. Configure at least one active module and its term price in SaaS Admin before expecting the landing-page estimator to show selectable priced modules.
3. Align the Render **Nextech Testing** static-site branch with `nextech/platform-admin-portal` before expecting these commits to appear at `https://nextech-testing.onrender.com`.
4. Configure and verify Brevo and Textflow credentials before declaring email/SMS delivery operational.
5. Keep AI disabled until the platform AI flag and provider key are configured and a successful, policy-compliant test is completed.
6. Complete the Document Designer migration, tenant/RLS review and rendering tests before connecting a frontend workflow.
7. Keep real-time communication and unsupported future modules in draft status until their backend implementation and security tests exist.
8. Perform the authenticated smoke-test checklist above and record actual HTTP status, response shape and test tenant for each workflow.

**Completion rule:** A screen is not considered complete because it renders. The feature must have a matching backend contract, valid authorization and tenant scoping, successful endpoint tests, and a regression check.
