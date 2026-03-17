import pool from '../config/db.js';

export const getMyNotifications = async (req, res) => {
  try {
    const userId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT id, title, message, is_read, created_at
      FROM notifications
      WHERE user_id = $1
      ORDER BY created_at DESC
      `,
      [userId]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
//  ---------------get unread notification count
export const getUnreadNotificationCount = async (req, res) => {
  try {
    const userId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT COUNT(*) AS unread_count
      FROM notifications
      WHERE user_id = $1
        AND is_read = false
      `,
      [userId]
    );

    res.json({
      unreadCount: Number(result.rows[0].unread_count)
    });

  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};
