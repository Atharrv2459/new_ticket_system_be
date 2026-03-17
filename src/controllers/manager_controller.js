import pool from '../config/db.js';
import { sendTicketRejectedEmail } from '../services/emailService.js';
import { createNotification } from '../services/notificationService.js';

/*/export const getPendingTicketsForApproval = async (req, res) => {
  try {
    const managerId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT
        t.*,   -- all ticket fields

        -- =====================
        -- REQUESTER TYPE
        -- =====================
        CASE
          WHEN rr.role_name = 'agent' THEN r.agent_type
          WHEN rr.role_name = 'customer' THEN r.customer_type
          ELSE rr.role_name
        END AS requester_type

      FROM tickets t

      -- requester (ID based)
      LEFT JOIN users r ON t.requester_id = r.id
      LEFT JOIN roles rr ON r.role_id = rr.id

      WHERE t.approval_status = 'Pending'
        AND (
              -- Manager ke khud ke tickets
              t.customer_id = $1

              OR

              -- Manager ke customers ke tickets
              t.customer_id IN (
                SELECT id FROM users WHERE manager_id = $1
              )
            )
      ORDER BY t.created_at DESC
      `,
      [managerId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error('Pending approval error:', error);
    res.status(500).json({ message: 'Server error' });
  }
}; /*/

