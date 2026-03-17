import bcrypt from 'bcrypt';
import pool from '../config/db.js';
import { generateTempPassword } from '../utils/password_util.js';

import { sendUserCredentialsEmail } from '../services/emailService.js';

/*export const addUser = async (req, res) => {
  try {
    const {
      name,
      email,
      role,
      phone,
      department,
      organization,
      account_name,
      agent_type,          // NEW
      delivery_lead_id     // NEW
    } = req.body;

   
    if (!name || !email || !role || !account_name) {
      return res.status(400).json({
        message: 'name, email, role and account_name are required'
      });
    }

 
    const roleResult = await pool.query(
      `SELECT id FROM roles WHERE role_name = $1`,
      [role]
    );

    if (roleResult.rows.length === 0) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const roleId = roleResult.rows[0].id;

 
    if (role === 'customer') {
      if (!delivery_lead_id) {
        return res.status(400).json({
          message: 'delivery_lead_id is required for customer'
        });
      }
    }

    if (role === 'agent') {
      if (!agent_type) {
        return res.status(400).json({
          message: 'agent_type is required for agent'
        });
      }

      if (agent_type === 'normal' && !delivery_lead_id) {
        return res.status(400).json({
          message: 'delivery_lead_id is required for normal agent'
        });
      }

      if (agent_type === 'delivery_lead' && delivery_lead_id) {
        return res.status(400).json({
          message: 'delivery_lead_id must be null for delivery lead'
        });
      }
    }

   
    const emailCheck = await pool.query(
      `SELECT id FROM users WHERE email = $1`,
      [email]
    );
    if (emailCheck.rows.length > 0) {
      return res.status(400).json({ message: 'Email already exists' });
    }

    const accountCheck = await pool.query(
      `SELECT id FROM users WHERE account_name = $1`,
      [account_name]
    );
    if (accountCheck.rows.length > 0) {
      return res.status(400).json({
        message: 'Account name already exists'
      });
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);

  
    await pool.query(
      `INSERT INTO users (
        name,
        email,
        password_hash,
        role_id,
        phone,
        department,
        organization,
        account_name,
        agent_type,
        delivery_lead_id
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        name,
        email,
        passwordHash,
        roleId,
        phone || null,
        department || null,
        organization || null,
        account_name,
        agent_type || null,
        delivery_lead_id || null
      ]
    );

    res.status(201).json({
      message: 'User created successfully',
      temporaryPassword: tempPassword
    });

  } catch (error) {
    console.error('Add user error:', error);

    if (error.code === '23505') {
      return res.status(400).json({
        message: 'Email or account name already exists'
      });
    }

    res.status(500).json({ message: 'Server error' });
  }
};/*/


