export function selectMonthlyBalances(dailyBalances, selectedDate) {
  const selectedDay = selectedDate.getUTCDate();
  const monthEnd = new Date(selectedDate);
  // Step backward from the first of next month to find each month's last day.
  monthEnd.setUTCDate(1);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);

  const points = [];
  for (let month = 0; month < 12; month += 1) {
    monthEnd.setUTCDate(0);
    const reportDate = new Date(monthEnd);
    reportDate.setUTCDate(Math.min(selectedDay, monthEnd.getUTCDate()));
    const date = reportDate.toISOString().split('T')[0];

    if (dailyBalances.has(date)) {
      points.push({ date, balanceMinor: dailyBalances.get(date) });
    }
    monthEnd.setUTCDate(1);
  }

  return points.reverse();
}
