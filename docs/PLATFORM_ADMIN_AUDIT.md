# Platform Admin Audit — Frontend

**Branch:** `dev` only  
**Scope:** Read-only source inventory and UX audit. No application source or data changed for this audit.

## Platform routes and pages

| Browser route | Page/component | Purpose | Who may use |
|---|---|---|---|
| `/platform/login` | `PlatformLogin.jsx` | Platform owner sign-in | Public sign-in form; successful access requires platform-admin identity |
| `/platform/reset-password` | `PlatformPasswordReset.jsx` | Platform password reset | Public with valid reset token |
| `/platform` | `PlatformDashboard.jsx` | Platform summary, schools, tiers and recent audit | Platform admin only |
| `/platform/operations` | `PlatformOperationsPage.jsx` | Applications, school registry, members, domains, feature orders and audit tabs | Platform admin only |
| `/platform/tiers` | `PlatformTiersPage.jsx` | Tier pricing and availability | Platform admin only |
| `/platform/billing` | `PlatformBillingPage.jsx` | Pending payment review, confirmation, trial extension, plan and school lifecycle actions | Platform admin only |
| `/platform/enrollment-snapshots` | `PlatformEnrollmentSnapshotsPage.jsx` | Historical enrollment approval | Platform admin only |
| `/account?scope=platform` | `AccountPage.jsx` | Shared account page linked from platform dashboard; platform-specific authorization/behavior must be verified | Platform admin session intended; route is shared with school workspace and needs explicit scope guard verification |

The routes are currently registered directly in `react-app/src/App.jsx`; platform pages do not share a platform layout or route-level protected parent. Each page performs its own session check, and several redirect to `/platform/login`. This duplication risks inconsistent expired-session and direct-refresh behavior.

## Existing platform components

- `PlatformDashboard.jsx`: standalone platform home and navigation.
- `PlatformOperationsPage.jsx`: one large multi-tab screen containing applications, schools, membership/domain/detail workflows, legacy feature orders and audit.
- `PlatformTiersPage.jsx`: standalone tier pricing/availability editor.
- `PlatformBillingPage.jsx`: standalone billing queue and lifecycle controls.
- `PlatformEnrollmentSnapshotsPage.jsx`: standalone historic enrollment approval.
- `PlatformLogin.jsx`, `PlatformPasswordReset.jsx`: platform authentication screens.
- Shared helpers: `services/platformApi.js`, `components/ConfirmDialog.jsx`, `components/RouteStatusPages.jsx`, global `WorkspaceToastHost.jsx` is school-workspace oriented and not consistently shared with platform screens.
- No reusable platform shell, navigation item, page header, status-chip, stat-card, skeleton, empty-state, error/retry or school-detail tab component is present.

## Existing API calls

Calls are made through `services/platformApi.js` (platform token/session) from:
- Dashboard: `/auth/me`, `/platform/schools?limit=100`, `/platform/tiers`, `/platform/audit-logs?limit=10`.
- Operations: `/platform/school-applications`, `/platform/schools`, `/platform/features`, `/platform/audit-logs`; school-specific `/platform/schools/:id`, `/memberships`, `/domains`, `/code-history`, `/enrollment-snapshots`, `/feature-orders`; existing writes for provisioning, application decisions, membership status, domains, features, school status, school-code rotation, enrollment snapshots and legacy feature-order decisions.
- Billing: `/platform/billing`; payment confirmation; trial extension; next-renewal plan changes; suspend/reactivate.
- Tiers: `/platform/tiers` read and update.
- Enrollment snapshots: school list and per-school snapshot read/approve.
- Authentication: platform login and password reset use platform auth endpoints through the same service.

## Existing route ownership and access

- Platform-only API calls must use the separate platform token and platform identity; school tokens must not be accepted.
- School workspace layout explicitly redirects platform admins away from school workspace routes.
- Platform routes themselves currently lack a single shared guard/layout in `App.jsx`. Every page has local token checks; route coverage and consistent denial behavior require automated verification.
- Shared `/account` route is potentially ambiguous because it is nested under school workspace, while platform dashboard links to `/account?scope=platform`. Confirm this link does not silently route a platform identity into a school-only guard.

## UX and functional findings

1. Each page has its own navigation/header. Dashboard has links to Billing, Tiers, Operations and Account; Operations has tabs and links; Billing, Tiers and snapshots each have separate headers. No consistent mobile bottom bar or desktop sidebar.
2. Dashboard uses “Tenant operations” language, which is developer jargon. The owner-facing language must say “Schools”.
3. Dashboard has no global search, owner attention queue, real billing totals or clear no-data states for unimplemented metrics.
4. Operations is a large single component with internal tabs; list/detail are not consistently separate URLs. The selected school detail appears within the school registry screen, which contributes to duplicate/fake-school card confusion.
5. Applications are reviewed inside Operations; duplicate checks, clear decision reasons, review counts and queue-first design need validation.
6. School management is incomplete relative to the requested school detail tabs. Membership and domain controls exist; a consolidated timeline, invoice list, activity, notes, and safer danger-zone flow need work.
7. Activity is displayed as raw action/entity data. It needs readable sentences, filters, search, raw event disclosure and export; stored audit events must remain unchanged.
8. Status labels and colors are not yet a single shared vocabulary. Several pages use independent Tailwind classes and ad-hoc status rendering.
9. Loading states are plain text rather than consistent skeletons; empty/error states and retry affordances differ.
10. The requested 360px/390px mobile layout, 44px tap targets, minimum 16px text, no horizontal overflow and screenshot evidence are not established for every platform screen.
11. Existing `ConfirmDialog` should be reused for write confirmations; avoid native `alert()`/`prompt()`. Reason-required dangerous actions need a typed-reason dialog and server-side validation.
12. Legacy feature-order UI in Operations risks appearing to be a second active payment path. Keep historical records distinguishable from subscription billing.

## Subscription/billing audit integration

See `docs/SUBSCRIPTION_AUDIT.md` in this repository and backend companion audit. The school billing page and platform payment queue already exist. Preserve immutable invoice snapshots, existing payment confirmation, one-time trial extension, next-renewal plan change and lifecycle suspension/reactivation. Do not create a second billing or subscription calculation path.

## Requested screens not yet present as distinct owner workflows

- Owner “Today” home with attention counts, verified key figures, recent sentences and global search.
- Separate searchable/sortable/paginated school registry and deep-linked school detail.
- Dedicated application review queue and dedicated platform activity log.
- School internal notes.
- Time-bounded pilot entitlement overrides, provider free-limit meter, and global/targeted scheduled announcement banner (only after confirming safe existing backend support).
- Read-only “view as school” support mode is explicitly not to be built; backend audit records its future design and risks.

## No-change statement

This phase-A audit changed documentation only. No route, component, API behavior, subscription record, school record, dependency or deployment was changed.
