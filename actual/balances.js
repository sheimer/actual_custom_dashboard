// Match Actual's account balance: count split children and regular
// transactions, and exclude split parents and deleted transactions.
export async function readDailyChanges(api) {
  const { data } = await api.aqlQuery(api.q('transactions')
    .filter({ tombstone: false })
    .options({ splits: 'inline' })
    .groupBy(['date', 'account'])
    .select(['date', 'account', { changeMinor: { $sum: '$amount' } }])
    .orderBy('date'));

  return data;
}

export function combineDailyBalances(changes, accountIds, through) {
  const selected = new Set(accountIds);
  const started = new Set();
  const changesByDate = new Map();
  let firstCommonDate;

  for (const { account, date, changeMinor } of changes) {
    if (date > through) {
      break;
    }
    if (selected.has(account)) {
      started.add(account);
      if (started.size === selected.size) {
        firstCommonDate ??= date;
      }
      changesByDate.set(date, (changesByDate.get(date) ?? 0) + changeMinor);
    }
  }
  if (!firstCommonDate) {
    return [];
  }

  const date = new Date(`${firstCommonDate}T00:00:00Z`);
  const lastDate = new Date(`${through}T00:00:00Z`);
  const dailyChanges = changesByDate.entries();
  let nextChange = dailyChanges.next();
  const balances = [];
  let balanceMinor = 0;

  while (date <= lastDate) {
    const day = date.toISOString().slice(0, 10);
    // Include earlier activity in the opening total on the first shared day.
    while (!nextChange.done && nextChange.value[0] <= day) {
      balanceMinor += nextChange.value[1];
      nextChange = dailyChanges.next();
    }
    balances.push({ date: day, balanceMinor });
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return balances;
}

export function dailyBalancesByAccount(changes, accountIds, through) {
  const changesByAccount = new Map(accountIds.map(id => [id, []]));
  for (const change of changes) {
    if (change.date > through) {
      break;
    }
    changesByAccount.get(change.account)?.push(change);
  }

  return Array.from(changesByAccount, ([accountId, accountChanges]) => ({
    accountId,
    balances: combineDailyBalances(accountChanges, [accountId], through),
  }));
}