export const getPendingTicketsForApproval = async (req, res) => {
  try {
    const managerId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT
        t.*,

        CASE
          WHEN rr.role_name = 'agent' THEN r.agent_type
          WHEN rr.role_name = 'customer' THEN r.customer_type
          ELSE rr.role_name
        END AS requester_type

      FROM tickets t
      LEFT JOIN users r ON t.requester_id = r.id
      LEFT JOIN roles rr ON r.role_id = rr.id

      WHERE t.approval_status = 'Pending'
        AND r.manager_id = $1

      ORDER BY t.created_at DESC
      `,
      [managerId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error("Pending approval error:", error);
    res.status(500).json({ message: "Server error" });
  }
};





export const approveOrRejectTicket = async (req, res) => {
  try {
    const managerId = req.user.user_id;
    const { ticketId } = req.params;
    const { action, rejection_reason } = req.body;

    /* ---------------- VALIDATE ACTION ---------------- */
    if (!["approve", "reject"].includes(action)) {
      return res.status(400).json({
        message: "Action must be either approve or reject"
      });
    }

    /* ---------------- VALIDATE TICKET OWNERSHIP ---------------- */
    const ticketResult = await pool.query(
      `
      SELECT
        t.id,
        t.subject,
        t.description
      FROM tickets t
      JOIN users r ON t.requester_id = r.id
      WHERE t.id = $1
        AND t.approval_status = 'Pending'
        AND r.manager_id = $2
      `,
      [ticketId, managerId]
    );

    if (ticketResult.rowCount === 0) {
      return res.status(403).json({
        message: "Ticket not found, already processed, or access denied"
      });
    }

    const ticket = ticketResult.rows[0];

    /* ================= APPROVE ================= */
    if (action === "approve") {
      await pool.query(
        `
        UPDATE tickets
        SET
          approval_status = 'Approved',
          approved_by = $1,
          approved_at = CURRENT_TIMESTAMP,
          status = 'Open',
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
        `,
        [managerId, ticketId]
      );

      return res.json({ message: "Ticket approved successfully" });
    }

    /* ================= REJECT ================= */
    if (!rejection_reason || rejection_reason.trim() === "") {
      return res.status(400).json({
        message: "rejection_reason is required when rejecting a ticket"
      });
    }

    await pool.query(
      `
      UPDATE tickets
      SET
        approval_status = 'Rejected',
        rejection_reason = $1,
        approved_by = $2,
        approved_at = CURRENT_TIMESTAMP,
        status = 'Closed',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $3
      `,
      [rejection_reason, managerId, ticketId]
    );

    return res.json({ message: "Ticket rejected successfully" });

  } catch (error) {
    console.error("Approve / Reject ticket error:", error);
    res.status(500).json({ message: "Server error" });
  }
};



/* =====================================================
   GET CUSTOMERS UNDER MANAGER
===================================================== */
export const getCustomersUnderManager = async (req, res) => {
  try {
    const managerId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT
        id,
        name,
        email,
        phone,
        department,
        organization,
        account_name,
        is_active,
        created_at
      FROM users
      WHERE role_id = (SELECT id FROM roles WHERE role_name = 'customer')
        AND customer_type = 'customer'
        AND manager_id = $1
      ORDER BY created_at DESC
      `,
      [managerId]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get customers under manager error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
export const rejectTicketWithReason = async (req, res) => {
  try {
    const managerId = req.user.user_id;
    const { ticketId } = req.params;
    const { rejection_reason } = req.body;

    /* ---------- VALIDATION ---------- */
    if (!rejection_reason || rejection_reason.trim() === '') {
      return res.status(400).json({
        message: 'rejection_reason is required'
      });
    }

    /* ---------- FETCH TICKET + CUSTOMER EMAIL ---------- */
    const ticketResult = await pool.query(
      `
      SELECT 
        t.id,
        t.subject,
        u.email AS customer_email
      FROM tickets t
      JOIN users u ON t.customer_id = u.id
      WHERE t.id = $1
        AND u.manager_id = $2
        AND t.approval_status = 'Pending'
      `,
      [ticketId, managerId]
    );

    if (ticketResult.rows.length === 0) {
      return res.status(403).json({
        message: 'Ticket not found or access denied'
      });
    }

    /* ---------- UPDATE TICKET ---------- */
    await pool.query(
      `
      UPDATE tickets
      SET
        approval_status = 'Rejected',
        rejection_reason = $1,
        approved_by = $2,
        approved_at = CURRENT_TIMESTAMP,
        status = 'Closed',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $3
      `,
      [rejection_reason, managerId, ticketId]
    );
// 🔔 Notification → Customer
await createNotification({
  userId: ticketResult.rows[0].customer_id,
  title: 'Ticket Rejected',
  message: `Your ticket #${ticketId} was rejected. Reason: ${rejection_reason}`
});

    /* ---------- SEND EMAIL TO CUSTOMER ---------- */
    const customerEmail = ticketResult.rows[0].customer_email;

    if (customerEmail) {
      sendTicketRejectedEmail({
        to: customerEmail,
        ticket: {
          id: ticketResult.rows[0].id,
          subject: ticketResult.rows[0].subject,
          rejection_reason
        }
      }).catch(err => {
        console.error('Ticket rejection email failed:', err.message);
      });
    }

    return res.json({
      message: 'Ticket rejected successfully and email sent to customer'
    });

  } catch (error) {
    console.error('Reject ticket error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


export const getApprovedTicketsForManager = async (req, res) => {
  try {
    const managerId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT
        t.id,
        t.subject,
        t.category,
        t.priority,
        t.status,
        t.approval_status,
        t.created_at,
        t.updated_at,
        r.name  AS requester_name,
        r.email AS requester_email,

        CASE
          WHEN rr.role_name = 'agent' THEN r.agent_type
          WHEN rr.role_name = 'customer' THEN r.customer_type
          ELSE rr.role_name
        END AS requester_type

      FROM tickets t
      JOIN users r ON t.requester_id = r.id
      LEFT JOIN roles rr ON r.role_id = rr.id

      WHERE t.approval_status = 'Approved'
        AND t.approved_by = $1
        AND r.manager_id = $1

      ORDER BY t.created_at DESC
      `,
      [managerId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error("Get approved tickets error:", error);
    res.status(500).json({ message: "Server error" });
  }
};



export const getRejectedTicketsForManager = async (req, res) => {
  try {
    const managerId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT
        t.id,
        t.subject,
        t.category,
        t.priority,
        t.status,
        t.approval_status,
        t.rejection_reason,
        t.created_at,
        t.updated_at,
        r.name  AS requester_name,
        r.email AS requester_email,

        CASE
          WHEN rr.role_name = 'agent' THEN r.agent_type
          WHEN rr.role_name = 'customer' THEN r.customer_type
          ELSE rr.role_name
        END AS requester_type

      FROM tickets t
      JOIN users r ON t.requester_id = r.id
      LEFT JOIN roles rr ON r.role_id = rr.id

      WHERE t.approval_status = 'Rejected'
        AND t.approved_by = $1
        AND r.manager_id = $1

      ORDER BY t.created_at DESC
      `,
      [managerId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error("Get rejected tickets error:", error);
    res.status(500).json({ message: "Server error" });
  }
};



export const managerTickets = async (req, res) => {
  try {
    const managerId = req.user.user_id;

    const result = await pool.query(
      `SELECT
        t.id,
        t.subject,
        t.description,
        t.category,
        t.sub_category,
        t.type,
        t.environment,
        t.rca,
        t.status,
        t.priority,
        t.sla_hours,
        t.approval_status,
        t.created_at,
        t.updated_at,
        u.name  AS requester_name,
        u.email AS requester_email,
        u.account_name
       FROM tickets t
       JOIN users u ON t.customer_id = u.id
       WHERE
  u.manager_id = $1     -- customers ke tickets
  OR t.customer_id = $1 -- manager ki khud ki tickets

       ORDER BY t.created_at DESC`,
      [managerId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error('Fetch manager tickets error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


// ============= get ticket by id =============

import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

/* =================================================
   S3 CLIENT
================================================= */
const s3 = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  }
});

/* =================================================
   SIGNED URL GENERATOR
================================================= */
const generateSignedUrl = async (s3Key) => {
  const command = new GetObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET_NAME,
    Key: s3Key
  });

  return await getSignedUrl(s3, command, {
    expiresIn: 60 * 60 // 1 hour
  });
};
export const getManagerTicketById = async (req, res) => {
  try {
    const managerId = req.user.user_id;
    const { ticketId } = req.params;

    /* =================================================
       FETCH TICKET (MANAGER → CUSTOMER OWNERSHIP CHECK)
    ================================================= */
    const ticketResult = await pool.query(
      `
      SELECT
        t.id,
        t.subject,
        COALESCE(t.description, 'Not given') AS description,
        t.contact_phone,
        t.category,
        t.sub_category,
        t.type,
        t.environment,
        COALESCE(t.rca, 'Not given yet') AS rca,
        t.status,
        t.priority,
        t.sla_hours,
        t.approval_status,
        t.created_at,
        t.updated_at,

        u.name  AS requester_name,
        u.email AS requester_email,
        u.account_name

      FROM tickets t
      JOIN users u ON t.customer_id = u.id
      WHERE u.manager_id = $1
        AND t.id = $2
      `,
      [managerId, ticketId]
    );

    if (ticketResult.rowCount === 0) {
      return res.status(404).json({
        message: 'Ticket not found or not under your customers'
      });
    }

    const ticket = ticketResult.rows[0];

    /* =================================================
       FETCH COMMENTS (FOR THIS TICKET)
    ================================================= */
    const commentsResult = await pool.query(
      `
      SELECT
        tc.id,
        tc.comment_subject,
        tc.comment_text,
        tc.commented_role,
        tc.created_at,
        u.name AS commented_by_name
      FROM ticket_comments tc
      JOIN users u ON tc.commented_by = u.id
      WHERE tc.ticket_id = $1
      ORDER BY tc.created_at ASC
      `,
      [ticketId]
    );

    /* =================================================
       FETCH ATTACHMENTS (FOR THIS TICKET)
    ================================================= */
    const attachmentsResult = await pool.query(
      `
      SELECT
        ta.id,
        ta.file_name,
        ta.file_path,
        ta.uploaded_at
      FROM ticket_attachments ta
      WHERE ta.ticket_id = $1
      ORDER BY ta.uploaded_at ASC
      `,
      [ticketId]
    );
const attachments = [];

    for (const att of attachmentsResult.rows) {
      const signedUrl = await generateSignedUrl(att.file_path);

      attachments.push({
        id: att.id,
        file_name: att.file_name,
        file_url: signedUrl,
        uploaded_at: att.uploaded_at
      });
    }
    /* =================================================
       FINAL RESPONSE
    ================================================= */
    return res.json({
      ticket,
      comments: commentsResult.rows,
      attachments: attachments
    });

  } catch (error) {
    console.error('Fetch manager ticket by ID error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};



export const getManagerTeamTickets = async (req, res) => {
  try {
    const managerId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT
        t.id,
        t.subject,
        t.description,
        t.category,
        t.sub_category,
        t.type,
        t.environment,
        t.status,
        t.approval_status,
        t.priority,
        t.created_at,

        u.name  AS created_by_name,
        u.email AS created_by_email

      FROM tickets t
      JOIN users u ON t.customer_id = u.id

      WHERE
        u.manager_id = $1
        OR t.customer_id = $1

      ORDER BY t.created_at DESC
      `,
      [managerId]
    );

    return res.json(result.rows);

  } catch (error) {
    console.error('Manager team tickets error:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};
