import express from 'express';
import { getActivityHistory } from '../controllers/activityController.js';
import { protect, enforceCompanyAccess } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);
router.get('/', enforceCompanyAccess, getActivityHistory);

export default router;
