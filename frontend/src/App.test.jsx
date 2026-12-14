import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import App from './App.jsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

describe('App', () => {
  it('shows event poster contact details on public event cards', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return {
          ok: false,
          status: 401,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: vi.fn().mockResolvedValue({ success: false }),
        };
      }
      if (url === '/api/events/') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: vi.fn().mockResolvedValue({
            success: true,
            events: [{
              id: 7,
              name: 'Community Concert',
              venue: 'Central Hall',
              category: 'Music',
              date_time: '2027-06-20T18:00:00.000Z',
              ticket_price: 25000,
              available_seats: 80,
              organiser_id: 12,
              poster_name: 'Live Events Team',
              poster_email: 'hello@liveevents.example',
              poster_contact_number: '+1-555-0144',
              poster_organisation_name: 'Live Events',
            }],
          }),
        };
      }
      return {
        ok: false,
        status: 404,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: vi.fn().mockResolvedValue({ success: false }),
      };
    }));

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Events' }));

    const eventCard = (await screen.findByText('Community Concert')).closest('article');
    expect(within(eventCard).getByText('Posted by Live Events Team')).toBeInTheDocument();
    expect(within(eventCard).getByText('Live Events')).toBeInTheDocument();
    expect(within(eventCard).getByRole('link', { name: 'hello@liveevents.example' })).toHaveAttribute('href', 'mailto:hello@liveevents.example');
    expect(within(eventCard).getByRole('link', { name: '+1-555-0144' })).toHaveAttribute('href', 'tel:+1-555-0144');
  });

  it('displays the Event Ticket Booking heading', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Event Ticket Booking' })
    ).toBeInTheDocument();
  });

  it('explains that users can discover events and book tickets', () => {
    render(<App />);

    expect(
      screen.getByText(/discover events and book tickets/i)
    ).toBeInTheDocument();
  });

  it('displays a Get Started button', () => {
    render(<App />);

    expect(
      screen.getByRole('button', { name: 'Get Started' })
    ).toBeInTheDocument();
  });

  it('displays a Browse Events action or link', () => {
    render(<App />);

    const browseAction =
      screen.queryByRole('link', { name: 'Browse Events' }) ??
      screen.queryByRole('button', { name: 'Browse Events' });

    expect(browseAction).not.toBeNull();
  });

  it('offers light, dark, and system appearance preferences and saves the choice', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('heading', { name: 'Appearance' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /light/i }));
    expect(window.localStorage.getItem('eventsphere-appearance')).toBe('light');
    expect(document.querySelector('.app-shell')).toHaveAttribute('data-theme', 'light');
    expect(screen.getByRole('radio', { name: /dark/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /system/i })).toBeInTheDocument();
  });

  it('opens the registration form using Get Started', () => {
    render(<App />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Get Started' })
    );

    expect(
      screen.getByRole('heading', { name: 'Create your account' })
    ).toBeInTheDocument();
  });

  it('renders the Full Name, Email, and Password fields', () => {
    render(<App />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Get Started' })
    );

    expect(screen.getByLabelText('Full Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Create Account' })
    ).toBeInTheDocument();
  });

  it('submits valid registration data to the registration endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: vi.fn().mockResolvedValue({
        success: true,
        user: {
          id: 1,
          name: 'Example Customer',
          email: 'customer@example.com',
          role: 'customer',
          created_at: '2026-12-12T12:00:00.000Z',
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Get Started' })
    );
    fireEvent.change(screen.getByLabelText('Full Name'), {
      target: { value: 'Example Customer' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'customer@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Password123' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Password123' } });
    fireEvent.change(screen.getByLabelText('Contact number'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByLabelText(/agree to these terms/i));
    fireEvent.submit(screen.getByRole('button', { name: 'Create Account' }).closest('form'));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/register',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          name: 'Example Customer', email: 'customer@example.com', password: 'Password123',
          confirmPassword: 'Password123', contactNumber: '9876543210', accountType: 'customer', termsAccepted: true,
        }),
      })
    ));
  });

  it('shows a success message after successful registration', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: vi.fn().mockResolvedValue({
        success: true,
        user: {
          id: 1,
          name: 'Example Customer',
          email: 'customer@example.com',
          role: 'customer',
          created_at: '2026-12-12T12:00:00.000Z',
        },
      }),
    }));
    render(<App />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Get Started' })
    );
    fireEvent.change(screen.getByLabelText('Full Name'), {
      target: { value: 'Example Customer' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'customer@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Password123' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Password123' } });
    fireEvent.change(screen.getByLabelText('Contact number'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByLabelText(/agree to these terms/i));
    fireEvent.click(
      screen.getByRole('button', { name: 'Create Account' })
    );

    expect(
      await screen.findByText(/account created successfully/i)
    ).toBeInTheDocument();
  });

  it('shows the backend duplicate-email error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: vi.fn().mockResolvedValue({
        success: false,
        message: 'Email address is already registered',
      }),
    }));
    render(<App />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Get Started' })
    );
    fireEvent.change(screen.getByLabelText('Full Name'), {
      target: { value: 'Example Customer' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'customer@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Password123' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Password123' } });
    fireEvent.change(screen.getByLabelText('Contact number'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByLabelText(/agree to these terms/i));
    fireEvent.click(
      screen.getByRole('button', { name: 'Create Account' })
    );

    expect(
      await screen.findByText('Email address is already registered')
    ).toBeInTheDocument();
  });

  it('handles a failed network request without crashing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network unavailable'))
    );
    render(<App />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Get Started' })
    );
    fireEvent.change(screen.getByLabelText('Full Name'), {
      target: { value: 'Example Customer' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'customer@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Password123' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Password123' } });
    fireEvent.change(screen.getByLabelText('Contact number'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByLabelText(/agree to these terms/i));
    fireEvent.click(
      screen.getByRole('button', { name: 'Create Account' })
    );

    expect(
      await screen.findByText(/unable to connect|network/i)
    ).toBeInTheDocument();
  });

  it.each([502, 503, 504])(
    'shows a temporary-unavailability message for HTTP %i',
    async (status) => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: false,
        status,
        json: vi.fn().mockResolvedValue({
          success: false,
          message: 'Temporary server error',
        }),
      }));
      render(<App />);

      fireEvent.click(
        screen.getByRole('button', { name: 'Get Started' })
      );
      fireEvent.change(screen.getByLabelText('Full Name'), {
        target: { value: 'Example Customer' },
      });
      fireEvent.change(screen.getByLabelText('Email'), {
        target: { value: 'customer@example.com' },
      });
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'Password123' },
      });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Password123' } });
    fireEvent.change(screen.getByLabelText('Contact number'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByLabelText(/agree to these terms/i));
      fireEvent.click(
        screen.getByRole('button', { name: 'Create Account' })
      );

      expect(
        await screen.findByText(
          'Registration service is temporarily unavailable. Please try again.'
        )
      ).toBeInTheDocument();
    }
  );
});

