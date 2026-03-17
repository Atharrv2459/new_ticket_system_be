import pool from '../config/db.js';
import {sendTicketRaisedEmail,sendTicketRaisedToManagerEmail,} from '../services/emailService.js';
import { createNotification } from '../services/notificationService.js';
export const getTicketDetails = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const userId = req.user.user_id;
    const role = req.user.role;
    const agentType = req.user.agent_type;

    let query = `
      SELECT
        t.*,
        c.name AS customer_name,
        a.name AS assignee_name
      FROM tickets t
      JOIN users c ON t.customer_id = c.id
      LEFT JOIN users a ON t.assignee_id = a.id
      WHERE t.id = $1
    `;

    const values = [ticketId];

    /* ---------------- ACCESS CONTROL ---------------- */

    // CUSTOMER
    if (role === 'customer') {
      query += ` AND t.customer_id = $2`;
      values.push(userId);
    }

    // AGENT
    if (role === 'agent') {

      // NORMAL AGENT:
      // - assigned to him OR
      // - unassigned approved ticket
      if (agentType === 'normal') {
        query += `
          AND (
            t.assignee_id = $2
            OR (
              t.assignee_id IS NULL
              AND t.approval_status = 'Approved'
            )
          )
        `;
        values.push(userId);
      }

      // ADMIN → no restriction
    }

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Ticket not found or access denied'
      });
    }

    res.json(result.rows[0]);

  } catch (error) {
    console.error('Get ticket details error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};




export const deleteTicket = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const userId = req.user.user_id;
    const role = req.user.role;

    let query = `DELETE FROM tickets WHERE id = $1`;
    const values = [ticketId];

    if (role === 'customer' || role === 'agent') {
      query += ` AND customer_id = $2`;
      values.push(userId);
    }


    const result = await pool.query(query + ' RETURNING id', values);

    if (result.rowCount === 0) {
      return res.status(403).json({
        message: 'You are not allowed to delete this ticket or ticket not found'
      });
    }

    res.json({ message: 'Ticket deleted successfully' });

  } catch (error) {
    console.error('Delete ticket error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const updateTicket = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const userId = req.user.user_id;
    const role = req.user.role;
    const agentType = req.user.agent_type;

    // Allowed fields
    const allowedFields = [
      'contact_name',
      'contact_email',
      'contact_phone',
      'account_name',
      'category',
      'subject',
      'description',
      'product_name',
      'due_date',
      'language',
      'priority',
      'channel',
      'classification'
    ];

    const updates = [];
    const values = [];
    let index = 1;

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates.push(`${field} = $${index}`);
        values.push(req.body[field]);
        index++;
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({
        message: 'No valid fields provided for update'
      });
    }

    let query = `
      UPDATE tickets
      SET ${updates.join(', ')},
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $${index}
    `;
    values.push(ticketId);
    index++;

    /* ---------------- ACCESS CONTROL ---------------- */

    // CUSTOMER → only own ticket
    if (role === 'customer') {
      query += ` AND customer_id = $${index}`;
      values.push(userId);
    }

    // AGENT → only ADMIN allowed
    if (role === 'agent') {
      if (agentType !== 'admin') {
        return res.status(403).json({
          message: 'Only admin can update tickets'
        });
      }
      // admin → no extra WHERE condition
    }

    const result = await pool.query(query + ' RETURNING id', values);

    if (result.rowCount === 0) {
      return res.status(403).json({
        message: 'Ticket not found or access denied'
      });
    }

    res.json({ message: 'Ticket updated successfully' });

  } catch (error) {
    console.error('Update ticket error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
// ---------------------------update Ticket status---------------------------

/* =====================================================
   UPDATE TICKET STATUS
   - Manager
   - Agent / Delivery Lead
===================================================== */
export const updateTicketStatus = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { status } = req.body;

    const userId = req.user.user_id;
    const role = req.user.role;
    const customerType = req.user.customer_type;

    /* ---------------- VALID STATUSES ---------------- */
    const allowedStatuses = [
      'unassigned',
      'open',
      'assigned',
      'requirements',
      'developments',
      'uat',
      'closed'
    ];

    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({
        message: 'Invalid status value'
      });
    }

    /* ---------------- AUTHORIZATION ---------------- */
    // ❌ Normal customer cannot update status
    if (role === 'customer' && customerType !== 'manager') {
      return res.status(403).json({
        message: 'Only manager can update ticket status'
      });
    }

    /* ---------------- UPDATE LOGIC ---------------- */
    let query = `
      UPDATE tickets
      SET status = $1,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
    `;
    const values = [status, ticketId];

    // Manager → only tickets under them
    if (role === 'customer' && customerType === 'manager') {
      query += `
        AND customer_id IN (
          SELECT id FROM users WHERE manager_id = $3
        )
      `;
      values.push(userId);
    }

    // Agent → only tickets assigned to them
    if (role === 'agent') {
      query += `
        AND assignee_id = $3
      `;
      values.push(userId);
    }

    const result = await pool.query(query + ' RETURNING id, status', values);

    if (result.rowCount === 0) {
      return res.status(403).json({
        message: 'Ticket not found or access denied'
      });
    }

    res.json({
      message: 'Ticket status updated successfully',
      ticket: result.rows[0]
    });

  } catch (error) {
    console.error('Update ticket status error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


// // ============================= CREATE TICKET ============================
// export const createTicket = async (req, res) => {
//   try {
//     /* =================================================
//        AUTH CONTEXT
//     ================================================= */
//     const userId = req.user.user_id;
//     const { customer_type, agent_type } = req.user;

//   let role;

// // CUSTOMER HAS HIGHEST PRIORITY
// if (customer_type === 'customer') {
//   role = 'customer';
// } else if (customer_type === 'manager') {
//   role = 'customer';
// } else if (agent_type === 'delivery_lead') {
//   role = 'agent';
// } else if (agent_type === 'normal') {
//   role = 'agent';
// }

//     /* =================================================
//        REQUEST BODY
//     ================================================= */
//     const {
//       requester,
//       contact_email,
//       contact_phone,
//       subject,
//       description,
//       category,
//       sub_category,
//       type,
//       environment,
//       priority,
//       account_name,
//       due_date,
//       comment
//     } = req.body;

//     /* =================================================
//        FETCH LOGGED-IN USER DATA (ANTI-SPOOFING SOURCE)
//     ================================================= */
//     const userBaseResult = await pool.query(
//       `SELECT name, account_name, email FROM users WHERE id = $1`,
//       [userId]
//     );

//     if (userBaseResult.rowCount === 0) {
//       return res.status(400).json({ message: 'User not found' });
//     }

//     const dbRequester   = userBaseResult.rows[0].name;
//     const dbAccountName = userBaseResult.rows[0].account_name;
//     const dbEmail       = userBaseResult.rows[0].email;

//     /* =================================================
//        ANTI-SPOOFING VALIDATION
//     ================================================= */
//     if (requester !== dbRequester) {
//       return res.status(400).json({
//         message: 'Requester name must match logged-in user'
//       });
//     }

//     if (account_name !== dbAccountName) {
//       return res.status(400).json({
//         message: 'Account name must match logged-in user'
//       });
//     }

//     if (contact_email !== dbEmail) {
//       return res.status(400).json({
//         message: 'Contact email must match logged-in user'
//       });
//     }

//     /* =================================================
//        REQUIRED FIELD VALIDATION
//     ================================================= */
//     if (
//       !subject ||
//       !description ||
//       !category ||
//       !sub_category ||
//       !type ||
//       !environment ||
//       priority === undefined
//     ) {
//       return res.status(400).json({
//         message: 'All required fields must be provided'
//       });
//     }

//     /* =================================================
//        CATEGORY → SUBCATEGORY VALIDATION
//     ================================================= */
//     const categorySubCategoryMap = {
//       SAP: ['MM', 'SD', 'FI', 'ABAP', 'BASIS'],
//       Product: ['Vendor Portal', 'Customer Portal', 'Tax', 'General'],
//       Integration: ['Middleware'],
//       Other: ['Other']
//     };

//     if (!categorySubCategoryMap[category]) {
//       return res.status(400).json({ message: 'Invalid category' });
//     }

//     if (!categorySubCategoryMap[category].includes(sub_category)) {
//       return res.status(400).json({
//         message: 'Invalid sub-category for selected category'
//       });
//     }

//     /* =================================================
//        PRIORITY & SLA
//     ================================================= */
//     if (![1, 2, 3, 4, 5].includes(Number(priority))) {
//       return res.status(400).json({
//         message: 'Priority must be between 1 and 5'
//       });
//     }

//     const slaMap = { 1: 6, 2: 12, 3: 24, 4: 48, 5: 64 };
//     const sla_hours = slaMap[Number(priority)];

//     /* =================================================
//        FETCH MANAGER & DELIVERY LEAD
//     ================================================= */
//     const userResult = await pool.query(
//       `SELECT manager_id, delivery_lead_id FROM users WHERE id = $1`,
//       [userId]
//     );

//     const managerId = userResult.rows[0]?.manager_id || null;

//     // default: no DL assigned
//     let deliveryLeadId = userResult.rows[0]?.delivery_lead_id || null;

//     // 👇 SELF-ASSIGN IF CREATOR IS DELIVERY LEAD
//     if (agent_type === 'delivery_lead') {
//       deliveryLeadId = userId;
//     }

//     if (role === 'customer' && !managerId) {
//       return res.status(400).json({
//         message: 'Customer manager not assigned'
//       });
//     }
// /* =================================================
//    STATUS & APPROVAL (FINAL & CORRECT)
// ================================================= */

// let status;
// let approval_status;
// let approvedBy = null;
// let approvedAt = null;

// if (role === 'customer') {
//   // Customer flow → needs manager approval
//   status = 'Unassigned';
//   approval_status = 'Pending';
// } else {
//   // Manager / DL / Agent flow → auto approved
//   status = 'Open';
//   approval_status = 'Approved';

//   approvedBy = userId;
//   approvedAt = new Date();
// }

//     /* =================================================
//        INSERT TICKET
//     ================================================= */
//     const insertResult = await pool.query(
//       `
//       INSERT INTO tickets (
//         customer_id,
//         delivery_lead_id,
//         requester,
//         contact_email,
//         contact_phone,
//         subject,
//         description,
//         category,
//         sub_category,
//         priority,
//         account_name,
//         due_date,
//         sla_hours,
//         status,
//         approval_status,
//         approved_by,
//         approved_at,
//         type,
//         environment,
//         comment
//       )
//       VALUES (
//         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
//         $11,$12,$13,$14,$15,$16,$17,$18,$19,$20
//       )
//       RETURNING id
//       `,
//       [
//         userId,
//         deliveryLeadId,
//         requester,
//         contact_email,
//         contact_phone || null,
//         subject,
//         description,
//         category,
//         sub_category,
//         priority,
//         account_name,
//         due_date || null,
//         sla_hours,
//          status,                
//     approval_status,
//         approvedBy,             
//          approvedAt,
//         type,
//         environment,
//         comment || null
//       ]
//     );

//     const ticketId = insertResult.rows[0].id;

//     /* =================================================
//        ATTACHMENTS
//     ================================================= */
//     if (req.uploadedFiles && req.uploadedFiles.length > 0) {
//       for (const file of req.uploadedFiles) {
//         await pool.query(
//           `
//           INSERT INTO ticket_attachments (
//             ticket_id,
//             file_name,
//             file_path,
//             uploaded_by
//           )
//           VALUES ($1, $2, $3, $4)
//           `,
//           [ticketId, file.originalname, file.s3_key, userId]
//         );
//       }
//     }

//     /* =================================================
//        NOTIFICATIONS
//     ================================================= */
//     await createNotification({
//       userId,
//       title: 'Ticket Raised',
//       message: `Your ticket #${ticketId} has been created successfully`
//     });

//     if (role === 'customer') {
//       await createNotification({
//         userId: managerId,
//         title: 'New Ticket Pending Approval',
//         message: `Ticket #${ticketId} requires your approval`
//       });
//     }

//     /* =================================================
//        EMAIL → USER
//     ================================================= */
//     sendTicketRaisedEmail({
//       to: dbEmail,
//       ticket: {
//         id: ticketId,
//         subject,
//         category,
//         priority,
//         status
//       }
//     }).catch(err => {
//       console.error('User ticket email failed:', err.message);
//     });

//     /* =================================================
//        EMAIL → MANAGER (CUSTOMER CASE ONLY)
//     ================================================= */
//     if (role === 'customer' && managerId) {
//       const managerResult = await pool.query(
//         `SELECT name, email FROM users WHERE id = $1`,
//         [managerId]
//       );

//       const manager = managerResult.rows[0];

//       if (manager?.email) {
//         sendTicketRaisedToManagerEmail({
//           to: manager.email,
//           ticket: {
//             id: ticketId,
//             subject,
//             category,
//             priority
//           },
//           customer: {
//             name: requester,
//             email: dbEmail
//           }
//         }).catch(err => {
//           console.error('Manager ticket email failed:', err.message);
//         });
//       }
//     }

//     /* =================================================
//        RESPONSE
//     ================================================= */
//     return res.status(201).json({
//       message:
//         role === 'customer'
//           ? 'Ticket submitted for manager approval'
//           : 'Ticket created successfully',
//       ticketId
//     });

//   } catch (error) {
//     console.error('Create ticket error:', error);
//     return res.status(500).json({ message: 'Server error' });
//   }
// };