export const oldaddUser = async (req, res) => {
  try {
    const {
      name,
      email,
      role,
      phone,
      department,
      organization,
      account_name,
      agent_type,
      customer_type,
      delivery_lead_email,
      manager_email
    } = req.body;

    /* ---------------- BASIC VALIDATION ---------------- */
    if (!name || !email || !role || !account_name) {
      return res.status(400).json({
        message: 'name, email, role and account_name are required'
      });
    }

    /* ---------------- ROLE VALIDATION ---------------- */
    const roleResult = await pool.query(
      `SELECT id FROM roles WHERE role_name = $1`,
      [role]
    );

    if (roleResult.rows.length === 0) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const roleId = roleResult.rows[0].id;

    let deliveryLeadId = null;
    let resolvedDeliveryLeadEmail = null;
    let resolvedManagerEmail = null;

    /* =================================================
       CUSTOMER VALIDATION
    ================================================= */
    if (role === 'customer') {
      if (!customer_type) {
        return res.status(400).json({
          message: 'customer_type is required for customer'
        });
      }

      // NORMAL CUSTOMER
      if (customer_type === 'customer') {
        if (!manager_email || !delivery_lead_email) {
          return res.status(400).json({
            message:
              'manager_email and delivery_lead_email are required for customer'
          });
        }

        // Validate manager
        const managerResult = await pool.query(
          `
          SELECT id, email FROM users
          WHERE email = $1
            AND role_id = (SELECT id FROM roles WHERE role_name = 'customer')
            AND customer_type = 'manager'
          `,
          [manager_email]
        );

        if (managerResult.rows.length === 0) {
          return res.status(400).json({ message: 'Invalid customer manager email' });
        }

        resolvedManagerEmail = managerResult.rows[0].email;

        // Validate delivery lead
        const leadResult = await pool.query(
          `
          SELECT id, email FROM users
          WHERE email = $1
            AND role_id = (SELECT id FROM roles WHERE role_name = 'agent')
            AND agent_type = 'delivery_lead'
          `,
          [delivery_lead_email]
        );

        if (leadResult.rows.length === 0) {
          return res.status(400).json({ message: 'Invalid delivery lead email' });
        }

        deliveryLeadId = leadResult.rows[0].id;
        resolvedDeliveryLeadEmail = leadResult.rows[0].email;
      }

      // CUSTOMER MANAGER
      if (customer_type === 'manager') {
        if (manager_email || delivery_lead_email) {
          return res.status(400).json({
            message: 'Customer manager cannot have manager or delivery lead'
          });
        }
      }
    }

    /* =================================================
       AGENT VALIDATION
    ================================================= */
    if (role === 'agent') {
      if (!agent_type) {
        return res.status(400).json({
          message: 'agent_type is required for agent'
        });
      }

      // NORMAL AGENT
      if (agent_type === 'normal') {
        if (!delivery_lead_email) {
          return res.status(400).json({
            message: 'delivery_lead_email is required for normal agent'
          });
        }

        const leadResult = await pool.query(
          `
          SELECT id, email FROM users
          WHERE email = $1
            AND agent_type = 'delivery_lead'
          `,
          [delivery_lead_email]
        );

        if (leadResult.rows.length === 0) {
          return res.status(400).json({
            message: 'Invalid delivery lead email'
          });
        }

        deliveryLeadId = leadResult.rows[0].id;
        resolvedDeliveryLeadEmail = leadResult.rows[0].email;
      }

      // DELIVERY LEAD / HOD / ADMIN
      if (['delivery_lead', 'hod', 'admin'].includes(agent_type)) {
        if (delivery_lead_email) {
          return res.status(400).json({
            message: `${agent_type} should not have delivery_lead_email`
          });
        }
      }
    }

    /* ---------------- UNIQUE CHECKS ---------------- */
    const emailCheck = await pool.query(
      `SELECT id FROM users WHERE email = $1`,
      [email]
    );
    if (emailCheck.rows.length > 0) {
      return res.status(400).json({ message: 'Email already exists' });
    }

    const accountCheck = await pool.query(
      `SELECT id FROM users WHERE account_name = $1`,
      [account_name]
    );
    if (accountCheck.rows.length > 0) {
      return res.status(400).json({ message: 'Account name already exists' });
    }

    /* ---------------- PASSWORD ---------------- */
    const tempPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    /* ---------------- INSERT USER ---------------- */
    await pool.query(
      `
      INSERT INTO users (
        name,
        email,
        password_hash,
        role_id,
        customer_type,
        agent_type,
        delivery_lead_id,
        phone,
        department,
        organization,
        account_name
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      `,
      [
        name,
        email,
        passwordHash,
        roleId,
        customer_type || null,
        agent_type || null,
        deliveryLeadId,
        phone || null,
        department || null,
        organization || null,
        account_name
      ]
    );

    /* ---------------- EMAIL ---------------- */
    sendUserCredentialsEmail({
      to: email,
      name,
      email,
      role,
      agent_type,
      customer_type,
      account_name,
      tempPassword,
      manager_email: resolvedManagerEmail,
      delivery_lead_email: resolvedDeliveryLeadEmail
    }).catch(err => console.error('Email error:', err.message));

    res.status(201).json({
      message: 'User created successfully and credentials emailed'
    });

  } catch (error) {
    console.error('Add user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};





export const addUser = async (req, res) => {
  try {
    const {
      name,
      email,
      role,
      phone,
      department,
      organization,
      account_name,
      agent_type,
      customer_type,
      manager_email
    } = req.body;

    /* ---------------- BASIC VALIDATION ---------------- */
    if (!name || !email || !role || !account_name) {
      return res.status(400).json({
        message: 'name, email, role and account_name are required'
      });
    }

    /* ---------------- ROLE VALIDATION ---------------- */
    const roleResult = await pool.query(
      `SELECT id FROM roles WHERE role_name = $1`,
      [role]
    );

    if (roleResult.rows.length === 0) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const roleId = roleResult.rows[0].id;

    let managerId = null;
    let resolvedManagerEmail = null;

    /* =================================================
       CUSTOMER VALIDATION
    ================================================= */
    if (role === 'customer') {
      if (!customer_type) {
        return res.status(400).json({
          message: 'customer_type is required for customer'
        });
      }

      /* -------- NORMAL CUSTOMER -------- */
      if (customer_type === 'customer') {
        if (!manager_email) {
          return res.status(400).json({
            message:
              'manager_email is required for customer'
          });
        }

        /* Validate Manager */
        const managerResult = await pool.query(
          `
          SELECT id, email
          FROM users
          WHERE email = $1
            AND role_id = (SELECT id FROM roles WHERE role_name = 'customer')
            AND customer_type = 'manager'
          `,
          [manager_email]
        );

        if (managerResult.rows.length === 0) {
          return res.status(400).json({
            message: 'Invalid customer manager email'
          });
        }

        managerId = managerResult.rows[0].id;
        resolvedManagerEmail = managerResult.rows[0].email;
      }

      /* -------- CUSTOMER MANAGER -------- */
      if (customer_type === 'manager') {
        if (manager_email) {
          return res.status(400).json({
            message: 'Customer manager cannot have a manager'
          });
        }
      }
    }

    /* =================================================
       AGENT VALIDATION
    ================================================= */
    if (role === 'agent') {
      if (!agent_type) {
        return res.status(400).json({
          message: 'agent_type is required for agent'
        });
      }
    }

    /* ---------------- UNIQUE CHECKS ---------------- */
    const emailCheck = await pool.query(
      `SELECT id FROM users WHERE email = $1`,
      [email]
    );
    if (emailCheck.rows.length > 0) {
      return res.status(400).json({ message: 'Email already exists' });
    }

    const accountCheck = await pool.query(
      `SELECT id FROM users WHERE account_name = $1`,
      [account_name]
    );
    if (accountCheck.rows.length > 0) {
      return res.status(400).json({
        message: 'Account name already exists'
      });
    }

    /* ---------------- PASSWORD ---------------- */
    const tempPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    /* ---------------- INSERT USER ---------------- */
    await pool.query(
      `
      INSERT INTO users (
        name,
        email,
        password_hash,
        role_id,
        customer_type,
        agent_type,
        manager_id,
        phone,
        department,
        organization,
        account_name
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      `,
      [
        name,
        email,
        passwordHash,
        roleId,
        customer_type || null,
        agent_type || null,
        managerId,
        phone || null,
        department || null,
        organization || null,
        account_name
      ]
    );

    /* ---------------- SEND EMAIL ---------------- */
    sendUserCredentialsEmail({
      to: email,
      name,
      email,
      role,
      agent_type,
      customer_type,
      account_name,
      tempPassword,
      manager_email: resolvedManagerEmail
    }).catch(err => console.error('Email error:', err.message));

    res.status(201).json({
      message: 'User created successfully and credentials emailed'
    });

  } catch (error) {
    console.error('Add user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const escalatedTickets = async (req, res) => {
  const result = await pool.query(
    `SELECT * FROM tickets
     WHERE status = 'Escalated'
     ORDER BY updated_at DESC`
  );

  res.json(result.rows);
};

