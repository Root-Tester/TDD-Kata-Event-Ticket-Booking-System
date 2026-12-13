import { afterEach, describe, expect, it, vi } from 'vitest';
import { refreshAuthSession } from './api.js';

describe('refreshAuthSession', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses an origin-wide Web Lock while rotating the refresh cookie', async () => {
    const responseBody = {
      success: true,
      token: 'access-token',
      user: { id: 1 },
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: vi.fn().mockResolvedValue(responseBody),
    });
    const lockRequest = vi.fn((_name, callback) => callback());
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('navigator', { locks: { request: lockRequest } });

    await expect(refreshAuthSession()).resolves.toEqual(responseBody);

    expect(lockRequest).toHaveBeenCalledWith(
      'eventsphere-auth-refresh',
      expect.any(Function)
    );
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/refresh',
      expect.objectContaining({ method: 'POST', credentials: 'include' })
    );
  });

  it('still refreshes when Web Locks are unavailable', async () => {
    const responseBody = { success: true };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: vi.fn().mockResolvedValue(responseBody),
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('navigator', {});

    await expect(refreshAuthSession()).resolves.toEqual(responseBody);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
