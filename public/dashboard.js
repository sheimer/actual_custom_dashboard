import { selectMonthlyBalances, summarizeBalances } from './monthly-balances.js';

const datePicker = document.querySelector('#report-date');
const rangePicker = document.querySelector('#time-range');
const viewPicker = document.querySelector('#chart-view');
const accountPicker = document.querySelector('#account-picker');
const accountOptions = document.querySelector('#account-options');
const status = document.querySelector('#report-status');
const retryButton = document.querySelector('#retry-report');
const reportPanel = document.querySelector('#report');
const currency = { style: 'currency', currency: 'EUR' };
const balanceFormat = new Intl.NumberFormat(undefined, currency);
const changeFormat = new Intl.NumberFormat(undefined, { ...currency, signDisplay: 'exceptZero' });
const percentFormat = new Intl.NumberFormat(undefined, {
  style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1,
});
const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const monthFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short', year: '2-digit', timeZone: 'UTC',
});
const accountDetails = new Map();
const darkMode = matchMedia('(prefers-color-scheme: dark)');
let reportSeries;
let chart;
let requestedAccountIds;
let reportRequest;

const preferenceKey = 'actual-custom-dashboard.balance-history';

function restorePreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey));
    if (!saved) return;
    if (Array.from(rangePicker.options).some(option => option.value === saved.range)) {
      rangePicker.value = saved.range;
    }
    if (saved.view === 'combined' || saved.view === 'separate') {
      viewPicker.value = saved.view;
    }
    if (Array.isArray(saved.accountIds) && saved.accountIds.every(id => typeof id === 'string')) {
      requestedAccountIds = saved.accountIds;
    }
  } catch {
    // Storage may be disabled or contain an unreadable preference.
  }
}

function savePreferences() {
  try {
    localStorage.setItem(preferenceKey, JSON.stringify({
      range: rangePicker.value,
      view: viewPicker.value,
      accountIds: requestedAccountIds,
    }));
  } catch {
    // The report remains usable when browser storage is unavailable.
  }
}

const today = new Date();
const year = today.getFullYear();
const month = String(today.getMonth() + 1).padStart(2, '0');
const day = String(today.getDate()).padStart(2, '0');

const localToday = `${year}-${month}-${day}`;
datePicker.value = localToday;
datePicker.max = localToday;

function showComparison(selector, comparison) {
  const tile = document.querySelector(selector);
  const value = tile.querySelector('strong');
  const percent = tile.querySelector('em');
  value.classList.toggle('positive', comparison?.change > 0);
  value.classList.toggle('negative', comparison?.change < 0);
  value.querySelector('span').textContent = comparison ? changeFormat.format(comparison.change / 100) : '—';
  percent.hidden = comparison?.ratio == null;
  percent.textContent = percent.hidden ? '' : percentFormat.format(comparison.ratio);
  const detail = tile.querySelector('small');
  if (comparison) {
    const time = document.createElement('time');
    time.dateTime = comparison.date;
    time.textContent = dateFormat.format(new Date(comparison.date));
    detail.replaceChildren(balanceFormat.format(comparison.previous / 100) + ' · ', time);
  } else {
    detail.textContent = 'No comparison available';
  }
}

function showSummary(selectedDate, points) {
  const summary = summarizeBalances(reportSeries.combined, selectedDate, points);
  const count = reportSeries.separate.length;
  document.querySelector('#current strong').textContent = summary.current === undefined
    ? '—' : balanceFormat.format(summary.current / 100);
  document.querySelector('#current small').textContent = summary.current === undefined
    ? 'No shared history' : `${dateFormat.format(selectedDate)} · ${count} ${count === 1 ? 'account' : 'accounts'}`;
  showComparison('#last-month', summary.month);
  showComparison('#last-year', summary.year);

  const footer = document.querySelector('footer');
  footer.hidden = points.length < 2;
  if (!footer.hidden) {
    for (const [index, point] of [summary.lowest, summary.highest].entries()) {
      const item = footer.children[index];
      item.querySelector('b').textContent = balanceFormat.format(point.balanceMinor / 100);
      const time = item.querySelector('time');
      time.dateTime = point.date;
      time.textContent = dateFormat.format(new Date(point.date));
    }
  }
}

function renderReport() {
  const selectedDate = datePicker.valueAsDate;
  if (!selectedDate || !datePicker.validity.valid) {
    reportPanel.hidden = true;
    status.textContent = 'Choose a report date up to today.';
    return;
  }

  const separate = viewPicker.value === 'separate';
  const select = balances => selectMonthlyBalances(balances, selectedDate, rangePicker.value);
  const combined = select(reportSeries.combined);
  const plotted = separate
    ? reportSeries.separate.map(({ dailyBalances, name, index }) => ({
        label: name, index, points: indexBalances(select(dailyBalances)),
      }))
    : [{ label: 'Combined total', index: 0, points: indexBalances(combined) }];
  const dates = [...new Set(plotted.flatMap(({ points }) => [...points.keys()]))].sort();
  reportPanel.hidden = dates.length === 0;
  if (dates.length === 0) {
    status.textContent = 'No account balances are available for this date range.';
    return;
  }

  status.textContent = '';
  showSummary(selectedDate, combined);
  document.querySelector('#period').textContent =
    dateFormat.formatRange(new Date(dates[0]), new Date(dates.at(-1)));
  drawChart(dates, plotted, separate);
}

