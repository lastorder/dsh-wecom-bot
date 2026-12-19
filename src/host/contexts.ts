import type { ContextUsage } from '../shared/protocol.js';
import { contextUsageOf } from './catalog.js';
import type { SessionController } from './dsh.js';

/**
 * How full a Session's context window is.
 *
 * DSH ≥ 0.2.2 no longer puts `contextPressure` in the `session.list` summaries
 * the catalog is built from (the token-meter projection is excluded from
 * summaries), so the occupancy of one Session is read from its own projection
 * baseline: `sessionController.projections` is a non-activating read — it does
 * not resume an Agent. An older host that still lists the value keeps working:
 * the catalog's own reading wins and nothing is requested.
 *
 * A read is cached for a few seconds per Session (the page polls and a
 * `/status` may follow a notice), concurrent callers share one request, and any
 * failure simply reports no value: a missing meter must never break a view.
 */
export interface ContextService {
  /** Occupancy now; `known` (already read from a list summary) is used as is. */
  read(sessionId: string, known?: ContextUsage): Promise<ContextUsage | undefined>;
  /** Forget what was read (after a catalog refresh, in tests). */
  invalidate(): void;
}

export interface ContextServiceOptions {
  readonly sessionController: () => Pick<SessionController, 'projections'> | undefined;
  readonly ttlMs?: number;
  readonly timeoutMs?: number;
  now?(): number;
  readonly log?: { warn(message: string): void };
  /** Diagnostics: what a read that found no occupancy did get back (once per Session). */
  readonly journal?: { write(record: Record<string, unknown>): void };
}

export function createContextService(options: ContextServiceOptions): ContextService {
  const ttl = options.ttlMs ?? 5000;
  const timeout = options.timeoutMs ?? 5000;
  const now = options.now ?? Date.now;
  const cache = new Map<string, { readonly value: ContextUsage | undefined; readonly at: number }>();
  const inflight = new Map<string, Promise<ContextUsage | undefined>>();
  let warned = false;
  const reportedEmpty = new Set<string>();

  async function fetchOne(sessionId: string): Promise<ContextUsage | undefined> {
    const controller = options.sessionController();
    if (!controller || typeof controller.projections !== 'function') return undefined;
    let value: ContextUsage | undefined;
    try {
      const baseline = await controller.projections({ sessionId }, AbortSignal.timeout(timeout));
      value = contextUsageOf(baseline?.values?.contextPressure);
      if (!value && !reportedEmpty.has(sessionId)) {
        // A running DSH that answers without the occupancy is worth one line of evidence.
        reportedEmpty.add(sessionId);
        options.journal?.write({
          event: 'context.read.empty', level: 'info', sessionId,
          baseline: baseline ? baseline.kind : 'null',
          keys: baseline?.values ? Object.keys(baseline.values).slice(0, 60) : [],
          contextPressure: baseline?.values?.contextPressure === undefined ? 'absent' : typeof baseline.values.contextPressure,
        });
      }
    } catch (error) {
      options.journal?.write({ event: 'context.read.error', level: 'warn', sessionId, error });
      if (!warned) {
        warned = true;
        options.log?.warn(`WeCom could not read a Session's context usage: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    cache.set(sessionId, { value, at: now() });
    return value;
  }

  return {
    async read(sessionId, known) {
      if (known) return known;
      const hit = cache.get(sessionId);
      if (hit && now() - hit.at < ttl) return hit.value;
      let pending = inflight.get(sessionId);
      if (!pending) {
        pending = fetchOne(sessionId).finally(() => { inflight.delete(sessionId); });
        inflight.set(sessionId, pending);
      }
      return pending;
    },
    invalidate() { cache.clear(); },
  };
}
