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

// Comparisons use the full combined history, even for a short chart range.
export function summarizeBalances(dailyBalances, selectedDate, points) {
  const current = dailyBalances.get(dateMonthsAgo(selectedDate, 0));
  function compare(months) {
    const date = dateMonthsAgo(selectedDate, months);
    const previous = dailyBalances.get(date);
    if (previous === undefined || current === undefined) return null;
    const change = current - previous;
    return { date, previous, change, ratio: previous > 0 ? change / previous : null };
  }

  let lowest;
  let highest;
  for (const point of points) {
    if (!lowest || point.balanceMinor < lowest.balanceMinor) lowest = point;
    if (!highest || point.balanceMinor > highest.balanceMinor) highest = point;
  }
  return { current, month: compare(1), year: compare(12), lowest, highest };
}
