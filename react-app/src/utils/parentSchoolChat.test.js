import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const parentApi = await readFile(new URL('../services/parentApi.js', import.meta.url), 'utf8');
const parentScreen = await readFile(new URL('../pages/parent/ParentChat.jsx', import.meta.url), 'utf8');
const staffScreen = await readFile(new URL('../pages/ParentSchoolChatPage.jsx', import.meta.url), 'utf8');
const app = await readFile(new URL('../App.jsx', import.meta.url), 'utf8');
const realtimeHook = await readFile(new URL('../hooks/useParentSchoolChatRealtime.js', import.meta.url), 'utf8');

test('parent chat uses authenticated API methods rather than mock conversation data', () => {
  assert.match(parentApi, /getChatConversations/);
  assert.match(parentApi, /startChatConversation/);
  assert.match(parentApi, /getChatMessages/);
  assert.match(parentApi, /sendChatMessage/);
  assert.doesNotMatch(parentScreen, /parentMockData/);
  assert.match(parentScreen, /parentApi\.getSchoolLinks/);
  assert.match(parentScreen, /parentApi\.sendChatMessage/);
});

test('parent and staff screens enforce the plain-text message length in the UI', () => {
  assert.match(parentScreen, /maxLength=\{2000\}/);
  assert.match(parentScreen, /draft\.trim\(\)\.length > 2000/);
  assert.match(staffScreen, /maxLength=\{2000\}/);
  assert.match(staffScreen, /body\.length > 2000/);
});

test('staff chat is routed inside the authenticated school workspace', () => {
  assert.match(app, /ParentSchoolChatPage/);
  assert.match(app, /path="\/parent-school-chat"/);
  assert.match(staffScreen, /savedUser\(\)/);
  assert.match(staffScreen, /parent-school-chat\/schools/);
});

test('chat screens do not expose message deletion controls', () => {
  assert.doesNotMatch(parentScreen, /deleteMessage|router\.delete|method:\s*['"]DELETE['"]/i);
  assert.doesNotMatch(staffScreen, /deleteMessage|router\.delete|method:\s*['"]DELETE['"]/i);
});

test('parent and staff chat use the signed Durable Object relay with visible-tab polling fallback', () => {
  assert.match(parentApi, /getChatRealtimeToken/);
  assert.match(parentScreen, /useParentSchoolChatRealtime/);
  assert.match(staffScreen, /useParentSchoolChatRealtime/);
  assert.match(realtimeHook, /new WebSocket\(url\)/);
  assert.match(realtimeHook, /fetchMessages\(lastMessageId\)/);
  assert.match(realtimeHook, /updateCursor\(payload\.message\)/);
  assert.match(parentApi, /getChatMessages\(schoolId, conversationId, afterId\)/);
  assert.match(realtimeHook, /setInterval\(pollOnce, socketReady \? 30000 : 20000\)/);
  assert.match(realtimeHook, /if \(disposed \|\| document\.hidden\) return/);
  assert.match(realtimeHook, /socketReady \? 30000 : 20000/);
  assert.match(realtimeHook, /visibilitychange/);
  assert.match(realtimeHook, /new Map\(\(current \|\| \[\]\)\.map\(item => \[String\(item\.id\), item\]\)\)/);
});

test('chat stage four screens expose reporting, blocking, unread badges and quiet-hours preferences', () => {
  assert.match(parentApi, /markChatRead/);
  assert.match(parentApi, /blockChatConversation/);
  assert.match(parentApi, /reportChatMessage/);
  assert.match(parentScreen, /unreadCount/);
  assert.match(parentScreen, /Block conversation/);
  assert.match(parentScreen, /Report/);
  assert.match(parentScreen, /Save quiet hours/);
  assert.match(staffScreen, /unreadCount/);
  assert.match(staffScreen, /Block conversation/);
  assert.match(staffScreen, /Report/);
  assert.match(staffScreen, /Save quiet hours/);
  assert.match(staffScreen, /reviewReport/);
});
