import assert from 'node:assert/strict';
import test from 'node:test';
import { selectMonthlyBalances, summarizeBalances } from '../public/monthly-balances.js';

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

test('includes last December by default and omits days before account history', () => {
  const dates = [
    '2023-12-11',
    '2024-01-11', '2024-02-11', '2024-03-11', '2024-04-11',
    '2024-05-11', '2024-06-11', '2024-07-11', '2024-08-11',
    '2024-09-11', '2024-10-11', '2024-11-11', '2024-12-11',
  ];
  const selectedDate = new Date('2024-12-11');
  const balances = new Map(dates.map(date => [date, 100]));
  assert.deepEqual(selectMonthlyBalances(balances, selectedDate).map(point => point.date), dates);
  assert.deepEqual(selectMonthlyBalances(balances, selectedDate, '12').map(point => point.date),
    dates.slice(1));

  const recentBalances = new Map(dates.slice(-4).map(date => [date, 100]));
  assert.deepEqual(selectMonthlyBalances(recentBalances, selectedDate).map(point => point.date),
    dates.slice(-4));
  assert.deepEqual(selectMonthlyBalances(recentBalances, new Date('2024-08-11')), []);
});

test('every range ends at the selected month, even with later data', () => {
  const dates = Array.from({ length: 30 }, (_, i) =>
    new Date(Date.UTC(2023, i, 20)).toISOString().slice(0, 10));
  const balances = new Map(dates.map((date, i) => [date, i]));
  const reportDate = new Date('2025-03-20');
  for (const range of ['3', '6', '12', '13', '24', 'ytd', 'all']) {
    const count = range === 'all' ? 27 : range === 'ytd' ? 3 : Number(range);
    const points = selectMonthlyBalances(balances, reportDate, range);
    assert.deepEqual(points.map(point => point.date), dates.slice(27 - count, 27), range);
  }
  assert.equal(selectMonthlyBalances(balances, new Date('2025-01-20'), 'ytd').length, 1);
  assert.deepEqual(selectMonthlyBalances(new Map(), reportDate, 'all'), []);
  assert.deepEqual(selectMonthlyBalances(balances, new Date('2022-12-20'), 'all'), []);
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

test('comparisons use the report day outside the range, extremes use only plotted totals', () => {
  const daily = new Map([
    ['2023-03-31', 400], ['2024-01-31', 125], ['2024-02-28', -900],
    ['2024-02-29', 100], ['2024-03-31', 125], ['2024-04-30', 900],
  ]);
  const date = new Date('2024-03-31');
  const points = selectMonthlyBalances(daily, date, '3');
  assert.deepEqual(summarizeBalances(daily, date, points), {
    current: 125,
    month: { date: '2024-02-29', previous: 100, change: 25, ratio: 0.25 },
    year: { date: '2023-03-31', previous: 400, change: -275, ratio: -0.6875 },
    lowest: { date: '2024-02-29', balanceMinor: 100 },
    highest: { date: '2024-01-31', balanceMinor: 125 },
  });
});

test('zero and negative baselines show amounts only and missing history stays unavailable', () => {
  const daily = new Map([['2023-02-28', -20], ['2024-01-29', 0], ['2024-02-29', 0]]);
  const date = new Date('2024-02-29');
  const summary = summarizeBalances(daily, date, selectMonthlyBalances(daily, date));
  assert.equal(summary.current, 0);
  assert.deepEqual(summary.month, { date: '2024-01-29', previous: 0, change: 0, ratio: null });
  assert.deepEqual(summary.year, { date: '2023-02-28', previous: -20, change: 20, ratio: null });
  const early = new Date('2023-02-28');
  assert.equal(summarizeBalances(daily, early, selectMonthlyBalances(daily, early)).month, null);
  assert.deepEqual(summarizeBalances(new Map(), date, []), {
    current: undefined, month: null, year: null, lowest: undefined, highest: undefined,
  });
});
