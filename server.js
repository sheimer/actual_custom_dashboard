import { join } from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';

const app = Fastify({ logger: true });

app.get('/custom', (_request, reply) => reply.redirect('/custom/'));

app.register(fastifyStatic, {
  root: join(import.meta.dirname, 'public'),
  prefix: '/custom/',
});

try {
  await app.listen({ host: '127.0.0.1', port: 3080 });
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
