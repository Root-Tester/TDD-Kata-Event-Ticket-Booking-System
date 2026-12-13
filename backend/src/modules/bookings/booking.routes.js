import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import {
  cancelBooking,
  getBookingsForUser,
} from './booking.service.js';

const router = Router();

router.get('/me', authenticate, async (req, res) => {
  if (req.user.role !== 'customer') {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }

  try {
    const bookings = await getBookingsForUser(req.user.id);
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

router.post('/:id/cancel', authenticate, async (req, res) => {
  if (req.user.role !== 'customer') {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }

  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid booking ID',
    });
  }

  const bookingId = Number(req.params.id);
  if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid booking ID',
    });
  }

  try {
    const booking = await cancelBooking(bookingId, req.user.id);
    return res.status(200).json({
      success: true,
      booking,
    });
  } catch (error) {
    if (error.code === 'BOOKING_NOT_FOUND') {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    if (
      error.code === 'BOOKING_NOT_CANCELLABLE' ||
      error.code === 'EVENT_ALREADY_STARTED' ||
      error.code === 'CANCELLATION_INVENTORY_OVERFLOW'
    ) {
      return res.status(409).json({
        success: false,
        message: 'Booking cannot be cancelled',
      });
    }

    console.error('Booking cancellation failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

export default router;
