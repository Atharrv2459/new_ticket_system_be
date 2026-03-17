import dotenv from 'dotenv';
dotenv.config();
import path from 'path';

import express from 'express';
import cors from 'cors';

import authRoutes from './src/routes/auth_routes.js'
import adminRoutes from './src/routes/admin_routes.js';
import customerRoutes from './src/routes/customer_routes.js';
import agentRoutes from './src/routes/agent_routes.js';
import { bootstrapAdmin } from './src/config/bootstrapAdmin.js';
import { testDbConnection } from './src/config/db.js';
import ticketRoutes from './src/routes/ticket_routes.js';
import managerRoutes from './src/routes/manager_routes.js';
import notificationRoutes from './src/routes/notification_routes.js';
const app = express();

app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true
}));
app.use(express.json());

await testDbConnection();


app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/agent', agentRoutes);
app.use('/api/common',ticketRoutes);
app.use('/api/manager', managerRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/uploads',express.static(path.join(process.cwd(), 'uploads')));



const PORT = process.env.PORT || 5000;
app.listen(PORT, () =>
  console.log(`Server running on port ${PORT}`)
);
