import express from 'express';
import {
  getInvoices,
  getInvoiceById,
  createInvoice,
  updateInvoice,
  updateInvoiceStatus,
  deleteInvoice
} from '../controllers/invoiceController.js';
import { protect, enforceCompanyAccess, requireVoProStaff } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.get('/', enforceCompanyAccess, getInvoices);
router.get('/:id', getInvoiceById);
router.post('/', requireVoProStaff, createInvoice);
router.put('/:id', requireVoProStaff, updateInvoice);
router.patch('/:id/status', requireVoProStaff, updateInvoiceStatus);
router.delete('/:id', requireVoProStaff, deleteInvoice);

export default router;
