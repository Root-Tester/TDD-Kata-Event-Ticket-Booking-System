import { Router } from 'express';
import {
  authenticate,
  optionallyAuthenticate,
  requireAdmin,
  requireOrganiser,
  requireEventManager,
} from '../../middleware/auth.middleware.js';
import {
  validateEventVenue,
  validateEventCategory,
  validateEventDateTime,
  validateTicketPrice,
  validateAvailableSeats,
  validateEventName,
  validateBookingQuantity,
} from './event.validation.js';
import { createBooking } from '../bookings/booking.service.js';
import db from '../../database/init.js';
import { getRow, getRows, runStatement } from '../../database/query.js';
import {
  createEvent,
  getUpcomingEvents,
  getEventById,
  searchEvents,
  updateEvent,
  deleteEvent,
  addSeatsToEvent,
  EventHasBookingsError,
  getAllEvents,
  getOrganiserEvents,
  EventOwnershipError,
} from './event.service.js';

const router = Router();

const eventFields = [
  'name',
  'venue',
  'category',
  'date_time',
  'ticket_price',
  'available_seats',
];
const EVENT_TEMPLATE_IMAGES = new Set([
  '/images/eventsphere/music_category_icon.webp',
  '/images/eventsphere/conference_category_icon.webp',
  '/images/eventsphere/workshop_category_icon.webp',
  '/images/eventsphere/theatre_category_icon.webp',
  '/images/eventsphere/sports_category_icon.webp',
  '/images/eventsphere/festival_category_icon.webp',
  '/images/eventsphere/eventsphere_concert_hero_concept.webp',
  '/images/eventsphere/music_category_icon.png',
  '/images/eventsphere/conference_category_icon.png',
  '/images/eventsphere/workshop_category_icon.png',
  '/images/eventsphere/theatre_category_icon.png',
  '/images/eventsphere/sports_category_icon.png',
  '/images/eventsphere/festival_category_icon.png',
  '/images/eventsphere/eventsphere_concert_hero_concept.png',
]);
const isValidEventImage = (image) =>
  image === undefined || image === null ||
  (typeof image === 'string' && (
    EVENT_TEMPLATE_IMAGES.has(image) ||
    (image.length <= 1_800_000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image))
  ));
const hasEventPayloadFields = (body) => {
  const keys = Object.keys(body);
  return eventFields.every((field) => Object.prototype.hasOwnProperty.call(body, field)) &&
    keys.every((field) => [...eventFields, 'image_url', 'description'].includes(field));
};
const isValidEventDescription = (description) =>
  description === undefined || description === null ||
  (typeof description === 'string' && description.length <= 5000);

const searchFields = [
  'name',
  'venue',
  'category',
  'dateFrom',
  'dateTo',
  'minPrice',
  'maxPrice',
];

const isValidDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const escapeLikeValue = (value) => {
  return value.trim().replace(/[\\%_]/g, '\\$&');
};

