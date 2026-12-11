import assert from 'node:assert/strict';
import test from 'node:test';
import { syntheticDailyBalances } from '../fixtures/daily-balances.js';

test('the fixture starts with an opening balance and carries end-of-day balances forward', () => {
  const balances = syntheticDailyBalances(new Date('2024-12-11T12:00:00Z'));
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
  const balances = syntheticDailyBalances(new Date('2024-12-31T12:00:00Z'));
  const monthlyBalances = balances
    .filter(({ date }) => date.endsWith('-20'))
    .map(({ balanceMinor }) => balanceMinor);

  assert.deepEqual(monthlyBalances.slice(0, 3), [101_100, 99_400, 100_100]);
  assert.equal(monthlyBalances.at(-1), 100_000);
});
