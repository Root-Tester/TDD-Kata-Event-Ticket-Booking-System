import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import App from './App.jsx';

afterEach(() => {
  cleanup();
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
});
