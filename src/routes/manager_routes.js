import express from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeAgentTypes, authorizeCustomerTypes, authorizeRoles } from '../middleware/roleMiddleware.js';
import { approveOrRejectTicket, getCustomersUnderManager, getPendingTicketsForApproval,rejectTicketWithReason,getApprovedTicketsForManager, getRejectedTicketsForManager, managerTickets ,  getManagerTicketById , getManagerTeamTickets} from '../controllers/manager_controller.js';
const router = express.Router();
router.get('/pending-tickets',authenticate,  authorizeRoles('customer'),getPendingTicketsForApproval);
router.patch('/ticket/:ticketId/approve', authenticate, authorizeRoles('customer'),approveOrRejectTicket);
router.get('/customers', authenticate, authorizeRoles('customer'), authorizeCustomerTypes('manager'), getCustomersUnderManager);
router.patch('/ticket/:ticketId/reject',authenticate,authorizeRoles('customer'),rejectTicketWithReason);
router.get('/tickets/approved',authenticate,authorizeRoles('customer'),authorizeCustomerTypes('manager'), getApprovedTicketsForManager);
router.get('/tickets/rejected',authenticate,authorizeRoles('customer'),authorizeCustomerTypes('manager'),getRejectedTicketsForManager);
router.get('/tickets', authenticate, authorizeRoles('customer'),authorizeCustomerTypes('manager'), managerTickets);
router.get('/ticket/:ticketId',authenticate,authorizeRoles('customer'),authorizeCustomerTypes('manager'),getManagerTicketById);
router.get('/manager-team-tickets', authenticate, authorizeRoles('customer'),authorizeCustomerTypes('manager'), getManagerTeamTickets);

export default router;