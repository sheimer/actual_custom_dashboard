// Match Actual's account balance: count split children and regular
// transactions, and exclude split parents and deleted transactions.
export async function readDailyChanges(api, accountId) {
  const { data } = await api.aqlQuery(api.q('transactions')
    .filter({ account: accountId, tombstone: false })
    .options({ splits: 'inline' })
    .groupBy('date')
    .select(['date', { changeMinor: { $sum: '$amount' } }])
    .orderBy('date'));

  return data;
}

export function expandDailyBalances(changes, through) {
  if (!changes.length || changes[0].date > through) {
    return [];
  }

  const date = new Date(`${changes[0].date}T00:00:00Z`);
  const lastDate = new Date(`${through}T00:00:00Z`);
  const balances = [];
  let balanceMinor = 0;
  let nextChange = 0;

  while (date <= lastDate) {
    const day = date.toISOString().slice(0, 10);
    if (changes[nextChange]?.date === day) {
      balanceMinor += changes[nextChange].changeMinor;
      nextChange += 1;
    }
    balances.push({ date: day, balanceMinor });
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return balances;
}
