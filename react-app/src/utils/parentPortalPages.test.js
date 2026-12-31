import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const dashboard = await readFile(new URL('../pages/parent/ParentDashboard.jsx', import.meta.url), 'utf8');
const childPage = await readFile(new URL('../pages/parent/ParentChildPage.jsx', import.meta.url), 'utf8');
const parentApi = await readFile(new URL('../services/parentApi.js', import.meta.url), 'utf8');
const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
const chat = await readFile(new URL('../pages/parent/ParentChat.jsx', import.meta.url), 'utf8');

test('parent home uses live linked-school data and contains no mock-data imports', () => {
  assert.doesNotMatch(dashboard, /parentMockData|parentNotifications|linkedSchools/);
  assert.match(dashboard, /parentApi\.getSchoolLinks/);
  assert.match(dashboard, /parentApi\.getChildren/);
  assert.match(dashboard, /Waiting for the school to approve/);
  assert.match(dashboard, /reviewNote/);
  assert.match(dashboard, /Try again/);
  assert.match(dashboard, /setPhotoError\(friendlyParentError\(uploadError/);
});

test('child detail has results, attendance, notices and profile tabs', () => {
  for (const tab of ['Results', 'Attendance', 'Notices', 'Profile']) assert.match(childPage, new RegExp(tab));
  assert.match(childPage, /getStudentResultPeriods/);
  assert.match(childPage, /getStudentAttendance/);
  assert.match(childPage, /getStudentNotices/);
  assert.match(childPage, /getStudentResult/);
  assert.match(childPage, /Download result sheet/);
  assert.match(childPage, /Contact the school to change this photo/);
});

test('child selection is stored outside the URL and direct child route uses the saved selection', () => {
  assert.match(dashboard, /nextech_parent_selected_child/);
  assert.match(dashboard, /navigate\('\/parent\/children'\)/);
  assert.match(childPage, /nextech_parent_selected_child/);
  assert.doesNotMatch(dashboard, /navigate\('\/parent\/children\/[a-z0-9-]+/i);
  assert.match(app, /path="children"/);
});

test('parent API exposes only the scoped child and school reads needed by the portal', () => {
  assert.match(parentApi, /getStudentNotices/);
  assert.match(parentApi, /getStudentAttendance/);
  assert.match(parentApi, /getStudentResultPeriods/);
  assert.match(parentApi, /getStudentResult/);
  assert.match(parentApi, /getSchoolInfo/);
});

test('chat school selection survives refresh and plan errors use plain wording', () => {
  assert.match(chat, /nextech_parent_chat_school/);
  assert.match(chat, /Messaging is not included in this school/);
});

test('fees, school information and account pages are registered in the parent route map', () => {
  assert.match(app, /path="fees"/);
  assert.match(app, /path="school-information"/);
  assert.match(app, /path="account"/);
});
