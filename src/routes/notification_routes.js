
import express from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { getMyNotifications, getUnreadNotificationCount } from '../controllers/notification_controller.js';

const router = express.Router();

router.get('/', authenticate, getMyNotifications);
router.get('/unread-count',authenticate,getUnreadNotificationCount); 
export default router;


