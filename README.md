# Nextech SMS — Frontend Repository

This repository currently contains two frontend tracks. They are **not interchangeable**:

1. **Root application (current repository entry point):** the existing vanilla HTML, CSS and JavaScript application using ES modules. It is the application served from the repository root today.
2. **React migration workspace:** `react-app/` contains a staged React 18 + Vite + Tailwind migration. It has its own package.json and development/build commands. It has not replaced the root application entry point.

Do not describe the root application as React or assume the staged React workspace is the deployed frontend.

## Root application

The root app is static HTML/CSS/JavaScript. Serve the repository root with a static web server or the configured hosting platform. There is no root-level npm build command.

The shared API base URL is selected in `js/config.js`:
- Legacy school hostnames route to the legacy Render API.
- Other hostnames, including the Nextech SMS deployment, route to the Cloudflare Worker API at `https://nextech-sms-api.umardahiru749.workers.dev/api`.

Keep CORS configuration aligned with the actual frontend origin in the backend environment. Do not place credentials or secrets in frontend files.

## React migration workspace

From the repository root, run these commands: `cd react-app`, `npm install`, `npm run dev`, `npm run build`, or `npm run preview`.

The React workspace is a migration target, not the root production entry point. Its own README documents its current routes and migration boundaries. Keep its package/dependency changes scoped to `react-app/`.

## Billing and backend compatibility

Backend `main` now contains the three-tier per-student billing foundation. The frontend subscription UI change is tracked separately in [PR #28](https://github.com/Umar-dahiru/My-school-frontend/pull/28), which remains open and unmerged as of 15 December 2026. Therefore, do not assume the root frontend currently presents or fully supports the new three-tier subscription workflow.

The legacy optional-feature UI and API references may remain in existing root/React migration code until the frontend transition is merged and verified. Backend legacy feature-order APIs are retired with HTTP 410; the new billing/payment lifecycle is not fully production-operational yet.

## Release safety

- Preserve existing school data and legacy identifiers.
- Do not run production database migrations, seeds, resets or destructive schema operations as part of frontend documentation or UI work.
- Do not claim a frontend deployment is complete solely because a CI build passes.
- Before switching the production entry point, complete role-based, two-school browser E2E and regression testing for authentication, student/staff workflows, attendance, assessment/results, reports/PDFs, communications and subscription flows.
- Confirm the production deployment and rollback plan separately.
