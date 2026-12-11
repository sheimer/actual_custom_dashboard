# actual_custom_dashboard

A standalone companion dashboard for Actual Budget at `/custom/`. The local
Node service serves the page, its assets, and daily balances from a private
copy of an Actual Budget file or an opt-in synthetic fixture.
The browser opens with a date picker set to the user's local date and shows
a loading message while it fetches daily balances.

The report compares one account's end-of-day balance on the selected date with
its balances on the same calendar day in earlier months. It shows up to 12
monthly points in chronological order, using the last day of any shorter month.
Changing the date redraws the chart on the same vertical scale using the
balances already in the browser. See the
[initial dashboard plan](docs/plans/001-initial-dashboard.md) for implementation
details and deployment status.

## Run locally with synthetic balances

With Node.js 26 and npm, run the following from the repository root.

```sh
npm ci
npm start -- --synthetic
```

Open [localhost:3080/custom/](http://localhost:3080/custom/). Synthetic mode
uses generated balances and requires no Actual credentials.

## Run locally with Actual Budget

Install the dependencies with `npm ci`. Create a dedicated data directory
outside the checkout and restrict access to the operating system user running
the dashboard. Use an existing absolute directory path for `ACTUAL_DATA_DIR`.

Set these variables in the server environment or in a private environment file
outside the checkout.

| Variable | Example or location |
| --- | --- |
| `ACTUAL_SERVER_URL` | `https://actual.example.com` |
| `ACTUAL_SYNC_ID` | The budget Sync ID in Actual's advanced settings |
| `ACTUAL_ACCOUNT_ID` | The account ID from the selected account's URL in Actual |
| `ACTUAL_DATA_DIR` | `/path/to/private/dashboard-data` |
| `ACTUAL_PASSWORD` | The Actual server password |
| `ACTUAL_BUDGET_PASSWORD` | The budget encryption password, when enabled |

Use `npm start` with the variables set. If you use an environment file,
start from the repository root with `node --env-file=/path/to/dashboard.env server.js`.
Open [localhost:3080/custom/](http://localhost:3080/custom/). The first report
request opens and syncs the dashboard's private copy. Later report requests
sync it again. The report uses the configured account through the browser's
local date and shows a retry button when Actual is unavailable.

Run `npm test` to check the report's calendar and balance rules against
synthetic data and an isolated local Actual budget.
