import express from 'express';
import authRouter from './modules/auth/auth.routes.js';
import eventRouter from './modules/events/event.routes.js';
import bookingRouter from './modules/bookings/booking.routes.js';
import platformRouter from './modules/platform/platform.routes.js';
import db from './database/init.js';
import { seedAdmin } from './database/seed.js';

const app = express();

app.use(express.json({ limit: '2mb' }));

app.use((req, res, next) => {
  const origin = req.get('Origin');
  const configuredOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  if (origin && configuredOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  }

  if (req.method === 'OPTIONS') {
    if (origin && configuredOrigins.includes(origin)) {
      return res.status(204).send();
    }
  }

  return next();
});

const vercelInitialization = process.env.VERCEL
  ? seedAdmin(db, { required: true })
  : null;

if (vercelInitialization) {
  app.use((req, res, next) => {
    vercelInitialization.then(() => next(), next);
  });
}

app.use('/api/auth', authRouter);
app.use('/api/events', eventRouter);
app.use('/api/bookings', bookingRouter);
app.use('/api/platform', platformRouter);

app.get('/api/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Event Ticket Booking API is running'
    });
});

export default app;
