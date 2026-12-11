import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { getBookingsForUser } from './booking.service.js';

const router = Router();

router.get('/me', authenticate, (req, res) => {
  if (req.user.role !== 'customer') {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }

  try {
    const bookings = getBookingsForUser(req.user.id);
    return res.status(200).json({
      success: true,
      bookings,
    });
  } catch (error) {
    console.error('Booking history retrieval failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

export default router;
