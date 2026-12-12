function App() {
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
              className="rounded-lg bg-indigo-500 px-6 py-3 text-base font-semibold text-white shadow-lg shadow-indigo-950/40 hover:bg-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:ring-offset-2 focus:ring-offset-slate-900"
            >
              Get Started
            </button>
            <button
              type="button"
              className="rounded-lg border border-slate-600 bg-slate-800 px-6 py-3 text-base font-semibold text-white hover:border-slate-500 hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:ring-offset-2 focus:ring-offset-slate-900"
            >
              Browse Events
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}

export default App;