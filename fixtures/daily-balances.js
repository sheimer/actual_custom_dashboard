// Amounts are in minor units. The late withdrawal varies by calendar month.
const incomeMinor = 25_000;
const midMonthWithdrawalMinor = 7_500;
const lateMonthWithdrawalsMinor = [
  16_400, 19_200, 16_800, 18_800, 16_300, 16_900,
  19_600, 16_300, 17_300, 18_400, 16_800, 17_200,
];

// Generate demo history relative to today so the default date has data.
export function syntheticDailyBalances(today) {
  const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11, 5));
  const lastDate = new Date(today);
  // Include tomorrow in UTC for browsers whose local date is already ahead.
  lastDate.setUTCDate(lastDate.getUTCDate() + 1);
  let balanceMinor = 100_000;
  const dailyBalances = [];

  while (date <= lastDate) {
    switch (date.getUTCDate()) {
      case 5:
        balanceMinor += incomeMinor;
        break;
      case 12:
        balanceMinor -= midMonthWithdrawalMinor;
        break;
      case 20:
        balanceMinor -= lateMonthWithdrawalsMinor[date.getUTCMonth()];
        break;
    }
    dailyBalances.push({ date: date.toISOString().slice(0, 10), balanceMinor });
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return dailyBalances;
}
