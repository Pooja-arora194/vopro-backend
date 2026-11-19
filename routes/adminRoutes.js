import express from 'express';
import {
  getAdminOverview,
  getAllCompanies,
  createCompanyAccount,
  updateCompanyStatus,
  getCompanyDetailsAdmin,
  updateCompanyAccountAdmin,
  softDeleteCompany,
  updatePrimaryContact
} from '../controllers/adminController.js';
import { protect, requireVoProStaff } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);
router.use(requireVoProStaff);

router.get('/overview', getAdminOverview);
router.get('/companies', getAllCompanies);
router.post('/companies', createCompanyAccount);
router.get('/companies/:id', getCompanyDetailsAdmin);
router.put('/companies/:id', updateCompanyAccountAdmin);
router.patch('/companies/:id/status', updateCompanyStatus);
router.patch('/companies/:id/primary-contact', updatePrimaryContact);
router.delete('/companies/:id', softDeleteCompany);

export default router;
