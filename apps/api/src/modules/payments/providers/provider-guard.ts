import { ProviderUnavailableError } from './payment-provider';

export interface GuardOptions {
  timeoutMs: number;
  /** Consecutive failures that open the circuit. */
  failureThreshold: number;
  /** How long the circuit stays open before one trial call is let through. */
  openMs: number;
}

const DEFAULTS: GuardOptions = { timeoutMs: 10_000, failureThreshold: 5, openMs: 30_000 };

/**
 * Timeout + circuit breaker around provider calls (one guard per provider, per process). While the circuit is open,
 * calls fail fast with ProviderUnavailableError instead of piling up 10 s waits; after openMs one call is tried.
 */
export class ProviderGuard {
  private failures = 0;
  private openUntil = 0;
  private trialInFlight = false;
  private readonly options: GuardOptions;

  constructor(
    readonly name: string,
    options: Partial<GuardOptions> = {},
    private readonly now: () => number = Date.now,
  ) {
    this.options = { ...DEFAULTS, ...options };
  }

  get isOpen(): boolean {
    return this.now() < this.openUntil;
  }

  async call<T>(fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const halfOpen = this.failures >= this.options.failureThreshold && !this.isOpen;
    if (this.isOpen || (halfOpen && this.trialInFlight)) throw new ProviderUnavailableError(`${this.name}: circuit open`);
    if (halfOpen) this.trialInFlight = true;
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    try {
      const result = await Promise.race([
        fn(controller.signal),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new ProviderUnavailableError(`${this.name}: timed out after ${this.options.timeoutMs} ms`));
          }, this.options.timeoutMs);
        }),
      ]);
      this.failures = 0;
      return result;
    } catch (e) {
      this.failures++;
      if (this.failures >= this.options.failureThreshold) this.openUntil = this.now() + this.options.openMs;
      throw e instanceof ProviderUnavailableError ? e : new ProviderUnavailableError(`${this.name}: ${(e as Error).message}`, { cause: e });
    } finally {
      clearTimeout(timer);
      if (halfOpen) this.trialInFlight = false;
    }
  }
}
