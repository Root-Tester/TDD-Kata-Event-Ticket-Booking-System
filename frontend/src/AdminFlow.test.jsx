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

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: new Headers({ 'content-type': 'application/json' }),
  json: vi.fn().mockResolvedValue(body),
});

const adminUser = {
  id: 99,
  name: 'Admin User',
  email: 'admin@example.com',
  role: 'platform_admin',
  created_at: '2026-12-12T10:00:00.000Z',
};

const futureEvent = {
  id: 1,
  organiser_id: adminUser.id,
  poster_name: adminUser.name,
  poster_email: adminUser.email,
  poster_contact_number: '+1-555-0100',
  poster_organisation_name: 'EventSphere Live',
  event_code: 'EVT-FUTURE123',
  name: 'Future Conference',
  venue: 'Main Hall',
  category: 'Technology',
  date_time: '2027-05-20T18:00:00.000Z',
  ticket_price: 50000,
  available_seats: 100,
};

const pastEvent = {
  id: 2,
  organiser_id: adminUser.id,
  poster_name: adminUser.name,
  poster_email: adminUser.email,
  poster_contact_number: '+1-555-0100',
  poster_organisation_name: 'EventSphere Live',
  event_code: 'EVT-PAST000123',
  name: 'Past Concert',
  venue: 'Old Theatre',
  category: 'Music',
  date_time: '2025-05-20T18:00:00.000Z',
  ticket_price: 25000,
  available_seats: 20,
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

describe('Administrator frontend flows', () => {
  it('shows past and upcoming events with total, upcoming and past counts', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'admin-token',
          user: adminUser,
        });
      }
      if (url === '/api/events/') {
        return jsonResponse(200, {
          success: true,
          events: [futureEvent, pastEvent],
        });
      }
      return jsonResponse(404, { success: false });
    }));
    window.history.pushState({}, '', '/admin');

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Admin dashboard' })).toBeInTheDocument();
    expect(await screen.findByText('Future Conference')).toBeInTheDocument();
    expect(await screen.findByText('Past Concert')).toBeInTheDocument();
    const futureCard = screen.getByText('Future Conference').closest('article');
    expect(within(futureCard).getByText(/Posted by Admin User/)).toBeInTheDocument();
    expect(within(futureCard).getByRole('link', { name: 'admin@example.com' })).toHaveAttribute('href', 'mailto:admin@example.com');
    expect(within(futureCard).getByRole('link', { name: '+1-555-0100' })).toHaveAttribute('href', 'tel:+1-555-0100');
    expect(screen.getByText('Total events').parentElement).toHaveTextContent('2');
    expect(screen.getByText('Upcoming events').parentElement).toHaveTextContent('1');
    expect(screen.getByText('Past events').parentElement).toHaveTextContent('1');
  });

  it('creates an event without event_code and displays the server-generated code', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url, options) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'admin-token',
          user: adminUser,
        });
      }
      if (url === '/api/events/') {
        if (options?.method === 'POST') {
          const payload = JSON.parse(options.body);
          expect(payload).not.toHaveProperty('event_code');
          expect(payload.name).toBe('Created Conference');
          expect(payload.category).toBe('Technology');
          expect(payload.image_url).toBe('/images/eventsphere/conference_category_icon.webp');
          expect(payload.ticket_price).toBe(50000);
          expect(payload.description).toContain('hands-on sessions');
          return jsonResponse(201, {
            success: true,
            event: {
              ...futureEvent,
              id: 10,
              name: 'Created Conference',
              event_code: 'EVT-GENERATED1',
            },
          });
        }
        return jsonResponse(200, { success: true, events: [] });
      }
      return jsonResponse(404, { success: false });
    }));
    window.history.pushState({}, '', '/admin');

    render(<App />);
    await screen.findByRole('heading', { name: 'Admin dashboard' });
    expect(screen.getByLabelText('Event date')).toHaveValue('');
    expect(screen.getByLabelText('Start time')).toHaveValue('');

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Created Conference' },
    });
    fireEvent.change(screen.getByLabelText('Venue'), {
      target: { value: 'New Hall' },
    });
    fireEvent.change(screen.getByLabelText(/About this event/i), {
      target: { value: 'Join us for hands-on sessions and expert talks.' },
    });
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'Other' },
    });
    expect(screen.queryByLabelText('Custom event category')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'Technology' },
    });
    fireEvent.click(screen.getByRole('button', { name: /conference/i }));
    fireEvent.change(screen.getByLabelText('Event date'), {
      target: { value: '2027-06-20' },
    });
    fireEvent.change(screen.getByLabelText('Start time'), {
      target: { value: '18:00' },
    });
    fireEvent.change(screen.getByLabelText('Price per ticket (₹)'), {
      target: { value: '500' },
    });
    fireEvent.change(screen.getByLabelText('Available seats'), {
      target: { value: '100' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create event' }));

    expect(
      await screen.findByText(/Event created successfully\. Event code: EVT-GENERATED1/)
    ).toBeInTheDocument();
  });

  it('updates an upcoming event and does not edit the event code', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url, options) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'admin-token',
          user: adminUser,
        });
      }
      if (url === '/api/events/') {
        return jsonResponse(200, { success: true, events: [futureEvent] });
      }
      if (url === '/api/events/1') {
        expect(options.method).toBe('PUT');
        const payload = JSON.parse(options.body);
        expect(payload).not.toHaveProperty('event_code');
        return jsonResponse(200, {
          success: true,
          event: { ...futureEvent, name: 'Updated Conference' },
        });
      }
      return jsonResponse(404, { success: false });
    }));
    window.history.pushState({}, '', '/admin');

    render(<App />);
    await screen.findByText('Future Conference');

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Updated Conference' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Event updated successfully')
    ).toBeInTheDocument();
  });

  it('does not offer edit or add-seats controls for events posted by someone else', async () => {
    const otherPersonEvent = {
      ...futureEvent,
      organiser_id: 42,
      poster_name: 'Another Organiser',
      poster_email: 'organiser@example.com',
    };
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'admin-token',
          user: adminUser,
        });
      }
      if (url === '/api/events/') {
        return jsonResponse(200, { success: true, events: [otherPersonEvent] });
      }
      return jsonResponse(404, { success: false });
    }));
    window.history.pushState({}, '', '/admin');

    render(<App />);
    const eventCard = (await screen.findByText('Future Conference')).closest('article');

    expect(within(eventCard).getByText(/Posted by Another Organiser/)).toBeInTheDocument();
    expect(within(eventCard).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(within(eventCard).queryByRole('button', { name: 'Add seats' })).not.toBeInTheDocument();
  });

  it('does not allow editing or adding seats to a started event', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'admin-token',
          user: adminUser,
        });
      }
      if (url === '/api/events/') {
        return jsonResponse(200, { success: true, events: [pastEvent] });
      }
      return jsonResponse(404, { success: false });
    }));
    window.history.pushState({}, '', '/admin');

    render(<App />);
    await screen.findByText('Past Concert');

    const editButton = screen.getByRole('button', { name: 'Edit' });
    const addSeatsButton = screen.getByRole('button', { name: 'Add seats' });
    expect(editButton).toBeDisabled();
    expect(addSeatsButton).toBeDisabled();
  });

  it('uses an in-app add-seats dialog and submits the exact seat payload', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url, options) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'admin-token',
          user: adminUser,
        });
      }
      if (url === '/api/events/') {
        return jsonResponse(200, { success: true, events: [futureEvent] });
      }
      if (url === '/api/events/1/add-seats') {
        expect(JSON.parse(options.body)).toEqual({ seats_to_add: 25 });
        return jsonResponse(200, {
          success: true,
          event: { ...futureEvent, available_seats: 125 },
        });
      }
      return jsonResponse(404, { success: false });
    }));
    window.history.pushState({}, '', '/admin');

    render(<App />);
    await screen.findByText('Future Conference');

    fireEvent.click(screen.getByRole('button', { name: 'Add seats' }));
    const dialog = screen.getByRole('dialog', { name: 'Add seats' });
    fireEvent.change(within(dialog).getByLabelText('Seats to add'), {
      target: { value: '25' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add seats' }));

    expect(
      await screen.findByText(/Seats added successfully\. Available seats: 125/)
    ).toBeInTheDocument();
  });

  it('uses an in-app delete confirmation and handles a booking-history rejection', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url, options) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'admin-token',
          user: adminUser,
        });
      }
      if (url === '/api/events/') {
        return jsonResponse(200, { success: true, events: [futureEvent] });
      }
      if (url === '/api/events/1') {
        expect(options.method).toBe('DELETE');
        return jsonResponse(409, {
          success: false,
          message: 'Event has associated bookings',
        });
      }
      return jsonResponse(404, { success: false });
    }));
    window.history.pushState({}, '', '/admin');

    render(<App />);
    await screen.findByText('Future Conference');

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete event?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete event' }));

    expect(
      await screen.findByText('This event has booking history and cannot be deleted.')
    ).toBeInTheDocument();
  });

  it('shows loading and empty states', async () => {
    let resolveEvents;
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'admin-token',
          user: adminUser,
        });
      }
      if (url === '/api/events/') {
        await new Promise((resolve) => {
          resolveEvents = resolve;
        });
        return jsonResponse(200, { success: true, events: [] });
      }
      return jsonResponse(404, { success: false });
    }));
    window.history.pushState({}, '', '/admin');

    render(<App />);
    expect(await screen.findByText('Loading events...')).toBeInTheDocument();

    await waitFor(() => expect(resolveEvents).toBeTypeOf('function'));
    resolveEvents();
    expect(await screen.findByText('No events have been created.')).toBeInTheDocument();
  });

  it('routes operational admins to the read-only operations dashboard', async () => {
    const operationalAdmin = { ...adminUser, role: 'admin' };
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return jsonResponse(200, {
          success: true,
          token: 'admin-token',
          user: operationalAdmin,
        });
      }
      if (url === '/api/events/') {
        return jsonResponse(500, { success: false, message: 'Internal server error' });
      }
      return jsonResponse(404, { success: false });
    }));
    window.history.pushState({}, '', '/admin');

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Operational dashboard' })).toBeInTheDocument();
  });
});
