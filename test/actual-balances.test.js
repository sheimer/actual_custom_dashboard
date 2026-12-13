import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import * as actual from '@actual-app/api';
import { combineDailyBalances, dailyBalancesByAccount, readDailyChanges } from '../actual/balances.js';

test('daily balances match Actual in an isolated budget', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'actual-dashboard-test-'));
  try {
    const client = await actual.init({ dataDir, verbose: false });
    await client.send('create-budget', { budgetName: 'Synthetic balance test', avoidUpload: true });

    const account = await actual.createAccount({ name: 'Report account' }, 10000);
    const otherAccount = await actual.createAccount({ name: 'Other account' });
    const emptyAccount = await actual.createAccount({ name: 'Empty account' });
    const [openingBalance] = await actual.getTransactions(account);
    await actual.updateTransaction(openingBalance.id, { date: '2024-02-27' });
    await actual.addTransactions(account, [
      { date: '2024-02-29', amount: 1500 },
      {
        date: '2024-02-29',
        amount: -11500,
        subtransactions: [{ amount: -7500 }, { amount: -4000 }],
      },
      { date: '2024-03-01', amount: 100 },
      { date: '2024-03-03', amount: 5000 },
    ]);
    await actual.addTransactions(otherAccount, [{ date: '2024-02-29', amount: 750 }]);
    const [deleted] = await actual.getTransactions(account, '2024-03-01', '2024-03-01');
    await client.send('transactions-batch-update', { deleted: [{ id: deleted.id }] });
    assert.deepEqual(await actual.getTransactions(account, '2024-03-01', '2024-03-01'), []);
    const transferPayee = (await actual.getPayees()).find(payee => payee.transfer_acct === otherAccount);
    await actual.addTransactions(account, [
      { date: '2024-03-02', amount: -200, payee: transferPayee.id },
    ], { runTransfers: true });

    const changes = await readDailyChanges(actual);
    const daily = combineDailyBalances(changes, [account], '2024-03-02');
    assert.deepEqual(daily, [
      { date: '2024-02-27', balanceMinor: 10000 },
      { date: '2024-02-28', balanceMinor: 10000 },
      { date: '2024-02-29', balanceMinor: 0 },
      { date: '2024-03-01', balanceMinor: 0 },
      { date: '2024-03-02', balanceMinor: -200 },
    ]);
    assert.deepEqual(combineDailyBalances(changes, [account], '2024-02-26'), []);
    for (const { date, balanceMinor } of daily) {
      assert.equal(await actual.getAccountBalance(account, new Date(`${date}T12:00:00`)), balanceMinor);
    }

    const combined = combineDailyBalances(changes, [account, otherAccount, account], '2024-03-02');
    assert.deepEqual(combined, [
      { date: '2024-02-29', balanceMinor: 750 },
      { date: '2024-03-01', balanceMinor: 750 },
      { date: '2024-03-02', balanceMinor: 750 },
    ]);
    assert.equal(await actual.getAccountBalance(otherAccount, new Date('2024-03-02T12:00:00')), 950);
    assert.deepEqual(combineDailyBalances(changes, [account, emptyAccount], '2024-03-02'), []);
    assert.deepEqual(combineDailyBalances(changes, [], '2024-03-02'), []);

    assert.deepEqual(dailyBalancesByAccount(changes, [account, otherAccount, emptyAccount], '2024-03-02'), [
      { accountId: account, balances: daily },
      {
        accountId: otherAccount,
        balances: [
          { date: '2024-02-29', balanceMinor: 750 },
          { date: '2024-03-01', balanceMinor: 750 },
          { date: '2024-03-02', balanceMinor: 950 },
        ],
      },
      { accountId: emptyAccount, balances: [] },
    ]);
  } finally {
    try {
      await actual.shutdown();
    } finally {
      await rm(dataDir, { recursive: true, force: true });
    }
  }
});

test('the 11th and 12th include each ledger day exactly once', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'actual-cutoff-'));
  t.after(async () => {
    try {
      await actual.shutdown();
    } finally {
      await rm(dataDir, { recursive: true, force: true });
    }
  });
  const client = await actual.init({ dataDir, verbose: false });
  await client.send('create-budget', { budgetName: 'Synthetic cutoffs', avoidUpload: true });
  const cash = await actual.createAccount({ name: 'Cash' });
  const savings = await actual.createAccount({ name: 'Savings' });
  const transfer = (await actual.getPayees()).find(payee => payee.transfer_acct === savings);
  await actual.addTransactions(cash, [
    { date: '2024-11-10', amount: 1000 },
    { date: '2024-11-11', amount: -300, subtransactions: [{ amount: -101 }, { amount: -199 }] },
    { date: '2024-11-11', amount: -700, payee: transfer.id },
    { date: '2024-11-12', amount: 23 },
    { date: '2024-11-13', amount: 9999 },
  ], { runTransfers: true });
  await actual.addTransactions(savings, [{ date: '2024-11-12', amount: 450 }]);
  const [deleted] = await actual.getTransactions(savings, '2024-11-12', '2024-11-12');
  await client.send('transactions-batch-update', { deleted: [{ id: deleted.id }] });

  const changes = await readDailyChanges(actual);
  for (const [date, expected] of [['2024-11-11', [0, 700]], ['2024-11-12', [23, 700]]]) {
    const ids = [cash, savings];
    const series = dailyBalancesByAccount(changes, ids, date);
    for (const [index, id] of ids.entries()) {
      const cutoff = new Date(`${date}T00:00:00`);
      const balanceMinor = await actual.getAccountBalance(id, cutoff);
      assert.equal(balanceMinor, expected[index]);
      assert.deepEqual(series[index].balances.at(-1), { date, balanceMinor });
    }
    assert.deepEqual(combineDailyBalances(changes, ids, date).at(-1), {
      date, balanceMinor: expected[0] + expected[1],
    });
  }
});