const getLoginActions = () => [
  ...screen.queryAllByRole('button', { name: /^log\s?in$/i }),
  ...screen.queryAllByRole('link', { name: /^log\s?in$/i }),
];

const openLoginForm = () => {
  const [loginAction] = getLoginActions();
  if (!loginAction) {
    throw new Error('Expected a Login button or link to be rendered');
  }
  fireEvent.click(loginAction);
  const emailInput = screen.getByLabelText(/email/i);
  const loginForm = emailInput.closest('form');
  if (!loginForm) {
    throw new Error('Expected login fields to be inside a form');
  }
  return loginForm;
};

const fillLoginCredentials = (
  loginForm,
  { email = 'customer@example.com', password = 'Password123' } = {}
) => {
  fireEvent.change(within(loginForm).getByLabelText(/email/i), {
    target: { value: email },
  });
  fireEvent.change(within(loginForm).getByLabelText(/password/i), {
    target: { value: password },
  });
};

const submitLoginForm = (loginForm, credentials) => {
  fillLoginCredentials(loginForm, credentials);
  const submitButton = within(loginForm).getByRole('button', {
    name: /log\s?in|sign\s?in/i,
  });
  fireEvent.click(submitButton);
};

const createLoginSuccessResponse = () => ({
  ok: true,
  status: 200,
  json: vi.fn().mockResolvedValue({
    success: true,
    token: 'jwt-token-placeholder',
    user: {
      id: 1,
      name: 'Example Customer',
      email: 'customer@example.com',
      role: 'customer',
      created_at: '2026-12-12T12:00:00.000Z',
    },
  }),
});

const createRouteAwareLoginFetchMock = (loginResponseFactory = createLoginSuccessResponse) => {
  return vi.fn(async (url) => {
    if (url === '/api/auth/refresh') {
      return {
        ok: false,
        status: 401,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: vi.fn().mockResolvedValue({
          success: false,
          message: 'Refresh token is required',
        }),
      };
    }

    if (url === '/api/bookings/me') {
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: vi.fn().mockResolvedValue({
          success: true,
          bookings: [],
        }),
      };
    }

    return loginResponseFactory();
  });
};

