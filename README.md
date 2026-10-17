# SmartSchool Frontend (API version)

Plain HTML, CSS and JavaScript (ES modules). Everything is loaded from the backend API. The browser only stores the login token and your theme / sidebar choice.

## Run
1. Start the backend (see its README).
2. Set `API_URL` in `js/config.js` (for a hosted backend, use its address ending in `/api`).
3. Serve this folder with any static server, e.g. `python3 -m http.server 8080`.
4. Put this site's address in the backend's `CORS_ORIGIN`.

## What is new in this version
- Fixed sidebar (does not scroll with the page) with a close button, and Log out at the bottom.
- Icons on menus, buttons, stat cards and quick actions.
- Dashboard charts (doughnut and bar) built from backend data, plus Quick access buttons.
- Tables become stacked cards on phones, so nothing overflows.
- Administrators page (admin only) to add another admin.
- Report cards are now PDFs made by the backend: Preview, Print, Download. The old browser-built report card and print stylesheet are removed.

## Backend endpoints this frontend expects (new ones marked NEW)
- NEW `GET /reports/student/:id/pdf?year=&term=` and `GET /reports/class/:classId/pdf?year=&term=` return `application/pdf`.
- NEW `GET /admins`, `POST /admins {name,email,phone,password}`, `PATCH /admins/:id/status {status}`, `DELETE /admins/:id` (admin only).
- NEW extra fields on `GET /dashboard` (charts show only when present): `studentsByGender: [{gender,count}]`, `gradeDistribution: [{grade,count}]` (teachers get `gradeDistribution` for their own scores).
- All other endpoints are unchanged.

Until the backend has the NEW items, report PDFs, the Administrators page and the gender / grade charts will not work. Everything else keeps working.
