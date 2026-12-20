function dateMonthsAgo(selectedDate, months) {
  const end = new Date(selectedDate);
  end.setUTCMonth(end.getUTCMonth() - months + 1, 0);
  end.setUTCDate(Math.min(selectedDate.getUTCDate(), end.getUTCDate()));
  return end.toISOString().slice(0, 10);
}

export function selectMonthlyBalances(dailyBalances, selectedDate, range = '13') {
  if (!dailyBalances.size) return [];

  // The server returns each account's daily history in chronological order.
  const firstDate = dailyBalances.keys().next().value;
  const limit = range === 'ytd' ? selectedDate.getUTCMonth() + 1
    : range === 'all' ? Infinity : Number(range);
  const points = [];
  for (let month = 0; month < limit; month += 1) {
    const date = dateMonthsAgo(selectedDate, month);
    if (date < firstDate) break;
    if (dailyBalances.has(date)) {
      points.push({ date, balanceMinor: dailyBalances.get(date) });
    }
  }
  return points.reverse();
}
