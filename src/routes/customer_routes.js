import express from 'express';
import { myTickets, addComment, getTicketComments, getMyProfile, getCustomerUATTicketsCount, getCustomerClosedTicketsCount, getCustomerUnassignedTicketsCount, getCustomerOpenTicketsCount , customerUpdateTicket, customerAddComment , getTicketById, createTicket} from '../controllers/customer_controller.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { uploadToS3, uploadFilesToS3 } from '../middleware/s3Upload.js';
const router = express.Router();

router.get('/tickets',authenticate,authorizeRoles('customer', 'agent'), myTickets);
// router.patch('/ticket/:ticketId', authenticate, authorizeRoles('customer', 'agent'), updateTicket);
router.post('/ticket',authenticate,authorizeRoles('customer', 'manager', 'agent', 'delivery_lead'),uploadToS3,uploadFilesToS3,createTicket);

router.post('/ticket/:ticketId/comment', authenticate,authorizeRoles('customer', 'agent'),  addComment);
router.get('/ticket/:ticketId/comments', authenticate, authorizeRoles('customer', 'agent'), getTicketComments);
router.get('/tickets/uat/count',authenticate, authorizeRoles('customer'), getCustomerUATTicketsCount);
router.get('/tickets/closed/count',authenticate,authorizeRoles('customer'),getCustomerClosedTicketsCount);
router.get('/tickets/unassigned/count',authenticate,authorizeRoles('customer'), getCustomerUnassignedTicketsCount);
router.get('/tickets/open/count',authenticate, authorizeRoles('customer'), getCustomerOpenTicketsCount);
router.patch('/updateTicket/:ticketId',authenticate,authorizeRoles('customer'),customerUpdateTicket);
router.post('/tickets/:ticketId/customer-comment',authenticate,authorizeRoles('customer'),customerAddComment);
router.get('/profile', authenticate, getMyProfile);
router.get('/view-ticket/:ticketId',authenticate,authorizeRoles('customer'),getTicketById);

export default router;
