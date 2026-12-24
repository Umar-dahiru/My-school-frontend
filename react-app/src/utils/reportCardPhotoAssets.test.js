import test from 'node:test';
import assert from 'node:assert/strict';
import { hydrateReportCardPhotos, assertVerificationLinks } from './reportCardPhotoAssets.js';

const photo = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';

test('hydrates only students whose roster says a photo exists', async () => {
  const records = [
    { student: { id: 'with-photo', hasPhoto: true, name: 'A' } },
    { student: { id: 'without-photo', hasPhoto: false, name: 'B' } },
  ];
  const requested = [];
  const result = await hydrateReportCardPhotos(records, async id => {
    requested.push(id);
    return { dataUrl: photo };
  });
  assert.deepEqual(requested, ['with-photo']);
  assert.equal(result[0].student.photoUrl, photo);
  assert.equal(result[1].student.photoUrl, undefined);
  assert.equal(records[0].student.photoUrl, undefined);
});

test('missing photo storage does not stop report generation', async () => {
  const records = [{ student: { id: 'missing', hasPhoto: true } }];
  const result = await hydrateReportCardPhotos(records, async () => {
    throw new Error('HTTP 404 at /students/missing/photo.');
  });
  assert.equal(result[0].student.photoUrl, undefined);
});

test('authentication expiry is not swallowed by optional photo loading', async () => {
  const records = [{ student: { id: 'student', hasPhoto: true } }];
  await assert.rejects(
    hydrateReportCardPhotos(records, async () => { throw new Error('Session expired. HTTP 401'); }),
    /HTTP 401/,
  );
});

test('verification QR requires a verification URL when enabled', () => {
  assert.throws(
    () => assertVerificationLinks([{ template: { features: { showQR: true } }, records: [{ student: { id: '1' } }] }]),
    /verification link was not returned/i,
  );
  assert.equal(assertVerificationLinks([
    { template: { features: { showQR: true } }, records: [{ verifyUrl: 'https://example.test/verify/token' }] },
  ]), true);
  assert.equal(assertVerificationLinks([
    { template: { features: { showQR: false } }, records: [{ student: { id: '1' } }] },
  ]), true);
});

test('does not request photos when the school photo setting is disabled', async () => {
  const records = [{ student: { id: 'private-photo', hasPhoto: true } }];
  let calls = 0;
  const result = await hydrateReportCardPhotos(records, async () => {
    calls += 1;
    return { dataUrl: photo };
  }, { enabled: false });
  assert.equal(calls, 0);
  assert.equal(result, records);
});
