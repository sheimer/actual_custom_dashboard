import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import Fastify, { LogController } from 'fastify';
import { combineDailyBalances, dailyBalancesByAccount } from './actual/balances.js';
import { createActualReport } from './actual/report.js';
import { syntheticReport } from './fixtures/daily-balances.js';

const app = Fastify({
  logger: true,
  logController: new LogController({ disableRequestLogging: true }),
});
const useSyntheticData = process.argv.includes('--synthetic');
const actualReport = createActualReport(process.env);
const chartDirectory = dirname(fileURLToPath(import.meta.resolve('chart.js')));

app.get('/custom', (_request, reply) => reply.redirect('/custom/'));

app.register(fastifyStatic, {
  root: join(import.meta.dirname, 'public'),
  prefix: '/custom/',
});

app.get('/custom/chart.umd.min.js', (_request, reply) => {
  return reply.sendFile('chart.umd.min.js', chartDirectory);
});

app.route({
  method: ['GET', 'POST'],
  url: '/custom/api/report',
  handler: serveReport,
});

async function serveReport(request, reply) {
  reply.header('Cache-Control', 'no-store');
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const latestDate = tomorrow.toISOString().slice(0, 10);
  const through = request.query.through ?? today;
  if (typeof through !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(through) || through > latestDate) {
    return reply.code(400).send({ message: 'Invalid report date.' });
  }
  const lastDay = new Date(`${through}T00:00:00Z`);
  if (!Number.isFinite(lastDay.valueOf()) || lastDay.toISOString().slice(0, 10) !== through) {
    return reply.code(400).send({ message: 'Invalid report date.' });
  }

  const isSelection = request.method === 'POST';
  const requestedAccounts = request.body?.accountIds;
  if (isSelection && (!Array.isArray(requestedAccounts) ||
      !requestedAccounts.every(id => typeof id === 'string'))) {
    return reply.code(400).send({ message: 'Invalid account selection.' });
  }
  if (!useSyntheticData && !actualReport.configured) {
    return reply.code(503).send({ message: 'No report data source is configured.' });
  }

  let snapshot;
  try {
    snapshot = useSyntheticData ? syntheticReport(now) : await actualReport.load();
  } catch {
    request.log.warn('Actual Budget report unavailable');
    return reply.code(503).send({ message: 'Could not load the Actual Budget report.' });
  }

  const availableIds = new Set(snapshot.accounts.map(({ id }) => id));
  const defaultId = useSyntheticData ? snapshot.defaultAccountId : actualReport.defaultAccountId;
  const accountIds = isSelection ? requestedAccounts : [defaultId].filter(id => availableIds.has(id));
  if (!accountIds.every(id => availableIds.has(id))) {
    return reply.code(400).send({ message: 'Invalid account selection.' });
  }
  if (useSyntheticData) {
    reply.header('X-Report-Source', 'synthetic');
  }

  const report = {
    balances: combineDailyBalances(snapshot.changes, accountIds, through),
    accountBalances: dailyBalancesByAccount(snapshot.changes, accountIds, through),
  };
  return isSelection ? report : { accounts: snapshot.accounts, accountIds, ...report };
}

app.addHook('onClose', () => actualReport.close());

try {
  await app.listen({ host: '127.0.0.1', port: 3080 });
  process.once('SIGINT', () => app.close());
  process.once('SIGTERM', () => app.close());
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
