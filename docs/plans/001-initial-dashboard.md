# Initial dashboard plan

Updated 2026-12-20

## Goal and first report

Serve a lightweight companion dashboard for Actual Budget at `/custom/`. Show
the date picker and a loading message in the initial HTML, and set the picker to
the user's local date in the browser as the page opens. Serve the HTML
independently of budget synchronization.

The report compares end-of-day balances for checked accounts on the selected
date with the same calendar day in earlier months. It can show a combined
total or an individual line for each account. A December 11 selection with
history starting in September shows September 11, October 11, November 11,
and December 11 in chronological order.
Changing the selected date redraws the chart using the daily balances already in
the browser.

- End each range in the selected month. Default to 13 points to include the
  same month last year. Offer 3, 6, 12, 13 and 24 months, January through the
  report month, or all available history. Range changes reuse loaded data.
- If an earlier month lacks the selected day, use its last calendar day and show
  the actual date in the tooltip.
- Carry forward the previous balance on days without transactions. Omit dates
  before the available account history. Treat a genuine zero balance as valid.
- Include transactions dated on each plotted day in that day's end-of-day
  balance. Keep money in integer minor units until display.

## Milestone 1 — Serve the page locally (complete)

Use Node.js, npm, Fastify, `@fastify/static`, plain HTML, CSS, and browser
JavaScript. The repository records Node.js 26 in `.node-version` alongside the
npm lockfile. Serve the browser files directly with no frontend build step.

Bind to loopback by default. Serve the page and its assets under `/custom/` and
redirect `/custom` to `/custom/` so relative URLs resolve correctly.

**Complete when** a browser opening either URL reaches the dashboard, loads its
assets under `/custom/`, and immediately shows the local-date picker and
loading message with no Actual credentials configured.

## Milestone 2 — Make the report usable with synthetic data (complete)

Add Chart.js and serve its browser asset locally. Fetch synthetic daily
balances asynchronously from a report endpoint using a relative URL under
`/custom/`. The endpoint returns report dates and balances in integer minor
units. Enable the fixture explicitly with `npm start -- --synthetic`.
Surface data-source failures as errors.

Show loading, empty, error with retry, and successful states. Keep the date
picker usable with keyboard and touch.

**Complete when** the browser shows all four states, retry recovers once the
endpoint is available, and changing the date with keyboard or touch redraws
the chart without another request. Verify month-end and leap-year dates,
days without transactions, the start of account history, and zero balances.

## Milestone 3 — Connect the Actual Budget client (complete)

Use `@actual-app/api` 26.12.0. Local tests on 2026-12-13 verified password
login, repeated synchronization and daily balances with isolated patched
26.11.0 and 26.12.0 sync servers. Prefer matching versions. Back up the
private copy before changing versions because the SDK can migrate it on open.
Keep the Actual server URL, credentials, budget sync ID, optional default
account ID, and dedicated data directory in server configuration. See the
[local setup instructions](../../README.md#run-locally-with-actual-budget).

Open the dashboard's own budget copy and synchronize it on demand before
returning report data. Concurrent requests share an in-flight sync, and a
failed sync allows a later retry. Use Actual only to read budget data. Leave
bank imports and transaction edits to Actual users.

The installed API includes transactions dated on its cutoff day. Query balance
changes grouped by account and ledger date, excluding deleted transactions and
split parents, and accumulate them through the browser's local date. Keep the
report response out of caches with `Cache-Control: no-store`.

**Complete when** opening balances and same-day transactions produce the
known end-of-day balances in an isolated test budget. Verify that concurrent
requests share a sync, that a later request can retry a failed sync, and that
private report responses carry a cache policy that prevents shared caching.

## Milestone 3a — Combine selected accounts (complete)

List accounts from the private budget copy and label closed and off-budget
accounts. Check the configured default if it exists. Sum the checked accounts'
end-of-day balances in integer minor units and plot a single line. Start the
combined history on the first date for which every checked account has a
balance, including genuine zeros. A same-day transfer between two checked
accounts cancels in the combined total.

**Complete when** checking or unchecking accounts updates the line, clearing
the selection prompts the user to select an account, and a date change still
uses the totals already in the browser. Verify sums, staggered opening dates,
and a transfer in an isolated Actual budget.

## Milestone 3b — Switch chart views (complete)

Default to **Combined total** and offer **One line per account**. Use the same
monthly dates in both views. The combined total starts at the first shared
date. Each individual line starts with that account's own history. Load the
daily balances for both views when the account selection changes.

**Complete when** the user can switch between a combined line and labeled
individual lines without another request. Verify the chart leaves dates
before an account's history blank and includes recorded zeros.

## Saved report preferences (complete)

Store the range, chart view and explicitly checked account IDs locally in
the browser. Always open on the local date. Restore the account list and
its balances together in one request. Ignore obsolete IDs during restore,
preserve an empty selection and use the configured default on a first visit.
The dashboard still works when storage is disabled.

## Sidebar and balance comparisons (complete)

Keep the date, range, view and account checkboxes visible to the left of the
report on desktop. Stack them above it on smaller screens. At Full HD the
controls, summary, chart and monthly extremes should fit together. A long
account list scrolls within the sidebar.

In both views show the combined balance on the report date and changes
from one month and one year earlier, using the same calendar rules as the
chart. Only calculate percentages against a positive balance. Never replace
missing history with zero. Show the first occurrence of each combined
minimum and maximum when at least two monthly samples are available in
the selected range. Display amounts in EUR using the browser's locale.

## Milestone 4 — Prepare deployment (complete)

See [host setup](../deployment.md) and [release and rollback](../updates.md).
The operator uploads a Git archive and runs the updater manually.
Live verification remains part of installation.

Document deployment to an ARM64 Debian host behind an existing Apache HTTPS
virtual host. Build or install dependencies for the target system. Route
`/custom/` to the loopback Node service ahead of the existing catch-all proxy
rule. Apply Apache authentication to the page, assets, and data endpoints
under `/custom/`. Document local WSL development directly via `localhost`.

**Complete when** the deployment instructions cover those steps and explain how
to verify that unauthenticated requests cannot retrieve balances and that the
existing Actual application still works. Production configuration changes and
deployment require a separate request.

## Future reports

Start with one report. Let later dashboard sections load independently with
their own loading and error states. Revisit shared components or plugin
infrastructure when a second report creates a concrete need.
