import pool from '../config/db.js';
import { createNotification } from '../services/notificationService.js';
import { sendDlCommentEmail } from '../services/emailService.js';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

/**
 * Delivery Lead: View all tickets under me
 */
export const getLeadTickets = async (req, res) => {
  try {
    const leadId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT
        t.*,                       -- all ticket fields
        m.email AS approved_by_email,

        -- =====================
        -- REQUESTER TYPE
        -- =====================
        CASE
          WHEN rr.role_name = 'agent' THEN r.agent_type
          WHEN rr.role_name = 'customer' THEN r.customer_type
          ELSE rr.role_name
        END AS requester_type

      FROM tickets t

      -- approved by
      LEFT JOIN users m ON t.approved_by = m.id

      -- requester (ID based)
      LEFT JOIN users r ON t.requester_id = r.id
      LEFT JOIN roles rr ON r.role_id = rr.id

      WHERE t.delivery_lead_id = $1
        AND t.assignee_id IS NULL
        AND t.approval_status = 'Approved'
      ORDER BY t.created_at DESC
      `,
      [leadId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error('Get lead tickets error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


/**
 * Delivery Lead: Assign ticket to agent
 */

export const assignTicketToAgent = async (req, res) => {
  try {
    const leadId = req.user.user_id;

    const { ticketId } = req.params;
    const { assignee_email } = req.body;

    if (!assignee_email) {
      return res.status(400).json({
        message: 'assignee_email is required'
      });
    }

    let assigneeId;
    let isSelfAssigned = false;

    // =============================
    // 🔥 FETCH USER BY EMAIL FIRST
    // =============================
    const userResult = await pool.query(
      `
      SELECT id
      FROM users
      WHERE LOWER(email) = LOWER($1)
      `,
      [assignee_email]
    );

    if (userResult.rows.length === 0) {
      return res.status(400).json({
        message: 'User with this email not found'
      });
    }

    const selectedUser = userResult.rows[0];

    // =============================
    // CASE 1: DL assigning to self
    // =============================
    if (selectedUser.id === leadId) {
      assigneeId = leadId;
      isSelfAssigned = true;
    }

    // =============================
    // CASE 2: Assign to Agent
    // =============================
    else {
      const agentCheck = await pool.query(
        `
        SELECT id
        FROM users
        WHERE id = $1
          AND role_id = (SELECT id FROM roles WHERE role_name = 'agent')
          AND delivery_lead_id = $2
        `,
        [selectedUser.id, leadId]
      );

      if (agentCheck.rows.length === 0) {
        return res.status(400).json({
          message: 'Agent does not belong to your delivery lead'
        });
      }

      assigneeId = selectedUser.id;
    }

    // =============================
    // ASSIGN TICKET
    // =============================
    const result = await pool.query(
      `
      UPDATE tickets
      SET
        assignee_id = $1,
        assigned_by = $2,
        assigned_at = CURRENT_TIMESTAMP,
        status = 'Assigned',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $3
        AND assignee_id IS NULL
        AND delivery_lead_id = $2
        AND approval_status = 'Approved'
      RETURNING approved_by, requester_id
      `,
      [assigneeId, leadId, ticketId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: 'Ticket not found or already assigned'
      });
    }

    const { approved_by, requester_id } = result.rows[0];

    // =============================
    // FETCH APPROVED_BY NAME + TYPE
    // =============================
    let approvedByName = null;
    let approvedByRole = null;

    if (approved_by) {
      const approvedByResult = await pool.query(
        `
        SELECT
          u.name,
          CASE
            WHEN r.role_name = 'agent' THEN u.agent_type
            WHEN r.role_name = 'customer' THEN u.customer_type
            ELSE r.role_name
          END AS approved_by_role
        FROM users u
        JOIN roles r ON u.role_id = r.id
        WHERE u.id = $1
        `,
        [approved_by]
      );

      if (approvedByResult.rows.length > 0) {
        approvedByName = approvedByResult.rows[0].name;
        approvedByRole = approvedByResult.rows[0].approved_by_role;
      }
    }

    // =============================
    // 🔥 FETCH REQUESTER TYPE (NEW)
    // =============================
    let requesterType = null;

    if (requester_id) {
      const requesterResult = await pool.query(
        `
        SELECT
          CASE
            WHEN r.role_name = 'agent' THEN u.agent_type
            WHEN r.role_name = 'customer' THEN u.customer_type
            ELSE r.role_name
          END AS requester_type
        FROM users u
        JOIN roles r ON u.role_id = r.id
        WHERE u.id = $1
        `,
        [requester_id]
      );

      if (requesterResult.rows.length > 0) {
        requesterType = requesterResult.rows[0].requester_type;
      }
    }

    // =============================
    // NOTIFICATION
    // =============================
    await createNotification({
      userId: assigneeId,
      title: 'New Ticket Assigned',
      message: `Ticket #${ticketId} has been assigned to you`
    });

    // =============================
    // RESPONSE
    // =============================
    res.json({
      message: isSelfAssigned
        ? 'Ticket assigned to you successfully'
        : 'Ticket assigned to agent successfully',
      approved_by_name: approvedByName,
      approved_by_role: approvedByRole,
      requester_type: requesterType,
      is_self_assigned: isSelfAssigned
    });

  } catch (error) {
    console.error('Assign ticket error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};






export const getUsersUnderMe = async (req, res) => {
  try {
    const deliveryLeadId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.department,
        u.organization,
        u.is_active,
        r.role_name AS role,
        u.agent_type,
        u.account_name,
        u.created_at
      FROM users u
      JOIN roles r ON u.role_id = r.id
      WHERE u.delivery_lead_id = $1
      ORDER BY r.role_name, u.name
      `,
      [deliveryLeadId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error('Get users under delivery lead error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// New function to get agents under delivery lead


/**
 * Delivery Lead: Self-assign ticket
 */
export const selfAssignTicket = async (req, res) => {
  try {
    const leadId = req.user.user_id;
    const { ticketId } = req.params;

    const result = await pool.query(
      `
      UPDATE tickets
      SET assignee_id = $1,
          status = 'Assigned',
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
        AND delivery_lead_id = $1
      RETURNING id
      `,
      [leadId, ticketId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: 'Ticket not found under your delivery lead'
      });
    }

    res.json({ message: 'Ticket assigned to yourself' });

  } catch (error) {
    console.error('Self assign error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


/**
 * Delivery Lead: Update ticket status
 */
export const updateTicketStatus = async (req, res) => {
  try {
    const leadId = req.user.user_id;
    const { ticketId } = req.params;
    const { status } = req.body;

    const allowedStatuses = ['InProgress', 'OnHold', 'Closed'];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const result = await pool.query(
      `
      UPDATE tickets
      SET status = $1,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
        AND delivery_lead_id = $3
      RETURNING id
      `,
      [status, ticketId, leadId]
    );

    if (result.rowCount === 0) {
      return res.status(403).json({
        message: 'You are not allowed to update this ticket'
      });
    }

    await pool.query(
      `
      INSERT INTO ticket_status_logs
      (ticket_id, old_status, new_status, changed_by)
      VALUES ($1,NULL,$2,$3)
      `,
      [ticketId, status, leadId]
    );

    res.json({ message: 'Status updated successfully' });

  } catch (error) {
    console.error('Update status error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


/**
 * Delivery Lead: Escalate ticket to admin
 */
export const escalateToAdmin = async (req, res) => {
  try {
    const leadId = req.user.user_id;
    const { ticketId } = req.params;
    const { reason } = req.body;

    if (!reason) {
      return res.status(400).json({
        message: 'Escalation reason is required'
      });
    }

    // Find admin
    const adminResult = await pool.query(
      `
      SELECT id FROM users
      WHERE agent_type = 'admin'
      LIMIT 1
      `
    );

    if (adminResult.rows.length === 0) {
      return res.status(500).json({
        message: 'No admin found'
      });
    }

    const adminId = adminResult.rows[0].id;

    const result = await pool.query(
      `
      UPDATE tickets
      SET status = 'Escalated',
          assignee_id = NULL,
          escalated_to = $1,
          escalation_reason = $2,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $3
        AND delivery_lead_id = $4
      RETURNING id
      `,
      [adminId, reason, ticketId, leadId]
    );

    if (result.rowCount === 0) {
      return res.status(403).json({
        message: 'You are not allowed to escalate this ticket'
      });
    }

    await pool.query(
      `
      INSERT INTO ticket_status_logs
      (ticket_id, old_status, new_status, changed_by)
      VALUES ($1,'InProgress','Escalated',$2)
      `,
      [ticketId, leadId]
    );

    res.json({ message: 'Ticket escalated to admin' });

  } catch (error) {
    console.error('Escalate to admin error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


export const getMyAssignedTickets = async (req, res) => {
  try {
    const leadId = req.user.user_id;
    const role = req.user.role;
    const agentType = req.user.agent_type;

    // 🔐 Security
    if (role !== 'agent' || agentType !== 'delivery_lead') {
      return res.status(403).json({
        message: 'Only Delivery Lead can access this'
      });
    }

    const result = await pool.query(
      `
      SELECT
        t.*,
        c.name  AS customer_name,
        c.email AS customer_email,
        a.name  AS assignee_name,
        m.email AS approved_by_email
      FROM tickets t
      JOIN users c ON t.customer_id = c.id
      LEFT JOIN users a ON t.assignee_id = a.id
      LEFT JOIN users m ON t.approved_by = m.id
      WHERE t.delivery_lead_id = $1
        AND t.assignee_id IS NOT NULL
        AND t.approval_status = 'Approved'
      ORDER BY t.updated_at DESC
      `,
      [leadId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error('Get DL assigned tickets error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


export const getAgentsUnderDeliveryLead = async (req, res) => {
  try {
    const deliveryLeadId = req.user.user_id;

    const result = await pool.query(
      `
      (
        -- 🔹 DELIVERY LEAD HIMSELF (SELF OPTION)
        SELECT
          u.id,
          u.name,
          u.email,
          u.phone,
          u.department,
          u.organization,
          u.is_active,
          'agent' AS role,
          'DL' AS agent_type,
          u.account_name,
          u.created_at,
          true AS is_self
        FROM users u
        WHERE u.id = $1
      )

      UNION ALL

      (
        -- 🔹 AGENTS UNDER DELIVERY LEAD
        SELECT
          u.id,
          u.name,
          u.email,
          u.phone,
          u.department,
          u.organization,
          u.is_active,
          r.role_name AS role,
          u.agent_type,
          u.account_name,
          u.created_at,
          false AS is_self
        FROM users u
        JOIN roles r ON u.role_id = r.id
        WHERE u.delivery_lead_id = $1
          AND r.role_name = 'agent'
          AND u.agent_type = 'normal'
      )

      ORDER BY name
      `,
      [deliveryLeadId]
    );

    res.status(200).json({
      success: true,
      data: result.rows,
      message: 'Agents (including delivery lead) fetched successfully'
    });

  } catch (error) {
    console.error('Get agents under DL error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const dlTickets = async (req, res) => {
  try {
    const leadId = req.user.user_id;
    const role = req.user.role;
    const agentType = req.user.agent_type;

    if (role !== 'agent' || agentType !== 'delivery_lead') {
      return res.status(403).json({
        message: 'Only Delivery Lead can access this'
      });
    }

    console.log('Fetching all tickets for Delivery Lead ID:', leadId);

    const result = await pool.query(
      `
      SELECT
        t.*,

        c.name  AS customer_name,
        c.email AS customer_email,

        a.name  AS assignee_name,
        m.email AS approved_by_email

      FROM tickets t
      JOIN users c ON t.customer_id = c.id
      LEFT JOIN users a ON t.assignee_id = a.id
      LEFT JOIN users m ON t.approved_by = m.id

      WHERE
        (
          t.delivery_lead_id = $1
          OR t.assigned_by = $1     -- 🔥 THIS WAS MISSING
        )

      ORDER BY t.created_at DESC
      `,
      [leadId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error('Fetch DL all tickets error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


// ==================ticket by id for delivery lead ==================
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
export const getDlTicketById = async (req, res) => {
  try {
    const leadId = req.user.user_id;
    const { ticketId } = req.params;

    /* =================================================
       FETCH TICKET (DL ACCESS CHECK)
    ================================================= */
    const ticketResult = await pool.query(
      `
      SELECT
        t.*,

        c.name  AS customer_name,
        c.email AS customer_email,
        COALESCE(t.due_date::text, 'Not given!') AS due_date,
         COALESCE(t.escalated_to::text, 'Not escalated!')      AS escalated_to,
         COALESCE(t.escalation_reason, 'Not escalated!')       AS escalation_reason,

        COALESCE(a.name, 'Not Assigned Yet') AS assignee_name,
        m.name AS approved_by_name,
        m.customer_type AS approved_by_customer_type,
        m.agent_type AS approved_by_agent_type
      FROM tickets t
      JOIN users c ON t.customer_id = c.id
      LEFT JOIN users a ON t.assignee_id = a.id
      LEFT JOIN users m ON t.approved_by = m.id

      WHERE
        (
          t.delivery_lead_id = $1
          OR t.assigned_by = $1
        )
        AND t.id = $2
      `,
      [leadId, ticketId]
    );

    if (ticketResult.rowCount === 0) {
      return res.status(404).json({
        message: 'Ticket not found or not accessible to you'
      });
    }

    const ticket = ticketResult.rows[0];
let approved_by_role = null;

if (ticket.approved_by_email) {
  if (ticket.approved_by_customer_type === 'manager') {
    approved_by_role = 'Manager';
  } else if (ticket.approved_by_agent_type === 'delivery_lead') {
    approved_by_role = 'Delivery Lead';
  } else if (ticket.approved_by_agent_type === 'normal') {
    approved_by_role = 'Agent';
  }
}

    /* =================================================
       FETCH COMMENTS (THIS TICKET ONLY)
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

    /* =================================================
       FETCH ATTACHMENTS (THIS TICKET ONLY)
    ================================================= */
    const attachments = [];

for (const att of attachmentsResult.rows) {
  const command = new GetObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET_NAME,
    Key: att.file_path
  });

  const signedUrl = await getSignedUrl(s3, command, {
    expiresIn: 60 * 60
  });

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
  ticket: {
    ...ticket,
    approved_by_role
  },
  comments: commentsResult.rows,
  attachments
});


  } catch (error) {
    console.error('Fetch DL ticket by ID error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// ----------------------edit ticket by id for delivery lead ---------------------
export const dlUpdateTicket = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const dlId = req.user.user_id;

    const {
      status: newStatus,
      rca,
      resolution,
      waiting_for_customer
    } = req.body || {};

    // =============================
    // EMPTY BODY CHECK
    // =============================
    if (
      !newStatus &&
      rca === undefined &&
      resolution === undefined &&
      waiting_for_customer === undefined
    ) {
      return res.status(400).json({
        message: 'Request body is required'
      });
    }

    /* =================================================
       STRICT STATUS FLOW (FINAL)
    ================================================= */
    const statusFlow = {
      Assigned: 'Requirements',
      Requirements: 'Development',
      Development: 'Internal Testing',
      'Internal Testing': 'UAT',
      UAT: 'Resolved',
      Resolved: 'Closed'
    };

    /* =================================================
       FETCH CURRENT STATUS + WAITING FLAG + REQUESTER
    ================================================= */
    const result = await pool.query(
      `
      SELECT
        t.status,
        t.waiting_for_customer,
        t.requester_id
      FROM tickets t
      WHERE t.id = $1
        AND t.delivery_lead_id = $2
      `,
      [ticketId, dlId]
    );

    if (result.rowCount === 0) {
      return res.status(403).json({
        message: 'You are not allowed to update this ticket'
      });
    }

    const {
      status: currentStatus,
      waiting_for_customer: isWaiting,
      requester_id
    } = result.rows[0];

    const isSelfCreated = requester_id === dlId;

    /* =================================================
       BLOCK RCA / RESOLUTION FOR CUSTOMER TICKETS
    ================================================= */
    if (!isSelfCreated) {
      if (rca !== undefined || resolution !== undefined) {
        return res.status(403).json({
          message: 'RCA and Resolution can be updated only for tickets created by you'
        });
      }
    }

    /* =================================================
       BLOCK STATUS CHANGE IF WAITING FOR CUSTOMER
    ================================================= */
    if (isWaiting && newStatus) {
      return res.status(400).json({
        message: 'Cannot change status while ticket is waiting for customer'
      });
    }

    /* =================================================
       STATUS VALIDATION
    ================================================= */
    if (newStatus) {
      const expectedNextStatus = statusFlow[currentStatus];

      if (!expectedNextStatus) {
        return res.status(400).json({
          message: `Status "${currentStatus}" cannot be changed`
        });
      }

      if (newStatus !== expectedNextStatus) {
        return res.status(400).json({
          message: `Invalid status transition. Allowed: ${currentStatus} → ${expectedNextStatus}`
        });
      }

      if (newStatus === 'Resolved' || newStatus === 'Closed') {
        if (!rca || !resolution) {
          return res.status(400).json({
            message: 'RCA and Resolution are mandatory for Resolved / Closed'
          });
        }
      }
    }

    /* =================================================
       BUILD UPDATE QUERY
    ================================================= */
    const updates = [];
    const values = [];
    let index = 1;

    if (newStatus) {
      updates.push(`status = $${index}`);
      values.push(newStatus);
      index++;
    }

    if (waiting_for_customer !== undefined) {
      updates.push(`waiting_for_customer = $${index}`);
      values.push(waiting_for_customer);
      index++;
    }

    if (rca !== undefined) {
      updates.push(`rca = $${index}`);
      values.push(rca);
      index++;
    }

    if (resolution !== undefined) {
      updates.push(`resolution = $${index}`);
      values.push(resolution);
      index++;
    }

    if (updates.length === 0) {
      return res.status(400).json({
        message: 'No valid fields provided for update'
      });
    }

    /* =================================================
       UPDATE TICKET
    ================================================= */
    const updateQuery = `
      UPDATE tickets
      SET ${updates.join(', ')},
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $${index}
        AND delivery_lead_id = $${index + 1}
      RETURNING id
    `;

    values.push(ticketId, dlId);
    await pool.query(updateQuery, values);

    /* =================================================
       FETCH UPDATED TICKET (FOR VIEW)
    ================================================= */
    const ticketResult = await pool.query(
      `
      SELECT
        t.id,
        t.subject,
        COALESCE(t.description, 'Not Given!') AS description,
        t.category,
        t.contact_phone,
        t.sub_category,
        t.type,
        t.environment,
        t.status,
        t.waiting_for_customer,
        t.priority,
        t.sla_hours,
        t.approval_status,
        COALESCE(t.rca, 'Not given yet!') AS rca,
        COALESCE(t.resolution, 'Not given yet!') AS resolution,
        CASE
          WHEN t.due_date IS NULL THEN NULL
          ELSE t.due_date
        END AS due_date,
        t.created_at,
        t.updated_at,

        c.name  AS requester_name,
        c.email AS requester_email,
        c.account_name,

        -- 🔥 REQUESTER TYPE
        CASE
          WHEN rr.role_name = 'agent' THEN r.agent_type
          WHEN rr.role_name = 'customer' THEN r.customer_type
          ELSE rr.role_name
        END AS requester_type,

        COALESCE(a.name, 'Not Assigned Yet') AS assignee_name,
        dl.name AS delivery_lead_name

      FROM tickets t
      JOIN users c  ON t.customer_id = c.id
      JOIN users r  ON t.requester_id = r.id
      JOIN roles rr ON r.role_id = rr.id
      LEFT JOIN users a  ON t.assignee_id = a.id
      LEFT JOIN users dl ON t.delivery_lead_id = dl.id
      WHERE t.id = $1
      `,
      [ticketId]
    );

    /* =================================================
       RESPONSE
    ================================================= */
    return res.json({
      message: 'Ticket updated successfully',
      ticket: ticketResult.rows[0]
    });

  } catch (error) {
    console.error('DL update ticket error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};




// ---------------------DL will comment on ticket ---------------------
export const dlAddComment = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const dlId = req.user.user_id;

    const { subject, comment } = req.body;

    /* =================================================
       BASIC VALIDATION
    ================================================= */
    if (!comment) {
      return res.status(400).json({
        message: 'Comment is required'
      });
    }

    /* =================================================
       FETCH TICKET + OWNERSHIP + EMAILS
    ================================================= */
    const ticketResult = await pool.query(
      `
      SELECT
        t.delivery_lead_id,
        t.assignee_id,

        a.email  AS agent_email,
        c.email  AS customer_email

      FROM tickets t
      LEFT JOIN users a ON t.assignee_id = a.id
      JOIN users c ON t.customer_id = c.id
      WHERE t.id = $1
      `,
      [ticketId]
    );

    if (ticketResult.rowCount === 0) {
      return res.status(404).json({
        message: 'Ticket not found'
      });
    }

    const ticket = ticketResult.rows[0];

    if (ticket.delivery_lead_id !== dlId) {
      return res.status(403).json({
        message: 'You are not the delivery lead for this ticket'
      });
    }

    /* =================================================
       SAVE COMMENT IN DB
    ================================================= */
    await pool.query(
      `
      INSERT INTO ticket_comments (
        ticket_id,
        commented_by,
        comment_subject,
        comment_text,
        commented_role
      )
      VALUES ($1, $2, $3, $4, $5)
      `,
      [
        ticketId,
        dlId,
        subject || null,
        comment,
        'delivery_lead'
      ]
    );

    /* =================================================
       SEND EMAILS (NON-BLOCKING)
    ================================================= */

    // ➤ Agent
    if (ticket.agent_email) {
      sendDlCommentEmail({
        to: ticket.agent_email,
        ticketId,
        subject,
        comment,
        recipientType: 'agent'
      }).catch(err =>
        console.error('DL → Agent comment email failed:', err.message)
      );
    }

    // ➤ Customer
    if (ticket.customer_email) {
      sendDlCommentEmail({
        to: ticket.customer_email,
        ticketId,
        subject,
        comment,
        recipientType: 'customer'
      }).catch(err =>
        console.error('DL → Customer comment email failed:', err.message)
      );
    }

    /* =================================================
       RESPONSE
    ================================================= */
    return res.json({
      message: 'Comment added successfully'
    });

  } catch (error) {
    console.error('DL add comment error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


// ------------------ get ticket comments for delivery lead and agent -------------------
export const getTicketComments = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const userId = req.user.user_id;
    const role = req.user.role;
    const agentType = req.user.agent_type;

    /* =================================================
       CHECK TICKET OWNERSHIP
       - Agent → must be assignee
       - DL → must be delivery lead
    ================================================= */
    const ticketResult = await pool.query(
      `
      SELECT assignee_id, delivery_lead_id
      FROM tickets
      WHERE id = $1
      `,
      [ticketId]
    );

    if (ticketResult.rowCount === 0) {
      return res.status(404).json({ message: 'Ticket not found' });
    }

    const { assignee_id, delivery_lead_id } = ticketResult.rows[0];

    const isAgent =
      role === 'agent' &&
      agentType !== 'delivery_lead' &&
      assignee_id === userId;

    const isDL =
      role === 'agent' &&
      agentType === 'delivery_lead' &&
      delivery_lead_id === userId;

    if (!isAgent && !isDL) {
      return res.status(403).json({
        message: 'You are not allowed to view comments for this ticket'
      });
    }

    /* =================================================
       FETCH COMMENTS
    ================================================= */
    const commentsResult = await pool.query(
      `
      SELECT
        tc.id,
        tc.comment           AS comment_text,
        tc.created_at,
        u.name               AS commented_by_name
      FROM ticket_comments tc
      JOIN users u ON tc.user_id = u.id
      WHERE tc.ticket_id = $1
      ORDER BY tc.created_at ASC
      `,
      [ticketId]
    );

    /* =================================================
       RESPONSE
    ================================================= */
    res.json(commentsResult.rows);

  } catch (error) {
    console.error('Get ticket comments error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


export const getDlTeamTickets = async (req, res) => {
  try {
    const dlId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT
        t.*,   -- 🔥 ALL TICKET FIELDS

        -- =====================
        -- ASSIGNEE (DL / AGENT)
        -- =====================
        a.name AS assignee_name,
        CASE
          WHEN ar.role_name = 'agent' THEN a.agent_type
          WHEN ar.role_name = 'customer' THEN a.customer_type
          ELSE ar.role_name
        END AS assignee_role,

        -- =====================
        -- REQUESTER (TYPE)
        -- =====================
        r.name AS requester_name,
        CASE
          WHEN rr.role_name = 'agent' THEN r.agent_type
          WHEN rr.role_name = 'customer' THEN r.customer_type
          ELSE rr.role_name
        END AS requester_type,

        -- =====================
        -- APPROVED BY (TYPE)
        -- =====================
        ap.name AS approved_by_name,
        CASE
          WHEN apr.role_name = 'agent' THEN ap.agent_type
          WHEN apr.role_name = 'customer' THEN ap.customer_type
          ELSE apr.role_name
        END AS approved_by_role,

        -- =====================
        -- SELF ASSIGNED FLAG
        -- =====================
        CASE
          WHEN t.assignee_id = $1 THEN true
          ELSE false
        END AS is_self_assigned

      FROM tickets t

      -- =====================
      -- ASSIGNEE
      -- =====================
      JOIN users a ON t.assignee_id = a.id
      JOIN roles ar ON a.role_id = ar.id

      -- =====================
      -- REQUESTER
      -- =====================
      LEFT JOIN users r ON t.requester_id = r.id
      LEFT JOIN roles rr ON r.role_id = rr.id

      -- =====================
      -- APPROVED BY
      -- =====================
      LEFT JOIN users ap ON t.approved_by = ap.id
      LEFT JOIN roles apr ON ap.role_id = apr.id

      WHERE
        t.assignee_id IN (
          SELECT id FROM users WHERE delivery_lead_id = $1
          UNION
          SELECT $1
        )

      ORDER BY t.created_at DESC
      `,
      [dlId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error('DL team tickets error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


