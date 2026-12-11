import { selectMonthlyBalances } from './monthly-balances.js';

const datePicker = document.querySelector('#report-date');
const accountPicker = document.querySelector('#account-picker');
const accountOptions = document.querySelector('#account-options');
const status = document.querySelector('#report-status');
const retryButton = document.querySelector('#retry-report');
const chartContainer = document.querySelector('#report-chart');
const balanceFormat = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
let dailyBalances;
let chart;
let syntheticReport = false;
let requestedAccountIds;
let reportRequest;

const today = new Date();
const year = today.getFullYear();
const month = String(today.getMonth() + 1).padStart(2, '0');
const day = String(today.getDate()).padStart(2, '0');

const localToday = `${year}-${month}-${day}`;
datePicker.value = localToday;

function renderReport() {
  const selectedDate = datePicker.valueAsDate;
  const points = selectedDate ? selectMonthlyBalances(dailyBalances, selectedDate) : [];
  chartContainer.hidden = points.length === 0;

  if (!selectedDate) {
    status.textContent = 'Choose a report date.';
    return;
  }
  if (points.length === 0) {
    status.textContent = 'No account balances are available for this date range.';
    return;
  }

  status.textContent = syntheticReport ? 'Showing synthetic account balances.' : '';
  if (!chart) {
    // Keep the vertical scale stable as the selected day changes.
    let minBalance = Infinity;
    let maxBalance = -Infinity;
    for (const balance of dailyBalances.values()) {
      minBalance = Math.min(minBalance, balance);
      maxBalance = Math.max(maxBalance, balance);
    }

    chart = new window.Chart(chartContainer.querySelector('canvas'), {
      type: 'line',
      data: { datasets: [{ label: 'End-of-day balance', borderColor: '#437dc1' }] },
      options: {
        animation: false,
        maintainAspectRatio: false,
        interaction: { mode: 'nearest', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ({ parsed }) => balanceFormat.format(parsed.y / 100),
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
  chart.data.labels = points.map(({ date }) => date);
  chart.data.datasets[0].data = points.map(({ balanceMinor }) => balanceMinor);
  chart.update();
}

function showAccounts(accounts, checkedIds) {
  const selectedIds = new Set(checkedIds);
  accountOptions.replaceChildren(...accounts.map(({ id, name, closed, offbudget }) => {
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

async function loadReport(accountIds = requestedAccountIds) {
  requestedAccountIds = accountIds;
  reportRequest?.abort();
  reportRequest = new AbortController();
  const { signal } = reportRequest;

  dailyBalances = undefined;
  chart?.destroy();
  chart = undefined;
  chartContainer.hidden = true;
  retryButton.hidden = true;
  if (accountIds?.length === 0) {
    status.textContent = 'Select at least one account.';
    return;
  }

  status.textContent = 'Loading account balances…';

  try {
    const options = accountIds ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountIds }),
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
      if (report.accountIds.length === 0) {
        status.textContent = report.accounts.length ? 'Select at least one account.' : 'No accounts are available.';
        return;
      }
    }
    syntheticReport = response.headers.get('X-Report-Source') === 'synthetic';
    dailyBalances = new Map(report.balances.map(({ date, balanceMinor }) => [date, balanceMinor]));
    renderReport();
  } catch {
    if (signal.aborted) {
      return;
    }
    dailyBalances = undefined;
    chartContainer.hidden = true;
    status.textContent = 'Could not load account balances.';
    retryButton.hidden = false;
  }
}

datePicker.addEventListener('change', () => {
  if (dailyBalances) {
    renderReport();
  }
});
accountPicker.addEventListener('change', () => {
  const checked = accountOptions.querySelectorAll('input:checked');
  loadReport(Array.from(checked, input => input.value));
});
retryButton.addEventListener('click', () => loadReport());
loadReport();
