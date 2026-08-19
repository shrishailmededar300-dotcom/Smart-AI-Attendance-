import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import {
  login,
  sendRegistrationOTP,
  verifyOTPAndRegister,
  getProfile,
} from '../controllers/authController.js';

const router = Router();

router.post('/login', login);
router.post('/register/send-otp', sendRegistrationOTP);
router.post('/register/verify', verifyOTPAndRegister);
router.get('/profile', authenticate, getProfile);

export default router;
