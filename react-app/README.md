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
