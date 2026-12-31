# Subscription Renewal and Expiry — Frontend Audit

**Date:** 31 December 2026  
**Branch inspected:** dev  
**Scope:** Read-only frontend source inspection. No application code or subscription data was changed for this audit.

## Existing school-facing screen

The school route /subscriptions renders the School subscription page. It currently:

- Loads school settings, tier catalogue, current subscription and subscription history.
- Displays the current tier, stored status, academic year/term, trial end and paid-period end.
- Shows three tier cards and calculates a term quote using the backend.
- Shows the quoted student count, per-student price, minimum invoice and total.
- Shows subscription history with tier, period, student count, amount, status and created date.

It explicitly says payment submission is not available from this screen. It has no Renew button, invoices, payment reference, bank details, paid-submission state, receipts or lifecycle reminders.

The page formats dates using the browser's local timezone rather than explicitly using Africa/Lagos. It recognizes the stored status grace as read-only, but it does not calculate due-soon, days left, grace end or the final read-only date.

## Existing Platform Admin screens

- /platform/operations: school applications, school registry, membership administration, legacy feature-order/payment UI and audit trail.
- /platform/tiers: edit per-student tier prices, minimum invoices and availability.
- /platform/enrollment-snapshots: approve historic student-count snapshots.

There is no Platform Admin subscription billing queue, payment confirmation flow, trial extension, subscription plan change, billing suspension/reactivation action, or receipt view.

## Missing frontend work

- School-admin-only banner for trial, due soon, grace and read-only, with one Renew action.
- Billing page showing the invoice, payment reference, bank details/WhatsApp contact, waiting-for-confirmation state, payment history and downloadable receipts.
- Parent-facing paused-feature wording with no billing details.
- Teacher-facing ended-subscription wording with no prices.
- A Platform Admin billing queue with waiting payments first and confirmation-protected actions.
- Africa/Lagos date formatting and 360px layouts/screenshots for each state.
- Friendly handling of stable HTTP 402 subscription error codes.

## Related backend findings

The current database prices differ from the requested prices: development currently stores ₦150/₦300/₦500 per student, while the brief specifies ₦200/₦400/₦600. Minimums match. The backend audit in the companion repository records the full subscription, quote, middleware and database findings.

## No-change statement

No frontend source, route, dependency, build configuration, school data or subscription data was changed during this audit.
