import express from 'express';

const app = express();

app.use(express.json());

app.get('/api/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Event Ticket Booking API is running'
    });
});

export default app;