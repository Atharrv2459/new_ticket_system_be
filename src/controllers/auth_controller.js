import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';


export const oldlogin = async (req, res) => {
  try {
    const {
      email,
      password,
      role,
      customer_type,
      agent_type
    } = req.body;

    /* ---------------- BASIC VALIDATION ---------------- */
    if (!email || !password || !role) {
      return res.status(400).json({
        message: 'email, password and role are required'
      });
    }

    /* ---------------- FETCH USER ---------------- */
    const result = await pool.query(
      `
      SELECT
        u.id,
        u.password_hash,
        u.is_active,
        u.customer_type,
        u.agent_type,
        r.role_name
      FROM users u
      JOIN roles r ON u.role_id = r.id
      WHERE u.email = $1
      `,
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const user = result.rows[0];

    /* ---------------- ROLE VALIDATION ---------------- */
    if (user.role_name !== role) {
      return res.status(403).json({
        message: 'Role mismatch'
      });
    }

    /* ---------------- CUSTOMER TYPE VALIDATION ---------------- */
    if (role === 'customer') {
      if (!customer_type) {
        return res.status(400).json({
          message: 'customer_type is required'
        });
      }

      if (user.customer_type !== customer_type) {
        return res.status(403).json({
          message: 'Customer type mismatch'
        });
      }
    }

    /* ---------------- AGENT TYPE VALIDATION ---------------- */
    if (role === 'agent') {
      if (!agent_type) {
        return res.status(400).json({
          message: 'agent_type is required'
        });
      }

      if (user.agent_type !== agent_type) {
        return res.status(403).json({
          message: 'Agent type mismatch'
        });
      }
    }

    /* ---------------- ACTIVE CHECK ---------------- */
    if (!user.is_active) {
      return res.status(403).json({
        message: 'Account is disabled'
      });
    }

    /* ---------------- PASSWORD CHECK ---------------- */
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    /* ---------------- JWT ---------------- */
    const token = jwt.sign(
      {
        user_id: user.id,
        role: user.role_name,
        customer_type: user.customer_type || null,
        agent_type: user.agent_type || null
      },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.json({
      message: 'Login successful',
      token,
      role: user.role_name,
      customer_type: user.customer_type || null,
      agent_type: user.agent_type || null
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};







export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    /* ---------------- BASIC VALIDATION ---------------- */
    if (!email || !password) {
      return res.status(400).json({
        message: 'Email and password are required'
      });
    }

    /* ---------------- FETCH USER ---------------- */
    const result = await pool.query(
      `
      SELECT
        u.id,
        u.name,
        u.email,
        u.password_hash,
        u.customer_type,
        u.agent_type,
        u.account_name,
        u.is_active,
        r.role_name
      FROM users u
      JOIN roles r ON u.role_id = r.id
      WHERE u.email = $1
      `,
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        message: 'Invalid credentials'
      });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(403).json({
        message: 'Account is disabled'
      });
    }

    /* ---------------- PASSWORD CHECK ---------------- */
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({
        message: 'Invalid credentials'
      });
    }

    /* ---------------- TOKEN ---------------- */
    const token = jwt.sign(
      {
        user_id: user.id,
        role: user.role_name,
        agent_type: user.agent_type,
        customer_type: user.customer_type
      },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    /* ---------------- RESPONSE ---------------- */
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role_name,
        agent_type: user.agent_type,
        customer_type: user.customer_type,
        account_name: user.account_name
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};