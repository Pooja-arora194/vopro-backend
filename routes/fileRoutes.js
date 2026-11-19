import express from 'express';
import {
  getCustomerFiles,
  uploadCustomerFile,
  downloadCustomerFile,
  toggleFileVisibility
} from '../controllers/fileController.js';
import { protect, enforceCompanyAccess, requireVoProStaff } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

router.use(protect);

router.get('/', enforceCompanyAccess, getCustomerFiles);
router.post('/', upload.single('file'), uploadCustomerFile);
router.get('/:id/download', downloadCustomerFile);
router.patch('/:id/visibility', requireVoProStaff, toggleFileVisibility);

export default router;
