import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const list = await readFile(new URL('../pages/ParentsPage.jsx', import.meta.url), 'utf8');
const detail = await readFile(new URL('../pages/ParentDetailPage.jsx', import.meta.url), 'utf8');
const requests = await readFile(new URL('../pages/ParentLinkRequestsPage.jsx', import.meta.url), 'utf8');
const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
const workspace = await readFile(new URL('../components/SchoolWorkspaceLayout.jsx', import.meta.url), 'utf8');

test('teacher parent view calls only the assigned-class read route', () => {
  assert.match(list, /get\('\/parent-links\/class-parents'/);
  assert.match(list, /isTeacher/);
  assert.doesNotMatch(list, /post\(|patch\(/);
});

test('admin parent list supports search, filters and pagination', () => {
  assert.match(list, /get\('\/parent-links\/parents'/);
  assert.match(list, /pending/);
  assert.match(list, /approved/);
  assert.match(list, /no_linked_child/);
  assert.match(list, /Suspended account \(all schools\)/);
  assert.match(list, /Previous/);
  assert.match(list, /Next/);
});

test('parent detail supports link, unlink, reset and verification actions with confirmation', () => {
  assert.match(detail, /nextech_admin_selected_parent/);
  assert.match(detail, /eligible-students/);
  assert.match(detail, /parent-links/);
  assert.match(detail, /admin-parent-password-reset/);
  assert.match(detail, /admin-parent-resend-verification/);
  assert.match(detail, /Confirm/);
  assert.match(detail, /activity history/i);
  assert.doesNotMatch(detail, /type=["']password["']/i);
});

test('link request decisions require confirmation and optional decline reason', () => {
  assert.match(requests, /status: 'pending'/);
  assert.match(requests, /decision === 'rejected' \? reason\.trim\(\)/);
  assert.match(requests, /This decision is final/);
  assert.match(requests, /role="dialog"/);
  assert.doesNotMatch(requests, /parentApi/);
});

test('parents list and detail routes are registered in school workspace', () => {
  assert.match(app, /path="\/parents"/);
  assert.match(app, /path="\/parents\/detail"/);
  assert.match(workspace, /\['Parents', '\/parents', 'users'\]/);
});
