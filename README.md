# actual_custom_dashboard

A standalone companion dashboard for Actual Budget at `/custom/`. The local
Node service serves the page and its assets. The browser shows a date picker
set to the user's local date and a loading message. The report and Actual
Budget integration are planned in the
[initial dashboard plan](docs/plans/001-initial-dashboard.md).

The first report will compare one configured account's end-of-day balance on a
selected date with its balances on the same calendar day in earlier months. It
will show up to 12 monthly points in chronological order, using the last day of
any shorter month. The Node service will sync its own private Actual Budget copy
before returning daily balances. The browser will use those balances to redraw
the chart when the date changes.

## Run locally

With Node.js 26 and npm, run the following from the repository root.

```sh
npm ci
npm start
```

Open [localhost:3080/custom/](http://localhost:3080/custom/). The page opens
without Actual credentials and shows the loading message while the data
endpoint is still pending.
