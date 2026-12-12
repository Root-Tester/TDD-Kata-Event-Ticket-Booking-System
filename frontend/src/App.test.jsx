import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from './App.jsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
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
    fireEvent.click(
      screen.getByRole('button', { name: 'Create Account' })
    );

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/register',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({
          name: 'Example Customer',
          email: 'customer@example.com',
          password: 'Password123',
        }),
      })
    );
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
