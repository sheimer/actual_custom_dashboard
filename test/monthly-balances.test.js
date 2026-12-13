import assert from 'node:assert/strict';
import test from 'node:test';
import { selectMonthlyBalances } from '../public/monthly-balances.js';

test('uses the last available calendar day in shorter months', () => {
  for (const [year, lastDay] of [[2023, 28], [2024, 29]]) {
    const balances = new Map([
      [`${year}-01-31`, 100],
      [`${year}-02-${lastDay}`, 0],
      [`${year}-03-31`, -100],
    ]);

    assert.deepEqual(selectMonthlyBalances(balances, new Date(`${year}-03-31`)), [
      { date: `${year}-01-31`, balanceMinor: 100 },
      { date: `${year}-02-${lastDay}`, balanceMinor: 0 },
      { date: `${year}-03-31`, balanceMinor: -100 },
    ]);
  }
});

test('uses at most twelve months in order, and omits days before account history', () => {
  const dates = [
    '2023-12-11',
    '2024-01-11', '2024-02-11', '2024-03-11', '2024-04-11',
    '2024-05-11', '2024-06-11', '2024-07-11', '2024-08-11',
    '2024-09-11', '2024-10-11', '2024-11-11', '2024-12-11',
  ];
  const selectedDate = new Date('2024-12-11');
  const balances = new Map(dates.map(date => [date, 100]));
  assert.deepEqual(selectMonthlyBalances(balances, selectedDate).map(point => point.date),
    dates.slice(1));

  const recentBalances = new Map(dates.slice(-4).map(date => [date, 100]));
  assert.deepEqual(selectMonthlyBalances(recentBalances, selectedDate).map(point => point.date),
    dates.slice(-4));
  assert.deepEqual(selectMonthlyBalances(recentBalances, new Date('2024-08-11')), []);
});

test('switching from the 11th to the 12th selects the same day across a year boundary', () => {
  const balances = new Map([
    ['2024-12-11', 0], ['2024-12-12', 23],
    ['2025-01-11', 700], ['2025-01-12', 723],
  ]);
  assert.deepEqual(selectMonthlyBalances(balances, new Date('2025-01-11')), [
    { date: '2024-12-11', balanceMinor: 0 },
    { date: '2025-01-11', balanceMinor: 700 },
  ]);
  assert.deepEqual(selectMonthlyBalances(balances, new Date('2025-01-12')), [
    { date: '2024-12-12', balanceMinor: 23 },
    { date: '2025-01-12', balanceMinor: 723 },
  ]);
});
