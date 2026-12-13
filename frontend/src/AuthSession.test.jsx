import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import App from './App.jsx';
import { AuthProvider } from './AuthContext.jsx';
import { useAuth } from './useAuth.js';

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: new Headers({ 'content-type': 'application/json' }),
  json: vi.fn().mockResolvedValue(body),
});

const customerUser = {
  id: 10,
  name: 'Customer User',
  email: 'customer@example.com',
  role: 'customer',
  created_at: '2026-12-12T10:00:00.000Z',
};

const adminUser = {
  id: 99,
  name: 'Admin User',
  email: 'admin@example.com',
  role: 'admin',
  created_at: '2026-12-12T10:00:00.000Z',
};

beforeEach(() => {
  window.history.pushState({}, '', '/');
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

describe('Frontend authentication lifecycle', () => {
  it('restores authentication on browser reload via POST /api/auth/refresh without browser storage', async () => {
    window.history.pushState({}, '', '/dashboard');

    const fetchMock = vi.fn(async (url, options) => {
      if (url === '/api/auth/refresh') {
        expect(options).toEqual(
          expect.objectContaining({
            method: 'POST',
            credentials: 'include',
          })
        );
        return jsonResponse(200, {
          success: true,
          token: 'restored-access-jwt',
          user: customerUser,
        });
      }

      if (url === '/api/bookings/me') {
        expect(options.headers.get('Authorization')).toBe(
          'Bearer restored-access-jwt'
        );
        return jsonResponse(200, {
          success: true,
          bookings: [],
        });
      }

      return jsonResponse(404, { success: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'My Dashboard' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logout' })).toBeInTheDocument();
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('refreshes an expired access token on 401 and retries the protected request', async () => {
    window.history.pushState({}, '', '/dashboard');
    let refreshCount = 0;

    const fetchMock = vi.fn(async (url, options) => {
      if (url === '/api/auth/refresh') {
        refreshCount += 1;
        return jsonResponse(200, {
          success: true,
          token: refreshCount === 1 ? 'expired-access-jwt' : 'fresh-access-jwt',
          user: customerUser,
        });
      }

      if (url === '/api/bookings/me') {
        const authHeader = options.headers.get('Authorization');
        if (authHeader === 'Bearer expired-access-jwt') {
          return jsonResponse(401, {
            success: false,
            message: 'Unauthorized',
          });
        }

        expect(authHeader).toBe('Bearer fresh-access-jwt');
        return jsonResponse(200, {
          success: true,
          bookings: [
            {
              id: 501,
              quantity: 2,
              total_price: 100000,
              status: 'confirmed',
              event: {
                name: 'Refreshed Concert',
                date_time: '2027-01-15T18:00:00.000Z',
              },
            },
          ],
        });
      }

      return jsonResponse(404, { success: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(await screen.findAllByText('Refreshed Concert')).not.toHaveLength(0);
    expect(refreshCount).toBe(2);
  });

  it('handles expired or invalid refresh sessions safely without authenticating', async () => {
    window.history.pushState({}, '', '/dashboard');

    const fetchMock = vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(401, {
          success: false,
          message: 'Invalid or expired refresh session',
        });
      }
      return jsonResponse(404, { success: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Authentication required' })
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getByRole('button', { name: 'Login' })
    ).toBeInTheDocument();
  });

  it('logs out by calling POST /api/auth/logout with credentials and clearing client session', async () => {
    window.history.pushState({}, '', '/dashboard');

    const fetchMock = vi.fn(async (url, options) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'active-access-jwt',
          user: customerUser,
        });
      }
      if (url === '/api/bookings/me') {
        return jsonResponse(200, { success: true, bookings: [] });
      }
      if (url === '/api/auth/logout') {
        expect(options).toEqual(
          expect.objectContaining({
            method: 'POST',
            credentials: 'include',
          })
        );
        return jsonResponse(200, { success: true, message: 'Logged out' });
      }
      return jsonResponse(404, { success: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    const logoutButton = await screen.findByRole('button', { name: 'Logout' });
    fireEvent.click(logoutButton);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/auth/logout',
        expect.objectContaining({
          method: 'POST',
          credentials: 'include',
        })
      );
    });

    expect(
      await screen.findByRole('button', { name: 'Login' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Event Ticket Booking' })
    ).toBeInTheDocument();
  });

  it('blocks unauthenticated access to protected customer and admin routes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(401, { success: false, message: 'Unauthorized' })
      )
    );

    window.history.pushState({}, '', '/admin');
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Authentication required' })
    ).toBeInTheDocument();
  });

  it('enforces customer and admin role separation across protected routes and login redirects', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'customer-jwt',
          user: customerUser,
        });
      }
      if (url === '/api/events/') {
        return jsonResponse(200, { success: true, events: [] });
      }
      if (url === '/api/bookings/me') {
        return jsonResponse(200, { success: true, bookings: [] });
      }
      return jsonResponse(404, { success: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    window.history.pushState({}, '', '/admin');
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Access denied' })
    ).toBeInTheDocument();
    cleanup();

    const adminFetchMock = vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(401, { success: false });
      }
      if (url === '/api/auth/login') {
        return jsonResponse(200, {
          success: true,
          token: 'admin-jwt',
          user: adminUser,
        });
      }
      if (url === '/api/events/') {
        return jsonResponse(200, { success: true, events: [] });
      }
      return jsonResponse(404, { success: false });
    });
    vi.stubGlobal('fetch', adminFetchMock);
    window.history.pushState({}, '', '/login');

    render(<App />);

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: adminUser.email },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'AdminPass123' },
    });
    fireEvent.click(
      within(screen.getByRole('main')).getByRole('button', { name: 'Login' })
    );

    expect(
      await screen.findByRole('heading', { name: 'Operational dashboard' })
    ).toBeInTheDocument();

    window.history.pushState({}, '', '/dashboard');
    fireEvent(window, new PopStateEvent('popstate'));

    expect(
      await screen.findByRole('heading', { name: 'Access denied' })
    ).toBeInTheDocument();
  });

  it('deduplicates concurrent protected 401 requests into a single refresh call', async () => {
    let refreshCalls = 0;
    let resolveDeferredRefresh;
    const deferredRefreshPromise = new Promise((resolve) => {
      resolveDeferredRefresh = resolve;
    });

    const fetchMock = vi.fn(async (url, options) => {
      if (url === '/api/auth/refresh') {
        refreshCalls += 1;
        if (refreshCalls === 1) {
          return jsonResponse(200, {
            success: true,
            token: 'stale-token',
            user: customerUser,
          });
        }

        return deferredRefreshPromise;
      }

      if (url === '/api/protected-one' || url === '/api/protected-two') {
        const auth = options.headers.get('Authorization');
        if (auth === 'Bearer stale-token') {
          return jsonResponse(401, { success: false, message: 'Expired' });
        }

        expect(auth).toBe('Bearer rotated-token');
        return jsonResponse(200, { ok: true, url });
      }

      return jsonResponse(404, { success: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    let authApi;
    function Harness() {
      authApi = useAuth();
      return (
        <div>
          {authApi.isRestoring ? 'restoring' : authApi.accessToken || 'none'}
        </div>
      );
    }

    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>
    );

    expect(await screen.findByText('stale-token')).toBeInTheDocument();

    const pendingRequests = Promise.all([
      authApi.authorizedRequest('/api/protected-one'),
      authApi.authorizedRequest('/api/protected-two'),
    ]);

    await waitFor(() => {
      expect(refreshCalls).toBe(2);
    });

    resolveDeferredRefresh(
      jsonResponse(200, {
        success: true,
        token: 'rotated-token',
        user: customerUser,
      })
    );

    const [firstResult, secondResult] = await pendingRequests;
    expect(firstResult).toEqual({ ok: true, url: '/api/protected-one' });
    expect(secondResult).toEqual({ ok: true, url: '/api/protected-two' });
    expect(refreshCalls).toBe(2);
    expect(await screen.findByText('rotated-token')).toBeInTheDocument();
  });
});
