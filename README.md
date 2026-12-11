# actual_custom_dashboard

A standalone companion dashboard for Actual Budget at `/custom/`. The local
Node service serves the page, its assets, and an opt-in synthetic report.
The browser opens with a date picker set to the user's local date and shows
a loading message while it fetches daily balances.

The report compares one account's end-of-day balance on the selected date with
its balances on the same calendar day in earlier months. It shows up to 12
monthly points in chronological order, using the last day of any shorter month.
Changing the date redraws the chart on the same vertical scale using the
balances already in the browser.
Live Actual Budget synchronization is the next milestone in the
[initial dashboard plan](docs/plans/001-initial-dashboard.md).

## Run locally

With Node.js 26 and npm, run the following from the repository root.

```sh
npm ci
npm start -- --synthetic
```

Open [localhost:3080/custom/](http://localhost:3080/custom/). Synthetic mode
uses generated balances and requires no Actual credentials. With plain
`npm start`, the page opens and the report shows an error because no data
source is configured.

Run `npm test` to check the report's calendar and balance rules.
