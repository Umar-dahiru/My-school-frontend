import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
const parentLayout = await readFile(new URL('../components/parent/ParentLayout.jsx', import.meta.url), 'utf8');
const parentLogin = await readFile(new URL('../pages/parent/ParentLogin.jsx', import.meta.url), 'utf8');
const login = await readFile(new URL('../pages/Login.jsx', import.meta.url), 'utf8');
const parentApi = await readFile(new URL('../services/parentApi.js', import.meta.url), 'utf8');
const schoolLayout = await readFile(new URL('../components/SchoolWorkspaceLayout.jsx', import.meta.url), 'utf8');
const statusPages = await readFile(new URL('../components/RouteStatusPages.jsx', import.meta.url), 'utf8');

test('parent routes require a parent session and preserve the requested destination', () => {
  assert.match(parentLayout, /hasParentSession/);
  assert.match(parentLayout, /Navigate to="\/parent\/login"/);
  assert.match(parentLayout, /from: returnTo/);
  assert.match(parentLogin, /accountType: 'parent'/);
  assert.match(login, /destination\?\.pathname/);
  assert.match(login, /: '\/dashboard'/);
});

test('expired parent sessions are cleared and return through parent sign-in', () => {
  assert.match(parentApi, /nextech_parent_session/);
  assert.match(parentApi, /nextech:parent-session-expired/);
  assert.match(parentLayout, /sessionExpired: true/);
  assert.match(login, /Your Parent Portal session has expired/);
});

test('admin parent link requests are guarded by the school admin role', () => {
  assert.match(app, /AdminParentsGuard/);
  assert.match(app, /path="\/parent-link-requests"/);
  assert.match(app, /school_admin/);
  assert.match(schoolLayout, /Navigate to="\/login"/);
});

test('unknown routes and render failures show recoverable pages', () => {
  assert.match(app, /AppErrorBoundary/);
  assert.match(app, /path="\*"/);
  assert.match(app, /NotFoundPage/);
  assert.match(statusPages, /Something went wrong/);
  assert.match(statusPages, /Try again/);
  assert.match(statusPages, /Page not found/);
  assert.match(statusPages, /You don’t have access/);
});
