import { ProviderUnavailableError } from './payment-provider';
import { ProviderGuard } from './provider-guard';

describe('ProviderGuard', () => {
  let clock = 0;
  const guard = () => new ProviderGuard('test', { timeoutMs: 50, failureThreshold: 2, openMs: 1_000 }, () => clock);
  const fail = () => Promise.reject(new Error('boom'));

  beforeEach(() => {
    clock = 0;
  });

  it('passes results through and wraps failures', async () => {
    const g = guard();
    await expect(g.call(async () => 42)).resolves.toBe(42);
    await expect(g.call(fail)).rejects.toBeInstanceOf(ProviderUnavailableError);
  });

  it('times out slow calls and aborts them', async () => {
    let aborted = false;
    const slow = (signal: AbortSignal) =>
      new Promise<never>(() => {
        signal.addEventListener('abort', () => {
          aborted = true;
        });
      });
    await expect(guard().call(slow)).rejects.toThrow(/timed out/);
    expect(aborted).toBe(true);
  });

  it('opens after repeated failures, fails fast, then lets one trial through', async () => {
    const g = guard();
    await expect(g.call(fail)).rejects.toThrow();
    await expect(g.call(fail)).rejects.toThrow();
    const spy = jest.fn(async () => 'ok');
    await expect(g.call(spy)).rejects.toThrow(/circuit open/);
    expect(spy).not.toHaveBeenCalled();

    clock = 1_001; // half open: one trial
    await expect(g.call(spy)).resolves.toBe('ok');
    await expect(g.call(spy)).resolves.toBe('ok'); // closed again
    expect(g.isOpen).toBe(false);
  });
});
