# actual_custom_dashboard

Updated 2026-12-20

A standalone companion dashboard for Actual Budget at `/custom/`. The local
Node service serves the page, its assets, and daily balances from a private
copy of an Actual Budget file or an opt-in synthetic fixture.
The browser opens with a date picker set to the user's local date and shows
a loading message while it fetches daily balances.

Check the accounts in the sidebar, then choose **Combined total** or
**One line per account**. The report compares end-of-day balances on the selected
date with the same calendar day in earlier months. **Time range** defaults
to 13 months so the first point can show the same month last year. Choose
3, 6, 12, 13 or 24 months, **Year to date** (January through the report
month) or **All available**. Shorter months use their last day. The combined
total starts when every checked account has history. Individual lines start
with each account's own history. Changing the date, range or chart view uses the balances
already in the browser. See the
[initial dashboard plan](docs/plans/001-initial-dashboard.md) for implementation
details and deployment status.

Both views summarize the combined balance in euros on the report date.
Changes compare it with the same day last month and last year even if those
dates fall outside the chart. Missing history shows a dash. Percentages
require a positive earlier balance. The lowest and highest combined points
refer to the monthly samples in the selected range.
On small screens the controls move above the report.

The browser remembers your time range, chart view and explicitly selected
account IDs in local storage, including an empty selection. It opens on
today's date. Saved choices take precedence over the configured default.
Removed accounts drop out of the selection. Account names, dates, and
balances are never saved in these preferences.

## Run locally with synthetic balances

With Node.js 26 and npm, run the following from the repository root.

```sh
npm ci
npm start -- --synthetic
```

Open [localhost:3080/custom/](http://localhost:3080/custom/). Synthetic mode
offers two demo accounts with generated balances and requires no Actual
credentials.

## Run locally with Actual Budget

The dashboard uses Node.js 26 and `@actual-app/api` 26.12.0. Install the
dependencies with `npm ci`. Create a dedicated data directory
outside the checkout and restrict access to the operating system user running
the dashboard. Use an existing absolute directory path for `ACTUAL_DATA_DIR`.

Set these variables in the server environment or in a private environment file
outside the checkout.

| Variable | Example or location |
| --- | --- |
| `ACTUAL_SERVER_URL` | `https://actual.example.com` |
| `ACTUAL_SYNC_ID` | The budget Sync ID in Actual's advanced settings |
| `ACTUAL_ACCOUNT_ID` | Optional. The account ID from the URL of the account to check initially |
| `ACTUAL_DATA_DIR` | `/path/to/private/dashboard-data` |
| `ACTUAL_PASSWORD` | The Actual server password |
| `ACTUAL_BUDGET_PASSWORD` | The budget encryption password, when enabled |

Use `npm start` with the variables set. If you use an environment file,
start from the repository root with `node --env-file=/path/to/dashboard.env server.js`.
Open [localhost:3080/custom/](http://localhost:3080/custom/). The first report
request opens and syncs the dashboard's private copy. Later report requests
sync it again. The report uses the checked accounts through the browser's
local date and shows a retry button when Actual is unavailable. The picker
labels closed and off-budget accounts.

Run `npm test` to check the report's calendar and balance rules against
synthetic data and an isolated local Actual budget. The tests need no server
or credentials. They compare daily balances with `getAccountBalance` and
check that concurrent requests can retry after a shared failure.

## Deployment

For WSL development run the local commands above inside WSL and open
[localhost:3080/custom/](http://localhost:3080/custom/) in the Windows
browser with localhost forwarding enabled. Apache is unnecessary locally.

For Debian ARM64 see [installation](docs/deployment.md) and
[release and rollback](docs/updates.md). Upload and activation are separate.
