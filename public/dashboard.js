import { selectMonthlyBalances } from './monthly-balances.js';

const datePicker = document.querySelector('#report-date');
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

async function loadReport() {
  status.textContent = 'Loading account balances…';
  retryButton.hidden = true;

  try {
    const response = await fetch(`./api/daily-balances?through=${localToday}`);
    if (!response.ok) {
      throw new Error('Could not load account balances.');
    }
    const balances = await response.json();
    syntheticReport = response.headers.get('X-Report-Source') === 'synthetic';
    dailyBalances = new Map(balances.map(({ date, balanceMinor }) => [date, balanceMinor]));
    renderReport();
  } catch {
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
retryButton.addEventListener('click', loadReport);
loadReport();
