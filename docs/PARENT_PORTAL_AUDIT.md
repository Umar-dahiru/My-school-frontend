# Parent Portal and Admin Parents — Frontend Audit

**Branch inspected:** dev  
**Active app:** React under react-app/. Legacy vanilla app was not modified.  
**Phase:** A inventory; source review only. No code or deployment settings changed.

## Parent-facing route inventory

Routes are declared in react-app/src/App.jsx under ParentLayout. ParentLayout does not enforce a parent session.

| Path | Component | Audience | API / behavior | Current result |
|---|---|---|---|---|
| /parent | Redirect to /parent/dashboard | Parent | None | Redirects without session check |
| /parent/signup | ParentSignup | Public parent | POST /api/auth/parent-register | Exists; phone required; links to the shared /login screen, which defaults to Parent mode |
| /parent/login | ParentLogin | Parent | No API; redirects to shared /login with the existing state preserved | Alias works because /login defaults to Parent mode, but the route map is inconsistent |
| /parent/verify | ParentVerify | Parent | POST /api/auth/parent-verify-email | Exists; email comes from route state/sessionStorage; no resend action |
| /parent/forgot-password | ParentForgotPassword | Parent | POST /api/auth/forgot-parent-password | Exists; back link points to school /login |
| /parent/reset-password | ParentPasswordReset | Parent | POST /api/auth/reset-parent-password | Exists; token in query; success goes to shared /login, which defaults to Parent mode |
| /parent/link | ParentLinkSchool | Signed-in parent | GET /api/auth/parent-school-links; POST /api/auth/parent-school-link | Exists; no route guard; displays link status |
| /parent/dashboard | ParentDashboard | Signed-in parent | Parent links, child list, child photo GET/POST and parent photo manager | Partial: imports mock parent, school and notification data; API errors are swallowed |
| /parent/chat | ParentChat | Signed-in parent | Chat conversations/messages/realtime/read/block/report/preferences | API-backed; no parent route guard; deep link may depend on lost location.state.schoolId |
| Child detail | None | Parent | No child results/attendance/notices/profile flow | Missing |
| Fees | None | Parent | No fee API | Missing |
| Account | None | Parent | No parent account settings/sign-out API flow | Missing |
| School information | None | Parent | Dashboard notifications are mock data, not school notices | Missing |

### Parent layout and route behavior

- ParentLayout reads a parent name from sessionStorage but does not redirect unauthenticated users, check expiry, display an expired-session message or preserve a return-to URL.
- Navigation exposes only Home, Messages and Link a school.
- ParentLogin is a redirect to /login. Registration, verification and recovery pages also link to school login paths.
- App wildcard redirects all unknown routes to /login; there is no dedicated 404 or app-level error boundary found.
- react-app/vercel.json has an SPA rewrite to /index.html. The active preview is Render; this file does not prove Render has the rewrite. Previous progress says Render Dashboard rewrite /* → /index.html remains an owner dashboard action.
- ParentDashboard imports linkedSchools, parentNotifications, parentProfile and notificationTone from react-app/src/data/parentMockData.js. These supply the greeting, school selector, notifications and unread counts. API failures can leave mock UI visible.
- Dashboard child records are fetched from approved links, but each child-list failure is replaced with an empty array, making a failed request look like no children.
- Chat is API-backed but some school/conversation loading errors are swallowed. Direct links/refresh can lose selected school because navigation state is ephemeral.

## Admin Parents route inventory

| Path | Component | Audience | API | Current result |
|---|---|---|---|---|
| /parent-link-requests | ParentLinkRequestsPage inside SchoolWorkspaceLayout | School admin; target also requests office admin | GET /api/parent-links/requests; PATCH /api/parent-links/:id/decision | Only admin parent-related screen found. Shows requests and approve/reject actions; no reason field or confirmation |
| /parent-school-chat | ParentSchoolChatPage | Staff chat workspace | Parent-school chat APIs | Not a parent management screen |

- /parent-link-requests has no dedicated frontend role guard in App.jsx. Backend adminOnly + Tier 2 denies a teacher, but the frontend can render the screen and show a raw API error instead of a friendly access-denied page.
- No /parents, /parents/:id or equivalent admin parent list/detail route was found.
- No platform-admin parent-management route was found; platform admin should continue using existing platform tools only.

## Parent API client

File: react-app/src/services/parentApi.js.

- Account: createAccount, verifyAccount, login, requestPasswordReset, resetPassword.
- Links: requestSchoolLink, getSchoolLinks, getChildren.
- Photos: getStudentPhoto, uploadStudentPhoto, getProfilePhoto, uploadProfilePhoto, removeProfilePhoto.
- Chat: conversation list/start, messages, realtime token, send, read, block/unblock, report and preferences.
- Admin links: getLinkRequests and decideLinkRequest.

The client stores the parent session in sessionStorage.nextech_parent_session and uses a refresh-session flow. On refresh failure it clears the parent session but does not preserve the requested protected URL. The shared React bootstrap sets the global expiry redirect to /login (school login).

## Broken, incomplete and inconsistent behavior

1. Parent sign-in uses a shared /login screen that defaults to Parent mode. It works as an alias, but the canonical route and return-to behavior are inconsistent and need explicit tests.
2. No parent route guard; dashboard, link and chat routes can render without a parent session.
3. Dashboard combines real child links with mock parent/school/notification data; failures can be hidden.
4. No child detail route/tabs, results, attendance, child-class notices or profile page.
5. No Fees Coming soon page.
6. No parent account page for own profile photo, password/email/phone changes and sign-out.
7. No school information/term dates page.
8. No full Admin Parents area; only link requests exist.
9. Link request screen has approve/reject but no reason, confirmation, audit feedback or reliable parent outcome notification.
10. Loading/error/empty/retry states are not consistent; some errors are swallowed.
11. Wildcard is a login redirect rather than a 404; no error boundary.
12. Text-size audit incomplete; many parent/admin elements use text-xs/text-sm below the requested 16px baseline.
13. 360px/390px mobile layout, 44px targets, focus, contrast, horizontal overflow and slow-network behavior are unverified.
14. No browser crawler, direct-refresh tests, console capture or full page screenshots found.
15. Reset token is in the URL query from email; avoid console logging or URL persistence beyond required token consumption.
16. Labels and redirects are inconsistent: Reject vs Decline, parent links to school login, and dashboard school selector uses mock IDs while children use API data.

## Gap list

Parent Portal: dedicated parent login; role/session guards; return-to flow; remove mock data; explicit retry/error/empty states; real linked-child cards; child detail tabs; published result download/QR; attendance; notices; photo entitlement state; chat unavailable state/unread badge; fees placeholder; account controls; school information; proper 404/error boundary.

Admin Parents: parent list/search/filter/pagination; parent detail and activity; pending request queue with student cross-check; approve/decline reason and finality; unlink; enable/disable; reset email; resend verification; confirmation/audit; admin/office and teacher assigned-class read-only roles; explicit route matrix and guessed-ID tests.

## Hosting and proof status

- Vercel rewrite exists in react-app/vercel.json, but Render rewrite configuration has not been verified.
- No live API calls, external service calls, browser sessions, database writes or test accounts were used for this inventory.
- No proof yet for zero 5xx across identities, every page in loading/empty/error/success states, browser crawler, screenshots, accessibility or slow connection.
- The current portal and Admin Parents area are not complete enough to call done.

## LATER

Automated SMS/WhatsApp chat alerts; paid storage/hosting; student accounts; parent-to-parent messaging; fee collection/payment processing; platform-admin cross-school parent management outside existing platform tools.