router.get('/search', async (req, res) => {
  const queryKeys = Object.keys(req.query);
  if (
    queryKeys.length === 0 ||
    queryKeys.some((key) => !searchFields.includes(key))
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid search filters',
    });
  }

  const filters = {};

  for (const field of ['name', 'venue', 'category']) {
    if (Object.prototype.hasOwnProperty.call(req.query, field)) {
      const value = req.query[field];
      if (
        typeof value !== 'string' ||
        value.trim().length === 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid search filters',
        });
      }
      filters[field] = escapeLikeValue(value);
    }
  }

  for (const field of ['dateFrom', 'dateTo']) {
    if (Object.prototype.hasOwnProperty.call(req.query, field)) {
      const value = req.query[field];
      if (!isValidDate(value)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid search filters',
        });
      }
      filters[field] = value;
    }
  }

  if (
    filters.dateFrom &&
    filters.dateTo &&
    filters.dateFrom > filters.dateTo
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid search filters',
    });
  }

  for (const field of ['minPrice', 'maxPrice']) {
    if (Object.prototype.hasOwnProperty.call(req.query, field)) {
      const value = req.query[field];
      if (
        typeof value !== 'string' ||
        !/^\d+$/.test(value)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid search filters',
        });
      }

      const price = Number(value);
      if (!Number.isSafeInteger(price) || price < 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid search filters',
        });
      }
      filters[field] = price;
    }
  }

  if (
    filters.minPrice !== undefined &&
    filters.maxPrice !== undefined &&
    filters.minPrice > filters.maxPrice
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid search filters',
    });
  }

  try {
    const events = await searchEvents(filters);

    return res.status(200).json({
      success: true,
      events,
    });
  } catch (error) {
    console.error('Event search failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.get('/', optionallyAuthenticate, async (req, res) => {
  try {
    const events = ['admin', 'platform_admin'].includes(req.user?.role)
      ? await getAllEvents()
      : await getUpcomingEvents();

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

router.get(
  '/organiser/me',
  authenticate,
  requireOrganiser,
  async (req, res) => {
    try {
      return res.status(200).json({
        success: true,
        events: await getOrganiserEvents(req.user.id),
      });
    } catch (error) {
      console.error('Organiser event listing failed:', error);
      return res.status(500).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
);

router.put('/:id/publish', authenticate, requireOrganiser, async (req, res) => {
  if (!/^\d+$/.test(req.params.id) || typeof req.body?.published !== 'boolean') return res.status(400).json({ success:false, message:'Invalid publish update' });
  const result = await runStatement(db, `UPDATE events SET moderation_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND organiser_id=? AND moderation_status IN ('published','unpublished')`, req.body.published ? 'published' : 'unpublished', Number(req.params.id), req.user.id);
  if (!result.changes) return res.status(404).json({ success:false, message:'Event not found or not owned by this organiser' });
  res.json({ success:true, published:req.body.published });
});

router.get('/:id/bookings', authenticate, requireEventManager, async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

  const eventId = Number(req.params.id);
  if (!Number.isSafeInteger(eventId) || eventId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

  try {
    const event = await getEventById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    if (
      req.user.role === 'organiser' &&
      event.organiser_id !== req.user.id
    ) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden',
      });
    }

    const bookings = await getRows(db, `
      SELECT
        b.id,
        b.user_id,
        b.event_id,
        b.quantity,
        b.unit_price_snapshot,
        b.total_price,
        b.booked_at,
        b.status,
        u.name AS customer_name,
        u.email AS customer_email
      FROM bookings AS b
      JOIN users AS u ON u.id = b.user_id
      WHERE b.event_id = ?
      ORDER BY b.booked_at DESC, b.id DESC
    `, eventId);

    return res.status(200).json({
      success: true,
      bookings,
    });
  } catch (error) {
    console.error('Event booking listing failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.post('/:id/report', authenticate, async (req, res) => {
  if (!/^\d+$/.test(req.params.id) || typeof req.body?.reason !== 'string' || req.body.reason.trim().length < 5 || req.body.reason.trim().length > 500) {
    return res.status(400).json({ success:false, message:'Please provide a report reason between 5 and 500 characters' });
  }
  const eventId = Number(req.params.id);
  if (!await getEventById(eventId)) return res.status(404).json({ success:false, message:'Event not found' });
  await runStatement(db, 'INSERT INTO event_reports(event_id,reporter_id,reason) VALUES(?,?,?)', eventId, req.user.id, req.body.reason.trim());
  return res.status(201).json({ success:true, message:'Report submitted for review' });
});

router.get('/:id', optionallyAuthenticate, async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

  const eventId = Number(req.params.id);
  if (!Number.isSafeInteger(eventId) || eventId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

  try {
    const event = await getEventById(eventId);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }
    if (event.moderation_status === 'suspended' && !['admin', 'platform_admin'].includes(req.user?.role)) {
      return res.status(404).json({ success:false, message:'Event not found' });
    }

    return res.status(200).json({
      success: true,
      event,
    });
  } catch (error) {
    console.error('Event retrieval failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.post('/:id/book', authenticate, async (req, res) => {
  if (req.user.role !== 'customer') {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }

  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

  const eventId = Number(req.params.id);
  if (!Number.isSafeInteger(eventId) || eventId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

  if (
    typeof req.body !== 'object' ||
    req.body === null ||
    Array.isArray(req.body) ||
    Object.keys(req.body).length !== 1 ||
    !Object.prototype.hasOwnProperty.call(req.body, 'quantity')
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  const { quantity } = req.body;
  if (!validateBookingQuantity(quantity)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  try {
    const booking = await createBooking(req.user.id, eventId, quantity);
    return res.status(201).json({
      success: true,
      booking,
    });
  } catch (error) {
    const statusByErrorCode = {
      EVENT_NOT_FOUND: 404,
      INVALID_QUANTITY: 400,
      INSUFFICIENT_SEATS: 409,
      EVENT_ALREADY_STARTED: 409,
      TOTAL_PRICE_OVERFLOW: 400,
    };
    const status = statusByErrorCode[error.code];

    if (status) {
      return res.status(status).json({
        success: false,
        message: 'Booking could not be completed',
      });
    }

    console.error('Booking creation failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.post('/:id/add-seats', authenticate, requireEventManager, async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

  const eventId = Number(req.params.id);
  if (!Number.isSafeInteger(eventId) || eventId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

  if (
    typeof req.body !== 'object' ||
    req.body === null ||
    Array.isArray(req.body) ||
    Object.keys(req.body).length !== 1 ||
    !Object.prototype.hasOwnProperty.call(req.body, 'seats_to_add')
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  const seatsToAdd = req.body.seats_to_add;
  if (
    !Number.isSafeInteger(seatsToAdd) ||
    seatsToAdd <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  try {
    const result = await addSeatsToEvent(
      eventId,
      seatsToAdd,
      {
        organiserId: req.user.id,
        restrictToOwner: true,
      }
    );

    if (result.status === 'not_found') {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    if (result.status === 'overflow') {
      return res.status(400).json({
        success: false,
        message: 'Invalid input',
      });
    }

    if (result.status === 'started') {
      return res.status(409).json({
        success: false,
        message: 'Event has already started',
      });
    }

    if (result.status === 'forbidden') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden',
      });
    }

    return res.status(200).json({
      success: true,
      event: result.event,
    });
  } catch (error) {
    console.error('Adding seats failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.delete('/:id', authenticate, requireEventManager, async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

  const eventId = Number(req.params.id);
  if (!Number.isSafeInteger(eventId) || eventId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

  try {
    const deleted = await deleteEvent(
      eventId,
      {
        organiserId: req.user.role === 'organiser' ? req.user.id : null,
        restrictToOwner: req.user.role === 'organiser',
      }
    );

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    return res.status(204).send();
  } catch (error) {
    if (error instanceof EventOwnershipError) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden',
      });
    }
    if (error instanceof EventHasBookingsError) {
      return res.status(409).json({
        success: false,
        message: 'Event has associated bookings',
      });
    }

    console.error('Event deletion failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.put('/:id', authenticate, requireEventManager, async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

  const eventId = Number(req.params.id);
  if (!Number.isSafeInteger(eventId) || eventId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid event ID',
    });
  }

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
  if (!hasEventPayloadFields(req.body)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  const event = req.body;
  const valid =
    validateEventName(event.name) &&
    validateEventVenue(event.venue) &&
    validateEventCategory(event.category) &&
    validateEventDateTime(event.date_time) &&
    validateTicketPrice(event.ticket_price) &&
    validateAvailableSeats(event.available_seats) &&
    isValidEventImage(event.image_url) &&
    isValidEventDescription(event.description);

  if (!valid) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  try {
    const result = await updateEvent(
      eventId,
      event,
      {
        organiserId: req.user.id,
        restrictToOwner: true,
      }
    );

    if (result.status === 'not_found') {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    if (result.status === 'started') {
      return res.status(409).json({
        success: false,
        message: 'Event has already started',
      });
    }

    if (result.status === 'forbidden') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden',
      });
    }

    return res.status(200).json({
      success: true,
      event: result.event,
    });
  } catch (error) {
    console.error('Event update failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.post('/', authenticate, requireEventManager, async (req, res) => {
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
  if (!hasEventPayloadFields(req.body)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  const event = req.body;
  const valid =
    validateEventName(event.name) &&
    validateEventVenue(event.venue) &&
    validateEventCategory(event.category) &&
    validateEventDateTime(event.date_time) &&
    validateTicketPrice(event.ticket_price) &&
    validateAvailableSeats(event.available_seats) &&
    isValidEventImage(event.image_url) &&
    isValidEventDescription(event.description);

  if (!valid) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  try {
    const createdEvent = await createEvent(event, {
      organiserId: req.user.id,
    });

    return res.status(201).json({
      success: true,
      event: createdEvent,
    });
  } catch (error) {
    console.error('Event creation failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

export default router;
