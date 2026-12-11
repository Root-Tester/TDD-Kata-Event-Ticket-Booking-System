import { Router } from 'express';
import { authenticate, requireAdmin } from '../../middleware/auth.middleware.js';
import {
  validateEventVenue,
  validateEventCategory,
  validateEventDateTime,
  validateTicketPrice,
  validateAvailableSeats,
  validateEventName,
  validateEventCode,
} from './event.validation.js';
import {
  createEvent,
  DuplicateEventCodeError,
  getUpcomingEvents,
} from './event.service.js';

const router = Router();

const eventFields = [
  'event_code',
  'name',
  'venue',
  'category',
  'date_time',
  'ticket_price',
  'available_seats',
];

router.get('/', (req, res) => {
  try {
    const events = getUpcomingEvents();

    return res.status(200).json({
      success: true,
      events,
    });
  } catch (error) {
    console.error('Event listing failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.post('/', authenticate, requireAdmin, (req, res) => {
  if (
    typeof req.body !== 'object' ||
    req.body === null ||
    Array.isArray(req.body)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  const keys = Object.keys(req.body);
  if (
    keys.length !== eventFields.length ||
    eventFields.some((field) => !Object.prototype.hasOwnProperty.call(req.body, field)) ||
    keys.some((field) => !eventFields.includes(field))
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  const event = req.body;
  const valid =
    validateEventCode(event.event_code) &&
    validateEventName(event.name) &&
    validateEventVenue(event.venue) &&
    validateEventCategory(event.category) &&
    validateEventDateTime(event.date_time) &&
    validateTicketPrice(event.ticket_price) &&
    validateAvailableSeats(event.available_seats);

  if (!valid) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  try {
    const createdEvent = createEvent(event);

    return res.status(201).json({
      success: true,
      event: createdEvent,
    });
  } catch (error) {
    if (error instanceof DuplicateEventCodeError) {
      return res.status(409).json({
        success: false,
        message: 'Event code is already registered',
      });
    }

    console.error('Event creation failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

export default router;
