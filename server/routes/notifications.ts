import { Router } from 'express';
import { one, all, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';
import { runChecks, type NotificationType } from '../notifications.js';
import { ValidationError } from '../validation.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

const TYPES: NotificationType[] = ['weather_alert', 'schedule', 'irrigation', 'crop_health', 'ai_recommendation', 'marketplace', 'system'];

notificationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const type = typeof req.query.type === 'string' ? req.query.type : '';
    const read = req.query.read === 'true' ? 1 : req.query.read === 'false' ? 0 : null;
    const conditions = ['user_id = ?'];
    const params: (string | number)[] = [req.user!.id];
    if (type && TYPES.includes(type as NotificationType)) { conditions.push('type = ?'); params.push(type); }
    if (read !== null) { conditions.push('read = ?'); params.push(read); }
    const notifications = all(
      `SELECT * FROM notifications WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC LIMIT 200`,
      ...params,
    );
    const unreadRow = one('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read = 0', req.user!.id) as { c: number };
    res.json({ notifications, unread: unreadRow.c });
  }),
);

notificationsRouter.post(
  '/run-checks',
  asyncHandler(async (req, res) => {
    const result = await runChecks(req.user!.id);
    res.json(result);
  }),
);

notificationsRouter.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    run('UPDATE notifications SET read = 1 WHERE user_id = ?', req.user!.id);
    res.json({ ok: true });
  }),
);

notificationsRouter.patch(
  '/:notificationId',
  asyncHandler(async (req, res) => {
    const read = (req.body ?? {}).read === false ? 0 : 1;
    const result = one('SELECT id FROM notifications WHERE id = ? AND user_id = ?', String(req.params.notificationId), req.user!.id);
    if (!result) {
      const err = new ValidationError('Notification not found');
      err.status = 404;
      throw err;
    }
    run('UPDATE notifications SET read = ? WHERE id = ?', read, String(req.params.notificationId));
    res.json({ ok: true });
  }),
);

notificationsRouter.delete(
  '/:notificationId',
  asyncHandler(async (req, res) => {
    run('DELETE FROM notifications WHERE id = ? AND user_id = ?', String(req.params.notificationId), req.user!.id);
    res.json({ ok: true });
  }),
);
