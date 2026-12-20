import { selectMonthlyBalances } from './monthly-balances.js';

const datePicker = document.querySelector('#report-date');
const rangePicker = document.querySelector('#time-range');
const viewPicker = document.querySelector('#chart-view');
const accountPicker = document.querySelector('#account-picker');
const accountOptions = document.querySelector('#account-options');
const status = document.querySelector('#report-status');
const retryButton = document.querySelector('#retry-report');
const chartContainer = document.querySelector('#report-chart');
const balanceFormat = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const accountDetails = new Map();
const lineColors = ['#437dc1', '#bf6035', '#32876d', '#9165b9', '#9d741b', '#c25582'];
let reportSeries;
let chart;
let syntheticReport = false;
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

function renderReport() {
  const selectedDate = datePicker.valueAsDate;
  if (!selectedDate || !datePicker.validity.valid) {
    chartContainer.hidden = true;
    status.textContent = 'Choose a report date.';
    return;
  }

  const separate = viewPicker.value === 'separate';
  const series = reportSeries[viewPicker.value];
  const plotted = series.map(({ dailyBalances, ...style }) => ({
    style,
    points: new Map(selectMonthlyBalances(dailyBalances, selectedDate, rangePicker.value)
      .map(({ date, balanceMinor }) => [date, balanceMinor])),
  }));
  const dates = [...new Set(plotted.flatMap(({ points }) => [...points.keys()]))].sort();
  chartContainer.hidden = dates.length === 0;
  if (dates.length === 0) {
    status.textContent = 'No account balances are available for this date range.';
    return;
  }

  status.textContent = syntheticReport ? 'Showing synthetic account balances.' : '';
  if (!chart) {
    // Keep the vertical scale stable as the selected day changes.
    let minBalance = Infinity;
    let maxBalance = -Infinity;
    for (const { dailyBalances } of series) {
      for (const balance of dailyBalances.values()) {
        minBalance = Math.min(minBalance, balance);
        maxBalance = Math.max(maxBalance, balance);
      }
    }

    chart = new window.Chart(chartContainer.querySelector('canvas'), {
      type: 'line',
      data: { datasets: [] },
      options: {
        animation: false,
        maintainAspectRatio: false,
        interaction: { mode: separate ? 'index' : 'nearest', intersect: false },
        plugins: {
          legend: { display: separate, onClick: null },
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
            ticks: {
              callback(value) {
                return this.getLabelForValue(value).slice(0, 7);
              },
            },
          },
          y: {
            suggestedMin: minBalance,
            suggestedMax: maxBalance,
            ticks: { callback: value => balanceFormat.format(value / 100) },
          },
        },
      },
    });
  }
  chart.data.labels = dates;
  chart.data.datasets = plotted.map(({ style, points }) => ({
    ...style,
    data: dates.map(date => points.get(date) ?? null),
  }));
  chart.update();
}

function resetChart() {
  chart?.destroy();
  chart = undefined;
  chartContainer.hidden = true;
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
  const combined = [{
    label: 'Combined total',
    borderColor: lineColors[0],
    dailyBalances: indexBalances(report.balances),
  }];
  const separate = report.accountBalances.map(({ accountId, balances }) => {
    const { name, index } = accountDetails.get(accountId);
    const colorCycle = Math.floor(index / lineColors.length);
    const color = lineColors[index % lineColors.length];
    return {
      label: name,
      borderColor: color,
      backgroundColor: color,
      borderDash: colorCycle ? [4 + 2 * colorCycle, 4] : [],
      dailyBalances: indexBalances(balances),
    };
  });
  return { combined, separate };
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
    syntheticReport = response.headers.get('X-Report-Source') === 'synthetic';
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
viewPicker.addEventListener('change', () => {
  savePreferences();
  if (reportSeries) {
    resetChart();
    renderReport();
  }
});
accountPicker.addEventListener('change', () => {
  const checked = accountOptions.querySelectorAll('input:checked');
  requestedAccountIds = Array.from(checked, input => input.value);
  savePreferences();
  loadReport();
});
retryButton.addEventListener('click', loadReport);
restorePreferences();
loadReport();
