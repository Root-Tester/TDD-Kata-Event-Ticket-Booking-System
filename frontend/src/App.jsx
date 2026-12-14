import { useCallback, useEffect, useState } from 'react';
import { AuthProvider } from './AuthContext.jsx';
import { useAuth } from './useAuth.js';
import { apiRequest } from './api.js';

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-700 bg-slate-950/50 px-4 py-3 text-white shadow-sm outline-none transition placeholder:text-slate-500 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-400/15';

const EVENT_CATEGORIES = [
  'Art & Culture', 'Business', 'Charity', 'Comedy', 'Community', 'Concert',
  'Conference', 'Dance', 'Education', 'Family', 'Festival', 'Film', 'Food & Drink',
  'Fitness', 'Music', 'Networking', 'Sports', 'Technology', 'Theatre', 'Workshop', 'Other',
];
const CATEGORY_IMAGES = {
  Art: '/images/eventsphere/theatre_category_icon.webp',
  Business: '/images/eventsphere/conference_category_icon.webp',
  Charity: '/images/eventsphere/festival_category_icon.webp',
  Comedy: '/images/eventsphere/theatre_category_icon.webp',
  Community: '/images/eventsphere/festival_category_icon.webp',
  Concert: '/images/eventsphere/music_category_icon.webp',
  Conference: '/images/eventsphere/conference_category_icon.webp',
  Dance: '/images/eventsphere/music_category_icon.webp',
  Education: '/images/eventsphere/workshop_category_icon.webp',
  Family: '/images/eventsphere/festival_category_icon.webp',
  Festival: '/images/eventsphere/festival_category_icon.webp',
  Film: '/images/eventsphere/theatre_category_icon.webp',
  'Food & Drink': '/images/eventsphere/festival_category_icon.webp',
  Fitness: '/images/eventsphere/sports_category_icon.webp',
  Music: '/images/eventsphere/music_category_icon.webp',
  Networking: '/images/eventsphere/conference_category_icon.webp',
  Sports: '/images/eventsphere/sports_category_icon.webp',
  Technology: '/images/eventsphere/workshop_category_icon.webp',
  Theatre: '/images/eventsphere/theatre_category_icon.webp',
  Workshop: '/images/eventsphere/workshop_category_icon.webp',
};
const EVENT_IMAGE_TEMPLATES = [
  { label:'Music & concerts', path:CATEGORY_IMAGES.Music },
  { label:'Conferences', path:CATEGORY_IMAGES.Conference },
  { label:'Workshops', path:CATEGORY_IMAGES.Workshop },
  { label:'Theatre & comedy', path:CATEGORY_IMAGES.Theatre },
  { label:'Sports', path:CATEGORY_IMAGES.Sports },
  { label:'Festivals', path:CATEGORY_IMAGES.Festival },
  { label:'Concert banner', path:'/images/eventsphere/eventsphere_concert_hero_concept.webp' },
];
const optimizedStaticEventImage = (imageUrl) => (
  typeof imageUrl === 'string' &&
  imageUrl.startsWith('/images/eventsphere/') &&
  imageUrl.endsWith('.png')
    ? `${imageUrl.slice(0, -4)}.webp`
    : imageUrl
);
const eventImage = (event) => optimizedStaticEventImage(
  event.image_url || CATEGORY_IMAGES[event.category] ||
  '/images/eventsphere/eventsphere_concert_hero_concept.webp'
);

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
const localDatePart = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const localTimePart = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

function Navbar({ navigate }) {
  const { user, isAuthenticated, logout } = useAuth();
  const currentPath = readPath();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 text-white shadow-sm backdrop-blur-xl">
      <nav className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4" aria-label="Main navigation">
        <button type="button" onClick={() => navigate('/')} className="group flex items-center gap-2 text-lg font-extrabold tracking-tight text-white">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-xl shadow-lg shadow-indigo-950/40 transition group-hover:rotate-[-5deg]" aria-hidden="true">✦</span>
          <span>Event<span className="text-indigo-300">Sphere</span></span>
        </button>
        <div className="flex max-w-full flex-wrap items-center justify-end gap-1 text-xs sm:gap-2 sm:text-sm">
          {[["/events",'Events'],["/about",'About'],["/how-it-works",'How it Works'],["/settings",'Settings']].map(([path,label])=><button key={path} type="button" onClick={() => navigate(path)} aria-current={currentPath === path ? 'page' : undefined} className={`rounded-lg px-2.5 py-2 transition sm:px-3 ${currentPath === path ? 'bg-indigo-500/15 font-semibold text-indigo-200' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'}`}>{label}</button>)}
          {isAuthenticated ? (
            <>
              <button type="button" onClick={() => navigate(['admin', 'platform_admin'].includes(user.role) ? '/admin' : user.role === 'organiser' ? '/organiser' : '/dashboard')} className="rounded-lg px-2.5 py-2 text-slate-300 transition hover:bg-slate-800/70 hover:text-white sm:px-3">
                Dashboard
              </button>
              {user.role !== 'platform_admin' && (
                <button type="button" onClick={() => navigate('/profile')} className="rounded-lg px-2.5 py-2 text-slate-300 transition hover:bg-slate-800/70 hover:text-white sm:px-3">
                  Profile
                </button>
              )}
              <button type="button" onClick={handleLogout} className="ml-1 rounded-lg border border-slate-700 px-3 py-2 font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800">Logout</button>
            </>
          ) : (
            <div className="ml-1 flex gap-2"><button type="button" onClick={() => navigate('/login')} className="rounded-lg px-3 py-2 font-semibold text-slate-200 transition hover:bg-slate-800">Login</button><button type="button" onClick={() => navigate('/register')} className="rounded-lg bg-indigo-500 px-3 py-2 font-semibold text-white shadow-lg shadow-indigo-950/30 transition hover:bg-indigo-400">Get started</button></div>
          )}
        </div>
      </nav>
    </header>
  );
}

function Footer({ navigate }) {
  return (
    <footer className="border-t border-slate-800/80 bg-slate-950/80 px-5 py-8 text-sm text-slate-400 backdrop-blur sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="font-bold text-slate-200">Event<span className="text-indigo-300">Sphere</span></p><p className="mt-1">Discover · Book · Attend</p></div>
        <div className="flex flex-wrap gap-x-5 gap-y-2"><button type="button" onClick={() => navigate('/events')} className="transition hover:text-white">Browse events</button><span>Event Ticket Booking MVP</span></div>
      </div>
    </footer>
  );
}

function AppearanceSettingsPage({ appearance, setAppearance }) {
  return <main className="flex-1 bg-slate-950 px-4 py-10 text-slate-100 sm:px-6 sm:py-14"><section className="mx-auto max-w-4xl overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/20"><div className="border-b border-slate-800 bg-gradient-to-r from-indigo-950/70 to-transparent p-6 sm:p-9"><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Preferences</p><h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">Appearance</h1><p className="mt-2 text-indigo-200">Make EventSphere feel like yours.</p><p className="mt-2 max-w-2xl text-slate-300">Choose how the site looks on this device. System follows your device appearance setting.</p></div><div className="p-6 sm:p-9"><fieldset className="grid gap-4 md:grid-cols-3"><legend className="mb-3 text-sm font-semibold text-slate-200">Choose your appearance</legend>{[['light','☀','Light','Bright surfaces for daytime browsing'],['dark','☾','Dark','Deep navy surfaces with violet accents'],['system','◐','System','Automatically follow your device']].map(([value,icon,title,description])=><label key={value} className={`cursor-pointer rounded-2xl border p-5 transition hover:-translate-y-0.5 ${appearance===value?'border-indigo-400 bg-indigo-500/10 ring-2 ring-indigo-500/20':'border-slate-700 bg-slate-950/40 hover:border-slate-500'}`}><span className="flex items-center gap-3"><input type="radio" name="appearance" value={value} checked={appearance===value} onChange={()=>setAppearance(value)} className="accent-indigo-500"/><span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-500/15 text-xl text-indigo-300" aria-hidden="true">{icon}</span><span className="font-semibold text-white">{title}</span></span><span className="mt-4 block text-sm leading-6 text-slate-400">{description}</span></label>)}</fieldset><p role="status" className="mt-6 rounded-xl border border-emerald-800/70 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-300">Your appearance preference is saved on this device.</p></div></section></main>;
}

