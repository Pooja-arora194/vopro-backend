import express from 'express';
import {
  login,
  getMe,
  forgotPassword,
  resetPassword,
  toggle2FA,
  demoLogin
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.post('/login', login);
router.post('/demo-login', demoLogin);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password/:token', resetPassword);
router.get('/me', protect, getMe);
router.put('/toggle-2fa', protect, toggle2FA);

export default router;
