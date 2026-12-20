import { Worker } from 'node:worker_threads';

export function selectAccountIds(accounts, defaultId, requestedIds, restore) {
  const available = new Set(accounts.map(({ id }) => id));
  if (!requestedIds) return available.has(defaultId) ? [defaultId] : [];

  const ids = [...new Set(requestedIds)];
  // Saved selections may outlive an account. Reject unknown IDs on normal edits.
  if (restore) return ids.filter(id => available.has(id));
  return ids.every(id => available.has(id)) ? ids : null;
}

export function createActualReport(env) {
  const config = {
    budgetPassword: env.ACTUAL_BUDGET_PASSWORD,
    dataDir: env.ACTUAL_DATA_DIR,
    password: env.ACTUAL_PASSWORD,
    serverURL: env.ACTUAL_SERVER_URL,
    syncId: env.ACTUAL_SYNC_ID,
  };
  const server = URL.canParse(config.serverURL) ? new URL(config.serverURL) : null;
  const validServer = server && ['http:', 'https:'].includes(server.protocol)
    && !server.username && !server.password && !server.search && !server.hash;
  const configured = Boolean(config.dataDir && validServer
    && config.syncId && config.password);
  let worker;
  let inFlight;

  async function readSyncedSnapshot() {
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
    const snapshot = await new Promise(resolve => {
      const onExit = () => {
        current.off('message', onMessage);
        resolve(null);
      };
      const onMessage = result => {
        current.off('exit', onExit);
        resolve(result);
      };
      current.once('exit', onExit);
      current.once('message', onMessage);
      current.postMessage('load');
    });

    if (snapshot === null) {
      throw new Error('Could not read the Actual report.');
    }
    return snapshot;
  }

  return {
    configured,
    defaultAccountId: env.ACTUAL_ACCOUNT_ID,
    load() {
      inFlight ??= readSyncedSnapshot().finally(() => { inFlight = undefined; });
      return inFlight;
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
