# Nextech SMS React migration workspace

This folder contains the staged React + Vite + Tailwind migration. The current production vanilla application remains in place while modules are migrated and verified incrementally.

## Commands

```bash
cd react-app
npm install
npm run dev
npm run build
```

The React school login uses the existing API client and preserves the backend contract:
- `POST /auth/login`: `schoolCode`, `email`, `password`
- `GET /public/branding?schoolCode=...`: school-specific public branding

The platform-admin login remains a separate authentication flow. Do not merge platform-admin credentials or tokens with school sessions.

## Migration safety

- Existing vanilla pages and assets are intentionally untouched.
- Existing API URL selection, bearer-token storage and API error handling are reused.
- The production entry point is not switched until the school and platform modules have been migrated and verified.

## Migrated React routes

The current React workspace includes:
- Public landing page and optional-module price estimator: `/`
- School registration application: `/register-school`
- School login and dashboard: `/login`, `/dashboard`
- Operational insights: `/overview`
- Student, class, subject, teacher and attendance management
- Exam papers, assessments, grading configuration and results review
- Reports, promotions, announcements and SMS centre
- School settings, administrators, activity log and account security
- School feature selection, payment submission and subscription status: `/subscriptions`
- Separate platform-admin login, overview and operations: `/platform/login`, `/platform`, `/platform/operations`

## Feature billing API contract

The school subscription workspace uses the authenticated school-feature API:
- `GET /school-features/catalog`
- `GET /school-features/orders`
- `GET /school-features/orders/current`
- `PUT /school-features/orders/current`
- `POST /school-features/orders/:orderId/submit-payment`
- `GET /school-features/subscriptions`

Public onboarding uses:
- `GET /public/features`
- `POST /public/school-applications`

Platform review uses the platform-admin endpoints under `/platform`, including school application decisions, feature-order decisions, tenant lifecycle controls, domain management, membership controls and audit logs.

## Cutover requirements

Do not switch the production Vercel entry point or remove the vanilla implementation until:
1. The React production build and static checks pass on the final migration commit.
2. Authenticated end-to-end tests cover at least two isolated schools and each supported role.
3. All optional-module entitlement checks are verified against the backend.
4. Payment submission, rejection, approval, expiry and renewal scenarios are tested.
5. Academic workflows, imports/exports, PDFs, messaging and SMS are regression-tested.
6. The production deployment configuration and rollback path are reviewed.

No production deployment or database mutation is part of the staged migration workflow.
