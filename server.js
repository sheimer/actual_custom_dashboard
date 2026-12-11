import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import Fastify, { LogController } from 'fastify';
import { createActualReport } from './actual/report.js';
import { syntheticDailyBalances } from './fixtures/daily-balances.js';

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

app.get('/custom/api/daily-balances', async (request, reply) => {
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

  if (useSyntheticData) {
    reply.header('X-Report-Source', 'synthetic');
    return syntheticDailyBalances(now).filter(({ date }) => date <= through);
  }
  if (!actualReport.configured) {
    return reply.code(503).send({ message: 'No report data source is configured.' });
  }
  try {
    return await actualReport.load(through);
  } catch {
    request.log.warn('Actual Budget report unavailable');
    return reply.code(503).send({ message: 'Could not load the Actual Budget report.' });
  }
});

app.addHook('onClose', () => actualReport.close());

try {
  await app.listen({ host: '127.0.0.1', port: 3080 });
  process.once('SIGINT', () => app.close());
  process.once('SIGTERM', () => app.close());
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
