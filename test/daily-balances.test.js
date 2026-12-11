import assert from 'node:assert/strict';
import test from 'node:test';
import { combineDailyBalances } from '../actual/balances.js';
import { syntheticReport } from '../fixtures/daily-balances.js';

test('the fixture starts with an opening balance and carries end-of-day balances forward', () => {
  const { changes, defaultAccountId } = syntheticReport(new Date('2024-12-11T12:00:00Z'));
  const balances = combineDailyBalances(changes, [defaultAccountId], '2024-12-11');
  const byDate = new Map(balances.map(({ date, balanceMinor }) => [date, balanceMinor]));

  assert.equal(balances[0].date, '2024-01-05');
  assert.equal(byDate.get('2024-01-04'), undefined);
  assert.equal(byDate.get('2024-01-05'), 125_000);
  assert.equal(byDate.get('2024-01-11'), 125_000);
  assert.equal(byDate.get('2024-01-12'), 117_500);
  assert.equal(byDate.get('2024-01-19'), 117_500);
  assert.equal(byDate.get('2024-01-20'), 101_100);
  assert.equal(byDate.get('2024-01-21'), 101_100);
  assert.equal(byDate.get('2024-02-29'), byDate.get('2024-02-28'));
  assert(balances.every(({ balanceMinor }) => Number.isSafeInteger(balanceMinor)));
});

test('balances on the same day rise and fall across months', () => {
  const { changes, defaultAccountId } = syntheticReport(new Date('2024-12-31T12:00:00Z'));
  const balances = combineDailyBalances(changes, [defaultAccountId], '2024-12-31');
  const monthlyBalances = balances
    .filter(({ date }) => date.endsWith('-20'))
    .map(({ balanceMinor }) => balanceMinor);

  assert.deepEqual(monthlyBalances.slice(0, 3), [101_100, 99_400, 100_100]);
  assert.equal(monthlyBalances.at(-1), 100_000);
});

test('the demo total starts when both accounts have history', () => {
  const { accounts, changes } = syntheticReport(new Date('2024-12-31T12:00:00Z'));
  const combined = combineDailyBalances(changes, accounts.map(({ id }) => id), '2024-12-31');

  assert.deepEqual(combined[0], { date: '2024-04-20', balanceMinor: 148_800 });
  assert.deepEqual(combined.at(-1), { date: '2024-12-31', balanceMinor: 158_000 });
});
