import express from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeAgentTypes, authorizeRoles } from '../middleware/roleMiddleware.js';
import { assignTicketToAgent, escalateToAdmin, getLeadTickets, getUsersUnderMe, selfAssignTicket, updateTicketStatus, getAgentsUnderDeliveryLead, getMyAssignedTickets, dlTickets , getDlTicketById , dlUpdateTicket, dlAddComment, getTicketComments, getDlTeamTickets } from '../controllers/delivery_controller.js';
const router = express.Router();
router.get( '/users', authenticate, authorizeRoles('agent'), authorizeAgentTypes('delivery_lead'), getUsersUnderMe);
router.get('/users/agents', authenticate, authorizeRoles('agent'), authorizeAgentTypes('delivery_lead'), getAgentsUnderDeliveryLead);
router.get('/tickets', authenticate, authorizeRoles('agent'), authorizeAgentTypes('delivery_lead'), getLeadTickets);
router.post( '/ticket/:ticketId/assign', authenticate, authorizeRoles('agent'), authorizeAgentTypes('delivery_lead'), assignTicketToAgent);
router.post( '/ticket/:ticketId/assign-self', authenticate, authorizeRoles('agent'), authorizeAgentTypes('delivery_lead'), selfAssignTicket);
router.patch( '/ticket/:ticketId/status', authenticate, authorizeRoles('agent'), authorizeAgentTypes('delivery_lead'), updateTicketStatus);
router.post('/ticket/:ticketId/escalate', authenticate, authorizeRoles('agent'), authorizeAgentTypes('delivery_lead'), escalateToAdmin);
router.get('/my-tickets',authenticate,authorizeRoles('agent'),authorizeAgentTypes('delivery_lead'),getMyAssignedTickets);

router.get('/ALltickets',authenticate, authorizeRoles('agent'),authorizeAgentTypes('delivery_lead'), dlTickets);
router.get('/ticket/:ticketId',authenticate,authorizeRoles('agent'),authorizeAgentTypes('delivery_lead'), getDlTicketById);
router.patch('/updateTicket/:ticketId', authenticate, authorizeRoles('agent'), authorizeAgentTypes('delivery_lead'), dlUpdateTicket);
router.post('/tickets/:ticketId/dl-comment',authenticate,authorizeRoles('agent'),authorizeAgentTypes('delivery_lead'),dlAddComment);
router.get('/tickets/:ticketId/view-comments',authenticate,authorizeRoles('agent'),authorizeAgentTypes('delivery_lead', 'agent'), getTicketComments);
router.get('/dl-team-tickets',authenticate,authorizeRoles('agent'),authorizeAgentTypes('delivery_lead'), getDlTeamTickets);

export default router;
