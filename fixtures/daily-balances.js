// Amounts are in minor units. The late withdrawal varies by calendar month.
const incomeMinor = 25_000;
const midMonthWithdrawalMinor = 7_500;
const lateMonthWithdrawalsMinor = [
  16_400, 19_200, 16_800, 18_800, 16_300, 16_900,
  19_600, 16_300, 17_300, 18_400, 16_800, 17_200,
];
const checkingId = 'demo-checking';
const savingsId = 'demo-savings';

export function syntheticReport(today) {
  const accounts = [
    { id: checkingId, name: 'Demo checking', closed: false, offbudget: false },
    { id: savingsId, name: 'Demo savings', closed: false, offbudget: false },
  ];
  const changes = [];

  for (let offset = -35; offset <= 0; offset += 1) {
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 1));
    const month = monthStart.toISOString().slice(0, 7);
    const checkingOpening = offset === -35 ? 100_000 : 0;
    changes.push(
      { date: `${month}-05`, account: checkingId, changeMinor: checkingOpening + incomeMinor },
      { date: `${month}-12`, account: checkingId, changeMinor: -midMonthWithdrawalMinor },
      { date: `${month}-20`, account: checkingId, changeMinor: -lateMonthWithdrawalsMinor[monthStart.getUTCMonth()] },
    );
    if (offset >= -32) {
      const savingsDeposit = offset === -32 ? 50_000 : 1_000;
      changes.push({ date: `${month}-20`, account: savingsId, changeMinor: savingsDeposit });
    }
  }

  return { accounts, changes, defaultAccountId: checkingId };
}