function drawChart(dates, plotted, separate) {
  const colors = darkMode.matches
    ? ['#90adff', '#42ccba', '#ffb75c', '#ee98ce', '#c6a9ff', '#f59386']
    : ['#395ac8', '#0b877c', '#bb6709', '#a74389', '#7951bc', '#b74737'];
  if (!chart) {
    const styles = getComputedStyle(document.documentElement);
    const color = styles.getPropertyValue('--muted');
    const grid = styles.getPropertyValue('--rule');
    chart = new window.Chart(document.querySelector('canvas'), {
      type: 'line',
      data: { datasets: [] },
      options: {
        animation: false,
        maintainAspectRatio: false,
        interaction: { mode: separate ? 'index' : 'nearest', intersect: false },
        plugins: {
          legend: {
            align: 'start', onClick: null,
            labels: { color, usePointStyle: true, pointStyle: 'line', padding: 16 },
          },
          tooltip: {
            callbacks: {
              label: ({ dataset, parsed }) => {
                const balance = balanceFormat.format(parsed.y / 100);
                return separate ? `${dataset.label}: ${balance}` : balance;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color, maxRotation: 0, autoSkipPadding: 16,
              callback(value) {
                return monthFormat.format(new Date(this.getLabelForValue(value)));
              },
            },
          },
          y: {
            grid: { color: grid },
            border: { display: false },
            ticks: { color, maxTicksLimit: 7, precision: 0, callback: value => balanceFormat.format(value / 100) },
          },
        },
      },
    });
  }
  chart.data.labels = dates;
  chart.data.datasets = plotted.map(({ label, index, points }) => {
    const color = colors[index % colors.length];
    const cycle = Math.floor(index / colors.length);
    return {
      label,
      borderColor: color,
      borderDash: cycle ? [4 + 2 * cycle, 4] : [],
      backgroundColor: color + '18',
      fill: separate ? false : 'start',
      pointBackgroundColor: color,
      pointBorderWidth: 2,
      pointRadius: dates.length > 24 ? 1 : 3,
      data: dates.map(date => points.get(date) ?? null),
    };
  });
  chart.update();
}

function resetChart() {
  chart?.destroy();
  chart = undefined;
  reportPanel.hidden = true;
}

function showAccounts(accounts, checkedIds) {
  const selectedIds = new Set(checkedIds);
  accountDetails.clear();
  accountOptions.replaceChildren(...accounts.map(({ id, name, closed, offbudget }, index) => {
    accountDetails.set(id, { name, index });
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.value = id;
    check.checked = selectedIds.has(id);
    const label = document.createElement('label');
    label.append(check, name, closed ? ' (closed)' : '', offbudget ? ' (off-budget)' : '');
    return label;
  }));
  accountPicker.hidden = accounts.length === 0;
}

function indexBalances(balances) {
  return new Map(balances.map(({ date, balanceMinor }) => [date, balanceMinor]));
}

function prepareSeries(report) {
  return {
    combined: indexBalances(report.balances),
    separate: report.accountBalances.map(({ accountId, balances }) => ({
      ...accountDetails.get(accountId),
      dailyBalances: indexBalances(balances),
    })),
  };
}

async function loadReport() {
  const accountIds = requestedAccountIds;
  reportRequest?.abort();
  reportRequest = new AbortController();
  const { signal } = reportRequest;

  reportSeries = undefined;
  resetChart();
  retryButton.hidden = true;
  const restore = accountDetails.size === 0;
  if (!restore && accountIds?.length === 0) {
    status.textContent = 'Select at least one account.';
    return;
  }

  status.textContent = 'Loading account balances…';

  try {
    const options = accountIds ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountIds, restore }),
      signal,
    } : { signal };
    const response = await fetch(`./api/report?through=${localToday}`, options);
    if (!response.ok) {
      throw new Error('Could not load account balances.');
    }
    const report = await response.json();
    if (signal.aborted) {
      return;
    }

    document.querySelector('#sample').hidden = response.headers.get('X-Report-Source') !== 'synthetic';
    if (report.accounts) {
      showAccounts(report.accounts, report.accountIds);
      if (accountIds) {
        requestedAccountIds = report.accountIds;
        savePreferences();
      }
      if (report.accountIds.length === 0) {
        status.textContent = report.accounts.length ? 'Select at least one account.' : 'No accounts are available.';
        return;
      }
    }
    reportSeries = prepareSeries(report);
    renderReport();
  } catch {
    if (signal.aborted) {
      return;
    }
    reportSeries = undefined;
    resetChart();
    status.textContent = 'Could not load account balances.';
    retryButton.hidden = false;
  }
}

function redrawReport() {
  if (reportSeries) {
    renderReport();
  }
}
datePicker.addEventListener('change', redrawReport);
rangePicker.addEventListener('change', () => {
  savePreferences();
  redrawReport();
});
function rebuildChart() {
  resetChart();
  redrawReport();
}
viewPicker.addEventListener('change', () => {
  savePreferences();
  rebuildChart();
});
darkMode.addEventListener('change', rebuildChart);
accountPicker.addEventListener('change', () => {
  const checked = accountOptions.querySelectorAll('input:checked');
  requestedAccountIds = Array.from(checked, input => input.value);
  savePreferences();
  loadReport();
});
retryButton.addEventListener('click', loadReport);
restorePreferences();
loadReport();
