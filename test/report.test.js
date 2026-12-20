import assert from 'node:assert/strict';
import test from 'node:test';
import { createActualReport, selectAccountIds } from '../actual/report.js';

test('restoring accounts keeps valid selections, including an explicit empty selection', () => {
  const accounts = [{ id: 'checking' }, { id: 'savings' }];
  assert.deepEqual(selectAccountIds(accounts, 'checking'), ['checking']);
  assert.deepEqual(selectAccountIds(accounts, 'missing'), []);
  assert.deepEqual(selectAccountIds(accounts, 'checking', [], true), []);
  assert.deepEqual(selectAccountIds(accounts, 'checking', ['old'], true), []);
  assert.deepEqual(selectAccountIds(accounts, 'checking', ['old', 'savings', 'savings'], true),
    ['savings']);
  assert.equal(selectAccountIds(accounts, 'checking', ['old', 'savings'], false), null);
});

test('concurrent loads share a failure and the next request retries', async t => {
  // A relative data directory fails validation before any network access.
  const report = createActualReport({
    ACTUAL_DATA_DIR: '.',
    ACTUAL_SERVER_URL: 'http://127.0.0.1:1',
    ACTUAL_PASSWORD: 'synthetic',
    ACTUAL_SYNC_ID: 'synthetic',
  });
  t.after(() => report.close());
  const first = report.load();
  assert.equal(report.load(), first);
  await assert.rejects(first, { message: 'Could not read the Actual report.' });
  const retry = report.load();
  assert.notEqual(retry, first);
  await assert.rejects(retry, { message: 'Could not read the Actual report.' });
});
