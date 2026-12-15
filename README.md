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

Backend `main` contains the three-tier per-student billing foundation, and frontend PR #28 (three-tier subscription UI) is merged into frontend `main` as commit `a407cd43205b541e9c4d66fa9228bf4e6e3f0692`. The frontend source now includes the subscription UI changes. This does not by itself prove that every payment and lifecycle workflow is production-complete or that the latest source is deployed.

Legacy optional-feature UI and API references may remain in existing root/React migration code and should be treated as historical until each path is verified against the tier model. Backend legacy feature-order APIs are retired with HTTP 410; payment-proof submission/review and the complete subscription lifecycle are not fully production-operational yet.

## Release safety

- Preserve existing school data and legacy identifiers.
- Do not run production database migrations, seeds, resets or destructive schema operations as part of frontend documentation or UI work.
- Render is the active frontend hosting target while Vercel deployment capacity is rate-limited. The existing Render static site `Nextech Testing React` (`https://nextech-testing-react.onrender.com`) is connected to this repository's `main` branch, publishes `react-app/dist`, and has a `live` deploy for frontend `main` commit `1b325e20bf36b6477013664be2d866f887da983a`. This confirms a successful Render deploy, not completion of role-based/two-school browser E2E or production cutover. The separate Render static site `Nextech Testing` still tracks `nextech/platform-admin-portal`; do not treat it as the current `main` deployment.
- Do not claim a frontend deployment is complete solely because a CI build passes.
- Before switching the production entry point, complete role-based, two-school browser E2E and regression testing for authentication, student/staff workflows, attendance, assessment/results, reports/PDFs, communications and subscription flows.
- Keep Render `Nextech Testing React` as the current React-workspace testing deployment until the root-vs-React production entry point is explicitly finalized.
- Confirm the production deployment and rollback plan separately.
