import express from 'express';
import {
  getDocuments,
  uploadDocument,
  updateDocument,
  toggleVisibility,
  downloadDocument,
  deleteDocument
} from '../controllers/documentController.js';
import { protect, enforceCompanyAccess, requireVoProStaff } from '../middleware/auth.js';
import { uploadToS3 } from '../middleware/s3Upload.js';

const router = express.Router();

router.use(protect);

router.get('/',                 enforceCompanyAccess, getDocuments);
router.get('/:id/download',     downloadDocument);
router.post('/',                requireVoProStaff, uploadToS3.single('file'), uploadDocument);
router.put('/:id',              requireVoProStaff, uploadToS3.single('file'), updateDocument);
router.patch('/:id/visibility', requireVoProStaff, toggleVisibility);
router.delete('/:id',          requireVoProStaff, deleteDocument);

export default router;
