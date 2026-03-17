import pool from '../config/db.js';
import {sendCustomerCommentEmail} from '../services/emailService.js';
import {sendTicketRaisedEmail,sendTicketRaisedToManagerEmail,} from '../services/emailService.js';
// import { createNotification } from '../services/notificationService.js';
// ============================= CREATE TICKET (CUSTOMER ONLY) ============================
// export const createTicket = async (req, res) => {
//   try {
//     const customerId = req.user.user_id;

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
//        FETCH LOGGED-IN CUSTOMER DATA (SOURCE OF TRUTH)
//     ================================================= */
//     const customerResult = await pool.query(
//       `SELECT name, account_name, email, manager_id, delivery_lead_id
//        FROM users WHERE id = $1`,
//       [customerId]
//     );

//     if (customerResult.rowCount === 0) {
//       return res.status(400).json({ message: 'Customer not found' });
//     }

//     const {
//       name: dbRequester,
//       account_name: dbAccountName,
//       email: dbEmail,
//       manager_id: managerId,
//       delivery_lead_id: deliveryLeadId
//     } = customerResult.rows[0];

//     if (!managerId) {
//       return res.status(400).json({
//         message: 'Customer manager not assigned'
//       });
//     }

//     /* =================================================
//        ANTI-SPOOFING VALIDATION
//     ================================================= */
//     if (requester !== dbRequester) {
//       return res.status(400).json({
//         message: 'Requester name must match logged-in customer'
//       });
//     }

//     if (account_name !== dbAccountName) {
//       return res.status(400).json({
//         message: 'Account name must match logged-in customer'
//       });
//     }

//     if (contact_email !== dbEmail) {
//       return res.status(400).json({
//         message: 'Contact email must match logged-in customer'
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
//        CATEGORY → SUB CATEGORY VALIDATION
//     ================================================= */
//     const categorySubCategoryMap = {
//       SAP: ['MM', 'SD', 'FI', 'ABAP', 'BASIS'],
//       Product: ['Vendor Portal', 'Customer Portal', 'Tax', 'General'],
//       Integration: ['Middleware'],
//       Other: ['Other']
//     };

//     if (!categorySubCategoryMap[category] ||
//         !categorySubCategoryMap[category].includes(sub_category)) {
//       return res.status(400).json({
//         message: 'Invalid category or sub-category'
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
//        INSERT TICKET (CUSTOMER FLOW)
//     ================================================= */
//     const result = await pool.query(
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
//         type,
//         environment,
//         comment
//       )
//       VALUES (
//         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
//         $11,$12,$13,
//         'Unassigned','Pending',
//         $14,$15,$16
//       )
//       RETURNING id
//       `,
//       [
//         customerId,
//         deliveryLeadId || null,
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
//         type,
//         environment,
//         comment || null
//       ]
//     );

//     const ticketId = result.rows[0].id;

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
//           [ticketId, file.originalname, file.s3_key, customerId]
//         );
//       }
//     }

//     /* =================================================
//        EMAIL → CUSTOMER
//     ================================================= */
//     sendTicketRaisedEmail({
//       to: dbEmail,
//       ticket: {
//         id: ticketId,
//         subject,
//         category,
//         priority,
//         status: 'Pending Approval'
//       }
//     }).catch(() => {});

//     /* =================================================
//        EMAIL → MANAGER (APPROVAL)
//     ================================================= */
//     const managerResult = await pool.query(
//       `SELECT name, email FROM users WHERE id = $1`,
//       [managerId]
//     );

//     if (managerResult.rowCount > 0 && managerResult.rows[0].email) {
//       sendTicketRaisedToManagerEmail({
//         to: managerResult.rows[0].email,
//         ticket: {
//           id: ticketId,
//           subject,
//           category,
//           priority
//         },
//         customer: {
//           name: dbRequester,
//           email: dbEmail
//         }
//       }).catch(() => {});
//     }

