import { useState } from 'react';

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-600 bg-slate-900 px-4 py-3 text-white outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400';

const extractValidationError = (result, fallbackMessage) => {
  const fieldErrors = result?.errors?.fieldErrors;
  const firstFieldError = fieldErrors
    ? Object.values(fieldErrors).flat().find(Boolean)
    : null;
  return firstFieldError || fallbackMessage;
};

const postJson = async (url, payload) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  let result;
  try {
    result = await response.json();
  } catch {
    result = null;
  }

  return { response, result };
};

function App() {
  const [activeForm, setActiveForm] = useState(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState('');

  const openForm = (formType) => {
    setActiveForm(formType);
    setName('');
    setEmail('');
    setPassword('');
    setStatusMessage('');
    setStatusType('');
  };

  const handleRegistration = async (event) => {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setStatusMessage('');
    setStatusType('');

    try {
      const { response, result } = await postJson('/api/auth/register', {
        name,
        email,
        password,
      });

      if (response.status === 201) {
        setStatusType('success');
        setStatusMessage('Account created successfully');
        setName('');
        setEmail('');
        setPassword('');
        return;
      }

      if ([502, 503, 504].includes(response.status)) {
        setStatusType('error');
        setStatusMessage(
          'Registration service is temporarily unavailable. Please try again.'
        );
        return;
      }

      if (response.status === 409 && result?.message) {
        setStatusType('error');
        setStatusMessage(result.message);
        return;
      }

      if (response.status === 400) {
        setStatusType('error');
        setStatusMessage(
          extractValidationError(result, 'Please check your registration details')
        );
        return;
      }

      setStatusType('error');
      setStatusMessage(result?.message || 'Registration could not be completed');
    } catch {
      setStatusType('error');
      setStatusMessage('Unable to connect to the registration service');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogin = async (event) => {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setStatusMessage('');
    setStatusType('');

    try {
      const { response, result } = await postJson('/api/auth/login', {
        email,
        password,
      });

      if (response.status === 200) {
        setStatusType('success');
        setStatusMessage(
          result?.user?.name
            ? `Credentials verified for ${result.user.name}, but frontend session handling is not yet implemented.`
            : 'Credentials verified, but frontend session handling is not yet implemented.'
        );
        setEmail('');
        setPassword('');
        return;
      }

      if (response.status === 401) {
        setStatusType('error');
        setStatusMessage(result?.message || 'Invalid email or password');
        return;
      }

      if (response.status === 400) {
        setStatusType('error');
        setStatusMessage(
          extractValidationError(result, 'Please check your login details')
        );
        return;
      }

      setStatusType('error');
      setStatusMessage(
        result?.message || 'Unable to log in right now. Please try again.'
      );
    } catch {
      setStatusType('error');
      setStatusMessage('Unable to connect to the login service');
    } finally {
      setIsSubmitting(false);
    }
  };

  const statusBanner = statusMessage && (
    <p
      role="status"
      className={
        statusType === 'success'
          ? 'rounded-lg border border-emerald-700 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-200'
          : 'rounded-lg border border-red-700 bg-red-950/60 px-4 py-3 text-sm text-red-200'
      }
    >
      {statusMessage}
    </p>
  );

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100 sm:px-10 lg:flex lg:items-center lg:justify-center">
      <section className="mx-auto flex w-full max-w-6xl flex-col justify-center rounded-3xl border border-slate-800 bg-slate-900 px-6 py-12 shadow-2xl sm:px-10 lg:min-h-[520px] lg:px-16">
        <div className="max-w-3xl">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-indigo-300">
            Event discovery
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
            Event Ticket Booking
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300 sm:text-xl">
            Discover events and book tickets for the performances,
            conferences, and experiences you do not want to miss.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => openForm('register')}
              className="rounded-lg bg-indigo-500 px-6 py-3 text-base font-semibold text-white shadow-lg shadow-indigo-950/40 hover:bg-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:ring-offset-2 focus:ring-offset-slate-900"
            >
              Get Started
            </button>
            <button
              type="button"
              onClick={() => openForm('login')}
              className="rounded-lg border border-slate-600 bg-slate-800 px-6 py-3 text-base font-semibold text-white hover:border-slate-500 hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:ring-offset-2 focus:ring-offset-slate-900"
            >
              Login
            </button>
            <button
              type="button"
              className="rounded-lg border border-slate-600 bg-slate-800 px-6 py-3 text-base font-semibold text-white hover:border-slate-500 hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:ring-offset-2 focus:ring-offset-slate-900"
            >
              Browse Events
            </button>
          </div>

          {activeForm === 'register' && (
            <div className="mt-10 max-w-xl rounded-2xl border border-slate-700 bg-slate-950/60 p-6 sm:p-8">
              <h2 className="text-2xl font-bold text-white">
                Create your account
              </h2>

              <form className="mt-6 space-y-5" onSubmit={handleRegistration}>
                <div>
                  <label
                    htmlFor="full-name"
                    className="mb-2 block text-sm font-semibold text-slate-200"
                  >
                    Full Name
                  </label>
                  <input
                    id="full-name"
                    name="name"
                    type="text"
                    required
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="email"
                    className="mb-2 block text-sm font-semibold text-slate-200"
                  >
                    Email
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="password"
                    className="mb-2 block text-sm font-semibold text-slate-200"
                  >
                    Password
                  </label>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                {statusBanner}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-lg bg-indigo-500 px-6 py-3 text-base font-semibold text-white hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:ring-offset-2 focus:ring-offset-slate-950"
                >
                  {isSubmitting ? 'Creating Account...' : 'Create Account'}
                </button>
              </form>

              <p className="mt-4 text-sm text-slate-300">
                Already have an account?{' '}
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => openForm('login')}
                  className="font-semibold text-indigo-300 underline underline-offset-4 hover:text-indigo-200 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Login
                </button>
              </p>
            </div>
          )}

          {activeForm === 'login' && (
            <div className="mt-10 max-w-xl rounded-2xl border border-slate-700 bg-slate-950/60 p-6 sm:p-8">
              <h2 className="text-2xl font-bold text-white">
                Login to your account
              </h2>

              <form className="mt-6 space-y-5" onSubmit={handleLogin}>
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-2 block text-sm font-semibold text-slate-200"
                  >
                    Email
                  </label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-2 block text-sm font-semibold text-slate-200"
                  >
                    Password
                  </label>
                  <input
                    id="login-password"
                    name="password"
                    type="password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                {statusBanner}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-lg bg-indigo-500 px-6 py-3 text-base font-semibold text-white hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:ring-offset-2 focus:ring-offset-slate-950"
                >
                  {isSubmitting ? 'Logging In...' : 'Login'}
                </button>
              </form>

              <p className="mt-4 text-sm text-slate-300">
                Need an account?{' '}
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => openForm('register')}
                  className="font-semibold text-indigo-300 underline underline-offset-4 hover:text-indigo-200 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Create an account
                </button>
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

export default App;