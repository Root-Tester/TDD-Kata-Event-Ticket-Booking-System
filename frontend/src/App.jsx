import { useEffect, useState } from 'react';
import { AuthProvider } from './AuthContext.jsx';
import { useAuth } from './useAuth.js';
import { apiRequest } from './api.js';

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-600 bg-slate-900 px-4 py-3 text-white outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400';

const extractValidationError = (result, fallback) => {
  const fieldErrors = result?.errors?.fieldErrors;
  const first = fieldErrors
    ? Object.values(fieldErrors).flat().find(Boolean)
    : null;
  return first || fallback;
};

const postJson = async (url, payload) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    credentials: 'include',
  });
  let result;
  try {
    result = await response.json();
  } catch {
    result = null;
  }
  return { response, result };
};

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString([], {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
};

const formatPrice = (paise) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(paise / 100);

const readPath = () => window.location.pathname;

function Navbar({ navigate }) {
  const { user, isAuthenticated, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <header className="border-b border-slate-800 bg-slate-950/95 text-white">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4" aria-label="Main navigation">
        <button type="button" onClick={() => navigate('/')} className="text-lg font-bold text-indigo-300">
          EventSphere
        </button>
        <div className="flex flex-wrap items-center justify-end gap-2 text-sm sm:gap-5">
          <button type="button" onClick={() => navigate('/events')} className="hover:text-indigo-300">Events</button>
          <button type="button" onClick={() => navigate('/about')} className="hover:text-indigo-300">About</button>
          <button type="button" onClick={() => navigate('/how-it-works')} className="hover:text-indigo-300">How it Works</button>
          {isAuthenticated ? (
            <>
              <button type="button" onClick={() => navigate(user.role === 'admin' ? '/admin' : '/dashboard')} className="hover:text-indigo-300">
                Dashboard
              </button>
              {user.role === 'customer' && (
                <button type="button" onClick={() => navigate('/profile')} className="hover:text-indigo-300">
                  Profile
                </button>
              )}
              <button type="button" onClick={handleLogout} className="rounded-md border border-slate-600 px-3 py-2 hover:border-slate-400">Logout</button>
            </>
          ) : (
            <button type="button" onClick={() => navigate('/login')} className="rounded-md bg-indigo-500 px-4 py-2 font-semibold hover:bg-indigo-400">Login</button>
          )}
        </div>
      </nav>
    </header>
  );
}

function Footer() {
  return (
    <footer className="border-t border-slate-800 bg-slate-950 px-6 py-8 text-sm text-slate-400">
      <div className="mx-auto max-w-6xl">
        <p>Event Ticket Booking MVP</p>
      </div>
    </footer>
  );
}

function StatusBanner({ message, type }) {
  if (!message) return null;
  return (
    <p role="status" className={type === 'success'
      ? 'rounded-lg border border-emerald-700 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-200'
      : 'rounded-lg border border-red-700 bg-red-950/60 px-4 py-3 text-sm text-red-200'}>
      {message}
    </p>
  );
}

function LandingPage({ navigate }) {
  const { isAuthenticated, user } = useAuth();
  return (
    <main className="flex-1 bg-slate-950 px-6 py-12 text-slate-100 sm:px-10">
      <section className="mx-auto max-w-6xl rounded-3xl border border-slate-800 bg-slate-900 px-6 py-14 sm:px-10 lg:px-16">
        <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-indigo-300">Event discovery</p>
        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">Event Ticket Booking</h1>
        <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300 sm:text-xl">
          Discover events and book tickets for the performances, conferences, and experiences you do not want to miss.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button type="button" onClick={() => navigate(isAuthenticated ? (user.role === 'admin' ? '/admin' : '/dashboard') : '/register')} className="rounded-lg bg-indigo-500 px-6 py-3 font-semibold text-white hover:bg-indigo-400">
            Get Started
          </button>
          <button type="button" onClick={() => navigate('/events')} className="rounded-lg border border-slate-600 bg-slate-800 px-6 py-3 font-semibold text-white hover:bg-slate-700">
            Browse Events
          </button>
        </div>
      </section>
      <FeaturedEvents navigate={navigate} />
    </main>
  );
}

function FeaturedEvents({ navigate }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest('/api/events/')
      .then((data) => {
        if (active) setEvents((data.events || []).slice(0, 3));
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="mx-auto mt-10 max-w-6xl">
      <h2 className="text-2xl font-bold text-white">Featured events</h2>
      {loading && <p className="mt-4 text-slate-400">Loading events...</p>}
      {error && <StatusBanner message={error} type="error" />}
      {!loading && !error && events.length === 0 && <p className="mt-4 text-slate-400">No upcoming events are available.</p>}
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {events.map((event) => (
          <article key={event.id} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-xs uppercase tracking-wide text-indigo-300">{event.category}</p>
            <h3 className="mt-2 text-lg font-bold text-white">{event.name}</h3>
            <p className="mt-2 text-sm text-slate-400">{event.venue}</p>
            <p className="mt-1 text-sm text-slate-300">{formatDate(event.date_time)} · {formatPrice(event.ticket_price)}</p>
            <button type="button" onClick={() => navigate(`/events/${event.id}`)} className="mt-4 text-sm font-semibold text-indigo-300 hover:text-indigo-200">
              View event
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

function AuthPage({ mode, navigate }) {
  const { login } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [type, setType] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setMessage('');
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload = mode === 'register' ? { name, email, password } : { email, password };
      const { response, result } = await postJson(endpoint, payload);
      if (mode === 'register') {
        if (response.status === 201) {
          setType('success');
          setMessage('Account created successfully');
          setName('');
          setEmail('');
          setPassword('');
        } else if ([502, 503, 504].includes(response.status)) {
          setType('error');
          setMessage('Registration service is temporarily unavailable. Please try again.');
        } else if (response.status === 409 && result?.message) {
          setType('error');
          setMessage(result.message);
        } else if (response.status === 400) {
          setType('error');
          setMessage(extractValidationError(result, 'Please check your registration details'));
        } else {
          setType('error');
          setMessage(result?.message || 'Registration could not be completed');
        }
      } else if (response.status === 200) {
        login(result.token, result.user);
        navigate(result.user.role === 'admin' ? '/admin' : '/dashboard');
      } else if (response.status === 401) {
        setType('error');
        setMessage(result?.message || 'Invalid email or password');
      } else if (response.status === 400) {
        setType('error');
        setMessage(extractValidationError(result, 'Please check your login details'));
      } else {
        setType('error');
        setMessage(result?.message || 'Unable to log in right now. Please try again.');
      }
    } catch {
      setType('error');
      setMessage(
        mode === 'register'
          ? 'Unable to connect to the registration service'
          : 'Unable to connect to the login service'
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="flex-1 bg-slate-950 px-6 py-12 text-slate-100">
      <section className="mx-auto max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-white">
          {mode === 'register' ? 'Create your account' : 'Login to your account'}
        </h1>
        <form className="mt-6 space-y-5" onSubmit={submit}>
          {mode === 'register' && (
            <div>
              <label htmlFor="full-name" className="mb-2 block text-sm font-semibold">Full Name</label>
              <input id="full-name" name="name" type="text" required value={name} onChange={(e) => setName(e.target.value)} className={INPUT_CLASS} />
            </div>
          )}
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-semibold">Email</label>
            <input id="email" name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-semibold">Password</label>
            <input id="password" name="password" type={mode === 'register' ? 'password' : 'password'} required minLength={mode === 'register' ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT_CLASS} />
          </div>
          <StatusBanner message={message} type={type} />
          <button type="submit" disabled={pending} className="w-full rounded-lg bg-indigo-500 px-6 py-3 font-semibold text-white disabled:opacity-60">
            {pending ? (mode === 'register' ? 'Creating Account...' : 'Logging In...') : (mode === 'register' ? 'Create Account' : 'Login')}
          </button>
        </form>
        <p className="mt-4 text-sm text-slate-300">
          {mode === 'register' ? 'Already have an account?' : 'Need an account?'}{' '}
          <button type="button" onClick={() => navigate(mode === 'register' ? '/login' : '/register')} className="font-semibold text-indigo-300 underline">
            {mode === 'register' ? 'Login' : 'Create an account'}
          </button>
        </p>
      </section>
    </main>
  );
}

function StaticPage({ title, children }) {
  return (
    <main className="flex-1 bg-slate-950 px-6 py-12 text-slate-100">
      <section className="mx-auto max-w-4xl rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-10">
        <h1 className="text-3xl font-bold text-white">{title}</h1>
        <div className="mt-6 space-y-4 leading-7 text-slate-300">{children}</div>
      </section>
    </main>
  );
}

function BrowseEventsPage({ navigate }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({
    name: '',
    venue: '',
    category: '',
  });

  const loadEvents = async (params = null) => {
    setLoading(true);
    setError('');
    try {
      let data;
      if (params) {
        data = await apiRequest(`/api/events/search?${params}`);
      } else {
        data = await apiRequest('/api/events/');
      }
      setEvents(data.events || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    apiRequest('/api/events/')
      .then((data) => {
        if (active) setEvents(data.events || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const submit = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value.trim()) params.set(key, value.trim());
    });
    if ([...params.keys()].length > 0) {
      loadEvents(params);
    } else {
      loadEvents();
    }
  };

  return (
    <main className="flex-1 bg-slate-950 px-6 py-10 text-slate-100">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-3xl font-bold text-white">Browse Events</h1>
        <form onSubmit={submit} className="mt-6 grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 md:grid-cols-[1fr_1fr_1fr_auto]">
          {['name', 'venue', 'category'].map((field) => (
            <div key={field}>
              <label htmlFor={`filter-${field}`} className="mb-2 block text-sm text-slate-300 capitalize">{field}</label>
              <input
                id={`filter-${field}`}
                value={filters[field]}
                onChange={(event) => setFilters((current) => ({ ...current, [field]: event.target.value }))}
                className={INPUT_CLASS}
              />
            </div>
          ))}
          <button type="submit" className="mt-auto rounded-lg bg-indigo-500 px-5 py-3 font-semibold text-white">Search</button>
        </form>
        {loading && <p className="mt-6 text-slate-400">Loading events...</p>}
        {error && <div className="mt-6"><StatusBanner message={error} type="error" /></div>}
        {!loading && !error && events.length === 0 && <p className="mt-6 text-slate-400">No events match your search.</p>}
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <article key={event.id} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <p className="text-xs uppercase tracking-wide text-indigo-300">{event.category}</p>
              <h2 className="mt-2 text-xl font-bold text-white">{event.name}</h2>
              <p className="mt-2 text-sm text-slate-400">{event.venue}</p>
              <p className="mt-1 text-sm text-slate-300">{formatDate(event.date_time)}</p>
              <div className="mt-4 flex items-center justify-between">
                <span className="font-semibold text-white">{formatPrice(event.ticket_price)}</span>
                <button type="button" onClick={() => navigate(`/events/${event.id}`)} className="rounded-md border border-slate-600 px-3 py-2 text-sm font-semibold hover:border-indigo-400">
                  View details
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}

function EventDetailsPage({ eventId, navigate }) {
  const { authorizedRequest, isAuthenticated } = useAuth();
  const [event, setEvent] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest(`/api/events/${eventId}`)
      .then((data) => {
        if (active) setEvent(data.event || null);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [eventId]);

  const book = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > event.available_seats
    ) {
      setError('Please enter a positive ticket quantity within available seats.');
      return;
    }
    setPending(true);
    setError('');
    setConfirmation('');
    try {
      const data = await authorizedRequest(`/api/events/${eventId}/book`, {
        method: 'POST',
        body: JSON.stringify({ quantity }),
      });
      setConfirmation(`Booking confirmed. ${data.booking.quantity} ticket(s) booked.`);
      setEvent((current) => ({
        ...current,
        available_seats: current.available_seats - data.booking.quantity,
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  };

  if (loading) return <main className="flex-1 bg-slate-950 px-6 py-12 text-slate-400">Loading event...</main>;
  if (!event) return <main className="flex-1 bg-slate-950 px-6 py-12 text-slate-100">Event not found.</main>;

  return (
    <main className="flex-1 bg-slate-950 px-6 py-10 text-slate-100">
      <section className="mx-auto max-w-5xl rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-10">
        <p className="text-sm uppercase tracking-wide text-indigo-300">{event.category}</p>
        <h1 className="mt-2 text-3xl font-bold text-white">{event.name}</h1>
        <div className="mt-6 grid gap-8 md:grid-cols-[1fr_280px]">
          <div className="space-y-3 text-slate-300">
            <p><span className="font-semibold text-white">Venue:</span> {event.venue}</p>
            <p><span className="font-semibold text-white">Date:</span> {formatDate(event.date_time)}</p>
            <p><span className="font-semibold text-white">Available seats:</span> {event.available_seats}</p>
            <div className="rounded-xl border border-slate-700 p-4">
              <p className="font-semibold text-white">General Admission</p>
              <p className="mt-1 text-indigo-300">{formatPrice(event.ticket_price)} per ticket</p>
            </div>
          </div>
          <aside className="rounded-xl border border-slate-700 p-5">
            <label htmlFor="quantity" className="block text-sm font-semibold">Quantity</label>
            <input
              id="quantity"
              type="number"
              min="1"
              max={event.available_seats}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className={INPUT_CLASS}
            />
            <p className="mt-3 text-lg font-bold">{formatPrice(event.ticket_price * quantity)}</p>
            {error && <div className="mt-4"><StatusBanner message={error} type="error" /></div>}
            {confirmation && <div className="mt-4"><StatusBanner message={confirmation} type="success" /></div>}
            <button type="button" disabled={pending || event.available_seats < 1} onClick={book} className="mt-4 w-full rounded-lg bg-indigo-500 px-4 py-3 font-semibold text-white disabled:opacity-60">
              {pending ? 'Booking...' : 'Book tickets'}
            </button>
          </aside>
        </div>
      </section>
    </main>
  );
}

function ProtectedView({ allowedRole, navigate, children }) {
  const { isAuthenticated, isRestoring, user } = useAuth();
  if (isRestoring) {
    return (
      <main className="flex-1 bg-slate-950 px-6 py-12 text-slate-400">
        <p className="mx-auto max-w-lg text-center">Restoring session...</p>
      </main>
    );
  }
  if (!isAuthenticated) {
    return (
      <main className="flex-1 bg-slate-950 px-6 py-12 text-slate-100">
        <section className="mx-auto max-w-lg rounded-xl border border-slate-800 bg-slate-900 p-6 text-center">
          <h1 className="text-2xl font-bold">Authentication required</h1>
          <p className="mt-3 text-slate-300">Please log in to continue.</p>
          <button type="button" onClick={() => navigate('/login')} className="mt-5 rounded-lg bg-indigo-500 px-5 py-3 font-semibold">Login</button>
        </section>
      </main>
    );
  }
  if (allowedRole && user.role !== allowedRole) {
    return (
      <main className="flex-1 bg-slate-950 px-6 py-12 text-slate-100">
        <section className="mx-auto max-w-lg rounded-xl border border-slate-800 bg-slate-900 p-6 text-center">
          <h1 className="text-2xl font-bold">Access denied</h1>
          <p className="mt-3 text-slate-300">Your account does not have permission to view this page.</p>
        </section>
      </main>
    );
  }
  return children;
}

function ProfilePage() {
  const { authorizedRequest, user } = useAuth();
  const [profile, setProfile] = useState(user);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    authorizedRequest('/api/auth/me')
      .then((data) => {
        if (active) setProfile(data.user);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authorizedRequest]);

  if (loading) {
    return (
      <main className="flex-1 bg-slate-950 px-6 py-12 text-slate-400">
        <p className="mx-auto max-w-lg text-center">Loading profile...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex-1 bg-slate-950 px-6 py-12 text-slate-100">
        <div className="mx-auto max-w-lg"><StatusBanner message={error} type="error" /></div>
      </main>
    );
  }

  return (
    <main className="flex-1 bg-slate-950 px-6 py-10 text-slate-100">
      <section className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
        <h1 className="text-3xl font-bold">My Profile</h1>
        <dl className="mt-6 space-y-4">
          <div>
            <dt className="text-sm text-slate-400">Name</dt>
            <dd className="mt-1 font-semibold">{profile?.name}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-400">Email</dt>
            <dd className="mt-1 font-semibold">{profile?.email}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-400">Role</dt>
            <dd className="mt-1 font-semibold capitalize">{profile?.role}</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}

function CustomerDashboard() {
  const { authorizedRequest } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState(null);
  const [now] = useState(() => Date.now());

  const loadBookings = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await authorizedRequest('/api/bookings/me');
      setBookings(data.bookings || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    authorizedRequest('/api/bookings/me')
      .then((data) => {
        if (active) setBookings(data.bookings || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authorizedRequest]);

  const cancelBooking = async (bookingId) => {
    if (pendingId !== null) return;
    setPendingId(bookingId);
    setError('');
    try {
      await authorizedRequest(`/api/bookings/${bookingId}/cancel`, { method: 'POST' });
      await loadBookings();
    } catch (err) {
      setError(err.message);
    } finally {
      setPendingId(null);
    }
  };

  const upcoming = bookings.filter((booking) =>
    booking.status === 'confirmed' &&
    Number.isFinite(Date.parse(booking.event?.date_time)) &&
    Date.parse(booking.event.date_time) > now
  );
  const past = bookings.filter((booking) =>
    !(
      booking.status === 'confirmed' &&
      Number.isFinite(Date.parse(booking.event?.date_time)) &&
      Date.parse(booking.event.date_time) > now
    )
  );

  return (
    <main className="flex-1 bg-slate-950 px-6 py-10 text-slate-100">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-3xl font-bold">My Dashboard</h1>
        {loading && <p className="mt-6 text-slate-400">Loading bookings...</p>}
        {error && <div className="mt-6"><StatusBanner message={error} type="error" /></div>}
        {!loading && (
          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <section>
              <h2 className="text-xl font-bold">Upcoming bookings</h2>
              {upcoming.length === 0 ? (
                <p className="mt-4 text-slate-400">You have no upcoming bookings.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  {upcoming.map((booking) => (
                    <article key={booking.id} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                      <h3 className="font-bold">{booking.event.name}</h3>
                      <p className="mt-2 text-sm text-slate-300">{formatDate(booking.event.date_time)} · {booking.quantity} ticket(s)</p>
                      <button type="button" disabled={pendingId === booking.id} onClick={() => cancelBooking(booking.id)} className="mt-4 rounded-md border border-red-700 px-3 py-2 text-sm text-red-200 disabled:opacity-60">
                        {pendingId === booking.id ? 'Cancelling...' : 'Cancel booking'}
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <section>
              <h2 className="text-xl font-bold">Past bookings</h2>
              {past.length === 0 ? (
                <p className="mt-4 text-slate-400">No past bookings.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  {past.map((booking) => (
                    <article key={booking.id} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-bold">{booking.event.name}</h3>
                          <p className="mt-1 text-sm text-slate-400">{booking.quantity} ticket(s) · {formatPrice(booking.total_price)}</p>
                        </div>
                        <span className={booking.status === 'confirmed' ? 'text-emerald-300' : 'text-slate-400'}>{booking.status}</span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

const EMPTY_EVENT = {
  name: '',
  venue: '',
  category: '',
  date_time: '',
  ticket_price: 0,
  available_seats: 1,
};

function AdminDashboard({ navigate }) {
  const { authorizedRequest } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [form, setForm] = useState(EMPTY_EVENT);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [seatsTarget, setSeatsTarget] = useState(null);
  const [seatsToAdd, setSeatsToAdd] = useState(10);

  const loadEvents = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await authorizedRequest('/api/events/');
      setEvents(data.events || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    authorizedRequest('/api/events/')
      .then((data) => {
        if (active) setEvents(data.events || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authorizedRequest]);

  const [now] = useState(() => Date.now());

  const started = (event) =>
    Number.isFinite(Date.parse(event.date_time)) &&
    Date.parse(event.date_time) <= now;

  const saveEvent = async (event) => {
    event.preventDefault();
    if (saving) return;

    const ticketPrice = Number(form.ticket_price);
    const availableSeats = Number(form.available_seats);
    if (
      !form.name.trim() ||
      !form.venue.trim() ||
      !form.category.trim() ||
      !form.date_time ||
      !Number.isSafeInteger(ticketPrice) ||
      ticketPrice < 0 ||
      !Number.isSafeInteger(availableSeats) ||
      availableSeats < 1 ||
      !Number.isFinite(Date.parse(form.date_time)) ||
      Date.parse(form.date_time) <= Date.now()
    ) {
      setError('Please enter valid future event details, ticket price and inventory.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');
    const payload = {
      name: form.name.trim(),
      venue: form.venue.trim(),
      category: form.category.trim(),
      date_time: new Date(form.date_time).toISOString(),
      ticket_price: ticketPrice,
      available_seats: availableSeats,
    };

    try {
      if (editingId) {
        await authorizedRequest(`/api/events/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setMessage('Event updated successfully');
      } else {
        const created = await authorizedRequest('/api/events/', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMessage(`Event created successfully. Event code: ${created.event.event_code}`);
      }
      setForm(EMPTY_EVENT);
      setEditingId(null);
      await loadEvents();
    } catch (err) {
      setError(err.status === 409
        ? (err.message || 'Event has already started')
        : err.message);
    } finally {
      setSaving(false);
    }
  };

  const editEvent = (event) => {
    if (started(event)) {
      setError('Events that have already started cannot be edited.');
      return;
    }
    setEditingId(event.id);
    setForm({
      name: event.name,
      venue: event.venue,
      category: event.category,
      date_time: event.date_time,
      ticket_price: event.ticket_price,
      available_seats: event.available_seats,
    });
    setError('');
    setMessage('');
  };

  const confirmDelete = async () => {
    if (!deleteTarget || saving) return;
    setSaving(true);
    setError('');
    try {
      await authorizedRequest(`/api/events/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      setMessage('Event deleted successfully');
      setDeleteTarget(null);
      await loadEvents();
    } catch (err) {
      setError(err.status === 409
        ? 'This event has booking history and cannot be deleted.'
        : err.message);
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const confirmAddSeats = async (event) => {
    event.preventDefault();
    if (saving) return;
    if (!Number.isSafeInteger(seatsToAdd) || seatsToAdd <= 0) {
      setError('Seats to add must be a positive integer.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const result = await authorizedRequest(`/api/events/${seatsTarget.id}/add-seats`, {
        method: 'POST',
        body: JSON.stringify({ seats_to_add: seatsToAdd }),
      });
      setMessage(`Seats added successfully. Available seats: ${result.event.available_seats}`);
      setSeatsTarget(null);
      setSeatsToAdd(10);
      await loadEvents();
    } catch (err) {
      setError(err.status === 409
        ? 'Seats cannot be added because the event has already started.'
        : err.message);
    } finally {
      setSaving(false);
    }
  };

  const upcomingCount = events.filter((event) => Date.parse(event.date_time) > now).length;
  const pastCount = events.length - upcomingCount;

  const fields = [
    ['name', 'Name'],
    ['venue', 'Venue'],
    ['category', 'Category'],
  ];

  return (
    <main className="flex-1 bg-slate-950 px-6 py-10 text-slate-100">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-3xl font-bold">Admin dashboard</h1>
          <button type="button" onClick={loadEvents} disabled={loading} className="rounded-lg border border-slate-600 px-4 py-2 font-semibold hover:border-indigo-400 disabled:opacity-60">
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <article className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Total events</p>
            <p className="mt-2 text-3xl font-bold">{events.length}</p>
          </article>
          <article className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Upcoming events</p>
            <p className="mt-2 text-3xl font-bold">{upcomingCount}</p>
          </article>
          <article className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Past events</p>
            <p className="mt-2 text-3xl font-bold">{pastCount}</p>
          </article>
        </div>

        {error && <div className="mt-4"><StatusBanner message={error} type="error" /></div>}
        {message && <div className="mt-4"><StatusBanner message={message} type="success" /></div>}

        <form onSubmit={saveEvent} className="mt-6 grid gap-4 rounded-xl border border-slate-800 bg-slate-900 p-5 md:grid-cols-2">
          {fields.map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`admin-${key}`} className="mb-2 block text-sm font-semibold">{label}</label>
              <input id={`admin-${key}`} required value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} className={INPUT_CLASS} />
            </div>
          ))}
          <div>
            <label htmlFor="admin-date" className="mb-2 block text-sm font-semibold">Date and time</label>
            <input id="admin-date" type="datetime-local" required value={form.date_time ? form.date_time.slice(0, 16) : ''} onChange={(event) => setForm((current) => ({ ...current, date_time: event.target.value }))} className={INPUT_CLASS} />
          </div>
          <div>
            <label htmlFor="admin-price" className="mb-2 block text-sm font-semibold">Ticket price (paise)</label>
            <input id="admin-price" type="number" min="0" step="1" required value={form.ticket_price} onChange={(event) => setForm((current) => ({ ...current, ticket_price: event.target.value }))} className={INPUT_CLASS} />
          </div>
          <div>
            <label htmlFor="admin-seats" className="mb-2 block text-sm font-semibold">Available seats</label>
            <input id="admin-seats" type="number" min="1" step="1" required value={form.available_seats} onChange={(event) => setForm((current) => ({ ...current, available_seats: event.target.value }))} className={INPUT_CLASS} />
          </div>
          <button type="submit" disabled={saving} className="mt-auto rounded-lg bg-indigo-500 px-5 py-3 font-semibold disabled:opacity-60">
            {saving ? 'Saving...' : editingId ? 'Save changes' : 'Create event'}
          </button>
        </form>

        {loading ? (
          <p className="mt-6 text-slate-400" role="status">Loading events...</p>
        ) : events.length === 0 ? (
          <p className="mt-6 rounded-xl border border-slate-800 p-6 text-slate-400">No events have been created.</p>
        ) : (
          <div className="mt-6 space-y-3">
            {events.map((event) => (
              <article key={event.id} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs uppercase tracking-wide text-indigo-300">{started(event) ? 'Past' : 'Upcoming'} · {event.category}</p>
                    <h2 className="mt-1 break-words text-xl font-bold">{event.name}</h2>
                    <p className="mt-1 text-sm text-slate-400">{event.venue} · {formatDate(event.date_time)}</p>
                    <p className="mt-2 text-sm text-slate-300">{event.available_seats} seats · {formatPrice(event.ticket_price)} · {event.event_code}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={started(event)} onClick={() => editEvent(event)} className="rounded-md border border-slate-600 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50">Edit</button>
                    <button type="button" disabled={started(event)} onClick={() => {
                      setSeatsTarget(event);
                      setSeatsToAdd(10);
                    }} className="rounded-md border border-slate-600 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50">Add seats</button>
                    <button type="button" onClick={() => navigate(`/events/${event.id}`)} className="rounded-md border border-slate-600 px-3 py-2 text-sm">View</button>
                    <button type="button" onClick={() => setDeleteTarget(event)} className="rounded-md border border-red-700 px-3 py-2 text-sm text-red-200">Delete</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {seatsTarget && (
          <div role="dialog" aria-modal="true" aria-labelledby="add-seats-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
            <form onSubmit={confirmAddSeats} className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6">
              <h2 id="add-seats-title" className="text-xl font-bold">Add seats</h2>
              <p className="mt-2 text-sm text-slate-300">{seatsTarget.name}</p>
              <label htmlFor="seats-to-add" className="mt-5 block text-sm font-semibold">Seats to add</label>
              <input id="seats-to-add" type="number" min="1" step="1" required value={seatsToAdd} onChange={(event) => setSeatsToAdd(Number(event.target.value))} className={INPUT_CLASS} />
              <div className="mt-6 flex justify-end gap-3">
                <button type="button" onClick={() => setSeatsTarget(null)} className="rounded-lg border border-slate-600 px-4 py-2">Cancel</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-indigo-500 px-4 py-2 font-semibold disabled:opacity-60">{saving ? 'Adding...' : 'Add seats'}</button>
              </div>
            </form>
          </div>
        )}

        {deleteTarget && (
          <div role="dialog" aria-modal="true" aria-labelledby="delete-event-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
            <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6">
              <h2 id="delete-event-title" className="text-xl font-bold">Delete event?</h2>
              <p className="mt-3 text-sm text-slate-300">Delete <span className="font-semibold text-white">{deleteTarget.name}</span>? Events with booking history cannot be deleted.</p>
              <div className="mt-6 flex justify-end gap-3">
                <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-lg border border-slate-600 px-4 py-2">Cancel</button>
                <button type="button" disabled={saving} onClick={confirmDelete} className="rounded-lg border border-red-700 px-4 py-2 font-semibold text-red-200 disabled:opacity-60">{saving ? 'Deleting...' : 'Delete event'}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function AppShell() {
  const [path, setPath] = useState(readPath());

  useEffect(() => {
    const handlePopState = () => setPath(readPath());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (nextPath) => {
    if (readPath() !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPath(nextPath);
  };

  let page;
  if (path === '/' || path === '') {
    page = <LandingPage navigate={navigate} />;
  } else if (path === '/register') {
    page = <AuthPage mode="register" navigate={navigate} />;
  } else if (path === '/login') {
    page = <AuthPage mode="login" navigate={navigate} />;
  } else if (path === '/about') {
    page = (
      <StaticPage title="About Event Ticket Booking">
        <p>Discover upcoming events and manage ticket bookings through one clear, accessible experience.</p>
        <p>This MVP is built with React and connects directly to the Incubyte event booking API.</p>
      </StaticPage>
    );
  } else if (path === '/how-it-works') {
    page = (
      <StaticPage title="How It Works">
        <p>Browse public events, choose an upcoming event, and sign in as a customer to book tickets.</p>
        <p>Your booking is stored in the system and can be viewed or cancelled from the customer dashboard before the event starts.</p>
      </StaticPage>
    );
  } else if (path === '/events') {
    page = <BrowseEventsPage navigate={navigate} />;
  } else if (path.startsWith('/events/')) {
    const eventId = path.split('/')[2];
    page = <EventDetailsPage eventId={eventId} navigate={navigate} />;
  } else if (path === '/dashboard') {
    page = (
      <ProtectedView allowedRole="customer" navigate={navigate}>
        <CustomerDashboard navigate={navigate} />
      </ProtectedView>
    );
  } else if (path === '/profile') {
    page = (
      <ProtectedView allowedRole="customer" navigate={navigate}>
        <ProfilePage />
      </ProtectedView>
    );
  } else if (path === '/admin') {
    page = (
      <ProtectedView allowedRole="admin" navigate={navigate}>
        <AdminDashboard navigate={navigate} />
      </ProtectedView>
    );
  } else {
    page = (
      <main className="flex-1 bg-slate-950 px-6 py-12 text-slate-100">
        <section className="mx-auto max-w-lg rounded-xl border border-slate-800 bg-slate-900 p-6 text-center">
          <h1 className="text-2xl font-bold">Page not found</h1>
        </section>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950">
      <Navbar navigate={navigate} />
      {page}
      <Footer />
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}

export default App;
