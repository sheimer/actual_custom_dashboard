import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import * as actual from '@actual-app/api';
import { readDailyChanges } from './balances.js';

const checkout = fileURLToPath(new URL('../', import.meta.url));
const { accountId, budgetPassword, dataDir, password, serverURL, syncId } = workerData;
let initialized = false;
let budgetOpen = false;

async function initialize() {
  const directory = await realpath(dataDir);
  const fromCheckout = relative(await realpath(checkout), directory);
  if (!isAbsolute(dataDir) || fromCheckout.split(sep)[0] !== '..' || !(await stat(directory)).isDirectory()) {
    throw new Error('Invalid Actual data directory.');
  }

  await actual.init({ dataDir: directory, serverURL, password, verbose: false });
  initialized = true;
}

async function openBudget() {
  if (!initialized) {
    await initialize();
  }
  // In the installed API, downloadBudget also syncs, even for an existing copy.
  await actual.downloadBudget(syncId, { password: budgetPassword });
  if (!(await actual.getAccounts()).some(account => account.id === accountId)) {
    throw new Error('The configured Actual account was not found.');
  }
  budgetOpen = true;
}

async function shutdown() {
  try {
    await actual.shutdown();
  } catch {
    // The local budget files are still available on restart.
  } finally {
    initialized = false;
    budgetOpen = false;
  }
}

parentPort.on('message', async command => {
  if (command === 'close') {
    await shutdown();
    parentPort.close();
    return;
  }

  try {
    if (budgetOpen) {
      await actual.sync();
    } else {
      await openBudget();
    }
    parentPort.postMessage(await readDailyChanges(actual, accountId));
  } catch (error) {
    if (error?.code === 'unauthorized' || error?.code === 'token-expired') {
      await shutdown();
    }
    // Keep SDK errors, identifiers, and credentials inside the worker.
    parentPort.postMessage(null);
  }
});
