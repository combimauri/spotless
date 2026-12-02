/**
 * Shared concurrency + sliding-window rate limiter for upstream APIs.
 * `schedule(fn)` resolves when `fn` ran, never running more than `concurrency`
 * tasks at once nor starting more than `limit` tasks per `intervalMs`.
 */
export interface RateLimiterOptions {
  concurrency: number;
  limit: number;
  intervalMs: number;
}

interface QueuedTask {
  run: () => void;
  signal?: AbortSignal;
  reject: (reason: unknown) => void;
}

export class RateLimiter {
  private active = 0;
  private readonly starts: number[] = [];
  private readonly queue: QueuedTask[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly options: RateLimiterOptions) {}

  /** Number of tasks waiting to start. */
  get pending(): number {
    return this.queue.length;
  }

  schedule<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) return Promise.reject(abortError());
    return new Promise<T>((resolve, reject) => {
      const task: QueuedTask = {
        signal,
        reject,
        run: () => {
          this.active++;
          fn()
            .then(resolve, reject)
            .finally(() => {
              this.active--;
              this.pump();
            });
        },
      };
      this.queue.push(task);
      signal?.addEventListener(
        'abort',
        () => {
          const idx = this.queue.indexOf(task);
          if (idx >= 0) {
            this.queue.splice(idx, 1);
            reject(abortError());
          }
        },
        { once: true },
      );
      this.pump();
    });
  }

  private pump(): void {
    const { concurrency, limit, intervalMs } = this.options;
    while (this.queue.length > 0 && this.active < concurrency) {
      const now = Date.now();
      while (this.starts.length > 0 && now - this.starts[0] >= intervalMs) this.starts.shift();
      if (this.starts.length >= limit) {
        if (!this.timer) {
          const wait = Math.max(5, intervalMs - (now - this.starts[0]) + 5);
          this.timer = setTimeout(() => {
            this.timer = null;
            this.pump();
          }, wait);
        }
        return;
      }
      const task = this.queue.shift();
      if (!task) return;
      if (task.signal?.aborted) {
        task.reject(abortError());
        continue;
      }
      this.starts.push(now);
      task.run();
    }
  }
}

export function abortError(): Error {
  const err = new Error('Aborted');
  err.name = 'AbortError';
  return err;
}

export function isAbortError(err: unknown): boolean {
  return err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError');
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
