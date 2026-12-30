/**
 * Exponential backoff with jitter for Realtime channel reconnects.
 * Pure + injectable RNG so tests are deterministic.
 */
export interface BackoffOptions {
  baseMs?: number;
  maxMs?: number;
  /** Jitter as a fraction of the delay (±ratio, uniform). */
  jitter?: number;
  /** Injectable for tests; defaults to Math.random. */
  random?: () => number;
}

export class Backoff {
  private attempt = 0;
  private readonly baseMs: number;
  private readonly maxMs: number;
  private readonly jitter: number;
  private readonly random: () => number;

  constructor(opts: BackoffOptions = {}) {
    this.baseMs = opts.baseMs ?? 500;
    this.maxMs = opts.maxMs ?? 15_000;
    this.jitter = opts.jitter ?? 0.25;
    this.random = opts.random ?? Math.random;
  }

  /** Delay before the next attempt, then advances the attempt counter. */
  next(): number {
    const exp = Math.min(this.baseMs * 2 ** this.attempt, this.maxMs);
    this.attempt += 1;
    const spread = exp * this.jitter;
    // random() ∈ [0,1) → jitter ∈ [-spread, +spread)
    return Math.max(0, Math.round(exp - spread + this.random() * spread * 2));
  }

  reset() {
    this.attempt = 0;
  }

  get attempts(): number {
    return this.attempt;
  }
}
