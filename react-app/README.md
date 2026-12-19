# Nextech SMS React application workspace

This folder contains the React 18 + Vite + Tailwind frontend. It is deployed for active testing through the Render static site **Nextech Testing React**.

## Commands

```bash
cd react-app
npm install
npm run dev
npm run build
```

Render testing configuration:
- Repository: `Umar-dahiru/My-school-frontend`
- Branch: `main`
- Build command: `cd react-app && npm install && npm run build`
- Publish directory: `react-app/dist`
- Test URL: https://nextech-testing-react.onrender.com

The React deployment is the active frontend test target. It is not, by itself, confirmation of a production cutover. The older vanilla application remains in the repository and the separate legacy Render service is not the active React test target.

## Authentication and API configuration

The React school login reuses the existing API client and backend contract:
- `POST /auth/login`: `schoolCode`, `email`, `password`
- `GET /public/branding?schoolCode=...`: school-specific public branding

The API base URL is selected in `js/config.js`. Nextech hosts use the Cloudflare Worker API; legacy school hosts retain their separately configured Render API.

Platform-admin authentication is a separate flow. Do not merge platform-admin credentials, tokens or session storage with school sessions.

## Migrated React routes

The React workspace includes:
- Public landing page and three-tier pricing: `/`
- School registration application: `/register-school`
- School login and dashboard: `/login`, `/dashboard`
- Operational insights: `/overview`
- Student, class, subject, teacher and attendance management
- Exam papers, assessments, grading configuration and results review
- Reports, promotions, announcements and school settings
- Administrators, activity log and account security
- School subscription quote, current status and history: `/subscriptions`
- Separate platform-admin login, overview, operations, tier pricing and enrollment snapshots: `/platform/login`, `/platform`, `/platform/operations`, `/platform/tiers`, `/platform/enrollment-snapshots`

SMS delivery is retired for the MVP; do not represent the legacy SMS centre or SMS sending as an available subscription capability.

## Current three-tier billing API contract

All paths below are relative to the configured `/api` base URL.

School-admin subscription workspace:
- `GET /billing/tiers` — tier catalogue, including its centralized availability status (`coming_soon`, `in_development`, or `live`).
- `GET /billing/subscription` — current/latest subscription snapshot.
- `GET /billing/history` — recent subscription history.
- `POST /billing/quote` — request a term quote with `{ "tierId": "<uuid>" }`.

The backend derives the school from the authenticated membership and calculates the eligible student count from server-side enrollment history or an approved exact-term snapshot. Client-supplied school IDs, student counts and totals are not authoritative. Tier 3 is unavailable and returns HTTP 402.

Public landing-page pricing:
- `GET /public/tiers` — public read-only three-tier catalogue.
- `GET /public/features` — retired legacy per-feature pricing endpoint; returns HTTP 410.

Platform-admin tier management:
- `GET /platform/tiers` — read tier prices and availability.
- `PATCH /platform/tiers/:id` — update permitted tier pricing/availability.
- Platform requests use the separate platform-admin bearer token and the `/auth/platform-login` authentication flow.

Public school onboarding:
- `POST /public/school-applications` — submit a school registration application for Platform Admin review.

## Explicit billing limitations

- The subscription UI supports tier catalogue, quote calculation, current subscription display and subscription history.
- Payment-proof upload, payment submission, Platform Admin payment review and subscription activation are not implemented in this three-tier flow.
- A quote is not a payment confirmation and must not be presented as an activated subscription.
- Renewal, grace-period and ended-subscription lifecycle automation remains incomplete. The UI must reflect the backend's effective access state, not assume the stored subscription status is always current.

## Migration and production cutover requirements

Do not remove the vanilla implementation or treat the Render test site as the production entry point until:
1. React production build and static checks pass on the final migration commit.
2. API compatibility is verified against the deployed backend.
3. Authenticated end-to-end tests cover at least two isolated schools and each supported role.
4. Role, tenant and tier authorization are verified at the mounted Express application level.
5. Payment submission, review, approval, expiry and renewal are implemented and tested before being exposed in the UI.
6. Academic workflows, imports/exports, PDFs and messaging are regression-tested.
7. Production migration rehearsal, backup/restore, deployment configuration and rollback are reviewed.

No production database mutation or production cutover is part of the frontend testing workflow.
