import express from 'express';
import {
  getCompanyDetails,
  updatePermittedInfo,
  addAuthorizedContact,
  updateAuthorizedContact,
  deleteAuthorizedContact
} from '../controllers/companyController.js';
import { protect, enforceCompanyAccess, authorize } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.get('/:companyId', enforceCompanyAccess, getCompanyDetails);
router.put('/:companyId/permitted-info', enforceCompanyAccess, updatePermittedInfo);
router.post('/:companyId/contacts', enforceCompanyAccess, authorize('super_admin', 'admin', 'customer_admin'), addAuthorizedContact);
router.put('/:companyId/contacts/:contactId', enforceCompanyAccess, authorize('super_admin', 'admin', 'customer_admin'), updateAuthorizedContact);
router.delete('/:companyId/contacts/:contactId', enforceCompanyAccess, authorize('super_admin', 'admin', 'customer_admin'), deleteAuthorizedContact);

export default router;
