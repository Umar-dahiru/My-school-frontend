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

Items 1–4 are complete. Item 5 is blocked pending owner-run non-disclosing HMAC fingerprints; provider APIs expose names but not secret values. Item 6 is complete: the three approved legacy Render services remain suspended; `smartschool-api`, `ibno-abbas-backend-testing` and the React testing service remain active. Item 7 audit: backend `npm audit` reported zero vulnerabilities (CI `51969367322`); React frontend audit reported 8 findings (2 critical, 4 high, 2 moderate) (CI `51969701744`). All critical/high fixes offered by npm require major upgrades, except `xlsx` which has no fix; no dependency changes were made. Item 8 README branch references now correctly identify `dev`; the Render `/*` → `/index.html` Rewrite is still pending an owner dashboard action because the connected Render tools do not expose route updates and the service is not Blueprint-managed. Backend progress commit `6b8606075bbdc8c4c7bbd5f0aad6172480fc2658`. The ordered checklist and current status of items 1–10 are maintained in the backend repository's `PROGRESS.md`.

## Rules

- Work only on `dev`; never touch `main`.
- Only improve the React workspace under `react-app/`; leave the old vanilla application untouched.
- Preserve existing tests and assertions. No new dependencies or paid services without owner approval.
- Do not claim live browser verification from a successful build or deployment alone.
- Keep the four report templates and their existing PDF data contract intact.