//     /* =================================================
//        RESPONSE
//     ================================================= */
//     return res.status(201).json({
//       message: 'Ticket submitted for manager approval',
//       ticketId
//     });

//   } catch (error) {
//     console.error('Create ticket error:', error);
//     return res.status(500).json({ message: 'Server error' });
//   }
// };

  // ============================= CREATE TICKET ============================
export const createTicket = async (req, res) => {
  try {
    /* =================================================
       AUTH CONTEXT
    ================================================= */
    const userId = req.user.user_id;
    const { customer_type, agent_type } = req.user;

    const isCustomerSide =
      customer_type === "customer";

    const isAgentSide =
      agent_type === "normal";

    /* =================================================
       REQUEST BODY
    ================================================= */
    const {
      requester,
      contact_email,
      contact_phone,
      subject,
      description,
      category,
      sub_category,
      type,
      environment,
      priority,
      account_name,
      due_date,
      comment
    } = req.body;

    /* =================================================
       FETCH LOGGED-IN USER DATA
    ================================================= */
    const userResult = await pool.query(
      `
      SELECT
        name,
        account_name,
        email,
        manager_id
      FROM users
      WHERE id = $1
      `,
      [userId]
    );

    if (userResult.rowCount === 0) {
      return res.status(400).json({ message: "User not found" });
    }

    const {
      name: dbRequester,
      account_name: dbAccountName,
      email: dbEmail,
      manager_id: managerId
    } = userResult.rows[0];

    /* =================================================
       CUSTOMER VALIDATION
    ================================================= */
    if (isCustomerSide && !managerId) {
      return res.status(400).json({
        message: "Customer manager not assigned"
      });
    }

    /* =================================================
       ANTI-SPOOFING
    ================================================= */
    if (requester !== dbRequester) {
      return res.status(400).json({
        message: "Requester name must match logged-in user"
      });
    }

    if (account_name !== dbAccountName) {
      return res.status(400).json({
        message: "Account name must match logged-in user"
      });
    }

    if (contact_email !== dbEmail) {
      return res.status(400).json({
        message: "Contact email must match logged-in user"
      });
    }

    /* =================================================
       REQUIRED FIELDS
    ================================================= */
    if (
      !subject ||
      !description ||
      !category ||
      !sub_category ||
      !type ||
      !environment ||
      priority === undefined
    ) {
      return res.status(400).json({
        message: "All required fields must be provided"
      });
    }

    /* =================================================
       CATEGORY VALIDATION
    ================================================= */
    const categorySubCategoryMap = {
      SAP: ["MM", "SD", "FI", "ABAP", "BASIS"],
      Product: ["Vendor Portal", "Customer Portal", "Tax", "General"],
      Integration: ["Middleware"],
      Other: ["Other"]
    };

    if (
      !categorySubCategoryMap[category] ||
      !categorySubCategoryMap[category].includes(sub_category)
    ) {
      return res.status(400).json({
        message: "Invalid category or sub-category"
      });
    }

    /* =================================================
       PRIORITY & SLA
    ================================================= */
    if (![1, 2, 3, 4, 5].includes(Number(priority))) {
      return res.status(400).json({
        message: "Priority must be between 1 and 5"
      });
    }

    const slaMap = { 1: 6, 2: 12, 3: 24, 4: 48, 5: 64 };
    const sla_hours = slaMap[Number(priority)];

    /* =================================================
       STATUS & APPROVAL
    ================================================= */
    let status;
    let approval_status;
    let approved_by = null;
    let approved_at = null;

    if (isCustomerSide) {
      status = "Unassigned";
      approval_status = "Pending";
    } else {
      status = "Open";
      approval_status = "Approved";
      approved_by = userId;
      approved_at = new Date();
    }

    /* =================================================
       INSERT TICKET (MATCHES DB)
    ================================================= */
    const insertResult = await pool.query(
      `
      INSERT INTO tickets (
        requester_id,
        requester,
        contact_email,
        contact_phone,
        subject,
        description,
        category,
        sub_category,
        priority,
        account_name,
        due_date,
        sla_hours,
        status,
        approval_status,
        approved_by,
        approved_at,
        type,
        environment,
        comment
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
        $11,$12,$13,$14,$15,$16,$17,$18,$19
      )
      RETURNING id
      `,
      [
        userId,                // $1 requester_id
        requester,             // $2
        contact_email,         // $3
        contact_phone || null, // $4
        subject,               // $5
        description,           // $6
        category,              // $7
        sub_category,          // $8
        priority,              // $9
        account_name,          // $10
        due_date || null,      // $11
        sla_hours,             // $12
        status,                // $13
        approval_status,       // $14
        approved_by,           // $15
        approved_at,           // $16
        type,                  // $17
        environment,           // $18
        comment || null        // $19
      ]
    );

    const ticketId = insertResult.rows[0].id;

    /* =================================================
       ATTACHMENTS
    ================================================= */
    if (req.uploadedFiles?.length) {
      for (const file of req.uploadedFiles) {
        await pool.query(
          `
          INSERT INTO ticket_attachments (
            ticket_id,
            file_name,
            file_path,
            uploaded_by
          )
          VALUES ($1,$2,$3,$4)
          `,
          [ticketId, file.originalname, file.s3_key, userId]
        );
      }
    }

    /* =================================================
       EMAILS
    ================================================= */
    sendTicketRaisedEmail({
      to: dbEmail,
      ticket: {
        id: ticketId,
        subject,
        category,
        priority,
        status
      }
    }).catch(() => {});

    if (isCustomerSide && managerId) {
      const managerResult = await pool.query(
        `SELECT name, email FROM users WHERE id = $1`,
        [managerId]
      );

      if (managerResult.rowCount && managerResult.rows[0].email) {
        sendTicketRaisedToManagerEmail({
          to: managerResult.rows[0].email,
          ticket: { id: ticketId, subject, category, priority },
          customer: { name: dbRequester, email: dbEmail }
        }).catch(() => {});
      }
    }

    /* =================================================
       RESPONSE
    ================================================= */
    return res.status(201).json({
      message: isCustomerSide
        ? "Ticket submitted for manager approval"
        : "Ticket created successfully",
      ticketId
    });

  } catch (error) {
    console.error("Create ticket error:", error);
    return res.status(500).json({ message: "Server error" });
  }
};


