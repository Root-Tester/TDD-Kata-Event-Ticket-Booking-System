import express from 'express';
import authRouter from './modules/auth/auth.routes.js';
import eventRouter from './modules/events/event.routes.js';

const app = express();

app.use(express.json());
app.use('/api/auth', authRouter);
app.use('/api/events', eventRouter);

app.get('/api/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Event Ticket Booking API is running'
    });
});

export default app;