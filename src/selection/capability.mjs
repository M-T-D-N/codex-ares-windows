import {randomUUID} from 'node:crypto';
import {baseModels} from './selection.mjs';

export function validUuid(value) {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    && value !== '00000000-0000-0000-0000-000000000000';
}

// Discovery uses the evaluator's ordinary app-server protocol. It never starts a model turn.
async function readCatalog(evaluator, child) {
  const signal = AbortSignal.timeout(4000);
  const providers = await evaluator.rpc('modelProvider/list', {}, child, signal);
  const provider = providers?.defaultProviderId;
  if (typeof provider !== 'string' || !/^[a-zA-Z0-9_.-]{1,64}$/.test(provider)
      || providers.data?.filter(entry => entry?.id === provider).length !== 1) {
    throw new Error('Default evaluator provider unavailable');
  }
  const found = new Set(), cursors = new Set();
  let cursor = null, judgeAvailable = false;
  do {
    const page = await evaluator.rpc('model/list',
      {modelProvider: provider, includeHidden: true, limit: 100, cursor}, child, signal);
    if (!Array.isArray(page?.data)) throw new Error('Model catalog unavailable');
    for (const entry of page.data) {
      if (entry?.model === 'gpt-6-luna'
          && entry.supportedReasoningEfforts?.some(row => row.reasoningEffort === 'high')) {
        judgeAvailable = true;
      }
      if (baseModels.includes(entry?.model) && entry.hidden === false
          && entry.supportedReasoningEfforts?.length) found.add(entry.model);
    }
    cursor = page.nextCursor;
    if (cursor !== null && (typeof cursor !== 'string' || !cursor || cursors.has(cursor)
        || cursors.size >= 32)) throw new Error('Invalid model page cursor');
    cursors.add(cursor);
  } while (cursor !== null);
  if (!judgeAvailable || !found.size) throw new Error('Ares model prerequisites unavailable');
  return {provider, bases: baseModels.filter(model => found.has(model))};
}

export class ServiceCapability {
  constructor(evaluator, launchId) {
    if (!validUuid(launchId)) throw new Error('Ares launch identity required');
    this.evaluator = evaluator;
    this.launchId = launchId;
    this.serviceEpoch = randomUUID();
    this.snapshot = null;
    this.refreshing = null;
  }

  current() {
    const child = this.evaluator.child;
    if (this.evaluator.closed || child !== this.child || !child?.initialized
        || child.exited || child.transport !== 'open') return null;
    return this.snapshot;
  }

  async refresh() {
    if (this.current()) return this.snapshot;
    if (!this.refreshing) this.refreshing = this.read().finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  async read() {
    await this.evaluator.start();
    const child = this.evaluator.child;
    let catalog;
    try { catalog = await readCatalog(this.evaluator, child); }
    finally { if (this.evaluator.child === child) this.evaluator.idleRetire(); }
    if (this.evaluator.child !== child || this.evaluator.closed || child.exited
        || child.transport !== 'open') return null;
    this.child = child;
    child.aresProvider = catalog.provider;
    this.snapshot = Object.freeze({...catalog, bases: Object.freeze(catalog.bases), launchId: this.launchId,
      serviceEpoch: this.serviceEpoch, controllerEpoch: randomUUID()});
    return this.snapshot;
  }
}
