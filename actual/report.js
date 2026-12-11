import { Worker } from 'node:worker_threads';
import { expandDailyBalances } from './balances.js';

export function createActualReport(env) {
  const config = {
    accountId: env.ACTUAL_ACCOUNT_ID,
    budgetPassword: env.ACTUAL_BUDGET_PASSWORD,
    dataDir: env.ACTUAL_DATA_DIR,
    password: env.ACTUAL_PASSWORD,
    serverURL: env.ACTUAL_SERVER_URL,
    syncId: env.ACTUAL_SYNC_ID,
  };
  const server = URL.canParse(config.serverURL) ? new URL(config.serverURL) : null;
  const validServer = server && ['http:', 'https:'].includes(server.protocol)
    && !server.username && !server.password && !server.search && !server.hash;
  const configured = Boolean(config.accountId && config.dataDir && validServer
    && config.syncId && config.password);
  let worker;
  let inFlight;

  async function readSyncedChanges() {
    if (!worker) {
      const current = new Worker(new URL('./worker.js', import.meta.url), {
        workerData: config,
        stdout: true,
        stderr: true,
      });
      // The SDK can log details about the private budget, even in quiet mode.
      current.stdout.resume();
      current.stderr.resume();
      current.on('error', () => {}); // The exit handler handles worker failures.
      current.once('exit', () => { worker = undefined; });
      worker = current;
    }

    const current = worker;
    const changes = await new Promise(resolve => {
      const onExit = () => {
        current.off('message', onMessage);
        resolve(null);
      };
      const onMessage = rows => {
        current.off('exit', onExit);
        resolve(rows);
      };
      current.once('exit', onExit);
      current.once('message', onMessage);
      current.postMessage('load');
    });

    if (changes === null) {
      throw new Error('Could not read the Actual report.');
    }
    return changes;
  }

  return {
    configured,
    async load(through) {
      inFlight ??= readSyncedChanges().finally(() => { inFlight = undefined; });
      return expandDailyBalances(await inFlight, through);
    },
    async close() {
      if (worker) {
        const exited = new Promise(resolve => worker.once('exit', resolve));
        worker.postMessage('close');
        await exited;
      }
    },
  };
}