/* =====================================================
   GET MY TICKETS
===================================================== */
export const myTickets = async (req, res) => {
  try {
    const userId = req.user.user_id; // INTEGER

    const result = await pool.query(
      `SELECT
        t.id,
        t.subject,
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
        COALESCE(a.name, 'Not Assigned Yet') AS assignee_name,
        r.role_name AS assignee_role
       FROM tickets t
       LEFT JOIN users a ON t.assignee_id = a.id
       LEFT JOIN roles r ON a.role_id = r.id
       WHERE t.requester_id = $1
       ORDER BY t.created_at DESC`,
      [userId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error("Fetch my tickets error:", error);
    res.status(500).json({ message: "Server error" });
  }
};


/* =====================================================
   ADD COMMENT
===================================================== */
export const addComment = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { comment } = req.body;
    const userId = req.user.user_id;

    if (!comment || comment.trim() === '') {
      return res.status(400).json({ message: 'Comment cannot be empty' });
    }

    await pool.query(
      `INSERT INTO ticket_comments (ticket_id, user_id, comment)
       VALUES ($1, $2, $3)`,
      [ticketId, userId, comment]
    );

    res.status(201).json({ message: 'Comment added successfully' });

  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/* =====================================================
   GET TICKET COMMENTS
===================================================== */
export const getTicketComments = async (req, res) => {
  try {
    const { ticketId } = req.params;

    const result = await pool.query(
      `SELECT
        tc.id,
        tc.comment,
        tc.created_at,
        u.id AS user_id,
        u.name AS user_name,
        r.role_name AS user_role
       FROM ticket_comments tc
       JOIN users u ON tc.user_id = u.id
       JOIN roles r ON u.role_id = r.id
       WHERE tc.ticket_id = $1
       ORDER BY tc.created_at ASC`,
      [ticketId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error('Get ticket comments error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/* =====================================================
   GET MY PROFILE  ✅ (THIS FIXES YOUR ERROR)
===================================================== */
export const getMyProfile = async (req, res) => {
  try {
    const userId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.department,
        u.organization,
        u.account_name,
        u.is_active,
        u.created_at,
        r.role_name
      FROM users u
      JOIN roles r ON u.role_id = r.id
      WHERE u.id = $1
      `,
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json(result.rows[0]);

  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/* =====================================================
   UPDATE TICKET
===================================================== */
export const customerUpdateTicket = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const customerId = req.user.user_id;

    const {
      contact_phone,
      subject,
      description,
      category,
      sub_category,
      type,
      environment,
      priority,
      due_date
    } = req.body || {};

    /* =================================================
       ❌ FORBIDDEN FIELD VALIDATION (ADD HERE)
    ================================================= */
    const forbiddenFields = ['rca', 'resolution', 'status', 'assignee_id'];

    for (const field of forbiddenFields) {
      if (req.body?.[field] !== undefined) {
        return res.status(403).json({
          message: `You are not allowed to update "${field}"`
        });
      }
    }
    /* =================================================
       BASIC BODY CHECK
    ================================================= */
    if (
      contact_phone === undefined &&
      subject === undefined &&
      description === undefined &&
      category === undefined &&
      sub_category === undefined &&
      type === undefined &&
      environment === undefined &&
      priority === undefined &&
      due_date === undefined
    ) {
      return res.status(400).json({
        message: 'No valid fields provided for update'
      });
    }

    /* =================================================
       BUSINESS CONFIG
    ================================================= */
    const categoryConfig = {
      SAP: ['MM', 'SD', 'FI', 'ABAP', 'BASIS'],
      Product: ['Vendor Portal', 'Customer Portal', 'Tax', 'General'],
      Integration: ['Middleware'],
      Other: ['Other']
    };

    const allowedEnvironments = ['PRD', 'QA'];

    /* =================================================
       VALIDATIONS
    ================================================= */

    // Category → Sub-category
    if (category || sub_category) {
      if (category && !categoryConfig[category]) {
        return res.status(400).json({ message: 'Invalid category' });
      }

      if (category && sub_category) {
        if (!categoryConfig[category].includes(sub_category)) {
          return res.status(400).json({
            message: 'Invalid sub-category for selected category'
          });
        }
      }
    }

    // Environment
    if (environment && !allowedEnvironments.includes(environment)) {
      return res.status(400).json({
        message: 'Environment must be PRD or QA'
      });
    }

    // Due date
    if (due_date) {
      const dueDate = new Date(due_date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (dueDate < today) {
        return res.status(400).json({
          message: 'Due date cannot be in the past'
        });
      }
    }

    /* =================================================
       BUILD UPDATE QUERY
    ================================================= */
    const updates = [];
    const values = [];
    let index = 1;

    if (contact_phone !== undefined) {
      updates.push(`contact_phone = $${index}`);
      values.push(contact_phone);
      index++;
    }

    if (subject !== undefined) {
      updates.push(`subject = $${index}`);
      values.push(subject);
      index++;
    }

    if (description !== undefined) {
      updates.push(`description = $${index}`);
      values.push(description);
      index++;
    }

    if (category !== undefined) {
      updates.push(`category = $${index}`);
      values.push(category);
      index++;
    }

    if (sub_category !== undefined) {
      updates.push(`sub_category = $${index}`);
      values.push(sub_category);
      index++;
    }

    if (type !== undefined) {
      updates.push(`type = $${index}`);
      values.push(type);
      index++;
    }

    if (environment !== undefined) {
      updates.push(`environment = $${index}`);
      values.push(environment);
      index++;
    }

    if (priority !== undefined) {
      const pr = Number(priority);
      if (![1, 2, 3, 4, 5].includes(pr)) {
        return res.status(400).json({
          message: 'Priority must be between 1 and 5'
        });
      }

      const slaMap = { 1: 6, 2: 12, 3: 24, 4: 48, 5: 64 };

      updates.push(`priority = $${index}`);
      values.push(pr);
      index++;

      updates.push(`sla_hours = $${index}`);
      values.push(slaMap[pr]);
      index++;
    }

    if (due_date !== undefined) {
      updates.push(`due_date = $${index}`);
      values.push(due_date);
      index++;
    }

    /* =================================================
       UPDATE TICKET (CUSTOMER OWNERSHIP CHECK)
    ================================================= */
    const updateQuery = `
      UPDATE tickets
      SET ${updates.join(', ')},
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $${index}
        AND customer_id = $${index + 1}
      RETURNING id
    `;

    values.push(ticketId, customerId);
    const updateResult = await pool.query(updateQuery, values);

    if (updateResult.rowCount === 0) {
      return res.status(403).json({
        message: 'You are not allowed to update this ticket'
      });
    }

    /* =================================================
       FETCH UPDATED TICKET (FULL DATA – READ ONLY FIELDS INCLUDED)
    ================================================= */
    const ticketResult = await pool.query(
      `
      SELECT
        t.id,
        t.subject,
        t.contact_phone,
        COALESCE(t.description, 'Not given') AS description,
  
        t.category,
        t.sub_category,
        t.type,
        t.environment,
        t.status,
        t.priority,
        t.sla_hours,
        t.approval_status,

        COALESCE(t.rca, 'Not given yet!')        AS rca,
        COALESCE(t.resolution, 'Not given yet!') AS resolution,

        t.created_at,
        t.updated_at,

        c.name  AS requester_name,
        c.email AS requester_email,
        c.account_name,

       COALESCE(a.name, 'Not Assigned Yet!') AS assignee_name


      FROM tickets t
      JOIN users c ON t.customer_id = c.id
      LEFT JOIN users a ON t.assignee_id = a.id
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
    console.error('Customer update ticket error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// export const updateTicket = async (req, res) => {
//   try {
//     const { ticketId } = req.params;
//     const userId = req.user.user_id;
//     const role = req.user.role;

//     /* =================================================
//        BUSINESS CONFIG
//     ================================================= */
//     const categoryConfig = {
//       SAP: {
//         subCategories: ['MM', 'SD', 'FI', 'ABAP', 'BASIS'],
//         type: 'Incident'
//       },
//       Product: {
//         subCategories: ['Vendor Portal', 'Customer Portal', 'Tax', 'General'],
//         type: 'Query'
//       },
//       Integration: {
//         subCategories: ['Middle-ware'],
//         type: 'Problem'
//       },
//       Other: {
//         subCategories: ['Other'],
//         type: 'Change'
//       }
//     };

//     const allowedEnvironments = ['PRD', 'QA'];

//     /* =================================================
//        ALLOWED FIELDS (ROLE BASED)
//     ================================================= */
//     const commonFields = [
//       'contact_phone',
//       'category',
//       'sub_category',
//       'type',
//       'environment',
//       'subject',
//       'description',
//       'product_name',
//       'due_date',
//       'language',
//       'priority',
//       'channel',
//       'classification'
//     ];

//     const agentOnlyFields = ['rca', 'resolution'];

//     let allowedFields = [...commonFields];

//     if (role === 'agent') {
//       allowedFields = [...allowedFields, ...agentOnlyFields];
//     }

//     /* =================================================
//        VALIDATIONS
//     ================================================= */

//     // Category → Sub-category & Type
//     if (req.body.category || req.body.sub_category || req.body.type) {
//       const { category, sub_category, type } = req.body;

//       if (category && !categoryConfig[category]) {
//         return res.status(400).json({ message: 'Invalid category' });
//       }

//       if (category && sub_category) {
//         if (!categoryConfig[category].subCategories.includes(sub_category)) {
//           return res.status(400).json({
//             message: 'Invalid sub-category for selected category'
//           });
//         }
//       }

//       if (category && type) {
//         if (categoryConfig[category].type !== type) {
//           return res.status(400).json({
//             message: `Type must be "${categoryConfig[category].type}" for category ${category}`
//           });
//         }
//       }
//     }

//     // Environment
//     if (
//       req.body.environment &&
//       !allowedEnvironments.includes(req.body.environment)
//     ) {
//       return res.status(400).json({
//         message: 'Environment must be PRD or QA'
//       });
//     }

//     // Due date
//     if (req.body.due_date) {
//       const dueDate = new Date(req.body.due_date);
//       const today = new Date();
//       today.setHours(0, 0, 0, 0);

//       if (dueDate < today) {
//         return res.status(400).json({
//           message: 'Due date cannot be in the past'
//         });
//       }
//     }

//     /* =================================================
//        BUILD UPDATE QUERY
//     ================================================= */
//     const updates = [];
//     const values = [];
//     let index = 1;

//     for (const field of allowedFields) {
//       if (req.body[field] !== undefined) {

//         // Priority + SLA
//         if (field === 'priority') {
//           const priority = Number(req.body.priority);

//           if (![1, 2, 3, 4, 5].includes(priority)) {
//             return res.status(400).json({
//               message: 'Priority must be between 1 and 5'
//             });
//           }

//           const slaMap = { 1: 6, 2: 12, 3: 24, 4: 48, 5: 64 };

//           updates.push(`priority = $${index}`);
//           values.push(priority);
//           index++;

//           updates.push(`sla_hours = $${index}`);
//           values.push(slaMap[priority]);
//           index++;

//           continue;
//         }

//         updates.push(`${field} = $${index}`);
//         values.push(req.body[field]);
//         index++;
//       }
//     }

//     if (updates.length === 0) {
//       return res.status(400).json({
//         message: 'No valid fields provided for update'
//       });
//     }

//     /* =================================================
//        ACCESS CONTROL
//     ================================================= */
//     let query = `
//       UPDATE tickets
//       SET ${updates.join(', ')},
//           updated_at = CURRENT_TIMESTAMP
//       WHERE id = $${index}
//     `;
//     values.push(ticketId);
//     index++;

//     if (role === 'customer') {
//       query += ` AND customer_id = $${index}`;
//       values.push(userId);
//     }

//     if (role === 'agent') {
//       query += ` AND assignee_id = $${index}`;
//       values.push(userId);
//     }

//     const result = await pool.query(query + ' RETURNING id', values);

//     if (result.rowCount === 0) {
//       return res.status(403).json({
//         message: 'You are not allowed to update this ticket'
//       });
//     }

//     res.json({ message: 'Ticket updated successfully' });

//   } catch (error) {
//     console.error('Patch ticket error:', error);
//     res.status(500).json({ message: 'Server error' });
//   }
// };

// -------------count of open tickets for customer dashboard------

export const getCustomerUATTicketsCount = async (req, res) => {
  try {
    const customerId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT COUNT(*) AS uat_tickets_count
      FROM tickets
      WHERE customer_id = $1
        AND status = 'UAT'
      `,
      [customerId]
    );

    res.json({
      uat_tickets_count: Number(result.rows[0].uat_tickets_count)
    });

  } catch (error) {
    console.error('Fetch customer UAT tickets count error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


// ---------------count of closed tickets for customer dashboard------

export const getCustomerClosedTicketsCount = async (req, res) => {
  try {
    const customerId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT COUNT(*) AS closed_tickets_count
      FROM tickets
      WHERE customer_id = $1
        AND status = 'Closed'
      `,
      [customerId]
    );

    res.json({
      closed_tickets_count: Number(result.rows[0].closed_tickets_count)
    });

  } catch (error) {
    console.error('Fetch customer closed tickets count error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// ---------------count of unassigned tickets for customer dashboard------
export const getCustomerUnassignedTicketsCount = async (req, res) => {
  try {
    const customerId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT COUNT(*) AS unassigned_tickets_count
      FROM tickets
      WHERE customer_id = $1
        AND assignee_id IS NULL
      `,
      [customerId]
    );

    res.json({
      unassigned_tickets_count: Number(result.rows[0].unassigned_tickets_count)
    });

  } catch (error) {
    console.error('Fetch customer unassigned tickets count error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// ---------------count od overdue tickets for customer dashboard------
export const getCustomerOpenTicketsCount = async (req, res) => {
  try {
    const customerId = req.user.user_id;

    const result = await pool.query(
      `
      SELECT COUNT(*) AS open_tickets_count
      FROM tickets
      WHERE customer_id = $1
        AND status != 'Closed'
        AND assignee_id IS NOT NULL
      `,
      [customerId]
    );

    res.json({
      open_tickets_count: Number(result.rows[0].open_tickets_count)
    });

  } catch (error) {
    console.error('Fetch customer open tickets count error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};



// ------------------customer will add comment on his ticket and mail will send to DL and agent------------
export const customerAddComment = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const customerId = req.user.user_id;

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
        t.customer_id,
        t.assignee_id,

        a.email  AS agent_email

      FROM tickets t
      LEFT JOIN users a  ON t.assignee_id = a.id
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

    if (ticket.customer_id !== customerId) {
      return res.status(403).json({
        message: 'You are not allowed to comment on this ticket'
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
        customerId,
        subject || null,   // optional
        comment,
        'customer'
      ]
    );

    /* =================================================
       SEND EMAILS (NON-BLOCKING)
    ================================================= */

    // ➤ Agent
    if (ticket.agent_email) {
      sendCustomerCommentEmail({
        to: ticket.agent_email,
        ticketId,
        subject,
        comment,
        recipientType: 'agent'
      }).catch(err =>
        console.error('Customer → Agent comment email failed:', err.message)
      );
    }

    /* =================================================
       RESPONSE
    ================================================= */
    return res.json({
      message: 'Comment added successfully'
    });

  } catch (error) {
    console.error('Customer add comment error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};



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

/* =================================================
   CUSTOMER VIEW TICKET BY ID
================================================= */
export const getTicketById = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const customerId = req.user.user_id;

    /* =================================================
       FETCH TICKET (OWNERSHIP CHECK)
    ================================================= */
    const ticketResult = await pool.query(
      `
      SELECT
        t.id,
        t.subject,
        t.contact_phone,
        COALESCE(t.description, 'Not given') AS description,
        t.category,
        t.sub_category,
        t.type,
        t.environment,
        COALESCE(t.rca, 'Not given') AS rca,
        t.status,
        t.priority,
        t.sla_hours,
        t.approval_status,
        t.created_at,
        t.updated_at,

        u.name  AS requester_name,
        u.email AS requester_email,
        u.account_name,

        COALESCE(a.name, 'Not Assigned Yet') AS assignee_name
      FROM tickets t
      JOIN users u ON t.customer_id = u.id
      LEFT JOIN users a ON t.assignee_id = a.id
      WHERE t.id = $1
        AND t.customer_id = $2
      `,
      [ticketId, customerId]
    );

    if (ticketResult.rowCount === 0) {
      return res.status(403).json({
        message: 'You are not allowed to view this ticket'
      });
    }

    const ticket = ticketResult.rows[0];

    /* =================================================
       FETCH COMMENTS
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
       FETCH ATTACHMENTS (S3 KEYS)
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

    /* =================================================
       GENERATE SIGNED URLS
    ================================================= */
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
      attachments
    });

  } catch (error) {
    console.error('Customer view ticket error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
