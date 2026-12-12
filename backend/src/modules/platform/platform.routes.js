import { Router } from 'express';
import db from '../../database/init.js';
import { authenticate, requirePlatformAdmin } from '../../middleware/auth.middleware.js';
import { getAllEvents } from '../events/event.service.js';

const router = Router();

router.get('/users', authenticate, requirePlatformAdmin, (req, res) => {
  try {
    const users = db.prepare(`
      SELECT
        id,
        name,
        email,
        role,
        contact_number,
        organisation_name,
        organisation_description,
        organisation_location,
        organisation_website,
        administrative_designation,
        profile_image,
        created_at
      FROM users
      ORDER BY created_at DESC
    `).all();

    return res.status(200).json({
      success: true,
      users,
    });
  } catch (error) {
    console.error('Platform user listing failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.put('/users/:id/role', authenticate, requirePlatformAdmin, (req, res) => {
  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid user ID',
    });
  }

  const userId = Number(req.params.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid user ID',
    });
  }

  if (
    !req.body ||
    typeof req.body !== 'object' ||
    Array.isArray(req.body) ||
    Object.keys(req.body).length !== 1 ||
    !Object.prototype.hasOwnProperty.call(req.body, 'role')
  ) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
  }

  if (!['customer', 'organiser', 'admin', 'platform_admin'].includes(req.body.role)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid role',
    });
  }

  if (userId === req.user.id && req.body.role !== 'platform_admin') {
    return res.status(400).json({
      success: false,
      message: 'Platform Admin cannot remove their own platform role',
    });
  }

  const result = db.prepare(`
    UPDATE users
    SET role = ?
    WHERE id = ?
  `).run(req.body.role, userId);

  if (result.changes !== 1) {
    return res.status(404).json({
      success: false,
      message: 'User not found',
    });
  }

  const user = db.prepare(`
    SELECT
      id,
      name,
      email,
      role,
      contact_number,
      organisation_name,
      organisation_description,
      organisation_location,
      organisation_website,
      administrative_designation,
      profile_image,
      created_at
    FROM users
    WHERE id = ?
  `).get(userId);

  return res.status(200).json({
    success: true,
    user,
  });
});

router.get('/events', authenticate, requirePlatformAdmin, (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      events: getAllEvents(),
    });
  } catch (error) {
    console.error('Platform event listing failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

export default router;