describe('Customer login', () => {
  it('returns an unauthenticated ticket buyer to the event after customer login', async () => {
    window.history.pushState({}, '', '/events/1');
    const event = {
      id: 1,
      name: 'Mobile Test Event',
      venue: 'Central Hall',
      category: 'Music',
      description: 'k'.repeat(120),
      date_time: '2027-06-20T18:00:00.000Z',
      ticket_price: 25000,
      available_seats: 80,
    };
    const fetchMock = vi.fn(async (url) => {
      if (url === '/api/auth/refresh') {
        return {
          ok: false,
          status: 401,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: vi.fn().mockResolvedValue({ success: false }),
        };
      }
      if (url === '/api/events/1') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: vi.fn().mockResolvedValue({ success: true, event }),
        };
      }
      if (url === '/api/auth/login') {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: vi.fn().mockResolvedValue({
            success: true,
            token: 'customer-access-token',
            user: { id: 3, name: 'Test Customer', role: 'customer' },
          }),
        };
      }
      return {
        ok: false,
        status: 404,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: vi.fn().mockResolvedValue({ success: false }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Mobile Test Event' })).toBeInTheDocument();
    expect(screen.getByText(event.description)).toHaveClass('break-words');

    fireEvent.click(screen.getByRole('button', { name: 'Log in to book tickets' }));
    expect(await screen.findByRole('heading', { name: 'Login to your account' })).toBeInTheDocument();
    expect(window.location.search).toBe('?returnTo=%2Fevents%2F1');

    const loginForm = screen.getByLabelText(/email/i).closest('form');
    submitLoginForm(loginForm);

    expect(await screen.findByRole('heading', { name: 'Mobile Test Event' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Book tickets' })).toBeInTheDocument();
  });

  it('provides a Login action from the landing and registration experience', () => {
    render(<App />);

    expect(getLoginActions().length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Get Started' }));

    expect(getLoginActions().length).toBeGreaterThan(0);
  });

  it('displays a login form with Email and Password fields when Login is clicked', () => {
    render(<App />);

    const loginForm = openLoginForm();

    expect(within(loginForm).getByLabelText(/email/i)).toBeInTheDocument();
    expect(within(loginForm).getByLabelText(/password/i)).toBeInTheDocument();
    expect(
      within(loginForm).queryByLabelText(/full name/i)
    ).not.toBeInTheDocument();
    expect(
      within(loginForm).getByRole('button', { name: /log\s?in|sign\s?in/i })
    ).toBeInTheDocument();
  });

  it('submits valid credentials with POST to /api/auth/login', async () => {
    const fetchMock = createRouteAwareLoginFetchMock();
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    const loginForm = openLoginForm();
    submitLoginForm(loginForm);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/auth/login',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
          body: expect.any(String),
        })
      );
    });
  });

  it('sends a login request body containing exactly email and password', async () => {
    const fetchMock = createRouteAwareLoginFetchMock();
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    const loginForm = openLoginForm();
    submitLoginForm(loginForm, {
      email: 'customer@example.com',
      password: 'Password123',
    });

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) => url === '/api/auth/login')
      ).toBe(true);
    });

    const [, requestOptions] = fetchMock.mock.calls.find(
      ([url]) => url === '/api/auth/login'
    );
    const parsedBody = JSON.parse(requestOptions.body);

    expect(Object.keys(parsedBody).sort()).toEqual(['email', 'password']);
    expect(parsedBody).toEqual({
      email: 'customer@example.com',
      password: 'Password123',
    });
  });

  it('activates the authenticated customer session on HTTP 200', async () => {
    vi.stubGlobal('fetch', createRouteAwareLoginFetchMock());
    render(<App />);

    const loginForm = openLoginForm();
    submitLoginForm(loginForm);

    expect(
      await screen.findByRole('heading', { name: 'My Dashboard' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Logout' })
    ).toBeInTheDocument();
  });

  it('displays "Invalid email or password" on HTTP 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: vi.fn().mockResolvedValue({
          success: false,
          message: 'Invalid email or password',
        }),
      })
    );
    render(<App />);

    const loginForm = openLoginForm();
    submitLoginForm(loginForm, {
      email: 'customer@example.com',
      password: 'WrongPassword123',
    });

    expect(
      await screen.findByText('Invalid email or password')
    ).toBeInTheDocument();
  });

  it('displays a meaningful validation message on HTTP 400', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: vi.fn().mockResolvedValue({
          success: false,
          errors: {
            formErrors: [],
            fieldErrors: {
              email: ['Invalid email address'],
            },
          },
        }),
      })
    );
    render(<App />);

    const loginForm = openLoginForm();
    fillLoginCredentials(loginForm, {
      email: 'invalid-email',
      password: 'Password123',
    });
    fireEvent.submit(loginForm);

    expect(
      await screen.findByText(
        /invalid email address|please check your.*details|valid email|password is required/i
      )
    ).toBeInTheDocument();
  });

  it('displays a meaningful connection error on network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network unavailable'))
    );
    render(<App />);

    const loginForm = openLoginForm();
    submitLoginForm(loginForm);

    expect(
      await screen.findByText(/unable to connect|connection|network/i)
    ).toBeInTheDocument();
  });

  it('displays a meaningful server error on HTTP 500', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: vi.fn().mockResolvedValue({
          success: false,
          message: 'Internal server error',
        }),
      })
    );
    render(<App />);

    const loginForm = openLoginForm();
    submitLoginForm(loginForm);

    expect(
      await screen.findByText(
        /internal server error|server error|something went wrong|could not.*log ?in|try again/i
      )
    ).toBeInTheDocument();
  });
});
