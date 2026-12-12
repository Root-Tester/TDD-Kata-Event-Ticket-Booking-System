import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import App from './App.jsx';

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: new Headers({ 'content-type': 'application/json' }),
  json: vi.fn().mockResolvedValue(body),
});

const customer = {
  id: 10,
  name: 'Customer User',
  email: 'customer@example.com',
  role: 'customer',
  created_at: '2026-12-12T10:00:00.000Z',
};

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.pushState({}, '', '/');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

describe('Customer frontend flows', () => {
  it('loads featured upcoming events from the backend', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(401, { success: false });
      }
      if (url === '/api/events/') {
        return jsonResponse(200, {
          success: true,
          events: [{
            id: 7,
            name: 'Real Featured Event',
            venue: 'Main Hall',
            category: 'Conference',
            date_time: '2027-01-15T18:00:00.000Z',
            ticket_price: 25000,
            available_seats: 40,
          }],
        });
      }
      return jsonResponse(404, { success: false });
    }));

    render(<App />);

    expect(await screen.findByText('Real Featured Event')).toBeInTheDocument();
  });

  it('retrieves an individual event through GET /api/events/:id', async () => {
    window.history.pushState({}, '', '/events/42');
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(401, { success: false });
      }
      if (url === '/api/events/42') {
        return jsonResponse(200, {
          success: true,
          event: {
            id: 42,
            event_code: 'EVT-TESTCODE123',
            name: 'Individual Event',
            venue: 'Auditorium',
            category: 'Technology',
            date_time: '2027-02-20T18:00:00.000Z',
            ticket_price: 50000,
            available_seats: 12,
          },
        });
      }
      return jsonResponse(404, { success: false });
    }));

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Individual Event' })).toBeInTheDocument();
  });

  it('rejects invalid booking quantities without submitting', async () => {
    window.history.pushState({}, '', '/events/42');
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'customer-token',
          user: customer,
        });
      }
      if (url === '/api/events/42') {
        return jsonResponse(200, {
          success: true,
          event: {
            id: 42,
            name: 'Individual Event',
            venue: 'Auditorium',
            category: 'Technology',
            date_time: '2027-02-20T18:00:00.000Z',
            ticket_price: 50000,
            available_seats: 3,
          },
        });
      }
      return jsonResponse(404, { success: false });
    }));

    render(<App />);
    await screen.findByRole('heading', { name: 'Individual Event' });

    const quantity = screen.getByLabelText('Quantity');
    fireEvent.change(quantity, { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Book tickets' }));

    expect(
      await screen.findByText(/positive ticket quantity within available seats/i)
    ).toBeInTheDocument();
  });

  it('submits a valid booking and shows confirmation', async () => {
    window.history.pushState({}, '', '/events/42');
    vi.stubGlobal('fetch', vi.fn(async (url, options) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'customer-token',
          user: customer,
        });
      }
      if (url === '/api/events/42') {
        return jsonResponse(200, {
          success: true,
          event: {
            id: 42,
            name: 'Individual Event',
            venue: 'Auditorium',
            category: 'Technology',
            date_time: '2027-02-20T18:00:00.000Z',
            ticket_price: 50000,
            available_seats: 12,
          },
        });
      }
      if (url === '/api/events/42/book') {
        expect(options.headers.get('Authorization')).toBe('Bearer customer-token');
        expect(JSON.parse(options.body)).toEqual({ quantity: 2 });
        return jsonResponse(201, {
          success: true,
          booking: { id: 501, quantity: 2 },
        });
      }
      return jsonResponse(404, { success: false });
    }));

    render(<App />);
    await screen.findByRole('heading', { name: 'Individual Event' });

    fireEvent.change(screen.getByLabelText('Quantity'), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Book tickets' }));

    expect(
      await screen.findByText(/booking confirmed\. 2 ticket\(s\) booked/i)
    ).toBeInTheDocument();
  });

  it('shows customer profile data from GET /api/auth/me', async () => {
    window.history.pushState({}, '', '/profile');
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'customer-token',
          user: customer,
        });
      }
      if (url === '/api/auth/me') {
        return jsonResponse(200, {
          success: true,
          user: customer,
        });
      }
      return jsonResponse(404, { success: false });
    }));

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'My Profile' })).toBeInTheDocument();
    expect(screen.getByText('Customer User')).toBeInTheDocument();
    expect(screen.getByText('customer@example.com')).toBeInTheDocument();
  });

  it('loads separate upcoming and past bookings and cancels one booking', async () => {
    window.history.pushState({}, '', '/dashboard');
    let cancelCount = 0;
    vi.stubGlobal('fetch', vi.fn(async (url, options) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'customer-token',
          user: customer,
        });
      }
      if (url === '/api/bookings/me') {
        return jsonResponse(200, {
          success: true,
          bookings: [
            {
              id: 701,
              quantity: 2,
              total_price: 100000,
              status: 'confirmed',
              event: {
                id: 42,
                name: 'Future Event',
                date_time: '2027-04-20T18:00:00.000Z',
              },
            },
            {
              id: 702,
              quantity: 1,
              total_price: 50000,
              status: 'cancelled',
              event: {
                id: 43,
                name: 'Past Event',
                date_time: '2025-01-20T18:00:00.000Z',
              },
            },
          ],
        });
      }
      if (url === '/api/bookings/701/cancel') {
        cancelCount += 1;
        expect(options.method).toBe('POST');
        return jsonResponse(200, {
          success: true,
          booking: { id: 701, status: 'cancelled' },
        });
      }
      return jsonResponse(404, { success: false });
    }));

    render(<App />);

    expect(await screen.findByText('Future Event')).toBeInTheDocument();
    expect(screen.getByText('Past Event')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel booking' }));

    await waitFor(() => expect(cancelCount).toBe(1));
  });
});