function StatusBanner({ message, type }) {
  if (!message) return null;
  const success = type === 'success';
  return (
    <div role={success ? 'status' : 'alert'} aria-live={success ? 'polite' : 'assertive'} className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${success ? 'border-emerald-700 bg-emerald-950/50 text-emerald-200' : 'border-red-700 bg-red-950/50 text-red-200'}`}>
      <span aria-hidden="true" className="mt-0.5 font-bold">{success ? '✓' : '!'}</span><p>{message}</p>
    </div>
  );
}

function LandingPage({ navigate }) {
  const { isAuthenticated, user } = useAuth();
  return (
    <main className="flex-1 bg-slate-950 px-4 py-8 text-slate-100 sm:px-6 sm:py-12">
      <section className="relative mx-auto max-w-7xl overflow-hidden rounded-3xl border border-indigo-400/20 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/70 px-5 py-9 shadow-2xl shadow-black/20 sm:px-10 sm:py-14 lg:px-16">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_0.9fr]">
          <div>
            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-indigo-300">Discover · Book · Attend</p>
            <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">Event Ticket Booking</h1>
            <p className="mt-3 text-2xl font-semibold text-indigo-200">Find your next live moment.</p>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300 sm:text-xl">Discover events and book tickets for concerts, conferences, workshops and more. Keep every plan and ticket in one place.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button type="button" onClick={() => navigate(isAuthenticated ? (['admin', 'platform_admin'].includes(user.role) ? '/admin' : user.role === 'organiser' ? '/organiser' : '/dashboard') : '/register')} className="rounded-lg bg-indigo-500 px-6 py-3 font-semibold text-white transition hover:bg-indigo-400">
            Get Started
          </button>
          <button type="button" onClick={() => navigate('/events')} className="rounded-lg border border-slate-600 bg-slate-800 px-6 py-3 font-semibold text-white transition hover:border-indigo-400 hover:bg-slate-700">
            Browse Events
          </button>
            </div>
          </div>
          <img src="/images/eventsphere/eventsphere_concert_hero_concept.webp" alt="A crowd enjoying a live concert beneath violet stage lights" width="645" height="168" fetchPriority="high" className="h-auto w-full rounded-2xl border border-indigo-300/20 object-cover shadow-2xl shadow-indigo-950/40" />
        </div>
      </section>
      <FeaturedEvents navigate={navigate} />
      <section className="mx-auto mt-14 max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold uppercase tracking-widest text-indigo-300">Explore by interest</p><h2 className="mt-2 text-2xl font-bold text-white">What are you in the mood for?</h2></div><button onClick={() => navigate('/events')} className="text-sm font-semibold text-indigo-300 hover:text-white">Browse all events →</button></div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{[['Music','music'],['Conference','conference'],['Workshop','workshop'],['Theatre','theatre'],['Sports','sports'],['Festival','festival']].map(([label, file]) => <button key={file} onClick={() => navigate('/events')} className="group rounded-2xl border border-slate-800 bg-slate-900 p-4 text-center transition hover:-translate-y-1 hover:border-indigo-500"><img src={`/images/eventsphere/${file}_category_icon.webp`} alt="" width="112" height="110" className="mx-auto h-16 w-16 object-contain"/><span className="mt-3 block font-semibold text-white">{label}</span></button>)}</div>
      </section>
      <section className="mx-auto mt-14 grid max-w-6xl gap-4 md:grid-cols-3">{[['customer','Your next great night out','Find events and manage tickets in one place.'],['organiser','Bring your event to life','Create events, manage capacity and see bookings.'],['admin','Keep the platform running smoothly','Support safe and reliable event operations.']].map(([role,title,desc]) => <article key={role} className="flex items-center gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-5"><img src={`/images/eventsphere/${role}_illustration.webp`} alt="" width="155" height="160" className="h-20 w-20 shrink-0 object-contain"/><div><h3 className="font-bold text-white">{title}</h3><p className="mt-1 text-sm text-slate-400">{desc}</p></div></article>)}</section>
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
    <section className="mx-auto mt-10 max-w-7xl px-1 sm:px-0">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">Picked for you</p><h2 className="mt-1 text-2xl font-bold text-white">Featured events</h2></div><button type="button" onClick={() => navigate('/events')} className="rounded-lg px-3 py-2 text-sm font-semibold text-indigo-300 transition hover:bg-indigo-500/10 hover:text-white">Browse all events →</button></div>
      {loading && <p className="mt-4 text-slate-400">Loading events...</p>}
      {error && <StatusBanner message={error} type="error" />}
      {!loading && !error && events.length === 0 && <p className="mt-4 text-slate-400">No upcoming events are available.</p>}
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {events.map((event) => (
          <article key={event.id} className="group overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 transition hover:-translate-y-1 hover:border-indigo-500/60">
            <img src={eventImage(event)} alt={`${event.category} event artwork`} width="640" height="360" loading="lazy" className="h-40 w-full object-cover transition duration-300 group-hover:scale-[1.02]" />
            <div className="p-5"><p className="text-xs font-semibold uppercase tracking-wide text-indigo-300">{event.category}</p>
            <h3 className="mt-2 text-lg font-bold text-white">{event.name}</h3>
            <p className="mt-2 text-sm text-slate-400">{event.venue}</p>
            <p className="mt-1 text-sm text-slate-300">{formatDate(event.date_time)}</p><p className="mt-2 text-sm font-semibold text-white">{formatPrice(event.ticket_price)} <span className="font-normal text-slate-400">per ticket</span></p>
            <button type="button" onClick={() => navigate(`/events/${event.id}`)} className="mt-4 text-sm font-semibold text-indigo-300 hover:text-indigo-200">View event →</button></div>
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
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [accountType, setAccountType] = useState('customer');
  const [organisationName, setOrganisationName] = useState('');
  const [organisationDescription, setOrganisationDescription] = useState('');
  const [organisationLocation, setOrganisationLocation] = useState('');
  const [organisationWebsite, setOrganisationWebsite] = useState('');
  const [administrativeDesignation, setAdministrativeDesignation] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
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
      const payload = mode === 'register' ? {
        name, email, password, confirmPassword, contactNumber, accountType, termsAccepted,
        ...(accountType === 'organiser' ? { organisationName, organisationDescription, organisationLocation, organisationWebsite } : {}),
        ...(accountType === 'admin' ? { administrativeDesignation } : {}),
      } : { email, password };
      const { response, result } = await postJson(endpoint, payload);
      if (mode === 'register') {
        if (response.status === 201) {
          setType('success');
          setMessage(accountType === 'admin'
            ? 'Registration submitted. Your operational Admin account will be available after Platform Admin approval.'
            : 'Account created successfully');
          setName('');
          setEmail('');
          setPassword('');
          setConfirmPassword('');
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
        const returnTo = new URLSearchParams(window.location.search).get('returnTo');
        const safeEventReturn = result.user.role === 'customer' && /^\/events\/\d+$/.test(returnTo || '');
        navigate(safeEventReturn ? returnTo : ['admin', 'platform_admin'].includes(result.user.role) ? '/admin' : result.user.role === 'organiser' ? '/organiser' : '/dashboard');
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
    <main className="flex flex-1 items-center bg-slate-950 px-4 py-8 text-slate-100 sm:px-6 sm:py-12">
      <section className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/30 md:grid-cols-[0.82fr_1.18fr]">
        <aside className="auth-visual relative flex min-h-48 flex-col justify-end overflow-hidden bg-gradient-to-br from-indigo-950 via-violet-950 to-slate-950 p-6 sm:p-9 md:min-h-full">
          <img src="/images/eventsphere/eventsphere_concert_hero_concept.webp" alt="" width="645" height="168" className="absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-screen" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/25 to-indigo-950/10" />
          <div className="relative"><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-200">Discover · Book · Attend</p><h2 className="mt-3 max-w-sm text-2xl font-extrabold text-white sm:text-3xl">Make room for a great experience.</h2><p className="mt-3 max-w-sm text-sm leading-6 text-slate-200">Find the events you love and keep your plans together in one place.</p></div>
        </aside>
        <div className="p-6 sm:p-9 lg:p-11">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">{mode === 'register' ? 'Join EventSphere' : 'Welcome back'}</p>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
          {mode === 'register' ? 'Create your account' : 'Login to your account'}
        </h1>
        <form className="mt-6 space-y-5" onSubmit={submit}>
          {mode === 'register' && (
            <div>
              <label htmlFor="full-name" className="mb-2 block text-sm font-semibold">Full Name</label>
              <input id="full-name" name="name" type="text" required value={name} onChange={(e) => setName(e.target.value)} className={INPUT_CLASS} />
            </div>
          )}
          {mode === 'register' && <>
            <label className="block text-sm font-semibold" htmlFor="account-type">Account type
              <select id="account-type" className={`${INPUT_CLASS} mt-2`} value={accountType} onChange={(e) => setAccountType(e.target.value)}>
                <option value="customer">Customer</option><option value="organiser">Organiser</option><option value="admin">Operational Admin (view only)</option>
              </select>
            </label>
            <label className="block text-sm font-semibold" htmlFor="contact-number">Contact number<input id="contact-number" required className={`${INPUT_CLASS} mt-2`} value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} /></label>
            {accountType === 'organiser' && <>
              <label className="block text-sm font-semibold" htmlFor="organisation-name">Organisation name<input id="organisation-name" required className={`${INPUT_CLASS} mt-2`} value={organisationName} onChange={(e) => setOrganisationName(e.target.value)} /></label>
              <label className="block text-sm font-semibold" htmlFor="organisation-description">Organisation description<textarea id="organisation-description" className={`${INPUT_CLASS} mt-2`} value={organisationDescription} onChange={(e) => setOrganisationDescription(e.target.value)} /></label>
              <label className="block text-sm font-semibold" htmlFor="organisation-location">Organisation location<input id="organisation-location" className={`${INPUT_CLASS} mt-2`} value={organisationLocation} onChange={(e) => setOrganisationLocation(e.target.value)} /></label>
              <label className="block text-sm font-semibold" htmlFor="organisation-website">Organisation website<input id="organisation-website" type="url" className={`${INPUT_CLASS} mt-2`} value={organisationWebsite} onChange={(e) => setOrganisationWebsite(e.target.value)} /></label>
            </>}
            {accountType === 'admin' && <label className="block text-sm font-semibold" htmlFor="admin-designation">Administrative designation<input id="admin-designation" required className={`${INPUT_CLASS} mt-2`} value={administrativeDesignation} onChange={(e) => setAdministrativeDesignation(e.target.value)} /></label>}
          </>}
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-semibold">Email</label>
            <input id="email" name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-semibold">Password</label>
            <div className="relative"><input id="password" name="password" type={passwordVisible ? 'text' : 'password'} required minLength={mode === 'register' ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT_CLASS} /><button type="button" className="absolute right-3 top-3 text-xs text-indigo-300" onClick={() => setPasswordVisible((visible) => !visible)} aria-label="Toggle visibility" aria-pressed={passwordVisible}>{passwordVisible ? 'Hide' : 'Show'}</button></div>
          </div>
          {mode === 'register' && <div>
            <label htmlFor="confirm-password" className="mb-2 block text-sm font-semibold">Confirm password</label>
            <div className="relative"><input id="confirm-password" name="confirmPassword" type={passwordVisible ? 'text' : 'password'} required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={INPUT_CLASS} /><button type="button" className="absolute right-3 top-3 text-xs text-indigo-300" onClick={() => setPasswordVisible((visible) => !visible)} aria-label="Toggle visibility" aria-pressed={passwordVisible}>{passwordVisible ? 'Hide' : 'Show'}</button></div>
            {confirmPassword && password !== confirmPassword && <p className="mt-2 text-sm text-red-300" role="alert">Passwords do not match. Re-enter the same password in both fields.</p>}
          </div>}
          {mode === 'register' && <section aria-labelledby="terms-heading" className="rounded-xl border border-slate-700 bg-slate-950/50 p-4">
            <h2 id="terms-heading" className="font-semibold text-white">Terms and conditions</h2>
            <p id="terms-copy" className="mt-2 text-sm leading-6 text-slate-300">Use accurate account information and keep your password private. Bookings are linked to your account; you may cancel only while a booking is eligible under the event schedule. This MVP does not process payments or refunds.</p>
            <label className="mt-3 flex items-start gap-3 text-sm text-slate-200"><input type="checkbox" required checked={termsAccepted} onChange={(e) => setTermsAccepted(e.target.checked)} aria-describedby="terms-copy" className="mt-1" /><span>I have read and agree to these terms and conditions.</span></label>
          </section>}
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
        </div>
      </section>
    </main>
  );
}

function StaticPage({ title, children }) {
  return (
    <main className="flex-1 bg-slate-950 px-4 py-10 text-slate-100 sm:px-6 sm:py-14">
      <section className="mx-auto max-w-5xl overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/20">
        <div className="relative overflow-hidden border-b border-slate-800 bg-gradient-to-br from-indigo-950/80 via-slate-900 to-slate-900 p-7 sm:p-12"><div className="absolute -right-10 -top-24 h-64 w-64 rounded-full bg-indigo-500/15 blur-3xl"/><p className="relative text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">EventSphere</p><h1 className="relative mt-2 text-3xl font-extrabold text-white sm:text-4xl">{title}</h1></div>
        <div className="space-y-5 p-7 text-base leading-8 text-slate-300 sm:p-12">{children}</div>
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
      if (key === 'category') {
        if (value.trim()) params.set(key, value.trim());
      } else if (value.trim()) params.set(key, value.trim());
    });
    if ([...params.keys()].length > 0) {
      loadEvents(params);
    } else {
      loadEvents();
    }
  };

  return (
    <main className="flex-1 bg-slate-950 px-4 py-8 text-slate-100 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-7xl">
        <div className="relative overflow-hidden rounded-3xl border border-indigo-400/20 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-7 sm:p-9">
          <div className="browse-hero-art absolute inset-y-0 right-0 hidden w-2/5 bg-cover bg-center opacity-30 lg:block" style={{ backgroundImage: "url('/images/eventsphere/eventsphere_concert_hero_concept.webp')" }} aria-hidden="true" />
          <div className="relative"><p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-300">Make a plan worth remembering</p><h1 className="mt-2 text-3xl font-bold text-white sm:text-4xl">Find your next event</h1><p className="mt-3 max-w-xl text-slate-300">Explore upcoming experiences, from live music to hands-on workshops.</p></div>
        </div>
        <form onSubmit={submit} className="mt-6 grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-xl shadow-black/10 md:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
          {['name', 'venue'].map((field) => (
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
          <div>
            <label htmlFor="filter-category" className="mb-2 block text-sm text-slate-300">Category</label>
            <select id="filter-category" value={filters.category} onChange={(event) => setFilters((current) => ({ ...current, category:event.target.value }))} className={INPUT_CLASS}>
              <option value="">All categories</option>{EVENT_CATEGORIES.map((category)=><option key={category} value={category}>{category}</option>)}
            </select>
          </div>
          <div className="flex items-end gap-2"><button type="submit" className="flex-1 rounded-xl bg-indigo-500 px-5 py-3 font-semibold text-white shadow-lg shadow-indigo-950/40 transition hover:bg-indigo-400">Search</button><button type="button" onClick={()=>{setFilters({name:'',venue:'',category:''});loadEvents();}} className="rounded-xl border border-slate-600 px-4 py-3 text-sm font-semibold text-slate-300 transition hover:border-indigo-400 hover:text-white">Clear</button></div>
        </form>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-2xl font-bold text-white">Upcoming events</h2><p className="mt-1 text-sm text-slate-400">{loading ? 'Finding events…' : `${events.length} ${events.length===1?'event':'events'} to explore`}</p></div></div>
        {loading && <div role="status" className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><span className="sr-only">Loading events...</span>{[1,2,3].map((item)=><div key={item} className="animate-pulse overflow-hidden rounded-2xl border border-slate-800 bg-slate-900"><div className="h-48 bg-slate-800"/><div className="space-y-3 p-5"><div className="h-3 w-24 rounded bg-slate-800"/><div className="h-5 w-3/4 rounded bg-slate-800"/><div className="h-3 w-1/2 rounded bg-slate-800"/></div></div>)}</div>}
        {error && <div className="mt-6"><StatusBanner message={error} type="error" /></div>}
        {!loading && !error && events.length === 0 && <section className="mt-6 rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-8 text-center"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-indigo-500/10 text-2xl text-indigo-300" aria-hidden="true">⌕</div><h2 className="mt-4 text-xl font-bold text-white">No events found</h2><p className="mt-2 text-sm text-slate-400">Try a different name, venue, or category, or clear the filters to see everything.</p><button type="button" onClick={()=>{setFilters({name:'',venue:'',category:''});loadEvents();}} className="mt-4 rounded-lg border border-indigo-400/50 px-4 py-2 text-sm font-semibold text-indigo-200 hover:bg-indigo-500/10">Clear filters</button></section>}
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <article key={event.id} className="group overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-lg shadow-black/10 transition duration-200 hover:-translate-y-1 hover:border-indigo-500/60 hover:shadow-xl hover:shadow-indigo-950/30">
              <div className="relative h-48 overflow-hidden bg-slate-800"><img src={eventImage(event)} alt={`${event.category} event artwork`} width="640" height="360" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105"/><span className="absolute left-4 top-4 rounded-full border border-white/20 bg-slate-950/75 px-3 py-1 text-xs font-semibold text-white backdrop-blur">{event.category}</span><span className="absolute bottom-3 left-4 rounded-lg bg-white px-3 py-2 text-center text-slate-900 shadow"><span className="block text-xs font-semibold uppercase text-indigo-600">{new Date(event.date_time).toLocaleDateString([], {month:'short'})}</span><span className="block text-xl font-bold leading-5">{new Date(event.date_time).getDate()}</span></span></div>
              <div className="p-5"><h3 className="line-clamp-1 text-xl font-bold text-white">{event.name}</h3><p className="mt-2 flex items-center gap-2 text-sm text-slate-400"><span aria-hidden="true">⌖</span><span className="line-clamp-1">{event.venue}</span></p><p className="mt-1 text-sm text-slate-300">{formatDate(event.date_time)}</p>{event.description && <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-400">{event.description}</p>}<div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-4"><div><span className="block text-xs text-slate-400">Price per ticket</span><span className="font-bold text-white">{formatPrice(event.ticket_price)}</span></div><button type="button" onClick={() => navigate(`/events/${event.id}`)} className="rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400">View event <span aria-hidden="true">→</span></button></div></div>
              {event.poster_name && <div className="border-t border-slate-800 px-5 py-3 text-sm"><p className="font-semibold text-slate-200">Posted by {event.poster_name}</p>{event.poster_organisation_name && <p className="mt-1 text-slate-400">{event.poster_organisation_name}</p>}{event.poster_email && <a className="mt-1 block break-all text-indigo-300 hover:text-indigo-200" href={`mailto:${event.poster_email}`}>{event.poster_email}</a>}{event.poster_contact_number && <a className="mt-1 block text-indigo-300 hover:text-indigo-200" href={`tel:${event.poster_contact_number}`}>{event.poster_contact_number}</a>}</div>}
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}

function EventDetailsPage({ eventId, navigate }) {
  const { authorizedRequest, isAuthenticated, user } = useAuth();
  const [event, setEvent] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [reportMessage, setReportMessage] = useState('');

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
      navigate(`/login?returnTo=${encodeURIComponent(`/events/${eventId}`)}`);
      return;
    }
    if (user?.role !== 'customer') {
      setError('Only customer accounts can book tickets. Please log in with a customer account.');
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

  const reportEvent = async (event) => {
    event.preventDefault();
    try {
      const result = await authorizedRequest(`/api/events/${eventId}/report`, { method:'POST', body:JSON.stringify({ reason:reportReason }) });
      setReportMessage(result.message); setReportReason('');
    } catch (err) { setReportMessage(err.message); }
  };

  if (loading) return <main className="flex-1 bg-slate-950 px-4 py-12 text-slate-400 sm:px-6"><div className="mx-auto max-w-5xl animate-pulse overflow-hidden rounded-3xl border border-slate-800 bg-slate-900"><div className="h-56 bg-slate-800 sm:h-80"/><div className="space-y-4 p-7"><div className="h-5 w-32 rounded bg-slate-800"/><div className="h-8 w-2/3 rounded bg-slate-800"/><div className="h-4 w-full max-w-xl rounded bg-slate-800"/></div></div></main>;
  if (!event) return <main className="flex flex-1 items-center bg-slate-950 px-4 py-12 text-slate-100 sm:px-6"><section className="mx-auto w-full max-w-xl rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center shadow-xl"><p className="text-xs font-bold uppercase tracking-widest text-indigo-300">EventSphere</p><h1 className="mt-2 text-2xl font-bold text-white">We couldn’t find this event</h1><p className="mt-2 text-slate-400">It may have been removed or the link may be incorrect.</p><button type="button" onClick={() => navigate('/events')} className="mt-5 rounded-xl bg-indigo-500 px-5 py-3 font-semibold text-white hover:bg-indigo-400">Browse events</button></section></main>;

  return (
    <main className="min-w-0 flex-1 bg-slate-950 px-4 py-8 text-slate-100 sm:px-6 sm:py-10">
      <section className="mx-auto w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/20">
        <div className="event-artwork-banner relative h-56 sm:h-96"><img src={eventImage(event)} alt={`${event.category} event artwork`} width="1200" height="630" fetchPriority="high" className="h-full w-full object-cover"/><div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/10 to-transparent"/><div className="absolute bottom-6 left-6 right-6 sm:left-10"><p className="inline-flex rounded-full border border-white/20 bg-slate-950/60 px-3 py-1 text-sm font-semibold text-indigo-200 backdrop-blur">{event.category}</p><h1 className="mt-3 max-w-4xl break-words text-3xl font-extrabold text-white sm:text-4xl lg:text-5xl">{event.name}</h1></div></div>
        <div className="p-6 sm:p-10">
        <div className="mt-6 grid min-w-0 grid-cols-1 gap-8 md:grid-cols-[minmax(0,1fr)_280px]">
          <div className="min-w-0 space-y-3 text-slate-300">
            <p className="break-words"><span className="font-semibold text-white">Venue:</span> {event.venue}</p>
            <p><span className="font-semibold text-white">Date:</span> {formatDate(event.date_time)}</p>
            <p><span className="font-semibold text-white">Available seats:</span> {event.available_seats}</p>
            {event.description && <section className="min-w-0 rounded-xl border border-slate-700 bg-slate-950/30 p-5"><h2 className="text-lg font-bold text-white">About this event</h2><p className="mt-2 break-words whitespace-pre-wrap leading-relaxed text-slate-300 [overflow-wrap:anywhere]">{event.description}</p></section>}
            {event.poster_name && <section className="rounded-xl border border-slate-700 bg-slate-950/30 p-5"><h2 className="text-lg font-bold text-white">Event contact</h2><p className="mt-2 text-slate-300">Posted by {event.poster_name}</p>{event.poster_organisation_name && <p className="mt-1 text-slate-400">{event.poster_organisation_name}</p>}{event.poster_email && <a className="mt-1 block break-all text-indigo-300 hover:text-indigo-200" href={`mailto:${event.poster_email}`}>{event.poster_email}</a>}{event.poster_contact_number && <a className="mt-1 block text-indigo-300 hover:text-indigo-200" href={`tel:${event.poster_contact_number}`}>{event.poster_contact_number}</a>}</section>}
            <div className="rounded-xl border border-slate-700 p-4">
              <p className="font-semibold text-white">General Admission</p>
              <p className="mt-1 text-indigo-300">{formatPrice(event.ticket_price)} per ticket</p>
            </div>
          </div>
          <aside className="min-w-0 rounded-xl border border-slate-700 p-5">
            <p className="text-sm text-slate-400">Price per ticket</p><p className="mt-1 text-2xl font-bold text-white">{formatPrice(event.ticket_price)}</p>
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
            <div className="mt-4 rounded-lg bg-slate-950/50 p-3"><p className="text-xs text-slate-400">Total for {quantity} {quantity === 1 ? 'ticket' : 'tickets'}</p><p className="mt-1 text-xl font-bold text-white">{formatPrice(event.ticket_price * quantity)}</p></div>
            {error && <div className="mt-4"><StatusBanner message={error} type="error" /></div>}
            {confirmation && <div className="mt-4"><StatusBanner message={confirmation} type="success" /></div>}
            <button type="button" disabled={pending || event.available_seats < 1} onClick={book} className="mt-4 w-full rounded-lg bg-indigo-500 px-4 py-3 font-semibold text-white disabled:opacity-60">
              {pending ? 'Booking...' : !isAuthenticated ? 'Log in to book tickets' : 'Book tickets'}
            </button>
            {isAuthenticated && <form onSubmit={reportEvent} className="mt-5 border-t border-slate-700 pt-4"><label htmlFor="report-reason" className="text-sm font-semibold">Report an issue</label><textarea id="report-reason" required minLength={5} maxLength={500} value={reportReason} onChange={(e)=>setReportReason(e.target.value)} className={`${INPUT_CLASS} mt-2 min-h-20`} placeholder="Tell our team what concerns you"/><button className="mt-2 text-sm font-semibold text-indigo-300">Submit report</button>{reportMessage && <p role="status" className="mt-2 text-sm text-slate-300">{reportMessage}</p>}</form>}
          </aside>
        </div>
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
  if (allowedRole && (Array.isArray(allowedRole) ? !allowedRole.includes(user.role) : user.role !== allowedRole)) {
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
  const { authorizedRequest, user, updateUser } = useAuth();
  const [profile, setProfile] = useState(user);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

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

  const saveProfile = async (event) => {
    event.preventDefault(); setError(''); setMessage('');
    try {
      const data = await authorizedRequest('/api/auth/me', { method: 'PUT', body: JSON.stringify(profile) });
      setProfile(data.user); updateUser?.(data.user); setMessage('Profile updated successfully');
    } catch (err) { setError(err.message); }
  };
  const changePassword = async (event) => {
    event.preventDefault(); setError(''); setPasswordMessage('');
    try {
      const data = await authorizedRequest('/api/auth/password', { method: 'PUT', body: JSON.stringify(passwords) });
      setPasswordMessage(data.message); setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) { setError(err.message); }
  };

  return (
    <main className="flex-1 bg-slate-950 px-4 py-10 text-slate-100 sm:px-6 sm:py-14">
      {error && <div className="mx-auto mb-5 w-full max-w-6xl"><StatusBanner message={error} type="error" /></div>}
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1.1fr_.9fr]">
      <section className="rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-xl shadow-black/10 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">Account settings</p><h1 className="mt-2 text-3xl font-extrabold text-white">My Profile</h1><p className="mt-2 text-sm text-slate-400">Keep your account and contact details up to date.</p>
        <form className="mt-6 space-y-4" onSubmit={saveProfile}>
          {['name', 'email', 'contact_number', ...(profile?.role === 'organiser' ? ['organisation_name', 'organisation_description', 'organisation_location', 'organisation_website'] : []), ...(profile?.role === 'admin' ? ['administrative_designation'] : [])].map((field) => (
            <label key={field} className="block text-sm capitalize text-slate-300">{field.replaceAll('_', ' ')}
              <input className={`${INPUT_CLASS} mt-1`} type={field === 'email' ? 'email' : 'text'} value={profile?.[field] || ''} onChange={(event) => setProfile({ ...profile, [field]: event.target.value })} />
            </label>
          ))}
          <StatusBanner message={message} type="success" />
          <button className="rounded-xl bg-indigo-500 px-5 py-3 font-semibold text-white shadow-lg shadow-indigo-950/30 transition hover:bg-indigo-400">Save profile</button>
        </form>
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
      <section className="rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-xl shadow-black/10 sm:p-8">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-indigo-500/15 text-xl text-indigo-300" aria-hidden="true">◆</div><h2 className="mt-4 text-xl font-bold text-white">Security</h2><p className="mt-1 text-sm text-slate-400">Choose a strong password you do not use elsewhere.</p>
        <form onSubmit={changePassword} className="mt-6 space-y-4">
          {['currentPassword', 'newPassword', 'confirmPassword'].map((field) => <label key={field} className="block text-sm capitalize text-slate-300">{field.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`)}<input required minLength={field === 'currentPassword' ? 1 : 8} type="password" className={`${INPUT_CLASS} mt-1`} value={passwords[field]} onChange={(event) => setPasswords({ ...passwords, [field]: event.target.value })} /></label>)}
          <StatusBanner message={passwordMessage} type="success" />
          <button className="rounded-xl border border-slate-600 px-5 py-3 font-semibold text-slate-100 transition hover:border-indigo-400 hover:bg-slate-800">Change password</button>
        </form>
      </section>
      </div>
    </main>
  );
}

