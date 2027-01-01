// Shared by the browser tests: one app server and one Chrome per test file.
import { after, before } from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export const NAMES = ['Jean-François', 'Marie-Ève', 'Geneviève', 'Étienne', 'Christopher', 'Anne-Élisabeth', 'Zoé', 'Maximilian', 'Jo Anne', 'Dominique'];

/** Starts both before the file's tests and stops both after, even if a test fails. */
export function useBrowser() {
  const shared = {};
  let server;
  let chrome;
  const stop = () => {
    server?.kill();
    chrome?.process().kill('SIGKILL');
  };
  /** Chrome sometimes never answers a request to close, so do not wait on it for long. */
  const within = (ms, work) => Promise.race([Promise.resolve(work).catch(() => {}), new Promise((resolve) => setTimeout(resolve, ms).unref())]);
  before(async () => {
    server = spawn(process.execPath, [fileURLToPath(new URL('../server.js', import.meta.url))], { env: { ...process.env, PORT: process.env.TEST_PORT ?? '0' } });
    process.once('exit', stop);
    const [line] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(10_000) });
    shared.url = String(line).match(/http\S+/)[0];
    chrome = await chromium.launchServer({ channel: 'chrome', timeout: 30_000 });
    shared.browser = await chromium.connect(chrome.wsEndpoint());
  }, { timeout: 45_000 });
  after(async () => {
    await within(2_000, shared.browser?.close());
    await within(3_000, chrome?.close());
    stop();
  }, { timeout: 15_000 });
  return shared;
}
