import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { syntheticDailyBalances } from './fixtures/daily-balances.js';

const app = Fastify({ logger: true });
const useSyntheticData = process.argv.includes('--synthetic');
const chartDirectory = dirname(fileURLToPath(import.meta.resolve('chart.js')));

app.get('/custom', (_request, reply) => reply.redirect('/custom/'));

app.register(fastifyStatic, {
  root: join(import.meta.dirname, 'public'),
  prefix: '/custom/',
});

app.get('/custom/chart.umd.min.js', (_request, reply) => {
  return reply.sendFile('chart.umd.min.js', chartDirectory);
});

app.get('/custom/api/daily-balances', (_request, reply) => {
  reply.header('Cache-Control', 'no-store');
  if (!useSyntheticData) {
    return reply.code(503).send({ message: 'No report data source is configured.' });
  }
  return syntheticDailyBalances(new Date());
});

try {
  await app.listen({ host: '127.0.0.1', port: 3080 });
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