function CustomerDashboard({ navigate }) {
  const { authorizedRequest, user } = useAuth();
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
    <main className="flex-1 bg-slate-950 px-4 py-10 text-slate-100 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-6xl">
        <section className="relative overflow-hidden rounded-3xl border border-indigo-400/20 bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-900 p-6 shadow-xl shadow-black/15 sm:p-9"><div className="absolute -right-10 -top-24 h-64 w-64 rounded-full bg-indigo-500/15 blur-3xl" /><div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Your EventSphere</p><h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">My Dashboard</h1><p className="mt-2 text-slate-300">Welcome back, {user?.name?.split(' ')[0] || 'there'}. Your plans and ticket history are all in one place.</p></div><button type="button" onClick={() => navigate('/events')} className="w-fit rounded-xl bg-indigo-500 px-5 py-3 font-semibold text-white shadow-lg shadow-indigo-950/30 transition hover:bg-indigo-400">Discover events <span aria-hidden="true">→</span></button></div></section>
        {loading && <p className="mt-6 text-slate-400">Loading bookings...</p>}
        {error && <div className="mt-6"><StatusBanner message={error} type="error" /></div>}
        {!loading && (
          <div className="mt-8 grid gap-5 lg:grid-cols-2">
            <section>
              <div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-indigo-300">Coming up</p><h2 className="mt-1 text-2xl font-bold text-white">Upcoming bookings</h2></div><span className="rounded-full bg-indigo-500/15 px-3 py-1 text-sm font-semibold text-indigo-200">{upcoming.length}</span></div>
              {upcoming.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-7 text-center"><p className="font-semibold text-slate-200">Nothing planned yet</p><p className="mt-2 text-sm text-slate-400">Explore events and find something you are excited about.</p><button type="button" onClick={() => navigate('/events')} className="mt-4 rounded-lg border border-indigo-400/50 px-4 py-2 text-sm font-semibold text-indigo-200 hover:bg-indigo-500/10">Browse events</button></div>
              ) : (
                <div className="mt-4 space-y-4">
                  {upcoming.map((booking) => (
                    <article key={booking.id} className="group rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/10 transition hover:border-indigo-500/40">
                      <div className="flex gap-4"><img src={eventImage(booking.event)} alt="" width="96" height="80" loading="lazy" className="h-20 w-24 shrink-0 rounded-xl object-cover"/><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-indigo-300">{booking.event.category}</p><h3 className="mt-1 truncate font-bold text-white">{booking.event.name}</h3><p className="mt-2 text-sm text-slate-300">{formatDate(booking.event.date_time)}</p><p className="mt-1 text-xs text-slate-400">{booking.quantity} ticket(s) · {formatPrice(booking.total_price)}</p></div></div>
                      <button type="button" disabled={pendingId === booking.id} onClick={() => cancelBooking(booking.id)} className="mt-4 rounded-lg border border-red-700/70 px-3 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-950/40 disabled:opacity-60">
                        {pendingId === booking.id ? 'Cancelling...' : 'Cancel booking'}
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <section>
              <div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-slate-400">History</p><h2 className="mt-1 text-2xl font-bold text-white">Past bookings</h2></div><span className="rounded-full bg-slate-800 px-3 py-1 text-sm font-semibold text-slate-300">{past.length}</span></div>
              {past.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-7 text-center"><p className="text-sm text-slate-400">Your completed and cancelled bookings will appear here.</p></div>
              ) : (
                <div className="mt-4 space-y-4">
                  {past.map((booking) => (
                    <article key={booking.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/10">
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
  description: '',
  date_time: '',
  ticket_price: '0.00',
  available_seats: 1,
  image_url: null,
};

function AdminDashboard({ navigate, embedded = false }) {
  const { authorizedRequest, user } = useAuth();
  const isOrganiser = user?.role === 'organiser';
  const canManage = user?.role === 'platform_admin' || isOrganiser;
  const canEditEvent = (event) => canManage && event.organiser_id === user?.id;
  const eventsEndpoint = isOrganiser ? '/api/events/organiser/me' : '/api/events/';
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [form, setForm] = useState(EMPTY_EVENT);
  const [categorySelection, setCategorySelection] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [seatsTarget, setSeatsTarget] = useState(null);
  const [seatsToAdd, setSeatsToAdd] = useState(10);
  const [bookingRows, setBookingRows] = useState({});
  const [bookingError, setBookingError] = useState('');
  const [reports, setReports] = useState([]);
  const [opsUsers, setOpsUsers] = useState([]);

  const loadEvents = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await authorizedRequest(eventsEndpoint);
      setEvents(data.events || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    authorizedRequest(eventsEndpoint)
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
  }, [authorizedRequest, eventsEndpoint]);

  useEffect(() => {
    if (!['admin','platform_admin'].includes(user?.role)) return;
    const userRequest = user.role === 'platform_admin' ? authorizedRequest('/api/platform/users') : authorizedRequest('/api/platform/ops/users');
    Promise.all([authorizedRequest('/api/platform/ops/reports'), userRequest])
      .then(([reportData, userData]) => { setReports(reportData.reports || []); setOpsUsers(userData.users || []); })
      .catch((err) => setError(err.message));
  }, [authorizedRequest, user?.role]);

  const [now] = useState(() => Date.now());

  const started = (event) =>
    Number.isFinite(Date.parse(event.date_time)) &&
    Date.parse(event.date_time) <= now;

  const saveEvent = async (event) => {
    event.preventDefault();
    if (saving) return;

    const ticketPriceInRupees = Number(form.ticket_price);
    const ticketPrice = Math.round(ticketPriceInRupees * 100);
    const availableSeats = Number(form.available_seats);
    const selectedDateTime = eventDate && eventTime
      ? new Date(`${eventDate}T${eventTime}`)
      : null;
    if (
      !form.name.trim() ||
      !form.venue.trim() ||
      !categorySelection.trim() ||
      !selectedDateTime ||
      !form.ticket_price.toString().trim() ||
      !Number.isFinite(ticketPriceInRupees) ||
      ticketPriceInRupees < 0 ||
      !Number.isSafeInteger(ticketPrice) ||
      Math.abs(ticketPriceInRupees * 100 - ticketPrice) > 1e-7 ||
      !Number.isSafeInteger(availableSeats) ||
      availableSeats < 1 ||
      !Number.isFinite(selectedDateTime.getTime()) ||
      selectedDateTime.getTime() <= Date.now()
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
      category: categorySelection,
      description: form.description.trim(),
      date_time: selectedDateTime.toISOString(),
      ticket_price: ticketPrice,
      available_seats: availableSeats,
      image_url: form.image_url ?? null,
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
      setCategorySelection('');
      setEventDate('');
      setEventTime('');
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
      description: event.description || '',
      date_time: event.date_time,
      ticket_price: (event.ticket_price / 100).toFixed(2),
      available_seats: event.available_seats,
      image_url: event.image_url || null,
    });
    const knownCategory = EVENT_CATEGORIES.includes(event.category);
    setCategorySelection(knownCategory ? event.category : 'Other');
    setEventDate(localDatePart(event.date_time));
    setEventTime(localTimePart(event.date_time));
    setError('');
    setMessage('');
  };

  const uploadEventImage = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png','image/jpeg','image/webp'].includes(file.type)) {
      setError('Choose a PNG, JPEG, or WebP image.');
      event.target.value = '';
      return;
    }
    if (file.size > 1_300_000) {
      setError('Event images must be 1.3 MB or smaller.');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((current) => ({ ...current, image_url: reader.result }));
      setError('');
    };
    reader.onerror = () => setError('The selected image could not be read. Please try another file.');
    reader.readAsDataURL(file);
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

  const loadBookings = async (eventId) => {
    setBookingError('');
    try {
      const data = await authorizedRequest(`/api/events/${eventId}/bookings`);
      setBookingRows((previous) => ({ ...previous, [eventId]: data.bookings || [] }));
    } catch (err) { setBookingError(err.message); }
  };

  const togglePublish = async (event) => {
    try {
      const published = event.moderation_status !== 'published';
      await authorizedRequest(`/api/events/${event.id}/publish`, { method:'PUT', body:JSON.stringify({ published }) });
      setEvents((current) => current.map((item) => item.id === event.id ? { ...item, moderation_status: published ? 'published' : 'unpublished' } : item));
    } catch (err) { setError(err.message); }
  };

  const moderateEvent = async (event, status) => {
    try {
      await authorizedRequest(`/api/platform/ops/events/${event.id}/status`, { method:'PUT', body:JSON.stringify({ status }) });
      setEvents((current) => current.map((item) => item.id === event.id ? { ...item, moderation_status: status } : item));
      setMessage(`Event ${status}`);
    } catch (err) { setError(err.message); }
  };

  const resolveReport = async (report, status) => {
    try {
      await authorizedRequest(`/api/platform/ops/reports/${report.id}`, { method:'PUT', body:JSON.stringify({ status }) });
      setReports((current) => current.filter((item) => item.id !== report.id));
    } catch (err) { setError(err.message); }
  };

  const upcomingCount = events.filter((event) => Date.parse(event.date_time) > now).length;
  const pastCount = events.length - upcomingCount;

  const fields = [
    ['name', 'Name'],
    ['venue', 'Venue'],
  ];
  const DashboardContainer = embedded ? 'div' : 'main';
  const dashboardSpacing = embedded ? 'mt-6' : 'flex-1 bg-slate-950 px-4 py-10 sm:px-6 sm:py-14';

  return (
    <DashboardContainer className={`${dashboardSpacing} text-slate-100`}>
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-5 rounded-3xl border border-indigo-400/20 bg-gradient-to-r from-indigo-950/70 via-slate-900 to-slate-900 p-6 shadow-xl shadow-black/10 sm:flex-row sm:items-end sm:justify-between sm:p-8">
          <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">{isOrganiser ? 'Your workspace' : user?.role === 'admin' ? 'Platform operations' : 'Platform controls'}</p><h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">{isOrganiser ? 'Organiser dashboard' : user?.role === 'admin' ? 'Operational dashboard' : 'Admin dashboard'}</h1><p className="mt-2 text-sm text-slate-300">{isOrganiser ? 'Create memorable events and keep track of your audience.' : user?.role === 'admin' ? 'Review platform activity and reported events.' : 'Manage events and review platform activity.'}</p></div>
          <button type="button" onClick={loadEvents} disabled={loading} className="w-fit rounded-xl border border-slate-600 bg-slate-950/50 px-4 py-2.5 font-semibold text-slate-200 transition hover:border-indigo-400 hover:text-white disabled:opacity-60">
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <article className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/10"><p className="text-sm text-slate-400">Total events</p><p className="mt-2 text-3xl font-extrabold text-white">{events.length}</p><p className="mt-1 text-xs text-slate-500">{isOrganiser ? 'In your workspace' : 'Across the platform'}</p>
          </article>
          <article className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Upcoming events</p><p className="mt-2 text-3xl font-extrabold text-white">{upcomingCount}</p><p className="mt-1 text-xs text-slate-500">Scheduled in the future</p>
          </article>
          <article className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Past events</p><p className="mt-2 text-3xl font-extrabold text-white">{pastCount}</p><p className="mt-1 text-xs text-slate-500">Completed or already started</p>
          </article>
        </div>

        {error && <div className="mt-4"><StatusBanner message={error} type="error" /></div>}
        {message && <div className="mt-4"><StatusBanner message={message} type="success" /></div>}

        {['admin','platform_admin'].includes(user?.role) && <section className="mt-7 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/10"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-indigo-300">Needs attention</p><h2 className="mt-1 text-xl font-bold text-white">Reported events</h2></div><span className="rounded-full bg-amber-500/10 px-3 py-1 text-sm font-semibold text-amber-200">{reports.length}</span></div>{reports.length ? reports.map((report) => <article key={report.id} className="mt-4 rounded-xl border border-slate-700 bg-slate-950/30 p-4"><h3 className="font-semibold text-white">{report.event_name}</h3><p className="mt-1 text-sm leading-6 text-slate-300">{report.reason}</p>{user?.role === 'platform_admin' && <div className="mt-3 flex flex-wrap gap-2"><button onClick={() => resolveReport(report,'reviewed')} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white">Mark reviewed</button><button onClick={() => { const target=events.find((event) => event.id===report.event_id); if(target) moderateEvent(target,'suspended'); resolveReport(report,'reviewed'); }} className="rounded-lg border border-red-700 px-3 py-2 text-sm font-semibold text-red-200">Suspend event</button></div>}</article>) : <p className="mt-4 rounded-xl border border-dashed border-slate-700 p-4 text-sm text-slate-400">No open reports. You are all caught up.</p>}</div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/10"><p className="text-xs font-bold uppercase tracking-widest text-indigo-300">Overview</p><h2 className="mt-1 text-xl font-bold text-white">Platform activity</h2><div className="mt-4 grid grid-cols-3 gap-2">{[[opsUsers.length,'Accounts'],[events.length,'Events'],[reports.length,'Reports']].map(([count,label])=><div key={label} className="rounded-xl bg-slate-950/50 p-3"><p className="text-xl font-bold text-white">{count}</p><p className="text-xs text-slate-400">{label}</p></div>)}</div><div className="mt-4 max-h-56 space-y-2 overflow-auto">{opsUsers.map((person) => <p key={person.id} className="flex justify-between gap-2 border-b border-slate-800 py-2 text-sm"><span className="text-slate-200">{person.name}</span><span className="capitalize text-slate-400">{person.role}</span></p>)}</div></div>
        </section>}

        {canManage && <form onSubmit={saveEvent} className="mt-6 grid gap-5 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-slate-900 to-slate-900/80 p-5 shadow-xl shadow-black/10 md:grid-cols-2 sm:p-7">
          <header className="md:col-span-2"><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">Share something memorable</p><h2 className="mt-1 text-2xl font-bold text-white">{editingId ? 'Update your event' : 'Create an event'}</h2><p className="mt-1 text-sm text-slate-400">Add the key details so guests know what to expect.</p></header>
          {fields.map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`admin-${key}`} className="mb-2 block text-sm font-semibold">{label}</label>
              <input id={`admin-${key}`} required value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} className={INPUT_CLASS} />
            </div>
          ))}
          <div>
            <label htmlFor="admin-category" className="mb-2 block text-sm font-semibold">Category</label>
            <select id="admin-category" required value={categorySelection} onChange={(event) => {
              setCategorySelection(event.target.value);
              setForm((current) => ({ ...current, category:event.target.value }));
            }} className={INPUT_CLASS}>
              <option value="" disabled>Select a category</option>{EVENT_CATEGORIES.map((category)=><option key={category} value={category}>{category}</option>)}
            </select>
          </div>
          <div className="md:col-span-2"><label htmlFor="admin-description" className="mb-2 block text-sm font-semibold">About this event <span className="font-normal text-slate-400">(optional)</span></label><textarea id="admin-description" rows="5" maxLength="5000" value={form.description} onChange={(event)=>setForm((current)=>({...current,description:event.target.value}))} placeholder="Tell guests what makes this event special, what they can expect, and who it is for." className={`${INPUT_CLASS} resize-y leading-relaxed`} /><p className="mt-1 text-right text-xs text-slate-400">{form.description.length}/5000</p></div>
          <section className="rounded-xl border border-slate-700 bg-slate-950/40 p-4 md:col-span-2" aria-labelledby="event-artwork-title">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 id="event-artwork-title" className="font-semibold text-white">Event artwork <span className="font-normal text-slate-400">(optional)</span></h3><p className="mt-1 text-xs text-slate-400">Choose a suggested design or upload your own PNG, JPEG, or WebP (up to 1.3 MB).</p></div>
              <label htmlFor="event-image-upload" className="cursor-pointer rounded-lg border border-indigo-400/50 px-4 py-2 text-sm font-semibold text-indigo-200 transition hover:bg-indigo-500/10">Upload image</label><input id="event-image-upload" type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadEventImage} className="sr-only" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">{[...EVENT_IMAGE_TEMPLATES].sort((a,b)=>Number(b.label.toLowerCase().includes(categorySelection.toLowerCase()))-Number(a.label.toLowerCase().includes(categorySelection.toLowerCase()))).map((template)=><button key={template.path} type="button" onClick={()=>setForm((current)=>({...current,image_url:template.path}))} aria-pressed={form.image_url===template.path} className={`overflow-hidden rounded-lg border text-left transition hover:border-indigo-400 ${form.image_url===template.path?'border-indigo-400 ring-2 ring-indigo-400/50':'border-slate-700'}`}><img src={template.path} alt={`${template.label} template preview`} width="320" height="80" loading="lazy" className="h-20 w-full bg-slate-800 object-cover"/><span className="block truncate px-2 py-2 text-xs text-slate-300">{template.label}</span></button>)}</div>
            {form.image_url && <div className="mt-4 flex items-center gap-3"><img src={optimizedStaticEventImage(form.image_url)} alt="Selected event artwork preview" width="128" height="80" className="h-20 w-32 rounded-lg object-cover"/><button type="button" onClick={()=>setForm((current)=>({...current,image_url:null}))} className="text-sm text-slate-300 underline hover:text-white">Remove artwork</button></div>}
          </section>
          <div>
            <label htmlFor="admin-date" className="mb-2 block text-sm font-semibold">Event date</label>
            <input id="admin-date" type="date" required min={localDatePart(now)} value={eventDate} onChange={(event) => setEventDate(event.target.value)} className={INPUT_CLASS} />
            <p className="mt-1 text-xs text-slate-400">Choose a date from the calendar.</p>
          </div>
          <div>
            <label htmlFor="admin-time" className="mb-2 block text-sm font-semibold">Start time</label>
            <input id="admin-time" type="time" required step="60" min={eventDate === localDatePart(now) ? localTimePart(now) : undefined} value={eventTime} onChange={(event) => setEventTime(event.target.value)} className={INPUT_CLASS} />
            <p className="mt-1 text-xs text-slate-400">Choose a time. On phones, this opens the device’s clock picker.</p>
          </div>
          <div>
            <label htmlFor="admin-price" className="mb-2 block text-sm font-semibold">Price per ticket (₹)</label>
            <input id="admin-price" type="number" min="0" step="0.01" required value={form.ticket_price} onChange={(event) => setForm((current) => ({ ...current, ticket_price: event.target.value }))} className={INPUT_CLASS} />
            <p className="mt-1 text-xs text-slate-400">This is the price for one ticket. The booking total updates with quantity.</p>
          </div>
          <div>
            <label htmlFor="admin-seats" className="mb-2 block text-sm font-semibold">Available seats</label>
            <input id="admin-seats" type="number" min="1" step="1" required value={form.available_seats} onChange={(event) => setForm((current) => ({ ...current, available_seats: event.target.value }))} className={INPUT_CLASS} />
          </div>
          <button type="submit" disabled={saving} className="mt-auto rounded-lg bg-indigo-500 px-5 py-3 font-semibold disabled:opacity-60">
            {saving ? 'Saving...' : editingId ? 'Save changes' : 'Create event'}
          </button>
        </form>}

        {loading ? (
          <p className="mt-6 text-slate-400" role="status">Loading events...</p>
        ) : events.length === 0 ? (
          <p className="mt-6 rounded-xl border border-slate-800 p-6 text-slate-400">No events have been created.</p>
        ) : (
          <div className="mt-6 space-y-3">
            {events.map((event) => (
              <article key={event.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/10 transition hover:border-indigo-500/30">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-center gap-4"><img src={eventImage(event)} alt="" width="128" height="96" loading="lazy" className="h-20 w-24 shrink-0 rounded-xl object-cover sm:h-24 sm:w-32"/><div className="min-w-0">
                    <p className="text-xs uppercase tracking-wide text-indigo-300">{started(event) ? 'Past' : 'Upcoming'} · {event.category}</p>
                    <h2 className="mt-1 break-words text-xl font-bold text-white">{event.name}</h2>
                    <p className="mt-1 text-sm text-slate-400">{event.venue} · {formatDate(event.date_time)}</p>
                    <p className="mt-2 text-sm text-slate-300">{event.available_seats} seats · {formatPrice(event.ticket_price)} per ticket</p><p className="mt-1 text-xs text-slate-500">Event code: {event.event_code}</p>
                    {event.poster_name && <div className="mt-2 text-xs text-slate-400"><p>Posted by {event.poster_name}{event.poster_organisation_name ? ` · ${event.poster_organisation_name}` : ''}</p>{event.poster_email && <a className="mt-1 block break-all text-indigo-300 hover:text-indigo-200" href={`mailto:${event.poster_email}`}>{event.poster_email}</a>}{event.poster_contact_number && <a className="mt-1 block text-indigo-300 hover:text-indigo-200" href={`tel:${event.poster_contact_number}`}>{event.poster_contact_number}</a>}</div>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(isOrganiser || user?.role === 'platform_admin') && <button type="button" onClick={() => loadBookings(event.id)} className="rounded-md border border-indigo-700 px-3 py-2 text-sm">View bookings</button>}
                    {isOrganiser && event.moderation_status !== 'suspended' && <button type="button" onClick={() => togglePublish(event)} className="rounded-md border border-slate-600 px-3 py-2 text-sm">{event.moderation_status === 'published' ? 'Unpublish' : 'Publish'}</button>}
                    {user?.role === 'platform_admin' && <button type="button" onClick={() => moderateEvent(event, event.moderation_status === 'suspended' ? 'published' : 'suspended')} className="rounded-md border border-amber-700 px-3 py-2 text-sm">{event.moderation_status === 'suspended' ? 'Unsuspend' : 'Suspend'}</button>}
                    {canEditEvent(event) && <button type="button" disabled={started(event)} onClick={() => editEvent(event)} className="rounded-md border border-slate-600 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50">Edit</button>}
                    {canEditEvent(event) && <button type="button" disabled={started(event)} onClick={() => {
                      setSeatsTarget(event);
                      setSeatsToAdd(10);
                    }} className="rounded-md border border-slate-600 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50">Add seats</button>}
                    <button type="button" onClick={() => navigate(`/events/${event.id}`)} className="rounded-md border border-slate-600 px-3 py-2 text-sm">View</button>
                    {canManage && <button type="button" onClick={() => setDeleteTarget(event)} className="rounded-md border border-red-700 px-3 py-2 text-sm text-red-200">Delete</button>}
                  </div>
                </div>
                {bookingError && <div className="mt-3"><StatusBanner message={bookingError} type="error" /></div>}
                {bookingRows[event.id] && <div className="mt-4 border-t border-slate-700 pt-3"><h3 className="font-semibold">Bookings ({bookingRows[event.id].length})</h3>{bookingRows[event.id].length === 0 ? <p className="mt-2 text-sm text-slate-400">No bookings yet.</p> : <div className="mt-2 space-y-2">{bookingRows[event.id].map((booking) => <p key={booking.id} className="text-sm text-slate-300">{booking.quantity} ticket(s) · {booking.status}</p>)}</div>}</div>}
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
    </DashboardContainer>
  );
}

function PlatformDashboard({ navigate }) {
  const { authorizedRequest } = useAuth();
  const [data, setData] = useState({ analytics:null, users:[], bookings:[], logs:[], pendingAdmins:[] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [analytics, users, bookings, logs, approvals] = await Promise.all([
        authorizedRequest('/api/platform/analytics'), authorizedRequest('/api/platform/users'),
        authorizedRequest('/api/platform/bookings'), authorizedRequest('/api/platform/audit'),
        authorizedRequest('/api/platform/admin-approvals'),
      ]);
      setData({ analytics:analytics, users:users.users || [], bookings:bookings.bookings || [], logs:logs.logs || [], pendingAdmins:approvals.users || [] });
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [authorizedRequest]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);
  const changeRole = async (person, role) => {
    try {
      await authorizedRequest(`/api/platform/users/${person.id}/role`, { method:'PUT', body:JSON.stringify({ role }) });
      setData((current) => ({ ...current, users:current.users.map((item) => item.id===person.id ? { ...item, role } : item) }));
    } catch (err) { setError(err.message); }
  };
  const approveAdmin = async (person) => {
    try {
      await authorizedRequest(`/api/platform/admin-approvals/${person.id}/approve`, { method:'PUT' });
      setData((current) => ({ ...current, pendingAdmins:current.pendingAdmins.filter((item) => item.id !== person.id), users:current.users.map((item) => item.id === person.id ? { ...item, admin_approved:1 } : item) }));
    } catch (err) { setError(err.message); }
  };
  return <main className="flex-1 bg-slate-950 px-4 py-10 text-slate-100 sm:px-6 sm:py-14"><div className="mx-auto max-w-7xl space-y-7">
    <header className="flex flex-col gap-5 rounded-3xl border border-indigo-400/20 bg-gradient-to-r from-indigo-950/80 via-slate-900 to-slate-900 p-6 sm:flex-row sm:items-end sm:justify-between sm:p-8"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Control centre</p><h1 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl">Platform Admin</h1><p className="mt-2 text-slate-300">Platform-wide operations and account management</p></div><button type="button" onClick={refresh} disabled={loading} className="w-fit rounded-xl border border-slate-600 bg-slate-950/50 px-4 py-2.5 font-semibold text-slate-200 transition hover:border-indigo-400 disabled:opacity-60">{loading ? 'Refreshing…' : 'Refresh data'}</button></header>
    {error && <StatusBanner message={error} type="error" />}
    {loading && <p role="status" className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-sm text-slate-400">Updating platform information…</p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[['Accounts',data.analytics?.users?.reduce((sum,row)=>sum+row.count,0) || 0,'Registered across all roles'],['Events',data.analytics?.events?.total || 0,'Created on EventSphere'],['Published',data.analytics?.events?.published || 0,'Available to customers'],['Tickets booked',data.analytics?.bookings?.tickets || 0,'Across all events']].map(([title,value,detail])=><article key={title} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/10"><p className="text-sm font-medium text-slate-400">{title}</p><p className="mt-2 text-3xl font-extrabold text-white">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></article>)}</div>
    <section className="overflow-hidden rounded-2xl border border-amber-400/25 bg-slate-900 shadow-lg shadow-black/10"><div className="border-b border-slate-800 p-5 sm:px-6"><p className="text-xs font-bold uppercase tracking-widest text-amber-300">Approval required</p><h2 className="mt-1 text-xl font-bold text-white">Operational Admin requests <span className="ml-2 rounded-full bg-amber-300/10 px-2.5 py-1 text-sm text-amber-200">{data.pendingAdmins.length}</span></h2><p className="mt-1 text-sm text-slate-400">New operational Admins can sign in only after approval.</p></div><div className="divide-y divide-slate-800">{data.pendingAdmins.map((person)=><div key={person.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"><div><p className="font-semibold text-white">{person.name}</p><p className="text-sm text-slate-400">{person.email}{person.administrative_designation ? ` · ${person.administrative_designation}` : ''}</p><p className="mt-1 text-xs text-slate-500">Registered {formatDate(person.created_at)}</p></div><button type="button" onClick={()=>approveAdmin(person)} className="w-fit rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-400">Approve account</button></div>)}{!loading && data.pendingAdmins.length===0 && <p className="p-6 text-sm text-slate-400">No operational Admin accounts are waiting for approval.</p>}</div></section>
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-lg shadow-black/10"><div className="border-b border-slate-800 p-5 sm:px-6"><p className="text-xs font-bold uppercase tracking-widest text-indigo-300">Access control</p><h2 className="mt-1 text-xl font-bold text-white">User management</h2></div><div className="divide-y divide-slate-800">{data.users.map((person)=><div key={person.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"><div><p className="font-semibold text-white">{person.name}</p><p className="text-sm text-slate-400">{person.email}</p></div><select aria-label={`Role for ${person.name}`} value={person.role} onChange={(e)=>changeRole(person,e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-slate-100 sm:w-auto"><option value="customer">Customer</option><option value="organiser">Organiser</option><option value="admin">Operational Admin</option><option value="platform_admin">Platform Admin</option></select></div>)}{!loading && data.users.length===0 && <p className="p-6 text-sm text-slate-400">No accounts found.</p>}</div></section>
    <div className="grid gap-6 xl:grid-cols-2"><section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/10 sm:p-6"><p className="text-xs font-bold uppercase tracking-widest text-indigo-300">Latest activity</p><h2 className="mt-1 text-xl font-bold text-white">Recent bookings</h2><div className="mt-4 space-y-2">{data.bookings.slice(0,20).map((booking)=><article key={booking.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/40 p-3 text-sm"><span className="font-medium text-slate-200">{booking.customer_name} · {booking.event_name}</span><span className="text-slate-400">{booking.quantity} ticket(s) · {booking.status}</span></article>)}{!loading && data.bookings.length===0 && <p className="rounded-xl border border-dashed border-slate-700 p-4 text-sm text-slate-400">No bookings have been made yet.</p>}</div></section>
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg shadow-black/10 sm:p-6"><p className="text-xs font-bold uppercase tracking-widest text-indigo-300">System history</p><h2 className="mt-1 text-xl font-bold text-white">Audit log</h2><div className="mt-4 max-h-80 space-y-2 overflow-auto">{data.logs.map((log)=><article key={log.id} className="rounded-xl border border-slate-800 bg-slate-950/30 p-3"><p className="font-semibold text-slate-200">{log.action}</p><p className="mt-1 text-xs text-slate-400">{log.entity_type} #{log.entity_id} · {formatDate(log.created_at)}</p></article>)}{!loading && data.logs.length===0 && <p className="rounded-xl border border-dashed border-slate-700 p-4 text-sm text-slate-400">Audit entries will appear here as platform actions occur.</p>}</div></section></div>
    <section className="border-t border-slate-800 pt-7"><p className="mb-4 text-xs font-bold uppercase tracking-widest text-indigo-300">Event management</p><AdminDashboard navigate={navigate} embedded /></section>
  </div></main>;
}

function AdminDashboardForRole({ navigate }) {
  const { user } = useAuth();
  return user?.role === 'platform_admin'
    ? <PlatformDashboard navigate={navigate} />
    : <AdminDashboard navigate={navigate} />;
}

function AppShell() {
  const [path, setPath] = useState(readPath());
  const [appearance, setAppearanceState] = useState(() => {
    const saved = window.localStorage.getItem('eventsphere-appearance');
    return ['light','dark','system'].includes(saved) ? saved : 'system';
  });
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true);
  const setAppearance = (value) => {
    setAppearanceState(value);
    window.localStorage.setItem('eventsphere-appearance', value);
  };
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return undefined;
    const update = (event) => setSystemDark(event.matches);
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    const handlePopState = () => setPath(readPath());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const pageTitles = {
      '/': 'Home',
      '/register': 'Create account',
      '/login': 'Log in',
      '/settings': 'Settings',
      '/about': 'About',
      '/how-it-works': 'How it works',
      '/events': 'Events',
      '/dashboard': 'Dashboard',
      '/profile': 'Profile',
      '/organiser': 'Organiser dashboard',
      '/admin': 'Admin dashboard',
    };
    const pageTitle = path.startsWith('/events/')
      ? 'Event details'
      : pageTitles[path] || 'Page not found';

    document.title = `${pageTitle} | TDD Kata: Event Ticket Booking System`;
  }, [path]);

  const navigate = (nextPath) => {
    const nextUrl = new URL(nextPath, window.location.origin);
    if (window.location.pathname + window.location.search !== nextUrl.pathname + nextUrl.search) {
      window.history.pushState({}, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
    }
    setPath(nextUrl.pathname);
  };

  let page;
  if (path === '/' || path === '') {
    page = <LandingPage navigate={navigate} />;
  } else if (path === '/register') {
    page = <AuthPage mode="register" navigate={navigate} />;
  } else if (path === '/login') {
    page = <AuthPage mode="login" navigate={navigate} />;
  } else if (path === '/settings') {
    page = <AppearanceSettingsPage appearance={appearance} setAppearance={setAppearance} />;
  } else if (path === '/about') {
    page = (
      <StaticPage title="About Event Ticket Booking">
        <p>Discover upcoming events and manage ticket bookings through one clear, accessible experience.</p>
        <p>This MVP is built with React and connects directly to the event booking API.</p>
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
      <ProtectedView navigate={navigate}>
        <ProfilePage />
      </ProtectedView>
    );
  } else if (path === '/organiser') {
    page = <ProtectedView allowedRole="organiser" navigate={navigate}><AdminDashboard navigate={navigate} /></ProtectedView>;
  } else if (path === '/admin') {
    page = (
      <ProtectedView allowedRole={['admin', 'platform_admin']} navigate={navigate}>
        <AdminDashboardForRole navigate={navigate} />
      </ProtectedView>
    );
  } else {
    page = (
      <main className="flex flex-1 items-center bg-slate-950 px-4 py-12 text-slate-100 sm:px-6">
        <section className="mx-auto w-full max-w-xl rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl shadow-black/20 sm:p-10">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-indigo-500/15 text-3xl font-extrabold text-indigo-300">404</span><h1 className="mt-5 text-2xl font-bold text-white">Page not found</h1><p className="mt-2 text-slate-400">This link may be out of date. Head back to events and find your next experience.</p><button type="button" onClick={() => navigate('/events')} className="mt-5 rounded-xl bg-indigo-500 px-5 py-3 font-semibold text-white hover:bg-indigo-400">Browse events</button>
        </section>
      </main>
    );
  }

  return (
    <div data-theme={appearance === 'system' ? (systemDark ? 'dark' : 'light') : appearance} className={`app-shell flex min-h-screen flex-col bg-slate-950`}>
      <Navbar navigate={navigate} />
      {page}
      <Footer navigate={navigate} />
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
