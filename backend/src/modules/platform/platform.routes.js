import { Router } from 'express';
import db from '../../database/init.js';
import { getRow, getRows, runStatement } from '../../database/query.js';
import { authenticate, requirePlatformAdmin } from '../../middleware/auth.middleware.js';
import { getAllEvents } from '../events/event.service.js';

const router = Router();
const requireModerator = (req, res, next) => {
  if (!req.user || !['admin', 'platform_admin'].includes(req.user.role)) {
    return res.status(req.user ? 403 : 401).json({ success:false, message:req.user ? 'Forbidden' : 'Unauthorized' });
  }
  return next();
};

router.get('/admin-approvals', authenticate, requirePlatformAdmin, async (req, res) => {
  const users = await getRows(db, `
    SELECT id, name, email, administrative_designation, created_at
    FROM users
    WHERE role = 'admin' AND admin_approved = 0
    ORDER BY created_at ASC
  `);
  res.json({ success: true, users });
});

router.put('/admin-approvals/:id/approve', authenticate, requirePlatformAdmin, async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid user ID' });
  const userId = Number(req.params.id);
  const update = await runStatement(db, `UPDATE users SET admin_approved = 1 WHERE id = ? AND role = 'admin' AND admin_approved = 0`, userId);
  if (update.changes !== 1) return res.status(404).json({ success: false, message: 'Pending operational Admin not found' });
  await runStatement(db, 'INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(?,?,?,?,?)', req.user.id, 'approve_operational_admin', 'user', userId, null);
  res.json({ success: true, user: await getRow(db, 'SELECT id,name,email,role,admin_approved,created_at FROM users WHERE id = ?', userId) });
});

router.get('/ops/users', authenticate, requireModerator, async (req, res) => {
  const users = await getRows(db, 'SELECT id,name,role,created_at FROM users ORDER BY created_at DESC');
  res.json({ success: true, users });
});

router.get('/ops/reports', authenticate, requireModerator, async (req, res) => {
  const reports = await getRows(db, `SELECT r.id,r.event_id,r.reason,r.status,r.created_at,e.name AS event_name FROM event_reports r JOIN events e ON e.id=r.event_id WHERE r.status='open' ORDER BY r.created_at`);
  res.json({ success: true, reports });
});

router.put('/ops/reports/:id', authenticate, requirePlatformAdmin, async (req, res) => {
  if (!/^\d+$/.test(req.params.id) || !['reviewed','dismissed'].includes(req.body?.status)) return res.status(400).json({ success:false, message:'Invalid moderation update' });
  const result = await runStatement(db, 'UPDATE event_reports SET status=? WHERE id=?', req.body.status, Number(req.params.id));
  if (!result.changes) return res.status(404).json({ success:false, message:'Report not found' });
  await runStatement(db, 'INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(?,?,?,?,?)', req.user.id,'report_'+req.body.status,'event_report',Number(req.params.id),null);
  res.json({ success:true });
});

router.put('/ops/events/:id/status', authenticate, requirePlatformAdmin, async (req, res) => {
  if (!/^\d+$/.test(req.params.id) || !['published','suspended'].includes(req.body?.status)) return res.status(400).json({ success:false, message:'Invalid event moderation update' });
  const result = await runStatement(db, 'UPDATE events SET moderation_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?', req.body.status, Number(req.params.id));
  if (!result.changes) return res.status(404).json({ success:false, message:'Event not found' });
  await runStatement(db, 'INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(?,?,?,?,?)', req.user.id,'event_'+req.body.status,'event',Number(req.params.id),null);
  res.json({ success:true });
});

router.get('/bookings', authenticate, requirePlatformAdmin, async (req, res) => {
  const bookings = await getRows(db, `SELECT b.id,b.quantity,b.total_price,b.status,b.booked_at,e.name AS event_name,u.name AS customer_name FROM bookings b JOIN events e ON e.id=b.event_id JOIN users u ON u.id=b.user_id ORDER BY b.booked_at DESC`);
  res.json({ success:true, bookings });
});

router.get('/audit', authenticate, requirePlatformAdmin, async (req, res) => {
  const logs = await getRows(db, 'SELECT id,actor_id,action,entity_type,entity_id,details,created_at FROM audit_logs ORDER BY created_at DESC LIMIT 200');
  res.json({ success:true, logs });
});

router.get('/analytics', authenticate, requirePlatformAdmin, async (req, res) => {
  const users = await getRows(db, 'SELECT role,COUNT(*) AS count FROM users GROUP BY role');
  const events = await getRow(db, `
    SELECT COUNT(*) AS total,
      SUM(CASE WHEN moderation_status = 'published' THEN 1 ELSE 0 END) AS published
    FROM events
  `);
  const bookings = await getRow(db, 'SELECT COUNT(*) AS total, COALESCE(SUM(quantity),0) AS tickets FROM bookings');
  res.json({ success:true, users, events, bookings });
});

router.get('/users', authenticate, requirePlatformAdmin, async (req, res) => {
  try {
    const users = await getRows(db, `
      SELECT
        id,
        name,
        email,
        role,
        admin_approved,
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
    `);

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

router.put('/users/:id/role', authenticate, requirePlatformAdmin, async (req, res) => {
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

  const result = await runStatement(db, `
    UPDATE users
    SET role = ?, admin_approved = CASE WHEN ? = 'admin' THEN 1 ELSE admin_approved END
    WHERE id = ?
  `, req.body.role, req.body.role, userId);

  if (result.changes !== 1) {
    return res.status(404).json({
      success: false,
      message: 'User not found',
    });
  }

  const user = await getRow(db, `
    SELECT
      id,
      name,
      email,
      role,
      admin_approved,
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
  `, userId);

  return res.status(200).json({
    success: true,
    user,
  });
});

router.get('/events', authenticate, requirePlatformAdmin, async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      events: await getAllEvents(),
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
